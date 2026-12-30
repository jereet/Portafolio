import { NextResponse } from "next/server";
import { getImageById } from "@/lib/images-service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  try {
    const image = await getImageById(id);
    if (!image) {
      return NextResponse.json(
        { error: "Imagen no encontrada." },
        { status: 404 }
      );
    }

    return new NextResponse(new Uint8Array(image.data), {
      status: 200,
      headers: {
        "Content-Type": image.mimeType,
        "Content-Length": String(image.data.byteLength),
        "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[GET /api/images/[id]] Error:", error);
    return NextResponse.json(
      { error: "No se pudo cargar la imagen." },
      { status: 500 }
    );
  }
}
