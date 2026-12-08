import { prisma } from "@asistencias/db";
import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyIntegrationApiKey } from "@/lib/integrations";

const StaffSyncSchema = z.object({
  staff: z
    .array(
      z.object({
        documentId: z.string().min(4),
        firstName: z.string().min(1),
        lastName: z.string().min(1),
        email: z.string().email(),
        phone: z.string().optional().nullable(),
        isActive: z.boolean().optional(),
      })
    )
    .min(1)
    .max(500),
});

// POST /api/integrations/staff/sync
export async function POST(req: Request) {
  const org = await verifyIntegrationApiKey(req);
  if (!org) {
    return NextResponse.json({ error: "API Key de integración inválida" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = StaffSyncSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Payload inválido", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const defaultLocation = await prisma.location.findFirst({
    where: { organizationId: org.id },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });

  let created = 0;
  let updated = 0;

  for (const item of parsed.data.staff) {
    const existing = await prisma.user.findFirst({
      where: {
        organizationId: org.id,
        OR: [{ documentId: item.documentId }, { email: item.email }],
      },
    });

    if (existing) {
      await prisma.user.update({
        where: { id: existing.id },
        data: {
          firstName: item.firstName,
          lastName: item.lastName,
          documentId: item.documentId,
          phone: item.phone ?? existing.phone,
          ...(item.isActive !== undefined ? { isActive: item.isActive } : {}),
        },
      });
      updated++;
    } else {
      await prisma.user.create({
        data: {
          organizationId: org.id,
          locationId: defaultLocation?.id ?? null,
          firstName: item.firstName,
          lastName: item.lastName,
          email: item.email,
          documentId: item.documentId,
          phone: item.phone ?? null,
          role: "EMPLEADO",
          isActive: item.isActive ?? true,
        },
      });
      created++;
    }
  }

  return NextResponse.json({
    ok: true,
    organizationSlug: org.slug,
    created,
    updated,
  });
}
