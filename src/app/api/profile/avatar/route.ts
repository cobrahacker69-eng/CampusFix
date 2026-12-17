import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { MAX_AVATAR_BYTES, validateUploadedImage } from "@/lib/security/file-validation";

export async function POST(request: Request) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing image file" }, { status: 400 });
  }

  const buffer = await file.arrayBuffer();
  const check = validateUploadedImage(buffer, file.type, MAX_AVATAR_BYTES);
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: 400 });
  }

  const storagePath = `${ctx.user.id}/avatar-${Date.now()}.${check.extension}`;

  if (ctx.profile.avatar_path) {
    await supabase.storage.from("profile-avatars").remove([ctx.profile.avatar_path]);
  }

  const { error: uploadErr } = await supabase.storage
    .from("profile-avatars")
    .upload(storagePath, buffer, {
      contentType: check.detectedMime,
      upsert: true,
    });

  if (uploadErr) {
    return NextResponse.json({ error: uploadErr.message }, { status: 400 });
  }

  const { error: profileErr } = await supabase
    .from("profiles")
    .update({ avatar_path: storagePath })
    .eq("id", ctx.user.id);

  if (profileErr) {
    return NextResponse.json({ error: profileErr.message }, { status: 400 });
  }

  const { data: signed } = await supabase.storage
    .from("profile-avatars")
    .createSignedUrl(storagePath, 3600);

  return NextResponse.json({ avatarPath: storagePath, avatarUrl: signed?.signedUrl ?? null });
}

export async function DELETE() {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  if (ctx.profile.avatar_path) {
    await supabase.storage.from("profile-avatars").remove([ctx.profile.avatar_path]);
  }

  const { error } = await supabase
    .from("profiles")
    .update({ avatar_path: null })
    .eq("id", ctx.user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
