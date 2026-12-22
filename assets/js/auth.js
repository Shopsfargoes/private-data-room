(async () => {
    if (!window.db) return;
    const page = document.body.dataset.page;
    const $ = (id) => document.getElementById(id);
    const go = (path) => location.replace(path);
  
    async function currentProfile() {
      const { data: { user } } = await db.auth.getUser();
      if (!user) return null;
      const { data } = await db.from("profiles").select("role,email").eq("id", user.id).single();
      return data;
    }
    const home = (p) => (p.role === "admin" ? "/admin/dashboard.html" : "/investor/dashboard.html");
  
    if (page === "set-password") {
      $("form").onsubmit = async (e) => {
        e.preventDefault();
        const { data: { session } } = await db.auth.getSession();
        if (!session) return ($("message").textContent = "This link has expired. Ask for a new one.");
        const { error } = await db.auth.updateUser({ password: $("password").value });
        if (error) return ($("message").textContent = error.message);
        go("/");
      };
      return;
    }
  
    const profile = await currentProfile();
  
    if (page === "home") return go(profile ? home(profile) : "/login.html");
  
    if (page === "login") {
      if (profile) return go(home(profile));
      $("form").onsubmit = async (e) => {
        e.preventDefault();
        const { error } = await db.auth.signInWithPassword({
          email: $("email").value, password: $("password").value
        });
        if (error) return ($("message").textContent = "Sign-in failed. Check your details.");
        go("/");
      };
      return;
    }
  
    // Dashboards
    if (!profile) return go("/login.html");
    if (home(profile) !== location.pathname && home(profile) !== location.pathname + ".html") {
      return go(home(profile));
    }
    $("who").textContent = `Signed in as ${profile.email}`;
    if (page === "investor") {
      const { data } = await db.from("data_rooms").select("name");
      $("message").textContent = data?.length
        ? `You have access to ${data[0].name}.`
        : "Your access is not active. Contact the administrator.";
    }
    $("signout").onclick = async () => {
      await db.auth.signOut();
      go("/login.html");
    };
    document.querySelector("main").hidden = false;
  })();