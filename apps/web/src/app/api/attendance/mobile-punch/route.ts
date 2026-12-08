import { auth } from "@/auth";
import { logAuditEvent } from "@/lib/audit";
import {
  computeOvertime,
  DEFAULT_TIMEZONE,
  formatLocalTime,
  getLocalDateString,
  getLocalTimeParts,
  getLocalTodayDate,
} from "@/lib/dateUtils";
import { evaluateGeofence } from "@/lib/geoUtils";
import { dispatchAttendanceWebhook } from "@/lib/integrations";
import { generateMicroInteraction } from "@/lib/microInteractions";
import { notifySupervisorsInOrg, notifyUserWithPush } from "@/lib/notifications";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  computeEntryDelayMinutes,
  computeSecondShiftDelayMinutes,
  fetchEffectiveScheduleForUserDate,
  isOvernightSchedule,
} from "@/lib/scheduleResolver";
import { offloadDataUrlIfConfigured } from "@/lib/storage";
import { checkToleranceWeeklyLimit } from "@/lib/toleranceChecker";
import { sendPushToSupervisors } from "@/lib/webPush";
import { AttendanceStatus, AuditAction, prisma, PunchMethod } from "@asistencias/db";
import { differenceInMinutes } from "date-fns";
import { NextResponse } from "next/server";
import { z } from "zod";

const MobilePunchSchema = z.object({
  deviceId: z.string().min(6, "Identificador de dispositivo inválido").max(128),
  deviceLabel: z.string().max(120).optional().nullable(),
  bindDevice: z.boolean().optional().default(false),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  accuracyMeters: z.number().min(0).max(50_000).optional().nullable(),
  mode: z.enum(["AUTO", "ENTRY", "EXIT"]).default("AUTO"),
  verificationPhotoUrl: z.string().optional().nullable(),
});

type PunchType = "ENTRY" | "EXIT" | "ALREADY_REGISTERED";

function resolveToleranceMinutes(scheduleTolerance: number | null | undefined, orgSettings: unknown): number {
  if (typeof scheduleTolerance === "number" && Number.isFinite(scheduleTolerance)) {
    return scheduleTolerance;
  }
  if (orgSettings && typeof orgSettings === "object") {
    const s = orgSettings as Record<string, unknown>;
    if (typeof s.tolerance_minutes === "number" && Number.isFinite(s.tolerance_minutes)) {
      return Math.max(0, s.tolerance_minutes);
    }
  }
  return 0;
}

function mergeApprovalReason(existing: string | null | undefined, nextReasons: string[]): string | null {
  if (nextReasons.length === 0) return existing ?? null;
  const joined = nextReasons.join(" | ");
  if (!existing) return joined;
  return existing.includes(joined) ? existing : `${existing} | ${joined}`;
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id || !session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const rateLimit = await checkRateLimit({
    key: `mobile-punch:${session.user.id}`,
    limit: 15,
    windowSeconds: 60,
  });
  if (!rateLimit.success) {
    return NextResponse.json(
      { error: "Demasiados intentos de marcación. Espera un momento." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = MobilePunchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Datos inválidos", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const {
      deviceId,
      deviceLabel,
      bindDevice,
      latitude,
      longitude,
      accuracyMeters,
      mode,
      verificationPhotoUrl,
    } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      include: {
        organization: { select: { id: true, name: true, slug: true, settings: true } },
        location: true,
      },
    });

    if (!user || !user.isActive) {
      return NextResponse.json({ error: "Usuario no encontrado o inactivo" }, { status: 403 });
    }

    if (!user.location) {
      return NextResponse.json(
        { error: "No tienes una sede asignada para marcar asistencia." },
        { status: 400 }
      );
    }

    const now = new Date();
    const location = user.location;
    const timezone = location.timezone || DEFAULT_TIMEZONE;

    // 1. Regla A: Device Binding
    const contingencyReasons: string[] = [];
    let deviceJustBound = false;

    if (!user.trustedDeviceId) {
      if (!bindDevice) {
        return NextResponse.json(
          {
            code: "DEVICE_BIND_REQUIRED",
            error: "Debes vincular este teléfono como tu dispositivo único de marcación.",
          },
          { status: 409 }
        );
      }
      await prisma.user.update({
        where: { id: user.id },
        data: {
          trustedDeviceId: deviceId,
          trustedDeviceLabel: deviceLabel || "Dispositivo móvil",
          deviceBoundAt: now,
        },
      });
      deviceJustBound = true;
    } else if (user.trustedDeviceId !== deviceId) {
      contingencyReasons.push("Dispositivo no vinculado");
    }

    // 2. Regla C: Detección de mismo teléfono usado por múltiples cuentas (últimas 12 horas)
    const twelveHoursAgo = new Date(now.getTime() - 12 * 60 * 60 * 1000);
    const otherAccountPunch = await prisma.attendance.findFirst({
      where: {
        deviceId,
        userId: { not: user.id },
        updatedAt: { gte: twelveHoursAgo },
      },
      include: {
        user: { select: { firstName: true, lastName: true } },
      },
      orderBy: { updatedAt: "desc" },
    });

    if (otherAccountPunch) {
      contingencyReasons.push(
        `Mismo dispositivo usado por ${otherAccountPunch.user.firstName} ${otherAccountPunch.user.lastName}`
      );
    }

    // 3. Validación de Geocerca
    const geo = evaluateGeofence({
      userLat: latitude,
      userLng: longitude,
      accuracyMeters,
      locationLat: location.latitude,
      locationLng: location.longitude,
      radiusMeters: location.geofenceRadiusMeters,
    });

    if (geo.reason) {
      contingencyReasons.push(geo.reason);
    }

    const isContingency = contingencyReasons.length > 0;

    // 4. Exigir selfie en vivo si hay cualquier condición de contingencia
    if (isContingency && !verificationPhotoUrl) {
      return NextResponse.json(
        {
          code: "CONTINGENCY_SELFIE_REQUIRED",
          reasons: contingencyReasons,
          distanceMeters: geo.distanceMeters,
          error: "Marcación en modo contingencia: se requiere una selfie en vivo para continuar.",
        },
        { status: 422 }
      );
    }

    // 5. Resolver fecha de turno y horario efectivo
    const todayStr = getLocalDateString(now, timezone);
    const today = getLocalTodayDate(now, timezone);

    const openYesterday = await prisma.attendance.findFirst({
      where: {
        userId: user.id,
        date: { lt: today },
        entryTime: { not: null },
        exitTime: null,
      },
      orderBy: { date: "desc" },
    });

    let targetShiftDate = today;
    let targetShiftDateStr = todayStr;
    let existingAttendance = await prisma.attendance.findUnique({
      where: { userId_date: { userId: user.id, date: today } },
    });

    if (openYesterday) {
      const prevStr = openYesterday.date.toISOString().slice(0, 10);
      const resolvedPrev = await fetchEffectiveScheduleForUserDate(user.id, openYesterday.date, prevStr);
      if (resolvedPrev.schedule && isOvernightSchedule(resolvedPrev.schedule)) {
        const hoursSinceEntry = differenceInMinutes(now, openYesterday.entryTime!) / 60;
        if (hoursSinceEntry <= 18) {
          targetShiftDate = openYesterday.date;
          targetShiftDateStr = prevStr;
          existingAttendance = openYesterday;
        }
      }
    }

    const resolvedSchedule = await fetchEffectiveScheduleForUserDate(
      user.id,
      targetShiftDate,
      targetShiftDateStr
    );

    if (resolvedSchedule.isDayOff && resolvedSchedule.isOverride && !existingAttendance?.entryTime) {
      return NextResponse.json(
        { error: "Hoy es tu día libre programado. No requieres registrar asistencia." },
        { status: 400 }
      );
    }

    const schedule = resolvedSchedule.schedule;
    const localTimeFormatted = formatLocalTime(now, "HH:mm", timezone);
    const localParts = getLocalTimeParts(now, timezone);
    const actualTotalMinutes = localParts.hour * 60 + localParts.minute;

    let storedPhotoUrl: string | null = null;
    if (verificationPhotoUrl) {
      storedPhotoUrl =
        (await offloadDataUrlIfConfigured(
          verificationPhotoUrl,
          user.organizationId,
          "kiosk-photos"
        )) ?? null;
    }

    const approvalReason = mergeApprovalReason(existingAttendance?.approvalReason, contingencyReasons);
    const requiresApproval = isContingency || Boolean(existingAttendance?.requiresManagerApproval);
    const changedBy = isContingency ? "MOBILE_CONTINGENCY" : "MOBILE_GPS";

    let attendance = existingAttendance;
    let punchType: PunchType = "ENTRY";
    let message = "";

    const isSplit = Boolean(schedule?.isSplit && schedule.entryHour2 !== null && schedule.exitHour2 !== null);
    const hasEntry1 = Boolean(existingAttendance?.entryTime);
    const hasExit1 = Boolean(existingAttendance?.exitTime);
    const hasEntry2 = Boolean(existingAttendance?.entryTime2);
    const hasExit2 = Boolean(existingAttendance?.exitTime2);

    const shouldDoEntry =
      !hasEntry1 || (isSplit && hasExit1 && !hasEntry2 && mode !== "EXIT");

    if (mode === "EXIT" && !hasEntry1) {
      return NextResponse.json(
        { error: "No has registrado tu entrada todavía." },
        { status: 400 }
      );
    }

    if (hasEntry1 && ((!isSplit && hasExit1) || (isSplit && hasExit2))) {
      punchType = "ALREADY_REGISTERED";
      message = `Ya completaste tus marcaciones de hoy (${localTimeFormatted}).`;
      return NextResponse.json({
        success: true,
        punchType,
        message,
        attendance: existingAttendance,
        deviceJustBound,
        requiresManagerApproval: existingAttendance?.requiresManagerApproval ?? false,
        contingencyReasons,
        distanceMeters: geo.distanceMeters,
      });
    }

    if (shouldDoEntry && !hasEntry1) {
      // ENTRADA TRAMO 1
      let isLate = false;
      let diffLate = 0;
      let usedTol = false;
      let excTol = false;

      if (schedule) {
        const scheduledMinutes = schedule.entryHour * 60 + schedule.entryMinute;
        const tolerance = resolveToleranceMinutes(schedule.toleranceMinutes, user.organization?.settings);
        const delayMinutes = computeEntryDelayMinutes(
          now,
          targetShiftDateStr,
          schedule.entryHour,
          schedule.entryMinute,
          timezone
        );
        const checkResult = await checkToleranceWeeklyLimit(
          user.id,
          user.organization?.settings,
          targetShiftDate,
          scheduledMinutes + delayMinutes,
          scheduledMinutes,
          tolerance
        );
        isLate = checkResult.isLate;
        diffLate = checkResult.diffLate;
        usedTol = checkResult.usedTolerance;
        excTol = checkResult.exceededTolerance;

        if (checkResult.isLastTolerance && !excTol) {
          await notifyUserWithPush({
            userId: user.id,
            type: "LLEGADA_TARDE",
            title: "Última tolerancia semanal usada",
            body: "Usaste tu última tolerancia semanal disponible; el próximo ingreso fuera de hora será tardanza.",
            url: "/app",
            tag: `tolerance-warn-${user.id}`,
            data: { category: "TOLERANCE_WARNING" },
          });
        }
      }

      const status = isLate ? AttendanceStatus.TARDE : AttendanceStatus.PRESENTE;
      const lateMinutes = diffLate > 0 ? diffLate : null;
      const geoNote = geo.distanceMeters != null ? `[GPS ${geo.distanceMeters}m]` : "[GPS]";
      const notes = isContingency
        ? `${geoNote} [CONTINGENCIA_MOVIL] ${contingencyReasons.join(" | ")}`
        : `${geoNote} Marcación móvil verificada`;

      attendance = await prisma.attendance.upsert({
        where: { userId_date: { userId: user.id, date: targetShiftDate } },
        update: {
          entryTime: now,
          entryMethod: PunchMethod.MOBILE_GPS,
          status,
          lateMinutes,
          usedTolerance: usedTol,
          exceededTolerance: excTol,
          locationId: location.id,
          ...(user.departmentId ? { departmentId: user.departmentId } : {}),
          deviceId,
          entryLat: latitude ?? null,
          entryLng: longitude ?? null,
          entryAccuracyMeters: accuracyMeters ?? null,
          entryDistanceMeters: geo.distanceMeters,
          requiresManagerApproval: requiresApproval,
          approvalReason,
          ...(storedPhotoUrl ? { verificationPhotoUrl: storedPhotoUrl } : {}),
          notes,
          statusChangedBy: changedBy,
          statusChangedAt: now,
        },
        create: {
          userId: user.id,
          locationId: location.id,
          departmentId: user.departmentId ?? null,
          date: targetShiftDate,
          entryTime: now,
          entryMethod: PunchMethod.MOBILE_GPS,
          status,
          lateMinutes,
          usedTolerance: usedTol,
          exceededTolerance: excTol,
          deviceId,
          entryLat: latitude ?? null,
          entryLng: longitude ?? null,
          entryAccuracyMeters: accuracyMeters ?? null,
          entryDistanceMeters: geo.distanceMeters,
          requiresManagerApproval: requiresApproval,
          approvalReason,
          verificationPhotoUrl: storedPhotoUrl,
          notes,
          statusChangedBy: changedBy,
          statusChangedAt: now,
        },
      });

      punchType = "ENTRY";
      message = isLate
        ? `Entrada registrada con tardanza (+${diffLate} min) a las ${localTimeFormatted}.`
        : `¡Bienvenido(a), ${user.firstName}! Entrada registrada a las ${localTimeFormatted}.`;
    } else if (isSplit && hasExit1 && !hasEntry2) {
      // ENTRADA TRAMO 2
      let delay2 = 0;
      if (schedule && schedule.entryHour2 !== null) {
        const tolerance2 = schedule.toleranceMinutes2 ?? schedule.toleranceMinutes ?? 0;
        const rawDelay2 = computeSecondShiftDelayMinutes(
          now,
          targetShiftDateStr,
          schedule,
          timezone
        );
        delay2 = rawDelay2 > tolerance2 ? rawDelay2 : 0;
      }

      const nextStatus =
        delay2 > 0 && existingAttendance?.status === AttendanceStatus.PRESENTE
          ? AttendanceStatus.TARDE
          : existingAttendance?.status ?? AttendanceStatus.PRESENTE;

      attendance = await prisma.attendance.update({
        where: { id: existingAttendance!.id },
        data: {
          entryTime2: now,
          status: nextStatus,
          lateMinutes2: delay2 > 0 ? delay2 : null,
          deviceId,
          requiresManagerApproval: requiresApproval,
          approvalReason,
          ...(storedPhotoUrl ? { verificationPhotoUrl: storedPhotoUrl } : {}),
          statusChangedBy: changedBy,
          statusChangedAt: now,
        },
      });
      punchType = "ENTRY";
      message = `Retorno Tramo 2 registrado a las ${localTimeFormatted}.`;
    } else if (isSplit && hasEntry2 && !hasExit2) {
      // SALIDA TRAMO 2
      const mins1 = existingAttendance?.entryTime && existingAttendance?.exitTime
        ? Math.max(0, differenceInMinutes(existingAttendance.exitTime, existingAttendance.entryTime))
        : 0;
      const mins2 = Math.max(0, differenceInMinutes(now, existingAttendance!.entryTime2!));
      const workedMinutes = mins1 + mins2;
      const overtime = schedule
        ? computeOvertime(now, schedule, timezone, 15, existingAttendance!.entryTime!, targetShiftDateStr)
        : { overtimeMinutes: 0, overtimeStatus: "NONE" as const };

      attendance = await prisma.attendance.update({
        where: { id: existingAttendance!.id },
        data: {
          exitTime2: now,
          exitMethod: PunchMethod.MOBILE_GPS,
          workedMinutes,
          overtimeMinutes: overtime.overtimeMinutes,
          overtimeStatus: overtime.overtimeStatus,
          deviceId,
          exitLat: latitude ?? null,
          exitLng: longitude ?? null,
          exitAccuracyMeters: accuracyMeters ?? null,
          exitDistanceMeters: geo.distanceMeters,
          requiresManagerApproval: requiresApproval,
          approvalReason,
          ...(storedPhotoUrl ? { verificationPhotoUrl: storedPhotoUrl } : {}),
          statusChangedBy: changedBy,
          statusChangedAt: now,
        },
      });
      punchType = "EXIT";
      message = `Salida final registrada a las ${localTimeFormatted}.`;
    } else {
      // SALIDA TRAMO 1 (turno continuo o salida parcial de turno partido)
      const entryDate = existingAttendance!.entryTime!;
      const workedMinutes = Math.max(0, differenceInMinutes(now, entryDate));
      const overtime =
        !isSplit && schedule
          ? computeOvertime(now, schedule, timezone, 15, entryDate, targetShiftDateStr)
          : { overtimeMinutes: 0, overtimeStatus: "NONE" as const };

      attendance = await prisma.attendance.update({
        where: { id: existingAttendance!.id },
        data: {
          exitTime: now,
          exitMethod: PunchMethod.MOBILE_GPS,
          workedMinutes,
          overtimeMinutes: overtime.overtimeMinutes,
          overtimeStatus: overtime.overtimeStatus,
          deviceId,
          exitLat: latitude ?? null,
          exitLng: longitude ?? null,
          exitAccuracyMeters: accuracyMeters ?? null,
          exitDistanceMeters: geo.distanceMeters,
          requiresManagerApproval: requiresApproval,
          approvalReason,
          ...(storedPhotoUrl ? { verificationPhotoUrl: storedPhotoUrl } : {}),
          statusChangedBy: changedBy,
          statusChangedAt: now,
        },
      });
      punchType = "EXIT";
      message = isSplit
        ? `Salida Tramo 1 registrada a las ${localTimeFormatted}.`
        : `¡Hasta luego, ${user.firstName}! Salida registrada a las ${localTimeFormatted}.`;
    }

    if (isContingency) {
      message += " (Pendiente de aprobación del supervisor)";
      const title = otherAccountPunch
        ? "Alerta Antifraude: Mismo dispositivo"
        : "Marcación móvil en contingencia";
      const bodyText = `${user.firstName} ${user.lastName} marcó en ${location.name}: ${contingencyReasons.join(" | ")}.`;

      await notifySupervisorsInOrg({
        organizationId: user.organizationId,
        locationId: location.id,
        type: "CAMBIO_SEDE_HORARIO",
        title,
        body: bodyText,
        url: "/asistencias",
        tag: `mobile-contingency-${attendance!.id}`,
        data: {
          category: "MOBILE_CONTINGENCY",
          attendanceId: attendance!.id,
          userId: user.id,
          reasons: contingencyReasons,
        },
      });

      void sendPushToSupervisors(
        user.organizationId,
        {
          title,
          body: bodyText,
          url: "/asistencias",
          tag: `mobile-contingency-${attendance!.id}`,
        },
        location.id
      );
    }

    await logAuditEvent({
      organizationId: user.organizationId,
      userId: user.id,
      action: AuditAction.ATTENDANCE_SCANNED,
      entityType: "ATTENDANCE",
      entityId: attendance!.id,
      newData: {
        punchType,
        method: "MOBILE_GPS",
        deviceId,
        deviceJustBound,
        distanceMeters: geo.distanceMeters,
        accuracyMeters: accuracyMeters ?? null,
        isContingency,
        contingencyReasons,
        localTime: localTimeFormatted,
        actualTotalMinutes,
      },
      req,
    });

    void dispatchAttendanceWebhook(user.organizationId, {
      eventId: `${attendance!.id}-${punchType}-${now.getTime()}`,
      eventType: "ATTENDANCE_SCAN",
      organizationSlug: user.organization?.slug || "",
      attendanceId: attendance!.id,
      scanType: punchType,
      date: targetShiftDateStr,
      status: attendance!.status,
      entryTime: attendance!.entryTime?.toISOString() ?? null,
      exitTime: attendance!.exitTime?.toISOString() ?? null,
      entryTime2: attendance!.entryTime2?.toISOString() ?? null,
      exitTime2: attendance!.exitTime2?.toISOString() ?? null,
      lateMinutes: attendance!.lateMinutes ?? null,
      workedMinutes: attendance!.workedMinutes ?? null,
      overtimeMinutes: attendance!.overtimeMinutes ?? null,
      method: "MOBILE_GPS",
      locationName: location.name,
      user: {
        id: user.id,
        documentId: user.documentId,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
      },
    });

    const microInteraction = await generateMicroInteraction({
      user,
      attendance: attendance!,
      scanType: punchType,
      status: attendance!.status,
      lateMinutes: attendance!.lateMinutes,
      organizationName: user.organization?.name || "Presenxa",
      timezone,
      now,
      isSplit,
    }).catch(() => null);

    return NextResponse.json({
      success: true,
      punchType,
      message,
      attendance,
      deviceJustBound,
      requiresManagerApproval: attendance!.requiresManagerApproval,
      contingencyReasons,
      distanceMeters: geo.distanceMeters,
      microInteraction,
    });
  } catch (error) {
    console.error("Error en marcación móvil:", error);
    return NextResponse.json(
      { error: "Error interno al registrar marcación móvil" },
      { status: 500 }
    );
  }
}
