"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BisnisImportModal } from "@/components/bisnis/BisnisImportModal";
import { LocationModal } from "@/components/master-data/LocationModal";
import { getActiveLocationOccupancies } from "@/components/master-data/helpers";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";

export function AsetDashboardView() {
  const router = useRouter();
  const { user } = useAuth();
  const {
    tenants,
    locations,
    utilities,
    validations,
    kamusRules,
    stagingRows,
    dashboardStats,
    loading,
    error,
    setStagingRows,
    addLocation,
    editLocation,
  } = useData();

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const actorName = user?.full_name.split("(")[0].trim() ?? "PIC Divisi Aset";

  const areaMetrics = useMemo(() => {
    let totalAreaSqm = 0;
    let occupiedAreaSqm = 0;
    let multiTenantCount = 0;
    let validCodeCount = 0;

    for (const loc of locations) {
      const area = Number.isFinite(loc.area_sqm) ? loc.area_sqm : 0;
      totalAreaSqm += area;
      const activeOccs = getActiveLocationOccupancies(loc);
      const isOccupied =
        activeOccs.length > 0 || loc.occupancy_status === "OCCUPIED";
      if (isOccupied) {
        occupiedAreaSqm += area;
      }
      if (activeOccs.length > 1) {
        multiTenantCount += 1;
      }
      if (/^(K-(0[1-9]|1[0-2])|SIER-[A-Z0-9-]+)$/i.test(loc.sier_kavling_code) && area > 0) {
        validCodeCount += 1;
      }
    }

    return {
      totalAreaSqm,
      occupiedAreaSqm,
      multiTenantCount,
      validCodeCount,
    };
  }, [locations]);

  const pendingGates = useMemo(
    () => validations.filter((v) => v.status === "PENDING"),
    [validations]
  );

  const doubleKavlingCount = useMemo(
    () =>
      pendingGates.filter(
        (v) =>
          v.conflict_type === "DOUBLE_KAVLING" ||
          v.conflict_type === "DUPLICATE_ENTRY"
      ).length +
      stagingRows.filter((r) => r.statusValidasi === "CONFLICT").length,
    [pendingGates, stagingRows]
  );

  const multiTenantPendingCount = useMemo(
    () =>
      pendingGates.filter((v) => v.conflict_type === "MULTI_TENANT_KAVLING")
        .length,
    [pendingGates]
  );

  const kavlingConflictTotal = doubleKavlingCount + multiTenantPendingCount;

  const spatialSyncRate = useMemo(() => {
    if (locations.length === 0) return 0;
    const effective = Math.max(
      0,
      areaMetrics.validCodeCount - doubleKavlingCount
    );
    return Math.round((effective / locations.length) * 1000) / 10;
  }, [locations.length, areaMetrics.validCodeCount, doubleKavlingCount]);

  const priorityQueue = useMemo(() => {
    const items: Array<{
      id: string;
      code: string;
      name: string;
      badgeLabel: string;
      badgeTone: "amber" | "blue" | "red";
    }> = [];

    for (const v of pendingGates) {
      if (
        v.conflict_type !== "DOUBLE_KAVLING" &&
        v.conflict_type !== "DUPLICATE_ENTRY" &&
        v.conflict_type !== "MULTI_TENANT_KAVLING"
      ) {
        continue;
      }

      const payload = v.payload_json ?? {};
      const code = String(
        payload.sier_kavling_code ??
          payload.proposed_tenant_code ??
          payload.sier_tenant_code ??
          v.id
      );
      const name = String(
        payload.proposed_tenant_name ??
          payload.legal_name ??
          payload.local_code ??
          "Konflik Alokasi Kavling"
      );
      const isAsetDecision =
        v.conflict_type === "DOUBLE_KAVLING" ||
        v.conflict_type === "DUPLICATE_ENTRY";

      items.push({
        id: v.id,
        code,
        name,
        badgeLabel: isAsetDecision
          ? "Keputusan Divisi Aset"
          : "Multi-Tenant (Divisi Bisnis)",
        badgeTone: isAsetDecision ? "red" : "amber",
      });
    }

    for (const r of stagingRows) {
      if (r.statusValidasi !== "CONFLICT") continue;
      items.push({
        id: r.id,
        code: r.kodeKavling || r.suggestedTenantCode,
        name: r.namaTenant,
        badgeLabel: `Konflik Kavling: ${r.kodeKavling}`,
        badgeTone: "red",
      });
    }

    return items;
  }, [pendingGates, stagingRows]);

  const availableKavlings =
    dashboardStats.vacantKavlings + dashboardStats.reservedKavlings;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
            Ringkasan Manajemen Kavling &amp; Properti Kawasan
          </h1>
          <p className="mt-1 text-[13px] text-[#64748B]">
            Pemantauan alokasi kavling baku, okupansi kawasan, relasi
            multi-tenant, dan sinkronisasi spasial SIER-09.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-4 py-2.5 text-[13px] font-semibold text-[#0F172A] transition-colors"
          >
            Impor Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2.5 text-[13px] font-semibold transition-colors"
          >
            + Tambah Kavling Baru
          </button>
        </div>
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
              Total Kavling &amp; Properti Baku
            </p>
            <span className="shrink-0 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E40AF] tabular-nums">
              {loading ? "..." : `${areaMetrics.multiTenantCount} Multi-Tenant`}
            </span>
          </div>
          <div>
            <p className="text-[24px] font-bold text-[#0F172A] tabular-nums leading-tight">
              {loading ? "..." : `${locations.length} Kavling`}
            </p>
            <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
              {dashboardStats.occupiedKavlings} Terisi &bull;{" "}
              {availableKavlings} Tersedia / Dipesan
            </p>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-medium text-[#64748B] leading-snug">
              Tingkat Okupansi Kawasan
            </p>
            <span className="shrink-0 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E40AF] tabular-nums">
              {loading ? "..." : `${dashboardStats.occupancyRate}% Okupansi`}
            </span>
          </div>
          <div>
            <p className="text-[22px] font-bold text-[#0F172A] tabular-nums leading-tight">
              {loading
                ? "..."
                : `${dashboardStats.occupancyRate}% • ${areaMetrics.occupiedAreaSqm.toLocaleString("id-ID")} m²`}
            </p>
            <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
              Terisi dari total{" "}
              {areaMetrics.totalAreaSqm.toLocaleString("id-ID")} m&sup2; lahan
              kawasan
            </p>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-medium text-[#64748B] leading-snug">
              Konflik Kode Kavling Lintas Divisi
            </p>
            <span
              className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                kavlingConflictTotal > 0
                  ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                  : "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
              }`}
            >
              {kavlingConflictTotal > 0 ? "Perlu Keputusan" : "Terkendali"}
            </span>
          </div>
          <div>
            <p className="text-[24px] font-bold text-[#0F172A] tabular-nums leading-tight">
              {loading ? "..." : `${kavlingConflictTotal} Item`}
            </p>
            <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
              {doubleKavlingCount} Konflik Kode Kavling &bull;{" "}
              {multiTenantPendingCount} Klaim Multi-Tenant
            </p>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[12px] font-medium text-[#64748B] leading-snug">
              Sinkronisasi Spasial SIER-09
            </p>
            <span className="shrink-0 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
              API v1 Aktif
            </span>
          </div>
          <div>
            <p className="text-[24px] font-bold text-[#0F172A] tabular-nums leading-tight">
              {loading ? "..." : `${spatialSyncRate}% Sinkron`}
            </p>
            <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
              {locations.length} data kavling siap di{" "}
              <code className="font-mono text-[#1E40AF]">/api/v1/locations</code>
            </p>
          </div>
        </div>
      </div>

      {/* Lower Two-Column Workspace: Decision Queue & RBAC Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <section className="xl:col-span-7 bg-white rounded-lg border border-[#E2E8F0] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-bold text-[#0F172A]">
                Antrean Keputusan Konflik Kavling
              </h2>
              <p className="mt-0.5 text-[12px] text-[#64748B]">
                Menunggu penetapan kode kavling baku dan verifikasi alokasi
                lintas divisi.
              </p>
            </div>
            <Link
              href="/validation-gate"
              className="text-[12px] font-semibold text-[#1E40AF] hover:underline shrink-0"
            >
              Tinjau di Conflict Gate &rarr;
            </Link>
          </div>

          <div className="p-4 space-y-2.5">
            {priorityQueue.length === 0 ? (
              <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-6 text-center text-[13px] text-[#64748B]">
                Tidak ada konflik kode kavling yang menunggu keputusan Divisi
                Aset.
              </div>
            ) : (
              priorityQueue.map((item) => (
                <Link
                  key={item.id}
                  href="/validation-gate"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] px-4 py-3 transition-colors"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-mono text-[12px] font-semibold text-[#1E40AF]">
                      {item.code}
                    </span>
                    <span className="text-[#CBD5E1]">&bull;</span>
                    <span className="text-[13px] font-semibold text-[#0F172A] truncate">
                      {item.name}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      item.badgeTone === "amber"
                        ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
                        : item.badgeTone === "blue"
                          ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]"
                          : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                    }`}
                  >
                    {item.badgeLabel}
                  </span>
                </Link>
              ))
            )}
          </div>
        </section>

        <section className="xl:col-span-5 bg-white rounded-lg border border-[#E2E8F0] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0]">
            <h2 className="text-[15px] font-bold text-[#0F172A]">
              Matriks Hak Akses Divisi Anda (RBAC)
            </h2>
            <p className="mt-0.5 text-[12px] text-[#64748B]">
              Peran Aktif:{" "}
              <strong className="text-[#0F172A]">PIC Divisi Aset</strong>
            </p>
          </div>

          <div className="p-4 space-y-2.5">
            <Link
              href="/master-data?tab=tenants"
              className="flex items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] px-4 py-3 transition-colors"
            >
              <span className="text-[13px] font-semibold text-[#0F172A]">
                Master Tenant ({tenants.length})
              </span>
              <span className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#64748B]">
                Read-Only
              </span>
            </Link>

            <Link
              href="/master-data?tab=locations"
              className="flex items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] px-4 py-3 transition-colors"
            >
              <span className="text-[13px] font-semibold text-[#0F172A]">
                Master Lokasi / Kavling ({locations.length})
              </span>
              <span className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-1 text-[11px] font-semibold text-[#15803D]">
                Akses Edit Penuh
              </span>
            </Link>

            <Link
              href="/master-data?tab=utilities"
              className="flex items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] px-4 py-3 transition-colors"
            >
              <span className="text-[13px] font-semibold text-[#0F172A]">
                Master Utilitas ({utilities.length})
              </span>
              <span className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#64748B]">
                Read-Only
              </span>
            </Link>
          </div>
        </section>
      </div>

      {createModalOpen && (
        <LocationModal
          mode="create"
          tenants={tenants}
          onClose={() => setCreateModalOpen(false)}
          onCreate={addLocation}
          onUpdate={editLocation}
        />
      )}

      {importModalOpen && (
        <BisnisImportModal
          actorName={actorName}
          role={user?.role}
          tenants={tenants}
          kamusRules={kamusRules}
          onClose={() => setImportModalOpen(false)}
          onValidated={({ rows }) => {
            setStagingRows(rows);
            router.push("/validation-gate");
          }}
        />
      )}
    </div>
  );
}
