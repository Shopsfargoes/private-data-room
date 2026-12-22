(async () => {
    if (!window.db) return;
    const $ = (id) => document.getElementById(id);
    const open = new Set();
    let rows = [], byId = new Map(), selected = null;
  
    const { data: rooms, error: roomError } = await db.from("data_rooms")
      .select("id").order("created_at").limit(1);
    const room = rooms?.[0];
    if (!room) {
      if ($("tools")) {
        $("message").textContent = roomError
          ? `Could not load the data room: ${roomError.message}`
          : "No data room found. Create one in the Supabase SQL Editor.";
      }
      return;
    }
  
    const sorted = (list) => list.filter((f) => !f.deleted_at).sort((a, b) =>
      a.sort_order - b.sort_order || a.name.localeCompare(b.name, undefined, { numeric: true }));
    const children = (id) => sorted(rows.filter((f) => f.parent_id === id));
    // An investor may be granted a subfolder without seeing its parent.
    const roots = () => sorted(rows.filter((f) => !byId.has(f.parent_id)));
  
    function pathOf(f) {
      const names = [];
      for (; f; f = byId.get(f.parent_id)) names.unshift(f.name);
      return names.join(" / ");
    }
  
    async function load() {
      const { data, error } = await db.from("folders")
        .select("id,parent_id,name,sort_order,deleted_at").eq("data_room_id", room.id);
      if (error) return alert(error.message);
      rows = data;
      byId = new Map(rows.map((f) => [f.id, f]));
      selected = byId.get(selected?.id) || null;
      if (selected?.deleted_at) selected = null;
      render();
    }
  
    function list(folders, top) {
      const ul = document.createElement("ul");
      for (const f of folders) {
        const kids = children(f.id);
        const li = document.createElement("li");
        const row = document.createElement("button");
        row.className = "row" + (selected?.id === f.id ? " selected" : "");
        row.dataset.id = f.id;
        if (kids.length) row.setAttribute("aria-expanded", open.has(f.id));
        row.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h6l2 2h10v11H3z"/></svg><span class="label"></span><span aria-hidden="true"></span>';
        row.children[1].textContent = f.name;
        if (top) {
          const count = document.createElement("small");
          count.textContent = `${kids.length} subfolder${kids.length === 1 ? "" : "s"}`;
          row.children[1].append(count);
        }
        row.children[2].textContent = kids.length ? (open.has(f.id) ? "⌃" : "⌄") : "";
        row.onclick = () => {
          selected = f;
          open.has(f.id) ? open.delete(f.id) : open.add(f.id);
          render();
          document.querySelector(`[data-id="${f.id}"]`).focus();
        };
        li.append(row);
        if (open.has(f.id)) li.append(list(kids, false));
        ul.append(li);
      }
      return ul;
    }
  
    function render() {
      $("tree").replaceChildren(list(roots(), true));
      if (!roots().length) $("tree").textContent = "No folders yet.";
      $("crumbs").textContent = selected ? pathOf(selected) : "";
      window.onFolderChange?.(selected);
      const target = $("target");
      if (!target) return;
      target.replaceChildren(new Option("Move to…", ""), new Option("Top level", "top"));
      const walk = (folders) => folders.forEach((f) => {
        if (f.id === selected?.id) return; // skips its subfolders too
        target.add(new Option(pathOf(f), f.id));
        walk(children(f.id));
      });
      walk(roots());
      target.disabled = !selected;
    }
  
    async function save(query) {
      const { error } = await query;
      if (error) alert(error.message);
      await load();
    }
  
    async function create(parent) {
      const name = prompt("Folder name")?.trim();
      if (!name) return;
      const siblings = parent ? children(parent) : roots();
      const sort_order = Math.max(-1, ...siblings.map((f) => f.sort_order)) + 1;
      if (parent) open.add(parent);
      await save(db.from("folders").insert({ data_room_id: room.id, parent_id: parent, name, sort_order }));
    }
  
    async function reorder(step) {
      const siblings = selected.parent_id ? children(selected.parent_id) : roots();
      const from = siblings.findIndex((f) => f.id === selected.id);
      const to = from + step;
      if (to < 0 || to >= siblings.length) return;
      [siblings[from], siblings[to]] = [siblings[to], siblings[from]];
      for (const [i, f] of siblings.entries()) {
        const { error } = await db.from("folders").update({ sort_order: i }).eq("id", f.id);
        if (error) { alert(error.message); break; }
      }
      await load();
    }
  
    const update = (changes) => save(db.from("folders").update(changes).eq("id", selected.id));
  
    if ($("tools")) {
      $("tools").onclick = async (e) => {
        const act = e.target.dataset.act;
        if (!act) return;
        if (act === "top") return create(null);
        if (!selected) return alert("Select a folder first.");
        if (act === "child") return create(selected.id);
        if (act === "up") return reorder(-1);
        if (act === "down") return reorder(1);
        if (act === "rename") {
          const name = prompt("New name", selected.name)?.trim();
          if (name) await update({ name });
        }
        if (act === "archive" && confirm(`Archive "${selected.name}" and everything inside it?`)) {
          await update({ deleted_at: new Date().toISOString() });
        }
      };
      $("target").onchange = async (e) => {
        const value = e.target.value;
        if (!value || !confirm("Move this folder? This can change which investors see it.")) return render();
        await update({ parent_id: value === "top" ? null : value });
      };
    }
  
    window.explorer = { roomId: room.id, children, roots, load };
    await load();
  })();