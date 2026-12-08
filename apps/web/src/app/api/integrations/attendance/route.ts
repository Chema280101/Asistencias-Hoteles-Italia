import { prisma } from "@asistencias/db";
import { NextResponse } from "next/server";
import { verifyIntegrationApiKey } from "@/lib/integrations";
import { getLocalTodayDate } from "@/lib/dateUtils";

// GET /api/integrations/attendance?from=YYYY-MM-DD&to=YYYY-MM-DD&documentId=...
export async function GET(req: Request) {
  const org = await verifyIntegrationApiKey(req);
  if (!org) {
    return NextResponse.json({ error: "API Key de integración inválida" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");
  const documentId = searchParams.get("documentId")?.trim();

  const today = getLocalTodayDate(new Date());
  const dateFilter =
    fromParam && toParam
      ? {
          gte: new Date(`${fromParam.slice(0, 10)}T00:00:00.000Z`),
          lte: new Date(`${toParam.slice(0, 10)}T00:00:00.000Z`),
        }
      : fromParam
        ? new Date(`${fromParam.slice(0, 10)}T00:00:00.000Z`)
        : today;

  const records = await prisma.attendance.findMany({
    where: {
      date: dateFilter,
      user: {
        organizationId: org.id,
        ...(documentId ? { documentId } : {}),
      },
    },
    include: {
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          documentId: true,
          role: true,
        },
      },
      location: {
        select: { id: true, name: true },
      },
    },
    orderBy: [{ date: "desc" }, { entryTime: "desc" }],
    take: 500,
  });

  return NextResponse.json({
    organization: { id: org.id, name: org.name, slug: org.slug },
    count: records.length,
    records: records.map((r) => ({
      attendanceId: r.id,
      date: r.date.toISOString().slice(0, 10),
      status: r.status,
      entryTime: r.entryTime?.toISOString() ?? null,
      exitTime: r.exitTime?.toISOString() ?? null,
      entryTime2: r.entryTime2?.toISOString() ?? null,
      exitTime2: r.exitTime2?.toISOString() ?? null,
      lateMinutes: r.lateMinutes,
      workedMinutes: r.workedMinutes,
      overtimeMinutes: r.overtimeMinutes,
      method: r.entryMethod || r.exitMethod || "QR_STANDARD",
      locationName: r.location.name,
      user: r.user,
    })),
  });
}
