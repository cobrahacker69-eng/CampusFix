"use client";

import * as React from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Building } from "@/types/domain";

export interface MapBuildingItem extends Building {
  openIssues: number;
  registeredRooms: number;
  documentedCapacityTotal: number | null;
}

export function LeafletMapInner({
  centerLat,
  centerLon,
  boundaryGeojson,
  buildings,
  selectedId,
  onSelect,
  isDark,
}: {
  centerLat: number;
  centerLon: number;
  boundaryGeojson?: { type: "Polygon"; coordinates: number[][][] } | null;
  buildings: MapBuildingItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  isDark: boolean;
}) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const mapRef = React.useRef<L.Map | null>(null);
  const layerGroupRef = React.useRef<L.LayerGroup | null>(null);

  // Initialize Leaflet map once
  React.useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [centerLat, centerLon],
      zoom: 17,
      minZoom: 15,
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
      L.polygon(latLngs, {
        color: "#10b981",
        weight: 2,
        opacity: 0.85,
        fillColor: "#10b981",
        fillOpacity: 0.08,
      }).addTo(map);
    }

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [centerLat, centerLon, boundaryGeojson]);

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
        radius: isSelected ? 12 : 9,
        color: isSelected ? "#ffffff" : color,
        weight: isSelected ? 3 : 2,
        fillColor: color,
        fillOpacity: 0.85,
      });

      marker.bindTooltip(`${b.code} · ${b.name} (${b.openIssues} open)`, {
        direction: "top",
        offset: [0, -8],
      });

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
      className={`h-[420px] w-full rounded-xl border border-border z-10 ${
        isDark ? "[&_.leaflet-tile-pane]:brightness-90 [&_.leaflet-tile-pane]:contrast-105" : ""
      }`}
      aria-label="Interactive OpenStreetMap campus map"
    />
  );
}
