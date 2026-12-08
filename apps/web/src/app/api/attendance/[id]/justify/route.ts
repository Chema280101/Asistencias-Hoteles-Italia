import crypto from "node:crypto";
import { auth } from "@/auth";
import { prisma, AttendanceStatus, AuditAction } from "@asistencias/db";
import { NextResponse } from "next/server";
import { z } from "zod";
import { differenceInMinutes } from "date-fns";
import { logAuditEvent } from "@/lib/audit";
import { DEFAULT_TIMEZONE } from "@/lib/dateUtils";
import { dispatchWebhookEvent } from "@/lib/integrations";
import { parseShiftTimeWithOvernight } from "@/lib/scheduleResolver";
import { offloadDataUrlIfConfigured } from "@/lib/storage";

const JustifySchema = z.object({
  reason: z.string().min(1, "El motivo de la justificación es obligatorio"),
  category: z.string().optional().nullable(),
  categoryLabel: z.string().optional().nullable(),
  exitTime: z.string().optional().nullable(),
  attachmentUrl: z.string().optional().nullable(),
  status: z
    .enum([AttendanceStatus.JUSTIFICADO, AttendanceStatus.PERMISO])
    .default(AttendanceStatus.JUSTIFICADO),
});

// POST /api/attendance/[id]/justify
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
    return NextResponse.json({ error: "Permisos insuficientes para justificar asistencias" }, { status: 403 });
  }

  const { id } = await params;

  try {
    const body = await req.json();
    const parsed = JustifySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Datos inválidos", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const supervisorLocationId = (session.user as any)?.locationId as string | undefined;
    const { reason, status, categoryLabel, exitTime, attachmentUrl } = parsed.data;

    const existing = await prisma.attendance.findFirst({
      where: {
        id,
        user: { organizationId: session.user.organizationId },
        ...(role === "SUPERVISOR" && supervisorLocationId ? { locationId: supervisorLocationId } : {}),
      },
      include: {
        user: {
          select: { id: true, documentId: true, firstName: true, lastName: true, email: true },
        },
        location: {
          select: {
            timezone: true,
            organization: { select: { settings: true } },
          },
        },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Registro de asistencia no encontrado" },
        { status: 404 }
      );
    }

    // Evitar anidamiento recursivo si ya existía una justificación previa
    let basePreviousNotes = existing.notes || "";
    if (basePreviousNotes.startsWith("[JUSTIFICACIÓN")) {
      const prevMatch = basePreviousNotes.match(/\(Notas previas:\s*([\s\S]*?)\)$/);
      basePreviousNotes = prevMatch ? prevMatch[1].trim() : "";
    }

    const catLabel = categoryLabel?.trim();
    const notePrefix = catLabel ? `[JUSTIFICACIÓN - Tipo: ${catLabel}]: ` : `[JUSTIFICACIÓN]: `;
    const updatedNotes = `${notePrefix}${reason}${
      basePreviousNotes ? `\n(Notas previas: ${basePreviousNotes})` : ""
    }`;

    const resolvedAttachmentUrl =
      attachmentUrl !== undefined
        ? await offloadDataUrlIfConfigured(
            attachmentUrl,
            session.user.organizationId,
            "justifications"
          )
        : undefined;

    const updateData: any = {
      status,
      notes: updatedNotes,
      statusChangedAt: new Date(),
      statusChangedBy: session.user.name || session.user.email || "ADMIN",
      ...(resolvedAttachmentUrl !== undefined
        ? { attachmentUrl: resolvedAttachmentUrl || null }
        : {}),
    };

    // Si se envía regularización de hora de salida (útil para INCOMPLETO / sin salida)
    if (exitTime) {
      const orgSettings =
        existing.location?.organization?.settings &&
        typeof existing.location.organization.settings === "object"
          ? (existing.location.organization.settings as Record<string, unknown>)
          : {};
      const timezone =
        existing.location?.timezone ||
        (typeof orgSettings.timezone === "string" ? orgSettings.timezone : null) ||
        DEFAULT_TIMEZONE;
      const parsedExit = parseShiftTimeWithOvernight(
        exitTime,
        existing.date,
        existing.entryTime,
        timezone
      );
      if (parsedExit) {
        if (!existing.originalExitTime && existing.exitTime) {
          updateData.originalExitTime = existing.exitTime;
        }
        updateData.isManualEdited = true;
        updateData.exitTime = parsedExit;
        let calcMinutes = 0;
        if (existing.entryTime) {
          calcMinutes += Math.max(0, differenceInMinutes(parsedExit, existing.entryTime));
        }
        if (existing.entryTime2 && existing.exitTime2) {
          calcMinutes += Math.max(0, differenceInMinutes(existing.exitTime2, existing.entryTime2));
        }
        if (existing.entryTime) {
          updateData.workedMinutes = calcMinutes;
        }
      }
    }

    const updated = await prisma.attendance.update({
      where: { id },
      data: updateData,
      include: {
        user: {
          select: { id: true, documentId: true, firstName: true, lastName: true, email: true },
        },
      },
    });

    try {
      await logAuditEvent({
        organizationId: session.user.organizationId,
        userId: session.user.id || null,
        action: AuditAction.ATTENDANCE_JUSTIFIED,
        entityType: "ATTENDANCE",
        entityId: id,
        oldData: {
          status: existing.status,
        },
        newData: {
          status,
          categoryLabel: catLabel || null,
          regularizedExitTime: exitTime || null,
          reason,
        },
        req,
      });
    } catch (auditErr) {
      console.warn("No se pudo registrar log de auditoría:", auditErr);
    }

    void dispatchWebhookEvent(session.user.organizationId, {
      eventId: `evt_${crypto.randomUUID()}`,
      eventType: "ATTENDANCE_STATUS_CHANGED",
      organizationSlug: "",
      attendanceId: updated.id,
      date: updated.date.toISOString().slice(0, 10),
      previousStatus: existing.status,
      newStatus: updated.status,
      notes: updated.notes,
      user: updated.user,
    });

    return NextResponse.json({
      message: "Asistencia justificada correctamente",
      attendance: updated,
    });
  } catch (error: any) {
    console.error("Error al justificar asistencia:", error);
    return NextResponse.json(
      { error: "Error al justificar asistencia" },
      { status: 500 }
    );
  }
}
