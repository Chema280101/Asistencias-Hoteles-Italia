import { NextResponse } from "next/server";
import { prisma } from "@asistencias/db";
import { auth } from "@/auth";
import { runDailyStarter } from "@/lib/jobs/dailyStarter";
import { runDailyCloser } from "@/lib/jobs/dailyCloser";
import { runLateMonitor } from "@/lib/jobs/lateMonitor";
import { sendPushToAllAdmins } from "@/lib/webPush";
import { getLocalTodayDate } from "@/lib/dateUtils";

const CRON_SECRET = (() => {
  const s = process.env.CRON_SECRET || process.env.NEXTAUTH_SECRET;
  if (!s && process.env.NODE_ENV === "production") {
    if (
      process.env.NEXT_PHASE === "phase-production-build" ||
      process.env.npm_lifecycle_event === "build" ||
      process.env.STANDALONE === "1"
    ) {
      return "build-time-dummy-cron-secret";
    }
    throw new Error("FATAL: CRON_SECRET no configurado en producción");
  }
  return s || "dev-cron-secret";
})();

async function isAuthorized(
  request: Request
): Promise<{ ok: true; source: "cron" | "session"; role?: string; organizationId?: string } | { ok: false }> {
  // 1. Verificar header de autorización (para llamadas desde Windows Scheduler / Linux Cron)
  const authHeader = request.headers.get("authorization");
  const secretHeader = request.headers.get("x-cron-secret") || request.headers.get("x-worker-secret");

  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.substring(7);
    if (token === CRON_SECRET) return { ok: true, source: "cron" };
  }
  if (secretHeader && secretHeader === CRON_SECRET) {
    return { ok: true, source: "cron" };
  }

  // 2. Verificar sesión de usuario autenticado (solo SUPER_ADMIN para mutaciones globales; ADMIN/SUPERVISOR para status)
  const session = await auth();
  if (session?.user?.organizationId) {
    const role = (session.user as any).role;
    if (["ADMIN", "SUPER_ADMIN", "SUPERVISOR"].includes(role)) {
      return { ok: true, source: "session", role, organizationId: session.user.organizationId };
    }
  }

  return { ok: false };
}

function parseDateParam(raw: string): Date | undefined {
  // Un string YYYY-MM-DD se interpreta como medianoche UTC en JS; usar 12:00 UTC evita
  // que al convertir a America/Lima (UTC-5) retroceda al día calendario anterior.
  const trimmed = raw.trim();
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? new Date(`${trimmed}T12:00:00.000Z`)
    : new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

function resolveTargetDate(request: Request, body?: any): Date | undefined {
  const url = new URL(request.url);
  const dateParam = url.searchParams.get("date");
  const targetParam = url.searchParams.get("target");

  if (body?.target === "yesterday" || targetParam === "yesterday") {
    return new Date(Date.now() - 24 * 60 * 60 * 1000);
  }

  if (typeof body?.date === "string" && body.date) {
    return parseDateParam(body.date);
  }

  if (dateParam) {
    return parseDateParam(dateParam);
  }

  return undefined;
}

async function handleAction(action: string, targetDate?: Date) {
  switch (action) {
    case "daily-start": {
      const result = await runDailyStarter(targetDate);
      return NextResponse.json(result);
    }
    case "daily-close": {
      const result = await runDailyCloser(targetDate);
      return NextResponse.json(result);
    }
    case "check-late": {
      const result = await runLateMonitor(targetDate);
      return NextResponse.json(result);
    }
    case "notify-sod": {
      const result = await sendPushToAllAdmins({
        title: "🌅 Preparando Apertura (SOD)",
        body: "La apertura automática de jornada comenzará en 10 minutos. Revisa que todos los horarios estén listos.",
        icon: "/brand/logo.png",
        badge: "/brand/logo.png",
        tag: "sod-alert",
      });
      return NextResponse.json({ success: true, action: "notify-sod", ...result });
    }
    case "notify-eod": {
      const result = await sendPushToAllAdmins({
        title: "🌙 Preparando Cierre (EOD)",
        body: "El cierre automático de jornada comenzará en 10 minutos. Último aviso para justificaciones manuales.",
        icon: "/brand/logo.png",
        badge: "/brand/logo.png",
        tag: "eod-alert",
      });
      return NextResponse.json({ success: true, action: "notify-eod", ...result });
    }
    default:
      return NextResponse.json(
        { error: `Acción '${action}' no válida. Use: daily-start, daily-close, check-late, notify-sod, notify-eod` },
        { status: 400 }
      );
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ action: string }> }
) {
  const authRes = await isAuthorized(request);
  if (!authRes.ok) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { action } = await params;

  if (action === "status") {
    const targetDate = resolveTargetDate(request);
    const dateDb = getLocalTodayDate(targetDate);
    const orgScope =
      authRes.source === "session" && authRes.organizationId
        ? { user: { organizationId: authRes.organizationId } }
        : {};
    const [sodCount, eodCount] = await Promise.all([
      prisma.attendance.count({ where: { date: dateDb, ...orgScope } }),
      prisma.attendance.count({ where: { date: dateDb, statusChangedBy: "CRON_EOD", ...orgScope } }),
    ]);
    const schedulerRunning = Boolean(
      process.env.VERCEL || process.env.ENABLE_CRON_SCHEDULER === "true"
    );

    return NextResponse.json({
      online: schedulerRunning,
      status: schedulerRunning ? "active" : "standby",
      message: schedulerRunning
        ? "Scheduler automático activo (Vercel Cron)"
        : "Scheduler en standby (solo ejecución manual en entorno local)",
      schedulerRunning,
      sodCount,
      eodCount,
      timestamp: new Date().toISOString(),
    });
  }

  // Mutaciones por GET solo permitidas para cron/worker con CRON_SECRET (evita CSRF con cookies)
  if (authRes.source === "session") {
    return NextResponse.json(
      { error: "Usa POST para ejecutar acciones administrativas" },
      { status: 405 }
    );
  }

  if (["daily-start", "daily-close", "check-late", "notify-sod", "notify-eod"].includes(action)) {
    const targetDate = resolveTargetDate(request);
    return handleAction(action, targetDate);
  }

  return NextResponse.json({ error: "Acción GET no soportada" }, { status: 400 });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ action: string }> }
) {
  const authRes = await isAuthorized(request);
  if (!authRes.ok) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  if (authRes.source === "session" && authRes.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Solo SUPER_ADMIN puede ejecutar jobs globales manualmente" },
      { status: 403 }
    );
  }

  const { action } = await params;

  let body: any = {};
  try {
    body = await request.json();
  } catch {
    // Body opcional
  }

  const targetDate = resolveTargetDate(request, body);
  return handleAction(action, targetDate);
}
