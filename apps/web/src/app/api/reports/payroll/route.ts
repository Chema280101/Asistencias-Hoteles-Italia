import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma, AttendanceStatus } from "@asistencias/db";
import { formatLocalTime } from "@/lib/dateUtils";
import {
  buildHolidayLookup,
  formatHolidayFullDate,
  formatHolidayShortDate,
  isWorkedHolidayAttendance,
  toDateOnlyKey,
} from "@/lib/holidayUtils";

export async function GET(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.organizationId) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const role = (session.user as any).role;
    const supervisorLocationId = (session.user as any).locationId as string | undefined;
    if (!["ADMIN", "SUPER_ADMIN", "SUPERVISOR"].includes(role)) {
      return NextResponse.json({ error: "Acceso denegado: permisos insuficientes" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const locationId = searchParams.get("locationId");
    const departmentId = searchParams.get("departmentId");
    const roleFilter = searchParams.get("role");
    const userId = searchParams.get("userId");

    if (!startDate || !endDate || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      return NextResponse.json(
        { error: "Se requieren startDate y endDate válidos (YYYY-MM-DD)" },
        { status: 400 }
      );
    }

    const startDb = new Date(`${startDate}T00:00:00.000Z`);
    const endDb = new Date(`${endDate}T23:59:59.999Z`);
    if (Number.isNaN(startDb.getTime()) || Number.isNaN(endDb.getTime())) {
      return NextResponse.json({ error: "Rango de fechas inválido" }, { status: 400 });
    }

    const userWhere: any = {
      organizationId: session.user.organizationId,
      isActive: true,
    };
    const userAnd: any[] = [];
    const effectiveLocId =
      role === "SUPERVISOR" && supervisorLocationId
        ? supervisorLocationId
        : locationId && locationId !== "ALL"
          ? locationId
          : null;
    if (effectiveLocId) {
      userAnd.push({
        OR: [
          { locationId: effectiveLocId },
          { additionalLocations: { some: { locationId: effectiveLocId } } },
        ],
      });
    }
    if (departmentId && departmentId !== "ALL") {
      userAnd.push({
        OR: [
          { departmentId },
          { additionalDepartments: { some: { departmentId } } },
        ],
      });
    }
    if (userAnd.length > 0) userWhere.AND = userAnd;
    if (roleFilter && roleFilter !== "ALL") userWhere.role = roleFilter;
    if (userId && userId !== "ALL") userWhere.id = userId;

    const [organization, users, holidays] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: session.user.organizationId },
        select: { name: true, settings: true },
      }),
      prisma.user.findMany({
        where: userWhere,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          documentId: true,
          email: true,
          role: true,
          locationId: true,
          location: { select: { name: true } },
          department: { select: { name: true } },
          attendances: {
            where: {
              date: { gte: startDb, lte: endDb },
            },
            orderBy: { date: "asc" },
            select: {
              date: true,
              locationId: true,
              department: { select: { name: true } },
              status: true,
              entryTime: true,
              exitTime: true,
              entryTime2: true,
              exitTime2: true,
              workedMinutes: true,
              lateMinutes: true,
              lateMinutes2: true,
              overtimeMinutes: true,
              overtimeStatus: true,
            },
          },
        },
        orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      }),
      prisma.holiday.findMany({
        where: {
          organizationId: session.user.organizationId,
          isActive: true,
          date: { gte: startDb, lte: endDb },
        },
        select: {
          name: true,
          date: true,
          locationId: true,
        },
      }),
    ]);

    const holidayLookup = buildHolidayLookup(holidays);
    const workedHolidaysDetail: Array<{
      dateKey: string;
      date: string;
      holidayName: string;
      documentId: string;
      fullName: string;
      locationName: string;
      departmentName: string;
      status: string;
      entryTime: string;
      exitTime: string;
      workedHours: number;
    }> = [];

    const rows = users.map((u) => {
      let effectiveDays = 0;
      let holidayDays = 0;
      let workedHolidayDays = 0;
      let workedHolidayMinutes = 0;
      const workedHolidayLabels: string[] = [];
      let vacationDays = 0;
      let medicalLeaveDays = 0;
      let permitDays = 0;
      let unexcusedAbsences = 0;
      let incompleteDays = 0;
      let lateCount = 0;
      let totalLateMinutes = 0;
      let totalWorkedMinutes = 0;
      let approvedOvertimeMinutes = 0;

      const fullName = `${u.firstName} ${u.lastName}`.trim();
      const locationName = u.location?.name || "Sin sede";
      const baseDepartmentName = u.department?.name || "General";
      const deptDayCounts = new Map<string, number>();

      for (const att of u.attendances) {
        totalWorkedMinutes += att.workedMinutes || 0;
        if (u.role !== "PRACTICANTE" && att.overtimeStatus === "APPROVED") {
          approvedOvertimeMinutes += att.overtimeMinutes || 0;
        }
        if (att.entryTime || att.entryTime2) {
          const dName = att.department?.name || baseDepartmentName;
          deptDayCounts.set(dName, (deptDayCounts.get(dName) || 0) + 1);
        }

        const holidayName = holidayLookup.findHolidayName(
          att.date,
          att.locationId || u.locationId
        );
        if (isWorkedHolidayAttendance(att, holidayName) && holidayName) {
          workedHolidayDays += 1;
          workedHolidayMinutes += att.workedMinutes || 0;
          workedHolidayLabels.push(`${formatHolidayShortDate(att.date)} ${holidayName}`);

          const firstEntry = att.entryTime || att.entryTime2;
          const lastExit = att.exitTime2 || att.exitTime;
          workedHolidaysDetail.push({
            dateKey: toDateOnlyKey(att.date),
            date: formatHolidayFullDate(att.date),
            holidayName,
            documentId: u.documentId || "—",
            fullName,
            locationName,
            departmentName: att.department?.name || baseDepartmentName,
            status: att.status,
            entryTime: firstEntry ? formatLocalTime(firstEntry, "HH:mm") : "--:--",
            exitTime: lastExit ? formatLocalTime(lastExit, "HH:mm") : "--:--",
            workedHours: Math.round(((att.workedMinutes || 0) / 60) * 100) / 100,
          });
        }

        switch (att.status) {
          case AttendanceStatus.PRESENTE:
          case AttendanceStatus.JUSTIFICADO:
            effectiveDays += 1;
            break;
          case AttendanceStatus.TARDE:
            effectiveDays += 1;
            lateCount += 1;
            // `lateMinutes` ya almacena el total acumulado (Tramo 1 + Tramo 2)
            totalLateMinutes += att.lateMinutes || 0;
            break;
          case AttendanceStatus.INCOMPLETO:
            incompleteDays += 1;
            break;
          case AttendanceStatus.FERIADO:
            holidayDays += 1;
            break;
          case AttendanceStatus.VACACIONES:
            vacationDays += 1;
            break;
          case AttendanceStatus.DESCANSO_MEDICO:
            medicalLeaveDays += 1;
            break;
          case AttendanceStatus.PERMISO:
            permitDays += 1;
            break;
          case AttendanceStatus.AUSENTE:
          case AttendanceStatus.ABANDONO_PUESTO:
            unexcusedAbsences += 1;
            break;
          default:
            break;
        }
      }

      const departmentName =
        deptDayCounts.size > 1
          ? Array.from(deptDayCounts.entries())
              .sort((a, b) => b[1] - a[1])
              .map(([name, days]) => `${name} (${days}d)`)
              .join(", ")
          : baseDepartmentName;

      return {
        userId: u.id,
        documentId: u.documentId || "—",
        fullName,
        email: u.email,
        role: u.role,
        locationName,
        departmentName,
        effectiveDays,
        holidayDays,
        workedHolidayDays,
        workedHolidayHours: Math.round((workedHolidayMinutes / 60) * 100) / 100,
        workedHolidayDetails: workedHolidayLabels.length > 0 ? workedHolidayLabels.join(", ") : "—",
        vacationDays,
        medicalLeaveDays,
        permitDays,
        unexcusedAbsences,
        incompleteDays,
        lateCount,
        totalLateMinutes,
        totalWorkedHours: Math.round((totalWorkedMinutes / 60) * 100) / 100,
        approvedOvertimeHours: Math.round((approvedOvertimeMinutes / 60) * 100) / 100,
      };
    });

    workedHolidaysDetail.sort((a, b) =>
      a.dateKey === b.dateKey
        ? a.fullName.localeCompare(b.fullName)
        : a.dateKey.localeCompare(b.dateKey)
    );

    const orgSettings = (organization?.settings as any) || {};

    return NextResponse.json({
      period: { startDate, endDate },
      organizationName: organization?.name || "Empresa",
      ruc: orgSettings.ruc || null,
      rows,
      workedHolidaysDetail,
    });
  } catch (error) {
    console.error("[Payroll Report API] Error:", error);
    return NextResponse.json(
      { error: "Error al generar el tareo de pre-planilla" },
      { status: 500 }
    );
  }
}
