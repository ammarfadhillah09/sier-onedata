"use client";

import React, { useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import {
  formatOccupancyRoleLabel,
  getActiveLocationOccupancies,
  getActiveTenantOccupancies,
  getTenantDivisionCode,
  isLocationAreaUnset,
  isLocationZoneUnset,
} from "@/components/master-data/helpers";
import {
  buildAuditLookup,
  getAuditActionMeta,
  getAuditEntityTypeLabel,
  summarizeAuditChangesPlainText,
} from "@/lib/audit-format";
import { exportTenantAuditPdf } from "@/lib/exporters";
import { getRoleLabel } from "@/lib/rbac";
import type {
  AuditLogDTO,
  LocationDTO,
  TenantDTO,
  UtilityRecordDTO,
} from "@/types/api";

export type BisnisDetailTab =
  | "summary"
  | "business"
  | "asset"
  | "utilities"
  | "audit";

interface BisnisTenantProfile360Props {
  tenant: TenantDTO;
  locations: LocationDTO[];
  utilities: UtilityRecordDTO[];
  auditLogs: AuditLogDTO[];
  initialTab?: BisnisDetailTab;
  allowTenantWrite: boolean;
  allowLocationWrite: boolean;
  allowUtilityWrite: boolean;
  onBack: () => void;
  onEditTenant: (tenant: TenantDTO) => void;
  onEditLocation?: (location: LocationDTO) => void;
  onEditUtility?: (utility: UtilityRecordDTO) => void;
}

export function BisnisTenantProfile360({
  tenant,
  locations,
  utilities,
  auditLogs,
  initialTab = "summary",
  allowTenantWrite,
  allowLocationWrite,
  allowUtilityWrite,
  onBack,
  onEditTenant,
  onEditLocation,
  onEditUtility,
}: BisnisTenantProfile360Props) {
  const [subTab, setSubTab] = useState<BisnisDetailTab>(initialTab);

  const tenantOccupancies = useMemo(
    () => getActiveTenantOccupancies(tenant, locations),
    [locations, tenant]
  );

  const primaryOccupancy = tenantOccupancies[0] ?? null;

  const tenantUtilities = useMemo(
    () => utilities.filter((u) => u.tenant_id === tenant.id),
    [utilities, tenant.id]
  );

  const waterUtility = tenantUtilities.find((u) => u.utility_type === "WATER");
  const electricUtility = tenantUtilities.find(
    (u) => u.utility_type === "ELECTRICITY"
  );
  const ipalUtility = tenantUtilities.find((u) => u.utility_type === "IPAL");

  const tenantLogs = useMemo(() => {
    const locIds = new Set(tenantOccupancies.map((o) => o.locationId));
    const occIds = new Set(tenantOccupancies.map((o) => o.id));
    const utIds = new Set(tenantUtilities.map((u) => u.id));
    return auditLogs.filter((log) => {
      if (
        log.entity_id === tenant.id ||
        locIds.has(log.entity_id) ||
        occIds.has(log.entity_id) ||
        utIds.has(log.entity_id)
      ) {
        return true;
      }
      const afterStr = JSON.stringify(log.after_json ?? {});
      const beforeStr = JSON.stringify(log.before_json ?? {});
      return (
        afterStr.includes(tenant.sier_tenant_code) ||
        beforeStr.includes(tenant.sier_tenant_code)
      );
    });
  }, [
    auditLogs,
    tenant.id,
    tenant.sier_tenant_code,
    tenantOccupancies,
    tenantUtilities,
  ]);

  const auditLookup = useMemo(
    () =>
      buildAuditLookup({
        tenants: [tenant],
        locations,
        utilities,
        auditLogs: tenantLogs,
      }),
    [tenant, locations, utilities, tenantLogs]
  );

  const bisnisCode =
    getTenantDivisionCode(tenant.id, "BISNIS", [tenant]) || "-";
  const asetCode = getTenantDivisionCode(tenant.id, "ASET", [tenant]) || "-";
  const utilitasCode =
    getTenantDivisionCode(tenant.id, "UTILITAS", [tenant]) || "-";

  const formattedUpdatedAt = new Date(tenant.updated_at).toLocaleString(
    "id-ID",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }
  );

  return (
    <div className="space-y-5">
      {/* Top Back Link */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] px-3 py-1.5 text-[12px] font-semibold text-[#334155] transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali ke Direktori</span>
        </button>
      </div>

      {/* Top 360 Identity Card */}
      <div className="bg-white rounded-lg border border-[#0F3D68] p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[20px] sm:text-[22px] font-bold tracking-tight text-[#0F172A]">
                {tenant.legal_name}
              </h1>
              <span
                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  tenant.status === "ACTIVE"
                    ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
                }`}
              >
                {tenant.status === "ACTIVE"
                  ? "Tenant Aktif"
                  : "Tenant Non-Aktif"}
              </span>
            </div>
            <p className="text-[12px] text-[#64748B]">
              NIB/NPWP:{" "}
              <span className="font-mono font-medium text-[#334155]">
                {tenant.nib_npwp ?? "-"}
              </span>{" "}
              &bull; Sektor:{" "}
              <span className="font-medium text-[#334155]">
                {tenant.industry_sector}
              </span>{" "}
              &bull; Terakhir diperbarui:{" "}
              <span className="font-mono text-[#334155]">
                {formattedUpdatedAt} WIB
              </span>
            </p>
          </div>

          {/* Right Mapping Box */}
          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                Pemetaan Kode Lokal Lintas Divisi (Mapping ID)
              </p>
              <span className="rounded bg-[#0F3D68] px-2.5 py-0.5 font-mono text-[11px] font-bold text-white">
                ID Induk: {tenant.sier_tenant_code}
              </span>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#1E40AF]">
                Divisi Bisnis: {bisnisCode}
              </span>
              <span className="rounded border border-[#E2E8F0] bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-[#334155]">
                Divisi Aset: {asetCode}
              </span>
              <span className="rounded border border-[#E2E8F0] bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-[#334155]">
                Divisi Utilitas: {utilitasCode}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 5 Underline Sub-Tabs */}
      <div className="flex gap-2 overflow-x-auto whitespace-nowrap border-b border-[#E2E8F0] [&>button]:shrink-0">
        {(
          [
            { key: "summary", label: "Ringkasan Terpadu (360°)" },
            { key: "business", label: "Data Bisnis & Kontrak" },
            { key: "asset", label: "Data Aset & Kavling" },
            { key: "utilities", label: "Layanan Utilitas" },
            {
              key: "audit",
              label: `Riwayat Audit Log (Append-Only)`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setSubTab(tab.key)}
            className={`px-3.5 py-2.5 text-[13px] font-semibold border-b-2 transition-colors ${
              subTab === tab.key
                ? "border-[#0F3D68] text-[#0F3D68]"
                : "border-transparent text-[#64748B] hover:text-[#0F172A]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Sub-tab 1: Ringkasan Terpadu (360°) */}
      {subTab === "summary" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-4">
            {/* Informasi Kepemilikan Bisnis */}
            <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[15px] font-bold text-[#0F172A]">
                  Informasi Kepemilikan Bisnis
                </h2>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded border px-2.5 py-0.5 text-[11px] font-semibold ${
                      allowTenantWrite
                        ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
                    }`}
                  >
                    {allowTenantWrite
                      ? "Akses Edit • Pemilik: Divisi Bisnis"
                      : "Read-Only • Pemilik: Divisi Bisnis"}
                  </span>
                  {allowTenantWrite && (
                    <button
                      type="button"
                      onClick={() => onEditTenant(tenant)}
                      className="rounded border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#334155]"
                    >
                      Edit
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px]">
                <div>
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Nama Badan Usaha Baku
                  </p>
                  <p className="mt-1 font-semibold text-[#0F172A]">
                    {tenant.legal_name}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Status Entitas
                  </p>
                  <p className="mt-1 font-medium text-[#0F172A]">
                    {tenant.status === "ACTIVE" ? "Aktif" : "Non-Aktif"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Sektor Industri
                  </p>
                  <p className="mt-1 font-medium text-[#0F172A]">
                    {tenant.industry_sector}
                  </p>
                </div>
              </div>
            </div>

            {/* Lokasi & Aset Kavling (Many-to-Many) */}
            <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[15px] font-bold text-[#0F172A]">
                  Lokasi &amp; Aset Kavling ({tenantOccupancies.length})
                </h2>
                <span
                  className={`rounded border px-2.5 py-0.5 text-[11px] font-semibold ${
                    allowLocationWrite
                      ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                      : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
                  }`}
                >
                  {allowLocationWrite
                    ? "Akses Edit • Pemilik: Divisi Aset"
                    : "Read-Only • Pemilik: Divisi Aset"}
                </span>
              </div>

              {tenantOccupancies.length === 0 ? (
                <p className="text-[13px] text-[#64748B]">
                  Belum ada kavling yang terikat dengan entitas tenant ini.
                </p>
              ) : (
                <div className="space-y-3">
                  {tenantOccupancies.map((occ) => (
                    <div
                      key={occ.id}
                      className="grid grid-cols-2 sm:grid-cols-4 gap-4 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[13px]"
                    >
                      <div>
                        <p className="text-[11px] font-medium text-[#64748B]">
                          Kode Kavling Baku
                        </p>
                        <p className="mt-1 font-mono font-semibold text-[#1E40AF]">
                          {occ.kavlingCode}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-[#64748B]">
                          Zona / Blok
                        </p>
                        <p className="mt-1 font-medium text-[#0F172A]">
                          {isLocationZoneUnset(occ.zoneBlock) ? (
                            <span className="font-normal italic text-[#94A3B8]">
                              Belum diisi
                            </span>
                          ) : (
                            occ.zoneBlock
                          )}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-[#64748B]">
                          Nomor Kontrak
                        </p>
                        <p className="mt-1 font-mono text-[12px] font-semibold text-[#0F172A]">
                          {occ.contractNumber}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-[#64748B]">
                          Peran Hunian
                        </p>
                        <span className="mt-1 inline-block rounded border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 text-[11px] font-semibold text-[#15803D]">
                          {formatOccupancyRoleLabel(occ.occupancyRole)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Layanan Utilitas Terhubung */}
            <div className="bg-white rounded-lg border border-[#E2E8F0] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[15px] font-bold text-[#0F172A]">
                  Layanan Utilitas Terhubung
                </h2>
                <span
                  className={`rounded border px-2.5 py-0.5 text-[11px] font-semibold ${
                    allowUtilityWrite
                      ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                      : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
                  }`}
                >
                  {allowUtilityWrite
                    ? "Akses Edit • Pemilik: Divisi Utilitas"
                    : "Read-Only • Pemilik: Divisi Utilitas"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px]">
                <div>
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Air Industri
                  </p>
                  <p className="mt-1 font-semibold text-[#0F172A]">
                    {waterUtility
                      ? `Aktif — ${waterUtility.monthly_usage.toLocaleString("id-ID")} m³`
                      : "Belum terdaftar"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Listrik Kawasan
                  </p>
                  <p className="mt-1 font-semibold text-[#0F172A]">
                    {electricUtility
                      ? `Aktif — ${electricUtility.monthly_usage.toLocaleString("id-ID")} kWh`
                      : "Belum terdaftar"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Pengolahan Limbah IPAL
                  </p>
                  <p className="mt-1 font-semibold text-[#0F172A]">
                    {ipalUtility
                      ? `Terhubung — ${ipalUtility.monthly_usage.toLocaleString("id-ID")} m³`
                      : "Belum terdaftar"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Timeline Riwayat Perubahan Permanen */}
          <div className="lg:col-span-5 bg-white rounded-lg border border-[#E2E8F0] p-5 space-y-4">
            <div>
              <h2 className="text-[15px] font-bold text-[#0F172A]">
                Riwayat Perubahan Permanen
              </h2>
              <p className="mt-0.5 text-[12px] text-[#64748B]">
                Catatan tidak dapat diubah atau dihapus untuk kontinuitas
                pergantian PIC.
              </p>
            </div>

            {tenantLogs.length === 0 ? (
              <p className="text-[13px] text-[#64748B] py-6 text-center">
                Belum ada catatan log khusus untuk entitas ini.
              </p>
            ) : (
              <div className="space-y-4 border-l border-[#CBD5E1] ml-1.5 pl-4">
                {tenantLogs.slice(0, 6).map((log) => {
                  const actionMeta = getAuditActionMeta(log.action);
                  const summary = summarizeAuditChangesPlainText(
                    log,
                    auditLookup
                  );
                  return (
                    <div key={log.id} className="relative text-[12px]">
                      <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-[#0F3D68]" />
                      <p className="font-mono text-[11px] text-[#64748B]">
                        {new Date(log.created_at).toLocaleString("id-ID", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        WIB
                      </p>
                      <p className="mt-0.5 font-semibold text-[#0F172A]">
                        {actionMeta.label}
                      </p>
                      <p className="text-[#64748B]">
                        Oleh{" "}
                        {log.actor?.full_name.split("(")[0].trim() ??
                          log.actor_id}{" "}
                        ({getRoleLabel(log.actor?.role)})
                      </p>
                      {summary && (
                        <span className="mt-1.5 inline-block rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] text-[#334155]">
                          {summary}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab 2: Data Bisnis & Kontrak */}
      {subTab === "business" && (
        <div className="bg-white rounded-lg border border-[#E2E8F0] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
            <h2 className="text-[15px] font-bold text-[#0F172A]">
              Informasi Legal &amp; Administrasi Kontrak
            </h2>
            <div className="flex items-center gap-2.5">
              <span
                className={`rounded border px-2.5 py-1 text-[11px] font-semibold ${
                  allowTenantWrite
                    ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
                }`}
              >
                {allowTenantWrite
                  ? "Akses Edit • Divisi Bisnis"
                  : "Read-Only • Pemilik: Divisi Bisnis"}
              </span>
              {allowTenantWrite && (
                <button
                  type="button"
                  onClick={() => onEditTenant(tenant)}
                  className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-3.5 py-1.5 text-[12px] font-semibold transition-colors"
                >
                  Ubah Data Bisnis
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-[13px]">
            <div>
              <p className="text-[11px] font-medium text-[#64748B]">
                Nama Badan Usaha Baku
              </p>
              <p className="mt-1 font-semibold text-[#0F172A]">
                {tenant.legal_name}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#64748B]">
                Kode Lokal Divisi Bisnis
              </p>
              <p className="mt-1 font-mono font-semibold text-[#1E40AF]">
                {bisnisCode}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#64748B]">
                Nomor Induk Berusaha (NIB / NPWP)
              </p>
              <p className="mt-1 font-mono font-medium text-[#0F172A]">
                {tenant.nib_npwp ?? "-"}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#64748B]">
                Sektor Industri
              </p>
              <p className="mt-1 font-medium text-[#0F172A]">
                {tenant.industry_sector}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#64748B]">
                ID Induk Tunggal
              </p>
              <p className="mt-1 font-mono font-semibold text-[#0F172A]">
                {tenant.sier_tenant_code}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#64748B]">
                Daftar Kontrak Aktif
              </p>
              <p className="mt-1 font-mono text-[12px] font-semibold text-[#0F172A]">
                {tenantOccupancies.length > 0
                  ? tenantOccupancies
                      .map((o) => `${o.contractNumber} (${o.kavlingCode})`)
                      .join(", ")
                  : "-"}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 3: Data Aset & Kavling */}
      {subTab === "asset" && (
        <div className="bg-white rounded-lg border border-[#E2E8F0] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
            <h2 className="text-[15px] font-bold text-[#0F172A]">
              Detail Fisik Aset &amp; Alokasi Kavling
            </h2>
            <span
              className={`rounded border px-2.5 py-1 text-[11px] font-semibold ${
                allowLocationWrite
                  ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                  : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
              }`}
            >
              {allowLocationWrite
                ? `Akses Edit • Divisi Aset (Kode Lokal: ${asetCode})`
                : `Read-Only • Pemilik Data: Divisi Aset (Kode Lokal: ${asetCode})`}
            </span>
          </div>

          {tenantOccupancies.length === 0 ? (
            <p className="text-[13px] text-[#64748B] py-6 text-center border border-dashed border-[#CBD5E1] rounded-md">
              Belum terdapat kavling yang dialokasikan untuk entitas tenant ini.
            </p>
          ) : (
            <div className="space-y-4">
              {tenantOccupancies.map((occ) => {
                const fullLoc = locations.find((l) => l.id === occ.locationId);
                const coOccupancies = fullLoc
                  ? getActiveLocationOccupancies(fullLoc)
                  : [];
                return (
                  <div
                    key={occ.id}
                    className="rounded-md border border-[#E2E8F0] p-4 space-y-3 text-[13px]"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
                      <div>
                        <p className="text-[11px] font-medium text-[#64748B]">
                          Kode Kavling Baku
                        </p>
                        <p className="mt-1 font-mono text-[15px] font-bold text-[#1E40AF]">
                          {occ.kavlingCode}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-[#64748B]">
                          Zona Kawasan Industri
                        </p>
                        <p className="mt-1 font-medium text-[#0F172A]">
                          {isLocationZoneUnset(occ.zoneBlock) ? (
                            <span className="font-normal italic text-[#94A3B8]">
                              Belum diisi
                            </span>
                          ) : (
                            occ.zoneBlock
                          )}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-[#64748B]">
                          Luas Lahan Total
                        </p>
                        <p className="mt-1 font-mono font-semibold text-[#0F172A] tabular-nums">
                          {isLocationAreaUnset(occ.areaSqm) ? (
                            <span className="font-sans font-normal italic text-[#94A3B8]">
                              Belum diisi
                            </span>
                          ) : (
                            <>
                              {occ.areaSqm.toLocaleString("id-ID")} m&sup2;
                            </>
                          )}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-[#64748B]">
                          Nomor Kontrak
                        </p>
                        <p className="mt-1 font-mono text-[12px] font-semibold text-[#0F172A]">
                          {occ.contractNumber}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-[#64748B]">
                          Peran Hunian
                        </p>
                        <span className="mt-1 inline-block rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
                          {formatOccupancyRoleLabel(occ.occupancyRole)}
                        </span>
                      </div>
                    </div>

                    {coOccupancies.length > 1 && (
                      <p className="pt-2 border-t border-[#E2E8F0] text-[12px] text-[#64748B]">
                        <span className="font-semibold text-[#334155]">
                          Penghuni Kavling Bersama:
                        </span>{" "}
                        {coOccupancies
                          .map(
                            (co) =>
                              `${co.tenant?.legal_name ?? co.tenantId} (${co.tenant?.sier_tenant_code ?? "-"} • ${formatOccupancyRoleLabel(co.occupancyRole)})`
                          )
                          .join(", ")}
                      </p>
                    )}

                    {allowLocationWrite && fullLoc && onEditLocation && (
                      <div className="pt-2 border-t border-[#E2E8F0] flex justify-end">
                        <button
                          type="button"
                          onClick={() => onEditLocation(fullLoc)}
                          className="rounded border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-[#DBEAFE] px-3 py-1 text-[12px] font-semibold text-[#1E40AF]"
                        >
                          Edit Kavling {fullLoc.sier_kavling_code}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {primaryOccupancy && (
                <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-[12px] text-[#334155] leading-relaxed">
                  <strong className="text-[#0F172A]">
                    Sinkronisasi Spasial SIER-09:
                  </strong>{" "}
                  Koordinat dan status okupansi kavling{" "}
                  <span className="font-mono font-semibold text-[#0F172A]">
                    {primaryOccupancy.kavlingCode}
                  </span>{" "}
                  otomatis dibagikan ke Dashboard Pemantauan Kawasan (SIER-09)
                  melalui endpoint{" "}
                  <code className="font-mono text-[#1E40AF]">
                    GET /api/v1/locations/{primaryOccupancy.kavlingCode}
                  </code>
                  .
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Sub-tab 4: Layanan Utilitas */}
      {subTab === "utilities" && (
        <div className="bg-white rounded-lg border border-[#E2E8F0] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
            <h2 className="text-[15px] font-bold text-[#0F172A]">
              Daftar Sambungan Infrastruktur &amp; Utilitas
            </h2>
            <span
              className={`rounded border px-2.5 py-1 text-[11px] font-semibold ${
                allowUtilityWrite
                  ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                  : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
              }`}
            >
              {allowUtilityWrite
                ? `Akses Edit • Divisi Utilitas (Kode Lokal: ${utilitasCode})`
                : `Read-Only • Pemilik Data: Divisi Utilitas (Kode Lokal: ${utilitasCode})`}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold text-[#0F172A]">
                  Air Industri
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                    waterUtility
                      ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                      : "border-[#E2E8F0] bg-white text-[#64748B]"
                  }`}
                >
                  {waterUtility ? "Aktif" : "Belum Ada"}
                </span>
              </div>
              <div className="space-y-1.5 text-[12px]">
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B]">ID Meteran</span>
                  <span className="font-mono font-semibold text-[#0F172A]">
                    {waterUtility?.meter_number ?? "-"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B]">Periode Tagihan</span>
                  <span className="font-mono text-[#0F172A]">
                    {waterUtility?.billing_period ?? "-"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B]">Pemakaian Bulan Ini</span>
                  <span className="font-mono font-semibold text-[#1E40AF] tabular-nums">
                    {waterUtility
                      ? `${waterUtility.monthly_usage.toLocaleString("id-ID")} m³`
                      : "-"}
                  </span>
                </div>
              </div>
              {allowUtilityWrite && waterUtility && onEditUtility && (
                <button
                  type="button"
                  onClick={() => onEditUtility(waterUtility)}
                  className="w-full rounded border border-[#BFDBFE] bg-white hover:bg-[#EFF6FF] py-1.5 text-[11px] font-semibold text-[#1E40AF]"
                >
                  Edit Meteran Air
                </button>
              )}
            </div>

            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold text-[#0F172A]">
                  Listrik Kawasan
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                    electricUtility
                      ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                      : "border-[#E2E8F0] bg-white text-[#64748B]"
                  }`}
                >
                  {electricUtility ? "Aktif" : "Belum Ada"}
                </span>
              </div>
              <div className="space-y-1.5 text-[12px]">
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B]">ID Meter / Gardu</span>
                  <span className="font-mono font-semibold text-[#0F172A]">
                    {electricUtility?.meter_number ?? "-"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B]">Periode Tagihan</span>
                  <span className="font-mono text-[#0F172A]">
                    {electricUtility?.billing_period ?? "-"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B]">Pemakaian Bulan Ini</span>
                  <span className="font-mono font-semibold text-[#1E40AF] tabular-nums">
                    {electricUtility
                      ? `${electricUtility.monthly_usage.toLocaleString("id-ID")} kWh`
                      : "-"}
                  </span>
                </div>
              </div>
              {allowUtilityWrite && electricUtility && onEditUtility && (
                <button
                  type="button"
                  onClick={() => onEditUtility(electricUtility)}
                  className="w-full rounded border border-[#BFDBFE] bg-white hover:bg-[#EFF6FF] py-1.5 text-[11px] font-semibold text-[#1E40AF]"
                >
                  Edit Meteran Listrik
                </button>
              )}
            </div>

            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold text-[#0F172A]">
                  Pengolahan Limbah (IPAL)
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                    ipalUtility
                      ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                      : "border-[#E2E8F0] bg-white text-[#64748B]"
                  }`}
                >
                  {ipalUtility ? "Terhubung" : "Belum Ada"}
                </span>
              </div>
              <div className="space-y-1.5 text-[12px]">
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B]">ID Meteran IPAL</span>
                  <span className="font-mono font-semibold text-[#0F172A]">
                    {ipalUtility?.meter_number ?? "-"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B]">Periode Tagihan</span>
                  <span className="font-mono text-[#0F172A]">
                    {ipalUtility?.billing_period ?? "-"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B]">Debit Bulan Ini</span>
                  <span className="font-mono font-semibold text-[#15803D] tabular-nums">
                    {ipalUtility
                      ? `${ipalUtility.monthly_usage.toLocaleString("id-ID")} m³`
                      : "-"}
                  </span>
                </div>
              </div>
              {allowUtilityWrite && ipalUtility && onEditUtility && (
                <button
                  type="button"
                  onClick={() => onEditUtility(ipalUtility)}
                  className="w-full rounded border border-[#BFDBFE] bg-white hover:bg-[#EFF6FF] py-1.5 text-[11px] font-semibold text-[#1E40AF]"
                >
                  Edit Meteran IPAL
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 5: Riwayat Audit Log (Append-Only) */}
      {subTab === "audit" && (
        <div className="bg-white rounded-lg border border-[#E2E8F0] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-bold text-[#0F172A]">
                Jejak Audit Permanen Khusus Entitas {tenant.sier_tenant_code}
              </h2>
              <p className="mt-0.5 text-[12px] text-[#64748B]">
                Log bersifat Append-Only (tidak dapat diubah atau dihapus
                meskipun terjadi pergantian PIC).
              </p>
            </div>
            <button
              type="button"
              onClick={() => exportTenantAuditPdf(tenant, tenantLogs)}
              className="rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-3.5 py-2 text-[12px] font-semibold text-[#0F172A] transition-colors"
            >
              Unduh Riwayat Tenant (PDF)
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13px]">
              <thead className="bg-[#F8FAFC] text-[11px] font-semibold text-[#64748B] border-b border-[#E2E8F0]">
                <tr>
                  <th className="px-5 py-3">Waktu Transaksi</th>
                  <th className="px-5 py-3">PIC Pelaku &amp; Divisi</th>
                  <th className="px-5 py-3">Tabel Terdampak</th>
                  <th className="px-5 py-3">Jenis Operasi</th>
                  <th className="px-5 py-3">
                    Detail Perubahan (Sebelum &rarr; Sesudah)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {tenantLogs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-10 text-center text-[#64748B]"
                    >
                      Belum ada riwayat perubahan yang tercatat untuk tenant
                      ini.
                    </td>
                  </tr>
                ) : (
                  tenantLogs.map((log) => {
                    const summary = summarizeAuditChangesPlainText(
                      log,
                      auditLookup
                    );
                    return (
                      <tr key={log.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-5 py-3.5 font-mono text-[12px] text-[#334155] whitespace-nowrap">
                          {new Date(log.created_at).toLocaleString("id-ID")} WIB
                        </td>
                        <td className="px-5 py-3.5 text-[#0F172A]">
                          <span className="font-semibold">
                            {log.actor?.full_name.split("(")[0].trim() ??
                              log.actor_id}
                          </span>{" "}
                          <span className="text-[#64748B]">
                            ({getRoleLabel(log.actor?.role)})
                          </span>
                        </td>
                        <td className="px-5 py-3.5 font-mono text-[12px] text-[#1E40AF]">
                          {getAuditEntityTypeLabel(log.entity_type)}
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="inline-block rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E40AF]">
                            {log.action}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-[12px] text-[#334155]">
                          {summary || "Pencatatan entitas terstandar"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
