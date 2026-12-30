import "server-only";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { getDatabaseUrl, getSql, getStorageMode } from "@/lib/db";

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/webp",
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/avif",
]);

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

const IMAGE_ID_PATTERN = /^[a-zA-Z0-9_-]{4,64}$/;
const LOCAL_UPLOADS_DIR = path.join(
  process.cwd(),
  "public",
  "projects",
  "uploads"
);

const MIME_TO_EXT: Record<string, string> = {
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/avif": "avif",
};

export interface StoredImageMeta {
  id: string;
  url: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
}

export interface StoredImageRecord extends StoredImageMeta {
  data: Buffer;
}

let imagesInitPromise: Promise<void> | null = null;

async function ensureImagesTable(): Promise<void> {
  if (!imagesInitPromise) {
    imagesInitPromise = (async () => {
      const sql = getSql();
      await sql`
        CREATE TABLE IF NOT EXISTS portfolio_images (
          id TEXT PRIMARY KEY,
          filename TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          data BYTEA NOT NULL,
          size_bytes INTEGER NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
    })().catch((error) => {
      imagesInitPromise = null;
      throw error;
    });
  }

  return imagesInitPromise;
}

function sanitizeFilename(filename: string): string {
  const base = path.basename(filename || "captura.webp");
  return base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "captura.webp";
}

export function extractDbImageId(url: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed.startsWith("/api/images/")) return null;
  const id = trimmed.slice("/api/images/".length).split(/[?#]/)[0];
  return IMAGE_ID_PATTERN.test(id) ? id : null;
}

export async function saveImage(input: {
  filename: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<StoredImageMeta> {
  const mode = getStorageMode();
  if (mode === "readonly-fallback") {
    throw new Error(
      "No hay base de datos Neon configurada en Vercel para guardar imágenes."
    );
  }

  const mimeType = input.mimeType.toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    throw new Error(
      "Formato de imagen no soportado. Usá PNG, JPG, WebP, AVIF o GIF."
    );
  }

  if (!input.buffer || input.buffer.byteLength === 0) {
    throw new Error("El archivo de imagen está vacío.");
  }

  if (input.buffer.byteLength > MAX_IMAGE_BYTES) {
    throw new Error("La imagen supera el límite máximo de 4 MB.");
  }

  const id = `img-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
  const filename = sanitizeFilename(input.filename);
  const sizeBytes = input.buffer.byteLength;

  if (mode === "neon") {
    await ensureImagesTable();
    const sql = getSql();
    const base64Data = input.buffer.toString("base64");

    await sql`
      INSERT INTO portfolio_images (id, filename, mime_type, data, size_bytes)
      VALUES (${id}, ${filename}, ${mimeType}, decode(${base64Data}, 'base64'), ${sizeBytes})
    `;

    return {
      id,
      url: `/api/images/${id}`,
      filename,
      mimeType,
      sizeBytes,
    };
  }

  // Local dev fallback without Neon DATABASE_URL
  const ext = MIME_TO_EXT[mimeType] || "webp";
  if (!fs.existsSync(LOCAL_UPLOADS_DIR)) {
    fs.mkdirSync(LOCAL_UPLOADS_DIR, { recursive: true });
  }
  const diskFilename = `${id}.${ext}`;
  fs.writeFileSync(path.join(LOCAL_UPLOADS_DIR, diskFilename), input.buffer);

  return {
    id,
    url: `/projects/uploads/${diskFilename}`,
    filename,
    mimeType,
    sizeBytes,
  };
}

export async function getImageById(
  id: string
): Promise<StoredImageRecord | null> {
  if (!IMAGE_ID_PATTERN.test(id)) {
    return null;
  }

  if (!getDatabaseUrl()) {
    return null;
  }

  await ensureImagesTable();
  const sql = getSql();
  const rows = await sql`
    SELECT id, filename, mime_type, encode(data, 'base64') AS data_base64, size_bytes
    FROM portfolio_images
    WHERE id = ${id}
    LIMIT 1
  `;

  if (rows.length === 0) {
    return null;
  }

  const row = rows[0] as Record<string, unknown>;
  const mimeType = String(row.mime_type ?? "application/octet-stream");
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    return null;
  }

  const data = Buffer.from(String(row.data_base64 ?? ""), "base64");
  return {
    id: String(row.id),
    url: `/api/images/${String(row.id)}`,
    filename: String(row.filename ?? "image"),
    mimeType,
    sizeBytes: Number(row.size_bytes ?? data.byteLength),
    data,
  };
}

export async function deleteImageById(id: string): Promise<boolean> {
  if (!IMAGE_ID_PATTERN.test(id)) {
    return false;
  }

  if (getDatabaseUrl()) {
    await ensureImagesTable();
    const sql = getSql();
    const rows = await sql`
      DELETE FROM portfolio_images
      WHERE id = ${id}
      RETURNING id
    `;
    return rows.length > 0;
  }

  // Local fallback cleanup
  if (fs.existsSync(LOCAL_UPLOADS_DIR)) {
    const files = fs.readdirSync(LOCAL_UPLOADS_DIR);
    for (const file of files) {
      if (file.startsWith(`${id}.`)) {
        fs.unlinkSync(path.join(LOCAL_UPLOADS_DIR, file));
        return true;
      }
    }
  }

  return false;
}

export async function cleanupOrphanedImages(
  candidateUrls: string[],
  referencedUrls: Set<string>
): Promise<void> {
  const uniqueIds = new Set<string>();
  for (const url of candidateUrls) {
    if (referencedUrls.has(url)) continue;
    const id = extractDbImageId(url);
    if (id) uniqueIds.add(id);
  }

  for (const id of uniqueIds) {
    try {
      await deleteImageById(id);
    } catch (error) {
      console.warn(`[cleanupOrphanedImages] No se pudo borrar ${id}:`, error);
    }
  }
}
