// Invite and reset links must land on the set-password page.
if (/type=(invite|recovery)/.test(location.hash) && document.body.dataset.page !== "set-password") {
  location.replace("/set-password.html" + location.hash);
} else {
  window.db = window.supabase.createClient(
    window.APP_CONFIG.supabaseUrl, window.APP_CONFIG.supabaseKey);

  // Admin pages need the verification code.
  if (["admin", "investors", "audit", "archive"].includes(document.body.dataset.page)) {
    window.db.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => {
      if (data?.currentLevel === "aal1") location.replace("/mfa.html");
    });
  }
}