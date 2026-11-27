import { prisma } from "@asistencias/db";
import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// POST /api/kiosks/heartbeat
export async function POST(req: Request) {
  try {
    const apiKey = req.headers.get("x-kiosk-api-key")?.trim();
    if (!apiKey || !UUID_REGEX.test(apiKey)) {
      return NextResponse.json({ error: "x-kiosk-api-key inválido o ausente" }, { status: 401 });
    }

    const forwardedFor = req.headers.get("x-forwarded-for");
    const ipAddress = forwardedFor ? forwardedFor.split(",")[0].trim() : "127.0.0.1";
    const rateResult = await checkRateLimit({
      key: `kiosk_hb:${apiKey}:${ipAddress}`,
      limit: 60,
      windowSeconds: 60,
    });
    if (!rateResult.success) {
      return NextResponse.json({ error: "Rate limit excedido" }, { status: 429 });
    }

    const kiosk = await prisma.kiosk.findUnique({
      where: { apiKey },
      include: {
        location: {
          select: {
            id: true,
            name: true,
            isActive: true,
            timezone: true,
            organization: {
              select: { settings: true },
            },
          },
        },
      },
    });

    if (!kiosk || !kiosk.isActive || !kiosk.location?.isActive) {
      return NextResponse.json(
        { error: "Kiosk o sede inválida o inactiva" },
        { status: 401 }
      );
    }

    await prisma.kiosk.update({
      where: { id: kiosk.id },
      data: {
        lastSeenAt: new Date(),
        ipAddress,
      },
    });

    const orgSettings = (kiosk.location.organization?.settings as Record<string, unknown> | null) ?? null;
    const offlineBuffer = typeof orgSettings?.offline_buffer === "boolean" ? orgSettings.offline_buffer : true;
    const orgTimezone = typeof orgSettings?.timezone === "string" && orgSettings.timezone ? orgSettings.timezone : null;

    return NextResponse.json({
      status: "ONLINE",
      serverTime: new Date().toISOString(),
      location: {
        id: kiosk.location.id,
        name: kiosk.location.name,
        timezone: kiosk.location.timezone || orgTimezone,
      },
      kiosk: { id: kiosk.id, name: kiosk.name },
      settings: {
        offlineBuffer,
        timezone: kiosk.location.timezone || orgTimezone,
      },
    });
  } catch (error: any) {
    console.error("Error en heartbeat de kiosk:", error);
    return NextResponse.json(
      { error: "Error en el servicio de heartbeat" },
      { status: 500 }
    );
  }
}
