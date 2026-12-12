"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, X } from "lucide-react";
import { SierLogoMark } from "@/components/bisnis/SierLogoMark";
import { useAuth } from "@/context/AuthContext";
import { useBreadcrumb } from "@/context/BreadcrumbContext";
import { useData } from "@/context/DataContext";
import { ROLE_META, canAccessRoute } from "@/lib/rbac";
import type { UserDTO } from "@/types/api";

const PORTAL_NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard Eksekutif" },
  { href: "/master-data", label: "Direktori Data Induk" },
  { href: "/validation-gate", label: "Validation & Conflict Gate" },
  { href: "/audit-logs", label: "Riwayat Audit Log" },
  { href: "/tata-kelola", label: "Kamus Data & API" },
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

export function BisnisAppShell({
  user,
  children,
}: {
  user: UserDTO;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout } = useAuth();
  const { dashboardStats, stagingRows, loading, refreshAll } = useData();
  const { customTrail } = useBreadcrumb();

  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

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
  const visibleNavItems = PORTAL_NAV_ITEMS.filter((item) =>
    canAccessRoute(item.href, user.role)
  );

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
    router.refresh();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white text-[#334155]">
      <div className="flex items-center justify-between gap-2 px-4 py-4 border-b border-[#E2E8F0] shrink-0">
        <Link
          href={roleMeta.defaultRoute}
          onClick={() => setDrawerOpen(false)}
          className="min-w-0"
        >
          <SierLogoMark variant="sidebar" />
        </Link>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden rounded p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          aria-label="Tutup menu navigasi"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {visibleNavItems.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const showBadge =
            item.href === "/validation-gate" && totalConflictBadge > 0;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center justify-between rounded-md px-3 py-2.5 text-[13px] transition-colors ${
                active
                  ? "bg-[#0F3D68] text-white font-semibold"
                  : "text-[#334155] font-medium hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              }`}
            >
              <span className="truncate">{item.label}</span>
              {showBadge && (
                <span
                  className={`ml-2 inline-flex min-w-5 h-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums ${
                    active
                      ? "bg-white text-[#0F3D68]"
                      : "bg-[#FEE2E2] text-[#B91C1C]"
                  }`}
                >
                  {totalConflictBadge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[#E2E8F0] shrink-0">
        <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#CBD5E1] bg-white text-[11px] font-bold text-[#0F3D68]">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-[#0F172A] leading-tight">
                  {displayName}
                </p>
                <p className="truncate text-[11px] text-[#64748B] mt-0.5">
                  {roleMeta.label}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="shrink-0 rounded px-2 py-1 text-[11px] font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors"
              title="Keluar dari sesi SIER-OneData"
            >
              Keluar
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 z-40 w-[232px] border-r border-[#E2E8F0] bg-white">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      <div
        className={`fixed inset-0 z-50 lg:hidden ${
          drawerOpen ? "pointer-events-auto" : "pointer-events-none"
        }`}
        aria-hidden={!drawerOpen}
      >
        <div
          onClick={() => setDrawerOpen(false)}
          className={`absolute inset-0 bg-[#0F172A]/40 transition-opacity duration-200 ${
            drawerOpen ? "opacity-100" : "opacity-0"
          }`}
        />
        <aside
          className={`absolute inset-y-0 left-0 w-64 max-w-[85vw] border-r border-[#E2E8F0] bg-white transition-transform duration-200 ease-out ${
            drawerOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          {sidebarContent}
        </aside>
      </div>

      {/* Main Content Area */}
      <div className="flex min-h-screen min-w-0 flex-col lg:pl-[232px]">
        <header className="px-4 sm:px-6 lg:px-8 pt-4 pb-2 flex items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#334155] hover:bg-[#F1F5F9]"
              aria-label="Buka menu navigasi"
              aria-expanded={drawerOpen}
            >
              <Menu className="h-3.5 w-3.5" />
              <span>Menu</span>
            </button>
            <nav
              aria-label="Breadcrumb"
              className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#64748B] min-w-0"
            >
              {trail.map((segment, index) => {
                const isLast = index === trail.length - 1;
                return (
                  <React.Fragment key={`${segment}-${index}`}>
                    {index > 0 && <span className="text-[#94A3B8]">&gt;</span>}
                    <span
                      className={`truncate ${
                        isLast
                          ? "font-semibold text-[#0F172A]"
                          : "font-medium text-[#64748B]"
                      }`}
                    >
                      {segment}
                    </span>
                  </React.Fragment>
                );
              })}
            </nav>
          </div>

          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={loading}
            className="shrink-0 whitespace-nowrap rounded-md border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] px-3 py-1.5 text-[12px] font-medium text-[#334155] transition-colors disabled:opacity-50"
            title="Muat ulang data dari database"
          >
            {loading ? "Memuat..." : "Muat Ulang"}
          </button>
        </header>

        <main className="min-w-0 flex-1 overflow-x-hidden px-4 sm:px-6 lg:px-8 py-4 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
