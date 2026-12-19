"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCampusTheme } from "@/lib/theme/use-campus-theme";
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FilePlus2,
  LayoutDashboard,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  Monitor,
  Moon,
  Search,
  Settings,
  ShieldAlert,
  Sun,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { broadcastAuthChange, subscribeAuthSync } from "@/lib/auth/session-sync";
import { CampusFixLogo } from "@/components/brand/campusfix-logo";
import { NotificationBell } from "@/components/shell/notification-bell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SessionContext, UserRole } from "@/types/domain";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
  section: "overview" | "maintenance" | "admin" | "account";
}

const NAV_GROUPS: Array<{ key: NavItem["section"]; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "maintenance", label: "Campus Maintenance" },
  { key: "admin", label: "Administration" },
  { key: "account", label: "Account" },
];

const NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    roles: ["STUDENT", "FACULTY", "TECHNICIAN", "ADMINISTRATOR"],
    section: "overview",
  },
  {
    label: "Campus Map",
    href: "/map",
    icon: MapPin,
    roles: ["STUDENT", "FACULTY", "TECHNICIAN", "ADMINISTRATOR"],
    section: "overview",
  },
  {
    label: "Classroom & Lab Facilities",
    href: "/map?layer=facilities",
    icon: Building2,
    roles: ["FACULTY"],
    section: "overview",
  },
  {
    label: "Notifications",
    href: "/notifications",
    icon: Bell,
    roles: ["STUDENT", "FACULTY", "TECHNICIAN", "ADMINISTRATOR"],
    section: "overview",
  },
  {
    label: "Campus Notices",
    href: "/announcements",
    icon: Megaphone,
    roles: ["STUDENT", "FACULTY", "TECHNICIAN", "ADMINISTRATOR"],
    section: "overview",
  },
  {
    label: "Report Issue",
    href: "/issues/new",
    icon: FilePlus2,
    roles: ["STUDENT", "FACULTY", "ADMINISTRATOR"],
    section: "maintenance",
  },
  {
    label: "My Reports",
    href: "/issues?scope=mine",
    icon: ClipboardList,
    roles: ["STUDENT", "FACULTY"],
    section: "maintenance",
  },
  {
    label: "All Complaints",
    href: "/issues",
    icon: ClipboardList,
    roles: ["ADMINISTRATOR"],
    section: "maintenance",
  },
  {
    label: "My Work Orders",
    href: "/work-orders",
    icon: Wrench,
    roles: ["TECHNICIAN"],
    section: "maintenance",
  },
  {
    label: "Active Repairs",
    href: "/work-orders?status=IN_PROGRESS",
    icon: Activity,
    roles: ["TECHNICIAN"],
    section: "maintenance",
  },
  {
    label: "Completed Work",
    href: "/work-orders?status=COMPLETED",
    icon: ClipboardList,
    roles: ["TECHNICIAN"],
    section: "maintenance",
  },
  {
    label: "Work Orders",
    href: "/work-orders",
    icon: Wrench,
    roles: ["ADMINISTRATOR"],
    section: "maintenance",
  },
  {
    label: "Campus Intelligence",
    href: "/intelligence",
    icon: Activity,
    roles: ["STUDENT", "FACULTY", "ADMINISTRATOR"],
    section: "maintenance",
  },
  {
    label: "Analytics & Reports",
    href: "/analytics",
    icon: BarChart3,
    roles: ["ADMINISTRATOR"],
    section: "maintenance",
  },
  {
    label: "Triage & Dispatch",
    href: "/admin/issues",
    icon: ShieldAlert,
    roles: ["ADMINISTRATOR"],
    section: "admin",
  },
  {
    label: "Repair Verification",
    href: "/admin/issues?status=RESOLVED_AWAITING_VERIFICATION",
    icon: ShieldAlert,
    roles: ["ADMINISTRATOR"],
    section: "admin",
  },
  {
    label: "Archived Complaints",
    href: "/issues?archived=true",
    icon: ClipboardList,
    roles: ["ADMINISTRATOR"],
    section: "admin",
  },
  {
    label: "Buildings, Assets & QR",
    href: "/admin/locations",
    icon: Building2,
    roles: ["ADMINISTRATOR"],
    section: "admin",
  },
  {
    label: "Staff & Access Requests",
    href: "/admin/staff",
    icon: Users,
    roles: ["ADMINISTRATOR"],
    section: "admin",
  },
  {
    label: "Announcements",
    href: "/admin/announcements",
    icon: Megaphone,
    roles: ["ADMINISTRATOR"],
    section: "admin",
  },
  {
    label: "Availability & Profile",
    href: "/settings",
    icon: Settings,
    roles: ["TECHNICIAN"],
    section: "account",
  },
  {
    label: "Settings & Profile",
    href: "/settings",
    icon: Settings,
    roles: ["STUDENT", "FACULTY", "ADMINISTRATOR"],
    section: "account",
  },
];

export function AppShell({
  session,
  children,
}: {
  session: SessionContext;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, cycleTheme } = useCampusTheme(session.user.id, session.preferences);
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searching, setSearching] = React.useState(false);
  const [searchResults, setSearchResults] = React.useState<{
    issues: Array<{ id: string; reference_code: string; title: string; status: string }>;
    buildings: Array<{ id: string; code: string; name: string }>;
    locations: Array<{ id: string; room_code: string; name: string; floor_label: string }>;
    assets: Array<{ id: string; asset_tag: string; name: string }>;
    workOrders?: Array<{ id: string; reference_code: string; title: string; status: string }>;
  } | null>(null);
  const [activeSearchIdx, setActiveSearchIdx] = React.useState(-1);
  const [syncingIdentity, setSyncingIdentity] = React.useState(false);
  const searchRef = React.useRef<HTMLDivElement>(null);
  const mounted = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  React.useEffect(() => {
    let activeController: AbortController | null = null;
    let redirecting = false;

    const verifyAuthoritativeSession = async () => {
      if (redirecting) return;
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      try {
        const res = await fetch("/api/auth/session-check", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          authenticated: boolean;
          userId: string | null;
          campusId: string | null;
          role: string | null;
        };
        if (redirecting) return;
        if (!data.authenticated) {
          redirecting = true;
          setSyncingIdentity(true);
          setSearchResults(null);
          window.location.replace("/login");
          return;
        }
        if (
          data.userId !== session.user.id ||
          data.campusId !== session.campus.id ||
          data.role !== session.role
        ) {
          redirecting = true;
          setSyncingIdentity(true);
          setSearchResults(null);
          window.location.reload();
        }
      } catch {
        // Ignore aborted checks
      }
    };

    const unsubscribeSync = subscribeAuthSync(() => {
      void verifyAuthoritativeSession();
    });

    const supabase = getSupabaseBrowserClient();
    const authSub = supabase?.auth.onAuthStateChange(
      (event: string, authSession: { user?: { id?: string } } | null) => {
      if (
        event === "SIGNED_OUT" ||
        (event === "SIGNED_IN" && authSession?.user?.id && authSession.user.id !== session.user.id) ||
        event === "USER_UPDATED"
      ) {
        void verifyAuthoritativeSession();
      }
    });

    const onFocusOrShow = () => void verifyAuthoritativeSession();
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void verifyAuthoritativeSession();
      }
    };

    window.addEventListener("focus", onFocusOrShow);
    window.addEventListener("pageshow", onFocusOrShow);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      activeController?.abort();
      unsubscribeSync();
      authSub?.data.subscription.unsubscribe();
      window.removeEventListener("focus", onFocusOrShow);
      window.removeEventListener("pageshow", onFocusOrShow);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [session.user.id, session.campus.id, session.role]);

  React.useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  React.useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { cache: "no-store" });
        if (res.ok) {
          setSearchResults(await res.json());
          setSearchOpen(true);
        }
      } finally {
        setSearching(false);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const permittedNav = NAV_ITEMS.filter((item) => item.roles.includes(session.role));

  const flatSearchHrefs = React.useMemo(() => {
    if (!searchResults) return [] as string[];
    return [
      ...searchResults.issues.map((i) => `/issues/${i.id}`),
      ...(searchResults.workOrders ?? []).map(() => `/work-orders`),
      ...searchResults.assets.map((a) => `/assets/${a.id}`),
      ...searchResults.buildings.map((b) => `/issues?buildingId=${b.id}`),
      ...searchResults.locations.map((l) => `/issues/new?locationId=${l.id}`),
    ];
  }, [searchResults]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeSearchIdx >= 0 && flatSearchHrefs[activeSearchIdx]) {
      setSearchOpen(false);
      router.push(flatSearchHrefs[activeSearchIdx]);
      return;
    }
    const q = searchQuery.trim();
    setSearchOpen(false);
    router.push(q ? `/issues?q=${encodeURIComponent(q)}` : "/issues");
  };

  const handleLogout = async () => {
    setSyncingIdentity(true);
    setSearchResults(null);
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    }
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    broadcastAuthChange("SIGNED_OUT", null);
    window.location.replace("/");
  };

  const [switchingCampus, setSwitchingCampus] = React.useState(false);

  const handleSwitchCampus = async (campusId: string) => {
    setSwitchingCampus(true);
    try {
      const res = await fetch("/api/campus/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campusId }),
      });
      if (res.ok) {
        broadcastAuthChange("CAMPUS_SWITCHED", session.user.id);
        window.location.reload();
      }
    } finally {
      setSwitchingCampus(false);
    }
  };

  const initials = session.profile.full_name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const SEGMENT_LABELS: Record<string, string> = {
    dashboard: "Dashboard",
    map: "Campus Map",
    notifications: "Notifications",
    issues: "Campus Issues",
    new: "Report Issue",
    "work-orders": "Work Orders",
    intelligence: "Campus Intelligence",
    analytics: "Analytics & Reports",
    admin: "Administration",
    locations: "Campus Infrastructure",
    staff: "Staff & Roles",
    announcements: "Announcements",
    settings: "Settings & Profile",
    assets: "Asset Details",
  };
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const segments = pathname.split("/").filter(Boolean);
  const breadcrumbs = segments.map((segment, idx) => {
    if (UUID_RE.test(segment)) {
      return segments[idx - 1] === "assets" ? "Asset Details" : "Case Details";
    }
    return SEGMENT_LABELS[segment] ?? segment.replace(/-/g, " ");
  });

  const renderNavLinks = (isMobile = false) => (
    <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3" aria-label="Primary navigation">
      {NAV_GROUPS.map((group) => {
        const items = permittedNav.filter((item) => item.section === group.key);
        if (items.length === 0) return null;
        return (
          <div key={group.key} className="space-y-1">
            {(!collapsed || isMobile) && (
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group.label}
              </p>
            )}
            {items.map((item) => {
              const Icon = item.icon;
              const baseHref = item.href.split("?")[0];
              const hasQuery = item.href.includes("?");
              const active =
                !hasQuery &&
                (pathname === baseHref ||
                  (baseHref !== "/dashboard" &&
                    baseHref !== "/issues" &&
                    baseHref !== "/admin/issues" &&
                    baseHref !== "/work-orders" &&
                    baseHref !== "/map" &&
                    pathname.startsWith(baseHref)));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => isMobile && setMobileOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  )}
                  title={collapsed && !isMobile ? item.label : undefined}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar (fixed height with independent scroll) */}
      <aside
        className={cn(
          "no-print hidden border-r border-border bg-card md:sticky md:top-0 md:flex md:h-screen md:shrink-0 md:flex-col md:transition-all",
          collapsed ? "w-16" : "w-64"
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-border px-3">
          <Link href="/dashboard" className="overflow-hidden">
            <CampusFixLogo showWordmark={!collapsed} size="sm" />
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {renderNavLinks(false)}

        <div className="border-t border-border p-3">
          {!collapsed && (
            <div className="mb-2 space-y-2 rounded-lg bg-secondary/70 p-2.5 text-xs">
              {session.memberships && session.memberships.length > 1 ? (
                <div className="space-y-1">
                  <label
                    htmlFor="campus-switcher"
                    className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    Active Campus
                  </label>
                  <select
                    id="campus-switcher"
                    value={session.campus.id}
                    disabled={switchingCampus}
                    onChange={(e) => void handleSwitchCampus(e.target.value)}
                    className="w-full rounded-md border border-border bg-background px-2 py-1 text-xs font-medium text-foreground"
                  >
                    {session.memberships.map((m) => (
                      <option key={m.campus_id} value={m.campus_id}>
                        {m.campus.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <p className="truncate font-semibold text-foreground">{session.campus.name}</p>
              )}
              <p className="text-[11px] text-muted-foreground">
                Role: <span className="font-medium text-emerald-500">{session.role}</span>
              </p>
            </div>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            className="w-full justify-start text-muted-foreground hover:text-destructive"
          >
            <LogOut className="h-4 w-4" />
            {!collapsed && <span>Sign out</span>}
          </Button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 flex-col border-r border-border bg-card">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <CampusFixLogo size="sm" />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-secondary"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(true)}
            <div className="border-t border-border p-3 space-y-2">
              {session.memberships && session.memberships.length > 1 && (
                <div className="rounded-lg bg-secondary/70 p-2 text-xs">
                  <label
                    htmlFor="mobile-campus-switcher"
                    className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    Active Campus
                  </label>
                  <select
                    id="mobile-campus-switcher"
                    value={session.campus.id}
                    disabled={switchingCampus}
                    onChange={(e) => void handleSwitchCampus(e.target.value)}
                    className="w-full rounded-md border border-border bg-background px-2 py-1 text-xs font-medium text-foreground"
                  >
                    {session.memberships.map((m) => (
                      <option key={m.campus_id} value={m.campus_id}>
                        {m.campus.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                className="w-full justify-start text-muted-foreground hover:text-destructive"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign out</span>
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-card/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-border p-2 text-foreground md:hidden cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>

            <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 text-xs text-muted-foreground lg:flex">
              <span className="font-medium text-foreground">CampusFix</span>
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={`${crumb}-${idx}`}>
                  <span>/</span>
                  <span className="capitalize">{crumb}</span>
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div ref={searchRef} className="relative hidden max-w-sm flex-1 sm:block">
            <form onSubmit={handleSearch}>
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                <input
                  type="search"
                  value={searchQuery}
                  onFocus={() => searchResults && setSearchOpen(true)}
                  onKeyDown={(e) => {
                    if (!searchOpen || flatSearchHrefs.length === 0) return;
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setActiveSearchIdx((i) => (i + 1) % flatSearchHrefs.length);
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setActiveSearchIdx((i) => (i <= 0 ? flatSearchHrefs.length - 1 : i - 1));
                    } else if (e.key === "Escape") {
                      setSearchOpen(false);
                      setActiveSearchIdx(-1);
                    }
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSearchQuery(val);
                    setActiveSearchIdx(-1);
                    if (val.trim().length < 2) {
                      setSearchResults(null);
                      setSearching(false);
                    }
                  }}
                  placeholder="Search CF-2026, issues, buildings, assets…"
                  aria-label="Global campus search"
                  className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </form>

            {searchOpen && searchQuery.trim().length >= 2 && (
              <div className="absolute left-0 right-0 z-50 mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-border bg-popover p-2 text-xs text-popover-foreground shadow-xl">
                {searching ? (
                  <p className="p-3 text-center text-muted-foreground">Searching…</p>
                ) : !searchResults ||
                  (searchResults.issues.length === 0 &&
                    (searchResults.workOrders?.length ?? 0) === 0 &&
                    searchResults.buildings.length === 0 &&
                    searchResults.locations.length === 0 &&
                    searchResults.assets.length === 0) ? (
                  <p className="p-3 text-center text-muted-foreground">
                    No matching campus records found.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {searchResults.issues.length > 0 && (
                      <div>
                        <p className="px-2 py-1 text-[10px] font-semibold uppercase text-muted-foreground">
                          Issues
                        </p>
                        {searchResults.issues.map((i, idx) => (
                          <Link
                            key={i.id}
                            href={`/issues/${i.id}`}
                            onClick={() => setSearchOpen(false)}
                            className={cn(
                              "flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-secondary",
                              activeSearchIdx === idx && "bg-secondary"
                            )}
                          >
                            <span className="truncate font-medium">
                              <span className="font-mono text-emerald-500">{i.reference_code}</span>{" "}
                              · {i.title}
                            </span>
                            <Badge variant="secondary" className="text-[10px]">
                              {i.status.replace(/_/g, " ")}
                            </Badge>
                          </Link>
                        ))}
                      </div>
                    )}
                    {(searchResults.workOrders?.length ?? 0) > 0 && (
                      <div>
                        <p className="px-2 py-1 text-[10px] font-semibold uppercase text-muted-foreground">
                          Work Orders
                        </p>
                        {(searchResults.workOrders ?? []).map((w) => (
                          <Link
                            key={w.id}
                            href="/work-orders"
                            onClick={() => setSearchOpen(false)}
                            className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-secondary"
                          >
                            <span className="truncate font-medium">
                              <span className="font-mono text-emerald-500">{w.reference_code}</span>{" "}
                              · {w.title}
                            </span>
                            <Badge variant="info" className="text-[10px]">
                              {w.status.replace(/_/g, " ")}
                            </Badge>
                          </Link>
                        ))}
                      </div>
                    )}
                    {searchResults.assets.length > 0 && (
                      <div>
                        <p className="px-2 py-1 text-[10px] font-semibold uppercase text-muted-foreground">
                          Assets
                        </p>
                        {searchResults.assets.map((a) => (
                          <Link
                            key={a.id}
                            href={`/assets/${a.id}`}
                            onClick={() => setSearchOpen(false)}
                            className="block truncate rounded-md px-2 py-1.5 hover:bg-secondary"
                          >
                            <span className="font-mono text-emerald-500">{a.asset_tag}</span> ·{" "}
                            {a.name}
                          </Link>
                        ))}
                      </div>
                    )}
                    {searchResults.buildings.length > 0 && (
                      <div>
                        <p className="px-2 py-1 text-[10px] font-semibold uppercase text-muted-foreground">
                          Buildings
                        </p>
                        {searchResults.buildings.map((b) => (
                          <Link
                            key={b.id}
                            href={`/issues?buildingId=${b.id}`}
                            onClick={() => setSearchOpen(false)}
                            className="block truncate rounded-md px-2 py-1.5 hover:bg-secondary"
                          >
                            <span className="font-mono text-emerald-500">{b.code}</span> · {b.name}
                          </Link>
                        ))}
                      </div>
                    )}
                    {searchResults.locations.length > 0 && (
                      <div>
                        <p className="px-2 py-1 text-[10px] font-semibold uppercase text-muted-foreground">
                          Locations
                        </p>
                        {searchResults.locations.map((l) => (
                          <Link
                            key={l.id}
                            href={`/issues/new?locationId=${l.id}`}
                            onClick={() => setSearchOpen(false)}
                            className="block truncate rounded-md px-2 py-1.5 hover:bg-secondary"
                          >
                            <span className="font-mono text-emerald-500">{l.room_code}</span> ·{" "}
                            {l.name} ({l.floor_label})
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={cycleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-secondary cursor-pointer"
              aria-label="Switch color theme"
              title={mounted ? `Theme: ${theme}` : "Switch theme"}
            >
              {mounted && theme === "light" ? (
                <Sun className="h-4 w-4" />
              ) : mounted && theme === "system" ? (
                <Monitor className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <NotificationBell
              key={`${session.user.id}:${session.campus.id}`}
              userId={session.user.id}
              initialItems={session.initialNotifications}
              initialUnreadCount={session.initialUnreadCount}
            />

            <Link
              href="/settings"
              className="flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 hover:bg-secondary transition-colors"
            >
              {session.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={session.avatarUrl}
                  alt={session.profile.full_name}
                  className="h-6 w-6 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20 text-[11px] font-bold text-emerald-500">
                  {initials || "CF"}
                </span>
              )}
              <div className="hidden text-left sm:block">
                <p className="max-w-[120px] truncate text-xs font-medium leading-none">
                  {session.profile.full_name}
                </p>
                <Badge variant="secondary" className="mt-0.5 px-1.5 py-0 text-[10px]">
                  {session.role}
                </Badge>
              </div>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          {syncingIdentity && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/95 backdrop-blur-sm">
              <div className="space-y-3 text-center">
                <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
                <p className="text-sm font-medium text-foreground">
                  Synchronizing workspace identity…
                </p>
              </div>
            </div>
          )}
          {session.campus.is_prototype && (
            <div className="no-print mb-5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-2.5 text-xs text-foreground">
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                {session.campus.prototype_notice ??
                  "CampusFix — Independent campus maintenance prototype for Ramaiah Institute of Technology."}
              </span>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
