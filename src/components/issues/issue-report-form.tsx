"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  CheckCircle2,
  FileImage,
  Info,
  Loader2,
  Layers,
  ShieldAlert,
  ThumbsUp,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { evaluateIssuePriority } from "@/lib/intelligence/priority";
import { ISSUE_STATUS_META, PRIORITY_META } from "@/lib/issues/constants";
import { createIssueSchema } from "@/lib/validators/issues";
import type {
  Asset,
  Building,
  CampusLocation,
  IssueCategory,
  IssuePriority,
  IssueStatus,
} from "@/types/domain";
import { z } from "zod";

type FormValues = z.infer<typeof createIssueSchema>;

interface DuplicateMatch {
  issue_id: string;
  reference_code: string;
  title: string;
  status: IssueStatus;
  priority: IssuePriority;
  confirmation_count: number;
  created_at: string;
  building_name: string;
  location_label: string;
  category_name: string;
  similarity_score: number;
}

export function IssueReportForm({
  buildings,
  locations,
  assets,
  categories,
  emergencyPhone,
  emergencyNote,
  prefillLocationId,
  prefillAssetId,
  prefillBuildingId,
}: {
  buildings: Building[];
  locations: CampusLocation[];
  assets: Asset[];
  categories: IssueCategory[];
  emergencyPhone: string;
  emergencyNote: string;
  prefillLocationId?: string | null;
  prefillAssetId?: string | null;
  prefillBuildingId?: string | null;
}) {
  const router = useRouter();
  const [idempotencyKey] = React.useState<string>(() =>
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : "client-idempotency-fallback"
  );

  const prefillAsset = prefillAssetId ? assets.find((a) => a.id === prefillAssetId) : undefined;
  const effectiveLocationId = prefillAsset?.location_id ?? prefillLocationId ?? "";
  const prefillLoc = effectiveLocationId
    ? locations.find((l) => l.id === effectiveLocationId)
    : undefined;

  const [files, setFiles] = React.useState<File[]>([]);
  const [duplicates, setDuplicates] = React.useState<DuplicateMatch[]>([]);
  const [checkingDups, setCheckingDups] = React.useState(false);
  const [confirmingId, setConfirmingId] = React.useState<string | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(createIssueSchema),
    defaultValues: {
      title: "",
      description: "",
      categoryId: prefillAsset?.category_id ?? "",
      buildingId: prefillLoc?.building_id ?? prefillBuildingId ?? buildings[0]?.id ?? "",
      locationId: prefillLoc?.id ?? "",
      assetId: prefillAsset?.id ?? "",
      floorLabel: prefillLoc?.floor_label ?? "",
      unregisteredRoomCode: "",
      customLocationNote: "",
      userUrgency: "MEDIUM",
    },
  });

  const watched = useWatch({ control: form.control });
  const selectedBuildingId = watched.buildingId ?? "";
  const selectedLocationId = watched.locationId ?? "";
  const selectedAssetId = watched.assetId ?? "";
  const selectedCategoryId = watched.categoryId ?? "";
  const watchedTitle = watched.title ?? "";
  const watchedDescription = watched.description ?? "";
  const watchedUrgency = watched.userUrgency ?? "MEDIUM";

  const filteredLocations = React.useMemo(
    () => locations.filter((l) => l.building_id === selectedBuildingId),
    [locations, selectedBuildingId]
  );

  const filteredAssets = React.useMemo(() => {
    if (selectedLocationId) {
      return assets.filter((a) => a.location_id === selectedLocationId);
    }
    const locIds = new Set(filteredLocations.map((l) => l.id));
    return assets.filter((a) => locIds.has(a.location_id));
  }, [assets, filteredLocations, selectedLocationId]);

  const selectedCategory = categories.find((c) => c.id === selectedCategoryId);
  const selectedLocation = locations.find((l) => l.id === selectedLocationId);
  const selectedAsset = assets.find((a) => a.id === selectedAssetId);

  // Live explainable priority preview
  const priorityPreview = React.useMemo(() => {
    if (!selectedCategory) return null;
    return evaluateIssuePriority({
      title: watchedTitle || "",
      description: watchedDescription || "",
      categoryName: selectedCategory.name,
      baseSafetyRisk: selectedCategory.base_safety_risk,
      isSafetySensitive: selectedCategory.is_safety_sensitive,
      categorySafetyGuidance: selectedCategory.safety_guidance,
      locationCriticality: selectedLocation?.criticality ?? "MEDIUM",
      assetCriticality: selectedAsset?.criticality ?? null,
      userUrgency: watchedUrgency,
      confirmationCount: 1,
      slaTargetHours: selectedCategory.default_sla_hours,
    });
  }, [
    selectedCategory,
    selectedLocation,
    selectedAsset,
    watchedTitle,
    watchedDescription,
    watchedUrgency,
  ]);

  const canCheckDuplicates =
    Boolean(selectedBuildingId && selectedCategoryId) &&
    (watchedTitle.trim().length >= 4 || Boolean(selectedAssetId) || Boolean(selectedLocationId));

  // Debounced duplicate search
  React.useEffect(() => {
    if (!canCheckDuplicates) {
      return;
    }

    const timer = setTimeout(async () => {
      setCheckingDups(true);
      try {
        const res = await fetch("/api/issues/duplicates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            buildingId: selectedBuildingId,
            locationId: selectedLocationId || null,
            assetId: selectedAssetId || null,
            categoryId: selectedCategoryId,
            title: watchedTitle,
            description: watchedDescription,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setDuplicates(data.duplicates ?? []);
        }
      } finally {
        setCheckingDups(false);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [
    canCheckDuplicates,
    selectedBuildingId,
    selectedLocationId,
    selectedAssetId,
    selectedCategoryId,
    watchedTitle,
    watchedDescription,
  ]);

  const visibleDuplicates = canCheckDuplicates ? duplicates : [];

  const handleConfirmExisting = async (issueId: string) => {
    setConfirmingId(issueId);
    try {
      const res = await fetch(`/api/issues/${issueId}/confirm`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Could not confirm issue.");
        return;
      }
      toast.success(
        `Confirmed ${data.reference_code} (${data.confirmation_count} total confirmations).`
      );
      router.push(`/issues/${issueId}`);
    } finally {
      setConfirmingId(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    const valid = picked.filter((f) => {
      if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) {
        toast.error(`${f.name}: Only JPEG, PNG, and WEBP images are supported.`);
        return false;
      }
      if (f.size > 5 * 1024 * 1024) {
        toast.error(`${f.name}: Exceeds 5 MB limit.`);
        return false;
      }
      return true;
    });
    setFiles((prev) => [...prev, ...valid].slice(0, 4));
  };

  const onSubmit = async (values: FormValues) => {
    setSubmitError(null);
    const res = await fetch("/api/issues", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...values,
        locationId: values.locationId || null,
        assetId: values.assetId || null,
        customLocationNote: values.customLocationNote || null,
        idempotencyKey,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      setSubmitError(data.error ?? "Failed to submit issue.");
      return;
    }

    const issueId = data.issue.id as string;

    // Upload optional attachments sequentially
    for (const file of files) {
      const fd = new FormData();
      fd.append("file", file);
      const upRes = await fetch(`/api/issues/${issueId}/attachments`, {
        method: "POST",
        body: fd,
      });
      if (!upRes.ok) {
        const upErr = await upRes.json().catch(() => ({}));
        toast.warning(`Attachment "${file.name}" skipped: ${upErr.error ?? "upload error"}`);
      }
    }

    toast.success(`Issue ${data.issue.reference_code} submitted`);
    router.push(`/issues/${issueId}?created=1`);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="lg:col-span-8">
        <Card>
          <CardHeader>
            <CardTitle>Submit Maintenance Issue</CardTitle>
            <CardDescription>
              Provide clear location and problem details. Potential duplicate issues are checked
              automatically before submission.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {submitError && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="issue-title">Issue Title *</Label>
                <Input
                  id="issue-title"
                  placeholder="e.g., Overhead projector HDMI port failing in Lecture Hall 204"
                  {...form.register("title")}
                />
                {form.formState.errors.title && (
                  <p className="text-xs text-red-500">{form.formState.errors.title.message}</p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="issue-category">Category &amp; Subcategory *</Label>
                  <Select id="issue-category" {...form.register("categoryId")}>
                    <option value="">Select a maintenance category…</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name} — {cat.subcategory}
                      </option>
                    ))}
                  </Select>
                  {form.formState.errors.categoryId && (
                    <p className="text-xs text-red-500">
                      Please select a maintenance category.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="issue-urgency">Reported Urgency *</Label>
                  <Select id="issue-urgency" {...form.register("userUrgency")}>
                    <option value="LOW">Low — Minor inconvenience</option>
                    <option value="MEDIUM">Medium — Affects normal usage</option>
                    <option value="HIGH">High — Significant disruption</option>
                    <option value="CRITICAL">Critical — Severe hazard / outage</option>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="issue-building">Building *</Label>
                  <Select
                    id="issue-building"
                    {...form.register("buildingId", {
                      onChange: () => {
                        form.setValue("locationId", "");
                        form.setValue("assetId", "");
                      },
                    })}
                  >
                    {buildings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} · {b.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="issue-location">Room / Location</Label>
                  <Select
                    id="issue-location"
                    {...form.register("locationId", {
                      onChange: (e) => {
                        const loc = locations.find((l) => l.id === e.target.value);
                        if (loc) form.setValue("floorLabel", loc.floor_label);
                        form.setValue("assetId", "");
                      },
                    })}
                  >
                    <option value="">Common area / Specify manually</option>
                    {filteredLocations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.room_code} · {l.name}
                        {l.is_private_residential ? " (Private)" : ""}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="issue-floor">Floor *</Label>
                  <Input
                    id="issue-floor"
                    placeholder="e.g., Ground Floor or 2nd Floor"
                    {...form.register("floorLabel")}
                  />
                  {form.formState.errors.floorLabel && (
                    <p className="text-xs text-red-500">
                      {form.formState.errors.floorLabel.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="issue-asset">Affected Asset (Optional)</Label>
                  <Select id="issue-asset" {...form.register("assetId")}>
                    <option value="">No specific asset / general facility</option>
                    {filteredAssets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.asset_tag} · {a.name}
                      </option>
                    ))}
                  </Select>
                </div>

                {!selectedLocationId ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="issue-unregistered-room">
                      Unlisted Room Code (Optional — sends to Admin verification)
                    </Label>
                    <Input
                      id="issue-unregistered-room"
                      placeholder="e.g., ESB-214 or AB702"
                      {...form.register("unregisteredRoomCode")}
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label htmlFor="issue-loc-note">Exact Spot Note (Optional)</Label>
                    <Input
                      id="issue-loc-note"
                      placeholder="Near podium console / north exit"
                      {...form.register("customLocationNote")}
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="issue-desc">Detailed Description *</Label>
                <Textarea
                  id="issue-desc"
                  rows={4}
                  placeholder="Describe symptoms, safety risks, when it started, and impact on classes or residents…"
                  {...form.register("description")}
                />
                {form.formState.errors.description && (
                  <p className="text-xs text-red-500">
                    {form.formState.errors.description.message}
                  </p>
                )}
              </div>

              {/* Photo Upload */}
              <div className="space-y-2">
                <Label>Supporting Photos (Optional, max 4 · JPEG/PNG/WEBP ≤ 5 MB)</Label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border bg-secondary/30 p-5 text-center hover:border-emerald-500/50 transition-colors">
                  <UploadCloud className="h-6 w-6 text-emerald-500" />
                  <span className="mt-2 text-xs font-medium">
                    Click to attach inspection photos
                  </span>
                  <span className="mt-0.5 text-[11px] text-muted-foreground">
                    Stored in private bucket; accessible only to you, assigned technician, and admins
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>

                {files.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {files.map((f, idx) => (
                      <span
                        key={`${f.name}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary px-2.5 py-1 text-xs"
                      >
                        <FileImage className="h-3.5 w-3.5 text-emerald-500" />
                        <span className="max-w-[160px] truncate">{f.name}</span>
                        <button
                          type="button"
                          onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-muted-foreground hover:text-foreground"
                          aria-label={`Remove ${f.name}`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <Link
                  href="/issues"
                  className="inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-medium hover:bg-secondary"
                >
                  Cancel
                </Link>
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Submit Maintenance Report
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Right Rail: Priority Intelligence + Smart Duplicate Suggestions */}
      <div className="space-y-5 lg:col-span-4">
        {priorityPreview && (
          <Card
            className={
              priorityPreview.safetyFlagged ? "border-red-500/40 bg-red-500/5" : undefined
            }
          >
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm">Priority Recommendation</CardTitle>
                <Badge variant={PRIORITY_META[priorityPreview.recommendedPriority].variant}>
                  {PRIORITY_META[priorityPreview.recommendedPriority].label}
                </Badge>
              </div>
              <CardDescription className="text-xs">
                Deterministic rule-based urgency evaluation
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <ul className="space-y-1.5 text-muted-foreground">
                {priorityPreview.reasons.map((r) => (
                  <li key={r} className="flex items-start gap-1.5">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>

              {priorityPreview.safetyFlagged && (
                <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-red-600 dark:text-red-300">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <ShieldAlert className="h-4 w-4" />
                    Safety Guidance
                  </div>
                  <p className="mt-1 leading-relaxed">{priorityPreview.safetyGuidance}</p>
                  <p className="mt-1.5 font-mono text-[11px] font-semibold">{emergencyPhone}</p>
                </div>
              )}

              <p className="text-[11px] text-muted-foreground">{emergencyNote}</p>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Layers className="h-4 w-4 text-emerald-500" />
              Similar Active Issues
            </CardTitle>
            <CardDescription className="text-xs">
              Confirm an existing report if this matches your issue—no duplicate ticket needed.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {checkingDups ? (
              <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Checking active campus reports…
              </div>
            ) : visibleDuplicates.length === 0 ? (
              <div className="flex items-center gap-2 rounded-lg border border-border bg-secondary/40 p-3 text-xs text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                <span>No matching active issues detected yet.</span>
              </div>
            ) : (
              visibleDuplicates.map((dup) => (
                <div key={dup.issue_id} className="rounded-lg border border-border p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-emerald-500">
                      {dup.reference_code}
                    </span>
                    <Badge variant={ISSUE_STATUS_META[dup.status].variant}>
                      {ISSUE_STATUS_META[dup.status].label}
                    </Badge>
                  </div>
                  <p className="mt-1 font-medium text-foreground">{dup.title}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {dup.location_label} · {dup.confirmation_count} confirmation(s)
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={confirmingId === dup.issue_id}
                      onClick={() => handleConfirmExisting(dup.issue_id)}
                      className="h-7 text-[11px]"
                    >
                      <ThumbsUp className="h-3 w-3" />
                      {confirmingId === dup.issue_id ? "Confirming…" : "Confirm Existing Issue"}
                    </Button>
                    <Link
                      href={`/issues/${dup.issue_id}`}
                      className="text-[11px] font-medium text-emerald-500 hover:underline"
                    >
                      Inspect
                    </Link>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
