"use client";

import { useRef, useState } from "react";
import {
  UploadCloud,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertCircle,
  ImageIcon,
  Plus,
  Database,
} from "lucide-react";
import { compressImageForUpload } from "@/lib/client-image-compress";

interface ProjectImagesUploaderProps {
  images: string[];
  onChange: (nextImages: string[]) => void;
  onUploadedNewImage?: (url: string) => void;
  disabled?: boolean;
}

export function ProjectImagesUploader({
  images,
  onChange,
  onUploadedNewImage,
  disabled = false,
}: ProjectImagesUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [uploadingCount, setUploadingCount] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [manualUrl, setManualUrl] = useState("");
  const [showManualInput, setShowManualInput] = useState(false);

  const isUploading = uploadingCount !== null;

  const uploadFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((file) =>
      file.type.startsWith("image/")
    );
    if (files.length === 0) {
      setUploadError("Seleccioná archivos de imagen (PNG, JPG, WebP, AVIF o GIF).");
      return;
    }

    setUploadError(null);
    setUploadingCount({ current: 0, total: files.length });

    const newlyUploadedUrls: string[] = [];
    const errors: string[] = [];

    for (let i = 0; i < files.length; i++) {
      setUploadingCount({ current: i + 1, total: files.length });
      try {
        const optimizedFile = await compressImageForUpload(files[i]);
        const formData = new FormData();
        formData.append("file", optimizedFile);

        const response = await fetch("/api/admin/images", {
          method: "POST",
          body: formData,
        });

        const data = await response.json();
        if (!response.ok || !data.success || !data.image?.url) {
          errors.push(
            `${files[i].name}: ${data.error || "Error al subir la imagen."}`
          );
          continue;
        }

        newlyUploadedUrls.push(data.image.url);
        onUploadedNewImage?.(data.image.url);
      } catch (error) {
        errors.push(
          `${files[i].name}: ${
            error instanceof Error ? error.message : "Error de red al subir."
          }`
        );
      }
    }

    if (newlyUploadedUrls.length > 0) {
      onChange([...images, ...newlyUploadedUrls]);
    }

    if (errors.length > 0) {
      setUploadError(errors.join(" | "));
    }

    setUploadingCount(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (disabled || isUploading) return;
    if (e.dataTransfer.files?.length) {
      void uploadFiles(e.dataTransfer.files);
    }
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= images.length) return;
    const next = [...images];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChange(next);
  };

  const handleRemove = (index: number) => {
    onChange(images.filter((_, i) => i !== index));
  };

  const handleAddManualUrl = () => {
    const trimmed = manualUrl.trim();
    if (!trimmed) return;
    if (images.includes(trimmed)) {
      setManualUrl("");
      return;
    }
    onChange([...images, trimmed]);
    setManualUrl("");
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <label className="font-mono text-zinc-300 flex items-center gap-1.5">
          <ImageIcon className="h-3.5 w-3.5 text-emerald-400" />
          <span>Capturas de Pantalla ({images.length})</span>
        </label>
        <button
          type="button"
          onClick={() => setShowManualInput((prev) => !prev)}
          className="text-[11px] font-mono text-zinc-400 hover:text-emerald-400 transition-colors"
        >
          {showManualInput ? "Ocultar URL manual" : "+ Agregar por URL / ruta"}
        </button>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && !isUploading) setIsDraggingOver(true);
        }}
        onDragLeave={() => setIsDraggingOver(false)}
        onDrop={handleDrop}
        onClick={() => {
          if (!disabled && !isUploading) fileInputRef.current?.click();
        }}
        className={`relative flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-5 text-center transition-all ${
          disabled || isUploading
            ? "cursor-wait border-zinc-800 bg-zinc-900/40 opacity-75"
            : isDraggingOver
              ? "cursor-copy border-emerald-400 bg-emerald-500/10"
              : "cursor-pointer border-zinc-800 bg-zinc-900/50 hover:border-emerald-500/50 hover:bg-zinc-900/80"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/avif,image/gif"
          multiple
          disabled={disabled || isUploading}
          onChange={(e) => {
            if (e.target.files?.length) {
              void uploadFiles(e.target.files);
            }
          }}
          className="hidden"
        />

        {isUploading ? (
          <>
            <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
            <div className="text-xs font-medium text-emerald-300">
              Optimizando y subiendo imagen {uploadingCount.current} de{" "}
              {uploadingCount.total}...
            </div>
          </>
        ) : (
          <>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
              <UploadCloud className="h-5 w-5" />
            </div>
            <div className="space-y-0.5">
              <p className="text-xs font-medium text-zinc-200">
                Arrastrá capturas acá o hacé clic para subir archivos
              </p>
              <p className="text-[11px] font-mono text-zinc-500">
                PNG, JPG, WebP, AVIF o GIF • Se comprimen a WebP y se guardan en Neon Postgres
              </p>
            </div>
          </>
        )}
      </div>

      {/* Optional manual URL fallback */}
      {showManualInput && (
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={manualUrl}
            onChange={(e) => setManualUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddManualUrl();
              }
            }}
            placeholder="/projects/mi-captura.webp o https://..."
            className="flex-1 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
          />
          <button
            type="button"
            onClick={handleAddManualUrl}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Agregar</span>
          </button>
        </div>
      )}

      {/* Upload error */}
      {uploadError && (
        <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/40 text-red-200 text-[11px] flex items-start gap-2">
          <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
          <span>{uploadError}</span>
        </div>
      )}

      {/* Thumbnails gallery */}
      {images.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
          {images.map((url, idx) => {
            const isDbImage = url.startsWith("/api/images/");
            return (
              <div
                key={`${url}-${idx}`}
                className="group relative rounded-xl border border-zinc-800 bg-zinc-900/70 overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[16/10] w-full bg-zinc-950 overflow-hidden">
                  <img
                    src={url}
                    alt={`Captura ${idx + 1}`}
                    className="h-full w-full object-contain"
                  />
                  {idx === 0 && (
                    <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md bg-emerald-500 text-zinc-950 text-[10px] font-mono font-bold shadow">
                      Portada
                    </span>
                  )}
                  {isDbImage && (
                    <span
                      className="absolute top-1.5 right-1.5 p-1 rounded-md bg-zinc-950/80 border border-emerald-500/30 text-emerald-400"
                      title="Guardada en Neon Postgres"
                    >
                      <Database className="h-3 w-3" />
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-1 px-2 py-1.5 border-t border-zinc-800/80 bg-zinc-950/80">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleMove(idx, -1)}
                      disabled={idx === 0 || disabled}
                      className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white disabled:opacity-30"
                      title="Mover antes"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(idx, 1)}
                      disabled={idx === images.length - 1 || disabled}
                      className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white disabled:opacity-30"
                      title="Mover después"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <span className="text-[10px] font-mono text-zinc-500 truncate">
                    #{idx + 1}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleRemove(idx)}
                    disabled={disabled}
                    className="p-1 rounded hover:bg-red-950/70 text-zinc-400 hover:text-red-400 disabled:opacity-30"
                    title="Quitar captura"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
