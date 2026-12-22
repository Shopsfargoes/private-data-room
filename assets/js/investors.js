(async () => {
  if (!window.db) return;
  const $ = (id) => document.getElementById(id);
  const { data: { user } } = await db.auth.getUser();
  if (!user) return location.replace("/login.html");
  const { data: me } = await db.from("profiles").select("role").eq("id", user.id).single();
  if (me?.role !== "admin") return location.replace("/");
  document.querySelector("main").hidden = false;

  const check = ({ data, error }) => {
    if (error) { alert(error.message); throw error; }
    return data;
  };
  const room = check(await db.from("data_rooms").select("id").order("created_at").limit(1))[0];
  let hadAll = false;

  async function loadPeople() {
    const people = check(await db.from("profiles").select("id,email")
      .eq("role", "investor").order("email"));
    const keep = $("person").value;
    $("person").replaceChildren(new Option("Choose an investor", ""),
      ...people.map((p) => new Option(p.email, p.id)));
    $("person").value = keep;
  }

  async function show() {
    const id = $("person").value;
    $("access").hidden = true;
    if (!id) return;
    const [member, folders, grants] = (await Promise.all([
      db.from("data_room_members").select("*").eq("data_room_id", room.id).eq("user_id", id).maybeSingle(),
      db.from("folders").select("id,parent_id,name,sort_order,deleted_at").eq("data_room_id", room.id).order("sort_order"),
      db.from("folder_permissions").select("folder_id,can_download").eq("user_id", id)
    ])).map(check);
    if ($("person").value !== id) return;

    const expired = member?.expires_at && new Date(member.expires_at) <= new Date();
    $("status").textContent = !member ? "Status: not activated"
      : member.revoked_at ? "Status: revoked" : expired ? "Status: expired"
      : member.all_access ? "Status: active, all folders" : "Status: active";
    const date = member?.expires_at && new Date(member.expires_at);
    $("expires").value = date
      ? new Date(date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "";
    $("download").checked = !!member?.can_download;
    hadAll = !!member?.all_access;
    $("all").checked = hadAll;
    $("folderAccess").hidden = hadAll;

    $("folders").replaceChildren();
    const walk = (parent, depth) => folders
      .filter((f) => f.parent_id === parent && !f.deleted_at)
      .forEach((f) => {
        const label = document.createElement("label");
        label.textContent = "— ".repeat(depth) + f.name;
        const select = document.createElement("select");
        select.add(new Option("No direct grant", ""));
        select.add(new Option("View", "view"));
        select.add(new Option("View and download", "download"));
        const grant = grants.find((g) => g.folder_id === f.id);
        select.value = !grant ? "" : grant.can_download ? "download" : "view";
        select.onchange = async () => {
          const table = db.from("folder_permissions");
          const { error } = select.value
            ? await table.upsert({ folder_id: f.id, user_id: id,
                can_download: select.value === "download" }, { onConflict: "folder_id,user_id" })
            : await table.delete().eq("folder_id", f.id).eq("user_id", id);
          if (error) { alert(error.message); show(); }
        };
        label.append(" ", select);
        $("folders").append(label);
        walk(f.id, depth + 1);
      });
    walk(null, 0);
    $("access").hidden = false;
  }

  $("person").onchange = show;
  $("save").onclick = async () => {
    const value = $("expires").value;
    if (value && new Date(value) <= new Date()) return alert("Choose a future date.");
    const all = $("all").checked;
    if (all && !hadAll && !confirm("Give this investor EVERY folder and file, including future uploads?")) return;
    check(await db.from("data_room_members").upsert({
      data_room_id: room.id, user_id: $("person").value, can_view: true,
      all_access: all, can_download: $("download").checked,
      expires_at: value ? new Date(value).toISOString() : null, revoked_at: null
    }, { onConflict: "data_room_id,user_id" }));
    await show();
  };
  $("revoke").onclick = async () => {
    if (!confirm("Revoke this investor's access?")) return;
    check(await db.from("data_room_members").update({ revoked_at: new Date().toISOString() })
      .eq("data_room_id", room.id).eq("user_id", $("person").value));
    await show();
  };
  $("invite").onsubmit = async (e) => {
    e.preventDefault();
    $("message").textContent = "Sending…";
    const { error } = await db.functions.invoke("invite-investor",
      { body: { email: $("email").value } });
    const detail = error && await error.context?.json?.().catch(() => null);
    $("message").textContent = error
      ? detail?.error || error.message
      : "Invite sent. Now choose them below and activate access.";
    await loadPeople();
  };

  await loadPeople();
})();