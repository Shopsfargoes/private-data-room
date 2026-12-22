import { createClient } from "npm:@supabase/supabase-js@2";

const site = Deno.env.get("SITE_URL")!;
const cors = {
  "Access-Control-Allow-Origin": site,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: object, status = 200) =>
  Response.json(body, { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, keys.default);

  const token = req.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
  const { data: { user } } = await admin.auth.getUser(token);
  if (!user) return reply({ error: "Sign in first" }, 401);
  const { data: me } = await admin.from("profiles").select("role").eq("id", user.id).single();
  if (me?.role !== "admin") return reply({ error: "Admins only" }, 403);

  const { email } = await req.json();
  const { error } = await admin.auth.admin.inviteUserByEmail(email,
    { redirectTo: `${site}/set-password.html` });
  return error ? reply({ error: error.message }, 400) : reply({ ok: true });
});