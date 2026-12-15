"use client";

import React, { useMemo, useState } from "react";
import { BisnisImportModal } from "@/components/bisnis/BisnisImportModal";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import {
  canCommitValidation,
  canExecuteValidationGate,
  getRoleLabel,
  getValidationAuthorityRole,
} from "@/lib/rbac";
import {
  applyNormalizeAll,
  applyNormalizeRow,
  applyResolveKavlingConflict,
  canonicalizeCompanyName,
  generateTemplateWorkbook,
} from "@/lib/validationEngine";
import type { ValidationGateDTO } from "@/types/api";
import type { ValidatedStagingRow } from "@/types/frontend";

type GateTab = "ALL" | "NAME_NORM" | "KAVLING_CONFLICT";

interface PeerRecord {
  divisi?: string;
  kodeLokal?: string;
  kodeKavling?: string;
}

function getGatePayloadString(
  payload: Record<string, unknown>,
  keys: string[],
  fallback = ""
): string {
  for (const k of keys) {
    const val = payload[k];
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }
  return fallback;
}

function parseGatePayloadRecord(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        return {};
      }
    }
  }
  return {};
}

function formatUtilityServiceName(rawType: string): {
  label: string;
  unit: string;
} {
  const upper = rawType.toUpperCase();
  if (upper === "WATER") return { label: "Air Industri", unit: "m³" };
  if (upper === "ELECTRICITY") return { label: "Listrik", unit: "kWh" };
  if (upper === "IPAL") return { label: "Limbah IPAL", unit: "m³" };
  return { label: rawType || "Utilitas", unit: "" };
}

function formatHistoryGateType(vg: ValidationGateDTO): {
  label: string;
  badgeClass: string;
} {
  const payload = parseGatePayloadRecord(vg.payload_json);

  switch (vg.conflict_type) {
    case "MULTI_TENANT_KAVLING":
      return {
        label: "Multi-Tenant Kavling",
        badgeClass: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]",
      };
    case "DOUBLE_KAVLING":
      return {
        label: "Konflik Kavling Ganda",
        badgeClass: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
      };
    case "DUPLICATE_ENTRY":
      return {
        label: "Entri Hunian Ganda",
        badgeClass: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
      };
    case "DUPLICATE_TENANT":
      return {
        label: "Normalisasi Nama Tenant",
        badgeClass: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
      };
    case "FORMAT_MISMATCH":
      return {
        label: "Standarisasi Format Data",
        badgeClass: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
      };
    case "NONE":
    default: {
      if (
        payload.meter_number ||
        payload.utility_type ||
        vg.source_division === "UTILITAS"
      ) {
        return {
          label: "Verifikasi Utilitas",
          badgeClass: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]",
        };
      }
      if (
        payload.sier_kavling_code ||
        payload.kode_kavling ||
        vg.source_division === "ASET"
      ) {
        return {
          label: "Verifikasi Kavling Aset",
          badgeClass: "border-[#E0E7FF] bg-[#EEF2FF] text-[#3730A3]",
        };
      }
      return {
        label: "Verifikasi Master Tenant",
        badgeClass: "border-[#E2E8F0] bg-[#F8FAFC] text-[#334155]",
      };
    }
  }
}

function formatHistoryPayloadSummary(vg: ValidationGateDTO): string {
  const rawDetail =
    typeof vg.conflict_detail === "string" ? vg.conflict_detail.trim() : "";
  const isRawJsonDetail =
    (rawDetail.startsWith("{") && rawDetail.endsWith("}")) ||
    (rawDetail.startsWith("[") && rawDetail.endsWith("]"));

  if (rawDetail.length > 0 && !isRawJsonDetail) {
    return rawDetail;
  }

  let payload = parseGatePayloadRecord(vg.payload_json);
  if (Object.keys(payload).length === 0 && isRawJsonDetail) {
    payload = parseGatePayloadRecord(rawDetail);
  }

  const tenantCode = getGatePayloadString(payload, [
    "proposed_tenant_code",
    "sier_tenant_code",
  ]);
  const tenantName = getGatePayloadString(payload, [
    "proposed_tenant_name",
    "legal_name",
    "nama_tenant",
  ]);
  const tenantDisplay =
    tenantName && tenantCode
      ? `${tenantName} (${tenantCode})`
      : tenantName || tenantCode;

  const existingTenant = getGatePayloadString(payload, [
    "existing_tenant_name",
    "existing_tenant_code",
  ]);
  const kavlingCode = getGatePayloadString(payload, [
    "sier_kavling_code",
    "kode_kavling",
  ]);
  const localCode = getGatePayloadString(payload, ["local_code", "kode_lokal"]);
  const contractNumber = getGatePayloadString(payload, [
    "contract_number",
    "contractNumber",
  ]);
  const meterNumber = getGatePayloadString(payload, ["meter_number"]);
  const utilityType = getGatePayloadString(payload, ["utility_type"]);
  const billingPeriod = getGatePayloadString(payload, ["billing_period"]);
  const rawUsage = payload.monthly_usage;
  const usageNumber =
    typeof rawUsage === "number"
      ? rawUsage
      : typeof rawUsage === "string" && rawUsage.trim() !== ""
        ? Number(rawUsage)
        : Number.NaN;

  if (existingTenant && (tenantDisplay || kavlingCode)) {
    return `Pengajuan sewa bersama di Kavling ${kavlingCode || "-"}: ${
      tenantDisplay || "Tenant Pengaju"
    } bersama ${existingTenant}${
      contractNumber ? ` (Kontrak ${contractNumber})` : ""
    }.`;
  }

  if (meterNumber || utilityType) {
    const svc = formatUtilityServiceName(utilityType);
    const usageText = Number.isFinite(usageNumber)
      ? `, pemakaian ${usageNumber.toLocaleString("id-ID")}${
          svc.unit ? ` ${svc.unit}` : ""
        }`
      : "";
    return `Verifikasi layanan ${svc.label}${
      meterNumber ? ` nomor meter ${meterNumber}` : ""
    }${kavlingCode ? ` pada Kavling ${kavlingCode}` : ""}${
      tenantDisplay ? ` untuk ${tenantDisplay}` : ""
    }${usageText}${billingPeriod ? ` (periode ${billingPeriod})` : ""}.`;
  }

  if (Array.isArray(payload.peers) && payload.peers.length > 0) {
    const peerParts = (payload.peers as PeerRecord[])
      .map((p) =>
        p.divisi && p.kodeKavling ? `${p.divisi}: ${p.kodeKavling}` : null
      )
      .filter(Boolean)
      .join(" vs ");
    if (peerParts) {
      return `Rekonsiliasi alokasi kavling ${
        tenantDisplay || "entitas"
      } (${peerParts}).`;
    }
  }

  const parts: string[] = [];
  if (tenantDisplay) parts.push(`Entitas: ${tenantDisplay}`);
  if (kavlingCode) parts.push(`Kavling: ${kavlingCode}`);
  if (localCode) parts.push(`Kode Lokal: ${localCode}`);
  if (contractNumber) parts.push(`Kontrak: ${contractNumber}`);

  if (parts.length > 0) {
    return parts.join(" • ");
  }

  const fallbackEntries = Object.entries(payload)
    .filter(
      ([, val]) =>
        val !== null &&
        val !== undefined &&
        (typeof val === "string" ||
          typeof val === "number" ||
          typeof val === "boolean")
    )
    .slice(0, 4)
    .map(([key, val]) => `${key.replace(/_/g, " ")}: ${String(val)}`);

  return fallbackEntries.length > 0
    ? fallbackEntries.join(" • ")
    : "Data pengajuan telah diverifikasi sesuai standar Kamus Data.";
}

export function BisnisValidationGateView() {
  const { user } = useAuth();
  const {
    tenants,
    kamusRules,
    validations,
    stagingRows,
    setStagingRows,
    commitStagingToMaster,
    reviewValidationGate,
    resolveMultiTenantConflict,
    bulkApproveValidationGates,
  } = useData();

  const [activeTab, setActiveTab] = useState<GateTab>("ALL");
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importResetKey, setImportResetKey] = useState(0);
  const [uploadMeta, setUploadMeta] = useState<{
    fileName: string;
    sheetName: string;
    blockedColumns: string[];
  } | null>(null);
  const [banner, setBanner] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [bulkApproving, setBulkApproving] = useState(false);
  const [bulkNote, setBulkNote] = useState(
    "Terverifikasi kontrak sewa bersama sah lintas unit"
  );
  const [committing, setCommitting] = useState(false);

  // Per-gate controlled inputs for MULTI_TENANT_KAVLING resolution
  const [contractInputs, setContractInputs] = useState<Record<string, string>>(
    {}
  );
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});

  const actorName =
    user?.full_name.split("(")[0].trim() ?? getRoleLabel(user?.role);
  const canUploadExcel = canCommitValidation(user?.role);
  const canResolveNameStaging = user?.role === "BISNIS";
  const canResolveKavlingStaging = user?.role === "ASET";

  const pendingGates = useMemo(
    () => validations.filter((v) => v.status === "PENDING"),
    [validations]
  );

  const reviewedGates = useMemo(
    () => validations.filter((v) => v.status !== "PENDING"),
    [validations]
  );

  const isNameNormGate = (v: ValidationGateDTO) =>
    v.conflict_type === "DUPLICATE_TENANT" ||
    v.conflict_type === "FORMAT_MISMATCH" ||
    v.conflict_type === "NONE";

  const isKavlingGate = (v: ValidationGateDTO) =>
    v.conflict_type === "MULTI_TENANT_KAVLING" ||
    v.conflict_type === "DOUBLE_KAVLING" ||
    v.conflict_type === "DUPLICATE_ENTRY";

  const stagingNeedFix = useMemo(
    () => stagingRows.filter((r) => r.statusValidasi !== "VALID"),
    [stagingRows]
  );

  const stagingNameRows = useMemo(
    () => stagingRows.filter((r) => !r.isNormalized),
    [stagingRows]
  );

  const stagingKavlingRows = useMemo(
    () => stagingRows.filter((r) => r.statusValidasi === "CONFLICT"),
    [stagingRows]
  );

  const counts = useMemo(() => {
    const dbNorm = pendingGates.filter(isNameNormGate).length;
    const dbKavling = pendingGates.filter(isKavlingGate).length;
    const stgNorm = stagingNameRows.length;
    const stgKavling = stagingKavlingRows.length;
    return {
      all: pendingGates.length + stagingNeedFix.length,
      nameNorm: dbNorm + stgNorm,
      kavling: dbKavling + stgKavling,
    };
  }, [
    pendingGates,
    stagingNeedFix.length,
    stagingNameRows.length,
    stagingKavlingRows.length,
  ]);

  const visiblePendingGates = useMemo(() => {
    if (activeTab === "NAME_NORM") return pendingGates.filter(isNameNormGate);
    if (activeTab === "KAVLING_CONFLICT") {
      return pendingGates.filter(isKavlingGate);
    }
    return pendingGates;
  }, [pendingGates, activeTab]);

  const visibleStagingRows = useMemo(() => {
    if (activeTab === "NAME_NORM") return stagingNameRows;
    if (activeTab === "KAVLING_CONFLICT") return stagingKavlingRows;
    return stagingRows;
  }, [activeTab, stagingRows, stagingNameRows, stagingKavlingRows]);

  const actionableTickets = useMemo(
    () =>
      visiblePendingGates.filter((gate) =>
        canExecuteValidationGate(
          user?.role,
          gate.conflict_type,
          parseGatePayloadRecord(gate.payload_json),
          gate.source_division
        )
      ),
    [visiblePendingGates, user?.role]
  );

  const hasActionableMultiTenant = useMemo(
    () =>
      actionableTickets.some(
        (gate) => gate.conflict_type === "MULTI_TENANT_KAVLING"
      ),
    [actionableTickets]
  );

  const handleDownloadTemplate = () => {
    const buffer = generateTemplateWorkbook();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "Template_SIER04_Data_divisi.xlsx";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleReviewDbGate = async (
    id: string,
    status: "APPROVED" | "REJECTED",
    note?: string,
    resolvedKavling?: string
  ) => {
    setReviewingId(id);
    setBanner(null);
    try {
      await reviewValidationGate(id, status, note, resolvedKavling);
      setBanner({
        type: "success",
        text: `Antrean validasi berhasil diperbarui menjadi ${status} dan dicatat permanen di Audit Log.`,
      });
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Gagal memproses review antrean validasi.",
      });
    } finally {
      setReviewingId(null);
    }
  };

  const handleMultiTenantAction = async (
    gate: ValidationGateDTO,
    action: "APPROVE_MULTI_TENANT" | "REJECT_CONFLICT"
  ) => {
    const payload = gate.payload_json ?? {};
    const defaultContract = getGatePayloadString(payload, [
      "contract_number",
      "contractNumber",
    ]);
    const contractNum = (contractInputs[gate.id] ?? defaultContract).trim();
    const resolutionNote = (noteInputs[gate.id] ?? "").trim();

    if (action === "APPROVE_MULTI_TENANT" && (!contractNum || !resolutionNote)) {
      setBanner({
        type: "error",
        text: "Nomor Perjanjian / Kontrak dan Catatan Verifikasi BPO wajib diisi sebelum menyetujui Multi-Tenant.",
      });
      return;
    }

    setReviewingId(gate.id);
    setBanner(null);
    try {
      await resolveMultiTenantConflict(gate.id, {
        action,
        ...(contractNum ? { contractNumber: contractNum } : {}),
        ...(resolutionNote ? { resolutionNote } : {}),
      });
      setBanner({
        type: action === "APPROVE_MULTI_TENANT" ? "success" : "info",
        text:
          action === "APPROVE_MULTI_TENANT"
            ? `Disetujui sebagai Multi-Tenant Sah (Co-Tenant) dengan kontrak ${contractNum}. Relasi baru tersimpan di LocationOccupancy & Audit Log.`
            : "Pengajuan klaim kavling ditolak (REJECT_CONFLICT) dan dicatat ke Audit Log tanpa mengubah penghuni eksisting.",
      });
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Gagal memproses resolusi konflik kavling.",
      });
    } finally {
      setReviewingId(null);
    }
  };

  const handleNormalizeOne = (rowId: string) => {
    const next = applyNormalizeRow(stagingRows, rowId);
    setStagingRows(next);
    setBanner({
      type: "success",
      text: "Nama entitas pada staging berhasil dinormalisasi sesuai Kamus Data.",
    });
  };

  const handleNormalizeAll = () => {
    const next = applyNormalizeAll(stagingRows);
    setStagingRows(next);
    setBanner({
      type: "success",
      text: "Seluruh variasi nama tanpa awalan 'PT' dan imbuhan bebas telah dinormalisasi.",
    });
  };

  const handleResolveStagingConflict = (
    canonicalKey: string,
    chosenKavling: string
  ) => {
    const next = applyResolveKavlingConflict(
      stagingRows,
      canonicalKey,
      chosenKavling
    );
    setStagingRows(next);
    setBanner({
      type: "success",
      text: `Konflik kavling pada staging diselaraskan ke kode baku ${chosenKavling}.`,
    });
  };

  const handleResolveAllStagingKavlingConflicts = () => {
    let next = [...stagingRows];
    const resolvedKeys = new Set<string>();
    for (const row of stagingKavlingRows) {
      if (resolvedKeys.has(row.canonicalKey)) continue;
      const peers = row.conflictPeers ?? [];
      const asetPeer = peers.find(
        (p) => p.divisi === "ASET" && p.kodeKavling.trim().length > 0
      );
      const chosenKavling =
        asetPeer?.kodeKavling ??
        peers[0]?.kodeKavling ??
        row.resolvedKavling;
      if (chosenKavling) {
        next = applyResolveKavlingConflict(next, row.canonicalKey, chosenKavling);
        resolvedKeys.add(row.canonicalKey);
      }
    }
    setStagingRows(next);
    setBanner({
      type: "success",
      text: "Seluruh saran rekonsiliasi kavling pada staging telah disetujui.",
    });
  };

  const handleCancelStaging = () => {
    setStagingRows([]);
    setUploadMeta(null);
    setBanner(null);
    setImportResetKey((prev) => prev + 1);
  };

  const handleBulkApproveGates = async () => {
    if (actionableTickets.length === 0) return;
    setBulkApproving(true);
    setBanner(null);
    try {
      const effectiveNote =
        bulkNote.trim() ||
        "Terverifikasi kontrak sewa bersama sah lintas unit";
      const res = await bulkApproveValidationGates({
        ids: actionableTickets.map((g) => g.id),
        verificationNote: effectiveNote,
        contractOverrides: contractInputs,
      });
      setBanner({
        type:
          res.approvedCount === 0
            ? "error"
            : res.skippedCount > 0
              ? "info"
              : "success",
        text:
          res.message ||
          `${res.approvedCount} tiket berhasil disetujui massal dan dicatat ke Audit Log.`,
      });
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Gagal menyetujui antrean validasi secara massal.",
      });
    } finally {
      setBulkApproving(false);
    }
  };

  const handleCommitStaging = async () => {
    if (stagingRows.length === 0) return;
    setCommitting(true);
    setBanner(null);
    try {
      const res = await commitStagingToMaster(stagingRows);
      setStagingRows([]);
      setUploadMeta(null);
      setImportResetKey((prev) => prev + 1);
      setBanner({
        type: res.skippedConflicts === 0 ? "success" : "info",
        text:
          res.skippedConflicts === 0
            ? `${res.committedCount} baris valid berhasil disimpan ke database Master Data & Audit Log.`
            : `${res.committedCount} baris valid disimpan ke Master Data. ${res.skippedConflicts} baris konflik / multi-tenant dicatat ke antrean Validation Gate.`,
      });
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Gagal menyimpan data staging ke database Master.",
      });
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
            Validation &amp; Conflict Gate (Gerbang Rekonsiliasi Data)
          </h1>
          <p className="mt-1 text-[13px] text-[#64748B]">
            Karantina otomatis perbedaan input antar-divisi, verifikasi klaim
            kavling multi-tenant, dan normalisasi nama entitas sebelum masuk ke
            Master Data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-3.5 py-2 text-[12px] font-semibold text-[#334155] transition-colors"
          >
            Unduh Template Baku
          </button>
          {canUploadExcel ? (
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2 text-[12px] font-semibold transition-colors"
            >
              Unggah Excel (.xlsx)
            </button>
          ) : (
            <span className="rounded-md border border-[#E2E8F0] bg-white px-3.5 py-2 text-[12px] font-medium text-[#64748B]">
              Mode Monitoring (Read-Only)
            </span>
          )}
        </div>
      </div>

      {/* Banners */}
      {uploadMeta && uploadMeta.blockedColumns.length > 0 && (
        <div className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-[12px] text-[#B45309]">
          <strong>Isolasi Data Rahasia Aktif:</strong> Kolom terlarang (
          <span className="font-mono">
            {uploadMeta.blockedColumns.join(", ")}
          </span>
          ) pada berkas <strong>{uploadMeta.fileName}</strong> otomatis
          diblokir.
        </div>
      )}

      {banner && (
        <div
          className={`rounded-md border px-4 py-3 text-[13px] font-medium ${
            banner.type === "error"
              ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
              : banner.type === "success"
                ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                : "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]"
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* 3 Underline Filter Tabs */}
      <div className="flex gap-3 overflow-x-auto whitespace-nowrap border-b border-[#E2E8F0] [&>button]:shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab("ALL")}
          className={`px-3 py-2.5 text-[13px] font-semibold border-b-2 transition-colors ${
            activeTab === "ALL"
              ? "border-[#0F3D68] text-[#0F3D68]"
              : "border-transparent text-[#64748B] hover:text-[#0F172A]"
          }`}
        >
          Semua Anomali ({counts.all})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("NAME_NORM")}
          className={`px-3 py-2.5 text-[13px] font-semibold border-b-2 transition-colors ${
            activeTab === "NAME_NORM"
              ? "border-[#0F3D68] text-[#0F3D68]"
              : "border-transparent text-[#64748B] hover:text-[#0F172A]"
          }`}
        >
          Normalisasi Nama Tenant ({counts.nameNorm})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("KAVLING_CONFLICT")}
          className={`px-3 py-2.5 text-[13px] font-semibold border-b-2 transition-colors ${
            activeTab === "KAVLING_CONFLICT"
              ? "border-[#0F3D68] text-[#0F3D68]"
              : "border-transparent text-[#64748B] hover:text-[#0F172A]"
          }`}
        >
          Konflik / Multi-Tenant Kavling ({counts.kavling})
        </button>
      </div>

      {/* Staging Workspace (when Excel uploaded) */}
      {stagingRows.length > 0 && (
        <div className="bg-white rounded-lg border border-[#0F3D68] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
            <div>
              <h2 className="text-[15px] font-bold text-[#0F172A]">
                Staging Impor Excel ({uploadMeta?.fileName ?? "Berkas Excel"})
              </h2>
              <p className="text-[12px] text-[#64748B] mt-0.5">
                {stagingRows.length} baris diproses &bull;{" "}
                {stagingNameRows.length} perlu normalisasi nama &bull;{" "}
                {stagingKavlingRows.length} konflik kavling
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canResolveNameStaging && stagingNameRows.length > 0 && (
                <button
                  type="button"
                  disabled={committing}
                  onClick={handleNormalizeAll}
                  className="rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-3 py-1.5 text-[12px] font-semibold text-[#0F3D68] disabled:opacity-50"
                >
                  Setujui Semua Saran ({stagingNameRows.length})
                </button>
              )}
              {canResolveKavlingStaging && stagingKavlingRows.length > 0 && (
                <button
                  type="button"
                  disabled={committing}
                  onClick={handleResolveAllStagingKavlingConflicts}
                  className="rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-3 py-1.5 text-[12px] font-semibold text-[#0F3D68] disabled:opacity-50"
                >
                  Setujui Semua Saran ({stagingKavlingRows.length})
                </button>
              )}
              <button
                type="button"
                disabled={committing}
                onClick={handleCancelStaging}
                className="rounded-md border border-[#FECACA] bg-white hover:bg-[#FEF2F2] px-3.5 py-1.5 text-[12px] font-semibold text-[#B91C1C] transition-colors disabled:opacity-50"
              >
                Batalkan Impor
              </button>
              {canUploadExcel && (
                <button
                  type="button"
                  disabled={committing}
                  onClick={() => void handleCommitStaging()}
                  className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-1.5 text-[12px] font-semibold disabled:opacity-50"
                >
                  {committing
                    ? "Menyimpan..."
                    : "Simpan Data Valid ke Master Sekarang"}
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3">
            {visibleStagingRows.map((row: ValidatedStagingRow) => (
              <div
                key={row.id}
                className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        row.statusValidasi === "VALID"
                          ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                          : row.statusValidasi === "WARNING"
                            ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
                            : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                      }`}
                    >
                      {row.statusValidasi === "VALID"
                        ? "Siap Simpan"
                        : row.statusValidasi === "WARNING"
                          ? "Perlu Normalisasi Nama"
                          : "Konflik Kavling"}
                    </span>
                    <span className="font-mono text-[12px] font-semibold text-[#1E40AF]">
                      {row.suggestedTenantCode} ({row.divisi} &bull;{" "}
                      {row.kodeLokal})
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#64748B]">
                    Kemiripan: {row.similarityScore}%
                  </span>
                </div>

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="text-[13px] space-y-1">
                    <p className="text-[#334155]">
                      Input Excel:{" "}
                      <strong className="text-[#0F172A]">
                        &lsquo;
                        {row.isNormalized ? row.normalizedName : row.namaTenant}
                        &rsquo;
                      </strong>{" "}
                      &rarr; Saran Baku:{" "}
                      <strong className="text-[#15803D]">
                        &lsquo;{row.suggestedName}&rsquo;
                      </strong>{" "}
                      (Kavling:{" "}
                      <span className="font-mono font-semibold">
                        {row.resolvedKavling}
                      </span>
                      )
                    </p>
                    {row.issues.map((iss, idx) => (
                      <p key={idx} className="text-[12px] text-[#64748B]">
                        {iss.message}
                      </p>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!row.isNormalized &&
                      (canResolveNameStaging ? (
                        <button
                          type="button"
                          onClick={() => handleNormalizeOne(row.id)}
                          className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-3.5 py-1.5 text-[12px] font-semibold"
                        >
                          Setujui Normalisasi ke &lsquo;{row.suggestedName}
                          &rsquo;
                        </button>
                      ) : (
                        <span className="rounded-full border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#64748B]">
                          Normalisasi nama diteruskan ke Divisi Bisnis
                        </span>
                      ))}
                    {!row.isConflictResolved &&
                      row.conflictPeers &&
                      (canResolveKavlingStaging ? (
                        Array.from(
                          new Set(row.conflictPeers.map((p) => p.kodeKavling))
                        ).map((kav) => (
                          <button
                            key={kav}
                            type="button"
                            onClick={() =>
                              handleResolveStagingConflict(
                                row.canonicalKey,
                                kav
                              )
                            }
                            className="rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-3 py-1.5 text-[12px] font-semibold text-[#0F3D68]"
                          >
                            Gunakan Kavling {kav}
                          </button>
                        ))
                      ) : (
                        <span className="rounded-full border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#64748B]">
                          Konflik kavling diteruskan ke Divisi Aset
                        </span>
                      ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quarantine Cards from Database ValidationGate */}
      <div className="space-y-3">
        {actionableTickets.length > 0 && (
          <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF]/70 px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-[13px] font-bold text-[#0F3D68]">
                {actionableTickets.length} tiket menunggu persetujuan{" "}
                {getRoleLabel(user?.role)} (Anda)
              </p>
              <p className="text-[12px] text-[#475569]">
                Setujui seluruh tiket yang menjadi wewenang divisi Anda pada tab
                ini sekaligus dan catat otomatis ke Audit Log.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 shrink-0">
              {hasActionableMultiTenant && (
                <input
                  type="text"
                  aria-label="Catatan Verifikasi Massal"
                  value={bulkNote}
                  onChange={(e) => setBulkNote(e.target.value)}
                  placeholder="Catatan Verifikasi Massal BPO"
                  className="w-full sm:w-[300px] rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-[12px] text-[#0F172A] focus:border-[#0F3D68] focus:outline-none"
                />
              )}
              <button
                type="button"
                disabled={bulkApproving || reviewingId !== null}
                onClick={() => void handleBulkApproveGates()}
                className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2 text-[12px] font-semibold whitespace-nowrap transition-colors disabled:opacity-50"
              >
                {bulkApproving
                  ? `Memproses (${actionableTickets.length})...`
                  : `Setujui Semua (${actionableTickets.length})`}
              </button>
            </div>
          </div>
        )}

        {visiblePendingGates.length === 0 ? (
          <div className="bg-white rounded-lg border border-[#E2E8F0] p-8 text-center text-[13px] text-[#64748B]">
            Tidak ada antrean karantina aktif pada kategori ini.
          </div>
        ) : (
          visiblePendingGates.map((gate) => {
            const payload = gate.payload_json ?? {};
            const entityCode = getGatePayloadString(
              payload,
              ["proposed_tenant_code", "sier_tenant_code", "sier_kavling_code"],
              gate.id
            );
            const rawName = getGatePayloadString(
              payload,
              [
                "proposed_tenant_name",
                "legal_name",
                "nama_tenant",
                "local_code",
              ],
              "Entitas Validasi"
            );
            const localCode = getGatePayloadString(payload, [
              "local_code",
              "kode_lokal",
            ]);
            const kavlingCode = getGatePayloadString(payload, [
              "sier_kavling_code",
              "kode_kavling",
            ]);
            const existingTenantName = getGatePayloadString(payload, [
              "existing_tenant_name",
            ]);
            const existingTenantCode = getGatePayloadString(payload, [
              "existing_tenant_code",
            ]);
            const defaultContract = getGatePayloadString(payload, [
              "contract_number",
              "contractNumber",
            ]);
            const authorityRole = getValidationAuthorityRole(
              gate.conflict_type,
              payload,
              gate.source_division
            );
            const hasAuthority = canExecuteValidationGate(
              user?.role,
              gate.conflict_type,
              payload,
              gate.source_division
            );
            const authorityLabel = getRoleLabel(authorityRole);

            if (gate.conflict_type === "MULTI_TENANT_KAVLING") {
              const contractVal = contractInputs[gate.id] ?? defaultContract;
              const noteVal = noteInputs[gate.id] ?? "";

              return (
                <div
                  key={gate.id}
                  className="bg-white rounded-lg border border-[#E2E8F0] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="inline-flex rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-semibold text-[#B45309]">
                        MULTI_TENANT_KAVLING
                      </span>
                      <span className="font-mono text-[12px] font-semibold text-[#1E40AF]">
                        Kavling {kavlingCode || "-"} &bull; {entityCode}
                      </span>
                    </div>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        hasAuthority
                          ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                          : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
                      }`}
                    >
                      {hasAuthority
                        ? "Wewenang: Divisi Aset (Anda)"
                        : "Menunggu Verifikasi Divisi Aset"}
                    </span>
                  </div>

                  {/* Comparison: Tenant A vs Tenant B */}
                  <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                    <p className="text-[13px] text-[#0F172A] leading-relaxed">
                      Kavling{" "}
                      <strong className="font-mono text-[#1E40AF]">
                        [{kavlingCode || "-"}]
                      </strong>{" "}
                      saat ini ditempati oleh{" "}
                      <strong>
                        [{existingTenantName || existingTenantCode || "Tenant A"}
                        ]
                      </strong>
                      . Pengajuan baru masuk untuk{" "}
                      <strong className="text-[#0F3D68]">[{rawName}]</strong>.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12px]">
                      <div className="rounded border border-[#E2E8F0] bg-white p-3">
                        <p className="text-[11px] font-semibold text-[#64748B]">
                          Tenant Eksisting (Utama / PRIMARY)
                        </p>
                        <p className="mt-1 font-semibold text-[#0F172A]">
                          {existingTenantName || "-"}
                        </p>
                        <p className="font-mono text-[11px] text-[#64748B]">
                          {existingTenantCode || "-"}
                        </p>
                      </div>
                      <div className="rounded border border-[#BFDBFE] bg-white p-3">
                        <p className="text-[11px] font-semibold text-[#1E40AF]">
                          Pengajuan Baru (Calon CO_TENANT)
                        </p>
                        <p className="mt-1 font-semibold text-[#0F172A]">
                          {rawName}
                        </p>
                        <p className="font-mono text-[11px] text-[#1E40AF]">
                          {entityCode} &bull; Pengaju:{" "}
                          {getRoleLabel(gate.source_division)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {hasAuthority ? (
                    <>
                      {/* Inputs: Contract Number & Verification Note */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">
                            Nomor Perjanjian / Kontrak
                          </label>
                          <input
                            type="text"
                            value={contractVal}
                            onChange={(e) =>
                              setContractInputs((prev) => ({
                                ...prev,
                                [gate.id]: e.target.value,
                              }))
                            }
                            placeholder="KTR-2026-088"
                            className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 font-mono text-[12px] text-[#0F172A] focus:border-[#0F3D68] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">
                            Catatan Verifikasi BPO
                          </label>
                          <input
                            type="text"
                            value={noteVal}
                            onChange={(e) =>
                              setNoteInputs((prev) => ({
                                ...prev,
                                [gate.id]: e.target.value,
                              }))
                            }
                            placeholder="Terverifikasi kontrak sewa bersama sah lintas unit"
                            className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-[12px] text-[#0F172A] focus:border-[#0F3D68] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                        <button
                          type="button"
                          disabled={reviewingId === gate.id}
                          onClick={() =>
                            void handleMultiTenantAction(
                              gate,
                              "REJECT_CONFLICT"
                            )
                          }
                          className="rounded-md border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-[#B91C1C] px-3.5 py-2 text-[12px] font-semibold transition-colors disabled:opacity-50"
                        >
                          Tolak (Konflik Data)
                        </button>
                        <button
                          type="button"
                          disabled={reviewingId === gate.id}
                          onClick={() =>
                            void handleMultiTenantAction(
                              gate,
                              "APPROVE_MULTI_TENANT"
                            )
                          }
                          className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2 text-[12px] font-semibold transition-colors disabled:opacity-50"
                        >
                          {reviewingId === gate.id
                            ? "Memproses..."
                            : "Setujui sebagai Multi-Tenant Sah"}
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-[12px] text-[#64748B]">
                      <span>
                        Usulan Kontrak:{" "}
                        <strong className="font-mono text-[#0F172A]">
                          {defaultContract || "-"}
                        </strong>
                      </span>
                      <span className="font-medium">
                        Menunggu Verifikasi Divisi terkait (Divisi Aset)
                      </span>
                    </div>
                  )}
                </div>
              );
            }

            if (
              gate.conflict_type === "DOUBLE_KAVLING" ||
              gate.conflict_type === "DUPLICATE_ENTRY"
            ) {
              const peers = Array.isArray(payload.peers)
                ? (payload.peers as PeerRecord[])
                : [];
              const candidateKavlings = Array.from(
                new Set(
                  peers
                    .map((p) => (p.kodeKavling ?? "").trim())
                    .filter((k) => k.length > 0)
                )
              );

              return (
                <div
                  key={gate.id}
                  className="bg-white rounded-lg border border-[#E2E8F0] p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="inline-flex rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#B91C1C]">
                        {gate.conflict_type}
                      </span>
                      <span className="font-mono text-[12px] font-semibold text-[#0F172A]">
                        ID Induk: {entityCode} ({rawName})
                      </span>
                    </div>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        hasAuthority
                          ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                          : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
                      }`}
                    >
                      {hasAuthority
                        ? "Wewenang: Divisi Aset (Anda)"
                        : "Menunggu Verifikasi Divisi Aset"}
                    </span>
                  </div>

                  <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    {peers.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1 text-[12px]">
                        {peers.map((p, idx) => (
                          <div key={`${gate.id}-peer-${idx}`}>
                            <p className="text-[#64748B]">
                              Catatan Divisi {p.divisi ?? "-"} (
                              {p.kodeLokal ?? "-"})
                            </p>
                            <p className="mt-0.5 font-semibold text-[#0F172A]">
                              Kavling {p.kodeKavling ?? "-"}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-1 flex-1 text-[12px]">
                        <p className="font-semibold text-[#0F172A]">
                          Pengajuan {getRoleLabel(gate.source_division)}
                          {kavlingCode ? ` — Kavling ${kavlingCode}` : ""}
                        </p>
                        <p className="text-[#334155]">
                          {gate.conflict_detail ??
                            "Terdapat perbedaan alokasi kavling lintas divisi."}
                        </p>
                      </div>
                    )}

                    {hasAuthority ? (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {candidateKavlings.length > 0 ? (
                          candidateKavlings.map((kav) => (
                            <button
                              key={kav}
                              type="button"
                              disabled={reviewingId === gate.id}
                              onClick={() =>
                                void handleReviewDbGate(
                                  gate.id,
                                  "APPROVED",
                                  `Kode kavling baku ${kav} disahkan oleh Divisi Aset`,
                                  kav
                                )
                              }
                              className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-3.5 py-2 text-[12px] font-semibold transition-colors disabled:opacity-50"
                            >
                              {reviewingId === gate.id
                                ? "Memproses..."
                                : `Sahkan Kavling ${kav}`}
                            </button>
                          ))
                        ) : (
                          <button
                            type="button"
                            disabled={reviewingId === gate.id}
                            onClick={() =>
                              void handleReviewDbGate(
                                gate.id,
                                "APPROVED",
                                "Konflik kavling disahkan oleh Divisi Aset",
                                kavlingCode || undefined
                              )
                            }
                            className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-3.5 py-2 text-[12px] font-semibold transition-colors disabled:opacity-50"
                          >
                            {reviewingId === gate.id
                              ? "Memproses..."
                              : `Sahkan Kavling ${kavlingCode || "Baku"}`}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={reviewingId === gate.id}
                          onClick={() =>
                            void handleReviewDbGate(gate.id, "REJECTED")
                          }
                          className="rounded-md border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-[#B91C1C] px-3 py-2 text-[12px] font-semibold transition-colors disabled:opacity-50"
                        >
                          Tolak
                        </button>
                      </div>
                    ) : (
                      <div className="text-[12px] text-[#64748B] shrink-0">
                        Menunggu Verifikasi Divisi terkait (
                        <strong className="text-[#0F172A]">Divisi Aset</strong>)
                      </div>
                    )}
                  </div>
                </div>
              );
            }

            if (gate.conflict_type === "NONE" && authorityRole === "UTILITAS") {
              const meterNo = getGatePayloadString(
                payload,
                ["meter_number"],
                "-"
              );
              const utilType = getGatePayloadString(
                payload,
                ["utility_type"],
                "WATER"
              );
              const billingPeriod = getGatePayloadString(
                payload,
                ["billing_period"],
                "-"
              );
              const monthlyUsage =
                typeof payload.monthly_usage === "number"
                  ? payload.monthly_usage.toLocaleString("id-ID")
                  : String(payload.monthly_usage ?? "-");

              return (
                <div
                  key={gate.id}
                  className="bg-white rounded-lg border border-[#E2E8F0] p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="inline-flex rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E40AF]">
                        Verifikasi Utilitas
                      </span>
                      <span className="font-mono text-[12px] font-semibold text-[#0F172A]">
                        {meterNo} &bull; {entityCode}
                        {kavlingCode ? ` • Kavling ${kavlingCode}` : ""}
                      </span>
                    </div>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        hasAuthority
                          ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                          : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
                      }`}
                    >
                      {hasAuthority
                        ? "Wewenang: Divisi Utilitas (Anda)"
                        : "Menunggu Verifikasi Divisi Utilitas"}
                    </span>
                  </div>

                  <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="text-[12px] space-y-1 text-[#334155]">
                      <p className="font-semibold text-[#0F172A]">
                        Layanan {utilType} &bull; Periode {billingPeriod}
                      </p>
                      <p>
                        Nomor Meter:{" "}
                        <span className="font-mono font-semibold text-[#0F172A]">
                          {meterNo}
                        </span>{" "}
                        &bull; Pemakaian:{" "}
                        <span className="font-mono font-semibold text-[#1E40AF]">
                          {monthlyUsage}
                        </span>
                      </p>
                    </div>

                    {hasAuthority ? (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={reviewingId === gate.id}
                          onClick={() =>
                            void handleReviewDbGate(gate.id, "APPROVED")
                          }
                          className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2 text-[12px] font-semibold transition-colors disabled:opacity-50"
                        >
                          {reviewingId === gate.id
                            ? "Memproses..."
                            : "Setujui Data Utilitas"}
                        </button>
                        <button
                          type="button"
                          disabled={reviewingId === gate.id}
                          onClick={() =>
                            void handleReviewDbGate(gate.id, "REJECTED")
                          }
                          className="rounded-md border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-[#B91C1C] px-3 py-2 text-[12px] font-semibold transition-colors disabled:opacity-50"
                        >
                          Tolak
                        </button>
                      </div>
                    ) : (
                      <div className="text-[12px] text-[#64748B] shrink-0">
                        Menunggu Verifikasi Divisi terkait (
                        <strong className="text-[#0F172A]">
                          Divisi Utilitas
                        </strong>
                        )
                      </div>
                    )}
                  </div>
                </div>
              );
            }

            const suggestedStandard =
              canonicalizeCompanyName(rawName).standardName;

            return (
              <div
                key={gate.id}
                className="bg-white rounded-lg border border-[#E2E8F0] p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-semibold text-[#B45309]">
                      Perlu Normalisasi Nama
                    </span>
                    <span className="font-mono text-[12px] font-semibold text-[#1E40AF]">
                      ID Induk: {entityCode}
                      {localCode ? ` • ${localCode}` : ""}
                    </span>
                  </div>
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      hasAuthority
                        ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
                    }`}
                  >
                    {hasAuthority
                      ? `Wewenang: ${authorityLabel} (Anda)`
                      : `Menunggu Verifikasi ${authorityLabel}`}
                  </span>
                </div>

                <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-4 text-[13px]">
                    <div>
                      <p className="text-[11px] text-[#64748B]">
                        Input Lokal {getRoleLabel(gate.source_division)}
                      </p>
                      <p className="mt-0.5 font-semibold text-[#0F172A]">
                        &lsquo;{rawName}&rsquo;
                      </p>
                    </div>
                    <span className="text-[#64748B] font-semibold">&rarr;</span>
                    <div>
                      <p className="text-[11px] text-[#64748B]">
                        Saran Baku Kamus Data
                      </p>
                      <p className="mt-0.5 font-semibold text-[#15803D]">
                        &lsquo;{suggestedStandard}&rsquo;
                      </p>
                    </div>
                  </div>

                  {hasAuthority ? (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={reviewingId === gate.id}
                        onClick={() =>
                          void handleReviewDbGate(gate.id, "APPROVED")
                        }
                        className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2 text-[12px] font-semibold transition-colors disabled:opacity-50"
                      >
                        {reviewingId === gate.id
                          ? "Memproses..."
                          : `Setujui Normalisasi ke '${suggestedStandard}'`}
                      </button>
                      <button
                        type="button"
                        disabled={reviewingId === gate.id}
                        onClick={() =>
                          void handleReviewDbGate(gate.id, "REJECTED")
                        }
                        className="rounded-md border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-[#B91C1C] px-3 py-2 text-[12px] font-semibold transition-colors disabled:opacity-50"
                      >
                        Tolak
                      </button>
                    </div>
                  ) : (
                    <div className="text-[12px] text-[#64748B] shrink-0">
                      Menunggu Verifikasi Divisi terkait (
                      <strong className="text-[#0F172A]">
                        {authorityLabel}
                      </strong>
                      )
                    </div>
                  )}
                </div>

                {gate.conflict_detail && (
                  <p className="text-[12px] text-[#64748B]">
                    {gate.conflict_detail}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Reviewed Validation History Table */}
      {reviewedGates.length > 0 && (
        <div className="bg-white rounded-lg border border-[#E2E8F0] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0]">
            <h2 className="text-[14px] font-bold text-[#0F172A]">
              Riwayat Validation Gate Terproses ({reviewedGates.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[12px]">
              <thead className="bg-[#F8FAFC] text-[11px] font-semibold text-[#64748B] border-b border-[#E2E8F0]">
                <tr>
                  <th className="px-4 py-2.5">ID Gate</th>
                  <th className="px-4 py-2.5">Divisi Asal</th>
                  <th className="px-4 py-2.5">Jenis</th>
                  <th className="px-4 py-2.5">Ringkasan Payload</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Direview Oleh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {reviewedGates.map((vg) => {
                  const typeMeta = formatHistoryGateType(vg);
                  const summaryText = formatHistoryPayloadSummary(vg);
                  const reviewerDisplay = vg.reviewer
                    ? vg.reviewer.full_name.split("(")[0].trim() ||
                      vg.reviewer.email
                    : "-";

                  return (
                    <tr key={vg.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3 font-mono font-semibold text-[#1E40AF] whitespace-nowrap align-top">
                        {vg.id}
                      </td>
                      <td className="px-4 py-3 text-[#0F172A] whitespace-nowrap align-top">
                        {getRoleLabel(vg.source_division)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap align-top">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${typeMeta.badgeClass}`}
                        >
                          {typeMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[#334155] max-w-md whitespace-normal break-words leading-relaxed align-top">
                        {summaryText}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap align-top">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            vg.status === "APPROVED" || vg.status === "RESOLVED"
                              ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                              : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                          }`}
                        >
                          {vg.status}
                        </span>
                      </td>
                      <td
                        className="px-4 py-3 text-[#64748B] whitespace-nowrap align-top"
                        title={vg.reviewer?.email}
                      >
                        {reviewerDisplay}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {importModalOpen && (
        <BisnisImportModal
          key={importResetKey}
          actorName={actorName}
          role={user?.role}
          tenants={tenants}
          kamusRules={kamusRules}
          onClose={() => setImportModalOpen(false)}
          onValidated={({ rows, fileName, sheetName, blockedColumns }) => {
            setStagingRows(rows);
            setUploadMeta({ fileName, sheetName, blockedColumns });
            setActiveTab("ALL");
            const conflictCount = rows.filter(
              (r) => r.statusValidasi === "CONFLICT"
            ).length;
            const warnCount = rows.filter(
              (r) => r.statusValidasi === "WARNING"
            ).length;
            setBanner({
              type: conflictCount > 0 ? "info" : "success",
              text: `Berhasil memproses ${rows.length} baris dari sheet "${sheetName}". Terdeteksi ${warnCount} baris butuh normalisasi nama dan ${conflictCount} baris konflik kavling.`,
            });
          }}
        />
      )}
    </div>
  );
}
