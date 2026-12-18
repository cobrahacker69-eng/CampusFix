"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Info,
  Layers,
  Loader2,
  RefreshCw,
  Save,
  ShieldAlert,
  ThumbsUp,
  Trash2,
  UploadCloud,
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
  userId,
  campusId,
  campusName,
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
  userId: string;
  campusId: string;
  campusName: string;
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
  const draftKey = `cf_issue_draft_${userId}_${campusId}`;
  const [step, setStep] = React.useState<1 | 2 | 3>(1);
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
  const [draftRestored, setDraftRestored] = React.useState<boolean>(() => {
    if (typeof window === "undefined" || prefillLocationId || prefillAssetId || prefillBuildingId) {
      return false;
    }
    try {
      return Boolean(window.localStorage.getItem(`cf_issue_draft_${userId}_${campusId}`));
    } catch {
      return false;
    }
  });
  const replaceInputRef = React.useRef<HTMLInputElement | null>(null);
  const [replaceIndex, setReplaceIndex] = React.useState<number | null>(null);
  const [locationFilter, setLocationFilter] = React.useState("");
  const [draggingOver, setDraggingOver] = React.useState(false);

  const previewUrls = React.useMemo(
    () => (typeof window !== "undefined" ? files.map((f) => URL.createObjectURL(f)) : []),
    [files]
  );

  React.useEffect(() => {
    return () => {
      for (const u of previewUrls) URL.revokeObjectURL(u);
    };
  }, [previewUrls]);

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

  // Restore privacy-safe user+campus scoped draft if no QR/map prefill was passed
  React.useEffect(() => {
    if (!draftRestored) return;
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (!raw) return;
      const saved = JSON.parse(raw) as Partial<FormValues>;
      if (saved && typeof saved === "object") {
        form.reset({
          title: saved.title ?? "",
          description: saved.description ?? "",
          categoryId: saved.categoryId ?? "",
          buildingId: saved.buildingId ?? buildings[0]?.id ?? "",
          locationId: saved.locationId ?? "",
          assetId: saved.assetId ?? "",
          floorLabel: saved.floorLabel ?? "",
          unregisteredRoomCode: saved.unregisteredRoomCode ?? "",
          customLocationNote: saved.customLocationNote ?? "",
          userUrgency: saved.userUrgency ?? "MEDIUM",
        });
      }
    } catch {
      // Ignore malformed draft
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey, draftRestored]);

  const watched = useWatch({ control: form.control });
  const selectedBuildingId = watched.buildingId ?? "";
  const selectedLocationId = watched.locationId ?? "";
  const selectedAssetId = watched.assetId ?? "";
  const selectedCategoryId = watched.categoryId ?? "";
  const watchedTitle = watched.title ?? "";
  const watchedDescription = watched.description ?? "";
  const watchedUrgency = watched.userUrgency ?? "MEDIUM";

  const saveDraft = (silent = false) => {
    try {
      const vals = form.getValues();
      window.localStorage.setItem(draftKey, JSON.stringify(vals));
      if (!silent) toast.success("Draft saved locally for this campus.");
    } catch {
      if (!silent) toast.error("Could not save draft in browser storage.");
    }
  };

  const discardDraft = () => {
    try {
      window.localStorage.removeItem(draftKey);
    } catch {}
    setDraftRestored(false);
    form.reset({
      title: "",
      description: "",
      categoryId: "",
      buildingId: buildings[0]?.id ?? "",
      locationId: "",
      assetId: "",
      floorLabel: "",
      unregisteredRoomCode: "",
      customLocationNote: "",
      userUrgency: "MEDIUM",
    });
    setFiles([]);
    setStep(1);
    toast.success("Draft cleared.");
  };

  const filteredLocations = React.useMemo(() => {
    const q = locationFilter.trim().toLowerCase();
    return locations.filter((l) => {
      if (l.building_id !== selectedBuildingId) return false;
      if (q && !`${l.room_code} ${l.name} ${l.floor_label}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [locations, selectedBuildingId, locationFilter]);

  const filteredAssets = React.useMemo(() => {
    if (selectedLocationId) {
      return assets.filter((a) => a.location_id === selectedLocationId);
    }
    const locIds = new Set(filteredLocations.map((l) => l.id));
    return assets.filter((a) => locIds.has(a.location_id));
  }, [assets, filteredLocations, selectedLocationId]);

  const selectedBuilding = buildings.find((b) => b.id === selectedBuildingId);
  const selectedCategory = categories.find((c) => c.id === selectedCategoryId);
  const selectedLocation = locations.find((l) => l.id === selectedLocationId);
  const selectedAsset = assets.find((a) => a.id === selectedAssetId);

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

  React.useEffect(() => {
    if (!canCheckDuplicates) return;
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
      try {
        window.localStorage.removeItem(draftKey);
      } catch {}
      toast.success(
        `Confirmed ${data.reference_code} (${data.confirmation_count} total confirmations).`
      );
      router.push(`/issues/${issueId}`);
    } finally {
      setConfirmingId(null);
    }
  };

  const validateFile = (f: File) => {
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) {
      toast.error(`${f.name}: Only JPEG, PNG, and WEBP images are supported.`);
      return false;
    }
    if (f.size > 5 * 1024 * 1024) {
      toast.error(`${f.name}: Exceeds 5 MB limit.`);
      return false;
    }
    return true;
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []).filter(validateFile);
    setFiles((prev) => [...prev, ...picked].slice(0, 4));
    e.target.value = "";
  };

  const handleReplaceFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (picked && replaceIndex !== null && validateFile(picked)) {
      setFiles((prev) => prev.map((item, idx) => (idx === replaceIndex ? picked : item)));
    }
    setReplaceIndex(null);
    e.target.value = "";
  };

  const goNext = async () => {
    if (step === 1) {
      const ok = await form.trigger(["buildingId", "floorLabel"]);
      if (ok) {
        saveDraft(true);
        setStep(2);
      }
      return;
    }
    if (step === 2) {
      const ok = await form.trigger(["categoryId", "title", "description"]);
      if (ok) {
        saveDraft(true);
        setStep(3);
      }
    }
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

    try {
      window.localStorage.removeItem(draftKey);
    } catch {}
    toast.success(`Issue ${data.issue.reference_code} submitted`);
    router.push(`/issues/${issueId}?created=1`);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="lg:col-span-8">
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Guided Maintenance Report</CardTitle>
                <CardDescription>
                  Active campus: <span className="font-medium text-foreground">{campusName}</span>
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => saveDraft(false)}>
                  <Save className="h-3.5 w-3.5" />
                  Save Draft
                </Button>
                {draftRestored && (
                  <Button type="button" size="sm" variant="ghost" onClick={discardDraft}>
                    Discard Draft
                  </Button>
                )}
              </div>
            </div>

            {/* 3-Step Indicator */}
            <div className="grid grid-cols-3 gap-2 pt-3">
              {(
                [
                  { n: 1, title: "1. Location" },
                  { n: 2, title: "2. Problem & Photos" },
                  { n: 3, title: "3. Review & Submit" },
                ] as const
              ).map((s) => (
                <button
                  key={s.n}
                  type="button"
                  onClick={() => {
                    if (s.n < step) setStep(s.n);
                  }}
                  className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                    step === s.n
                      ? "border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                      : step > s.n
                        ? "border-emerald-500/30 bg-secondary/50 text-foreground cursor-pointer"
                        : "border-border text-muted-foreground"
                  }`}
                >
                  {s.title}
                </button>
              ))}
            </div>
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

            <input
              ref={replaceInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleReplaceFile}
            />

            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" noValidate>
              {/* STEP 1: LOCATION */}
              {step === 1 && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="issue-loc-filter">Quick Room Search (Optional)</Label>
                    <Input
                      id="issue-loc-filter"
                      value={locationFilter}
                      onChange={(e) => setLocationFilter(e.target.value)}
                      placeholder="Filter rooms in selected building by code or name (e.g., AB807B, ESB-SH1)…"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                      <Label htmlFor="issue-location">Room / Facility</Label>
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
                        <option value="">Common area / Room not listed</option>
                        {filteredLocations.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.room_code} · {l.name}
                            {l.capacity != null ? ` (${l.capacity} seats)` : ""}
                            {l.is_private_residential ? " (Private)" : ""}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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

                  <div className="flex justify-end pt-2">
                    <Button type="button" onClick={() => void goNext()}>
                      Next: Problem &amp; Photos
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}

              {/* STEP 2: PROBLEM & PHOTOS */}
              {step === 2 && (
                <div className="space-y-4">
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

                  <div className="space-y-2">
                    <Label>Supporting Photos (Optional, max 4 · JPEG/PNG/WEBP ≤ 5 MB)</Label>
                    <label
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDraggingOver(true);
                      }}
                      onDragLeave={() => setDraggingOver(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDraggingOver(false);
                        const dropped = Array.from(e.dataTransfer.files ?? []).filter(validateFile);
                        if (dropped.length > 0) {
                          setFiles((prev) => [...prev, ...dropped].slice(0, 4));
                        }
                      }}
                      className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed p-4 text-center transition-colors ${
                        draggingOver
                          ? "border-emerald-500 bg-emerald-500/10"
                          : "border-border bg-secondary/30 hover:border-emerald-500/50"
                      }`}
                    >
                      <UploadCloud className="h-6 w-6 text-emerald-500" />
                      <span className="mt-1.5 text-xs font-medium">
                        Drag &amp; drop, attach, or capture inspection photos
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        capture="environment"
                        multiple
                        className="hidden"
                        onChange={handleFileChange}
                      />
                    </label>
                    {files.length > 0 && (
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {files.map((f, idx) => (
                          <div
                            key={`${f.name}-${idx}`}
                            className="overflow-hidden rounded-lg border border-border bg-card p-1.5 text-[11px]"
                          >
                            {previewUrls[idx] && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={previewUrls[idx]}
                                alt={f.name}
                                className="h-20 w-full rounded object-cover"
                              />
                            )}
                            <p className="mt-1 truncate font-medium">{f.name}</p>
                            <div className="mt-1 flex items-center justify-between gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setReplaceIndex(idx);
                                  replaceInputRef.current?.click();
                                }}
                                className="inline-flex items-center gap-0.5 text-[10px] text-emerald-500 hover:underline cursor-pointer"
                              >
                                <RefreshCw className="h-2.5 w-2.5" />
                                Replace
                              </button>
                              <button
                                type="button"
                                onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                                className="inline-flex items-center gap-0.5 text-[10px] text-red-500 hover:underline cursor-pointer"
                                aria-label={`Remove ${f.name}`}
                              >
                                <Trash2 className="h-2.5 w-2.5" />
                                Remove
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <Button type="button" variant="outline" onClick={() => setStep(1)}>
                      <ArrowLeft className="h-4 w-4" />
                      Back: Location
                    </Button>
                    <Button type="button" onClick={() => void goNext()}>
                      Next: Review &amp; Submit
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}

              {/* STEP 3: REVIEW & SUBMIT */}
              {step === 3 && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-border bg-secondary/30 p-4 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm text-foreground">{watchedTitle}</span>
                      <Badge variant={PRIORITY_META[watchedUrgency].variant}>
                        {PRIORITY_META[watchedUrgency].label} Urgency
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">{watchedDescription}</p>
                    <div className="grid grid-cols-1 gap-1.5 border-t border-border pt-2 sm:grid-cols-2">
                      <div>
                        <span className="text-muted-foreground">Building: </span>
                        <span className="font-medium">
                          {selectedBuilding?.code} · {selectedBuilding?.name}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Floor / Room: </span>
                        <span className="font-medium">
                          {watched.floorLabel}
                          {selectedLocation
                            ? ` · ${selectedLocation.room_code} (${selectedLocation.name})`
                            : watched.unregisteredRoomCode
                              ? ` · Unlisted (${watched.unregisteredRoomCode})`
                              : ""}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Category: </span>
                        <span className="font-medium">
                          {selectedCategory
                            ? `${selectedCategory.name} — ${selectedCategory.subcategory}`
                            : "Not selected"}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Attachments: </span>
                        <span className="font-medium">{files.length} photo(s)</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <Button type="button" variant="outline" onClick={() => setStep(2)}>
                      <ArrowLeft className="h-4 w-4" />
                      Back: Problem
                    </Button>
                    <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
                      {form.formState.isSubmitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Submitting &amp; Uploading…
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-4 w-4" />
                          Submit Maintenance Report
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              )}
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Right Intelligence Sidebar: Explainable Priority + Duplicate Prevention */}
      <div className="space-y-6 lg:col-span-4">
        {priorityPreview && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Layers className="h-4 w-4 text-emerald-500" />
                Explainable Priority Preview
              </CardTitle>
              <CardDescription>
                Rule-based triage recommendation (never opaque)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Recommended Priority</span>
                <Badge variant={PRIORITY_META[priorityPreview.recommendedPriority].variant}>
                  {PRIORITY_META[priorityPreview.recommendedPriority].label}
                </Badge>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Target SLA</span>
                <span className="font-medium">
                  {selectedCategory?.default_sla_hours ?? 48} hours
                </span>
              </div>
              <ul className="space-y-1.5 border-t border-border pt-2.5 text-xs text-muted-foreground">
                {priorityPreview.reasons.map((r) => (
                  <li key={r} className="flex items-start gap-1.5">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        {priorityPreview?.safetyFlagged && (
          <Card className="border-red-500/40 bg-red-500/10">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm text-red-500">
                <ShieldAlert className="h-4 w-4" />
                Safety Guidance
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <p>{priorityPreview.safetyGuidance}</p>
              <p className="font-medium text-foreground">{emergencyNote}</p>
              <p className="font-mono font-semibold text-red-500">{emergencyPhone}</p>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-base">
              <span>Duplicate Detection</span>
              {checkingDups && <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-500" />}
            </CardTitle>
            <CardDescription>
              Confirming an existing open report boosts priority without creating duplicates.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {visibleDuplicates.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                No matching active reports found for this location/description yet.
              </p>
            ) : (
              visibleDuplicates.map((dup) => (
                <div
                  key={dup.issue_id}
                  className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-emerald-500">
                      {dup.reference_code}
                    </span>
                    <Badge variant={ISSUE_STATUS_META[dup.status].variant}>
                      {ISSUE_STATUS_META[dup.status].label}
                    </Badge>
                  </div>
                  <Link href={`/issues/${dup.issue_id}`} className="block font-medium hover:underline">
                    {dup.title}
                  </Link>
                  <p className="text-[11px] text-muted-foreground">
                    {dup.location_label} · {dup.confirmation_count} confirmation(s)
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="w-full"
                    disabled={confirmingId === dup.issue_id}
                    onClick={() => void handleConfirmExisting(dup.issue_id)}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                    Confirm This Existing Issue
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
