import { auth } from "@/auth";
import { prisma, AuditAction } from "@asistencias/db";
import { NextResponse } from "next/server";
import { z } from "zod";
import { logAuditEvent } from "@/lib/audit";
import { scheduleSedeNotification } from "@/lib/qstash";

const BulkOverrideSchema = z.object({
  userIds: z.array(z.string().uuid("ID de usuario inválido")).min(1, "Selecciona al menos un usuario"),
  scheduleId: z.string().uuid("El horario es obligatorio"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha debe tener formato YYYY-MM-DD"),
  locationId: z.string().uuid().optional().nullable(),
});

// POST /api/users/bulk/override
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const role = (session.user as any)?.role;
  if (!["ADMIN", "SUPER_ADMIN", "SUPERVISOR"].includes(role)) {
    return NextResponse.json({ error: "Permisos insuficientes" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = BulkOverrideSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Datos inválidos", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { userIds, scheduleId, date: dateString, locationId: explicitLocationId } = parsed.data;
    const overrideDate = new Date(`${dateString}T00:00:00.000Z`);
    if (Number.isNaN(overrideDate.getTime())) {
      return NextResponse.json({ error: "Fecha inválida" }, { status: 400 });
    }

    const supervisorLocationId = (session.user as any)?.locationId as string | undefined;

    // Verificar el horario seleccionado y traer la sede
    const schedule = await prisma.schedule.findFirst({
      where: {
        id: scheduleId,
        organizationId: session.user.organizationId,
        isActive: true,
      },
      include: {
        location: true,
      },
    });

    if (!schedule) {
      return NextResponse.json({ error: "Horario no encontrado" }, { status: 404 });
    }

    // Verificar que los usuarios pertenezcan a la organización (y sede si es supervisor)
    const users = await prisma.user.findMany({
      where: {
        id: { in: userIds },
        organizationId: session.user.organizationId,
        isActive: true,
        ...(role === "SUPERVISOR" && supervisorLocationId ? { locationId: supervisorLocationId } : {}),
      },
    });

    if (users.length === 0) {
      return NextResponse.json({ error: "No se encontraron usuarios válidos" }, { status: 404 });
    }

    let targetLocation = schedule.location;
    if (explicitLocationId) {
      const foundLocation = await prisma.location.findFirst({
        where: {
          id: explicitLocationId,
          organizationId: session.user.organizationId,
        },
      });
      if (foundLocation) {
        targetLocation = foundLocation;
      }
    }

    const sedeName = targetLocation?.name || schedule.location?.name || "tu sede asignada";

    // Upsert exceptions in a transaction (sin logAuditEvent dentro para evitar logs huérfanos en rollback)
    await prisma.$transaction(async (tx) => {
      for (const user of users) {
        await tx.shiftOverride.upsert({
          where: {
            userId_date: {
              userId: user.id,
              date: overrideDate,
            },
          },
          create: {
            userId: user.id,
            scheduleId,
            date: overrideDate,
            isDayOff: false,
          },
          update: {
            scheduleId,
            isDayOff: false,
          },
        });
      }
    });

    // Registrar auditoría fuera de la transacción tras commit exitoso
    await Promise.allSettled(
      users.map((user) =>
        logAuditEvent({
          organizationId: session.user.organizationId || user.organizationId,
          userId: session.user.id,
          action: AuditAction.USER_UPDATED,
          entityType: "USER",
          entityId: user.id,
          oldData: null,
          newData: {
            overrideDate: overrideDate.toISOString(),
            scheduleId,
            locationId: targetLocation?.id || schedule.locationId || null,
            locationName: sedeName,
            actionBy: session.user.email,
            isBulk: true,
          },
          req,
        })
      )
    );

    // Programar notificaciones (fuera de la transacción para evitar delays en DB)
    const shiftDate = new Date(`${dateString}T12:00:00.000Z`);

    await Promise.allSettled(
      users.map((user) =>
        scheduleSedeNotification(
          user.id,
          sedeName,
          schedule.entryHour,
          schedule.entryMinute,
          shiftDate,
          30
        ).catch((err) => {
          console.error(`No se pudo programar QStash para el usuario ${user.id}:`, err);
        })
      )
    );

    return NextResponse.json({ 
      success: true, 
      count: users.length,
      message: `Excepción registrada masivamente para ${users.length} colaborador${users.length > 1 ? 'es' : ''}.` 
    });
  } catch (error: any) {
    console.error("Error al guardar bulk override:", error);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}
