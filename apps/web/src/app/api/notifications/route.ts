import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@asistencias/db";

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const url = new URL(req.url);
  const limit = Math.min(Number.parseInt(url.searchParams.get("limit") || "20", 10), 100);

  try {
    // Cada usuario (incluido ADMIN/SUPERVISOR/SUPER_ADMIN) recibe su propia copia de notificaciones.
    // Consultar estrictamente por userId evita duplicados por organización y permite marcar todas como leídas.
    const whereClause = { userId: session.user.id };

    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: whereClause,
        orderBy: { createdAt: "desc" },
        take: limit,
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              role: true,
              photoUrl: true,
            },
          },
        },
      }),
      prisma.notification.count({
        where: {
          ...whereClause,
          readAt: null,
        },
      }),
    ]);

    return NextResponse.json({
      notifications,
      unreadCount,
    });
  } catch (error: any) {
    console.error("Error al obtener notificaciones:", error);
    return NextResponse.json(
      { error: error?.message || "Error al cargar notificaciones" },
      { status: 500 }
    );
  }
}

export async function PATCH() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  try {
    const updated = await prisma.notification.updateMany({
      where: { userId: session.user.id, readAt: null },
      data: { readAt: new Date() },
    });

    return NextResponse.json({
      success: true,
      markedCount: updated.count,
    });
  } catch (error: any) {
    console.error("Error al marcar notificaciones como leídas:", error);
    return NextResponse.json(
      { error: "Error al actualizar estado de lectura" },
      { status: 500 }
    );
  }
}
