"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  DashboardKpiCard,
  DashboardKpiGrid,
} from "@/components/dashboard/DashboardKpiCard";
import { isPicContinuityAuditLog } from "@/lib/audit-format";
import { getRoleLabel } from "@/lib/rbac";
import { useData } from "@/context/DataContext";

export function ItDashboardView() {
  const {
    tenants,
    locations,
    utilities,
    auditLogs,
    users,
    kamusRules,
    loading,
    error,
  } = useData();

  const activeTenants = useMemo(
    () => tenants.filter((t) => t.status === "ACTIVE"),
    [tenants]
  );
  const activeLocations = useMemo(
    () => locations.filter((l) => l.is_active !== false),
    [locations]
  );
  const activeUtilities = useMemo(
    () => utilities.filter((u) => u.is_active !== false),
    [utilities]
  );

  const totalCodeMappings = useMemo(
    () =>
      activeTenants.reduce(
        (sum, t) => sum + (t.code_mappings?.length ?? 0),
        0
      ),
    [activeTenants]
  );

  const ruleStats = useMemo(() => {
    const activeCount = kamusRules.filter((r) => r.is_active).length;
    const lockedCount = kamusRules.filter((r) => r.is_locked).length;
    return { activeCount, lockedCount };
  }, [kamusRules]);

  const userStats = useMemo(() => {
    const activeUsers = users.filter((u) => u.is_active).length;
    const inactiveUsers = Math.max(0, users.length - activeUsers);
    return { activeUsers, inactiveUsers };
  }, [users]);

  const auditStats = useMemo(() => {
    const validHmacCount = auditLogs.filter(
      (l) => l.is_hmac_valid === true
    ).length;
    const picContinuityCount = auditLogs.filter((l) =>
      isPicContinuityAuditLog(l)
    ).length;
    const allHmacValid =
      auditLogs.length === 0 || validHmacCount === auditLogs.length;
    return { validHmacCount, picContinuityCount, allHmacValid };
  }, [auditLogs]);

  const gatewayEndpoints = [
    {
      method: "GET",
      path: "/api/v1/tenants",
      description: "Master Tenant baku & pemetaan kode lokal lintas divisi",
      recordCount: `${activeTenants.length} Entitas`,
    },
    {
      method: "GET",
      path: "/api/v1/locations",
      description: "Master Kavling & relasi hunian Many-to-Many SIER-09",
      recordCount: `${activeLocations.length} Kavling`,
    },
    {
      method: "GET",
      path: "/api/v1/utilities",
      description: "Rekam sambungan air industri, listrik & IPAL",
      recordCount: `${activeUtilities.length} Sambungan`,
    },
    {
      method: "GET",
      path: "/api/v1/mapping/[kode_lokal]",
      description: "Resolusi silang kode lokal (T-xx, AST-xx, UT-xx) ke ID Induk",
      recordCount: `${totalCodeMappings} Pemetaan`,
    },
  ];

  return (
    <div className="space-y-6 min-w-0">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl sm:text-[22px] font-bold tracking-tight text-[#0F172A] leading-snug">
            Ringkasan Tata Kelola Teknis &amp; Integrasi SIER-OneData
          </h1>
          <p className="mt-1 text-[13px] text-[#64748B] leading-relaxed">
            Pemantauan REST API Gateway (SIER-09), standar Kamus Data aktif,
            akun PIC terdaftar (RBAC), dan integritas Audit Log.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/tata-kelola"
            className="whitespace-nowrap rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2.5 text-[13px] font-semibold transition-colors"
          >
            Kamus Data &amp; API &rarr;
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] font-medium text-[#B91C1C]">
          {error}
        </div>
      )}

      {/* 4 KPI Summary Cards (CSS Subgrid Aligned) */}
      <DashboardKpiGrid>
        <DashboardKpiCard
          title="Status REST API Gateway (SIER-09)"
          badge={<>Online &bull; v1</>}
          badgeTone="emerald"
          value="4 Endpoint Aktif"
          footer={
            loading
              ? "..."
              : `${activeTenants.length} Tenant • ${activeLocations.length} Kavling • ${activeUtilities.length} Utilitas`
          }
        />

        <DashboardKpiCard
          title="Aturan Kamus Data Aktif"
          badge="Engine Aktif"
          badgeTone="blue"
          value={`${ruleStats.activeCount} / ${kamusRules.length} Aturan`}
          footer={
            <>
              {ruleStats.lockedCount} Aturan Terkunci (Isolasi Keuangan &amp;
              SDM)
            </>
          }
        />

        <DashboardKpiCard
          title="Akun PIC Terdaftar (RBAC)"
          badge={loading ? "..." : `${userStats.activeUsers} Aktif`}
          badgeTone="emerald"
          value={loading ? "..." : `${users.length} Akun PIC`}
          footer={
            <>
              {userStats.inactiveUsers} Non-Aktif &bull; 5 Peran RBAC
              terkonfigurasi
            </>
          }
        />

        <DashboardKpiCard
          title="Integritas Audit Log Append-Only"
          badge={auditStats.allHmacValid ? "HMAC Valid" : "Anomali Hash"}
          badgeTone={auditStats.allHmacValid ? "emerald" : "red"}
          value={
            loading
              ? "..."
              : auditStats.allHmacValid
                ? "100% Utuh"
                : `${auditStats.validHmacCount} / ${auditLogs.length}`
          }
          footer={
            <>
              {auditLogs.length} Transaksi &bull; {auditStats.picContinuityCount}{" "}
              Serah Terima PIC
            </>
          }
        />
      </DashboardKpiGrid>

      {/* Lower Two-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-7 min-w-0 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[15px] font-bold text-[#0F172A]">
                Endpoint REST API Gateway (SIER-09)
              </h2>
              <p className="mt-0.5 text-[12px] text-[#64748B]">
                Distribusi data induk terstandar tanpa modul Keuangan &amp; SDM.
              </p>
            </div>
            <Link
              href="/tata-kelola"
              className="text-[12px] font-semibold text-[#1E40AF] hover:underline shrink-0 whitespace-nowrap"
            >
              Uji &amp; Kelola di Kamus Data &amp; API &rarr;
            </Link>
          </div>

          <div className="p-4 space-y-2.5">
            {gatewayEndpoints.map((ep) => (
              <div
                key={ep.path}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-lg border border-slate-200 bg-[#F8FAFC] px-4 py-3 min-w-0"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="shrink-0 whitespace-nowrap rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 font-mono text-[11px] font-bold text-[#1E40AF]">
                      {ep.method}
                    </span>
                    <code className="min-w-0 break-all sm:break-normal font-mono text-[12px] font-semibold text-[#0F172A]">
                      {ep.path}
                    </code>
                  </div>
                  <p className="mt-1 text-[12px] text-[#64748B] leading-relaxed">
                    {ep.description}
                  </p>
                </div>
                <span className="self-start sm:self-center shrink-0 whitespace-nowrap rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D] tabular-nums">
                  {ep.recordCount}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 min-w-0 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[15px] font-bold text-[#0F172A]">
                Akun PIC Terdaftar &amp; Matriks RBAC
              </h2>
              <p className="mt-0.5 text-[12px] text-[#64748B]">
                Data Operasional Master Data:{" "}
                <strong className="text-[#0F172A]">Read-Only</strong> untuk
                Divisi IT
              </p>
            </div>
            <Link
              href="/tata-kelola"
              className="text-[12px] font-semibold text-[#1E40AF] hover:underline shrink-0 whitespace-nowrap"
            >
              Kelola Akun &rarr;
            </Link>
          </div>

          <div className="p-4 space-y-2.5">
            {users.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] px-4 py-6 text-center text-[13px] text-[#64748B]">
                {loading
                  ? "Memuat daftar akun PIC dari database..."
                  : "Belum ada akun PIC terdaftar."}
              </div>
            ) : (
              users.slice(0, 6).map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-[#F8FAFC] px-4 py-2.5 min-w-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-[#0F172A]">
                      {u.full_name.split("(")[0].trim()}
                    </p>
                    <p className="truncate text-[11px] text-[#64748B]">
                      {u.email} &bull; {getRoleLabel(u.role)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      u.is_active
                        ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                        : "border-slate-200 bg-white text-[#64748B]"
                    }`}
                  >
                    {u.is_active ? "Aktif" : "Non-Aktif"}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
