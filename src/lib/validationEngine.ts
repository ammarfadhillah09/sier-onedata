import * as XLSX from "xlsx";
import {
  compileSafeRegex,
  DEFAULT_KAVLING_PATTERN,
  DEFAULT_TENANT_PREFIX_PATTERN,
} from "@/lib/validation-rules";
import type { Division, TenantDTO } from "@/types/api";
import type {
  ConflictPeer,
  KamusDataRule,
  RawDivisionRow,
  ValidatedStagingRow,
  ValidationIssue,
} from "@/types/frontend";

const FREE_SUFFIX_REGEX = /\b(Cabang|Branch|Unit|Pusat)\b/gi;
const DEFAULT_KAVLING_REGEX = new RegExp(DEFAULT_KAVLING_PATTERN, "i");
const SIER_KAVLING_PREFIX_REGEX = /^SIER-[A-Z0-9-]+$/i;
const DEFAULT_TENANT_PREFIX_REGEX = new RegExp(
  DEFAULT_TENANT_PREFIX_PATTERN,
  "i"
);
const PROHIBITED_COLUMN_KEYWORDS = [
  "keuangan",
  "finance",
  "gaji",
  "salary",
  "payroll",
  "sdm",
  "hr",
  "invoice",
  "tagihan",
  "rekening",
  "pajak_pribadi",
];

export function canonicalizeCompanyName(raw: string): {
  canonicalKey: string;
  standardName: string;
  missingPt: boolean;
  freeSuffix: string | null;
} {
  const trimmed = raw.trim().replace(/\s+/g, " ");
  const hasPtPrefix = /^pt\.?\s+/i.test(trimmed);
  const missingPt = !hasPtPrefix;

  const suffixMatches = trimmed.match(FREE_SUFFIX_REGEX);
  const freeSuffix = suffixMatches ? suffixMatches[0] : null;

  let core = trimmed
    .replace(/^pt\.?\s+/i, "")
    .replace(/(?:\s*,?\s*\bpt\.?)$/i, "")
    .replace(FREE_SUFFIX_REGEX, "")
    .replace(/\(\s*\)/g, "")
    .replace(/[-–—,\s]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!core) {
    core = trimmed;
  }

  // Title-case preserve existing uppercase words like A, B, C, D, E, F
  const standardName = `PT ${core}`;
  const canonicalKey = core.toLowerCase();

  return {
    canonicalKey,
    standardName,
    missingPt,
    freeSuffix,
  };
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

export function computeNameSimilarity(a: string, b: string): number {
  const s1 = a.trim().toLowerCase();
  const s2 = b.trim().toLowerCase();
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 100;
  const maxLen = Math.max(s1.length, s2.length);
  const dist = levenshteinDistance(s1, s2);
  return Math.max(50, Math.round(((maxLen - dist) / maxLen) * 100));
}

function normalizeDivisionLabel(val: unknown): Division | null {
  const s = String(val ?? "")
    .trim()
    .toUpperCase();
  if (s === "BISNIS" || s === "DIVISI BISNIS") return "BISNIS";
  if (s === "ASET" || s === "DIVISI ASET") return "ASET";
  if (s === "UTILITAS" || s === "DIVISI UTILITAS") return "UTILITAS";
  return null;
}

export function parseExcelFile(buffer: ArrayBuffer): {
  rows: RawDivisionRow[];
  sheetName: string;
  blockedColumns: string[];
} {
  const wb = XLSX.read(buffer, { type: "array" });
  const targetSheetName =
    wb.SheetNames.find(
      (name) => name.trim().toLowerCase() === "sier04 data divisi"
    ) ?? wb.SheetNames[0];

  if (!targetSheetName) {
    throw new Error("Berkas Excel tidak memiliki lembar kerja (sheet) yang valid.");
  }

  const ws = wb.Sheets[targetSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    defval: "",
  });

  // Find header row (in official SIER04 sheet it is on row 2 / index 1)
  let headerRowIdx = -1;
  for (let i = 0; i < Math.min(matrix.length, 10); i++) {
    const rowLower = (matrix[i] ?? []).map((cell) =>
      String(cell ?? "")
        .trim()
        .toLowerCase()
    );
    if (
      rowLower.some((c) => c.includes("divisi")) &&
      rowLower.some((c) => c.includes("kavling") || c.includes("kode lokal"))
    ) {
      headerRowIdx = i;
      break;
    }
  }

  if (headerRowIdx === -1) {
    throw new Error(
      `Header kolom wajib (Divisi, Kode lokal, Nama tenant dummy, Kode kavling, Status) tidak ditemukan pada sheet "${targetSheetName}".`
    );
  }

  const headers = (matrix[headerRowIdx] ?? []).map((h) =>
    String(h ?? "").trim()
  );
  const blockedColumns = headers.filter((h) => {
    const low = h.toLowerCase();
    return PROHIBITED_COLUMN_KEYWORDS.some((kw) => low.includes(kw));
  });

  const colIdx = {
    divisi: headers.findIndex((h) => h.toLowerCase().includes("divisi")),
    kodeLokal: headers.findIndex((h) =>
      h.toLowerCase().replace(/_/g, " ").includes("kode lokal")
    ),
    namaTenant: headers.findIndex((h) => h.toLowerCase().includes("nama")),
    kodeKavling: headers.findIndex((h) =>
      h.toLowerCase().replace(/_/g, " ").includes("kavling")
    ),
    status: headers.findIndex((h) => h.toLowerCase().includes("status")),
    areaSqm: headers.findIndex((h) => {
      const low = h.toLowerCase();
      return low.includes("luas") || low.includes("area");
    }),
    zoneBlock: headers.findIndex((h) => {
      const low = h.toLowerCase();
      return low.includes("zona") || low.includes("blok") || low.includes("zone");
    }),
  };

  if (
    colIdx.divisi === -1 ||
    colIdx.kodeLokal === -1 ||
    colIdx.namaTenant === -1 ||
    colIdx.kodeKavling === -1
  ) {
    throw new Error(
      "Struktur kolom tidak lengkap. Pastikan terdapat kolom Divisi, Kode lokal, Nama tenant dummy, dan Kode kavling."
    );
  }

  const rows: RawDivisionRow[] = [];
  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const row = matrix[r] ?? [];
    const divisi = normalizeDivisionLabel(row[colIdx.divisi]);
    const kodeLokal = String(row[colIdx.kodeLokal] ?? "").trim();
    const namaTenant = String(row[colIdx.namaTenant] ?? "").trim();
    const kodeKavling = String(row[colIdx.kodeKavling] ?? "")
      .trim()
      .toUpperCase();
    const status =
      colIdx.status !== -1
        ? String(row[colIdx.status] ?? "Aktif").trim() || "Aktif"
        : "Aktif";

    if (!divisi || !kodeLokal || !namaTenant) {
      continue;
    }

    const rawArea =
      colIdx.areaSqm !== -1 ? Number(row[colIdx.areaSqm]) : Number.NaN;
    const areaSqm =
      Number.isFinite(rawArea) && rawArea > 0 ? rawArea : undefined;
    const rawZone =
      colIdx.zoneBlock !== -1
        ? String(row[colIdx.zoneBlock] ?? "").trim()
        : "";
    const zoneBlock = rawZone && rawZone !== "-" ? rawZone : undefined;

    rows.push({
      rowNumber: r + 1,
      divisi,
      kodeLokal,
      namaTenant,
      kodeKavling,
      status,
      ...(areaSqm !== undefined ? { areaSqm } : {}),
      ...(zoneBlock !== undefined ? { zoneBlock } : {}),
    });
  }

  if (rows.length === 0) {
    throw new Error(
      `Tidak ada baris data operasional yang valid ditemukan di sheet "${targetSheetName}".`
    );
  }

  return {
    rows,
    sheetName: targetSheetName,
    blockedColumns,
  };
}

export function validateStagingRows(
  rawRows: RawDivisionRow[],
  tenants: TenantDTO[],
  rules?: KamusDataRule[]
): ValidatedStagingRow[] {
  const findRule = (ids: string[]) =>
    rules?.find((r) => ids.includes(r.id));
  const isRuleActive = (ids: string[]) => findRule(ids)?.is_active ?? true;

  const ptRule = findRule(["TENANT_PREFIX", "RULE-PT-01"]);
  const kavlingRule = findRule(["KAVLING_FORMAT", "RULE-KAV-01"]);

  const checkPtRule = ptRule ? ptRule.is_active : true;
  const checkSuffixRule = isRuleActive(["RULE-SFX-01"]);
  const checkKavlingRule = kavlingRule ? kavlingRule.is_active : true;
  const checkDupConflictRule = isRuleActive(["NIB_DUPLICATE", "RULE-DUP-01"]);

  const tenantPrefixRegex = compileSafeRegex(
    ptRule?.nilai_baku,
    DEFAULT_TENANT_PREFIX_REGEX
  );
  const kavlingPatternRaw = kavlingRule?.nilai_baku
    ?.replace(/^Regex:\s*/i, "")
    .replace(/\s*\(.*\)$/, "")
    .trim();
  const kavlingFormatRegex = compileSafeRegex(
    kavlingPatternRaw,
    DEFAULT_KAVLING_REGEX
  );
  const kavlingPatternLabel = kavlingPatternRaw || DEFAULT_KAVLING_PATTERN;

  // Group rows by canonical company name
  const grouped = new Map<string, RawDivisionRow[]>();
  for (const row of rawRows) {
    const { canonicalKey } = canonicalizeCompanyName(row.namaTenant);
    const list = grouped.get(canonicalKey) ?? [];
    list.push(row);
    grouped.set(canonicalKey, list);
  }

  // Assign deterministic tenant code mapping without colliding with existing codes
  const tenantCodeMap = new Map<string, string>();
  const usedTenantCodes = new Set<string>();
  for (const t of tenants) {
    const { canonicalKey } = canonicalizeCompanyName(t.legal_name);
    tenantCodeMap.set(canonicalKey, t.sier_tenant_code);
    usedTenantCodes.add(t.sier_tenant_code.toUpperCase());
  }

  let nextIdx = tenants.length + 1;
  for (const key of grouped.keys()) {
    if (!tenantCodeMap.has(key)) {
      let candidate = `SIER-TNT-${String(nextIdx).padStart(3, "0")}`;
      while (usedTenantCodes.has(candidate.toUpperCase())) {
        nextIdx++;
        candidate = `SIER-TNT-${String(nextIdx).padStart(3, "0")}`;
      }
      tenantCodeMap.set(key, candidate);
      usedTenantCodes.add(candidate.toUpperCase());
      nextIdx++;
    }
  }

  const results: ValidatedStagingRow[] = [];

  rawRows.forEach((row, idx) => {
    const { canonicalKey, standardName, missingPt, freeSuffix } =
      canonicalizeCompanyName(row.namaTenant);
    const peers = grouped.get(canonicalKey) ?? [row];
    const distinctKavlings = Array.from(
      new Set(peers.map((p) => p.kodeKavling.toUpperCase()))
    );

    const issues: ValidationIssue[] = [];

    const rawTrimmed = row.namaTenant.trim();
    const isMissingPrefix =
      checkPtRule && (missingPt || !tenantPrefixRegex.test(rawTrimmed));

    if (isMissingPrefix) {
      issues.push({
        type: "MISSING_PT_PREFIX",
        severity: "warning",
        message: `Tanpa awalan badan usaha baku: "${row.namaTenant}" -> disarankan "${standardName}".`,
      });
    }

    if (checkSuffixRule && freeSuffix) {
      issues.push({
        type: "FREE_SUFFIX",
        severity: "warning",
        message: `Terdeteksi imbuhan bebas "${freeSuffix}" pada "${row.namaTenant}" -> tautkan ke induk "${standardName}".`,
      });
    }

    if (
      checkKavlingRule &&
      !kavlingFormatRegex.test(row.kodeKavling.trim()) &&
      !SIER_KAVLING_PREFIX_REGEX.test(row.kodeKavling.trim())
    ) {
      issues.push({
        type: "INVALID_KAVLING_FORMAT",
        severity: "error",
        message: `Format kode kavling "${row.kodeKavling}" tidak sesuai pola baku (${kavlingPatternLabel}).`,
      });
    }

    let conflictPeers: ConflictPeer[] | undefined;
    if (checkDupConflictRule && distinctKavlings.length > 1) {
      conflictPeers = peers.map((p) => ({
        divisi: p.divisi,
        kodeLokal: p.kodeLokal,
        kodeKavling: p.kodeKavling,
      }));
      const summaryText = conflictPeers
        .map((p) => `${p.divisi} (${p.kodeLokal}): ${p.kodeKavling}`)
        .join(" vs ");
      issues.push({
        type: "KAVLING_CONFLICT",
        severity: "error",
        message: `Konflik kode kavling lintas divisi pada ${standardName} — ${summaryText}.`,
      });
    }

    const hasError = issues.some((i) => i.severity === "error");
    const hasWarning = issues.some((i) => i.severity === "warning");

    results.push({
      ...row,
      id: `stg-${idx + 1}-${row.kodeLokal}`,
      canonicalKey,
      suggestedTenantCode: tenantCodeMap.get(canonicalKey) ?? "SIER-TNT-NEW",
      suggestedName: standardName,
      normalizedName: row.namaTenant,
      resolvedKavling: row.kodeKavling,
      similarityScore: computeNameSimilarity(row.namaTenant, standardName),
      issues,
      conflictPeers,
      isNormalized: !missingPt && !freeSuffix,
      isConflictResolved: distinctKavlings.length <= 1,
      statusValidasi: hasError ? "CONFLICT" : hasWarning ? "WARNING" : "VALID",
    });
  });

  return results;
}

export function recomputeRowStatus(
  row: ValidatedStagingRow
): ValidatedStagingRow {
  const hasError = row.issues.some((i) => i.severity === "error");
  const hasWarning = row.issues.some((i) => i.severity === "warning");
  return {
    ...row,
    statusValidasi: hasError ? "CONFLICT" : hasWarning ? "WARNING" : "VALID",
  };
}

export function applyNormalizeRow(
  rows: ValidatedStagingRow[],
  rowId: string
): ValidatedStagingRow[] {
  return rows.map((row) => {
    if (row.id !== rowId) return row;
    const remainingIssues = row.issues.filter(
      (i) => i.type !== "MISSING_PT_PREFIX" && i.type !== "FREE_SUFFIX"
    );
    return recomputeRowStatus({
      ...row,
      normalizedName: row.suggestedName,
      isNormalized: true,
      similarityScore: 100,
      issues: remainingIssues,
    });
  });
}

export function applyNormalizeAll(
  rows: ValidatedStagingRow[]
): ValidatedStagingRow[] {
  return rows.map((row) => {
    const remainingIssues = row.issues.filter(
      (i) => i.type !== "MISSING_PT_PREFIX" && i.type !== "FREE_SUFFIX"
    );
    return recomputeRowStatus({
      ...row,
      normalizedName: row.suggestedName,
      isNormalized: true,
      similarityScore: 100,
      issues: remainingIssues,
    });
  });
}

export function applyResolveKavlingConflict(
  rows: ValidatedStagingRow[],
  canonicalKey: string,
  chosenKavling: string
): ValidatedStagingRow[] {
  const upperKavling = chosenKavling.trim().toUpperCase();
  return rows.map((row) => {
    if (row.canonicalKey !== canonicalKey) return row;
    const remainingIssues = row.issues.filter(
      (i) =>
        i.type !== "KAVLING_CONFLICT" && i.type !== "INVALID_KAVLING_FORMAT"
    );
    return recomputeRowStatus({
      ...row,
      resolvedKavling: upperKavling,
      isConflictResolved: true,
      conflictPeers: row.conflictPeers?.map((p) => ({
        ...p,
        kodeKavling: upperKavling,
      })),
      issues: remainingIssues,
    });
  });
}

export function generateTemplateWorkbook(): ArrayBuffer {
  const sheetData: Array<Array<string>> = [
    ["SIER-04  |  Template Impor Data Induk Lintas Divisi SIER-OneData", "", "", "", ""],
    ["Divisi", "Kode lokal", "Nama tenant dummy", "Kode kavling", "Status"],
    ["Bisnis", "T-01", "PT Contoh Tenant", "K-01", "Aktif"],
    ["Aset", "AST-01", "PT Contoh Tenant", "K-01", "Aktif"],
    ["Utilitas", "UT-01", "PT Contoh Tenant", "K-01", "Aktif"],
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws["!cols"] = [
    { wch: 14 },
    { wch: 14 },
    { wch: 24 },
    { wch: 15 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, "SIER04 Data divisi");
  return XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
}
