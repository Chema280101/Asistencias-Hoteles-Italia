import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@asistencias/db";
import { generateSignedQrPayload } from "@/lib/qrCrypto";
import { getLocalTodayDate, formatLocalTime } from "@/lib/dateUtils";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
            slug: true,
            logoUrl: true,
          },
        },
        location: {
          select: {
            id: true,
            name: true,
            address: true,
            latitude: true,
            longitude: true,
            geofenceRadiusMeters: true,
          },
        },
        userSchedules: {
          where: {
            OR: [{ validUntil: null }, { validUntil: { gt: new Date() } }],
          },
          include: {
            schedule: true,
          },
          take: 1,
        },
      },
    });

    if (!user || !user.isActive) {
      return NextResponse.json({ error: "Usuario no encontrado o inactivo" }, { status: 403 });
    }

    // Buscar la asistencia de hoy en zona horaria local (America/Lima)
    const today = getLocalTodayDate();

    const todayAttendance = await prisma.attendance.findUnique({
      where: {
        userId_date: {
          userId: user.id,
          date: today,
        },
      },
    });

    const activeSchedule = user.userSchedules[0]?.schedule ?? null;
    const isQrRevoked = user.qrInvalidatedAt !== null;
    const signedQrPayload = isQrRevoked ? null : generateSignedQrPayload(user.id, user.qrToken);

    return NextResponse.json({
      user: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        phone: user.phone,
        documentId: user.documentId,
        photoUrl: user.photoUrl,
        role: user.role,
        trustedDeviceId: user.trustedDeviceId,
        trustedDeviceLabel: user.trustedDeviceLabel,
        deviceBoundAt: user.deviceBoundAt,
        qrToken: isQrRevoked ? null : user.qrToken,
        signedQrPayload,
        qrGeneratedAt: user.qrGeneratedAt,
        organization: user.organization,
        location: user.location,
        schedule: activeSchedule
          ? {
              id: activeSchedule.id,
              name: activeSchedule.name,
              isSplit: Boolean(activeSchedule.isSplit),
              entryTime: `${String(activeSchedule.entryHour).padStart(2, "0")}:${String(
                activeSchedule.entryMinute
              ).padStart(2, "0")}`,
              exitTime: `${String(activeSchedule.exitHour).padStart(2, "0")}:${String(
                activeSchedule.exitMinute
              ).padStart(2, "0")}`,
              entryTime2: activeSchedule.isSplit && activeSchedule.entryHour2 !== null
                ? `${String(activeSchedule.entryHour2).padStart(2, "0")}:${String(
                    activeSchedule.entryMinute2 || 0
                  ).padStart(2, "0")}`
                : null,
              exitTime2: activeSchedule.isSplit && activeSchedule.exitHour2 !== null
                ? `${String(activeSchedule.exitHour2).padStart(2, "0")}:${String(
                    activeSchedule.exitMinute2 || 0
                  ).padStart(2, "0")}`
                : null,
              toleranceMinutes: activeSchedule.toleranceMinutes,
              toleranceMinutes2: activeSchedule.toleranceMinutes2,
              workdaysMask: activeSchedule.workdaysMask,
            }
          : null,
      },
      todayAttendance: todayAttendance
        ? {
            id: todayAttendance.id,
            date: todayAttendance.date.toISOString().slice(0, 10),
            entryTime: todayAttendance.entryTime
              ? formatLocalTime(todayAttendance.entryTime, "HH:mm:ss")
              : null,
            exitTime: todayAttendance.exitTime
              ? formatLocalTime(todayAttendance.exitTime, "HH:mm:ss")
              : null,
            entryTime2: todayAttendance.entryTime2
              ? formatLocalTime(todayAttendance.entryTime2, "HH:mm:ss")
              : null,
            exitTime2: todayAttendance.exitTime2
              ? formatLocalTime(todayAttendance.exitTime2, "HH:mm:ss")
              : null,
            status: todayAttendance.status,
            lateMinutes: todayAttendance.lateMinutes,
            lateMinutes2: todayAttendance.lateMinutes2,
            workedMinutes: todayAttendance.workedMinutes,
            requiresManagerApproval: todayAttendance.requiresManagerApproval,
            approvalReason: todayAttendance.approvalReason,
            notes: todayAttendance.notes,
          }
        : null,
    });
  } catch (error) {
    console.error("Error al obtener perfil del usuario:", error);
    return NextResponse.json(
      { error: "Error al consultar los datos del usuario" },
      { status: 500 }
    );
  }
}
