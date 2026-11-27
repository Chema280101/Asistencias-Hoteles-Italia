import { auth } from "@/auth";
import { prisma } from "@asistencias/db";
import { AttendanceStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { getLocalDateString } from "@/lib/dateUtils";

interface LateSeverity {
  tolerance: number;
  light: number;
  severe: number;
  critical: number;
}

function classifyLateSeverity(lateMinutes: number | null, severity: LateSeverity): void {
  if (!lateMinutes) return;
  if (lateMinutes <= 5) severity.tolerance++;
  else if (lateMinutes <= 15) severity.light++;
  else if (lateMinutes <= 30) severity.severe++;
  else severity.critical++;
}

function aggregateDailyAndSeverity(
  attendances: Array<{ date: Date; status: AttendanceStatus; lateMinutes: number | null }>
) {
  const dayMap: Record<
    string,
    { date: string; present: number; late: number; absent: number; abandoned: number }
  > = {};
  const lateSeverity: LateSeverity = { tolerance: 0, light: 0, severe: 0, critical: 0 };

  for (const att of attendances) {
    const dateKey = new Date(att.date).toISOString().slice(0, 10);
    if (!dayMap[dateKey]) {
      dayMap[dateKey] = { date: dateKey, present: 0, late: 0, absent: 0, abandoned: 0 };
    }

    if (att.status === AttendanceStatus.PRESENTE) dayMap[dateKey].present++;
    else if (att.status === AttendanceStatus.TARDE) {
      dayMap[dateKey].late++;
      classifyLateSeverity(att.lateMinutes, lateSeverity);
    } else if (att.status === AttendanceStatus.AUSENTE) dayMap[dateKey].absent++;
    else if (att.status === AttendanceStatus.ABANDONO_PUESTO) dayMap[dateKey].abandoned++;
  }

  return { dailyBreakdown: Object.values(dayMap), lateSeverity };
}

function parseUtcMonthBounds(ym: string): { rangeStart: Date; rangeEnd: Date } {
  const [yStr, mStr] = ym.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const rangeStart = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0, 0));
  const rangeEnd = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
  return { rangeStart, rangeEnd };
}

function buildSummaryWhereClause(
  organizationId: string,
  searchParams: URLSearchParams,
  userRole?: string,
  supervisorLocationId?: string | null
) {
  const monthParam = searchParams.get("month");
  const startDateParam = searchParams.get("startDate");
  const endDateParam = searchParams.get("endDate");
  const rawLocationId = searchParams.get("locationId");
  const departmentId = searchParams.get("departmentId");
  const roleParam = searchParams.get("role");
  const userId = searchParams.get("userId");

  const locationId =
    userRole === "SUPERVISOR" && supervisorLocationId ? supervisorLocationId : rawLocationId;

  const defaultMonth = getLocalDateString().slice(0, 7);
  const activeMonth = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : defaultMonth;
  const { rangeStart: monthStart, rangeEnd: monthEnd } = parseUtcMonthBounds(activeMonth);

  const sClean = startDateParam?.split("T")[0];
  const eClean = endDateParam?.split("T")[0];
  const rangeStart =
    sClean && eClean && /^\d{4}-\d{2}-\d{2}$/.test(sClean)
      ? new Date(`${sClean}T00:00:00.000Z`)
      : monthStart;
  const rangeEnd =
    sClean && eClean && /^\d{4}-\d{2}-\d{2}$/.test(eClean)
      ? new Date(`${eClean}T23:59:59.999Z`)
      : monthEnd;

  const where: any = {
    user: { organizationId },
    date: { gte: rangeStart, lte: rangeEnd },
  };
  if (userId && userId !== "ALL") where.userId = userId;
  if (locationId && locationId !== "ALL") where.locationId = locationId;
  if (departmentId && departmentId !== "ALL") where.user.departmentId = departmentId;
  if (roleParam && roleParam !== "ALL") where.user.role = roleParam;

  return { where, rangeStart, monthParam: activeMonth, userId, locationId, departmentId, roleParam };
}

// GET /api/reports/summary?month=2026-08
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const role = (session.user as any)?.role;
  const supervisorLocationId = (session.user as any)?.locationId;
  if (!["ADMIN", "SUPER_ADMIN", "SUPERVISOR"].includes(role)) {
    return NextResponse.json({ error: "Permisos insuficientes" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const { where, rangeStart, monthParam, userId, locationId, departmentId, roleParam } =
    buildSummaryWhereClause(session.user.organizationId, searchParams, role, supervisorLocationId);

  try {
    const [attendances, totalUsers] = await Promise.all([
      prisma.attendance.findMany({
        where,
        orderBy: { date: "asc" },
        include: {
          user: {
            select: { id: true, firstName: true, lastName: true, role: true },
          },
          location: { select: { id: true, name: true } },
        },
      }),
      userId && userId !== "ALL"
        ? Promise.resolve(1)
        : prisma.user.count({
            where: {
              organizationId: session.user.organizationId,
              isActive: true,
              ...(departmentId && departmentId !== "ALL" ? { departmentId } : {}),
              ...(locationId && locationId !== "ALL" ? { locationId } : {}),
              ...(roleParam && roleParam !== "ALL" ? { role: roleParam as any } : {}),
            },
          }),
    ]);

    const totalRecords = attendances.length;
    const presentCount = attendances.filter(
      (a) => a.status === AttendanceStatus.PRESENTE
    ).length;
    const lateCount = attendances.filter(
      (a) => a.status === AttendanceStatus.TARDE
    ).length;
    const absentCount = attendances.filter(
      (a) => a.status === AttendanceStatus.AUSENTE
    ).length;
    const abandonedCount = attendances.filter(
      (a) => a.status === AttendanceStatus.ABANDONO_PUESTO
    ).length;
    const justifiedCount = attendances.filter(
      (a) =>
        a.status === AttendanceStatus.JUSTIFICADO ||
        a.status === AttendanceStatus.PERMISO ||
        a.status === AttendanceStatus.VACACIONES ||
        a.status === AttendanceStatus.DESCANSO_MEDICO
    ).length;

    const totalLateMinutes = attendances.reduce(
      (acc, a) => acc + (a.status === AttendanceStatus.TARDE ? a.lateMinutes || 0 : 0),
      0
    );

    const totalAttended = presentCount + lateCount;
    const punctualPercentage = totalAttended > 0
      ? Math.round((presentCount / totalAttended) * 100)
      : 0;

    const EXEMPT_STATUSES = new Set<AttendanceStatus>([
      AttendanceStatus.FERIADO,
      AttendanceStatus.DIA_LIBRE,
      AttendanceStatus.VACACIONES,
      AttendanceStatus.DESCANSO_MEDICO,
      AttendanceStatus.PENDIENTE,
    ]);
    const evaluatedRecords = attendances.filter((a) => !EXEMPT_STATUSES.has(a.status)).length;

    const attendanceRate = evaluatedRecords > 0
      ? Math.round((totalAttended / evaluatedRecords) * 100)
      : 0;

    const { dailyBreakdown, lateSeverity } = aggregateDailyAndSeverity(attendances);

    return NextResponse.json({
      month: monthParam || rangeStart.toISOString().slice(0, 7),
      totalUsers,
      totalRecords,
      presentCount,
      lateCount,
      absentCount,
      abandonedCount,
      justifiedCount,
      totalLateMinutes,
      punctualPercentage,
      attendanceRate,
      dailyBreakdown,
      lateSeverity,
    });
  } catch (error: any) {
    console.error("Error al generar resumen de reportes:", error);
    return NextResponse.json(
      { error: "Error al generar resumen de reportes" },
      { status: 500 }
    );
  }
}
