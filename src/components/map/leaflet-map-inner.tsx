"use client";

import * as React from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Building } from "@/types/domain";

export type MapInfoLayer = "directory" | "maintenance" | "facilities" | "equipment" | "hotspots";
export type MapBaseLayer = "auto" | "osm" | "dark";

export interface MapRoomSummary {
  id: string;
  room_code: string;
  name: string;
  floor_label: string;
  location_type: string;
  capacity: number | null;
  qr_token?: string;
  verification_status?: string;
  openIssues: number;
  assetCount: number;
  allocations: Array<{
    academic_term: string;
    section_label: string;
    time_slot: string | null;
    department_name: string | null;
  }>;
}

export interface MapBuildingIssueSummary {
  id: string;
  reference_code: string;
  title: string;
  priority: string;
  status: string;
}

export interface MapBuildingItem extends Building {
  openIssues: number;
  criticalHighIssues: number;
  registeredRooms: number;
  registeredFloors: string[];
  registeredAssetsCount: number;
  assetsAttentionCount: number;
  documentedCapacityTotal: number | null;
  footprint_geojson?: { type: "Polygon"; coordinates: number[][][] } | null;
  footprint_source?: string | null;
  footprint_verified_at?: string | null;
  rooms: MapRoomSummary[];
  recentIssues: MapBuildingIssueSummary[];
}

const FACILITY_COLORS: Record<string, string> = {
  ACADEMIC: "#0ea5e9",
  LABORATORY: "#8b5cf6",
  COMMON: "#14b8a6",
  HOSTEL: "#f59e0b",
  ADMIN: "#64748b",
  UTILITY: "#ec4899",
};

function getTileConfig(baseLayer: MapBaseLayer, isDark: boolean) {
  const useDarkTiles = baseLayer === "dark" || (baseLayer === "auto" && isDark);
  return {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    useDarkTiles,
  };
}

export function LeafletMapInner({
  centerLat,
  centerLon,
  boundaryGeojson,
  buildings,
  selectedId,
  onSelect,
  isDark,
  infoLayer = "maintenance",
  baseLayer = "auto",
  fitCampusTick = 0,
  resetViewTick = 0,
  isFullscreen = false,
}: {
  centerLat: number;
  centerLon: number;
  boundaryGeojson?: { type: "Polygon"; coordinates: number[][][] } | null;
  buildings: MapBuildingItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  isDark: boolean;
  infoLayer?: MapInfoLayer;
  baseLayer?: MapBaseLayer;
  fitCampusTick?: number;
  resetViewTick?: number;
  isFullscreen?: boolean;
}) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const mapRef = React.useRef<L.Map | null>(null);
  const tileRef = React.useRef<L.TileLayer | null>(null);
  const layerGroupRef = React.useRef<L.LayerGroup | null>(null);
  const boundaryRef = React.useRef<L.Polygon | null>(null);
  const [tileUnavailable, setTileUnavailable] = React.useState(false);

  // Initialize Leaflet map once
  React.useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [centerLat, centerLon],
      zoom: 17,
      minZoom: 14,
      maxZoom: 19,
      zoomControl: true,
    });

    const tileCfg = getTileConfig(baseLayer, isDark);
    let errCount = 0;
    const tile = L.tileLayer(tileCfg.url, {
      attribution: tileCfg.attribution,
      maxZoom: 19,
    });
    tile.on("tileerror", () => {
      errCount += 1;
      if (errCount >= 4) setTileUnavailable(true);
    });
    tile.on("tileload", () => {
      setTileUnavailable(false);
    });
    tile.addTo(map);
    tileRef.current = tile;

    if (boundaryGeojson?.coordinates?.[0]?.length) {
      const latLngs = boundaryGeojson.coordinates[0].map(
        ([lon, lat]) => [lat, lon] as [number, number]
      );
      const poly = L.polygon(latLngs, {
        color: "#10b981",
        weight: 2,
        opacity: 0.85,
        fillColor: "#10b981",
        fillOpacity: 0.08,
      }).addTo(map);
      boundaryRef.current = poly;
    }

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      layerGroupRef.current = null;
      boundaryRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centerLat, centerLon, boundaryGeojson]);

  // Base tile layer uses a single persistent OSM tile instance; dark/light styling toggles via CSS (.campusfix-dark-tiles)
  // so switching themes never clears cached tiles or triggers redundant OpenStreetMap tile requests.

  // Fit to campus boundary
  React.useEffect(() => {
    if (fitCampusTick === 0 || !mapRef.current) return;
    if (boundaryRef.current) {
      mapRef.current.fitBounds(boundaryRef.current.getBounds(), { padding: [24, 24] });
    } else {
      mapRef.current.setView([centerLat, centerLon], 17);
    }
  }, [fitCampusTick, centerLat, centerLon]);

  // Reset center & zoom
  React.useEffect(() => {
    if (resetViewTick === 0 || !mapRef.current) return;
    mapRef.current.setView([centerLat, centerLon], 17, { animate: true });
  }, [resetViewTick, centerLat, centerLon]);

  // Invalidate size when fullscreen toggles
  React.useEffect(() => {
    if (!mapRef.current) return;
    const t = setTimeout(() => mapRef.current?.invalidateSize(), 150);
    return () => clearTimeout(t);
  }, [isFullscreen]);

  // Update markers when buildings, layer, or selection change
  React.useEffect(() => {
    const group = layerGroupRef.current;
    const map = mapRef.current;
    if (!group || !map) return;

    group.clearLayers();

    for (const b of buildings) {
      if (b.latitude == null || b.longitude == null) continue;
      const isSelected = b.id === selectedId;

      let color = "#10b981";
      let radius = isSelected ? 13 : 10;
      let labelSuffix = `${b.openIssues} open`;

      if (infoLayer === "directory") {
        color = "#10b981";
        labelSuffix = `${b.registeredRooms} rm`;
      } else if (infoLayer === "facilities") {
        color = FACILITY_COLORS[b.building_type] ?? "#14b8a6";
        labelSuffix = `${b.registeredRooms} rm`;
      } else if (infoLayer === "equipment") {
        color =
          b.assetsAttentionCount > 0
            ? "#f59e0b"
            : b.registeredAssetsCount > 0
              ? "#0ea5e9"
              : "#64748b";
        labelSuffix = `${b.registeredAssetsCount} ast`;
      } else if (infoLayer === "hotspots") {
        color =
          b.criticalHighIssues >= 1 || b.openIssues >= 3
            ? "#ef4444"
            : b.openIssues > 0
              ? "#f59e0b"
              : "#10b981";
        radius = isSelected ? 15 : Math.min(18, 10 + b.openIssues * 2 + b.criticalHighIssues * 2);
        labelSuffix = `${b.openIssues} (${b.criticalHighIssues} crit)`;
      } else {
        // maintenance (neutral slate/teal when 0 open so unreported buildings aren't falsely marked healthy)
        color =
          b.criticalHighIssues >= 1 || b.openIssues >= 3
            ? "#ef4444"
            : b.openIssues > 0
              ? "#f59e0b"
              : "#14b8a6";
      }

      // Render verified OpenStreetMap GeoJSON building footprint polygon when available
      if (b.footprint_geojson?.coordinates?.[0]?.length) {
        const polyLatLngs = b.footprint_geojson.coordinates[0].map(
          ([lon, lat]) => [lat, lon] as [number, number]
        );
        const footprint = L.polygon(polyLatLngs, {
          color: isSelected ? "#ffffff" : color,
          weight: isSelected ? 3 : 2,
          opacity: 0.95,
          fillColor: color,
          fillOpacity: isSelected ? 0.42 : 0.22,
        });
        footprint.on("click", () => onSelect(b.id));
        footprint.bindPopup(
          `<strong>${b.code} · ${b.name}</strong><br/>Type: ${b.building_type} · Rooms: ${b.registeredRooms}<br/>Open issues: ${b.openIssues} · Assets: ${b.registeredAssetsCount}`
        );
        footprint.addTo(group);
      }

      const marker = L.circleMarker([Number(b.latitude), Number(b.longitude)], {
        radius,
        color: isSelected ? "#ffffff" : color,
        weight: isSelected ? 3 : 2,
        fillColor: color,
        fillOpacity: 0.9,
      });

      marker.bindTooltip(`${b.code} · ${labelSuffix}`, {
        permanent: true,
        direction: "right",
        offset: [10, 0],
        className: "text-[11px] font-semibold",
      });

      marker.bindPopup(
        `<strong>${b.code} · ${b.name}</strong><br/>Type: ${b.building_type} · Rooms: ${b.registeredRooms}<br/>Open issues: ${b.openIssues} · Assets: ${b.registeredAssetsCount}`
      );

      marker.on("click", () => {
        onSelect(b.id);
      });

      marker.addTo(group);

      if (isSelected) {
        map.panTo([Number(b.latitude), Number(b.longitude)], { animate: true });
      }
    }
  }, [buildings, selectedId, onSelect, infoLayer]);

  const useDarkTiles = baseLayer === "dark" || (baseLayer === "auto" && isDark);

  return (
    <div className="space-y-2">
      {tileUnavailable && (
        <div
          role="status"
          className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
        >
          OpenStreetMap tiles are temporarily unreachable from the tile server. Use the Campus
          Building Directory to inspect rooms and submit reports.
        </div>
      )}
      <div
        ref={containerRef}
        className={`w-full rounded-xl border border-border z-10 ${
          useDarkTiles ? "campusfix-dark-tiles" : ""
        } ${isFullscreen ? "h-[78vh]" : "h-[540px]"}`}
        aria-label="Interactive OpenStreetMap campus map"
      />
    </div>
  );
}
