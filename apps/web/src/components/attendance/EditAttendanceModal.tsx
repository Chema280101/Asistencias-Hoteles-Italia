"use client";

import { useState, useEffect } from "react";
import {
  Clock,
  Edit3,
  ShieldAlert,
  Loader2,
  Sun,
  Moon,
  Check,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  FileCheck,
  FileText,
  Calendar,
} from "lucide-react";
import { AttendanceStatus } from "@asistencias/db";
import { format } from "date-fns";
import { clsx } from "clsx";
import { ModalShell } from "@/components/ui/ModalShell";
import { FormField, formTextareaBaseClass, getFormInputClass } from "@/components/ui/FormField";
import { Button } from "@/components/ui/Button";
import { CustomSelect } from "@/components/ui/CustomSelect";

interface EditAttendanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  attendance: {
    id: string;
    userName?: string;
    date?: string;
    status?: AttendanceStatus;
    entryTime?: string | null;
    exitTime?: string | null;
    entryTime2?: string | null;
    exitTime2?: string | null;
    originalEntryTime?: string | null;
    originalExitTime?: string | null;
    isManualEdited?: boolean;
    notes?: string | null;
    lateMinutes?: number | null;
    lateMinutes2?: number | null;
  } | null;
  onSuccess: () => void;
}

export function EditAttendanceModal({
  isOpen,
  onClose,
  attendance,
  onSuccess,
}: EditAttendanceModalProps) {
  const [userName, setUserName] = useState("");
  const [date, setDate] = useState("");
  const [status, setStatus] = useState<AttendanceStatus>(AttendanceStatus.PRESENTE);
  const [entryTime, setEntryTime] = useState("");
  const [exitTime, setExitTime] = useState("");
  const [entryTime2, setEntryTime2] = useState("");
  const [exitTime2, setExitTime2] = useState("");
  const [notes, setNotes] = useState("");
  const [lateMinutes, setLateMinutes] = useState(0);
  const [lateMinutes2, setLateMinutes2] = useState(0);
  const [originalEntryTime, setOriginalEntryTime] = useState<string | null>(null);
  const [originalExitTime, setOriginalExitTime] = useState<string | null>(null);
  const [isManualEdited, setIsManualEdited] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen || !attendance) return;

    if (attendance.userName) setUserName(attendance.userName);
    if (attendance.date) setDate(attendance.date);
    if (attendance.status) setStatus(attendance.status);
    if (attendance.entryTime !== undefined) {
      setEntryTime(attendance.entryTime ? format(new Date(attendance.entryTime), "HH:mm") : "");
    }
    if (attendance.exitTime !== undefined) {
      setExitTime(attendance.exitTime ? format(new Date(attendance.exitTime), "HH:mm") : "");
    }
    if (attendance.entryTime2 !== undefined) {
      setEntryTime2(attendance.entryTime2 ? format(new Date(attendance.entryTime2), "HH:mm") : "");
    }
    if (attendance.exitTime2 !== undefined) {
      setExitTime2(attendance.exitTime2 ? format(new Date(attendance.exitTime2), "HH:mm") : "");
    }
    if (attendance.notes !== undefined) setNotes(attendance.notes || "");
    if (attendance.lateMinutes !== undefined) setLateMinutes(attendance.lateMinutes || 0);
    if (attendance.lateMinutes2 !== undefined) setLateMinutes2(attendance.lateMinutes2 || 0);
    setOriginalEntryTime(attendance.originalEntryTime || null);
    setOriginalExitTime(attendance.originalExitTime || null);
    setIsManualEdited(Boolean(attendance.isManualEdited));

    // If attendance object lacks details, fetch full record by ID
    if (!attendance.userName || !attendance.status || attendance.entryTime === undefined) {
      setIsLoadingData(true);
      fetch(`/api/attendance/${attendance.id}`)
        .then((res) => res.json())
        .then((resData) => {
          if (resData.attendance) {
            const att = resData.attendance;
            setUserName(`${att.user?.firstName || ""} ${att.user?.lastName || ""}`.trim());
            setDate(att.date ? format(new Date(att.date), "yyyy-MM-dd") : "");
            setStatus(att.status);
            setEntryTime(att.entryTime ? format(new Date(att.entryTime), "HH:mm") : "");
            setExitTime(att.exitTime ? format(new Date(att.exitTime), "HH:mm") : "");
            setEntryTime2(att.entryTime2 ? format(new Date(att.entryTime2), "HH:mm") : "");
            setExitTime2(att.exitTime2 ? format(new Date(att.exitTime2), "HH:mm") : "");
            setNotes(att.notes || "");
            setLateMinutes(att.lateMinutes || 0);
            setLateMinutes2(att.lateMinutes2 || 0);
            setOriginalEntryTime(att.originalEntryTime || null);
            setOriginalExitTime(att.originalExitTime || null);
            setIsManualEdited(Boolean(att.isManualEdited));
          }
        })
        .catch((err) => console.error("Error cargando registro:", err))
        .finally(() => setIsLoadingData(false));
    }
    setError("");
  }, [attendance, isOpen]);

  if (!isOpen || !attendance) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError("");

    try {
      const res = await fetch(`/api/attendance/${attendance.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          entryTime: entryTime || null,
          exitTime: exitTime || null,
          entryTime2: entryTime2 || null,
          exitTime2: exitTime2 || null,
          notes: notes.trim(),
          lateMinutes,
          lateMinutes2,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al actualizar");

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || "Error al actualizar registro");
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClass = getFormInputClass({ hasLeftIcon: true, className: "font-mono" });

  const footer = (
    <>
      <Button
        type="button"
        variant="secondary"
        size="lg"
        onClick={onClose}
        disabled={isSubmitting}
      >
        Cancelar
      </Button>
      <Button
        type="submit"
        form="edit-attendance-form"
        variant="primary"
        size="lg"
        isLoading={isSubmitting}
        icon={<Check className="w-4 h-4" />}
      >
        {isSubmitting ? "Guardando..." : "Guardar Ajuste"}
      </Button>
    </>
  );

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      preventClose={isSubmitting}
      closeOnBackdropClick={!isSubmitting}
      title="Editar Registro de Asistencia"
      description={
        isLoadingData
          ? "Cargando datos de la marcación..."
          : `Colaborador: ${userName || attendance.userName || "Colaborador"} · Fecha: ${date || attendance.date || ""}`
      }
      icon={Edit3}
      iconVariant="primary"
      maxWidth="3xl"
      footer={footer}
    >
      <form onSubmit={handleSubmit} id="edit-attendance-form" className="space-y-6 py-2">
        {error && (
          <div className="px-4 py-3 rounded-2xl bg-danger-500/10 border border-danger-500/25 text-danger-700 dark:text-danger-300 text-xs flex items-center gap-2.5 animate-shake">
            <span className="w-2 h-2 rounded-full bg-danger-500 flex-shrink-0 animate-ping" />
            <span>{error}</span>
          </div>
        )}

        {/* Section 1: Estado General */}
        <div className="rounded-2xl p-5 bg-surface-50 dark:bg-surface-900/40 border border-surface-200 dark:border-white/10 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-surface-200 dark:border-white/5">
            <Clock className="w-4 h-4 text-primary-500" />
            <h4 className="text-xs font-bold text-surface-900 dark:text-surface-200 uppercase tracking-wider">
              1. Estado Oficial de la Asistencia
            </h4>
          </div>

          <FormField label="Estado Calculado / Manual" icon={CheckCircle2}>
            <CustomSelect
              value={status}
              onChange={(val) => setStatus(val as AttendanceStatus)}
              hasLeftIcon
              options={[
                { value: AttendanceStatus.PRESENTE, label: "Presente (Completado)", badge: "OK", icon: CheckCircle2 },
                { value: AttendanceStatus.TARDE, label: "Tardanza", badge: "Tarde", icon: AlertTriangle },
                { value: AttendanceStatus.AUSENTE, label: "Ausente (Falta)", badge: "Falta", icon: XCircle },
                { value: AttendanceStatus.ABANDONO_PUESTO, label: "Abandono de Puesto", icon: ShieldAlert },
                { value: AttendanceStatus.INCOMPLETO, label: "Incompleto (Sin salida)", icon: Clock },
                { value: AttendanceStatus.PENDIENTE, label: "Pendiente (En curso)", icon: Clock },
                { value: AttendanceStatus.JUSTIFICADO, label: "Justificado", icon: FileCheck },
                { value: AttendanceStatus.PERMISO, label: "Permiso", icon: Calendar },
              ]}
            />
          </FormField>
        </div>

        {/* Section 2: Tramo 1 */}
        <div className="rounded-2xl p-5 bg-warning-50 dark:bg-warning-500/5 border border-warning-200 dark:border-warning-500/20 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-warning-200/50 dark:border-warning-500/10 flex-wrap">
            <div className="flex items-center gap-2">
              <Sun className="w-4 h-4 text-warning-500" aria-hidden="true" />
              <h4 className="text-xs font-bold text-warning-800 dark:text-warning-300 uppercase tracking-wider">
                2. Tramo 1 (Turno Mañana / Jornada Continua)
              </h4>
            </div>
            {entryTime && exitTime && exitTime <= entryTime && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30">
                <Moon className="w-3 h-3" />
                Turno Nocturno (+1 día · Salida al día siguiente)
              </span>
            )}
          </div>

          {isManualEdited && (originalEntryTime || originalExitTime) && (
            <div className="px-3.5 py-2.5 rounded-xl bg-amber-100/80 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 text-[11px] text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 flex-shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                <strong>Respaldo Original (Kiosko):</strong>{" "}
                {originalEntryTime ? `Entrada ${format(new Date(originalEntryTime), "HH:mm")}` : "Sin entrada original"}
                {" · "}
                {originalExitTime ? `Salida ${format(new Date(originalExitTime), "HH:mm")}` : "Sin salida original"}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Hora de Entrada (T1)" icon={Clock}>
              <input
                type="time"
                value={entryTime}
                onChange={(e) => setEntryTime(e.target.value)}
                className={clsx(inputClass, "[color-scheme:light] dark:[color-scheme:dark]")}
              />
            </FormField>
            <FormField label="Hora de Salida (T1 / Salida Continua)" icon={Clock}>
              <input
                type="time"
                value={exitTime}
                onChange={(e) => setExitTime(e.target.value)}
                className={clsx(inputClass, "[color-scheme:light] dark:[color-scheme:dark]")}
              />
            </FormField>
          </div>

          <FormField label="Minutos de Tardanza en Tramo 1" icon={AlertTriangle}>
            <input
              type="number"
              min={0}
              value={lateMinutes}
              onChange={(e) => setLateMinutes(Math.max(0, Number.parseInt(e.target.value) || 0))}
              className={inputClass}
            />
          </FormField>
        </div>

        {/* Section 3: Tramo 2 (Horario Partido) */}
        <div className="rounded-2xl p-5 bg-info-50 dark:bg-info-500/5 border border-info-200 dark:border-info-500/20 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-info-200/50 dark:border-info-500/10">
            <div className="flex items-center gap-2">
              <Moon className="w-4 h-4 text-info-500" aria-hidden="true" />
              <h4 className="text-xs font-bold text-info-800 dark:text-info-300 uppercase tracking-wider">
                3. Tramo 2 (Turno Tarde / Retorno de Receso)
              </h4>
            </div>
            <span className="text-[11px] text-info-600 dark:text-info-400 italic font-medium">Opcional (solo horario partido)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Hora de Entrada (T2)" icon={Clock}>
              <input
                type="time"
                value={entryTime2}
                onChange={(e) => setEntryTime2(e.target.value)}
                className={clsx(inputClass, "[color-scheme:light] dark:[color-scheme:dark]")}
              />
            </FormField>
            <FormField label="Hora de Salida Final (T2)" icon={Clock}>
              <input
                type="time"
                value={exitTime2}
                onChange={(e) => setExitTime2(e.target.value)}
                className={clsx(inputClass, "[color-scheme:light] dark:[color-scheme:dark]")}
              />
            </FormField>
          </div>

          <FormField label="Minutos de Tardanza en Tramo 2" icon={AlertTriangle}>
            <input
              type="number"
              min={0}
              value={lateMinutes2}
              onChange={(e) => setLateMinutes2(Math.max(0, Number.parseInt(e.target.value) || 0))}
              className={inputClass}
            />
          </FormField>
        </div>

        {/* Section 4: Auditoría y Justificación */}
        <div className="rounded-2xl p-5 bg-surface-50 dark:bg-surface-900/40 border border-surface-200 dark:border-white/10 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-surface-200 dark:border-white/5">
            <ShieldAlert className="w-4 h-4 text-warning-500" aria-hidden="true" />
            <h4 className="text-xs font-bold text-surface-900 dark:text-surface-200 uppercase tracking-wider">
              4. Notas de Auditoría y Justificación
            </h4>
          </div>

          <FormField label="Motivo del Ajuste Manual" icon={FileText} optional>
            <textarea
              rows={3}
              placeholder="Indica la justificación o motivo del ajuste manual realizado por el administrador..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={clsx(formTextareaBaseClass, "pl-10")}
            />
          </FormField>
        </div>
      </form>
    </ModalShell>
  );
}
