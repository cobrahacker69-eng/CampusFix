"use client";

import * as React from "react";
import Link from "next/link";
import { Building2, MapPin, Plus, QrCode, Wrench } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/input";
import { QrDownloadCard } from "@/components/assets/qr-download-card";
import type { Asset, Building, CampusLocation, IssueCategory, IssuePriority } from "@/types/domain";

export function LocationsAdminClient({
  initialBuildings,
  initialLocations,
  initialAssets,
  categories,
}: {
  initialBuildings: Building[];
  initialLocations: CampusLocation[];
  initialAssets: Asset[];
  categories: IssueCategory[];
}) {
  const [buildings, setBuildings] = React.useState(initialBuildings);
  const [locations, setLocations] = React.useState(initialLocations);
  const [assets, setAssets] = React.useState(initialAssets);
  const [qrModal, setQrModal] = React.useState<{ token: string; label: string } | null>(null);

  // Quick add states
  const [bldCode, setBldCode] = React.useState("");
  const [bldName, setBldName] = React.useState("");
  const [bldType, setBldType] = React.useState("ACADEMIC");

  const [locBldId, setLocBldId] = React.useState(initialBuildings[0]?.id ?? "");
  const [locRoom, setLocRoom] = React.useState("");
  const [locName, setLocName] = React.useState("");
  const [locFloor, setLocFloor] = React.useState("1st Floor");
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
    const res = await fetch("/api/admin/locations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "location",
        buildingId: locBldId,
        floorLabel: locFloor,
        roomCode: locRoom,
        name: locName,
        locationType: locPrivate ? "HOSTEL_ROOM" : "ROOM",
        isPrivateResidential: locPrivate,
        criticality: "MEDIUM",
      }),
    });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error ?? "Failed creating location");
    setLocations((prev) => [...prev, data.location]);
    setLocRoom("");
    setLocName("");
    toast.success(`Added location ${data.location.room_code}`);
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Buildings, Locations, Assets &amp; QR</h1>
        <p className="text-sm text-muted-foreground">
          Register campus infrastructure and generate printable QR tags for zero-secret reporting.
        </p>
      </div>

      {/* Creation Forms */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Building2 className="h-4 w-4 text-emerald-500" />
              Add Building
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={createBuilding} className="space-y-3">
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
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <MapPin className="h-4 w-4 text-emerald-500" />
              Add Room / Location
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={createLocation} className="space-y-3">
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
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Wrench className="h-4 w-4 text-emerald-500" />
              Register Asset
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={createAsset} className="space-y-3">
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
          </CardContent>
        </Card>
      </div>

      {/* Locations & Assets QR Directory */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Registered Locations ({locations.length})</CardTitle>
            <CardDescription>Click QR to preview &amp; download printable tags</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {locations.map((loc) => (
              <div
                key={loc.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-emerald-500">{loc.room_code}</span>{" "}
                  · <span className="font-medium">{loc.name}</span>
                  <p className="text-muted-foreground">
                    {loc.floor_label} {loc.is_private_residential ? "· Privacy Restricted" : ""}
                  </p>
                </div>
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
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tracked Assets ({assets.length})</CardTitle>
            <CardDescription>Equipment with maintenance history &amp; QR tags</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {assets.map((asset) => (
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
            ))}
          </CardContent>
        </Card>
      </div>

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
    </div>
  );
}
