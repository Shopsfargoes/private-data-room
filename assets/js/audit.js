(async () => {
    if (!window.db) return;
    const { data: { user } } = await db.auth.getUser();
    if (!user) return location.replace("/login.html");
    const { data: me } = await db.from("profiles").select("role").eq("id", user.id).single();
    if (me?.role !== "admin") return location.replace("/");
  
    const [logs, people] = await Promise.all([
      db.from("audit_logs").select("*").order("id", { ascending: false }).limit(200),
      db.from("profiles").select("id,email")
    ]);
    if (logs.error || people.error) return alert("Could not load activity.");
    const email = new Map(people.data.map((p) => [p.id, p.email]));
    for (const row of logs.data) {
      const li = document.createElement("li");
      const meta = { ...row.metadata };
      if (meta.user) meta.user = email.get(meta.user) || meta.user;
      li.textContent = [new Date(row.created_at).toLocaleString(),
        email.get(row.actor_user_id) || "system", row.action,
        row.resource_id || "", JSON.stringify(meta)].join(" | ");
      document.getElementById("log").append(li);
    }
    document.querySelector("main").hidden = false;
  })();