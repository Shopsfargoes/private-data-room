(() => {
  const $ = (id) => document.getElementById(id);
  const isAdmin = document.body.dataset.page === "admin";
  const el = (tag, text = "", onclick) => Object.assign(document.createElement(tag),
    { textContent: text, onclick: onclick || null });
  const ext = (name) => name.split(".").pop().toLowerCase();

  const search = el("input");
  search.type = "search";
  search.placeholder = "Search file and folder names, then press Enter";
  search.setAttribute("aria-label", "Search");
  const results = el("ul");
  $("crumbs").before(search, results);

  const dialog = el("dialog");
  dialog.style.cssText = "width:min(900px,95vw);height:90vh";
  const body = el("div");
  dialog.append(el("button", "Close", () => dialog.close()), body);
  document.body.append(dialog);
  let view = 0, listing = 0, current = null;
  dialog.onclose = () => { view++; body.replaceChildren(); };

  async function fetchFile(doc, mode, version) {
    const { data, error } = await db.functions.invoke("get-document",
      { body: { id: doc.id, mode, version } });
    if (!error) return data;
    const detail = await error.context?.json?.().catch(() => null);
    alert(detail?.error || error.message);
  }

  async function download(doc, version, name = doc.display_name) {
    const blob = await fetchFile(doc, "download", version);
    if (!blob) return;
    const link = el("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }

  function addPage(width, height, draw, mark) {
    const canvas = el("canvas");
    Object.assign(canvas, { width, height });
    canvas.style.width = "100%";
    body.append(canvas);
    const ctx = canvas.getContext("2d");
    const stamp = () => {
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = "#000";
      ctx.font = `${Math.max(14, width / 40)}px sans-serif`;
      ctx.rotate(-Math.PI / 6);
      for (let y = 0; y < height * 2; y += height / 6)
        for (let x = -width; x < width; x += width * 0.7) ctx.fillText(mark, x, y);
      ctx.restore();
    };
    return Promise.resolve(draw(ctx, canvas)).then(stamp);
  }

  async function preview(doc) {
    const type = ext(doc.display_name);
    if (!/^(pdf|png|jpe?g|txt|csv)$/.test(type)) return alert("No preview for this file type.");
    const blob = await fetchFile(doc, "preview");
    if (!blob) return;
    const { data: { user } } = await db.auth.getUser();
    const mark = `${user.email} · ${new Date().toLocaleString()}`;
    body.replaceChildren();
    dialog.showModal();
    const mine = ++view;

    if (type === "pdf") {
      const base = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/";
      const pdfjs = await import(base + "pdf.min.mjs");
      pdfjs.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
      const pdf = await pdfjs.getDocument({ data: await blob.arrayBuffer() }).promise;
      for (let n = 1; n <= pdf.numPages && mine === view; n++) {
        const page = await pdf.getPage(n);
        const viewport = page.getViewport({ scale: 1.5 });
        await addPage(viewport.width, viewport.height,
          (ctx) => page.render({ canvasContext: ctx, viewport }).promise, mark);
      }
    } else if (/png|jpe?g/.test(type)) {
      const image = await createImageBitmap(blob);
      await addPage(image.width, image.height, (ctx) => ctx.drawImage(image, 0, 0), mark);
    } else {
      const lines = (await blob.text()).split("\n").slice(0, 200);
      await addPage(900, Math.max(400, lines.length * 20 + 40), (ctx) => {
        ctx.font = "14px monospace";
        lines.forEach((line, i) => ctx.fillText(line, 10, 30 + i * 20));
      }, mark);
    }
  }

  function newVersion(doc) {
    const input = el("input");
    input.type = "file";
    input.onchange = async () => {
      const file = input.files[0];
      if (ext(file.name) !== ext(doc.display_name)) return alert("Choose the same file type.");
      const version = crypto.randomUUID();
      const { data: row, error: missing } = await db.from("documents")
        .select("data_room_id").eq("id", doc.id).single();
      if (missing) return alert(missing.message);
      const path = `data-room/${row.data_room_id}/${doc.id}/${version}/original`;
      const up = await db.storage.from("documents").upload(path, file, { upsert: false });
      if (up.error) return alert(up.error.message);
      const { error } = await db.rpc("add_version", { p_doc: doc.id, p_version: version,
        p_path: path, p_name: file.name, p_mime: file.type, p_size: file.size });
      alert(error ? error.message : "New version saved.");
    };
    input.click();
  }

  async function history(doc) {
    const { data, error } = await db.from("document_versions")
      .select("id,version_number,original_filename,created_at")
      .eq("document_id", doc.id).order("version_number", { ascending: false });
    if (error) return alert(error.message);
    body.replaceChildren(...data.map((v) => el("button",
      `Version ${v.version_number}, ${new Date(v.created_at).toLocaleString()}: download`,
      () => download(doc, v.id, v.original_filename))));
    dialog.showModal();
  }

  async function change(doc, changes) {
    const { error } = await db.from("documents").update(changes).eq("id", doc.id);
    if (error) return alert(error.message);
    results.replaceChildren();
    await window.onFolderChange(current);
  }

  function rename(doc) {
    let name = prompt("New name", doc.display_name)?.trim();
    if (!name) return;
    const end = "." + ext(doc.display_name);
    if (!name.toLowerCase().endsWith(end)) name += end; // keeps previews working
    change(doc, { display_name: name });
  }

  function moveMenu(doc) {
    const select = el("select");
    select.setAttribute("aria-label", `Move ${doc.display_name} to`);
    select.add(new Option("Move to…", ""));
    const walk = (folders, path) => folders.forEach((f) => {
      select.add(new Option(path + f.name, f.id));
      walk(window.explorer.children(f.id), `${path}${f.name} / `);
    });
    walk(window.explorer.roots(), "");
    select.onchange = () => {
      if (select.value && confirm("Move this file? This can change which investors see it."))
        change(doc, { folder_id: select.value });
      else select.value = "";
    };
    return select;
  }

  function archive(doc) {
    if (confirm(`Archive "${doc.display_name}"?`))
      change(doc, { deleted_at: new Date().toISOString() });
  }

  async function item(doc, label = doc.display_name) {
    const li = el("li", label + " ");
    li.append(el("button", "Preview", () => preview(doc)));
    const allowed = isAdmin || (await db.rpc("can_download", { p_doc: doc.id })).data;
    if (allowed) li.append(el("button", "Download", () => download(doc)));
    if (isAdmin) li.append(el("button", "New version", () => newVersion(doc)),
      el("button", "History", () => history(doc)),
      el("button", "Rename", () => rename(doc)),
      el("button", "Archive", () => archive(doc)),
      moveMenu(doc));
    return li;
  }

  const showNames = window.onFolderChange;
  window.onFolderChange = async (folder) => {
    current = folder;
    const mine = ++listing;
    await showNames(folder);
    if (!folder) return;
    const { data } = await db.from("documents").select("id,display_name")
      .eq("folder_id", folder.id).is("deleted_at", null).order("display_name");
    const items = await Promise.all((data || []).map((d) => item(d)));
    if (mine === listing && items.length) $("files").replaceChildren(...items);
  };

  search.onkeydown = async (e) => {
    if (e.key !== "Enter") return;
    results.replaceChildren();
    const term = search.value.trim().toLowerCase();
    if (!term) return;
    const [docs, folders] = await Promise.all([
      db.from("documents").select("id,display_name,folder_id").is("deleted_at", null),
      db.from("folders").select("id,name,parent_id,deleted_at")
    ]);
    if (docs.error || folders.error) return alert("Search failed.");
    const byId = new Map(folders.data.map((f) => [f.id, f]));
    const path = (id) => {
      const names = [];
      for (let f = byId.get(id); f; f = byId.get(f.parent_id)) {
        if (f.deleted_at) return null;
        names.unshift(f.name);
      }
      return names.join(" / ");
    };
    for (const f of folders.data)
      if (f.name.toLowerCase().includes(term) && path(f.id))
        results.append(el("li", `Folder: ${path(f.id)}`));
    for (const d of docs.data)
      if (d.display_name.toLowerCase().includes(term) && path(d.folder_id))
        results.append(await item(d, `${d.display_name} (${path(d.folder_id)})`));
    if (!results.children.length) results.append(el("li", "No matches."));
  };
})();