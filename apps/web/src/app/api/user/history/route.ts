import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@asistencias/db";
import { getLocalDateString, formatLocalTime } from "@/lib/dateUtils";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  try {
    const todayLocalStr = getLocalDateString();
    const monthStart = new Date(`${todayLocalStr.slice(0, 7)}-01T00:00:00.000Z`);

    const attendances = await prisma.attendance.findMany({
      where: {
        userId: session.user.id,
        date: { gte: monthStart },
      },
      orderBy: { date: "desc" },
      include: {
        location: {
          select: { name: true },
        },
      },
    });

    const totalDays = attendances.length;
    const presents = attendances.filter(
      (a: { status: string }) => a.status === "PRESENTE" || a.status === "TARDE"
    ).length;
    const onTime = attendances.filter(
      (a: { status: string }) => a.status === "PRESENTE"
    ).length;
    const lates = attendances.filter(
      (a: { status: string }) => a.status === "TARDE"
    ).length;
    const absences = attendances.filter(
      (a: { status: string }) => a.status === "AUSENTE" || a.status === "ABANDONO_PUESTO"
    ).length;

    const punctualityRate = presents > 0 ? Math.round((onTime / presents) * 100) : 0;
    const totalMinutesWorked = attendances.reduce(
      (acc: number, a: { workedMinutes: number | null }) => acc + (a.workedMinutes || 0),
      0
    );

    return NextResponse.json({
      metrics: {
        totalDays,
        presents,
        onTime,
        lates,
        absences,
        punctualityRate,
        totalHoursWorked: Math.round((totalMinutesWorked / 60) * 10) / 10,
      },
      history: attendances.map((a: any) => ({
        id: a.id,
        date: a.date.toISOString().slice(0, 10),
        entryTime: a.entryTime ? formatLocalTime(a.entryTime, "HH:mm:ss") : null,
        exitTime: a.exitTime ? formatLocalTime(a.exitTime, "HH:mm:ss") : null,
        entryTime2: a.entryTime2 ? formatLocalTime(a.entryTime2, "HH:mm:ss") : null,
        exitTime2: a.exitTime2 ? formatLocalTime(a.exitTime2, "HH:mm:ss") : null,
        status: a.status,
        lateMinutes: a.lateMinutes,
        lateMinutes2: a.lateMinutes2,
        workedMinutes: a.workedMinutes,
        locationName: a.location?.name || "Sin sede",
        notes: a.notes,
        statusChangedBy: a.statusChangedBy,
        statusChangedAt: a.statusChangedAt ? a.statusChangedAt.toISOString() : null,
        attachmentUrl: a.attachmentUrl,
      })),
    });
  } catch (error) {
    console.error("Error al obtener historial del usuario:", error);
    return NextResponse.json(
      { error: "Error al consultar historial de asistencia" },
      { status: 500 }
    );
  }
}
