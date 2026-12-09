"use client";

import React, { useEffect, useLayoutEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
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

const ROUTE_TITLES: Record<string, string> = {
  "/dashboard": "Dashboard Eksekutif",
  "/master-data": "Direktori Data Induk (Single Source of Truth)",
  "/validation-gate": "Validation & Conflict Gate",
  "/audit-logs": "Riwayat Audit Log (Append-Only)",
  "/tata-kelola": "Tata Kelola Teknis & REST API Gateway",
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isReady, logout } = useAuth();
  const { dashboardStats, loading, refreshAll } = useData();

  const [mobileOpen, setMobileOpen] = useState(false);

  // Reset transient drawer when Next.js <Activity> hides the component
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
          <div className="h-9 w-9 rounded-full border-3 border-[#0B2C52] border-t-transparent animate-spin" />
          <p className="text-sm font-medium">
            Memverifikasi sesi terotorisasi SIER-OneData...
          </p>
        </div>
      </div>
    );
  }

  const roleMeta = ROLE_META[user.role];
  const currentTitle = ROUTE_TITLES[pathname] ?? "SIER-OneData";

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
    router.refresh();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0B2C52] text-white">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-5 py-5 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 border border-white/15 text-sky-200 shadow-inner">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-white">
              SIER-OneData
            </p>
            <p className="text-[11px] text-sky-200/80 leading-tight">
              PT SIER • Single Source of Truth
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-sky-200 hover:bg-white/10"
          aria-label="Tutup menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300/60">
          Menu Utama Portal
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          const restricted = item.itOnly && !canAccessGovernance(user.role);
          const showConflictBadge =
            item.href === "/validation-gate" &&
            dashboardStats.pendingConflicts > 0;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`group flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? "bg-white text-[#0B2C52] shadow-sm"
                  : restricted
                    ? "text-sky-200/55 hover:bg-white/5 hover:text-sky-100"
                    : "text-sky-100/85 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-3 truncate">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? "text-[#1D5FA7]" : "text-sky-300/80"
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {showConflictBadge && (
                <span
                  className={`ml-2 inline-flex items-center justify-center rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    active
                      ? "bg-red-100 text-red-700"
                      : "bg-red-500 text-white"
                  }`}
                >
                  {dashboardStats.pendingConflicts}
                </span>
              )}
              {restricted && (
                <Lock className="ml-2 h-3.5 w-3.5 shrink-0 text-sky-300/50" />
              )}
            </Link>
          );
        })}

        {/* Isolation Notice */}
        <div className="mt-5 mx-1 rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300 mt-0.5" />
            <div>
              <p className="text-[11px] font-semibold text-emerald-200">
                Keuangan &amp; SDM Terisolasi
              </p>
              <p className="text-[10px] leading-relaxed text-sky-200/75 mt-0.5">
                Sistem hanya memproses data operasional Tenant, Kavling, dan
                Utilitas sesuai kebijakan kerahasiaan PT SIER.
              </p>
            </div>
          </div>
        </div>
      </nav>

      {/* Active PIC Info + Logout */}
      <div className="border-t border-white/10 p-3 bg-[#071E3A]/60">
        <div className="rounded-xl bg-white/5 border border-white/10 p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">
                {user.full_name.split("(")[0].trim()}
              </p>
              <p className="truncate text-[11px] text-sky-200/75">
                {user.email}
              </p>
            </div>
            <span className="shrink-0 rounded-md bg-sky-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-100 border border-sky-300/20">
              {roleMeta.shortLabel}
            </span>
          </div>
          <p className="mt-1.5 text-[10px] text-sky-200/70 leading-snug">
            {roleMeta.ownership}
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/35 px-2.5 py-1.5 text-[11px] font-medium text-red-100 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Keluar Sesi</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F7FA]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-72 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                <span>SIER-OneData</span>
                <span>/</span>
                <span className="truncate font-medium text-slate-700">
                  {currentTitle}
                </span>
              </div>
              <h1 className="truncate text-base sm:text-lg font-bold text-[#0B2C52]">
                {currentTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${roleMeta.badgeClass}`}
            >
              {roleMeta.label}
            </span>
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-200 px-2.5 py-1 text-xs font-medium">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              PostgreSQL • Prisma API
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
