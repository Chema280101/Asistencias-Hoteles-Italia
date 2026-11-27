import { NextResponse } from "next/server";

export async function GET() {
  const manifest = {
    name: "Presenxa — Portal del Empleado",
    short_name: "Presenxa",
    description: "Credencial QR Digital, Control de Asistencia y Geolocalización en Tiempo Real",
    start_url: "/app",
    display: "standalone",
    background_color: "#121212",
    theme_color: "#00A650",
    icons: [
      {
        src: "/brand/isotipo-secundario.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: "/api/icon/192",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/api/icon/512",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };

  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
