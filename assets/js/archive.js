(async () => {
    if (!window.db) return;
    const { data: { user } } = await db.auth.getUser();
    if (!user) return location.replace("/login.html");
    const { data: me } = await db.from("profiles").select("role").eq("id", user.id).single();
    if (me?.role !== "admin") return location.replace("/");
    const list = document.getElementById("items");
  
    async function load() {
      const [folders, docs] = await Promise.all([
        db.from("folders").select("id,parent_id,name,deleted_at"),
        db.from("documents").select("id,folder_id,display_name,deleted_at").not("deleted_at", "is", null)
      ]);
      if (folders.error || docs.error) return alert("Could not load archived items.");
      const byId = new Map(folders.data.map((f) => [f.id, f]));
      const path = (id) => {
        const names = [];
        for (let f = byId.get(id); f; f = byId.get(f.parent_id))
          names.unshift(f.deleted_at ? `${f.name} (archived)` : f.name);
        return names.join(" / ");
      };
      list.replaceChildren();
      const add = (table, id, label) => {
        const li = document.createElement("li");
        li.textContent = label;
        const button = document.createElement("button");
        button.textContent = "Restore";
        button.onclick = async () => {
          if (!confirm("Restore this? Investors with access will see it again.")) return;
          const { error } = await db.from(table).update({ deleted_at: null }).eq("id", id);
          if (error) alert(error.message);
          await load();
        };
        li.append(" ", button);
        list.append(li);
      };
      folders.data.filter((f) => f.deleted_at)
        .forEach((f) => add("folders", f.id, `Folder: ${path(f.id)}`));
      docs.data.forEach((d) => add("documents", d.id,
        `File: ${d.display_name} in ${path(d.folder_id)}`));
      if (!list.children.length) list.textContent = "Nothing is archived.";
    }
  
    await load();
    document.querySelector("main").hidden = false;
  })();