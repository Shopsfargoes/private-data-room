(() => {
    if (!window.db) return;
    const $ = (id) => document.getElementById(id);
    $("form").onsubmit = async (e) => {
      e.preventDefault();
      const { error } = await db.auth.resetPasswordForEmail($("email").value,
        { redirectTo: `${location.origin}/set-password.html` });
      // The same wording either way, so nobody can find out which emails have accounts.
      $("message").textContent = error?.status === 429
        ? "Too many requests. Try again later."
        : "If that email has an account, a reset link is on its way.";
    };
  })();