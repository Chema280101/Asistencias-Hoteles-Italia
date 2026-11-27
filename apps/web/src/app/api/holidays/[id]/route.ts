import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { logAuditEvent } from "@/lib/audit";
import { prisma } from "@asistencias/db";

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const role = (session.user as any).role;
    if (!["ADMIN", "SUPER_ADMIN"].includes(role)) {
      return NextResponse.json({ error: "Permisos insuficientes" }, { status: 403 });
    }

    const organizationId = (session.user as any).organizationId;
    if (!organizationId) {
      return NextResponse.json({ error: "Organización no encontrada" }, { status: 400 });
    }
    const { id } = await params;

    const existing = await prisma.holiday.findFirst({
      where: { id, organizationId },
    });

    if (!existing) {
      return NextResponse.json({ error: "Feriado no encontrado" }, { status: 404 });
    }

    await prisma.holiday.delete({
      where: { id },
    });

    await logAuditEvent({
      organizationId,
      userId: session.user.id,
      action: "ENTITY_DELETED",
      entityType: "HOLIDAY",
      entityId: existing.id,
      oldData: { name: existing.name, date: existing.date },
      req,
    });

    return NextResponse.json({ success: true, message: "Feriado eliminado con éxito" });
  } catch (error: any) {
    console.error("[Holidays API] Error deleting holiday:", error);
    return NextResponse.json({ error: "Error al eliminar el feriado" }, { status: 500 });
  }
}
