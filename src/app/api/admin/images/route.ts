import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
  deleteImageById,
  saveImage,
} from "@/lib/images-service";

export async function POST(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json(
      {
        success: false,
        error: "No autorizado. Iniciá sesión con tu cuenta de administrador.",
      },
      { status: 401 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { success: false, error: "No se recibió ningún archivo de imagen." },
        { status: 400 }
      );
    }

    const mimeType = file.type.toLowerCase();
    if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Formato no permitido. Subí imágenes en PNG, JPG, WebP, AVIF o GIF.",
        },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        {
          success: false,
          error: "La imagen debe pesar más de 0 bytes y menos de 4 MB.",
        },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const stored = await saveImage({
      filename: file.name,
      mimeType,
      buffer,
    });

    return NextResponse.json({
      success: true,
      image: stored,
    });
  } catch (error) {
    console.error("[POST /api/admin/images] Error:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Error al subir la imagen a la base de datos.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json(
      { success: false, error: "No autorizado." },
      { status: 401 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id") || "";
    if (!id) {
      return NextResponse.json(
        { success: false, error: "Falta el ID de la imagen." },
        { status: 400 }
      );
    }

    const deleted = await deleteImageById(id);
    return NextResponse.json({ success: deleted });
  } catch (error) {
    console.error("[DELETE /api/admin/images] Error:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Error al eliminar la imagen.",
      },
      { status: 500 }
    );
  }
}
