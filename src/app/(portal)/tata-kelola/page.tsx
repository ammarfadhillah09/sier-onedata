"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Play,
  Plus,
  Search,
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
import {
  evaluatePasswordStrength,
  validatePasswordPolicy,
} from "@/lib/password";
import { ALL_ROLES, ROLE_META, canAccessGovernance } from "@/lib/rbac";
import type { Role } from "@/types/api";
import type { GatewayPreviewResponse } from "@/types/frontend";

type GovernanceTab = "kamus" | "users" | "gateway";
type EndpointKey = "tenants" | "location" | "mapping" | "utilities";
type UserStatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

const SAMPLE_SIER09_UTILITY_JSON = {
  status: "success",
  scope_isolation: "Keuangan & SDM Terisolasi",
  data: {
    id_tenant: "SIER-TNT-001",
    nama_tenant: "PT Contoh A",
    kode_kavling: "K-01",
    layanan_utilitas: {
      air_industri_m3: 1850.5,
      daya_listrik_kva: 555,
      ipal_status: "Aktif Terhubung",
    },
  },
};

export default function TataKelolaPage() {
  const { user } = useAuth();
  const {
    locations,
    users,
    kamusRules,
    toggleKamusRuleLocal,
    addKamusRuleLocal,
    addUserAccount,
    performPicHandover,
    toggleUserStatus,
  } = useData();

  const [activeTab, setActiveTab] = useState<GovernanceTab>("kamus");

  // Modal Tambah Aturan Kamus Data (Mockup Page 11)
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [ruleCategory, setRuleCategory] = useState("");
  const [ruleSchema, setRuleSchema] = useState("tenants.legal_name");
  const [ruleValue, setRuleValue] = useState("");
  const [ruleDesc, setRuleDesc] = useState("");

  // Inline Create PIC + Handover Form (Mockup Page 8) & Activation Modal (Page 9)
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState<Role>("BISNIS");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [handoverMode, setHandoverMode] = useState(false);
  const [handoverTargetId, setHandoverTargetId] = useState("");
  const [userError, setUserError] = useState<string | null>(null);
  const [savingUser, setSavingUser] = useState(false);

  const [userSearch, setUserSearch] = useState("");
  const [userStatusFilter, setUserStatusFilter] =
    useState<UserStatusFilter>("ALL");

  const [activationResult, setActivationResult] = useState<{
    fullName: string;
    email: string;
    role: Role;
    activationUrl: string;
    activationExpiresAt: string;
    hasTemporaryPassword: boolean;
    isHandover: boolean;
  } | null>(null);
  const [copiedActivationLink, setCopiedActivationLink] = useState(false);

  const passwordStrength = useMemo(
    () => evaluatePasswordStrength(newPassword),
    [newPassword]
  );

  // Live REST API Gateway tester (Mockup Page 20)
  const [selectedEndpoint, setSelectedEndpoint] =
    useState<EndpointKey>("tenants");
  const [endpointParam, setEndpointParam] = useState("");
  const [apiKeyInput, setApiKeyInput] = useState("sier_dev_api_key_2026");
  const [showApiKey, setShowApiKey] = useState(false);
  const [copiedApiKey, setCopiedApiKey] = useState(false);
  const [testingGateway, setTestingGateway] = useState(false);
  const [gatewayResult, setGatewayResult] =
    useState<GatewayPreviewResponse | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);

  const activeUsersForHandover = useMemo(
    () => users.filter((u) => u.is_active && u.id !== user?.id),
    [users, user?.id]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userStatusFilter === "ACTIVE" && !u.is_active) return false;
      if (userStatusFilter === "INACTIVE" && u.is_active) return false;
      if (!q) return true;
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        ROLE_META[u.role].label.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userStatusFilter]);

  if (!canAccessGovernance(user?.role)) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-12 text-center max-w-xl mx-auto mt-8 shadow-2xs">
        <div className="h-14 w-14 rounded-2xl bg-slate-900 text-amber-300 flex items-center justify-center mx-auto">
          <Lock className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-[#083B70]">
          Akses Khusus Divisi IT
        </h2>
        <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
          Halaman <strong>Kamus Data &amp; API</strong> (Aturan Kamus Data,
          Manajemen Akun &amp; Serah Terima PIC, serta REST API Gateway) hanya
          dapat diakses oleh role <strong>Divisi IT</strong> sesuai pemisahan
          hak akses RBAC.
        </p>
        <div className="mt-6 flex justify-center">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white px-5 py-2.5 text-sm font-semibold transition-colors"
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
      setEndpointParam(locations[0]?.sier_kavling_code ?? "K-01");
    if (ep === "mapping") setEndpointParam("T-01");
    if (ep === "utilities")
      setEndpointParam(locations[0]?.sier_kavling_code ?? "K-01");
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
    const payload = gatewayResult?.payload ?? SAMPLE_SIER09_UTILITY_JSON;
    void navigator.clipboard?.writeText(JSON.stringify(payload, null, 2));
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 2000);
  };

  const handleCopyApiKey = () => {
    void navigator.clipboard?.writeText(apiKeyInput);
    setCopiedApiKey(true);
    setTimeout(() => setCopiedApiKey(false), 2000);
  };

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleCategory.trim() || !ruleValue.trim()) return;
    addKamusRuleLocal({
      kategori_aturan: ruleCategory.trim(),
      target_skema: ruleSchema.trim(),
      nilai_baku: ruleValue.trim(),
      keterangan: ruleDesc.trim() || "Aturan baku Kamus Data PT SIER.",
      is_active: true,
    });
    setRuleModalOpen(false);
    setRuleCategory("");
    setRuleValue("");
    setRuleDesc("");
  };

  const handleSubmitPicForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError(null);

    const hasTemporaryPassword = newPassword.length > 0;
    if (hasTemporaryPassword) {
      const policyError = validatePasswordPolicy(newPassword);
      if (policyError) {
        setUserError(policyError);
        return;
      }
    }

    setSavingUser(true);

    try {
      const origin =
        typeof window !== "undefined" ? window.location.origin : "";
      if (handoverMode) {
        const targetId =
          handoverTargetId || activeUsersForHandover[0]?.id || "";
        if (!targetId) {
          setUserError("Pilih akun PIC lama yang akan digantikan.");
          return;
        }
        const created = await performPicHandover(targetId, {
          email: newEmail,
          full_name: newName,
          ...(hasTemporaryPassword ? { password: newPassword } : {}),
        });
        const activationUrl = `${origin}/aktivasi?token=${encodeURIComponent(
          created.activation_token
        )}`;
        setActivationResult({
          fullName: created.full_name,
          email: created.email,
          role: created.role,
          activationUrl,
          activationExpiresAt: created.activation_expires_at,
          hasTemporaryPassword,
          isHandover: true,
        });
      } else {
        const created = await addUserAccount({
          email: newEmail,
          full_name: newName,
          role: newRole,
          ...(hasTemporaryPassword ? { password: newPassword } : {}),
        });
        const activationUrl = `${origin}/aktivasi?token=${encodeURIComponent(
          created.activation_token
        )}`;
        setActivationResult({
          fullName: created.full_name,
          email: created.email,
          role: created.role,
          activationUrl,
          activationExpiresAt: created.activation_expires_at,
          hasTemporaryPassword,
          isHandover: false,
        });
      }

      setNewEmail("");
      setNewName("");
      setNewPassword("");
      setShowNewPassword(false);
    } catch (err) {
      setUserError(
        err instanceof Error ? err.message : "Gagal memproses akun PIC."
      );
    } finally {
      setSavingUser(false);
    }
  };

  const handleCopyActivationLink = () => {
    if (!activationResult) return;
    void navigator.clipboard?.writeText(activationResult.activationUrl);
    setCopiedActivationLink(true);
    setTimeout(() => setCopiedActivationLink(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header & 3 Underline Sub-Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 px-6 pt-6 pb-0 shadow-2xs space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold text-[#083B70]">
                Tata Kelola Teknis &amp; Standarisasi Sistem
              </h1>
              <span className="rounded-full bg-[#083B70] text-white px-3 py-1 text-xs font-bold">
                Divisi IT
              </span>
            </div>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Konfigurasi aturan Kamus Data, manajemen akun &amp; serah terima
              PIC di PostgreSQL, serta pengawasan REST API Gateway Read-Only.
            </p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-semibold text-emerald-700 self-start shrink-0">
            <ShieldCheck className="h-4 w-4" />
            Tanpa ubah data operasional harian
          </span>
        </div>

        <div className="flex gap-2 overflow-x-auto whitespace-nowrap border-t border-slate-100 pt-2 [&>button]:shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("kamus")}
            className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-colors ${
              activeTab === "kamus"
                ? "border-[#0B4A82] text-[#083B70]"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>1. Aturan Kamus Data ({kamusRules.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("users")}
            className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-colors ${
              activeTab === "users"
                ? "border-[#0B4A82] text-[#083B70]"
                : "border-transparent text-slate-600 hover:text-slate-900"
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
            className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-colors ${
              activeTab === "gateway"
                ? "border-[#0B4A82] text-[#083B70]"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <Server className="h-4 w-4" />
            <span>3. REST API Gateway (JSON Read-Only)</span>
          </button>
        </div>
      </div>

      {/* TAB 1: Aturan Kamus Data (Mockup Pages 5 & 11) */}
      {activeTab === "kamus" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#083B70]">
                  Konfigurasi Kamus Data Standar (Validation Rules)
                </h2>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  Parameter baku yang dibaca mesin validasi pada Validation
                  &amp; Conflict Gate.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRuleModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white px-4 py-2.5 text-sm font-semibold self-start shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>Tambah Aturan Baku</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[768px] text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-700 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-5 py-3.5">Aturan &amp; Target Skema</th>
                    <th className="px-5 py-3.5">Parameter Baku</th>
                    <th className="px-5 py-3.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {kamusRules.map((rule) => (
                    <tr key={rule.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4 leading-relaxed">
                        <p className="font-bold text-slate-900">
                          {rule.kategori_aturan}
                        </p>
                        <p className="font-mono text-xs text-slate-600 mt-1">
                          {rule.target_skema}
                        </p>
                        <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                          {rule.keterangan}
                        </p>
                      </td>
                      <td className="px-5 py-4 font-mono text-xs text-[#083B70] font-semibold max-w-[230px] leading-relaxed">
                        {rule.nilai_baku}
                      </td>
                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        {rule.is_locked ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-300 px-3 py-1 text-xs font-bold text-slate-800">
                            <Lock className="h-3.5 w-3.5 text-slate-600" />
                            Locked ON
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => toggleKamusRuleLocal(rule.id)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                              rule.is_active
                                ? "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                                : "bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200"
                            }`}
                          >
                            <span
                              className={`h-2 w-2 rounded-full ${
                                rule.is_active
                                  ? "bg-emerald-500"
                                  : "bg-slate-400"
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

          {/* Right Quick API Preview Card (Page 5 — 555 kVA consistency!) */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#083B70]">
                  REST API Gateway (Read-Only JSON untuk SIER-09)
                </h2>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                  Skema respons baku PT Contoh A (555 kVA, K-01) untuk integrasi
                  spasial &amp; utilitas.
                </p>
              </div>
              <span className="rounded bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-mono text-xs font-bold text-emerald-700 shrink-0">
                GET ONLY
              </span>
            </div>

            <div className="space-y-2 font-mono text-xs">
              {[
                "GET /api/v1/tenants",
                "GET /api/v1/locations/{kode_kavling}",
                "GET /api/v1/mapping/{kode_lokal}",
                "GET /api/v1/utilities?kavling=K-01",
              ].map((ep) => (
                <div
                  key={ep}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[#083B70] font-semibold"
                >
                  {ep}
                </div>
              ))}
            </div>

            <div className="rounded-xl bg-slate-950 text-emerald-200 p-4 overflow-x-auto border border-slate-800">
              <pre className="text-xs font-mono leading-relaxed">
                {JSON.stringify(SAMPLE_SIER09_UTILITY_JSON, null, 2)}
              </pre>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab("gateway")}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white py-3 px-4 text-sm font-semibold transition-colors"
            >
              <span>Buka Uji Coba Langsung REST API Gateway</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: Manajemen Akun & Serah Terima PIC (Mockup Pages 8 & 9) */}
      {activeTab === "users" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Registration + Handover Mode Form */}
          <form
            onSubmit={handleSubmitPicForm}
            className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-5"
          >
            <div>
              <h2 className="text-base font-bold text-[#083B70]">
                Daftarkan Akun PIC Baru &amp; Kirim Link Aktivasi
              </h2>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                Terhubung langsung ke tabel{" "}
                <code className="font-mono text-xs">users</code> &amp;{" "}
                <code className="font-mono text-xs">audit_logs</code> di
                PostgreSQL.
              </p>
            </div>

            {/* Handover Toggle */}
            <label className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4 cursor-pointer text-sm">
              <input
                type="checkbox"
                checked={handoverMode}
                onChange={(e) => {
                  setHandoverMode(e.target.checked);
                  if (e.target.checked && !handoverTargetId) {
                    setHandoverTargetId(activeUsersForHandover[0]?.id ?? "");
                  }
                }}
                className="mt-1 rounded border-slate-300 text-[#0B4A82]"
              />
              <div>
                <p className="font-bold text-[#083B70]">
                  Mode Serah Terima PIC (Handover Mutasi)
                </p>
                <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                  Nonaktifkan akun PIC lama dan wariskan role divisinya ke PIC
                  pengganti dalam satu transaksi audit.
                </p>
              </div>
            </label>

            {handoverMode && (
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Gantikan PIC Lama (Mutasi / Nonaktif)
                </label>
                <select
                  required
                  value={handoverTargetId}
                  onChange={(e) => setHandoverTargetId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900"
                >
                  {activeUsersForHandover.length === 0 ? (
                    <option value="">Tidak ada akun aktif lain</option>
                  ) : (
                    activeUsersForHandover.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} ({ROLE_META[u.role].label})
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}

            {userError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                <span>{userError}</span>
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                Nama Lengkap PIC {handoverMode ? "Pengganti" : ""}
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Contoh: Siti Rahmawati (PIC Divisi Bisnis)"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                Email Korporat
              </label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="nama.divisi@sier.id"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </div>

            {!handoverMode && (
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Role Divisi RBAC
                </label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as Role)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_META[r].label} — {ROLE_META[r].ownership}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label
                htmlFor="admin-pic-password"
                className="block text-sm font-semibold text-slate-800 mb-1.5"
              >
                Kata Sandi Sementara (Opsional)
              </label>
              <div className="relative">
                <input
                  id="admin-pic-password"
                  type={showNewPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Kosongkan agar PIC buat sandi lewat tautan aktivasi"
                  className="w-full rounded-xl border border-slate-200 px-3 pr-10 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:text-slate-700"
                  aria-label={
                    showNewPassword
                      ? "Sembunyikan kata sandi sementara"
                      : "Tampilkan kata sandi sementara"
                  }
                >
                  {showNewPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {newPassword.length > 0 ? (
                <div className="mt-1.5 space-y-0.5 text-xs">
                  <p
                    className={
                      passwordStrength.minLen
                        ? "text-emerald-700 font-medium"
                        : "text-amber-700"
                    }
                  >
                    {passwordStrength.minLen ? "✓" : "•"} Minimal 10 karakter
                  </p>
                  <p
                    className={
                      passwordStrength.complex
                        ? "text-emerald-700 font-medium"
                        : "text-amber-700"
                    }
                  >
                    {passwordStrength.complex ? "✓" : "•"} Kombinasi huruf
                    besar, angka &amp; simbol
                  </p>
                </div>
              ) : (
                <p className="mt-1 text-xs text-slate-500">
                  Jika dikosongkan, akun PIC hanya dapat menetapkan kata sandi
                  melalui tautan aktivasi sekali pakai.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={savingUser}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white py-3 px-4 text-sm font-semibold transition-colors disabled:opacity-50"
            >
              <UserCheck className="h-4 w-4" />
              <span>
                {savingUser
                  ? "Memproses..."
                  : handoverMode
                    ? "Proses Serah Terima & Buat Tautan Aktivasi"
                    : "Daftarkan PIC & Buat Tautan Aktivasi"}
              </span>
            </button>
          </form>

          {/* Right: Registered Users Directory */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-6 border-b border-slate-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#083B70]">
                  Daftar Akun PIC Terdaftar ({filteredUsers.length})
                </h2>
                <div className="flex flex-wrap gap-2 text-xs">
                  {(
                    [
                      { key: "ALL", label: "Semua" },
                      { key: "ACTIVE", label: "Aktif" },
                      { key: "INACTIVE", label: "Nonaktif / Mutasi" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setUserStatusFilter(f.key)}
                      className={`rounded-lg px-3 py-1.5 font-semibold border transition-colors ${
                        userStatusFilter === f.key
                          ? "bg-[#0B4A82] text-white border-[#0B4A82]"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative">
                <Search className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Cari nama PIC, email korporat, atau role divisi..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4A82] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[768px] text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-700 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3.5">Nama PIC &amp; Email</th>
                    <th className="px-4 py-3.5">Role Divisi</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => {
                    const meta = ROLE_META[u.role];
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-4 leading-relaxed">
                          <p className="font-bold text-slate-900">
                            {u.full_name}
                          </p>
                          <p className="mt-0.5 font-mono text-xs text-slate-600">
                            {u.email}
                          </p>
                        </td>
                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex rounded-md border px-2.5 py-1 text-xs font-semibold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                              u.is_active
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-slate-100 text-slate-700 border border-slate-200"
                            }`}
                          >
                            {u.is_active ? "Aktif" : "Nonaktif (Mutasi)"}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-right whitespace-nowrap space-x-2">
                          {u.is_active && u.id !== user?.id && (
                            <button
                              type="button"
                              onClick={() => {
                                setHandoverMode(true);
                                setHandoverTargetId(u.id);
                                setUserError(null);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 text-xs font-semibold text-[#083B70]"
                            >
                              Serah Terima
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={u.id === user?.id}
                            onClick={() => void toggleUserStatus(u.id)}
                            className="inline-flex items-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-40"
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
        </div>
      )}

      {/* TAB 3: REST API Gateway Live Tester (Mockup Page 20) */}
      {activeTab === "gateway" && (
        <div className="space-y-6">
          {/* Top Credentials Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <KeyRound className="h-4 w-4 text-[#0B4A82]" />
                <h2 className="text-base font-bold text-[#083B70]">
                  Kredensial Integrasi Sistem Eksternal (Read-Only Access)
                </h2>
                <span className="rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-semibold text-[#0B4A82]">
                  HTTP GET Only (Read-Only)
                </span>
                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
                  Isolasi Keuangan &amp; SDM: Terkunci
                </span>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Gunakan header{" "}
                <code className="font-mono text-xs">X-API-Key</code> untuk
                mengambil data induk terstandar (contoh integrasi SIER-09).
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <div className="relative">
                <input
                  type={showApiKey ? "text" : "password"}
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  aria-label="X-API-Key"
                  className="w-60 rounded-xl border border-slate-200 bg-slate-50 pl-3.5 pr-10 py-2.5 font-mono text-sm text-slate-900 focus:border-[#0B4A82] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey((p) => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                >
                  {showApiKey ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              <button
                type="button"
                onClick={handleCopyApiKey}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-800"
              >
                {copiedApiKey ? (
                  <Check className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                <span>Salin Key</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Endpoint selector */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
              <div>
                <h3 className="text-base font-bold text-[#083B70]">
                  Pilih Endpoint Uji Coba
                </h3>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                  4 endpoint JSON Read-Only terhubung langsung ke PostgreSQL.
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
                  className={`w-full text-left rounded-xl border p-4 transition-colors ${
                    selectedEndpoint === ep.key
                      ? "border-[#0B4A82] bg-blue-50/70"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#083B70]">
                      {ep.path}
                    </span>
                    <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-mono text-xs font-bold text-emerald-700">
                      JSON
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                    {ep.desc}
                  </p>
                </button>
              ))}
            </div>

            {/* Live Request & Response */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Play className="h-4 w-4 text-emerald-600" />
                  <h3 className="text-base font-bold text-[#083B70]">
                    Respons Server Langsung
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Keuangan &amp; SDM Diblokir
                </span>
              </div>

              <div className="grid sm:grid-cols-12 gap-3.5 bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="sm:col-span-8">
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
                    Parameter Endpoint
                  </label>
                  {selectedEndpoint === "tenants" ? (
                    <input
                      type="text"
                      disabled
                      value="(Tanpa parameter)"
                      className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-600"
                    />
                  ) : selectedEndpoint === "mapping" ? (
                    <input
                      type="text"
                      value={endpointParam}
                      onChange={(e) => setEndpointParam(e.target.value)}
                      placeholder="Contoh: T-01 atau CRM-NPS-001"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900"
                    />
                  ) : (
                    <input
                      type="text"
                      value={endpointParam}
                      onChange={(e) => setEndpointParam(e.target.value)}
                      placeholder="Contoh: K-01 atau SIER-RKT-A01"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900"
                    />
                  )}
                </div>

                <div className="sm:col-span-4 flex items-end">
                  <button
                    type="button"
                    disabled={testingGateway}
                    onClick={() => void handleRunGatewayTest()}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B4A82] hover:bg-[#083B70] text-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
                  >
                    <Play className="h-4 w-4" />
                    <span>
                      {testingGateway
                        ? "Memanggil..."
                        : "Jalankan Simulasi API"}
                    </span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-slate-950 text-slate-100 overflow-hidden border border-slate-800">
                <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <div className="flex items-center gap-2">
                    <span className="text-sky-400 font-bold">GET</span>
                    <span className="text-slate-200">
                      {gatewayResult?.endpointUrl ??
                        buildEndpointUrl(selectedEndpoint, endpointParam)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {gatewayResult && (
                      <>
                        <span
                          className={`rounded px-2.5 py-0.5 text-xs font-bold ${
                            gatewayResult.statusCode === 200
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-red-500/20 text-red-300"
                          }`}
                        >
                          HTTP {gatewayResult.statusCode}
                        </span>
                        <span className="text-slate-300 text-xs tabular-nums">
                          {gatewayResult.latencyMs}ms
                        </span>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={handleCopyJson}
                      className="inline-flex items-center gap-1.5 rounded bg-white/10 hover:bg-white/20 px-2.5 py-1 text-xs text-slate-200"
                    >
                      {copiedJson ? (
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      Salin JSON
                    </button>
                  </div>
                </div>
                <pre className="p-5 text-xs font-mono leading-relaxed overflow-x-auto max-h-[420px] text-emerald-200">
                  {gatewayResult
                    ? JSON.stringify(gatewayResult.payload, null, 2)
                    : JSON.stringify(SAMPLE_SIER09_UTILITY_JSON, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah Aturan Kamus Data (Mockup Page 11) */}
      {ruleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleAddRule}
            className="bg-white rounded-2xl border border-slate-200 w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#083B70]">
                Tambah Aturan Kamus Data Baru
              </h3>
              <button
                type="button"
                onClick={() => setRuleModalOpen(false)}
                className="text-slate-500 hover:text-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                Kategori Aturan Baku
              </label>
              <input
                type="text"
                required
                value={ruleCategory}
                onChange={(e) => setRuleCategory(e.target.value)}
                placeholder="Contoh: Format Nomor Meter Utilitas"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                Target Skema Database
              </label>
              <input
                type="text"
                required
                value={ruleSchema}
                onChange={(e) => setRuleSchema(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono text-slate-900"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                Parameter / Pola Validasi Baku
              </label>
              <input
                type="text"
                required
                value={ruleValue}
                onChange={(e) => setRuleValue(e.target.value)}
                placeholder="Contoh: Regex: ^MTR-(WTR|ELC|IPL)-[0-9]{2}$"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono text-slate-900"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                Keterangan Teknis
              </label>
              <textarea
                rows={2}
                value={ruleDesc}
                onChange={(e) => setRuleDesc(e.target.value)}
                placeholder="Penjelasan singkat aturan standarisasi"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRuleModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white px-4 py-2.5 text-sm font-semibold"
              >
                Simpan Aturan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Tautan Aktivasi PIC (Mockup Page 9) */}
      {activationResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                <h3 className="text-base font-bold text-[#083B70]">
                  {activationResult.isHandover
                    ? "Serah Terima PIC Berhasil Diproses"
                    : "Akun PIC Berhasil Didaftarkan"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActivationResult(null)}
                className="text-slate-500 hover:text-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm space-y-1.5">
              <p className="font-bold text-slate-900">
                {activationResult.fullName}
              </p>
              <p className="font-mono text-xs text-slate-700">
                {activationResult.email}
              </p>
              <p className="text-xs text-[#0B4A82] font-semibold">
                Role: {ROLE_META[activationResult.role].label}
              </p>
            </div>

            <div className="space-y-2 text-sm">
              <p className="font-semibold text-slate-800">
                Tautan Aktivasi &amp; Pembuatan Kata Sandi PIC:
              </p>
              <div className="flex items-center gap-2.5">
                <input
                  type="text"
                  readOnly
                  value={activationResult.activationUrl}
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-slate-800"
                />
                <button
                  type="button"
                  onClick={handleCopyActivationLink}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B4A82] hover:bg-[#083B70] text-white px-4 py-2.5 text-sm font-semibold shrink-0"
                >
                  {copiedActivationLink ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  <span>{copiedActivationLink ? "Tersalin" : "Salin"}</span>
                </button>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed pt-1">
                Tautan bertoken ini bersifat <strong>sekali pakai</strong> dan
                berlaku selama 24 jam hingga{" "}
                <span className="font-semibold text-slate-700">
                  {new Date(activationResult.activationExpiresAt).toLocaleString(
                    "id-ID",
                    {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }
                  )}
                </span>
                .{" "}
                {activationResult.hasTemporaryPassword
                  ? "Kata sandi sementara telah ditetapkan, dan PIC tetap disarankan membuat kata sandi pribadi lewat tautan ini."
                  : "PIC wajib membuka tautan ini untuk menetapkan kata sandi pribadi sebelum masuk ke portal."}
              </p>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setActivationResult(null)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
