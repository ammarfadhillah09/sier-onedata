"use client";

import React, { useMemo, useState } from "react";
import { BisnisImportModal } from "@/components/bisnis/BisnisImportModal";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { getRoleLabel } from "@/lib/rbac";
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
  } = useData();

  const [activeTab, setActiveTab] = useState<GateTab>("ALL");
  const [importModalOpen, setImportModalOpen] = useState(false);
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
  const [committing, setCommitting] = useState(false);

  // Per-gate controlled inputs for MULTI_TENANT_KAVLING resolution
  const [contractInputs, setContractInputs] = useState<Record<string, string>>(
    {}
  );
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});

  const actorName = user?.full_name.split("(")[0].trim() ?? "PIC Divisi Bisnis";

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
    status: "APPROVED" | "REJECTED"
  ) => {
    setReviewingId(id);
    setBanner(null);
    try {
      await reviewValidationGate(id, status);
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

  const handleCommitStaging = async () => {
    if (stagingRows.length === 0) return;
    setCommitting(true);
    setBanner(null);
    try {
      const res = await commitStagingToMaster(stagingRows);
      setStagingRows([]);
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
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-4 py-2 text-[12px] font-semibold transition-colors"
          >
            Unggah Excel (.xlsx)
          </button>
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
              {stagingNameRows.length > 0 && (
                <button
                  type="button"
                  onClick={handleNormalizeAll}
                  className="rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-3 py-1.5 text-[12px] font-semibold text-[#0F3D68]"
                >
                  Normalisasi Semua Nama
                </button>
              )}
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
                    {!row.isNormalized && (
                      <button
                        type="button"
                        onClick={() => handleNormalizeOne(row.id)}
                        className="rounded-md bg-[#0F3D68] hover:bg-[#0B2E52] text-white px-3.5 py-1.5 text-[12px] font-semibold"
                      >
                        Setujui Normalisasi ke &lsquo;{row.suggestedName}&rsquo;
                      </button>
                    )}
                    {!row.isConflictResolved &&
                      row.conflictPeers &&
                      Array.from(
                        new Set(row.conflictPeers.map((p) => p.kodeKavling))
                      ).map((kav) => (
                        <button
                          key={kav}
                          type="button"
                          onClick={() =>
                            handleResolveStagingConflict(row.canonicalKey, kav)
                          }
                          className="rounded-md border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] px-3 py-1.5 text-[12px] font-semibold text-[#0F3D68]"
                        >
                          Gunakan Kavling {kav}
                        </button>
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
                    <span className="inline-flex rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E40AF]">
                      Verifikasi BPO (Divisi Bisnis)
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
                        void handleMultiTenantAction(gate, "REJECT_CONFLICT")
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
                    <span className="inline-flex rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-semibold text-[#64748B]">
                      Menunggu Verifikasi Divisi Aset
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

                    <div className="text-[12px] text-[#64748B] shrink-0">
                      Menunggu konfirmasi fisik oleh{" "}
                      <strong className="text-[#0F172A]">Divisi Aset</strong>
                    </div>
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
                  <span className="inline-flex rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
                    Wewenang: Divisi Bisnis (Anda)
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
                {reviewedGates.map((vg) => (
                  <tr key={vg.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3 font-mono font-semibold text-[#1E40AF]">
                      {vg.id}
                    </td>
                    <td className="px-4 py-3 text-[#0F172A]">
                      {getRoleLabel(vg.source_division)}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#334155]">
                      {vg.conflict_type}
                    </td>
                    <td className="px-4 py-3 text-[#334155] max-w-md truncate">
                      {vg.conflict_detail ?? JSON.stringify(vg.payload_json)}
                    </td>
                    <td className="px-4 py-3">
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
                    <td className="px-4 py-3 text-[#64748B]">
                      {vg.reviewer?.email ?? "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {importModalOpen && (
        <BisnisImportModal
          actorName={actorName}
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
