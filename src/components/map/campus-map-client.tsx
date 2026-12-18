"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  Building2,
  Compass,
  ExternalLink,
  FilePlus2,
  MapPin,
  Maximize2,
  Minimize2,
  RotateCcw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/primitives";
import type { MapBuildingItem } from "@/components/map/leaflet-map-inner";

const LeafletMapInner = dynamic(
  () => import("@/components/map/leaflet-map-inner").then((m) => m.LeafletMapInner),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[420px] w-full rounded-xl" />,
  }
);

const VERIFICATION_LABEL: Record<string, string> = {
  VERIFIED_OFFICIAL: "Verified from official publication",
  HISTORICAL_PUBLISHED: "Historical published information",
  PUBLIC_MAP_DATA: "Public map data (OSM)",
  ADMIN_VERIFIED: "Administrator verified",
  PENDING_VERIFICATION: "Pending verification",
};

export function CampusMapClient({
  campusName,
  centerLat,
  centerLon,
  boundaryGeojson,
  buildings,
  totalRegisteredRooms,
}: {
  campusName: string;
  centerLat: number;
  centerLon: number;
  boundaryGeojson?: { type: "Polygon"; coordinates: number[][][] } | null;
  buildings: MapBuildingItem[];
  totalRegisteredRooms: number;
}) {
  const { resolvedTheme } = useTheme();
  const [search, setSearch] = React.useState("");
  const [facilityType, setFacilityType] = React.useState("");
  const [fitCampusTick, setFitCampusTick] = React.useState(0);
  const [resetViewTick, setResetViewTick] = React.useState(0);
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const [selectedId, setSelectedId] = React.useState<string | null>(
    buildings.find((b) => b.latitude != null && b.longitude != null)?.id ?? buildings[0]?.id ?? null
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return buildings.filter((b) => {
      if (facilityType && b.building_type !== facilityType) return false;
      if (q && !`${b.code} ${b.name} ${b.notes ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [buildings, search, facilityType]);

  const mappedBuildings = filtered.filter((b) => b.latitude != null && b.longitude != null);
  const unmappedBuildings = filtered.filter((b) => b.latitude == null || b.longitude == null);
  const selected = buildings.find((b) => b.id === selectedId) ?? filtered[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Interactive Campus Map &amp; Directory</h1>
          <p className="text-sm text-muted-foreground">
            {campusName} · {mappedBuildings.length} geographically mapped building(s),{" "}
            {unmappedBuildings.length} directory-only building(s), {totalRegisteredRooms} registered
            rooms/facilities.
          </p>
        </div>
        <Link
          href="/issues/new"
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-500"
        >
          <FilePlus2 className="h-4 w-4" />
          Report an Issue
        </Link>
      </div>

      {/* Filter Bar */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 pt-5 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search building name, code (APEX, ESB, ARC), or notes…"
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
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Map + Selected Building Card */}
        <div className={`space-y-4 ${isFullscreen ? "lg:col-span-12" : "lg:col-span-8"}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />0 open
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                1–2 open
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
                3+ open
              </span>
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <span className="h-2.5 w-2.5 rounded-sm border border-emerald-500 bg-emerald-500/15" />
                Campus Boundary
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setFitCampusTick((t) => t + 1)}
              >
                <Compass className="h-3.5 w-3.5" />
                Fit Campus
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setResetViewTick((t) => t + 1)}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setIsFullscreen((f) => !f)}
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="h-3.5 w-3.5" />
                    Exit Fullscreen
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

          <LeafletMapInner
            centerLat={centerLat}
            centerLon={centerLon}
            boundaryGeojson={boundaryGeojson}
            buildings={mappedBuildings}
            selectedId={selectedId}
            onSelect={setSelectedId}
            isDark={resolvedTheme === "dark"}
            fitCampusTick={fitCampusTick}
            resetViewTick={resetViewTick}
            isFullscreen={isFullscreen}
          />
          <p className="text-[11px] text-muted-foreground">
            Only buildings with verified OpenStreetMap coordinates are plotted as map markers.
            Remaining official buildings appear in the directory fallback without invented markers.
          </p>

          {selected && (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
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
                    {selected.openIssues} open issue(s)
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
                    <div className="text-muted-foreground">Open Maintenance</div>
                    <div className="mt-0.5 text-base font-bold">{selected.openIssues}</div>
                  </div>
                  <div className="rounded-lg bg-secondary/60 p-2.5">
                    <div className="text-muted-foreground">Coordinates</div>
                    <div className="mt-0.5 font-mono text-[11px] font-semibold">
                      {selected.latitude != null && selected.longitude != null
                        ? `${Number(selected.latitude).toFixed(5)}, ${Number(selected.longitude).toFixed(5)}`
                        : "Pending verification"}
                    </div>
                  </div>
                </div>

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

                {selected.rooms && selected.rooms.length > 0 && (
                  <div className="border-t border-border pt-3">
                    <p className="mb-2 text-xs font-semibold text-foreground">
                      Registered Rooms &amp; Facilities ({selected.rooms.length})
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {selected.rooms.map((rm) => (
                        <div
                          key={rm.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border px-2.5 py-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium">
                              <span className="font-mono text-emerald-500">{rm.room_code}</span> ·{" "}
                              {rm.name}
                            </p>
                            <p className="text-muted-foreground">
                              {rm.floor_label} ·{" "}
                              {rm.capacity != null ? `${rm.capacity} seats` : "Capacity unverified"}
                            </p>
                          </div>
                          <Link
                            href={`/issues/new?buildingId=${selected.id}&locationId=${rm.id}`}
                            className="shrink-0 rounded border border-border px-2 py-1 text-[10px] font-medium hover:bg-secondary"
                          >
                            Report
                          </Link>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Directory Fallback */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-4 w-4 text-emerald-500" />
              Campus Building Directory ({filtered.length})
            </CardTitle>
            <CardDescription>
              Select any building—mapped or pending coordinate verification—to inspect details
            </CardDescription>
          </CardHeader>
          <CardContent className="max-h-[600px] space-y-2 overflow-y-auto">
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
                    {b.registeredRooms} registered room(s) · {b.building_type}
                  </p>
                </button>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
