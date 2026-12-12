import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import type { Prisma, PrismaClient } from "@prisma/client";

export interface AuditHmacPayload {
  actor_id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  before_json?: unknown;
  after_json?: unknown;
  [key: string]: unknown;
}

function getAuditHmacSecret(): string {
  const secret = process.env.AUDIT_HMAC_SECRET;
  if (!secret) {
    throw new Error("AUDIT_HMAC_SECRET environment variable is not configured.");
  }
  return secret;
}

/**
 * Deterministically serializes any JSON-compatible value with object keys
 * sorted lexicographically at every nesting level.
 */
function stableStringify(value: unknown): string {
  if (value === null || value === undefined) {
    return "null";
  }

  if (value instanceof Date) {
    return JSON.stringify(value.toISOString());
  }

  if (Array.isArray(value)) {
    const items = value.map((item) =>
      item === undefined ? "null" : stableStringify(item)
    );
    return `[${items.join(",")}]`;
  }

  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const sortedKeys = Object.keys(record).sort();
    const entries: string[] = [];

    for (const key of sortedKeys) {
      const propValue = record[key];
      if (propValue === undefined) {
        continue;
      }
      entries.push(`${JSON.stringify(key)}:${stableStringify(propValue)}`);
    }

    return `{${entries.join(",")}}`;
  }

  return JSON.stringify(value);
}

/**
 * Generates a deterministic HMAC-SHA256 hex digest for an audit log payload.
 */
export function generateAuditHmac(
  payload: AuditHmacPayload | Record<string, unknown>
): string {
  const secret = getAuditHmacSecret();
  const canonicalPayload = stableStringify(payload);
  return createHmac("sha256", secret).update(canonicalPayload, "utf8").digest("hex");
}

/**
 * Verifies an audit log payload against its stored HMAC-SHA256 hex digest
 * using constant-time comparison to detect tampering.
 */
export function verifyAuditHmac(
  payload: AuditHmacPayload | Record<string, unknown>,
  expectedHash: string
): boolean {
  if (typeof expectedHash !== "string" || !/^[0-9a-f]{64}$/i.test(expectedHash)) {
    return false;
  }

  const computedHash = generateAuditHmac(payload);
  const computedBuf = Buffer.from(computedHash, "hex");
  const expectedBuf = Buffer.from(expectedHash.toLowerCase(), "hex");

  if (computedBuf.length !== expectedBuf.length) {
    return false;
  }

  return timingSafeEqual(computedBuf, expectedBuf);
}

type AuditLogReader = Pick<Prisma.TransactionClient | PrismaClient, "auditLog">;

function getJakartaYear(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
  }).format(date);
}

/**
 * Generates a standardized sequential AuditLog ID in `AUD-{YYYY}-{NNN}` format
 * (e.g. `AUD-2026-006`) by reading the highest existing sequence for the year.
 * When `withCollisionSuffix` is true, appends a short random hex suffix to avoid
 * unique-constraint collisions under concurrent transactions.
 */
export async function generateNextAuditId(
  db: AuditLogReader,
  options?: { year?: string; withCollisionSuffix?: boolean }
): Promise<string> {
  const year = options?.year ?? getJakartaYear();
  const prefix = `AUD-${year}-`;

  const existing = await db.auditLog.findMany({
    where: { id: { startsWith: prefix } },
    select: { id: true },
  });

  const seqRegex = new RegExp(`^AUD-${year}-(\\d+)(?:-|$)`);
  let maxSeq = 0;

  for (const row of existing) {
    const match = seqRegex.exec(row.id);
    if (!match) continue;
    const seq = Number.parseInt(match[1], 10);
    if (Number.isFinite(seq) && seq > maxSeq) {
      maxSeq = seq;
    }
  }

  const nextSeq = String(maxSeq + 1).padStart(3, "0");
  if (options?.withCollisionSuffix) {
    const suffix = randomBytes(2).toString("hex");
    return `${prefix}${nextSeq}-${suffix}`;
  }

  return `${prefix}${nextSeq}`;
}
