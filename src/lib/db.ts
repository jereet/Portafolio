import "server-only";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import type { StorageMode } from "@/types";

export type { StorageMode };

const PLACEHOLDER_MARKER = "user:password@localhost:5432/portfolio";

function isValidPostgresUrl(value: string | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.includes(PLACEHOLDER_MARKER)) return false;
  return (
    trimmed.startsWith("postgres://") ||
    trimmed.startsWith("postgresql://")
  );
}

export function getDatabaseUrl(): string | null {
  const directCandidates = [
    process.env.PORTAFOLIO_DATABASE_URL,
    process.env.PORTAFOLIO_POSTGRES_URL,
    process.env.DATABASE_URL,
    process.env.POSTGRES_URL,
    process.env.POSTGRES_PRISMA_URL,
  ];

  for (const candidate of directCandidates) {
    if (isValidPostgresUrl(candidate)) {
      return candidate.trim();
    }
  }

  // Fallback para prefijos personalizados de Vercel Storage (ej: MIAPP_DATABASE_URL)
  const prefixedKeys = Object.keys(process.env).filter(
    (key) =>
      (key.endsWith("_DATABASE_URL") || key.endsWith("_POSTGRES_URL")) &&
      !key.endsWith("_UNPOOLED")
  );

  for (const key of prefixedKeys) {
    const candidate = process.env[key];
    if (isValidPostgresUrl(candidate)) {
      return candidate.trim();
    }
  }

  return null;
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
