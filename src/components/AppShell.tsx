"use client";

import React, { useEffect, useLayoutEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  ChevronRight,
  Database,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  RefreshCw,
  Settings2,
  ShieldCheck,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { useBreadcrumb } from "@/context/BreadcrumbContext";
import { ROLE_META, canAccessGovernance } from "@/lib/rbac";

const NAV_ITEMS = [
  {
    href: "/dashboard",
    label: "Dashboard Eksekutif",
    icon: LayoutDashboard,
    itOnly: false,
  },
  {
    href: "/master-data",
    label: "Direktori Data Induk",
    icon: Database,
    itOnly: false,
  },
  {
    href: "/validation-gate",
    label: "Validation & Conflict Gate",
    icon: FileSpreadsheet,
    itOnly: false,
  },
  {
    href: "/audit-logs",
    label: "Riwayat Audit Log",
    icon: History,
    itOnly: false,
  },
  {
    href: "/tata-kelola",
    label: "Kamus Data & API",
    icon: Settings2,
    itOnly: true,
  },
];

const DEFAULT_BREADCRUMBS: Record<string, string[]> = {
  "/dashboard": ["Beranda", "Dashboard Eksekutif"],
  "/master-data": ["Beranda", "Direktori Data Induk", "Master Tenant"],
  "/validation-gate": ["Beranda", "Validation & Conflict Gate"],
  "/audit-logs": ["Beranda", "Riwayat Audit Log"],
  "/tata-kelola": ["Beranda", "Kamus Data & API"],
};

function getInitials(name: string): string {
  const clean = name.split("(")[0].trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SP";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isReady, logout } = useAuth();
  const { dashboardStats, stagingRows, loading, refreshAll } = useData();
  const { customTrail } = useBreadcrumb();

  const [mobileOpen, setMobileOpen] = useState(false);

  useLayoutEffect(() => {
    return () => {
      setMobileOpen(false);
    };
  }, []);

  useEffect(() => {
    if (isReady && !user) {
      router.replace("/login");
    }
  }, [isReady, user, router]);

  if (!isReady || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F7FA]">
        <div className="flex flex-col items-center gap-3 text-slate-600">
          <div className="h-8 w-8 rounded-full border-2 border-[#0B4A82] border-t-transparent animate-spin" />
          <p className="text-xs font-medium text-slate-500">
            Memverifikasi sesi terotorisasi SIER-OneData...
          </p>
        </div>
      </div>
    );
  }

  const roleMeta = ROLE_META[user.role];
  const stagingConflictCount = stagingRows.filter(
    (r) => r.statusValidasi === "CONFLICT"
  ).length;
  const totalConflictBadge =
    dashboardStats.pendingConflicts + stagingConflictCount;

  const trail =
    pathname === "/master-data" && customTrail && customTrail.length > 0
      ? customTrail
      : (DEFAULT_BREADCRUMBS[pathname] ?? ["Beranda", "SIER-OneData"]);

  const displayName = user.full_name.split("(")[0].trim();
  const initials = getInitials(user.full_name);

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
    router.refresh();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200 text-slate-700">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-4 h-16 border-b border-slate-200">
        <Link
          href={roleMeta.defaultRoute}
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 min-w-0"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0B4A82] text-white shadow-xs">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight text-[#083B70] truncate">
              SIER-OneData
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              PT SIER &bull; Single Source of Truth
            </p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          aria-label="Tutup menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Menu Utama
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const restricted = item.itOnly && !canAccessGovernance(user.role);
          const showConflictBadge =
            item.href === "/validation-gate" && totalConflictBadge > 0;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`group flex items-center justify-between rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors ${
                active
                  ? "bg-[#0B4A82] text-white shadow-xs"
                  : restricted
                    ? "text-slate-400 hover:bg-slate-50 hover:text-slate-600"
                    : "text-slate-600 hover:bg-slate-100 hover:text-[#083B70]"
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active
                      ? "text-white"
                      : restricted
                        ? "text-slate-400"
                        : "text-slate-500 group-hover:text-[#0B4A82]"
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {showConflictBadge && (
                <span
                  className={`ml-2 inline-flex min-w-5 h-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums ${
                    active
                      ? "bg-white text-[#0B4A82]"
                      : "bg-red-600 text-white"
                  }`}
                >
                  {totalConflictBadge}
                </span>
              )}
              {restricted && (
                <Lock
                  className={`ml-2 h-3.5 w-3.5 shrink-0 ${
                    active ? "text-white/80" : "text-slate-400"
                  }`}
                />
              )}
            </Link>
          );
        })}

        {/* Isolation Notice */}
        <div className="mt-6 mx-0.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
            <div>
              <p className="text-[11px] font-semibold text-slate-800">
                Keuangan &amp; SDM Terisolasi
              </p>
              <p className="text-[10.5px] leading-relaxed text-slate-500 mt-0.5">
                Hanya data operasional Tenant, Kavling, dan Utilitas yang
                diproses sesuai kebijakan PT SIER.
              </p>
            </div>
          </div>
        </div>
      </nav>

      {/* Active PIC Info + Logout */}
      <div className="border-t border-slate-200 p-3 bg-slate-50/70">
        <div className="rounded-xl bg-white border border-slate-200 p-3 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0B4A82] text-xs font-bold text-white">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-slate-900">
                {displayName}
              </p>
              <p className="truncate text-[11px] text-slate-500">{user.email}</p>
            </div>
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10.5px] font-semibold ${roleMeta.badgeClass}`}
            >
              {roleMeta.label}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 transition-colors"
              title="Keluar dari sesi SIER-OneData"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F7FA]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[85vw] h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-xs text-slate-500 min-w-0 overflow-hidden"
            >
              {trail.map((segment, index) => {
                const isLast = index === trail.length - 1;
                return (
                  <React.Fragment key={`${segment}-${index}`}>
                    {index > 0 && (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    )}
                    <span
                      className={`truncate ${
                        isLast
                          ? "font-semibold text-[#083B70]"
                          : "font-medium text-slate-500"
                      }`}
                    >
                      {segment}
                    </span>
                  </React.Fragment>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${roleMeta.badgeClass}`}
            >
              {roleMeta.label}
            </span>
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-200 px-2.5 py-1 text-[11px] font-medium">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              PostgreSQL Connected
            </span>
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors disabled:opacity-50"
              title="Muat ulang data dari database"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              <span className="hidden sm:inline">Muat Ulang</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
