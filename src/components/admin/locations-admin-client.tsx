"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Pencil, Plus, Printer, QrCode, Search, UploadCloud, Wrench } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { QrDownloadCard } from "@/components/assets/qr-download-card";
import type { Asset, Building, CampusLocation, IssueCategory, IssuePriority } from "@/types/domain";

interface PendingRoomRequest {
  id: string;
  reference_code: string;
  title: string;
  building_id: string;
  floor_label: string;
  unregistered_room_code: string;
}

interface AllocationRow {
  id: string;
  location_id: string;
  department_id: string | null;
  academic_term: string;
  section_label: string;
  starts_on: string | null;
  ends_on: string | null;
  time_slot: string | null;
  source_url: string | null;
  notes: string | null;
  is_active: boolean;
  locations?: { room_code: string; name: string } | null;
  departments?: { code: string; name: string } | null;
}

export function LocationsAdminClient({
  initialBuildings,
  initialLocations,
  initialAssets,
  categories,
  departments = [],
  initialPendingRooms = [],
  allocations: initialAllocations = [],
}: {
  initialBuildings: Building[];
  initialLocations: CampusLocation[];
  initialAssets: Asset[];
  categories: IssueCategory[];
  departments?: Array<{ id: string; code: string; name: string }>;
  initialPendingRooms?: PendingRoomRequest[];
  allocations?: AllocationRow[];
}) {
  const [buildings, setBuildings] = React.useState(initialBuildings);
  const [locations, setLocations] = React.useState(initialLocations);
  const [assets, setAssets] = React.useState(initialAssets);
  const [allocations, setAllocations] = React.useState(initialAllocations);
  const [pendingRooms, setPendingRooms] = React.useState(initialPendingRooms);
  const [qrModal, setQrModal] = React.useState<{ token: string; label: string } | null>(null);
  const [selectedQr, setSelectedQr] = React.useState<Array<{ token: string; label: string }>>([]);
  const [bulkQrOpen, setBulkQrOpen] = React.useState(false);
  const [allocModalOpen, setAllocModalOpen] = React.useState(false);
  const [allocEditId, setAllocEditId] = React.useState<string | null>(null);
  const [allocLocId, setAllocLocId] = React.useState(initialLocations[0]?.id ?? "");
  const [allocDeptId, setAllocDeptId] = React.useState(departments[0]?.id ?? "");
  const [allocTerm, setAllocTerm] = React.useState("2026-27 ODD");
  const [allocSection, setAllocSection] = React.useState("");
  const [allocStart, setAllocStart] = React.useState("");
  const [allocEnd, setAllocEnd] = React.useState("");
  const [allocSlot, setAllocSlot] = React.useState("");
  const [allocNotes, setAllocNotes] = React.useState("");
  const [savingAlloc, setSavingAlloc] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<
    "buildings" | "locations" | "assets" | "allocations" | "qr"
  >("buildings");
  const [addModal, setAddModal] = React.useState<"building" | "location" | "asset" | null>(null);
  const [filterText, setFilterText] = React.useState("");
  const [csvOpen, setCsvOpen] = React.useState(false);
  const [csvRaw, setCsvRaw] = React.useState(
    "buildingCode,roomCode,name,floorLabel,locationType,capacity\nAPEX,AB701,Classroom AB701,7th Floor,CLASSROOM,"
  );
  const [csvSubmitting, setCsvSubmitting] = React.useState(false);
  const [editItem, setEditItem] = React.useState<
    | { kind: "building"; data: Building }
    | { kind: "location"; data: CampusLocation }
    | { kind: "asset"; data: Asset }
    | null
  >(null);
  const [savingEdit, setSavingEdit] = React.useState(false);

  // Quick add states
  const [bldCode, setBldCode] = React.useState("");
  const [bldName, setBldName] = React.useState("");
  const [bldType, setBldType] = React.useState("ACADEMIC");

  const [locBldId, setLocBldId] = React.useState(initialBuildings[0]?.id ?? "");
  const [locRoom, setLocRoom] = React.useState("");
  const [locName, setLocName] = React.useState("");
  const [locFloor, setLocFloor] = React.useState("1st Floor");
  const [locType, setLocType] = React.useState("CLASSROOM");
  const [locCapacity, setLocCapacity] = React.useState("");
  const [locPrivate, setLocPrivate] = React.useState(false);

  const [assetLocId, setAssetLocId] = React.useState(initialLocations[0]?.id ?? "");
  const [assetTag, setAssetTag] = React.useState("");
  const [assetName, setAssetName] = React.useState("");
  const [assetCrit, setAssetCrit] = React.useState<IssuePriority>("MEDIUM");
  const [assetCatId, setAssetCatId] = React.useState(categories[0]?.id ?? "");

  const createBuilding = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/locations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "building",
        code: bldCode,
        name: bldName,
        buildingType: bldType,
        floorCount: 3,
      }),
    });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error ?? "Failed creating building");
    setBuildings((prev) => [...prev, data.building]);
    setBldCode("");
    setBldName("");
    toast.success(`Added building ${data.building.code}`);
  };

  const createLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    const capNum = locCapacity.trim() ? Number(locCapacity.trim()) : null;
    const res = await fetch("/api/admin/locations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "location",
        buildingId: locBldId,
        floorLabel: locFloor,
        roomCode: locRoom,
        name: locName,
        locationType: locPrivate ? "HOSTEL_ROOM" : locType,
        capacity: capNum && Number.isFinite(capNum) && capNum > 0 ? capNum : null,
        isPrivateResidential: locPrivate,
        criticality: "MEDIUM",
      }),
    });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error ?? "Failed creating location");
    setLocations((prev) => [...prev, data.location]);
    setLocRoom("");
    setLocName("");
    setLocCapacity("");
    toast.success(`Added location ${data.location.room_code}`);
  };

  const parsedCsvPreview = React.useMemo(() => {
    const lines = csvRaw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return [];
    const existingCodes = new Set(locations.map((l) => l.room_code.toUpperCase()));
    return lines.slice(1).map((line) => {
      const [buildingCode = "", roomCode = "", name = "", floorLabel = "", locationType = "CLASSROOM", cap = ""] =
        line.split(",").map((c) => c.trim());
      const capNum = cap ? Number(cap) : null;
      return {
        buildingCode: buildingCode.toUpperCase(),
        roomCode: roomCode.toUpperCase(),
        name,
        floorLabel: floorLabel || "Pending verification",
        locationType: locationType || "CLASSROOM",
        capacity: capNum && Number.isFinite(capNum) && capNum > 0 ? capNum : null,
        isDuplicate: existingCodes.has(roomCode.toUpperCase()),
      };
    });
  }, [csvRaw, locations]);

  const handleCsvImport = async () => {
    if (parsedCsvPreview.length === 0) return;
    setCsvSubmitting(true);
    try {
      const res = await fetch("/api/admin/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "csv_locations", rows: parsedCsvPreview }),
      });
      const data = await res.json();
      if (!res.ok) return toast.error(data.error ?? "CSV import failed");
      if (Array.isArray(data.inserted) && data.inserted.length > 0) {
        setLocations((prev) => {
          const byId = new Map(prev.map((l) => [l.id, l]));
          for (const item of data.inserted as CampusLocation[]) byId.set(item.id, item);
          return Array.from(byId.values());
        });
      }
      toast.success(
        `Imported ${data.inserted?.length ?? 0} room(s)${
          data.skipped?.length ? ` (${data.skipped.length} skipped)` : ""
        }.`
      );
      setCsvOpen(false);
    } finally {
      setCsvSubmitting(false);
    }
  };

  const verifyPendingRoom = async (req: PendingRoomRequest) => {
    const res = await fetch("/api/admin/locations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "verify_room",
        issueId: req.id,
        buildingId: req.building_id,
        roomCode: req.unregistered_room_code,
        name: `Room ${req.unregistered_room_code}`,
        floorLabel: req.floor_label,
        locationType: "CLASSROOM",
      }),
    });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error ?? "Failed verifying room");
    setLocations((prev) => [...prev, data.location]);
    setPendingRooms((prev) => prev.filter((p) => p.id !== req.id));
    toast.success(`Verified & registered ${data.location.room_code}`);
  };

  const createAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/locations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "asset",
        locationId: assetLocId,
        categoryId: assetCatId || null,
        assetTag,
        name: assetName,
        criticality: assetCrit,
      }),
    });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error ?? "Failed creating asset");
    setAssets((prev) => [...prev, data.asset]);
    setAssetTag("");
    setAssetName("");
    toast.success(`Registered asset ${data.asset.asset_tag}`);
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editItem) return;
    setSavingEdit(true);
    try {
      let payload: Record<string, unknown> = {};
      if (editItem.kind === "building") {
        payload = {
          kind: "building",
          id: editItem.data.id,
          name: editItem.data.name,
          buildingType: editItem.data.building_type,
          latitude: editItem.data.latitude != null ? Number(editItem.data.latitude) : null,
          longitude: editItem.data.longitude != null ? Number(editItem.data.longitude) : null,
          isActive: editItem.data.is_active,
        };
      } else if (editItem.kind === "location") {
        payload = {
          kind: "location",
          id: editItem.data.id,
          name: editItem.data.name,
          floorLabel: editItem.data.floor_label,
          capacity: editItem.data.capacity != null ? Number(editItem.data.capacity) : null,
          isPrivateResidential: editItem.data.is_private_residential,
          criticality: editItem.data.criticality,
          isActive: editItem.data.is_active,
        };
      } else {
        payload = {
          kind: "asset",
          id: editItem.data.id,
          name: editItem.data.name,
          modelInfo: editItem.data.model_info,
          criticality: editItem.data.criticality,
          status: editItem.data.status,
        };
      }

      const res = await fetch("/api/admin/locations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) return toast.error(data.error ?? "Update failed");

      if (editItem.kind === "building") {
        setBuildings((prev) => prev.map((b) => (b.id === data.building.id ? data.building : b)));
      } else if (editItem.kind === "location") {
        setLocations((prev) => prev.map((l) => (l.id === data.location.id ? data.location : l)));
      } else {
        setAssets((prev) => prev.map((a) => (a.id === data.asset.id ? data.asset : a)));
      }
      toast.success("Record updated");
      setEditItem(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const q = filterText.trim().toLowerCase();
  const visibleBuildings = q
    ? buildings.filter((b) => `${b.code} ${b.name}`.toLowerCase().includes(q))
    : buildings;
  const visibleLocations = q
    ? locations.filter((l) => `${l.room_code} ${l.name} ${l.floor_label}`.toLowerCase().includes(q))
    : locations;
  const visibleAssets = q
    ? assets.filter((a) => `${a.asset_tag} ${a.name}`.toLowerCase().includes(q))
    : assets;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Buildings, Locations, Assets &amp; QR</h1>
          <p className="text-sm text-muted-foreground">
            Register, edit, or archive campus infrastructure and generate printable QR tags.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-muted-foreground" />
            <Input
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter buildings, rooms, or assets…"
              className="pl-9"
            />
          </div>
          <Button variant="outline" size="sm" onClick={() => setCsvOpen(true)}>
            <UploadCloud className="h-4 w-4" />
            Import CSV
          </Button>
        </div>
      </div>

      {pendingRooms.length > 0 && (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">
              Unregistered Rooms Pending Verification ({pendingRooms.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Submitted manually on issue reports; approve to register into the campus directory.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {pendingRooms.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-amber-500">
                    {req.unregistered_room_code}
                  </span>{" "}
                  · <span>{req.floor_label}</span> ·{" "}
                  <Link href={`/issues/${req.id}`} className="text-emerald-500 hover:underline">
                    {req.reference_code}
                  </Link>
                </div>
                <Button size="sm" onClick={() => void verifyPendingRoom(req)}>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Verify &amp; Register Room
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Summary Strip & Tab Navigation */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {(
          [
            { key: "buildings", label: "Buildings", count: buildings.length },
            { key: "locations", label: "Rooms & Facilities", count: locations.length },
            { key: "assets", label: "Assets", count: assets.length },
            { key: "allocations", label: "Allocations", count: allocations.length },
            { key: "qr", label: "QR Tags", count: locations.length + assets.length },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
              activeTab === tab.key
                ? "border-emerald-500 bg-emerald-500/10"
                : "border-border bg-card hover:bg-secondary/50"
            }`}
          >
            <div className="text-[11px] font-medium text-muted-foreground">{tab.label}</div>
            <div className="mt-1 text-xl font-bold tracking-tight">{tab.count}</div>
          </button>
        ))}
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setAddModal("building")}>
            <Plus className="h-3.5 w-3.5" />
            Add Building
          </Button>
          <Button size="sm" variant="outline" onClick={() => setAddModal("location")}>
            <Plus className="h-3.5 w-3.5" />
            Add Room
          </Button>
          <Button size="sm" variant="outline" onClick={() => setAddModal("asset")}>
            <Plus className="h-3.5 w-3.5" />
            Register Asset
          </Button>
        </div>
        <span className="text-xs text-muted-foreground">
          Showing {activeTab === "buildings" ? visibleBuildings.length : activeTab === "locations" ? visibleLocations.length : activeTab === "assets" ? visibleAssets.length : activeTab === "allocations" ? allocations.length : visibleLocations.length + visibleAssets.length} item(s)
        </span>
      </div>

      {/* Buildings Tab */}
      {activeTab === "buildings" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Buildings ({visibleBuildings.length})</CardTitle>
            <CardDescription>
              Edit building metadata, verified coordinates, or safely archive unused wings.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleBuildings.map((b) => {
              const roomCount = locations.filter((l) => l.building_id === b.id).length;
              return (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-semibold text-emerald-500">{b.code}</span>
                      {!b.is_active && <Badge variant="secondary">Archived</Badge>}
                      {b.latitude != null && b.longitude != null && (
                        <Badge variant="info" className="px-1.5 py-0 text-[10px]">
                          Mapped
                        </Badge>
                      )}
                    </div>
                    <p className="truncate font-medium">{b.name}</p>
                    <p className="text-muted-foreground">
                      {b.building_type} · {roomCount} room(s)
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setEditItem({ kind: "building", data: b })}
                    aria-label={`Edit ${b.code}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Rooms & Facilities Tab */}
      {activeTab === "locations" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Registered Rooms &amp; Facilities ({visibleLocations.length})
            </CardTitle>
            <CardDescription>
              Edit room metadata, verified capacities, or open printable QR tags.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {visibleLocations.map((loc) => (
              <div
                key={loc.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-mono font-semibold text-emerald-500">{loc.room_code}</span>{" "}
                  · <span className="font-medium">{loc.name}</span>
                  {!loc.is_active && (
                    <Badge variant="secondary" className="ml-1.5">
                      Archived
                    </Badge>
                  )}
                  <p className="text-muted-foreground">
                    {loc.floor_label} · Capacity:{" "}
                    {loc.capacity != null ? `${loc.capacity} seats` : "Not verified"}
                    {loc.is_private_residential ? " · Privacy Restricted" : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setEditItem({ kind: "location", data: loc })}
                    aria-label={`Edit ${loc.room_code}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setQrModal({ token: loc.qr_token, label: `${loc.room_code} · ${loc.name}` })
                    }
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    QR
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Assets Tab */}
      {activeTab === "assets" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tracked Assets ({visibleAssets.length})</CardTitle>
            <CardDescription>Equipment inventory with maintenance history &amp; QR tags</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {visibleAssets.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border py-10 px-4 text-center">
                <Wrench className="mx-auto h-7 w-7 text-muted-foreground" />
                <p className="mt-2 text-sm font-medium">No equipment assets registered yet</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  CampusFix never fabricates MSRIT equipment records. Register projectors, lab
                  workstations, or AC units as they are verified.
                </p>
                <Button size="sm" className="mt-4" onClick={() => setAddModal("asset")}>
                  <Plus className="h-3.5 w-3.5" />
                  Register First Asset
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {visibleAssets.map((asset) => (
                  <div
                    key={asset.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs"
                  >
                    <div>
                      <Link
                        href={`/assets/${asset.id}`}
                        className="font-mono font-semibold text-emerald-500 hover:underline"
                      >
                        {asset.asset_tag}
                      </Link>{" "}
                      · <span className="font-medium">{asset.name}</span>
                      <div className="mt-0.5 flex items-center gap-2">
                        <Badge variant="secondary">{asset.criticality}</Badge>
                        <span className="text-muted-foreground">{asset.status}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setEditItem({ kind: "asset", data: asset })}
                        aria-label={`Edit ${asset.asset_tag}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setQrModal({
                            token: asset.qr_token,
                            label: `${asset.asset_tag} · ${asset.name}`,
                          })
                        }
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        QR
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Room Allocations Tab */}
      {activeTab === "allocations" && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">
                Published Term Room Allocations ({allocations.filter((a) => a.is_active).length})
              </CardTitle>
              <CardDescription>
                Published department-to-room assignments with schedule conflict detection (not
                real-time live occupancy).
              </CardDescription>
            </div>
            <Button
              size="sm"
              onClick={() => {
                setAllocEditId(null);
                setAllocLocId(locations[0]?.id ?? "");
                setAllocDeptId(departments[0]?.id ?? "");
                setAllocSection("");
                setAllocStart("");
                setAllocEnd("");
                setAllocSlot("");
                setAllocNotes("");
                setAllocModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Allocation
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {allocations.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No room allocations recorded for this campus yet.
              </p>
            ) : (
              allocations.map((alloc) => (
                <div
                  key={alloc.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs ${
                    alloc.is_active ? "" : "opacity-60"
                  }`}
                >
                  <div>
                    <span className="font-mono font-semibold text-emerald-500">
                      {alloc.locations?.room_code ?? "Room"}
                    </span>{" "}
                    · <span className="font-medium">{alloc.locations?.name}</span>
                    {!alloc.is_active && (
                      <Badge variant="secondary" className="ml-1.5">
                        Archived
                      </Badge>
                    )}
                    <p className="text-muted-foreground">
                      {alloc.departments?.code ?? "Dept"} · {alloc.departments?.name ?? "Unassigned"}
                      {alloc.time_slot ? ` · ${alloc.time_slot}` : ""}
                      {alloc.starts_on && alloc.ends_on
                        ? ` · ${alloc.starts_on} → ${alloc.ends_on}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">{alloc.academic_term}</Badge>
                    <Badge variant="info">{alloc.section_label}</Badge>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setAllocEditId(alloc.id);
                        setAllocLocId(alloc.location_id);
                        setAllocDeptId(alloc.department_id ?? "");
                        setAllocTerm(alloc.academic_term);
                        setAllocSection(alloc.section_label);
                        setAllocStart(alloc.starts_on ?? "");
                        setAllocEnd(alloc.ends_on ?? "");
                        setAllocSlot(alloc.time_slot ?? "");
                        setAllocNotes(alloc.notes ?? "");
                        setAllocModalOpen(true);
                      }}
                      aria-label={`Edit allocation ${alloc.section_label}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {/* QR Management Tab (Single + Bulk Multi-Label Sheet) */}
      {activeTab === "qr" && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">
                QR Tag Directory ({visibleLocations.length + visibleAssets.length})
              </CardTitle>
              <CardDescription>
                Select multiple rooms or assets to generate a printable multi-label QR sheet, or
                open individual tags.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const all = [
                    ...visibleLocations.map((l) => ({
                      token: l.qr_token,
                      label: `${l.room_code} · ${l.name}`,
                    })),
                    ...visibleAssets.map((a) => ({
                      token: a.qr_token,
                      label: `${a.asset_tag} · ${a.name}`,
                    })),
                  ];
                  setSelectedQr(all);
                }}
              >
                Select All ({visibleLocations.length + visibleAssets.length})
              </Button>
              {selectedQr.length > 0 && (
                <>
                  <Button size="sm" variant="ghost" onClick={() => setSelectedQr([])}>
                    Clear ({selectedQr.length})
                  </Button>
                  <Button size="sm" onClick={() => setBulkQrOpen(true)}>
                    <Printer className="h-3.5 w-3.5" />
                    Bulk QR Sheet ({selectedQr.length})
                  </Button>
                </>
              )}
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleLocations.map((loc) => {
              const checked = selectedQr.some((s) => s.token === loc.qr_token);
              const label = `${loc.room_code} · ${loc.name}`;
              return (
                <div
                  key={`qr-loc-${loc.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs"
                >
                  <label className="flex min-w-0 cursor-pointer items-start gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedQr((prev) =>
                          e.target.checked
                            ? [...prev, { token: loc.qr_token, label }]
                            : prev.filter((x) => x.token !== loc.qr_token)
                        )
                      }
                      className="mt-1"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-mono font-semibold text-emerald-500">
                        {loc.room_code}
                      </p>
                      <p className="truncate font-medium">{loc.name}</p>
                      <p className="text-muted-foreground">Location Tag</p>
                    </div>
                  </label>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setQrModal({ token: loc.qr_token, label })}
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    Open QR
                  </Button>
                </div>
              );
            })}
            {visibleAssets.map((asset) => {
              const checked = selectedQr.some((s) => s.token === asset.qr_token);
              const label = `${asset.asset_tag} · ${asset.name}`;
              return (
                <div
                  key={`qr-ast-${asset.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs"
                >
                  <label className="flex min-w-0 cursor-pointer items-start gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedQr((prev) =>
                          e.target.checked
                            ? [...prev, { token: asset.qr_token, label }]
                            : prev.filter((x) => x.token !== asset.qr_token)
                        )
                      }
                      className="mt-1"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-mono font-semibold text-emerald-500">
                        {asset.asset_tag}
                      </p>
                      <p className="truncate font-medium">{asset.name}</p>
                      <p className="text-muted-foreground">Asset Tag</p>
                    </div>
                  </label>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setQrModal({ token: asset.qr_token, label })}
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    Open QR
                  </Button>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Add Building / Room / Asset Dialog */}
      <Dialog
        open={addModal !== null}
        onOpenChange={(o) => !o && setAddModal(null)}
        title={
          addModal === "building"
            ? "Add Campus Building"
            : addModal === "location"
              ? "Add Room or Facility"
              : "Register Equipment Asset"
        }
      >
        {addModal === "building" && (
          <form
            onSubmit={async (e) => {
              await createBuilding(e);
              setAddModal(null);
            }}
            className="space-y-3"
          >
            <Input
              placeholder="Code (e.g., ENG-B)"
              value={bldCode}
              onChange={(e) => setBldCode(e.target.value)}
              required
            />
            <Input
              placeholder="Building Name"
              value={bldName}
              onChange={(e) => setBldName(e.target.value)}
              required
            />
            <Select value={bldType} onChange={(e) => setBldType(e.target.value)}>
              <option value="ACADEMIC">Academic</option>
              <option value="LABORATORY">Laboratory</option>
              <option value="HOSTEL">Hostel</option>
              <option value="ADMIN">Administration</option>
              <option value="UTILITY">Utility</option>
              <option value="COMMON">Common</option>
            </Select>
            <Button type="submit" size="sm" className="w-full">
              <Plus className="h-3.5 w-3.5" />
              Save Building
            </Button>
          </form>
        )}

        {addModal === "location" && (
          <form
            onSubmit={async (e) => {
              await createLocation(e);
              setAddModal(null);
            }}
            className="space-y-3"
          >
            <Select value={locBldId} onChange={(e) => setLocBldId(e.target.value)}>
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} · {b.name}
                </option>
              ))}
            </Select>
            <div className="grid grid-cols-2 gap-2">
              <Input
                placeholder="Room Code"
                value={locRoom}
                onChange={(e) => setLocRoom(e.target.value)}
                required
              />
              <Input
                placeholder="Floor"
                value={locFloor}
                onChange={(e) => setLocFloor(e.target.value)}
                required
              />
            </div>
            <Input
              placeholder="Room / Location Name"
              value={locName}
              onChange={(e) => setLocName(e.target.value)}
              required
            />
            <div className="grid grid-cols-2 gap-2">
              <Select value={locType} onChange={(e) => setLocType(e.target.value)}>
                <option value="CLASSROOM">Classroom</option>
                <option value="LAB">Laboratory</option>
                <option value="SEMINAR_HALL">Seminar Hall</option>
                <option value="AUDITORIUM">Auditorium</option>
                <option value="LIBRARY">Library</option>
                <option value="COMMON_AREA">Common Area</option>
                <option value="FACULTY_FACILITY">Faculty Facility</option>
                <option value="SPORTS_FACILITY">Sports Facility</option>
                <option value="CANTEEN">Canteen</option>
              </Select>
              <Input
                type="number"
                min={1}
                placeholder="Capacity (optional)"
                value={locCapacity}
                onChange={(e) => setLocCapacity(e.target.value)}
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={locPrivate}
                onChange={(e) => setLocPrivate(e.target.checked)}
              />
              Private residential room (redact from peer views)
            </label>
            <Button type="submit" size="sm" className="w-full">
              <Plus className="h-3.5 w-3.5" />
              Save Location
            </Button>
          </form>
        )}

        {addModal === "asset" && (
          <form
            onSubmit={async (e) => {
              await createAsset(e);
              setAddModal(null);
            }}
            className="space-y-3"
          >
            <Select value={assetLocId} onChange={(e) => setAssetLocId(e.target.value)}>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.room_code} · {l.name}
                </option>
              ))}
            </Select>
            <Input
              placeholder="Asset Tag (e.g., AST-AC-102)"
              value={assetTag}
              onChange={(e) => setAssetTag(e.target.value)}
              required
            />
            <Input
              placeholder="Asset Name"
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
              required
            />
            <div className="grid grid-cols-2 gap-2">
              <Select value={assetCrit} onChange={(e) => setAssetCrit(e.target.value as IssuePriority)}>
                <option value="LOW">Low Criticality</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </Select>
              <Select value={assetCatId} onChange={(e) => setAssetCatId(e.target.value)}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <Button type="submit" size="sm" className="w-full">
              <Plus className="h-3.5 w-3.5" />
              Register Asset
            </Button>
          </form>
        )}
      </Dialog>

      <Dialog
        open={editItem !== null}
        onOpenChange={(o) => !o && setEditItem(null)}
        title={
          editItem?.kind === "building"
            ? "Edit Building"
            : editItem?.kind === "location"
              ? "Edit Location"
              : "Edit Asset"
        }
      >
        {editItem && (
          <form onSubmit={saveEdit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input
                value={editItem.data.name}
                onChange={(e) =>
                  setEditItem({
                    ...editItem,
                    data: { ...editItem.data, name: e.target.value },
                  } as typeof editItem)
                }
                required
              />
            </div>

            {editItem.kind === "building" && (
              <>
                <div className="space-y-1.5">
                  <Label>Building Type</Label>
                  <Select
                    value={editItem.data.building_type}
                    onChange={(e) =>
                      setEditItem({
                        kind: "building",
                        data: {
                          ...editItem.data,
                          building_type: e.target.value as Building["building_type"],
                        },
                      })
                    }
                  >
                    <option value="ACADEMIC">Academic</option>
                    <option value="LABORATORY">Laboratory</option>
                    <option value="HOSTEL">Hostel</option>
                    <option value="ADMIN">Administration</option>
                    <option value="UTILITY">Utility</option>
                    <option value="COMMON">Common</option>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Verified Latitude (Optional)</Label>
                    <Input
                      type="number"
                      step="0.000001"
                      value={editItem.data.latitude ?? ""}
                      onChange={(e) =>
                        setEditItem({
                          kind: "building",
                          data: {
                            ...editItem.data,
                            latitude: e.target.value ? Number(e.target.value) : null,
                          },
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Verified Longitude (Optional)</Label>
                    <Input
                      type="number"
                      step="0.000001"
                      value={editItem.data.longitude ?? ""}
                      onChange={(e) =>
                        setEditItem({
                          kind: "building",
                          data: {
                            ...editItem.data,
                            longitude: e.target.value ? Number(e.target.value) : null,
                          },
                        })
                      }
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={editItem.data.is_active}
                    onChange={(e) =>
                      setEditItem({
                        kind: "building",
                        data: { ...editItem.data, is_active: e.target.checked },
                      })
                    }
                  />
                  Active in reporting forms
                </label>
              </>
            )}

            {editItem.kind === "location" && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Floor</Label>
                    <Input
                      value={editItem.data.floor_label}
                      onChange={(e) =>
                        setEditItem({
                          kind: "location",
                          data: { ...editItem.data, floor_label: e.target.value },
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Documented Capacity</Label>
                    <Input
                      type="number"
                      min={1}
                      placeholder="Not verified"
                      value={editItem.data.capacity ?? ""}
                      onChange={(e) =>
                        setEditItem({
                          kind: "location",
                          data: {
                            ...editItem.data,
                            capacity: e.target.value ? Number(e.target.value) : null,
                          },
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Criticality</Label>
                    <Select
                      value={editItem.data.criticality}
                      onChange={(e) =>
                        setEditItem({
                          kind: "location",
                          data: {
                            ...editItem.data,
                            criticality: e.target.value as IssuePriority,
                          },
                        })
                      }
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                      <option value="CRITICAL">Critical</option>
                    </Select>
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={editItem.data.is_private_residential}
                    onChange={(e) =>
                      setEditItem({
                        kind: "location",
                        data: { ...editItem.data, is_private_residential: e.target.checked },
                      })
                    }
                  />
                  Private residential room
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={editItem.data.is_active}
                    onChange={(e) =>
                      setEditItem({
                        kind: "location",
                        data: { ...editItem.data, is_active: e.target.checked },
                      })
                    }
                  />
                  Active in reporting forms
                </label>
              </>
            )}

            {editItem.kind === "asset" && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Criticality</Label>
                  <Select
                    value={editItem.data.criticality}
                    onChange={(e) =>
                      setEditItem({
                        kind: "asset",
                        data: {
                          ...editItem.data,
                          criticality: e.target.value as IssuePriority,
                        },
                      })
                    }
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Operational Status</Label>
                  <Select
                    value={editItem.data.status}
                    onChange={(e) =>
                      setEditItem({
                        kind: "asset",
                        data: {
                          ...editItem.data,
                          status: e.target.value as Asset["status"],
                        },
                      })
                    }
                  >
                    <option value="OPERATIONAL">Operational</option>
                    <option value="NEEDS_REPAIR">Needs Repair</option>
                    <option value="UNDER_MAINTENANCE">Under Maintenance</option>
                    <option value="DECOMMISSIONED">Decommissioned (Archived)</option>
                  </Select>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditItem(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingEdit}>
                {savingEdit ? "Saving…" : "Save Changes"}
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      <Dialog
        open={csvOpen}
        onOpenChange={setCsvOpen}
        title="Import Rooms from CSV"
        description="Paste CSV rows to preview duplicates before committing."
      >
        <div className="space-y-4">
          <Textarea
            rows={5}
            value={csvRaw}
            onChange={(e) => setCsvRaw(e.target.value)}
            className="font-mono text-xs"
          />
          {parsedCsvPreview.length > 0 && (
            <div className="max-h-40 overflow-y-auto rounded-lg border border-border p-2 text-xs">
              {parsedCsvPreview.map((r, i) => (
                <div key={`${r.roomCode}-${i}`} className="flex items-center justify-between py-1">
                  <span>
                    <span className="font-mono text-emerald-500">{r.buildingCode}</span> ·{" "}
                    {r.roomCode} — {r.name} (Cap: {r.capacity ?? "Not verified"})
                  </span>
                  {r.isDuplicate && <Badge variant="warning">Updates existing</Badge>}
                </div>
              ))}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCsvOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={csvSubmitting || parsedCsvPreview.length === 0}
              onClick={() => void handleCsvImport()}
            >
              {csvSubmitting ? "Importing…" : `Import ${parsedCsvPreview.length} Row(s)`}
            </Button>
          </div>
        </div>
      </Dialog>

      {allocations.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Term-Specific Room Allocations ({allocations.length})
            </CardTitle>
            <CardDescription>
              Published timetable allocations (does not represent real-time room occupancy)
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {allocations.map((a) => (
              <div key={a.id} className="rounded-lg border border-border p-3 text-xs">
                <div className="font-mono font-semibold text-emerald-500">
                  {a.locations?.room_code}
                </div>
                <p className="font-medium">{a.departments?.name ?? a.section_label}</p>
                <p className="text-muted-foreground">
                  {a.academic_term} · {a.section_label}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Dialog
        open={qrModal !== null}
        onOpenChange={(o) => !o && setQrModal(null)}
        title="Printable CampusFix QR Tag"
        description="Contains only an opaque location/asset UUID token—zero secrets or personal data."
      >
        {qrModal && (
          <div className="space-y-3">
            <QrDownloadCard token={qrModal.token} label={qrModal.label} />
            <Label className="block text-center text-xs text-muted-foreground">
              Scanning opens the prefilled report screen after authentication.
            </Label>
          </div>
        )}
      </Dialog>

      {/* Bulk Printable QR Sheet Dialog */}
      <Dialog
        open={bulkQrOpen}
        onOpenChange={setBulkQrOpen}
        title={`Bulk Printable QR Sheet (${selectedQr.length} Tags)`}
        description="Use Print / Save as PDF to generate multi-label physical stickers. Remote mobile scanning requires accessing CampusFix via LAN IP or a deployed HTTPS origin."
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 no-print">
            <span className="text-xs text-muted-foreground">
              {selectedQr.length} selected tag(s)
            </span>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" />
              Print / Save Sheet as PDF
            </Button>
          </div>
          <div className="grid max-h-[60vh] grid-cols-1 gap-3 overflow-y-auto sm:grid-cols-2">
            {selectedQr.map((item) => (
              <QrDownloadCard key={item.token} token={item.token} label={item.label} />
            ))}
          </div>
        </div>
      </Dialog>

      {/* Add / Edit Room Allocation Dialog */}
      <Dialog
        open={allocModalOpen}
        onOpenChange={setAllocModalOpen}
        title={allocEditId ? "Edit Room Allocation" : "Create Room Allocation"}
        description="Published term schedules only (never treated as real-time occupancy). Overlapping active room/term slots are blocked."
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSavingAlloc(true);
            try {
              const res = await fetch("/api/admin/allocations", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  ...(allocEditId ? { id: allocEditId } : {}),
                  locationId: allocLocId,
                  departmentId: allocDeptId || null,
                  academicTerm: allocTerm,
                  sectionLabel: allocSection,
                  startsOn: allocStart || null,
                  endsOn: allocEnd || null,
                  timeSlot: allocSlot || null,
                  notes: allocNotes || null,
                  isActive: true,
                }),
              });
              const data = await res.json();
              if (!res.ok) {
                toast.error(data.error ?? "Failed saving allocation");
                return;
              }
              if (allocEditId) {
                setAllocations((prev) =>
                  prev.map((a) => (a.id === allocEditId ? data.allocation : a))
                );
              } else {
                setAllocations((prev) => [data.allocation, ...prev]);
              }
              toast.success("Room allocation saved");
              setAllocModalOpen(false);
            } finally {
              setSavingAlloc(false);
            }
          }}
          className="space-y-3"
        >
          <Select value={allocLocId} onChange={(e) => setAllocLocId(e.target.value)}>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.room_code} · {l.name}
              </option>
            ))}
          </Select>
          <Select value={allocDeptId} onChange={(e) => setAllocDeptId(e.target.value)}>
            <option value="">Select department…</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} · {d.name}
              </option>
            ))}
          </Select>
          <div className="grid grid-cols-2 gap-2">
            <Input
              placeholder="Academic Term (e.g., 2026-27 ODD)"
              value={allocTerm}
              onChange={(e) => setAllocTerm(e.target.value)}
              required
            />
            <Input
              placeholder="Section (e.g., CSE-A)"
              value={allocSection}
              onChange={(e) => setAllocSection(e.target.value)}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="date"
              value={allocStart}
              onChange={(e) => setAllocStart(e.target.value)}
              aria-label="Start date"
            />
            <Input
              type="date"
              value={allocEnd}
              onChange={(e) => setAllocEnd(e.target.value)}
              aria-label="End date"
            />
          </div>
          <Input
            placeholder="Time Slot (optional, e.g., Mon-Fri 09:00-13:00)"
            value={allocSlot}
            onChange={(e) => setAllocSlot(e.target.value)}
          />
          <Textarea
            rows={2}
            placeholder="Source / notes…"
            value={allocNotes}
            onChange={(e) => setAllocNotes(e.target.value)}
          />
          <div className="flex justify-between gap-2">
            {allocEditId && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={savingAlloc}
                onClick={async () => {
                  setSavingAlloc(true);
                  try {
                    const res = await fetch("/api/admin/allocations", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        id: allocEditId,
                        locationId: allocLocId,
                        departmentId: allocDeptId || null,
                        academicTerm: allocTerm,
                        sectionLabel: allocSection,
                        isActive: false,
                      }),
                    });
                    const data = await res.json();
                    if (res.ok) {
                      setAllocations((prev) =>
                        prev.map((a) => (a.id === allocEditId ? data.allocation : a))
                      );
                      toast.success("Allocation archived");
                      setAllocModalOpen(false);
                    }
                  } finally {
                    setSavingAlloc(false);
                  }
                }}
              >
                Archive
              </Button>
            )}
            <Button type="submit" size="sm" className="ml-auto" disabled={savingAlloc}>
              {savingAlloc ? "Saving…" : "Save Allocation"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
