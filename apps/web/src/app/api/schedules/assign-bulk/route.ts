import { auth } from "@/auth";
import { logAuditEvent } from "@/lib/audit";
import { getLocalTodayDate, DEFAULT_TIMEZONE } from "@/lib/dateUtils";
import { prisma } from "@asistencias/db";
import { NextResponse } from "next/server";
import { z } from "zod";

const AssignBulkSchema = z.object({
  scheduleId: z.string().uuid(),
  userIds: z.array(z.string().uuid()).min(1, "Debe seleccionar al menos un colaborador"),
});

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const role = (session.user as any).role;
  const supervisorLocationId = (session.user as any).locationId as string | undefined;
  if (!["ADMIN", "SUPER_ADMIN", "SUPERVISOR"].includes(role)) {
    return NextResponse.json({ error: "No tienes permiso para asignar horarios" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = AssignBulkSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Datos inválidos", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { scheduleId, userIds } = parsed.data;

    // Verify schedule belongs to the organization
    const schedule = await prisma.schedule.findFirst({
      where: {
        id: scheduleId,
        organizationId: session.user.organizationId,
        isActive: true,
        ...(role === "SUPERVISOR" && supervisorLocationId
          ? { OR: [{ locationId: null }, { locationId: supervisorLocationId }] }
          : {}),
      },
    });

    if (!schedule) {
      return NextResponse.json({ error: "Horario no encontrado o inactivo" }, { status: 404 });
    }

    // Verify all users belong to the organization (and supervisor location if applicable)
    const validUsers = await prisma.user.findMany({
      where: {
        id: { in: userIds },
        organizationId: session.user.organizationId,
        isActive: true,
        ...(role === "SUPERVISOR" && supervisorLocationId ? { locationId: supervisorLocationId } : {}),
      },
      select: { id: true },
    });

    const validUserIds = validUsers.map((u) => u.id);

    if (validUserIds.length === 0) {
      return NextResponse.json({ error: "No se encontraron colaboradores válidos" }, { status: 400 });
    }

    const effectiveFrom = getLocalTodayDate(new Date(), DEFAULT_TIMEZONE);

    // Begin transaction to invalidate old schedules (including future validUntil) and create new ones
    await prisma.$transaction(async (tx) => {
      await tx.userSchedule.updateMany({
        where: {
          userId: { in: validUserIds },
          OR: [{ validUntil: null }, { validUntil: { gt: effectiveFrom } }],
        },
        data: {
          validUntil: effectiveFrom,
        },
      });

      await tx.userSchedule.createMany({
        data: validUserIds.map((userId) => ({
          userId,
          scheduleId,
          validFrom: effectiveFrom,
        })),
      });
    });

    await logAuditEvent({
      organizationId: session.user.organizationId,
      userId: session.user.id,
      action: "ENTITY_UPDATED",
      entityType: "SCHEDULE",
      entityId: schedule.id,
      newData: {
        scheduleName: schedule.name,
        assignedUsersCount: validUserIds.length,
        userIds: validUserIds,
      },
      req,
    });

    return NextResponse.json({
      success: true,
      message: `Horario asignado exitosamente a ${validUserIds.length} colaboradores`,
    });
  } catch (error: any) {
    console.error("Error al asignar masivamente:", error);
    return NextResponse.json(
      { error: "Error al asignar horarios a los colaboradores" },
      { status: 500 }
    );
  }
}
