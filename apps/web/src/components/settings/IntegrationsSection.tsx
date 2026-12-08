"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  CheckCircle2,
  Code2,
  Copy,
  Key,
  Link2,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/providers/ToastProvider";

interface IntegrationEndpointItem {
  id: string;
  name: string;
  preset: "CUSTOM" | "GRADIA";
  apiKey: string;
  webhookUrl: string | null;
  webhookSecret: string | null;
  events: string[];
  isActive: boolean;
  lastStatusCode: number | null;
  lastError: string | null;
  lastDeliveredAt: string | null;
}

const AVAILABLE_EVENTS = [
  { id: "ATTENDANCE_SCAN", label: "Marcación de asistencia (entrada / salida)" },
  { id: "ATTENDANCE_STATUS_CHANGED", label: "Cambio de estado de asistencia" },
  { id: "EMPLOYEE_UPDATED", label: "Alta o actualización de personal" },
];

export function IntegrationsSection({ orgSlug }: { orgSlug?: string }) {
  const { toast } = useToast();
  const showToast = (message: string, type: "success" | "error" = "success") =>
    type === "error" ? toast.error(message) : toast.success(message);
  const [endpoints, setEndpoints] = useState<IntegrationEndpointItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<IntegrationEndpointItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    preset: "CUSTOM" as "CUSTOM" | "GRADIA",
    webhookUrl: "",
    webhookSecret: "",
    events: ["ATTENDANCE_SCAN"] as string[],
  });

  const [docsOpen, setDocsOpen] = useState(false);
  const [docEventTab, setDocEventTab] = useState<
    "ATTENDANCE_SCAN" | "ATTENDANCE_STATUS_CHANGED" | "EMPLOYEE_UPDATED"
  >("ATTENDANCE_SCAN");

  const baseUrl =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

  const copySnippet = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    showToast(`${label} copiado`, "success");
  };

  const loadEndpoints = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/organization/integration");
      if (res.ok) {
        const data = await res.json();
        setEndpoints(data.endpoints || []);
      }
    } catch {
      // silencioso
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEndpoints();
  }, [loadEndpoints]);

  useEffect(() => {
    if (!formOpen && !docsOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFormOpen(false);
        setDocsOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [formOpen, docsOpen]);

  const openCreateModal = () => {
    setEditing(null);
    setForm({
      name: "",
      preset: "CUSTOM",
      webhookUrl: "",
      webhookSecret: "",
      events: ["ATTENDANCE_SCAN"],
    });
    setFormOpen(true);
  };

  const openEditModal = (ep: IntegrationEndpointItem) => {
    setEditing(ep);
    setForm({
      name: ep.name,
      preset: ep.preset,
      webhookUrl: ep.webhookUrl || "",
      webhookSecret: ep.webhookSecret || "",
      events: ep.events.length > 0 ? ep.events : ["ATTENDANCE_SCAN"],
    });
    setFormOpen(true);
  };

  const handlePresetChange = (preset: "CUSTOM" | "GRADIA") => {
    setForm((prev) => ({
      ...prev,
      preset,
      name:
        preset === "GRADIA" && (!prev.name || prev.name === "Mi Sistema")
          ? "Gradia ERP"
          : prev.name,
      webhookUrl:
        preset === "GRADIA" && !prev.webhookUrl && orgSlug
          ? `http://localhost:4050/api/integrations/presenxa/webhook/${orgSlug}`
          : prev.webhookUrl,
    }));
  };

  const toggleEvent = (eventId: string) => {
    setForm((prev) => {
      const exists = prev.events.includes(eventId);
      const next = exists
        ? prev.events.filter((e) => e !== eventId)
        : [...prev.events, eventId];
      return { ...prev, events: next.length > 0 ? next : [eventId] };
    });
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      showToast("Ingresa un nombre para identificar el sistema", "error");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(
        editing ? `/api/organization/integration/${editing.id}` : "/api/organization/integration",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "No se pudo guardar la integración", "error");
        return;
      }
      showToast(editing ? "Integración actualizada" : "Sistema conectado correctamente", "success");
      setFormOpen(false);
      await loadEndpoints();
    } catch {
      showToast("Error de conexión al guardar", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (ep: IntegrationEndpointItem) => {
    setBusyId(ep.id);
    try {
      const res = await fetch(`/api/organization/integration/${ep.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !ep.isActive }),
      });
      if (res.ok) {
        showToast(ep.isActive ? `${ep.name} pausado` : `${ep.name} activado`, "success");
        await loadEndpoints();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleRegenerateKey = async (ep: IntegrationEndpointItem) => {
    setBusyId(ep.id);
    try {
      const res = await fetch(`/api/organization/integration/${ep.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regenerateApiKey: true }),
      });
      if (res.ok) {
        showToast(`Nueva API Key generada para ${ep.name}`, "success");
        await loadEndpoints();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (ep: IntegrationEndpointItem) => {
    setBusyId(ep.id);
    try {
      const res = await fetch(`/api/organization/integration/${ep.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        showToast(`Integración "${ep.name}" eliminada`, "success");
        await loadEndpoints();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleTestWebhook = async (ep: IntegrationEndpointItem) => {
    setTestingId(ep.id);
    try {
      const res = await fetch(`/api/organization/integration/${ep.id}/test`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.ok) {
        showToast(
          `Webhook OK (${data.statusCode}) en ${data.durationMs}ms para ${ep.name}`,
          "success"
        );
      } else {
        showToast(
          `Falló prueba de ${ep.name}: ${data.error || `HTTP ${data.statusCode}`}`,
          "error"
        );
      }
      await loadEndpoints();
    } catch {
      showToast("No se pudo enviar el evento de prueba", "error");
    } finally {
      setTestingId(null);
    }
  };

  return (
    <section className="bg-white dark:bg-surface-900 rounded-2xl sm:rounded-3xl p-5 sm:p-6 relative overflow-hidden border border-surface-200 dark:border-surface-800 shadow-sm">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-primary-50 dark:bg-primary-950/40 text-primary-600 dark:text-primary-400 border border-primary-200/60 dark:border-primary-800/40">
            <Link2 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-surface-900 dark:text-white uppercase tracking-wider">
              Integraciones API & Webhooks
            </h2>
            <p className="text-xs text-surface-500 dark:text-surface-400">
              Conecta Presenxa con Gradia, sistemas de planilla, n8n o cualquier aplicación externa en tiempo real.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-mono font-semibold px-2.5 py-1 bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300 border border-surface-200 dark:border-surface-700 rounded-full">
            Slug: {orgSlug || "—"}
          </span>
          <Button
            type="button"
            variant="outline"
            onClick={() => setDocsOpen(true)}
            icon={<Code2 className="w-3.5 h-3.5" />}
          >
            Payload & HMAC
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={openCreateModal}
            icon={<Plus className="w-3.5 h-3.5" />}
          >
            Conectar sistema
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="text-xs text-surface-500 py-6 text-center">Cargando integraciones...</div>
      ) : endpoints.length === 0 ? (
        <div className="rounded-xl border border-dashed border-surface-300 dark:border-surface-700 bg-surface-50/50 dark:bg-surface-950/40 p-6 text-center">
          <p className="text-xs font-semibold text-surface-800 dark:text-surface-200">
            Aún no hay sistemas conectados
          </p>
          <p className="mt-1 text-xs text-surface-500 dark:text-surface-400">
            Crea una conexión para obtener una API Key y recibir eventos de marcación por Webhook.
          </p>
          <div className="mt-3 flex justify-center">
            <Button
              type="button"
              variant="secondary"
              onClick={openCreateModal}
              icon={<Plus className="w-3.5 h-3.5" />}
            >
              Conectar primer sistema
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {endpoints.map((ep) => (
            <div
              key={ep.id}
              className="rounded-xl border border-surface-200 dark:border-surface-800 bg-surface-50/60 dark:bg-surface-950/60 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-surface-900 dark:text-white">
                    {ep.name}
                  </span>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-900 text-surface-600 dark:text-surface-300">
                    {ep.preset === "GRADIA" ? "Gradia ERP" : "API / Webhook"}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      ep.isActive
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                        : "bg-surface-200 dark:bg-surface-800 text-surface-600 dark:text-surface-400"
                    }`}
                  >
                    {ep.isActive ? "Activo" : "Pausado"}
                  </span>

                  {ep.lastDeliveredAt && (
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full ${
                        ep.lastStatusCode && ep.lastStatusCode >= 200 && ep.lastStatusCode < 300
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {ep.lastStatusCode && ep.lastStatusCode >= 200 && ep.lastStatusCode < 300 ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <XCircle className="w-3 h-3" />
                      )}
                      {ep.lastStatusCode ? `HTTP ${ep.lastStatusCode}` : ep.lastError || "Error"} ·{" "}
                      {new Date(ep.lastDeliveredAt).toLocaleString("es-PE")}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {ep.webhookUrl && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      isLoading={testingId === ep.id}
                      onClick={() => handleTestWebhook(ep)}
                      icon={<Send className="w-3.5 h-3.5" />}
                    >
                      Probar
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busyId === ep.id}
                    onClick={() => openEditModal(ep)}
                    icon={<Pencil className="w-3.5 h-3.5" />}
                  >
                    Editar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busyId === ep.id}
                    onClick={() => handleToggleActive(ep)}
                    icon={ep.isActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  >
                    {ep.isActive ? "Pausar" : "Activar"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busyId === ep.id}
                    onClick={() => handleDelete(ep)}
                    icon={<Trash2 className="w-3.5 h-3.5 text-rose-500" />}
                  >
                    Eliminar
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs items-end">
                <div className="md:col-span-5">
                  <label className="block text-[11px] font-semibold text-surface-500 mb-1">
                    API Key
                  </label>
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <Key className="w-3.5 h-3.5 text-surface-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        readOnly
                        value={ep.apiKey}
                        className="h-9 w-full pl-8 pr-2.5 text-[11px] font-mono rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-900 text-surface-900 dark:text-white"
                      />
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-9 shrink-0"
                      onClick={() => {
                        navigator.clipboard.writeText(ep.apiKey);
                        showToast("API Key copiada", "success");
                      }}
                      icon={<Copy className="w-3 h-3" />}
                    >
                      Copiar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="h-9 shrink-0"
                      disabled={busyId === ep.id}
                      onClick={() => handleRegenerateKey(ep)}
                      icon={<RefreshCw className="w-3 h-3" />}
                    >
                      Rotar
                    </Button>
                  </div>
                </div>

                <div className="md:col-span-4">
                  <label className="block text-[11px] font-semibold text-surface-500 mb-1">
                    URL de Webhook
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={ep.webhookUrl || "Sin webhook (solo API REST)"}
                    className="h-9 w-full px-2.5 text-[11px] font-mono rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-900 text-surface-700 dark:text-surface-300"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[11px] font-semibold text-surface-500 mb-1">
                    Webhook Secret (HMAC)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      readOnly
                      value={ep.webhookSecret || "—"}
                      className="h-9 w-full px-2.5 text-[11px] font-mono rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-900 text-surface-700 dark:text-surface-300"
                    />
                    {ep.webhookSecret && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-9 shrink-0"
                        onClick={() => {
                          navigator.clipboard.writeText(ep.webhookSecret!);
                          showToast("Secret copiado", "success");
                        }}
                        icon={<Copy className="w-3 h-3" />}
                      >
                        Copiar
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Conectar / Editar Sistema */}
      {formOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            onClick={() => setFormOpen(false)}
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-[1px] p-4 overflow-y-auto"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-2xl border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 p-5 shadow-2xl space-y-4 my-auto max-h-[90vh] overflow-y-auto"
            >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-surface-900 dark:text-white">
                {editing ? `Editar "${editing.name}"` : "Conectar nuevo sistema"}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1 rounded-lg text-surface-500 hover:bg-surface-100 dark:hover:bg-surface-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-surface-700 dark:text-surface-300 mb-1">
                  Tipo / Plantilla
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: "CUSTOM" as const, title: "Sistema propio / API", desc: "ERP, n8n, planilla o app externa" },
                    { id: "GRADIA" as const, title: "Gradia ERP", desc: "Preconfigura ruta de Gradia" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handlePresetChange(opt.id)}
                      className={`text-left p-2.5 rounded-xl border transition-colors ${
                        form.preset === opt.id
                          ? "border-primary-500 bg-primary-500/10 text-surface-900 dark:text-white"
                          : "border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-400"
                      }`}
                    >
                      <p className="font-semibold">{opt.title}</p>
                      <p className="text-[11px] opacity-80">{opt.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-surface-700 dark:text-surface-300 mb-1">
                  Nombre del sistema *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ej. Gradia ERP, Planilla Contable, n8n"
                  className="w-full px-3 py-2 rounded-xl border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-950 text-surface-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-surface-700 dark:text-surface-300 mb-1">
                  URL de Webhook (opcional)
                </label>
                <input
                  type="url"
                  value={form.webhookUrl}
                  onChange={(e) => setForm({ ...form, webhookUrl: e.target.value })}
                  placeholder="https://tu-sistema.com/api/webhooks/presenxa"
                  className="w-full px-3 py-2 rounded-xl border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-950 text-surface-900 dark:text-white font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-surface-700 dark:text-surface-300 mb-1">
                  Webhook Secret HMAC (si lo dejas vacío se genera automático)
                </label>
                <input
                  type="text"
                  value={form.webhookSecret}
                  onChange={(e) => setForm({ ...form, webhookSecret: e.target.value })}
                  placeholder="px_whsec_..."
                  className="w-full px-3 py-2 rounded-xl border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-950 text-surface-900 dark:text-white font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-surface-700 dark:text-surface-300 mb-1.5">
                  Eventos suscritos
                </label>
                <div className="space-y-1.5">
                  {AVAILABLE_EVENTS.map((ev) => (
                    <label key={ev.id} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.events.includes(ev.id)}
                        onChange={() => toggleEvent(ev.id)}
                        className="rounded border-surface-300"
                      />
                      <span className="font-mono text-[11px] text-surface-700 dark:text-surface-300">
                        {ev.id}
                      </span>
                      <span className="text-[11px] text-surface-500">— {ev.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" isLoading={saving}>
                  {editing ? "Guardar cambios" : "Crear conexión"}
                </Button>
              </div>
            </form>
          </div>
        </div>,
          document.body
        )}

      {/* Modal Documentación Payload & HMAC */}
      {docsOpen && (() => {
        const staffSyncBody = `{
  "staff": [
    {
      "documentId": "12345678",
      "firstName": "Ana",
      "lastName": "Pérez",
      "email": "ana.perez@empresa.pe",
      "phone": "999888777",
      "isActive": true
    }
  ]
}`;
        const hmacSnippet = `const expected = crypto
  .createHmac("sha256", WEBHOOK_SECRET)
  .update(rawBody)
  .digest("hex");
const valid = req.headers["x-presenxa-signature"] === expected;
const event = req.headers["x-presenxa-event"];
const deliveryId = req.headers["x-presenxa-delivery-id"];`;

        const payloadByEvent: Record<typeof docEventTab, string> = {
          ATTENDANCE_SCAN: `{
  "eventId": "evt_...",
  "eventType": "ATTENDANCE_SCAN",
  "organizationSlug": "${orgSlug || "mi-empresa"}",
  "attendanceId": "uuid-asistencia",
  "scanType": "ENTRADA",
  "date": "2026-12-03",
  "status": "PRESENTE",
  "entryTime": "2026-12-03T13:00:00.000Z",
  "lateMinutes": 0,
  "method": "QR",
  "locationName": "Sede Principal",
  "user": { "id": "...", "documentId": "12345678", "firstName": "Ana", "lastName": "Pérez", "email": "ana@empresa.pe" }
}`,
          ATTENDANCE_STATUS_CHANGED: `{
  "eventId": "evt_...",
  "eventType": "ATTENDANCE_STATUS_CHANGED",
  "organizationSlug": "${orgSlug || "mi-empresa"}",
  "attendanceId": "uuid-asistencia",
  "date": "2026-12-03",
  "previousStatus": "AUSENTE",
  "newStatus": "JUSTIFICADO",
  "notes": "[JUSTIFICACIÓN]: Descanso médico",
  "user": { "id": "...", "documentId": "12345678", "firstName": "Ana", "lastName": "Pérez", "email": "ana@empresa.pe" }
}`,
          EMPLOYEE_UPDATED: `{
  "eventId": "evt_...",
  "eventType": "EMPLOYEE_UPDATED",
  "action": "CREATED",
  "organizationSlug": "${orgSlug || "mi-empresa"}",
  "user": {
    "id": "...",
    "documentId": "12345678",
    "firstName": "Ana",
    "lastName": "Pérez",
    "email": "ana@empresa.pe",
    "role": "EMPLEADO",
    "isActive": true
  }
}`,
        };

        return typeof document !== "undefined"
          ? createPortal(
              <div
                onClick={() => setDocsOpen(false)}
                className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-[1px] p-4 overflow-y-auto"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-2xl rounded-2xl border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 p-5 shadow-2xl space-y-4 my-auto max-h-[85vh] overflow-y-auto"
                >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-surface-900 dark:text-white">
                  Contrato Estándar: API REST & Webhooks HMAC
                </h3>
                <button
                  type="button"
                  onClick={() => setDocsOpen(false)}
                  className="p-1 rounded-lg text-surface-500 hover:bg-surface-100 dark:hover:bg-surface-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4 text-xs text-surface-700 dark:text-surface-300">
                <div className="space-y-2">
                  <p className="font-semibold">
                    1. Endpoints REST (Header: <code className="font-mono text-primary-500">Authorization: Bearer &lt;API_KEY&gt;</code>)
                  </p>
                  <ul className="list-disc pl-5 space-y-1 font-mono text-[11px]">
                    <li>GET {baseUrl}/api/integrations/attendance?date=YYYY-MM-DD</li>
                    <li>POST {baseUrl}/api/integrations/staff/sync</li>
                  </ul>
                  <div className="relative">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] text-surface-500">Body JSON para POST /api/integrations/staff/sync (1–500 registros):</span>
                      <button
                        type="button"
                        onClick={() => copySnippet(staffSyncBody, "Body staff/sync")}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-primary-500 hover:underline"
                      >
                        <Copy className="w-3 h-3" /> Copiar
                      </button>
                    </div>
                    <pre className="p-3 rounded-xl bg-surface-950 text-amber-300 font-mono text-[11px] overflow-x-auto">
                      {staffSyncBody}
                    </pre>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">
                      2. Headers de Webhook y firma HMAC-SHA256
                    </p>
                    <button
                      type="button"
                      onClick={() => copySnippet(hmacSnippet, "Código HMAC")}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-primary-500 hover:underline"
                    >
                      <Copy className="w-3 h-3" /> Copiar
                    </button>
                  </div>
                  <p className="text-[11px] text-surface-500">
                    Headers enviados: <code className="font-mono">X-Presenxa-Event</code>,{" "}
                    <code className="font-mono">X-Presenxa-Delivery-Id</code> (idempotencia) y{" "}
                    <code className="font-mono">X-Presenxa-Signature</code>.
                  </p>
                  <pre className="p-3 rounded-xl bg-surface-950 text-emerald-300 font-mono text-[11px] overflow-x-auto">
                    {hmacSnippet}
                  </pre>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">3. Payload JSON por evento</p>
                    <button
                      type="button"
                      onClick={() => copySnippet(payloadByEvent[docEventTab], `Payload ${docEventTab}`)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-primary-500 hover:underline"
                    >
                      <Copy className="w-3 h-3" /> Copiar
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(["ATTENDANCE_SCAN", "ATTENDANCE_STATUS_CHANGED", "EMPLOYEE_UPDATED"] as const).map(
                      (ev) => (
                        <button
                          key={ev}
                          type="button"
                          onClick={() => setDocEventTab(ev)}
                          className={`px-2.5 py-1 rounded-lg font-mono text-[10.5px] border transition-colors ${
                            docEventTab === ev
                              ? "border-primary-500 bg-primary-500/15 text-primary-400 font-semibold"
                              : "border-surface-200 dark:border-surface-700 text-surface-500 hover:text-surface-800 dark:hover:text-surface-200"
                          }`}
                        >
                          {ev}
                        </button>
                      )
                    )}
                  </div>
                  <pre className="p-3 rounded-xl bg-surface-950 text-sky-300 font-mono text-[11px] overflow-x-auto">
                    {payloadByEvent[docEventTab]}
                  </pre>
                </div>
              </div>
            </div>
          </div>,
              document.body
            )
          : null;
      })()}
    </section>
  );
}
