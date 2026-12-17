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

  const { id: workOrderId } = await context.params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { data: wo } = await supabase
    .from("work_orders")
    .select("id, campus_id, issue_id, technician_id")
    .eq("id", workOrderId)
    .eq("campus_id", ctx.campus.id)
    .maybeSingle();

  if (!wo) {
    return NextResponse.json({ error: "Work order not found" }, { status: 404 });
  }

  if (wo.technician_id !== ctx.user.id && ctx.role !== "ADMINISTRATOR") {
    return NextResponse.json(
      { error: "Only the assigned technician or an administrator can upload repair evidence." },
      { status: 403 }
    );
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  const notes = typeof formData?.get("notes") === "string" ? String(formData.get("notes")).slice(0, 500) : null;

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing evidence image file" }, { status: 400 });
  }

  const buffer = await file.arrayBuffer();
  const check = validateUploadedImage(buffer, file.type, MAX_ATTACHMENT_BYTES);
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: 400 });
  }

  const safeName = sanitizeFilename(file.name);
  const storagePath = `${ctx.user.id}/${wo.issue_id}/${Date.now()}-${safeName}`;

  const { error: uploadErr } = await supabase.storage
    .from("repair-evidence")
    .upload(storagePath, buffer, {
      contentType: check.detectedMime,
      upsert: false,
    });

  if (uploadErr) {
    return NextResponse.json({ error: uploadErr.message }, { status: 400 });
  }

  const { data: evidence, error: metaErr } = await supabase
    .from("repair_evidence")
    .insert({
      campus_id: ctx.campus.id,
      work_order_id: workOrderId,
      issue_id: wo.issue_id,
      uploaded_by: ctx.user.id,
      storage_path: storagePath,
      file_name: safeName,
      mime_type: check.detectedMime,
      size_bytes: check.sizeBytes,
      notes,
    })
    .select("*")
    .single();

  if (metaErr) {
    await supabase.storage.from("repair-evidence").remove([storagePath]);
    return NextResponse.json({ error: metaErr.message }, { status: 400 });
  }

  return NextResponse.json({ evidence }, { status: 201 });
}
