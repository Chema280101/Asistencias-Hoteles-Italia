import { auth } from "@/auth";
import { prisma, AuditAction } from "@asistencias/db";
import { NextResponse } from "next/server";
import { z } from "zod";
import { logAuditEvent } from "@/lib/audit";
import { scheduleSedeNotification } from "@/lib/qstash";

const OverrideSchema = z.object({
  scheduleId: z.string().uuid("El horario es obligatorio"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha debe tener formato YYYY-MM-DD"),
  locationId: z.string().uuid().optional().nullable(),
});

// POST /api/users/[id]/override
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const role = (session.user as any)?.role;
  if (!["ADMIN", "SUPER_ADMIN", "SUPERVISOR"].includes(role)) {
    return NextResponse.json({ error: "Permisos insuficientes" }, { status: 403 });
  }

  const { id: userId } = await params;

  try {
    const body = await req.json();
    const parsed = OverrideSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Datos inválidos", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { scheduleId, date: dateString } = parsed.data;
    const overrideDate = new Date(`${dateString}T00:00:00.000Z`);
    if (Number.isNaN(overrideDate.getTime())) {
      return NextResponse.json({ error: "Fecha inválida" }, { status: 400 });
    }

    const supervisorLocationId = (session.user as any)?.locationId as string | undefined;

    // Multi-tenant: Verificar usuario
    const user = await prisma.user.findFirst({
      where: {
        id: userId,
        organizationId: session.user.organizationId,
        isActive: true,
        ...(role === "SUPERVISOR" && supervisorLocationId ? { locationId: supervisorLocationId } : {}),
      },
    });

    if (!user) {
      return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
    }

    // Verificar el horario seleccionado y traer la sede
    const schedule = await prisma.schedule.findFirst({
      where: {
        id: scheduleId,
        organizationId: session.user.organizationId,
      },
      include: {
        location: true,
      },
    });

    if (!schedule) {
      return NextResponse.json({ error: "Horario no encontrado" }, { status: 404 });
    }

    // Crear o actualizar la excepción (limpiar isDayOff: false por si antes era día libre)
    const override = await prisma.shiftOverride.upsert({
      where: {
        userId_date: {
          userId,
          date: overrideDate,
        },
      },
      create: {
        userId,
        scheduleId,
        date: overrideDate,
        isDayOff: false,
      },
      update: {
        scheduleId,
        isDayOff: false,
      },
      include: {
        schedule: {
          include: { location: true },
        },
      },
    });

    const explicitLocationId = parsed.data.locationId;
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

    // Auditar
    await logAuditEvent({
      organizationId: session.user.organizationId,
      userId: session.user.id,
      action: AuditAction.USER_UPDATED, 
      entityType: "USER",
      entityId: userId,
      oldData: null,
      newData: {
        overrideDate: overrideDate.toISOString(),
        scheduleId,
        locationId: targetLocation?.id || schedule.locationId || null,
        locationName: sedeName,
        actionBy: session.user.email,
      },
      req,
    });

    // Programar la notificación con QStash (mediodía UTC evita retroceso de día en UTC-5)
    const shiftDate = new Date(`${dateString}T12:00:00.000Z`); 

    try {
      await scheduleSedeNotification(
        userId,
        sedeName,
        schedule.entryHour,
        schedule.entryMinute,
        shiftDate,
        30 // minutos antes
      );
    } catch (err) {
      console.error("No se pudo programar QStash (¿Tokens configurados?):", err);
    }

    return NextResponse.json({ 
      success: true, 
      override, 
      sedeName,
      message: `Excepción registrada para la sede ${sedeName} y alerta programada.` 
    });
  } catch (error: any) {
    console.error("Error al guardar override:", error);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}
