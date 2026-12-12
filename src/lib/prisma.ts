import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

export const DEFAULT_TX_OPTIONS = {
  maxWait: 10000,
  timeout: 20000,
} as const;

export const BULK_TX_OPTIONS = {
  maxWait: 15000,
  timeout: 45000,
} as const;

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient(): PrismaClient {
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL!,
  });

  return new PrismaClient({
    adapter,
    transactionOptions: {
      maxWait: DEFAULT_TX_OPTIONS.maxWait,
      timeout: DEFAULT_TX_OPTIONS.timeout,
    },
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export default prisma;
