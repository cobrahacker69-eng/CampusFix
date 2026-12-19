"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  Activity,
  Building2,
  Compass,
  ExternalLink,
  FilePlus2,
  Flame,
  Layers,
  MapPin,
  Maximize2,
  Minimize2,
  RotateCcw,
  Search,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/primitives";
import type {
  MapBaseLayer,
  MapBuildingItem,
  MapInfoLayer,
} from "@/components/map/leaflet-map-inner";

const LeafletMapInner = dynamic(
  () => import("@/components/map/leaflet-map-inner").then((m) => m.LeafletMapInner),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[540px] w-full rounded-xl" />,
  }
);

const VERIFICATION_LABEL: Record<string, string> = {
  VERIFIED_OFFICIAL: "Verified from official publication",
  HISTORICAL_PUBLISHED: "Historical published information",
  PUBLIC_MAP_DATA: "Public map data (OSM)",
  ADMIN_VERIFIED: "Administrator verified",
  PENDING_VERIFICATION: "Pending verification",
};

const INFO_LAYERS: Array<{
  key: MapInfoLayer;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: "directory", label: "Campus Directory", icon: Building2 },
  { key: "maintenance", label: "Maintenance Activity", icon: Activity },
  { key: "facilities", label: "Facilities", icon: Layers },
  { key: "equipment", label: "Equipment", icon: Wrench },
  { key: "hotspots", label: "Maintenance Hotspots", icon: Flame },
];

export function CampusMapClient({
  campusName,
  isFictionalCampus = false,
  isAdmin = false,
  centerLat,
  centerLon,
  boundaryGeojson,
  buildings,
  totalRegisteredRooms,
  totalVerifiedCapacities = 0,
}: {
  campusName: string;
  isFictionalCampus?: boolean;
  isAdmin?: boolean;
  centerLat: number;
  centerLon: number;
  boundaryGeojson?: { type: "Polygon"; coordinates: number[][][] } | null;
  buildings: MapBuildingItem[];
  totalRegisteredRooms: number;
  totalVerifiedCapacities?: number;
}) {
  const { resolvedTheme } = useTheme();
  const [search, setSearch] = React.useState("");
  const [facilityType, setFacilityType] = React.useState("");
  const [infoLayer, setInfoLayer] = React.useState<MapInfoLayer>("maintenance");
  const [baseLayer, setBaseLayer] = React.useState<MapBaseLayer>("auto");
  const [fitCampusTick, setFitCampusTick] = React.useState(0);
  const [resetViewTick, setResetViewTick] = React.useState(0);
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const [showExplorer, setShowExplorer] = React.useState(true);
  const [selectedId, setSelectedId] = React.useState<string | null>(
    buildings.find((b) => b.latitude != null && b.longitude != null)?.id ?? buildings[0]?.id ?? null
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return buildings.filter((b) => {
      if (facilityType && b.building_type !== facilityType) return false;
      if (q) {
        const roomMatch = b.rooms.some((r) =>
          `${r.room_code} ${r.name} ${r.floor_label}`.toLowerCase().includes(q)
        );
        const bldgMatch = `${b.code} ${b.name} ${b.notes ?? ""}`.toLowerCase().includes(q);
        if (!bldgMatch && !roomMatch) return false;
      }
      return true;
    });
  }, [buildings, search, facilityType]);

  const mappedBuildings = filtered.filter((b) => b.latitude != null && b.longitude != null);
  const unmappedBuildings = filtered.filter((b) => b.latitude == null || b.longitude == null);
  const selected = buildings.find((b) => b.id === selectedId) ?? filtered[0] ?? null;

  const qLower = search.trim().toLowerCase();
  const visibleRooms = React.useMemo(() => {
    if (!selected) return [];
    if (!qLower) return selected.rooms;
    const matched = selected.rooms.filter((r) =>
      `${r.room_code} ${r.name} ${r.floor_label} ${r.location_type}`.toLowerCase().includes(qLower)
    );
    return matched.length > 0 ? matched : selected.rooms;
  }, [selected, qLower]);

  return (
    <div className="space-y-5 overflow-x-hidden">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Interactive Campus Map &amp; Explorer</h1>
          <p className="text-sm text-muted-foreground">
            {campusName} · {mappedBuildings.length} geographically mapped building(s),{" "}
            {unmappedBuildings.length} directory-only building(s), {totalRegisteredRooms} registered
            rooms ({totalVerifiedCapacities} with documented capacity).
          </p>
        </div>
        <Link
          href={selected ? `/issues/new?buildingId=${selected.id}` : "/issues/new"}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-500"
        >
          <FilePlus2 className="h-4 w-4" />
          Report an Issue
        </Link>
      </div>

      {/* Information Layer Selector + Search/Filter Bar */}
      <Card>
        <CardContent className="space-y-3 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Map information layers">
              {INFO_LAYERS.map((layer) => {
                const Icon = layer.icon;
                const active = infoLayer === layer.key;
                return (
                  <button
                    key={layer.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setInfoLayer(layer.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                        : "border-border text-muted-foreground hover:bg-secondary"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {layer.label}
                  </button>
                );
              })}
            </div>
            <Select
              value={baseLayer}
              onChange={(e) => setBaseLayer(e.target.value as MapBaseLayer)}
              aria-label="Map tile style"
              className="w-full sm:w-44 text-xs"
            >
              <option value="auto">Map Theme: Auto</option>
              <option value="osm">OSM Standard (Light)</option>
              <option value="dark">OSM Dark Mode</option>
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search building name/code (APEX, ESB, ARC) or room code (AB807B, ESB-SH1)…"
                className="pl-9"
              />
            </div>
            <Select
              value={facilityType}
              onChange={(e) => setFacilityType(e.target.value)}
              aria-label="Filter by facility type"
            >
              <option value="">All Facility Types</option>
              <option value="ACADEMIC">Academic</option>
              <option value="LABORATORY">Laboratory / Workshop</option>
              <option value="COMMON">Common / Library / Sports / Canteen</option>
              <option value="HOSTEL">Hostel (Building-level)</option>
              <option value="ADMIN">Administration</option>
              <option value="UTILITY">Utility</option>
            </Select>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Map + Selected Building Explorer */}
        <div
          className={`space-y-4 ${isFullscreen || !showExplorer ? "lg:col-span-12" : "lg:col-span-8"}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              {infoLayer === "facilities" ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />Academic
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-teal-500" />Common
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />Hostel
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-violet-500" />Lab
                  </span>
                </>
              ) : infoLayer === "equipment" ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />Assets Operational
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />Attention Needed
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-500" />No Assets Logged
                  </span>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />0 open
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />1–2 open
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-red-500" />Critical / 3+ open
                  </span>
                </>
              )}
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <span className="h-2.5 w-2.5 rounded-sm border border-emerald-500 bg-emerald-500/15" />
                Boundary
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Button type="button" size="sm" variant="outline" onClick={() => setFitCampusTick((t) => t + 1)}>
                <Compass className="h-3.5 w-3.5" />
                Fit Campus
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setResetViewTick((t) => t + 1)}>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowExplorer((s) => !s)}
              >
                <Building2 className="h-3.5 w-3.5" />
                {showExplorer ? "Hide Explorer" : `Explorer (${filtered.length})`}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setIsFullscreen((f) => !f)}>
                {isFullscreen ? (
                  <>
                    <Minimize2 className="h-3.5 w-3.5" />
                    Exit
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3.5 w-3.5" />
                    Fullscreen
                  </>
                )}
              </Button>
            </div>
          </div>

          {isFictionalCampus ? (
            <div className="rounded-xl border border-border bg-card p-5 space-y-4">
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
                <strong>Fictional Demonstration Campus Schematic:</strong> Northbridge Polytechnic
                does not represent a real-world geographic location. Use the interactive building
                schematic and directory below to explore all 5 operational layers.
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((b) => {
                  const active = b.id === selected?.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedId(b.id)}
                      className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                        active
                          ? "border-emerald-500 bg-emerald-500/10"
                          : "border-border bg-secondary/20 hover:border-emerald-500/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-emerald-500">
                          {b.code}
                        </span>
                        <Badge variant={b.openIssues > 0 ? "warning" : "secondary"}>
                          {b.openIssues} open
                        </Badge>
                      </div>
                      <p className="mt-1 text-sm font-semibold">{b.name}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {b.building_type} · {b.registeredRooms} room(s) · {b.registeredAssetsCount} asset(s)
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
              <LeafletMapInner
                centerLat={centerLat}
                centerLon={centerLon}
                boundaryGeojson={boundaryGeojson}
                buildings={mappedBuildings}
                selectedId={selectedId}
                onSelect={setSelectedId}
                isDark={resolvedTheme === "dark"}
                infoLayer={infoLayer}
                baseLayer={baseLayer}
                fitCampusTick={fitCampusTick}
                resetViewTick={resetViewTick}
                isFullscreen={isFullscreen}
              />

              <p className="text-[11px] text-muted-foreground">
                Provenance policy: Only buildings with verified OpenStreetMap coordinates are plotted as
                markers ({mappedBuildings.length} mapped). Directory-only buildings ({unmappedBuildings.length})
                are listed in the explorer without invented coordinates.
                {isAdmin && unmappedBuildings.length > 0 && (
                  <>
                    {" "}
                    <Link href="/admin/locations" className="text-emerald-500 hover:underline">
                      Verify missing coordinates in Infrastructure →
                    </Link>
                  </>
                )}
              </p>
            </>
          )}

          {selected && (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-emerald-500">
                        {selected.code}
                      </span>
                      <Badge variant="secondary">{selected.building_type}</Badge>
                      <Badge variant="info">
                        <ShieldCheck className="h-3 w-3" />
                        {VERIFICATION_LABEL[selected.verification_status ?? "ADMIN_VERIFIED"]}
                      </Badge>
                    </div>
                    <CardTitle className="mt-1 text-lg">{selected.name}</CardTitle>
                  </div>
                  <Badge variant={selected.openIssues > 0 ? "warning" : "default"}>
                    {selected.openIssues > 0
                      ? `${selected.openIssues} open issue(s)`
                      : "0 open reports"}
                  </Badge>
                </div>
                {selected.notes && <CardDescription>{selected.notes}</CardDescription>}
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg bg-secondary/60 p-2.5">
                    <div className="text-muted-foreground">Registered Rooms</div>
                    <div className="mt-0.5 text-base font-bold">{selected.registeredRooms}</div>
                  </div>
                  <div className="rounded-lg bg-secondary/60 p-2.5">
                    <div className="text-muted-foreground">Documented Capacity</div>
                    <div className="mt-0.5 text-base font-bold">
                      {selected.documentedCapacityTotal !== null
                        ? `${selected.documentedCapacityTotal} seats`
                        : "Not verified"}
                    </div>
                  </div>
                  <div className="rounded-lg bg-secondary/60 p-2.5">
                    <div className="text-muted-foreground">Registered Assets</div>
                    <div className="mt-0.5 text-base font-bold">
                      {selected.registeredAssetsCount}
                    </div>
                  </div>
                  <div className="rounded-lg bg-secondary/60 p-2.5">
                    <div className="text-muted-foreground">Verified Coordinates</div>
                    <div className="mt-0.5 font-mono text-[11px] font-semibold">
                      {selected.latitude != null && selected.longitude != null
                        ? `${Number(selected.latitude).toFixed(5)}, ${Number(selected.longitude).toFixed(5)}`
                        : "Pending verification"}
                    </div>
                  </div>
                </div>

                {selected.registeredFloors.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-muted-foreground">Verified floors:</span>
                    {selected.registeredFloors.map((f) => (
                      <Badge key={f} variant="secondary" className="text-[10px]">
                        {f}
                      </Badge>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Link
                    href={`/issues/new?buildingId=${selected.id}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-emerald-600 px-3 text-xs font-medium text-white hover:bg-emerald-500"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" />
                    Report Issue Here
                  </Link>
                  <Link
                    href={`/issues?buildingId=${selected.id}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-medium hover:bg-secondary"
                  >
                    View Building Issues
                  </Link>
                  <Link
                    href="/analytics"
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-medium hover:bg-secondary"
                  >
                    Analytics
                  </Link>
                  {isAdmin && (
                    <Link
                      href="/admin/locations"
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-medium hover:bg-secondary"
                    >
                      Edit Metadata &amp; QR
                    </Link>
                  )}
                  {selected.source_url && (
                    <a
                      href={selected.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs text-muted-foreground hover:text-foreground"
                    >
                      Source <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>

                {selected.recentIssues.length > 0 && (
                  <div className="border-t border-border pt-3 space-y-1.5">
                    <p className="font-semibold text-foreground">
                      Active Maintenance Reports ({selected.openIssues})
                    </p>
                    {selected.recentIssues.map((iss) => (
                      <Link
                        key={iss.id}
                        href={`/issues/${iss.id}`}
                        className="flex items-center justify-between gap-2 rounded-md border border-border px-2.5 py-1.5 hover:bg-secondary/50"
                      >
                        <span className="truncate">
                          <span className="font-mono text-emerald-500">{iss.reference_code}</span> ·{" "}
                          {iss.title}
                        </span>
                        <Badge variant="secondary" className="text-[10px]">
                          {iss.status.replace(/_/g, " ")}
                        </Badge>
                      </Link>
                    ))}
                  </div>
                )}

                {visibleRooms.length > 0 && (
                  <div className="border-t border-border pt-3">
                    <p className="mb-2 text-xs font-semibold text-foreground">
                      Registered Rooms &amp; Facilities ({visibleRooms.length})
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {visibleRooms.map((rm) => (
                        <div
                          key={rm.id}
                          className="rounded-lg border border-border px-3 py-2.5 text-[11px] space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate font-semibold">
                              <span className="font-mono text-emerald-500">{rm.room_code}</span> ·{" "}
                              {rm.name}
                            </p>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {rm.qr_token && (
                                <Link
                                  href={`/report/qr/${rm.qr_token}`}
                                  className="rounded border border-border px-2 py-0.5 text-[10px] font-medium hover:bg-secondary"
                                >
                                  QR
                                </Link>
                              )}
                              <Link
                                href={`/issues/new?buildingId=${selected.id}&locationId=${rm.id}`}
                                className="rounded border border-border px-2 py-0.5 text-[10px] font-medium hover:bg-secondary"
                              >
                                Report
                              </Link>
                            </div>
                          </div>
                          <p className="text-muted-foreground">
                            {rm.location_type.replace(/_/g, " ")} · {rm.floor_label} ·{" "}
                            {rm.capacity != null ? `${rm.capacity} seats` : "Capacity not verified"}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            {rm.openIssues} open issue(s) · {rm.assetCount} asset(s)
                          </p>
                          {rm.allocations.length > 0 && (
                            <p className="text-[10px] text-sky-600 dark:text-sky-300">
                              Term allocation (not live occupancy):{" "}
                              {rm.allocations
                                .map((a) => `${a.academic_term} ${a.section_label}`)
                                .join(", ")}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Directory (Mapped + Directory-Only Clearly Separated) */}
        {!isFullscreen && showExplorer && (
          <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-4 w-4 text-emerald-500" />
              Campus Building Directory ({filtered.length})
            </CardTitle>
            <CardDescription>
              {mappedBuildings.length} mapped on OSM · {unmappedBuildings.length} directory-only
              (pending coordinate verification)
            </CardDescription>
          </CardHeader>
          <CardContent className="max-h-[680px] space-y-2 overflow-y-auto">
            {filtered.map((b) => {
              const isSelected = b.id === selected?.id;
              const isMapped = b.latitude != null && b.longitude != null;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedId(b.id)}
                  className={`w-full rounded-lg border p-3 text-left text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? "border-emerald-500 bg-emerald-500/10"
                      : "border-border hover:bg-secondary/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-emerald-500">{b.code}</span>
                    <div className="flex items-center gap-1.5">
                      {isMapped ? (
                        <Badge variant="default" className="px-1.5 py-0 text-[10px]">
                          <MapPin className="h-2.5 w-2.5" />
                          Mapped
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                          Directory Only
                        </Badge>
                      )}
                      {b.openIssues > 0 && (
                        <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                          {b.openIssues} open
                        </Badge>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 font-medium text-foreground">{b.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {b.registeredRooms} room(s) · {b.registeredAssetsCount} asset(s) ·{" "}
                    {b.building_type}
                  </p>
                </button>
              );
            })}
          </CardContent>
        </Card>
        )}
      </div>
    </div>
  );
}
