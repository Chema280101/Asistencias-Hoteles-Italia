import { auth } from "@/auth";
import { logAuditEvent } from "@/lib/audit";
import { AuditAction, prisma } from "@asistencias/db";
import { NextResponse } from "next/server";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user?.organizationId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const role = (session.user as any).role;
  if (!["ADMIN", "SUPER_ADMIN", "SUPERVISOR"].includes(role)) {
    return NextResponse.json({ error: "Permisos insuficientes" }, { status: 403 });
  }

  const { id } = await params;

  try {
    const existing = await prisma.user.findFirst({
      where: { id, organizationId: session.user.organizationId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        trustedDeviceId: true,
        trustedDeviceLabel: true,
        locationId: true,
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
    }

    if (
      role === "SUPERVISOR" &&
      (session.user as any).locationId &&
      existing.locationId !== (session.user as any).locationId
    ) {
      return NextResponse.json(
        { error: "No tienes permisos sobre usuarios de otra sede" },
        { status: 403 }
      );
    }

    await prisma.user.update({
      where: { id: existing.id },
      data: {
        trustedDeviceId: null,
        trustedDeviceLabel: null,
        deviceBoundAt: null,
      },
    });

    await logAuditEvent({
      organizationId: session.user.organizationId,
      userId: session.user.id,
      action: AuditAction.ENTITY_UPDATED,
      entityType: "USER",
      entityId: existing.id,
      oldData: {
        trustedDeviceId: existing.trustedDeviceId,
        trustedDeviceLabel: existing.trustedDeviceLabel,
      },
      newData: {
        trustedDeviceId: null,
        trustedDeviceLabel: null,
        reason: "DEVICE_UNBOUND_BY_ADMIN",
      },
      req,
    });

    return NextResponse.json({
      success: true,
      message: `Dispositivo desvinculado para ${existing.firstName} ${existing.lastName}.`,
    });
  } catch (error) {
    console.error("Error al desvincular dispositivo:", error);
    return NextResponse.json(
      { error: "Error interno al desvincular dispositivo" },
      { status: 500 }
    );
  }
}
