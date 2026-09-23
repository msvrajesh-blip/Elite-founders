// 01 — Supabase configuration and availability checks

const SUPABASE_URL = "https://npsavcypmxmluoivcufg.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_RqGwY3QOP-y36XRgx-cKGw_7zvxbf2D";
let efSupabase = null;

// Never let a blocked CDN stop the rest of the website UI from working.
if (window.supabase && typeof window.supabase.createClient === "function") {
  efSupabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
} else {
  console.warn("Supabase library did not load. UI navigation still works, but account/database actions need an internet connection.");
}

function requireSupabase() {
  if (efSupabase) return true;
  toast("Supabase is not loaded. Check your internet connection and reload the page.");
  return false;
}
