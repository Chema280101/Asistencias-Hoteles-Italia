import { auth } from "@/auth";
import { prisma } from "@asistencias/db";
import { NextResponse } from "next/server";
import { generateIntegrationApiKey } from "@/lib/integrations";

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

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAdminSession();
  if (error || !session) return error!;

  const { id } = await context.params;
  const existing = await prisma.integrationEndpoint.findFirst({
    where: { id, organizationId: session.user.organizationId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Integración no encontrada" }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));

  const updated = await prisma.integrationEndpoint.update({
    where: { id: existing.id },
    data: {
      ...(typeof body.name === "string" && body.name.trim() ? { name: body.name.trim() } : {}),
      ...(body.preset === "GRADIA" || body.preset === "CUSTOM" ? { preset: body.preset } : {}),
      ...(body.webhookUrl !== undefined
        ? { webhookUrl: typeof body.webhookUrl === "string" && body.webhookUrl.trim() ? body.webhookUrl.trim() : null }
        : {}),
      ...(body.webhookSecret !== undefined
        ? {
            webhookSecret:
              typeof body.webhookSecret === "string" && body.webhookSecret.trim()
                ? body.webhookSecret.trim()
                : null,
          }
        : {}),
      ...(Array.isArray(body.events)
        ? { events: body.events.filter((e: unknown) => typeof e === "string") }
        : {}),
      ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
      ...(body.regenerateApiKey ? { apiKey: generateIntegrationApiKey() } : {}),
    },
  });

  return NextResponse.json({ endpoint: updated });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireAdminSession();
  if (error || !session) return error!;

  const { id } = await context.params;
  const existing = await prisma.integrationEndpoint.findFirst({
    where: { id, organizationId: session.user.organizationId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Integración no encontrada" }, { status: 404 });
  }

  await prisma.integrationEndpoint.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true });
}
