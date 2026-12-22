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
      if (error) return item($("files"), error.message);
      if (!data.length) return item($("files"), "No files yet.");
      data.forEach((d) => item($("files"), d.display_name));
    };
  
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
  
    async function send({ file, base, parts }) {
      if (!ALLOWED.test(file.name)) throw new Error("File type not allowed");
      if (file.size > MAX) throw new Error("Larger than 50 MB");
      const folder = await folderFor(base, parts);
      const doc = crypto.randomUUID(), version = crypto.randomUUID();
      const path = `data-room/${explorer.roomId}/${doc}/${version}/original`;
      const mime = file.type || "application/octet-stream";
      const up = await db.storage.from("documents")
        .upload(path, file, { upsert: false, contentType: mime });
      if (up.error) throw up.error;
      const { error } = await db.rpc("add_document", {
        p_doc: doc, p_version: version, p_folder: folder, p_name: file.name,
        p_path: path, p_mime: mime, p_size: file.size
      });
      if (error) throw error;
    }
  
    async function run(jobs) {
      if (busy || !jobs.length) return;
      busy = true;
      failed = [];
      $("retry").hidden = true;
      $("uploads").replaceChildren();
      for (const [i, job] of jobs.entries()) {
        $("progress").textContent = `Uploading ${i + 1} of ${jobs.length}`;
        const line = item($("uploads"), `${job.file.name}: uploading…`);
        try {
          await send(job);
          line.textContent = `${job.file.name}: done`;
        } catch (err) {
          failed.push(job);
          line.textContent = `${job.file.name}: failed (${err.message})`;
        }
      }
      busy = false;
      $("progress").textContent = `Finished: ${jobs.length - failed.length} uploaded, ${failed.length} failed.`;
      $("retry").hidden = !failed.length;
      await explorer.load();
    }
  
    function pick(input, isFolder) {
      const base = current?.id ?? null;
      if (!isFolder && !base) {
        input.value = "";
        return alert("Select a folder first.");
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
    }
  })();