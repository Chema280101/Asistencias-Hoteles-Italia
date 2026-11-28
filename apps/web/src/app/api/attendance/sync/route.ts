import { prisma, AttendanceStatus, AuditAction, Prisma } from "@asistencias/db";
import { NextResponse } from "next/server";
import { z } from "zod";
import { differenceInMinutes } from "date-fns";
import { checkRateLimit } from "@/lib/rateLimit";
import { isSignedQrPayload, verifySignedQrPayload } from "@/lib/qrCrypto";
import { logAuditEvent } from "@/lib/audit";
import {
  DEFAULT_TIMEZONE,
  getLocalTodayDate,
  formatLocalTime,
  computeOvertime,
} from "@/lib/dateUtils";
import {
  computeEntryDelayMinutes,
  computeSecondShiftDelayMinutes,
  fetchEffectiveScheduleForUserDate,
  isOvernightSchedule,
} from "@/lib/scheduleResolver";
import { checkToleranceWeeklyLimit } from "@/lib/toleranceChecker";

const SyncRecordSchema = z.object({
  id: z.string(),
  qrToken: z.string(),
  scannedAt: z.string().datetime(),
  mode: z.enum(["AUTO", "ENTRY", "EXIT"]).default("AUTO"),
});

const SyncSchema = z.object({
  records: z.array(SyncRecordSchema).max(50, "Máximo 50 registros por lote"),
});

type SyncRecordInput = z.infer<typeof SyncRecordSchema>;

interface SyncResultItem {
  id: string;
  success: boolean;
  error?: string;
  scanType?: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function buildOfflineUserWhere(
  organizationId: string,
  searchQrToken: string,
  cleanToken: string,
  isUuid: boolean,
  verifiedUserId?: string
): Prisma.UserWhereInput {
  if (verifiedUserId) {
    return {
      organizationId,
      isActive: true,
      id: verifiedUserId,
      qrToken: searchQrToken,
      qrInvalidatedAt: null,
    };
  }

  const orConditions: Prisma.UserWhereInput[] = [
    { documentId: { equals: searchQrToken, mode: "insensitive" } },
    { nfcCardUid: { equals: searchQrToken, mode: "insensitive" } },
    { nfcCardUid: { equals: cleanToken, mode: "insensitive" } },
  ];

  if (isUuid) {
    orConditions.unshift({ qrToken: searchQrToken, qrInvalidatedAt: null });
  }

  return {
    organizationId,
    isActive: true,
    OR: orConditions,
  };
}

function isOfflineDniScan(
  user: { qrToken: string | null; nfcCardUid: string | null },
  searchQrToken: string,
  cleanToken: string,
  isSigned: boolean,
  isUuid: boolean
): boolean {
  if (isSigned) return false;
  const lowerSearch = searchQrToken.toLowerCase();
  const isQrTokenMatch = Boolean(isUuid && lowerSearch === user.qrToken?.toLowerCase());
  if (isQrTokenMatch) return false;

  const nfcUid = user.nfcCardUid;
  const isNfcScan = Boolean(
    nfcUid &&
      (nfcUid.toLowerCase() === lowerSearch ||
        nfcUid.replace(/[:-\s]/g, "").toLowerCase() === cleanToken.toLowerCase())
  );
  return !isNfcScan;
}

function resolveOrgTolerance(settings: unknown): number {
  if (!settings || typeof settings !== "object") return 0;
  const tol = (settings as Record<string, unknown>).tolerance_minutes;
  return typeof tol === "number" && Number.isFinite(tol) ? Math.max(0, tol) : 0;
}

function appendNote(existingNotes: string | null | undefined, newNote: string): string {
  return existingNotes ? `${existingNotes} | ${newNote}` : newNote;
}

interface OfflineShiftContext {
  userId: string;
  userRole?: string;
  kioskId: string;
  kioskName: string;
  locationId: string;
  organizationSettings: unknown;
  today: Date;
  shiftDateStr: string;
  timezone: string;
  now: Date;
  initialNotes: string;
  mode: "AUTO" | "ENTRY" | "EXIT";
  schedule?: {
    isSplit?: boolean;
    crossesMidnight?: boolean;
    entryHour: number;
    entryMinute: number;
    exitHour: number;
    exitMinute: number;
    toleranceMinutes: number | null;
    entryHour2: number | null;
    entryMinute2: number | null;
    exitHour2: number | null;
    exitMinute2: number | null;
    toleranceMinutes2: number | null;
  } | null;
}

async function upsertInitialOfflineEntry(ctx: OfflineShiftContext) {
  let isLate = false;
  let diffLate = 0;
  let usedTolerance = false;
  let exceededTolerance = false;

  if (ctx.schedule) {
    const scheduledMinutes = ctx.schedule.entryHour * 60 + ctx.schedule.entryMinute;
    const tolerance =
      typeof ctx.schedule.toleranceMinutes === "number"
        ? ctx.schedule.toleranceMinutes
        : resolveOrgTolerance(ctx.organizationSettings);
    const delayMinutes = computeEntryDelayMinutes(
      ctx.now,
      ctx.shiftDateStr,
      ctx.schedule.entryHour,
      ctx.schedule.entryMinute,
      ctx.timezone
    );
    const checkResult = await checkToleranceWeeklyLimit(
      ctx.userId,
      ctx.organizationSettings,
      ctx.today,
      scheduledMinutes + delayMinutes,
      scheduledMinutes,
      tolerance
    );
    isLate = checkResult.isLate;
    diffLate = isLate ? checkResult.diffLate : 0;
    usedTolerance = checkResult.usedTolerance;
    exceededTolerance = checkResult.exceededTolerance;
  }

  const status = isLate ? AttendanceStatus.TARDE : AttendanceStatus.PRESENTE;
  const lateMinutes = diffLate > 0 ? diffLate : null;
  const changedBy = `KIOSK_OFFLINE_${ctx.kioskName}`;

  const attendance = await prisma.attendance.upsert({
    where: { userId_date: { userId: ctx.userId, date: ctx.today } },
    update: {
      entryTime: ctx.now,
      status,
      lateMinutes,
      usedTolerance,
      exceededTolerance,
      locationId: ctx.locationId,
      kioskId: ctx.kioskId,
      notes: ctx.initialNotes,
      statusChangedBy: changedBy,
      statusChangedAt: new Date(),
      isOfflineSync: true,
    },
    create: {
      userId: ctx.userId,
      locationId: ctx.locationId,
      kioskId: ctx.kioskId,
      date: ctx.today,
      entryTime: ctx.now,
      status,
      lateMinutes,
      usedTolerance,
      exceededTolerance,
      notes: ctx.initialNotes,
      statusChangedBy: changedBy,
      statusChangedAt: new Date(),
      isOfflineSync: true,
    },
  });

  return { attendance, scanType: "ENTRY" };
}

async function processSplitOfflineShift(
  attendance: Awaited<ReturnType<typeof prisma.attendance.findUnique>>,
  ctx: OfflineShiftContext
) {
  if (!attendance?.entryTime) {
    return upsertInitialOfflineEntry(ctx);
  }

  const changedBy = `KIOSK_OFFLINE_${ctx.kioskName}`;

  if (!attendance.exitTime) {
    const workedMinutes = Math.max(0, differenceInMinutes(ctx.now, new Date(attendance.entryTime)));
    if (workedMinutes < 2 && ctx.mode !== "EXIT") {
      return { attendance, scanType: "ALREADY_REGISTERED" };
    }
    const updated = await prisma.attendance.update({
      where: { id: attendance.id },
      data: {
        exitTime: ctx.now,
        workedMinutes,
        notes: appendNote(attendance.notes, ctx.initialNotes),
        statusChangedBy: changedBy,
        statusChangedAt: new Date(),
        isOfflineSync: true,
      },
    });
    return { attendance: updated, scanType: "EXIT" };
  }

  if (!attendance.entryTime2) {
    const diffSinceExit1 = differenceInMinutes(ctx.now, new Date(attendance.exitTime));
    if (diffSinceExit1 < 2 && ctx.mode !== "ENTRY") {
      return { attendance, scanType: "ALREADY_REGISTERED" };
    }

    let diffLate2 = 0;
    let usedTol2 = false;
    let excTol2 = false;

    if (ctx.schedule && ctx.schedule.entryHour2 !== null && ctx.schedule.entryHour2 !== undefined) {
      const scheduledMinutes2 = ctx.schedule.entryHour2 * 60 + (ctx.schedule.entryMinute2 ?? 0);
      const tolerance2 =
        typeof ctx.schedule.toleranceMinutes2 === "number"
          ? ctx.schedule.toleranceMinutes2
          : typeof ctx.schedule.toleranceMinutes === "number"
            ? ctx.schedule.toleranceMinutes
            : resolveOrgTolerance(ctx.organizationSettings);
      const delayMinutes2 = computeSecondShiftDelayMinutes(
        ctx.now,
        ctx.shiftDateStr,
        ctx.schedule,
        ctx.timezone
      );
      const checkResult = await checkToleranceWeeklyLimit(
        ctx.userId,
        ctx.organizationSettings,
        ctx.today,
        scheduledMinutes2 + delayMinutes2,
        scheduledMinutes2,
        tolerance2
      );
      diffLate2 = checkResult.isLate ? checkResult.diffLate : 0;
      usedTol2 = checkResult.usedTolerance;
      excTol2 = checkResult.exceededTolerance;
    }

    const status = diffLate2 > 0 ? AttendanceStatus.TARDE : attendance.status;
    const totalLate = (attendance.lateMinutes || 0) + diffLate2;

    const updated = await prisma.attendance.update({
      where: { id: attendance.id },
      data: {
        entryTime2: ctx.now,
        status,
        lateMinutes: totalLate > 0 ? totalLate : null,
        lateMinutes2: diffLate2 > 0 ? diffLate2 : null,
        usedTolerance: attendance.usedTolerance || usedTol2,
        exceededTolerance: attendance.exceededTolerance || excTol2,
        notes: appendNote(attendance.notes, ctx.initialNotes),
        statusChangedBy: changedBy,
        statusChangedAt: new Date(),
        isOfflineSync: true,
      },
    });
    return { attendance: updated, scanType: "ENTRY" };
  }

  if (!attendance.exitTime2) {
    const shift1 = Math.max(0, differenceInMinutes(new Date(attendance.exitTime), new Date(attendance.entryTime)));
    const shift2 = Math.max(0, differenceInMinutes(ctx.now, new Date(attendance.entryTime2)));
    if (shift2 < 2 && ctx.mode !== "EXIT") {
      return { attendance, scanType: "ALREADY_REGISTERED" };
    }
    const overtime =
      ctx.userRole === "PRACTICANTE"
        ? { overtimeMinutes: 0, overtimeStatus: "NONE" as const }
        : computeOvertime(
            ctx.now,
            ctx.schedule,
            ctx.timezone,
            15,
            attendance.entryTime,
            ctx.shiftDateStr
          );
    const updated = await prisma.attendance.update({
      where: { id: attendance.id },
      data: {
        exitTime2: ctx.now,
        workedMinutes: shift1 + shift2,
        overtimeMinutes: overtime.overtimeMinutes,
        overtimeStatus: overtime.overtimeStatus,
        notes: appendNote(attendance.notes, ctx.initialNotes),
        statusChangedBy: changedBy,
        statusChangedAt: new Date(),
        isOfflineSync: true,
      },
    });
    return { attendance: updated, scanType: "EXIT" };
  }

  return { attendance, scanType: "ALREADY_REGISTERED" };
}

async function processContinuousOfflineShift(
  attendance: Awaited<ReturnType<typeof prisma.attendance.findUnique>>,
  ctx: OfflineShiftContext
) {
  if (!attendance?.entryTime) {
    return upsertInitialOfflineEntry(ctx);
  }

  if (!attendance.exitTime || ctx.mode === "EXIT") {
    const workedMinutes = Math.max(0, differenceInMinutes(ctx.now, new Date(attendance.entryTime)));
    if (!attendance.exitTime && workedMinutes < 2 && ctx.mode !== "EXIT") {
      return { attendance, scanType: "ALREADY_REGISTERED" };
    }
    const overtime =
      ctx.userRole === "PRACTICANTE"
        ? { overtimeMinutes: 0, overtimeStatus: "NONE" as const }
        : computeOvertime(
            ctx.now,
            ctx.schedule,
            ctx.timezone,
            15,
            attendance.entryTime,
            ctx.shiftDateStr
          );
    const canUpdateOvertime =
      attendance.overtimeStatus === "NONE" || attendance.overtimeStatus === "PENDING";
    const updated = await prisma.attendance.update({
      where: { id: attendance.id },
      data: {
        exitTime: ctx.now,
        workedMinutes,
        ...(canUpdateOvertime
          ? {
              overtimeMinutes: overtime.overtimeMinutes,
              overtimeStatus: overtime.overtimeStatus,
            }
          : {}),
        notes: appendNote(attendance.notes, ctx.initialNotes),
        statusChangedBy: `KIOSK_OFFLINE_${ctx.kioskName}`,
        statusChangedAt: new Date(),
        isOfflineSync: true,
      },
    });
    return { attendance: updated, scanType: "EXIT" };
  }

  return { attendance, scanType: "ALREADY_REGISTERED" };
}

async function processSingleSyncRecord(
  record: SyncRecordInput,
  kiosk: {
    id: string;
    name: string;
    locationId: string;
    location: {
      organizationId: string;
      timezone: string | null;
      organization?: { settings: unknown } | null;
    };
  },
  req: Request
): Promise<SyncResultItem> {
  const now = new Date(record.scannedAt);
  let searchQrToken = record.qrToken.trim();
  let verifiedUserId: string | undefined;

  if (isSignedQrPayload(searchQrToken)) {
    const verification = verifySignedQrPayload(searchQrToken, 90, undefined, now);
    if (!verification.isValid) {
      return { id: record.id, success: false, error: "Firma inválida o expirada al momento del escaneo" };
    }
    searchQrToken = verification.qrToken;
    verifiedUserId = verification.userId;
  }

  const isUuid = UUID_REGEX.test(searchQrToken);
  const cleanToken = searchQrToken.replace(/[:-\s]/g, "");
  const userWhere = buildOfflineUserWhere(
    kiosk.location.organizationId,
    searchQrToken,
    cleanToken,
    isUuid,
    verifiedUserId
  );

  const user = await prisma.user.findFirst({
    where: userWhere,
    include: {
      location: true,
      userSchedules: {
        where: { OR: [{ validUntil: null }, { validUntil: { gt: now } }] },
        include: { schedule: true },
        take: 1,
      },
    },
  });

  if (!user) {
    return { id: record.id, success: false, error: "Usuario no encontrado" };
  }

  const isSigned = isSignedQrPayload(record.qrToken.trim());
  const isDniScan = isOfflineDniScan(user, searchQrToken, cleanToken, isSigned, isUuid);
  const timezone = kiosk.location.timezone || DEFAULT_TIMEZONE;
  let today = getLocalTodayDate(now, timezone);
  let todayStr = today.toISOString().slice(0, 10);

  let existingAttendance = await prisma.attendance.findUnique({
    where: { userId_date: { userId: user.id, date: today } },
  });

  let matchedPrev = false;

  if (record.mode !== "ENTRY" && !existingAttendance?.entryTime) {
    const sixteenHoursAgo = new Date(now.getTime() - 16 * 60 * 60 * 1000);
    const openPrev = await prisma.attendance.findFirst({
      where: {
        userId: user.id,
        entryTime: { gte: sixteenHoursAgo, lte: now },
        OR: [{ exitTime: null }, { entryTime2: { not: null }, exitTime2: null }],
      },
      orderBy: { entryTime: "desc" },
    });
    if (openPrev) {
      existingAttendance = openPrev;
      today = openPrev.date;
      todayStr = openPrev.date.toISOString().slice(0, 10);
      matchedPrev = true;
    }
  }

  let schedule: OfflineShiftContext["schedule"] = null;

  if (matchedPrev) {
    const resolvedPrev = await fetchEffectiveScheduleForUserDate(user.id, today, todayStr);
    schedule = resolvedPrev.isDayOff ? null : (resolvedPrev.schedule || user.userSchedules?.[0]?.schedule);
  } else {
    let matchedLateOvernight = false;
    if (record.mode !== "EXIT" && !existingAttendance?.entryTime) {
      const yesterdayDate = new Date(today.getTime() - 24 * 60 * 60 * 1000);
      const yesterdayStr = yesterdayDate.toISOString().slice(0, 10);
      const resolvedYesterday = await fetchEffectiveScheduleForUserDate(user.id, yesterdayDate, yesterdayStr);
      const ySched = resolvedYesterday.schedule;
      if (ySched && !resolvedYesterday.isDayOff && isOvernightSchedule(ySched)) {
        const delayFromYesterday = computeEntryDelayMinutes(
          now,
          yesterdayStr,
          ySched.entryHour,
          ySched.entryMinute,
          timezone
        );
        if (delayFromYesterday >= 0 && delayFromYesterday <= 240) {
          const yesterdayAtt = await prisma.attendance.findUnique({
            where: { userId_date: { userId: user.id, date: yesterdayDate } },
          });
          if (!yesterdayAtt?.entryTime && (!yesterdayAtt || yesterdayAtt.status === "PENDIENTE")) {
            matchedLateOvernight = true;
            today = yesterdayDate;
            todayStr = yesterdayStr;
            existingAttendance = yesterdayAtt;
            schedule = ySched;
          }
        }
      }
    }

    if (!matchedLateOvernight) {
      const resolvedSchedule = await fetchEffectiveScheduleForUserDate(user.id, today, todayStr);
      if (resolvedSchedule.isDayOff && resolvedSchedule.isOverride) {
        return {
          id: record.id,
          success: false,
          error: "Hoy es tu día libre programado. No requieres registrar asistencia.",
        };
      }
      schedule = resolvedSchedule.isDayOff ? null : resolvedSchedule.schedule;
    }
  }

  const formattedTime = formatLocalTime(now, "HH:mm:ss", timezone);
  const initialNotes = isDniScan
    ? `[OFFLINE_SYNC] Marcación manual por DNI en ${kiosk.name} a las ${formattedTime}.`
    : `[OFFLINE_SYNC] Marcación por QR sincronizada. Hora real: ${formattedTime}`;

  const shiftCtx: OfflineShiftContext = {
    userId: user.id,
    userRole: user.role,
    kioskId: kiosk.id,
    kioskName: kiosk.name,
    locationId: kiosk.locationId,
    organizationSettings: kiosk.location.organization?.settings,
    today,
    shiftDateStr: todayStr,
    timezone,
    now,
    initialNotes,
    mode: record.mode,
    schedule,
  };

  const { attendance, scanType } = schedule?.isSplit
    ? await processSplitOfflineShift(existingAttendance, shiftCtx)
    : await processContinuousOfflineShift(existingAttendance, shiftCtx);

  await logAuditEvent({
    organizationId: kiosk.location.organizationId,
    userId: user.id,
    action: AuditAction.ATTENDANCE_SCANNED,
    entityType: "ATTENDANCE",
    entityId: attendance.id,
    newData: { scanType, status: attendance.status, isOfflineSync: true, kioskName: kiosk.name, isDniScan },
    req,
  });

  return { id: record.id, success: true, scanType };
}

export async function POST(req: Request) {
  try {
    const apiKey = req.headers.get("x-kiosk-api-key");
    if (!apiKey) {
      return NextResponse.json({ error: "Falta la clave de autenticación del Kiosk" }, { status: 401 });
    }

    const forwardedFor = req.headers.get("x-forwarded-for");
    const ipAddress = forwardedFor ? forwardedFor.split(",")[0].trim() : "127.0.0.1";
    const rateLimitKey = `kiosk_sync:${apiKey}:${ipAddress}`;

    const rateResult = await checkRateLimit({ key: rateLimitKey, limit: 30, windowSeconds: 60 });
    if (!rateResult.success) {
      return NextResponse.json({ error: "Rate limit excedido" }, { status: 429 });
    }

    const kiosk = await prisma.kiosk.findUnique({
      where: { apiKey },
      include: { location: { include: { organization: true } } },
    });

    if (!kiosk?.isActive) {
      return NextResponse.json({ error: "Kiosk inactivo o inválido" }, { status: 401 });
    }

    await prisma.kiosk.update({
      where: { id: kiosk.id },
      data: { lastSeenAt: new Date(), ipAddress },
    });

    const body = await req.json();
    const parsed = SyncSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos inválidos", details: parsed.error.format() }, { status: 400 });
    }

    const results = await parsed.data.records.reduce<Promise<SyncResultItem[]>>(
      async (accPromise, record) => {
        const acc = await accPromise;
        try {
          const res = await processSingleSyncRecord(record, kiosk, req);
          acc.push(res);
        } catch (err) {
          console.error(`Error procesando registro offline ${record.id}:`, err);
          acc.push({ id: record.id, success: false, error: "Error interno procesando este registro" });
        }
        return acc;
      },
      Promise.resolve([])
    );

    return NextResponse.json({ success: true, results });
  } catch (error: unknown) {
    console.error("Error en sincronización offline:", error);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}
