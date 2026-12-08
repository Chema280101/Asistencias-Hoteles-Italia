import { auth } from "@/auth";
import { prisma } from "@asistencias/db";
import { NextResponse } from "next/server";
import {
  generateIntegrationApiKey,
  generateWebhookSecret,
  getOrgIntegrationSettings,
} from "@/lib/integrations";

async function requireAdminSession() {
  const session = await auth();
  if (!session?.user) {
    return { error: NextResponse.json({ error: "No autorizado" }, { status: 401 }) };
  }
  const role = (session.user as any).role;
  if (!["ADMIN", "SUPER_ADMIN"].includes(role)) {
    return { error: NextResponse.json({ error: "Solo administradores" }, { status: 403 }) };
  }
  return { session };
}

export async function GET() {
  const { session, error } = await requireAdminSession();
  if (error || !session) return error!;

  const org = await prisma.organization.findUnique({
    where: { id: session.user.organizationId },
    select: { id: true, name: true, slug: true, settings: true },
  });
  if (!org) {
    return NextResponse.json({ error: "Organización no encontrada" }, { status: 404 });
  }

  let endpoints = await prisma.integrationEndpoint.findMany({
    where: { organizationId: org.id },
    orderBy: { createdAt: "asc" },
  });

  // Migración automática transparente desde settings legacy (si existía Gradia ERP)
  const legacy = getOrgIntegrationSettings(org.settings);
  if (endpoints.length === 0 && (legacy.integrationApiKey || legacy.integrationWebhookUrl)) {
    const migrated = await prisma.integrationEndpoint.create({
      data: {
        organizationId: org.id,
        name: "Gradia ERP",
        preset: "GRADIA",
        apiKey: legacy.integrationApiKey || generateIntegrationApiKey(),
        webhookUrl: legacy.integrationWebhookUrl || null,
        webhookSecret: legacy.integrationWebhookSecret || null,
        events: ["ATTENDANCE_SCAN"],
        isActive: true,
      },
    });
    endpoints = [migrated];
  }

  return NextResponse.json({
    organizationSlug: org.slug,
    endpoints,
  });
}

export async function POST(req: Request) {
  const { session, error } = await requireAdminSession();
  if (error || !session) return error!;

  const body = await req.json().catch(() => ({}));
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) {
    return NextResponse.json({ error: "El nombre del sistema es obligatorio" }, { status: 400 });
  }

  const preset = body.preset === "GRADIA" ? "GRADIA" : "CUSTOM";
  const webhookUrl =
    typeof body.webhookUrl === "string" && body.webhookUrl.trim()
      ? body.webhookUrl.trim()
      : null;
  const webhookSecret =
    typeof body.webhookSecret === "string" && body.webhookSecret.trim()
      ? body.webhookSecret.trim()
      : generateWebhookSecret();
  const events =
    Array.isArray(body.events) && body.events.length > 0
      ? body.events.filter((e: unknown) => typeof e === "string")
      : ["ATTENDANCE_SCAN"];

  const created = await prisma.integrationEndpoint.create({
    data: {
      organizationId: session.user.organizationId,
      name,
      preset,
      apiKey: generateIntegrationApiKey(),
      webhookUrl,
      webhookSecret,
      events,
      isActive: true,
    },
  });

  return NextResponse.json({ endpoint: created }, { status: 201 });
}
