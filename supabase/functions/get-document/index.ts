import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("SITE_URL")!,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const fail = (error: string, status: number) =>
  Response.json({ error }, { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const secret = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!).default;
  const publishable = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")!).default;
  const auth = req.headers.get("Authorization") ?? "";
  const admin = createClient(url, secret);
  const asUser = createClient(url, publishable, { global: { headers: { Authorization: auth } } });

  const { data: { user } } = await admin.auth.getUser(auth.replace("Bearer ", ""));
  if (!user) return fail("Sign in first", 401);
  const { id, mode, version } = await req.json();

  // Row Level Security decides whether this user can see the document.
  const { data: doc } = await asUser.from("documents")
    .select("id,data_room_id,current_version_id").eq("id", id).is("deleted_at", null).maybeSingle();
  if (!doc) return fail("Not available", 404);

  const { data: me } = await admin.from("profiles").select("role").eq("id", user.id).single();
  const isAdmin = me?.role === "admin";
  const { data: file } = await admin.from("document_versions")
    .select("storage_path,original_filename").eq("document_id", id)
    .eq("id", isAdmin && version ? version : doc.current_version_id).single();
  if (!file) return fail("Not available", 404);

  const allowed = isAdmin || (await asUser.rpc("can_download", { p_doc: id })).data === true;
  const previewable = /\.(pdf|png|jpe?g|txt|csv)$/i.test(file.original_filename);
  if (!allowed && (mode !== "preview" || !previewable)) return fail("Download not permitted", 403);

  const { data: blob, error } = await admin.storage.from("documents").download(file.storage_path);
  if (error) return fail("File unavailable", 500);
  const log = await admin.from("audit_logs").insert({
    actor_user_id: user.id, data_room_id: doc.data_room_id,
    action: mode === "preview" ? "document.preview" : "document.download",
    resource_type: "document", resource_id: id,
  });
  if (log.error) return fail("Could not record access", 500);
  return new Response(blob, { headers: { ...cors,
    "Content-Type": "application/octet-stream", "Cache-Control": "no-store" } });
});