(() => {
  const $ = (id) => document.getElementById(id);
  const ALLOWED = /\.(pdf|docx?|xlsx?|pptx?|csv|txt|png|jpe?g)$/i;
  const MAX = 50 * 1024 * 1024;
  let failed = [], busy = false, shown = 0, current = null;

  const item = (parent, text) => {
    const li = document.createElement("li");
    li.textContent = text;
    parent.append(li);
    return li;
  };

  window.onFolderChange = async (folder) => {
    current = folder;
    const mine = ++shown;
    $("files").replaceChildren();
    $("folderName").textContent = folder ? `Files in ${folder.name}` : "Select a folder to see files.";
    if (!folder) return;
    const { data, error } = await db.from("documents").select("display_name")
      .eq("folder_id", folder.id).is("deleted_at", null).order("display_name");
    if (mine !== shown) return;
    if (error) return item($("files"), "Could not load the files. Refresh and try again.");
    if (!data.length) return item($("files"), "No files in this folder yet.");
    data.forEach((d) => item($("files"), d.display_name));
  };

  function explain(err) {
    const text = String(err.message || err);
    if (!navigator.onLine || /network|fetch/i.test(text))
      return "The connection dropped. Check your internet, then retry.";
    if (/jwt|token|unauthorized|row-level security|permission/i.test(text))
      return "You're not allowed to upload, or your sign-in expired. Sign in again.";
    if (/too large|exceeded/i.test(text)) return "The file is too large for the storage limit.";
    return text;
  }

  // Finds or creates each folder along a path such as Financials/2024
  async function folderFor(base, parts) {
    let parent = base;
    for (const raw of parts) {
      const name = raw.trim();
      const kids = parent ? explorer.children(parent) : explorer.roots();
      let id = kids.find((f) => f.name === name)?.id;
      if (!id) {
        const sort_order = Math.max(-1, ...kids.map((f) => f.sort_order)) + 1;
        const { data, error } = await db.from("folders")
          .insert({ data_room_id: explorer.roomId, parent_id: parent, name, sort_order })
          .select("id").single();
        if (error) throw error;
        id = data.id;
        await explorer.load();
      }
      parent = id;
    }
    return parent;
  }

  // XMLHttpRequest is used because it reports upload progress.
  async function store(path, file, mime, onProgress) {
    const { data: { session } } = await db.auth.getSession();
    if (!session) throw new Error("unauthorized");
    await new Promise((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open("POST", `${APP_CONFIG.supabaseUrl}/storage/v1/object/documents/${path}`);
      request.setRequestHeader("apikey", APP_CONFIG.supabaseKey);
      request.setRequestHeader("Authorization", `Bearer ${session.access_token}`);
      request.setRequestHeader("Content-Type", mime);
      request.setRequestHeader("x-upsert", "false");
      request.upload.onprogress = (e) => onProgress(e.loaded);
      request.onload = () => {
        if (request.status < 300) return resolve();
        let message = `Upload failed (${request.status})`;
        try { message = JSON.parse(request.responseText).message || message; } catch {}
        reject(new Error(message));
      };
      request.onerror = () => reject(new Error("network"));
      request.send(file);
    });
  }

  async function send({ file, base, parts }, onProgress) {
    if (!ALLOWED.test(file.name)) throw new Error("This file type isn't allowed.");
    if (file.size > MAX) throw new Error("This file is over the 50 MB limit.");
    if (!file.size) throw new Error("This file is empty.");
    const folder = await folderFor(base, parts);
    const doc = crypto.randomUUID(), version = crypto.randomUUID();
    const path = `data-room/${explorer.roomId}/${doc}/${version}/original`;
    const mime = file.type || "application/octet-stream";
    await store(path, file, mime, onProgress);
    const { error } = await db.rpc("add_document", {
      p_doc: doc, p_version: version, p_folder: folder, p_name: file.name,
      p_path: path, p_mime: mime, p_size: file.size
    });
    if (error) throw error;
  }

  async function run(jobs) {
    if (!jobs.length) return ($("progress").textContent = "No files found to upload.");
    if (busy) return alert("Please wait for the current upload to finish.");
    busy = true;
    failed = [];
    const total = jobs.reduce((sum, job) => sum + job.file.size, 0) || 1;
    let done = 0;
    const show = (bytes) => ($("bar").value = Math.min(100, Math.round((bytes / total) * 100)));
    show(0);
    $("bar").hidden = false;
    $("retry").hidden = true;
    $("uploads").replaceChildren();

    for (const [i, job] of jobs.entries()) {
      const line = item($("uploads"), `${job.file.name}: uploading…`);
      const update = (loaded) => {
        show(done + loaded);
        $("progress").textContent = `Uploading file ${i + 1} of ${jobs.length} (${$("bar").value}%)`;
      };
      update(0);
      try {
        await send(job, update);
        line.textContent = `✓ ${job.file.name}: uploaded`;
      } catch (err) {
        failed.push(job);
        line.textContent = `✗ ${job.file.name}: ${explain(err)}`;
      }
      done += job.file.size;
      show(done);
    }

    busy = false;
    $("bar").hidden = true;
    const ok = jobs.length - failed.length;
    $("progress").textContent = failed.length
      ? `${ok} uploaded, ${failed.length} failed. See the reasons below.`
      : `All done: ${ok} ${ok === 1 ? "file" : "files"} uploaded.`;
    $("retry").hidden = !failed.length;
    await explorer.load();
  }

  function pick(input, isFolder) {
    const base = current?.id ?? null;
    if (!window.explorer) return alert("The data room hasn't loaded. Refresh the page.");
    if (!isFolder && !base) {
      input.value = "";
      return alert("Select a folder first, then choose your files.");
    }
    const jobs = [...input.files].filter((file) => !file.name.startsWith("."))
      .map((file) => ({ file, base,
        parts: isFolder ? file.webkitRelativePath.split("/").slice(0, -1) : [] }));
    input.value = "";
    run(jobs);
  }

  if ($("pickFiles")) {
    $("pickFiles").onchange = (e) => pick(e.target, false);
    $("pickFolder").onchange = (e) => pick(e.target, true);
    $("retry").onclick = () => run(failed);
    window.addEventListener("beforeunload", (e) => { if (busy) e.preventDefault(); });
  }
})();