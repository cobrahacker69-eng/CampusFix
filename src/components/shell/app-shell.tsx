"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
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
  section: "workspace" | "operations" | "admin";
}

const NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    roles: ["STUDENT", "FACULTY", "TECHNICIAN", "ADMINISTRATOR"],
    section: "workspace",
  },
  {
    label: "Report Issue",
    href: "/issues/new",
    icon: FilePlus2,
    roles: ["STUDENT", "FACULTY", "TECHNICIAN", "ADMINISTRATOR"],
    section: "workspace",
  },
  {
    label: "Campus Issues",
    href: "/issues",
    icon: ClipboardList,
    roles: ["STUDENT", "FACULTY", "TECHNICIAN", "ADMINISTRATOR"],
    section: "workspace",
  },
  {
    label: "Notifications",
    href: "/notifications",
    icon: Bell,
    roles: ["STUDENT", "FACULTY", "TECHNICIAN", "ADMINISTRATOR"],
    section: "workspace",
  },
  {
    label: "Work Orders",
    href: "/work-orders",
    icon: Wrench,
    roles: ["TECHNICIAN", "ADMINISTRATOR"],
    section: "operations",
  },
  {
    label: "Campus Intelligence",
    href: "/intelligence",
    icon: Activity,
    roles: ["FACULTY", "TECHNICIAN", "ADMINISTRATOR"],
    section: "operations",
  },
  {
    label: "Analytics & Reports",
    href: "/analytics",
    icon: BarChart3,
    roles: ["ADMINISTRATOR", "FACULTY"],
    section: "operations",
  },
  {
    label: "Triage & Dispatch",
    href: "/admin/issues",
    icon: ShieldAlert,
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
    label: "Staff & Roles",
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
    label: "Settings & Profile",
    href: "/settings",
    icon: Settings,
    roles: ["STUDENT", "FACULTY", "TECHNICIAN", "ADMINISTRATOR"],
    section: "workspace",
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
  const { theme, setTheme } = useTheme();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const mounted = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  React.useEffect(() => {
    if (session.preferences?.theme) {
      setTheme(session.preferences.theme);
    }
  }, [session.preferences?.theme, setTheme]);

  const permittedNav = NAV_ITEMS.filter((item) => item.roles.includes(session.role));

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    router.push(q ? `/issues?q=${encodeURIComponent(q)}` : "/issues");
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  };

  const cycleTheme = async () => {
    const nextTheme = theme === "dark" ? "light" : theme === "light" ? "system" : "dark";
    setTheme(nextTheme);
    await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "preferences",
        data: { ...session.preferences, theme: nextTheme },
      }),
    }).catch(() => undefined);
  };

  const initials = session.profile.full_name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const breadcrumbs = pathname
    .split("/")
    .filter(Boolean)
    .map((segment) => segment.replace(/-/g, " "));

  const renderNavLinks = (isMobile = false) => (
    <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3" aria-label="Primary navigation">
      {permittedNav.map((item) => {
        const Icon = item.icon;
        const active =
          pathname === item.href ||
          (item.href !== "/dashboard" &&
            item.href !== "/issues" &&
            pathname.startsWith(item.href)) ||
          (item.href === "/issues" && pathname === "/issues");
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
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "no-print hidden border-r border-border bg-card md:flex md:flex-col md:transition-all",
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
            <div className="mb-2 rounded-lg bg-secondary/70 p-2.5 text-xs">
              <p className="truncate font-semibold text-foreground">{session.campus.name}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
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
            <div className="border-t border-border p-3">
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

          <form onSubmit={handleSearch} className="hidden max-w-sm flex-1 sm:block">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search reference code, issue, or location…"
                className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </form>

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

            <NotificationBell userId={session.user.id} />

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

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
