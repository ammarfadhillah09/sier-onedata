"use client";

import React, { useMemo } from "react";
import Link from "next/link";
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

  const totalCodeMappings = useMemo(
    () => tenants.reduce((sum, t) => sum + (t.code_mappings?.length ?? 0), 0),
    [tenants]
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
      recordCount: `${tenants.length} Entitas`,
    },
    {
      method: "GET",
      path: "/api/v1/locations",
      description: "Master Kavling & relasi hunian Many-to-Many SIER-09",
      recordCount: `${locations.length} Kavling`,
    },
    {
      method: "GET",
      path: "/api/v1/utilities",
      description: "Rekam sambungan air industri, listrik & IPAL",
      recordCount: `${utilities.length} Sambungan`,
    },
    {
      method: "GET",
      path: "/api/v1/mapping/[kode_lokal]",
      description: "Resolusi silang kode lokal (T-xx, AST-xx, UT-xx) ke ID Induk",
      recordCount: `${totalCodeMappings} Pemetaan`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
            Ringkasan Tata Kelola Teknis &amp; Integrasi SIER-OneData
          </h1>
          <p className="mt-1 text-[13px] text-[#64748B]">
            Pemantauan REST API Gateway (SIER-09), standar Kamus Data aktif,
            akun PIC terdaftar (RBAC), dan integritas Audit Log.
          </p>
        </div>

        <Link
          href="/tata-kelola"
          className="self-start sm:self-auto rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2.5 text-[13px] font-semibold transition-colors shrink-0"
        >
          Kamus Data &amp; API &rarr;
        </Link>
      </div>

      {error && (
        <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] font-medium text-[#B91C1C]">
          {error}
        </div>
      )}

      {/* 4 KPI Summary Cards (100% Real-Time PostgreSQL, Zero Decorative Icons) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-medium text-[#64748B] leading-snug">
              Status REST API Gateway (SIER-09)
            </p>
            <span className="shrink-0 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
              Online &bull; v1
            </span>
          </div>
          <div>
            <p className="text-[24px] font-bold text-[#0F172A] tabular-nums leading-tight">
              4 Endpoint Aktif
            </p>
            <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
              {loading
                ? "..."
                : `${tenants.length} Tenant • ${locations.length} Kavling • ${utilities.length} Utilitas`}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-medium text-[#64748B] leading-snug">
              Aturan Kamus Data Aktif
            </p>
            <span className="shrink-0 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E40AF]">
              Engine Aktif
            </span>
          </div>
          <div>
            <p className="text-[24px] font-bold text-[#0F172A] tabular-nums leading-tight">
              {ruleStats.activeCount} / {kamusRules.length} Aturan
            </p>
            <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
              {ruleStats.lockedCount} Aturan Terkunci (Isolasi Keuangan &amp; SDM)
            </p>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-medium text-[#64748B] leading-snug">
              Akun PIC Terdaftar (RBAC)
            </p>
            <span className="shrink-0 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D] tabular-nums">
              {loading ? "..." : `${userStats.activeUsers} Aktif`}
            </span>
          </div>
          <div>
            <p className="text-[24px] font-bold text-[#0F172A] tabular-nums leading-tight">
              {loading ? "..." : `${users.length} Akun PIC`}
            </p>
            <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
              {userStats.inactiveUsers} Non-Aktif &bull; 5 Peran RBAC
              terkonfigurasi
            </p>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-medium text-[#64748B] leading-snug">
              Integritas Audit Log Append-Only
            </p>
            <span
              className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                auditStats.allHmacValid
                  ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                  : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
              }`}
            >
              {auditStats.allHmacValid ? "HMAC Valid" : "Anomali Hash"}
            </span>
          </div>
          <div>
            <p className="text-[24px] font-bold text-[#0F172A] tabular-nums leading-tight">
              {loading
                ? "..."
                : auditStats.allHmacValid
                  ? "100% Utuh"
                  : `${auditStats.validHmacCount} / ${auditLogs.length}`}
            </p>
            <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
              {auditLogs.length} Transaksi &bull; {auditStats.picContinuityCount}{" "}
              Serah Terima PIC
            </p>
          </div>
        </div>
      </div>

      {/* Lower Two-Column Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <section className="xl:col-span-7 bg-white rounded-lg border border-[#E2E8F0] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-bold text-[#0F172A]">
                Endpoint REST API Gateway (SIER-09)
              </h2>
              <p className="mt-0.5 text-[12px] text-[#64748B]">
                Distribusi data induk terstandar tanpa modul Keuangan &amp; SDM.
              </p>
            </div>
            <Link
              href="/tata-kelola"
              className="text-[12px] font-semibold text-[#1E40AF] hover:underline shrink-0"
            >
              Uji &amp; Kelola di Kamus Data &amp; API &rarr;
            </Link>
          </div>

          <div className="p-4 space-y-2.5">
            {gatewayEndpoints.map((ep) => (
              <div
                key={ep.path}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 font-mono text-[11px] font-bold text-[#1E40AF]">
                      {ep.method}
                    </span>
                    <code className="font-mono text-[12px] font-semibold text-[#0F172A]">
                      {ep.path}
                    </code>
                  </div>
                  <p className="mt-1 text-[12px] text-[#64748B]">
                    {ep.description}
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D] tabular-nums">
                  {ep.recordCount}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="xl:col-span-5 bg-white rounded-lg border border-[#E2E8F0] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-start justify-between gap-3">
            <div>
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
              className="text-[12px] font-semibold text-[#1E40AF] hover:underline shrink-0"
            >
              Kelola Akun &rarr;
            </Link>
          </div>

          <div className="p-4 space-y-2.5">
            {users.length === 0 ? (
              <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-6 text-center text-[13px] text-[#64748B]">
                {loading
                  ? "Memuat daftar akun PIC dari database..."
                  : "Belum ada akun PIC terdaftar."}
              </div>
            ) : (
              users.slice(0, 6).map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-[#0F172A]">
                      {u.full_name.split("(")[0].trim()}
                    </p>
                    <p className="truncate text-[11px] text-[#64748B]">
                      {u.email} &bull; {getRoleLabel(u.role)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      u.is_active
                        ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                        : "border-[#E2E8F0] bg-white text-[#64748B]"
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
