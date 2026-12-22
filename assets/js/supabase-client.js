(async () => {
  const status = document.getElementById("status");
  const { supabaseUrl, supabaseKey } = window.APP_CONFIG;
  try {
    if (!supabaseKey.startsWith("sb_publishable_") || supabaseKey.endsWith("REPLACE_ME")) {
      throw new Error("Add your publishable key to assets/js/config.js");
    }
    window.db = window.supabase.createClient(supabaseUrl, supabaseKey);
    const res = await fetch(`${supabaseUrl}/auth/v1/settings`, { headers: { apikey: supabaseKey } });
    if (!res.ok) throw new Error(`Supabase returned ${res.status}`);
    status.textContent = "Connected to Supabase.";
  } catch (err) {
    status.textContent = `Not connected: ${err.message}`;
  }
})();
