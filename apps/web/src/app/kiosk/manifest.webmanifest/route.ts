import { NextResponse } from "next/server";

export async function GET() {
  const manifest = {
    name: "Presenxa — Terminal Kiosk",
    short_name: "Presenxa Kiosk",
    description: "Terminal Kiosk para registro de asistencia por QR, NFC y DNI",
    start_url: "/kiosk",
    scope: "/kiosk",
    display: "standalone",
    orientation: "any",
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
