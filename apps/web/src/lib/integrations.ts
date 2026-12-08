import crypto from "node:crypto";
import { prisma } from "@asistencias/db";

export const PRESENXA_WEBHOOK_EVENTS = [
  { id: "ATTENDANCE_SCAN", label: "Marcación de asistencia (entrada / salida)" },
  { id: "ATTENDANCE_STATUS_CHANGED", label: "Cambio de estado de asistencia" },
  { id: "EMPLOYEE_UPDATED", label: "Alta o actualización de personal" },
] as const;

export interface OrganizationIntegrationSettings {
  integrationApiKey?: string;
  integrationWebhookUrl?: string;
  integrationWebhookSecret?: string;
}

export function generateIntegrationApiKey(): string {
  return `px_live_${crypto.randomBytes(24).toString("hex")}`;
}

export function generateWebhookSecret(): string {
  return `px_whsec_${crypto.randomBytes(16).toString("hex")}`;
}

export function getOrgIntegrationSettings(settings: unknown): OrganizationIntegrationSettings {
  if (!settings || typeof settings !== "object") return {};
  const s = settings as Record<string, unknown>;
  return {
    integrationApiKey:
      typeof s.integrationApiKey === "string" ? s.integrationApiKey : undefined,
    integrationWebhookUrl:
      typeof s.integrationWebhookUrl === "string" ? s.integrationWebhookUrl : undefined,
    integrationWebhookSecret:
      typeof s.integrationWebhookSecret === "string" ? s.integrationWebhookSecret : undefined,
  };
}

export async function verifyIntegrationApiKey(req: Request) {
  const authHeader = req.headers.get("authorization") || "";
  const xApiKey = req.headers.get("x-api-key") || "";
  const token = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : xApiKey.trim();

  if (!token) return null;

  // 1. Búsqueda indexada en IntegrationEndpoint (1-a-N)
  const endpoint = await prisma.integrationEndpoint.findUnique({
    where: { apiKey: token },
    include: {
      organization: {
        select: { id: true, name: true, slug: true, settings: true },
      },
    },
  });
  if (endpoint && endpoint.isActive) {
    return endpoint.organization;
  }

  // 2. Respaldo legacy en Organization.settings
  const orgs = await prisma.organization.findMany({
    select: { id: true, name: true, slug: true, settings: true },
  });

  for (const org of orgs) {
    const cfg = getOrgIntegrationSettings(org.settings);
    if (cfg.integrationApiKey && cfg.integrationApiKey === token) {
      return org;
    }
  }

  return null;
}

export interface AttendanceWebhookPayload {
  eventId: string;
  eventType: "ATTENDANCE_SCAN" | string;
  isTest?: boolean;
  organizationSlug: string;
  attendanceId: string;
  scanType: string;
  date: string;
  status: string;
  entryTime: string | null;
  exitTime: string | null;
  entryTime2: string | null;
  exitTime2: string | null;
  lateMinutes: number | null;
  workedMinutes: number | null;
  overtimeMinutes: number | null;
  method: string;
  locationName: string;
  user: {
    id: string;
    documentId: string | null;
    firstName: string;
    lastName: string;
    email: string;
  };
}

export interface AttendanceStatusChangedPayload {
  eventId: string;
  eventType: "ATTENDANCE_STATUS_CHANGED";
  organizationSlug: string;
  attendanceId: string;
  date: string;
  previousStatus: string;
  newStatus: string;
  notes: string | null;
  user: {
    id: string;
    documentId: string | null;
    firstName: string;
    lastName: string;
    email: string;
  };
}

export interface EmployeeUpdatedPayload {
  eventId: string;
  eventType: "EMPLOYEE_UPDATED";
  action: "CREATED" | "UPDATED" | "DEACTIVATED";
  organizationSlug: string;
  user: {
    id: string;
    documentId: string | null;
    firstName: string;
    lastName: string;
    email: string;
    role: string;
    isActive: boolean;
  };
}

export type PresenxaWebhookPayload =
  | AttendanceWebhookPayload
  | AttendanceStatusChangedPayload
  | EmployeeUpdatedPayload;

async function postSignedWebhook(
  url: string,
  secret: string | null | undefined,
  payload: PresenxaWebhookPayload,
  maxRetries = 2
): Promise<{ ok: boolean; statusCode: number | null; error: string | null; durationMs: number }> {
  const body = JSON.stringify(payload);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Presenxa-Event": payload.eventType,
    "X-Presenxa-Delivery-Id": payload.eventId,
  };

  if (secret) {
    const signature = crypto.createHmac("sha256", secret).update(body).digest("hex");
    headers["X-Presenxa-Signature"] = signature;
    headers["X-Presenxa-Secret"] = secret;
  }

  const startedAt = Date.now();
  let lastStatus: number | null = null;
  let lastError: string | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, attempt === 1 ? 300 : 900));
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers,
        body,
        signal: controller.signal,
      });
      lastStatus = res.status;
      if (res.ok) {
        return { ok: true, statusCode: res.status, error: null, durationMs: Date.now() - startedAt };
      }
      lastError = `HTTP ${res.status}`;
      if (res.status < 500) {
        return { ok: false, statusCode: res.status, error: lastError, durationMs: Date.now() - startedAt };
      }
    } catch (err: any) {
      lastError = err?.name === "AbortError" ? "Timeout (5s)" : err?.message || "Error de red";
    } finally {
      clearTimeout(timeout);
    }
  }

  return {
    ok: false,
    statusCode: lastStatus,
    error: lastError,
    durationMs: Date.now() - startedAt,
  };
}

export async function dispatchWebhookEvent(
  organizationId: string,
  payload: PresenxaWebhookPayload
) {
  try {
    const [org, endpoints] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: organizationId },
        select: { slug: true, settings: true },
      }),
      prisma.integrationEndpoint.findMany({
        where: {
          organizationId,
          isActive: true,
          webhookUrl: { not: null },
        },
      }),
    ]);

    const finalPayload = {
      ...payload,
      organizationSlug: payload.organizationSlug || org?.slug || "",
    } as PresenxaWebhookPayload;

    const targets = endpoints.filter(
      (ep) =>
        Boolean(ep.webhookUrl) &&
        (ep.events.length === 0 || ep.events.includes(finalPayload.eventType))
    );

    const tasks: Array<Promise<unknown>> = targets.map(async (ep) => {
      const result = await postSignedWebhook(ep.webhookUrl!, ep.webhookSecret, finalPayload, 2);
      await prisma.integrationEndpoint
        .update({
          where: { id: ep.id },
          data: {
            lastStatusCode: result.statusCode,
            lastError: result.error,
            lastDeliveredAt: new Date(),
          },
        })
        .catch(() => {});
    });

    // Respaldo legacy si no está ya en la tabla
    const cfg = getOrgIntegrationSettings(org?.settings);
    if (
      cfg.integrationWebhookUrl &&
      finalPayload.eventType === "ATTENDANCE_SCAN" &&
      !targets.some((t) => t.webhookUrl === cfg.integrationWebhookUrl)
    ) {
      tasks.push(
        postSignedWebhook(cfg.integrationWebhookUrl, cfg.integrationWebhookSecret, finalPayload, 1)
      );
    }

    if (tasks.length > 0) {
      await Promise.allSettled(tasks);
    }
  } catch (err) {
    console.warn("[Presenxa Webhook] Error al despachar notificaciones:", err);
  }
}

export async function dispatchAttendanceWebhook(
  organizationId: string,
  payload: AttendanceWebhookPayload
) {
  return dispatchWebhookEvent(organizationId, payload);
}

export async function sendTestWebhookToEndpoint(endpointId: string, organizationId: string) {
  const endpoint = await prisma.integrationEndpoint.findFirst({
    where: { id: endpointId, organizationId },
    include: { organization: { select: { slug: true } } },
  });

  if (!endpoint) {
    return { ok: false, statusCode: null, error: "Integración no encontrada", durationMs: 0 };
  }
  if (!endpoint.webhookUrl) {
    return { ok: false, statusCode: null, error: "Configura una URL de Webhook primero", durationMs: 0 };
  }

  const now = new Date();
  const payload: AttendanceWebhookPayload = {
    eventId: `test_${crypto.randomUUID()}`,
    eventType: "ATTENDANCE_SCAN",
    isTest: true,
    organizationSlug: endpoint.organization.slug,
    attendanceId: "00000000-0000-0000-0000-000000000000",
    scanType: "ENTRADA",
    date: now.toISOString().slice(0, 10),
    status: "PRESENTE",
    entryTime: now.toISOString(),
    exitTime: null,
    entryTime2: null,
    exitTime2: null,
    lateMinutes: 0,
    workedMinutes: 0,
    overtimeMinutes: 0,
    method: "QR",
    locationName: "Sede Principal (Prueba)",
    user: {
      id: "00000000-0000-0000-0000-000000000001",
      documentId: "12345678",
      firstName: "Usuario",
      lastName: "Prueba Presenxa",
      email: "prueba@presenxa.local",
    },
  };

  const result = await postSignedWebhook(endpoint.webhookUrl, endpoint.webhookSecret, payload, 0);

  await prisma.integrationEndpoint.update({
    where: { id: endpoint.id },
    data: {
      lastStatusCode: result.statusCode,
      lastError: result.error,
      lastDeliveredAt: new Date(),
    },
  });

  return result;
}
