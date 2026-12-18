"use client";

import * as React from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Building } from "@/types/domain";

export interface MapRoomSummary {
  id: string;
  room_code: string;
  name: string;
  floor_label: string;
  capacity: number | null;
}

export interface MapBuildingItem extends Building {
  openIssues: number;
  registeredRooms: number;
  documentedCapacityTotal: number | null;
  rooms?: MapRoomSummary[];
}

export function LeafletMapInner({
  centerLat,
  centerLon,
  boundaryGeojson,
  buildings,
  selectedId,
  onSelect,
  isDark,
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
  fitCampusTick?: number;
  resetViewTick?: number;
  isFullscreen?: boolean;
}) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const mapRef = React.useRef<L.Map | null>(null);
  const layerGroupRef = React.useRef<L.LayerGroup | null>(null);
  const boundaryRef = React.useRef<L.Polygon | null>(null);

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

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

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
      layerGroupRef.current = null;
      boundaryRef.current = null;
    };
  }, [centerLat, centerLon, boundaryGeojson]);

  // Fit to campus boundary or mapped markers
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

  // Update markers when buildings or selection change
  React.useEffect(() => {
    const group = layerGroupRef.current;
    const map = mapRef.current;
    if (!group || !map) return;

    group.clearLayers();

    for (const b of buildings) {
      if (b.latitude == null || b.longitude == null) continue;
      const isSelected = b.id === selectedId;
      const color =
        b.openIssues >= 3 ? "#ef4444" : b.openIssues > 0 ? "#f59e0b" : "#10b981";

      const marker = L.circleMarker([Number(b.latitude), Number(b.longitude)], {
        radius: isSelected ? 13 : 10,
        color: isSelected ? "#ffffff" : color,
        weight: isSelected ? 3 : 2,
        fillColor: color,
        fillOpacity: 0.9,
      });

      marker.bindTooltip(
        `${b.code} (${b.openIssues})`,
        {
          permanent: true,
          direction: "right",
          offset: [10, 0],
          className: "text-[11px] font-semibold",
        }
      );

      marker.bindPopup(
        `<strong>${b.code} · ${b.name}</strong><br/>Open issues: ${b.openIssues} · Rooms: ${b.registeredRooms}`
      );

      marker.on("click", () => {
        onSelect(b.id);
      });

      marker.addTo(group);

      if (isSelected) {
        map.panTo([Number(b.latitude), Number(b.longitude)], { animate: true });
      }
    }
  }, [buildings, selectedId, onSelect]);

  return (
    <div
      ref={containerRef}
      className={`w-full rounded-xl border border-border z-10 ${
        isFullscreen ? "h-[78vh]" : "h-[430px]"
      } ${
        isDark ? "[&_.leaflet-tile-pane]:brightness-90 [&_.leaflet-tile-pane]:contrast-105" : ""
      }`}
      aria-label="Interactive OpenStreetMap campus map"
    />
  );
}
