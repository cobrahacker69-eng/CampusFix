import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { MAX_ATTACHMENT_BYTES, validateUploadedImage } from "@/lib/security/file-validation";
import { sanitizeFilename } from "@/lib/security/sanitize";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { data: issue } = await supabase
    .from("issues")
    .select("id, campus_id, reporter_id")
    .eq("id", id)
    .eq("campus_id", ctx.campus.id)
    .maybeSingle();

  if (!issue) {
    return NextResponse.json({ error: "Issue not found" }, { status: 404 });
  }

  if (issue.reporter_id !== ctx.user.id && ctx.role !== "ADMINISTRATOR") {
    return NextResponse.json(
      { error: "Only the issue reporter or an administrator can upload attachments." },
      { status: 403 }
    );
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing file" }, { status: 400 });
  }

  const buffer = await file.arrayBuffer();
  const validation = validateUploadedImage(buffer, file.type, MAX_ATTACHMENT_BYTES);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const safeName = sanitizeFilename(file.name);
  const sha256 = crypto.createHash("sha256").update(Buffer.from(buffer)).digest("hex");
  const storagePath = `${ctx.user.id}/${id}/${Date.now()}-${safeName}`;

  const { error: uploadErr } = await supabase.storage
    .from("issue-attachments")
    .upload(storagePath, buffer, {
      contentType: validation.detectedMime,
      upsert: false,
    });

  if (uploadErr) {
    return NextResponse.json({ error: uploadErr.message }, { status: 400 });
  }

  const { data: record, error: metaErr } = await supabase
    .from("issue_attachments")
    .insert({
      campus_id: ctx.campus.id,
      issue_id: id,
      uploaded_by: ctx.user.id,
      storage_path: storagePath,
      file_name: safeName,
      mime_type: validation.detectedMime,
      size_bytes: validation.sizeBytes,
      sha256,
    })
    .select("*")
    .single();

  if (metaErr) {
    await supabase.storage.from("issue-attachments").remove([storagePath]);
    return NextResponse.json({ error: metaErr.message }, { status: 400 });
  }

  return NextResponse.json({ attachment: record }, { status: 201 });
}
