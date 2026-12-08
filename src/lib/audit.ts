import { createHmac, timingSafeEqual } from "crypto";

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
