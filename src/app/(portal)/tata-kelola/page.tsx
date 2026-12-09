"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  Lock,
  Play,
  Plus,
  Server,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useData } from "@/context/DataContext";
import { testGatewayEndpoint } from "@/lib/dataService";
import { ALL_ROLES, ROLE_META, canAccessGovernance } from "@/lib/rbac";
import type { Role } from "@/types/api";
import type { GatewayPreviewResponse } from "@/types/frontend";

type GovernanceTab = "kamus" | "users" | "gateway";
type EndpointKey = "tenants" | "location" | "mapping" | "utilities";

export default function TataKelolaPage() {
  const { user } = useAuth();
  const {
    locations,
    users,
    kamusRules,
    toggleKamusRuleLocal,
    addUserAccount,
    performPicHandover,
    toggleUserStatus,
  } = useData();

  const [activeTab, setActiveTab] = useState<GovernanceTab>("kamus");

  // Add PIC modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState<Role>("BISNIS");
  const [newPassword, setNewPassword] = useState("SierOneData2026!");
  const [userError, setUserError] = useState<string | null>(null);
  const [savingUser, setSavingUser] = useState(false);

  // Handover PIC modal
  const [handoverTarget, setHandoverTarget] = useState<string | null>(null);
  const [handoverEmail, setHandoverEmail] = useState("");
  const [handoverName, setHandoverName] = useState("");
  const [handoverError, setHandoverError] = useState<string | null>(null);

  // Live REST API Gateway tester
  const [selectedEndpoint, setSelectedEndpoint] =
    useState<EndpointKey>("tenants");
  const [endpointParam, setEndpointParam] = useState("");
  const [apiKeyInput, setApiKeyInput] = useState("sier_dev_api_key_2026");
  const [testingGateway, setTestingGateway] = useState(false);
  const [gatewayResult, setGatewayResult] =
    useState<GatewayPreviewResponse | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);

  if (!canAccessGovernance(user?.role)) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-12 text-center max-w-xl mx-auto mt-8 shadow-xs">
        <div className="h-14 w-14 rounded-2xl bg-slate-900 text-amber-300 flex items-center justify-center mx-auto">
          <Lock className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-[#0B2C52]">
          Akses Khusus Divisi IT
        </h2>
        <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed">
          Halaman <strong>Tata Kelola Teknis</strong> (Aturan Kamus Data,
          Manajemen Akun &amp; Serah Terima PIC, serta REST API Gateway) hanya
          dapat diakses oleh role <strong>Divisi IT (IT_ADMIN)</strong> sesuai
          pemisahan hak akses RBAC.
        </p>
        <div className="mt-6 flex justify-center">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B2C52] hover:bg-[#103D70] text-white px-4 py-2.5 text-xs font-semibold transition-colors"
          >
            Kembali ke Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const buildEndpointUrl = (ep: EndpointKey, param: string): string => {
    switch (ep) {
      case "tenants":
        return "/api/v1/tenants";
      case "location":
        return `/api/v1/locations/${encodeURIComponent(param || "SIER-RKT-A01")}`;
      case "mapping":
        return `/api/v1/mapping/${encodeURIComponent(param || "CRM-NPS-001")}`;
      case "utilities":
        return `/api/v1/utilities?kavling=${encodeURIComponent(param || "SIER-RKT-A01")}`;
    }
  };

  const handleSelectEndpoint = (ep: EndpointKey) => {
    setSelectedEndpoint(ep);
    setGatewayResult(null);
    if (ep === "tenants") setEndpointParam("");
    if (ep === "location")
      setEndpointParam(locations[0]?.sier_kavling_code ?? "SIER-RKT-A01");
    if (ep === "mapping") setEndpointParam("CRM-NPS-001");
    if (ep === "utilities")
      setEndpointParam(locations[0]?.sier_kavling_code ?? "SIER-RKT-A01");
  };

  const handleRunGatewayTest = async () => {
    setTestingGateway(true);
    try {
      const url = buildEndpointUrl(selectedEndpoint, endpointParam);
      const res = await testGatewayEndpoint(url, apiKeyInput);
      setGatewayResult(res);
    } finally {
      setTestingGateway(false);
    }
  };

  const handleCopyJson = () => {
    if (!gatewayResult) return;
    void navigator.clipboard?.writeText(
      JSON.stringify(gatewayResult.payload, null, 2)
    );
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 2000);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError(null);
    setSavingUser(true);
    try {
      await addUserAccount({
        email: newEmail,
        full_name: newName,
        role: newRole,
        password: newPassword,
      });
      setUserModalOpen(false);
      setNewEmail("");
      setNewName("");
    } catch (err) {
      setUserError(err instanceof Error ? err.message : "Gagal membuat akun.");
    } finally {
      setSavingUser(false);
    }
  };

  const handleHandoverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handoverTarget) return;
    setHandoverError(null);
    setSavingUser(true);
    try {
      await performPicHandover(handoverTarget, {
        email: handoverEmail,
        full_name: handoverName,
      });
      setHandoverTarget(null);
      setHandoverEmail("");
      setHandoverName("");
    } catch (err) {
      setHandoverError(
        err instanceof Error ? err.message : "Gagal melakukan serah terima PIC."
      );
    } finally {
      setSavingUser(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & 3 Sub-Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-[#0B2C52]">
                Tata Kelola Teknis &amp; Standarisasi Sistem
              </h2>
              <span className="rounded-full bg-slate-900 text-white px-2.5 py-0.5 text-[10px] font-bold">
                Divisi IT Admin
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Pengaturan aturan validasi Kamus Data, manajemen akun &amp; serah
              terima mutasi PIC di PostgreSQL, serta pengujian REST API Gateway.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-700 self-start">
            <ShieldCheck className="h-4 w-4" />
            Tidak mengubah isi data operasional harian
          </span>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => setActiveTab("kamus")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold border transition-colors ${
              activeTab === "kamus"
                ? "bg-[#0B2C52] text-white border-[#0B2C52]"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>1. Aturan Kamus Data ({kamusRules.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("users")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold border transition-colors ${
              activeTab === "users"
                ? "bg-[#0B2C52] text-white border-[#0B2C52]"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            <Users className="h-4 w-4" />
            <span>
              2. Manajemen Akun &amp; Serah Terima PIC ({users.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("gateway")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold border transition-colors ${
              activeTab === "gateway"
                ? "bg-[#0B2C52] text-white border-[#0B2C52]"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            <Server className="h-4 w-4" />
            <span>3. REST API Gateway (JSON Read-Only)</span>
          </button>
        </div>
      </div>

      {/* TAB 1: Aturan Kamus Data */}
      {activeTab === "kamus" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-bold text-[#0B2C52]">
              Konfigurasi Kamus Data Standar (Validation Rules)
            </h3>
            <p className="text-xs text-slate-500">
              Parameter baku yang dibaca langsung oleh mesin validasi otomatis
              pada Validation &amp; Conflict Gate.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3.5">Aturan &amp; Target Skema</th>
                  <th className="px-5 py-3.5">Parameter Validasi</th>
                  <th className="px-5 py-3.5">Keterangan</th>
                  <th className="px-5 py-3.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {kamusRules.map((rule) => (
                  <tr key={rule.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <p className="font-bold text-slate-900">
                        {rule.kategori_aturan}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500 mt-0.5">
                        {rule.target_skema}
                      </p>
                    </td>
                    <td className="px-5 py-4 font-mono text-[11px] text-[#0B2C52] font-semibold">
                      {rule.nilai_baku}
                    </td>
                    <td className="px-5 py-4 text-slate-600 max-w-md">
                      {rule.keterangan}
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      {rule.is_locked ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-300 px-3 py-1 text-[11px] font-bold text-slate-700">
                          <Lock className="h-3 w-3 text-slate-500" />
                          Locked ON
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleKamusRuleLocal(rule.id)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold transition-colors ${
                            rule.is_active
                              ? "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                              : "bg-slate-100 border-slate-200 text-slate-500 hover:bg-slate-200"
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              rule.is_active ? "bg-emerald-500" : "bg-slate-400"
                            }`}
                          />
                          {rule.is_active ? "ON" : "OFF"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Manajemen Akun & Serah Terima PIC */}
      {activeTab === "users" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#0B2C52]">
                Daftar Akun PIC &amp; Serah Terima Mutasi Pegawai
              </h3>
              <p className="text-xs text-slate-500">
                Terhubung langsung ke tabel{" "}
                <code className="font-mono">users</code> di PostgreSQL dengan
                pencatatan otomatis ke{" "}
                <code className="font-mono">audit_logs</code>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setUserError(null);
                setUserModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B2C52] hover:bg-[#103D70] text-white px-3.5 py-2 text-xs font-semibold self-start"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Akun PIC</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3.5">Nama PIC</th>
                  <th className="px-5 py-3.5">Email Korporat</th>
                  <th className="px-5 py-3.5">Role Divisi</th>
                  <th className="px-5 py-3.5">Status Akun</th>
                  <th className="px-5 py-3.5 text-right">Aksi Tata Kelola</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const meta = ROLE_META[u.role];
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-bold text-slate-900">
                        {u.full_name}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-slate-700">
                        {u.email}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            u.is_active
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-slate-100 text-slate-500 border border-slate-200"
                          }`}
                        >
                          {u.is_active ? "Aktif" : "Non-Aktif (Mutasi)"}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-2">
                        {u.is_active && (
                          <button
                            type="button"
                            onClick={() => {
                              setHandoverTarget(u.id);
                              setHandoverEmail("");
                              setHandoverName("");
                              setHandoverError(null);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 py-1.5 text-[11px] font-semibold text-[#0B2C52]"
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            Serah Terima PIC
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={u.id === user?.id}
                          onClick={() => void toggleUserStatus(u.id)}
                          className="inline-flex items-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 disabled:opacity-40"
                        >
                          {u.is_active ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: REST API Gateway Live Tester */}
      {activeTab === "gateway" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div>
              <h3 className="text-sm font-bold text-[#0B2C52]">
                4 Endpoint Aktif REST API Gateway (Read-Only)
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Mengambil data langsung dari PostgreSQL dengan header{" "}
                <code className="font-mono">X-API-Key</code> sesuai{" "}
                <code className="font-mono">REST_API_KEY</code>.
              </p>
            </div>

            {(
              [
                {
                  key: "tenants",
                  path: "GET /api/v1/tenants",
                  desc: "Daftar seluruh tenant baku + mapping kode lokal",
                },
                {
                  key: "location",
                  path: "GET /api/v1/locations/{kode_kavling}",
                  desc: "Detail kavling baku & penghuni saat ini",
                },
                {
                  key: "mapping",
                  path: "GET /api/v1/mapping/{kode_lokal}",
                  desc: "Terjemahkan kode lama ke ID Induk Tunggal",
                },
                {
                  key: "utilities",
                  path: "GET /api/v1/utilities?kavling=...",
                  desc: "Daftar meteran & pemakaian utilitas pada kavling",
                },
              ] as const
            ).map((ep) => (
              <button
                key={ep.key}
                type="button"
                onClick={() => handleSelectEndpoint(ep.key)}
                className={`w-full text-left rounded-xl border p-3 transition-all ${
                  selectedEndpoint === ep.key
                    ? "border-[#1D5FA7] bg-blue-50/70"
                    : "border-slate-200 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#0B2C52]">
                    {ep.path}
                  </span>
                  <span className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
                    JSON
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">{ep.desc}</p>
              </button>
            ))}
          </div>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Play className="h-4 w-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-[#0B2C52]">
                  Test Endpoint — HTTP Request Langsung
                </h3>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                <ShieldAlert className="h-3.5 w-3.5" />
                Keuangan &amp; SDM Diblokir
              </span>
            </div>

            <div className="grid sm:grid-cols-12 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
              <div className="sm:col-span-5">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Header X-API-Key
                </label>
                <input
                  type="text"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="Masukkan REST_API_KEY"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Parameter Endpoint
                </label>
                {selectedEndpoint === "tenants" ? (
                  <input
                    type="text"
                    disabled
                    value="(Tanpa parameter)"
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs text-slate-500"
                  />
                ) : selectedEndpoint === "mapping" ? (
                  <input
                    type="text"
                    value={endpointParam}
                    onChange={(e) => setEndpointParam(e.target.value)}
                    placeholder="Contoh: CRM-NPS-001 / T-01"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                ) : (
                  <input
                    type="text"
                    value={endpointParam}
                    onChange={(e) => setEndpointParam(e.target.value)}
                    placeholder="Contoh: SIER-RKT-A01 / K-01"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                )}
              </div>

              <div className="sm:col-span-3 flex items-end">
                <button
                  type="button"
                  disabled={testingGateway}
                  onClick={() => void handleRunGatewayTest()}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B2C52] hover:bg-[#103D70] text-white px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{testingGateway ? "Memanggil..." : "Kirim GET"}</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-slate-950 text-slate-100 overflow-hidden border border-slate-800">
              <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                <div className="flex items-center gap-2">
                  <span className="text-sky-400 font-bold">GET</span>
                  <span className="text-slate-200">
                    {gatewayResult?.endpointUrl ??
                      buildEndpointUrl(selectedEndpoint, endpointParam)}
                  </span>
                </div>
                {gatewayResult && (
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                        gatewayResult.statusCode === 200
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-red-500/20 text-red-300"
                      }`}
                    >
                      HTTP {gatewayResult.statusCode}
                    </span>
                    <span className="text-slate-400 text-[11px]">
                      {gatewayResult.latencyMs}ms
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyJson}
                      className="inline-flex items-center gap-1 rounded bg-white/10 hover:bg-white/20 px-2 py-1 text-[11px] text-slate-200"
                    >
                      {copiedJson ? (
                        <Check className="h-3 w-3 text-emerald-300" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      Salin
                    </button>
                  </div>
                )}
              </div>
              <pre className="p-4 text-[11.5px] font-mono leading-relaxed overflow-x-auto max-h-[420px] text-emerald-200">
                {gatewayResult
                  ? JSON.stringify(gatewayResult.payload, null, 2)
                  : '// Klik "Kirim GET" untuk menguji endpoint REST API Gateway terhadap database PostgreSQL.'}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Tambah Akun PIC */}
      {userModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleCreateUser}
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B2C52]">
                Daftarkan Akun PIC Divisi Baru
              </h3>
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {userError && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{userError}</span>
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Lengkap PIC
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Contoh: Siti Rahmawati (PIC Divisi Bisnis)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Email Korporat
              </label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="siti.bisnis@sier.id"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Kata Sandi Awal
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Role Divisi RBAC
              </label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as Role)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_META[r].label} — {ROLE_META[r].ownership}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingUser}
                className="rounded-xl bg-[#0B2C52] text-white px-4 py-2 text-xs font-semibold disabled:opacity-50"
              >
                {savingUser ? "Menyimpan..." : "Buat Akun PIC"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Serah Terima Mutasi PIC */}
      {handoverTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleHandoverSubmit}
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B2C52]">
                Serah Terima Mutasi PIC
              </h3>
              <button
                type="button"
                onClick={() => setHandoverTarget(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {handoverError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {handoverError}
              </div>
            )}
            <p className="text-xs text-slate-600 bg-blue-50 border border-blue-200 rounded-xl p-3">
              Akun PIC lama akan dinonaktifkan di PostgreSQL, dan akun PIC
              pengganti dibuat aktif dengan role divisi yang sama serta tercatat
              ke <code className="font-mono">audit_logs</code>.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Lengkap PIC Pengganti
              </label>
              <input
                type="text"
                required
                value={handoverName}
                onChange={(e) => setHandoverName(e.target.value)}
                placeholder="Nama lengkap pengganti"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Email Korporat PIC Pengganti
              </label>
              <input
                type="email"
                required
                value={handoverEmail}
                onChange={(e) => setHandoverEmail(e.target.value)}
                placeholder="pengganti@sier.id"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setHandoverTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingUser}
                className="rounded-xl bg-[#0B2C52] text-white px-4 py-2 text-xs font-semibold disabled:opacity-50"
              >
                {savingUser ? "Memproses..." : "Proses Serah Terima"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
