(async () => {
  if (!window.db) return;
  const $ = (id) => document.getElementById(id);
  const { data: { user } } = await db.auth.getUser();
  if (!user) return location.replace("/login.html");
  const { data: me } = await db.from("profiles").select("role").eq("id", user.id).single();
  if (me?.role !== "admin") return location.replace("/");

  const [people, folders, docs] = await Promise.all([
    db.from("profiles").select("id,email").order("email"),
    db.from("folders").select("id,name"),
    db.from("documents").select("id,display_name")
  ]);
  if (people.error || folders.error || docs.error) return alert("Could not load activity.");
  const email = new Map(people.data.map((p) => [p.id, p.email]));
  const names = new Map([
    ...folders.data.map((f) => [f.id, f.name]),
    ...docs.data.map((d) => [d.id, d.display_name]),
    ...email
  ]);
  people.data.forEach((p) => $("person").add(new Option(p.email, p.id)));
  let latest = 0;

  async function load() {
    const mine = ++latest;
    let query = db.from("audit_logs").select("*").order("id", { ascending: false }).limit(200);
    if ($("person").value) query = query.eq("actor_user_id", $("person").value);
    if ($("action").value) query = query.like("action", `${$("action").value}%`);
    if ($("from").value) query = query.gte("created_at", new Date(`${$("from").value}T00:00`).toISOString());
    const { data, error } = await query;
    if (mine !== latest) return;
    if (error) return alert(error.message);

    $("log").replaceChildren(...data.map((row) => {
      const meta = row.metadata || {};
      const li = document.createElement("li");
      li.textContent = [
        new Date(row.created_at).toLocaleString(),
        email.get(row.actor_user_id) || "system",
        row.action,
        names.get(row.resource_id) || meta.file || meta.name || "",
        meta.user ? `for ${email.get(meta.user) || "a removed user"}` : "",
        meta.revoked ? "(revoked)" : "",
        meta.archived ? "(archived)" : ""
      ].filter(Boolean).join(" · ");
      return li;
    }));
    if (!data.length) $("log").textContent = "No matching activity.";
  }

  ["person", "action", "from"].forEach((id) => ($(id).onchange = load));
  await load();
  document.querySelector("main").hidden = false;
})();