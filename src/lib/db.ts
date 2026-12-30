import "server-only";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import type { StorageMode } from "@/types";

export type { StorageMode };

const PLACEHOLDER_MARKER = "user:password@localhost:5432/portfolio";

export function getDatabaseUrl(): string | null {
  const raw =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    "";

  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.includes(PLACEHOLDER_MARKER)) return null;
  if (!trimmed.startsWith("postgres://") && !trimmed.startsWith("postgresql://")) {
    return null;
  }

  return trimmed;
}

export function getStorageMode(): StorageMode {
  if (getDatabaseUrl()) {
    return "neon";
  }
  if (process.env.VERCEL === "1" || process.env.NODE_ENV === "production") {
    return "readonly-fallback";
  }
  return "local-json";
}

let cachedSql: NeonQueryFunction<false, false> | null = null;
let cachedUrl: string | null = null;

export function getSql(): NeonQueryFunction<false, false> {
  const url = getDatabaseUrl();
  if (!url) {
    throw new Error(
      "No hay una base de datos Neon Postgres configurada (falta DATABASE_URL)."
    );
  }

  if (!cachedSql || cachedUrl !== url) {
    cachedSql = neon(url);
    cachedUrl = url;
  }

  return cachedSql;
}
