import { auth } from "@/auth";
import { logAuditEvent } from "@/lib/audit";
import { prisma } from "@asistencias/db";
import { NextResponse } from "next/server";
import { z } from "zod";
import { isSafeLogoUrl, isValidIanaTimezone } from "@/lib/validators";
import { offloadDataUrlIfConfigured } from "@/lib/storage";

const UpdateOrganizationSchema = z.object({
  name: z.string().min(2, "El nombre debe tener al menos 2 caracteres"),
  type: z.enum(["EMPRESA"]).default("EMPRESA"),
  logoUrl: z
    .string()
    .refine(isSafeLogoUrl, "URL o imagen de logo inválida")
    .nullable()
    .optional(),
  settings: z
    .object({
      ruc: z.string().optional().nullable(),
      legalName: z.string().optional().nullable(),
      brandColor: z.string().optional().nullable(),
      phone: z.string().optional().nullable(),
      email: z.string().optional().nullable(),
      address: z.string().optional().nullable(),
      footerText: z.string().optional().nullable(),
      grace_period_minutes: z.number().min(0).max(120).optional().nullable(),
      tolerance_minutes: z.number().min(0).max(120).optional().nullable(),
      maxWeeklyTolerances: z.number().int().min(0).max(10).optional().nullable(),
      timezone: z
        .string()
        .refine(isValidIanaTimezone, "Zona horaria IANA inválida")
        .optional()
        .nullable(),
      offline_buffer: z.boolean().optional().nullable(),
    })
    .optional(),
});

// GET /api/organization - Obtener datos de la organización actual
export async function GET() {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  try {
    const [org, attendancesCount] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: session.user.organizationId },
        include: {
          locations: {
            where: { isActive: true },
            take: 1
          },
          _count: {
            select: {
              users: { where: { isActive: true } },
              locations: { where: { isActive: true } },
              schedules: { where: { isActive: true, isTemplate: false } },
            },
          },
        },
      }),
      prisma.attendance.count({
        where: {
          user: {
            organizationId: session.user.organizationId,
          },
        },
      }),
    ]);

    if (!org) {
      return NextResponse.json({ error: "Organización no encontrada" }, { status: 404 });
    }

    const orgWithMetrics = {
      ...org,
      _count: {
        ...org._count,
        attendances: attendancesCount,
      },
    };

    return NextResponse.json({ organization: orgWithMetrics });
  } catch (error: any) {
    console.error("[ORGANIZATION_GET_ERROR]", error);
    return NextResponse.json({ error: "Error al obtener la organización" }, { status: 500 });
  }
}

// PATCH /api/organization - Actualizar logo y datos de la organización
export async function PATCH(req: Request) {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const userRole = (session.user.role || "").toUpperCase();
  const isAllowed = ["ADMIN", "SUPER_ADMIN"].includes(userRole);

  if (!isAllowed) {
    return NextResponse.json(
      { error: "Solo los administradores pueden modificar la configuración" },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const parsed = UpdateOrganizationSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Datos inválidos", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { name, type, logoUrl, settings } = parsed.data;
    const resolvedLogoUrl =
      logoUrl !== undefined
        ? await offloadDataUrlIfConfigured(logoUrl, session.user.organizationId, "logos")
        : undefined;

    // Obtener configuración previa para merge
    const currentOrg = await prisma.organization.findUnique({
      where: { id: session.user.organizationId },
      select: { name: true, type: true, logoUrl: true, settings: true },
    });

    const currentSettings =
      typeof currentOrg?.settings === "object" && currentOrg?.settings !== null
        ? (currentOrg.settings as Record<string, any>)
        : {};

    const updatedSettings = {
      ...currentSettings,
      ...(settings || {}),
    };

    const [updated, attendancesCount] = await Promise.all([
      prisma.organization.update({
        where: { id: session.user.organizationId },
        data: {
          name,
          type,
          logoUrl: resolvedLogoUrl !== undefined ? resolvedLogoUrl : undefined,
          settings: updatedSettings,
        },
        include: {
          locations: {
            where: { isActive: true },
            take: 1,
          },
          _count: {
            select: {
              users: { where: { isActive: true } },
              locations: { where: { isActive: true } },
              schedules: { where: { isActive: true, isTemplate: false } },
            },
          },
        },
      }),
      prisma.attendance.count({
        where: {
          user: {
            organizationId: session.user.organizationId,
          },
        },
      }),
    ]);

    await logAuditEvent({
      organizationId: session.user.organizationId,
      userId: session.user.id,
      action: "ENTITY_UPDATED",
      entityType: "ORGANIZATION",
      entityId: updated.id,
      oldData: currentOrg ? { name: currentOrg.name, type: currentOrg.type, logoUrl: currentOrg.logoUrl } : undefined,
      newData: { name: updated.name, type: updated.type, logoUrl: updated.logoUrl, settingsUpdated: Boolean(settings) },
      req,
    });

    const orgWithMetrics = {
      ...updated,
      _count: {
        ...updated._count,
        attendances: attendancesCount,
      },
    };

    return NextResponse.json({
      success: true,
      organization: orgWithMetrics,
      message: "Configuración y personalización de empresa actualizada con éxito",
    });
  } catch (error: any) {
    console.error("[ORGANIZATION_PATCH_ERROR]", error);
    return NextResponse.json({ error: "Error al actualizar la organización" }, { status: 500 });
  }
}
