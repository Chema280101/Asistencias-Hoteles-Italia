import { auth } from "@/auth";
import { logAuditEvent } from "@/lib/audit";
import { verifyOrgForeignKeys } from "@/lib/authGuards";
import { getLocalTodayDate, DEFAULT_TIMEZONE } from "@/lib/dateUtils";
import { isOvernightSchedule } from "@/lib/scheduleResolver";
import { prisma, Prisma } from "@asistencias/db";
import { NextResponse } from "next/server";
import { z } from "zod";

const DailyRuleSchema = z.object({
  entryHour: z.number().int().min(0).max(23),
  entryMinute: z.number().int().min(0).max(59),
  exitHour: z.number().int().min(0).max(23),
  exitMinute: z.number().int().min(0).max(59),
  toleranceMinutes: z.number().int().min(0).max(120).optional().nullable(),
  isSplit: z.boolean().optional(),
  crossesMidnight: z.boolean().optional(),
  entryHour2: z.number().int().min(0).max(23).optional().nullable(),
  entryMinute2: z.number().int().min(0).max(59).optional().nullable(),
  exitHour2: z.number().int().min(0).max(23).optional().nullable(),
  exitMinute2: z.number().int().min(0).max(59).optional().nullable(),
  toleranceMinutes2: z.number().int().min(0).max(120).optional().nullable(),
  locationId: z.string().uuid().optional().nullable(),
  departmentId: z.string().uuid().optional().nullable(),
});

const DailyRulesSchema = z
  .record(z.enum(["1", "2", "4", "8", "16", "32", "64"]), DailyRuleSchema)
  .optional()
  .nullable();

const UpdateScheduleSchema = z.object({
  name: z.string().min(1, "El nombre del horario es obligatorio").optional(),
  workdaysMask: z.number().int().min(1).max(127).optional(),
  entryHour: z.number().int().min(0).max(23).optional(),
  entryMinute: z.number().int().min(0).max(59).optional(),
  exitHour: z.number().int().min(0).max(23).optional(),
  exitMinute: z.number().int().min(0).max(59).optional(),
  toleranceMinutes: z.number().int().min(0).max(120).optional(),
  isSplit: z.boolean().optional(),
  entryHour2: z.number().int().min(0).max(23).optional().nullable(),
  entryMinute2: z.number().int().min(0).max(59).optional().nullable(),
  exitHour2: z.number().int().min(0).max(23).optional().nullable(),
  exitMinute2: z.number().int().min(0).max(59).optional().nullable(),
  toleranceMinutes2: z.number().int().min(0).max(120).optional().nullable(),
  dailyRules: DailyRulesSchema,
  locationId: z.string().uuid().optional().nullable(),
  isActive: z.boolean().optional(),
});

// GET /api/schedules/[id]
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const role = (session.user as any).role;
  const supervisorLocationId = (session.user as any).locationId as string | undefined;
  if (!["ADMIN", "SUPER_ADMIN", "SUPERVISOR"].includes(role)) {
    return NextResponse.json({ error: "Permisos insuficientes" }, { status: 403 });
  }

  const { id } = await params;

  try {
    const schedule = await prisma.schedule.findFirst({
      where: {
        id,
        organizationId: session.user.organizationId,
      },
      include: {
        userSchedules: {
          where: {
            OR: [{ validUntil: null }, { validUntil: { gt: new Date() } }],
          },
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                role: true,
              },
            },
          },
        },
      },
    });

    if (!schedule) {
      return NextResponse.json({ error: "Horario no encontrado" }, { status: 404 });
    }

    return NextResponse.json({ schedule });
  } catch (error: any) {
    console.error("Error al obtener horario:", error);
    return NextResponse.json({ error: "Error al obtener horario" }, { status: 500 });
  }
}

// PUT /api/schedules/[id]
export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const role = (session.user as any).role;
  const supervisorLocationId = (session.user as any).locationId as string | undefined;
  if (!["ADMIN", "SUPER_ADMIN", "SUPERVISOR"].includes(role)) {
    return NextResponse.json({ error: "No tienes permiso para editar horarios" }, { status: 403 });
  }

  const { id } = await params;

  try {
    const body = await req.json();
    const parsed = UpdateScheduleSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Datos inválidos", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const existing = await prisma.schedule.findFirst({
      where: {
        id,
        organizationId: session.user.organizationId,
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Horario no encontrado" }, { status: 404 });
    }

    if (role === "SUPERVISOR" && supervisorLocationId && existing.locationId !== supervisorLocationId) {
      return NextResponse.json(
        { error: "No tienes permiso para editar horarios globales o de otra sede" },
        { status: 403 }
      );
    }

    if (parsed.data.locationId !== undefined) {
      const fkCheck = await verifyOrgForeignKeys({
        organizationId: session.user.organizationId,
        locationId: parsed.data.locationId,
        requiredLocationId: role === "SUPERVISOR" ? supervisorLocationId : undefined,
      });
      if (!fkCheck.valid) {
        return NextResponse.json({ error: fkCheck.error }, { status: 403 });
      }
    }

    const effectiveIsSplit = parsed.data.isSplit ?? existing.isSplit;
    const effectiveEntryHour2 =
      parsed.data.entryHour2 !== undefined ? parsed.data.entryHour2 : existing.entryHour2;
    const effectiveExitHour2 =
      parsed.data.exitHour2 !== undefined ? parsed.data.exitHour2 : existing.exitHour2;

    if (
      effectiveIsSplit &&
      (effectiveEntryHour2 === null ||
        effectiveEntryHour2 === undefined ||
        effectiveExitHour2 === null ||
        effectiveExitHour2 === undefined)
    ) {
      return NextResponse.json(
        {
          error:
            "Para un turno partido debes especificar la hora de entrada y salida del segundo tramo",
        },
        { status: 400 }
      );
    }

    const mergedForOvernight = {
      entryHour: parsed.data.entryHour ?? existing.entryHour,
      entryMinute: parsed.data.entryMinute ?? existing.entryMinute,
      exitHour: parsed.data.exitHour ?? existing.exitHour,
      exitMinute: parsed.data.exitMinute ?? existing.exitMinute,
      isSplit: effectiveIsSplit,
      exitHour2: effectiveIsSplit ? effectiveExitHour2 : null,
      exitMinute2: effectiveIsSplit
        ? (parsed.data.exitMinute2 !== undefined ? parsed.data.exitMinute2 : existing.exitMinute2)
        : null,
    };
    const crossesMidnight = isOvernightSchedule(mergedForOvernight);

    const { dailyRules, ...restUpdate } = parsed.data;
    const updated = await prisma.schedule.update({
      where: { id },
      data: {
        ...restUpdate,
        ...(dailyRules !== undefined
          ? {
              dailyRules:
                dailyRules && Object.keys(dailyRules).length > 0
                  ? (dailyRules as Prisma.InputJsonValue)
                  : Prisma.JsonNull,
            }
          : {}),
        ...(effectiveIsSplit
          ? {}
          : {
              entryHour2: null,
              entryMinute2: null,
              exitHour2: null,
              exitMinute2: null,
              toleranceMinutes2: null,
            }),
        crossesMidnight,
      },
    });

    await logAuditEvent({
      organizationId: session.user.organizationId,
      userId: session.user.id,
      action: "ENTITY_UPDATED",
      entityType: "SCHEDULE",
      entityId: updated.id,
      oldData: {
        name: existing.name,
        entryHour: existing.entryHour,
        entryMinute: existing.entryMinute,
        exitHour: existing.exitHour,
        exitMinute: existing.exitMinute,
        isActive: existing.isActive,
      },
      newData: {
        name: updated.name,
        entryHour: updated.entryHour,
        entryMinute: updated.entryMinute,
        exitHour: updated.exitHour,
        exitMinute: updated.exitMinute,
        isActive: updated.isActive,
      },
      req,
    });

    return NextResponse.json({ schedule: updated });
  } catch (error: any) {
    console.error("Error al actualizar horario:", error);
    return NextResponse.json({ error: "Error al actualizar horario" }, { status: 500 });
  }
}

// DELETE /api/schedules/[id]
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const role = (session.user as any).role;
  const supervisorLocationId = (session.user as any).locationId as string | undefined;
  if (!["ADMIN", "SUPER_ADMIN", "SUPERVISOR"].includes(role)) {
    return NextResponse.json({ error: "No tienes permiso para desactivar horarios" }, { status: 403 });
  }

  const { id } = await params;

  try {
    const existing = await prisma.schedule.findFirst({
      where: {
        id,
        organizationId: session.user.organizationId,
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Horario no encontrado" }, { status: 404 });
    }

    if (role === "SUPERVISOR" && supervisorLocationId && existing.locationId !== supervisorLocationId) {
      return NextResponse.json(
        { error: "No tienes permiso para desactivar horarios globales o de otra sede" },
        { status: 403 }
      );
    }

    const effectiveNow = getLocalTodayDate(new Date(), DEFAULT_TIMEZONE);

    // Soft-delete + cerrar asignaciones vigentes y overrides futuros
    const schedule = await prisma.$transaction(async (tx) => {
      const deactivated = await tx.schedule.update({
        where: { id },
        data: { isActive: false },
      });

      await tx.userSchedule.updateMany({
        where: {
          scheduleId: id,
          OR: [{ validUntil: null }, { validUntil: { gt: effectiveNow } }],
        },
        data: { validUntil: effectiveNow },
      });

      await tx.shiftOverride.deleteMany({
        where: {
          scheduleId: id,
          date: { gte: effectiveNow },
        },
      });

      return deactivated;
    });

    await logAuditEvent({
      organizationId: session.user.organizationId,
      userId: session.user.id,
      action: "ENTITY_DELETED",
      entityType: "SCHEDULE",
      entityId: schedule.id,
      oldData: { name: existing.name, isActive: existing.isActive },
      newData: { name: schedule.name, isActive: schedule.isActive },
      req,
    });

    return NextResponse.json({ message: "Horario desactivado correctamente", schedule });
  } catch (error: any) {
    console.error("Error al desactivar horario:", error);
    return NextResponse.json({ error: "Error al desactivar horario" }, { status: 500 });
  }
}
