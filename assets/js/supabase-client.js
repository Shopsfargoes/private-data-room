// Invite and reset links must land on the set-password page.
if (/type=(invite|recovery)/.test(location.hash) && document.body.dataset.page !== "set-password") {
  location.replace("/set-password.html" + location.hash);
} else {
  window.db = window.supabase.createClient(
    window.APP_CONFIG.supabaseUrl, window.APP_CONFIG.supabaseKey);
}