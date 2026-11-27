"use client";

import { useState, useEffect } from "react";
import { Clock, CalendarClock, Sun, Moon, Layers, Check, Plus, MapPin, Loader2, CalendarDays, FileText } from "lucide-react";
import { clsx } from "clsx";
import { ModalShell } from "@/components/ui/ModalShell";
import { FormField, getFormInputClass } from "@/components/ui/FormField";
import { Button } from "@/components/ui/Button";
import { CustomSelect } from "@/components/ui/CustomSelect";

export interface DailyScheduleRuleInput {
  entryHour: number;
  entryMinute: number;
  exitHour: number;
  exitMinute: number;
  toleranceMinutes?: number | null;
  isSplit?: boolean;
  entryHour2?: number | null;
  entryMinute2?: number | null;
  exitHour2?: number | null;
  exitMinute2?: number | null;
  toleranceMinutes2?: number | null;
}

export interface ScheduleFormData {
  id?: string;
  name: string;
  workdaysMask: number;
  entryHour: number;
  entryMinute: number;
  exitHour: number;
  exitMinute: number;
  toleranceMinutes: number;
  isSplit?: boolean;
  entryHour2?: number | null;
  entryMinute2?: number | null;
  exitHour2?: number | null;
  exitMinute2?: number | null;
  toleranceMinutes2?: number | null;
  dailyRules?: Record<string, DailyScheduleRuleInput> | null;
  locationId?: string | null;
  isTemplate?: boolean;
  isActive?: boolean;
}

interface ScheduleFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: ScheduleFormData) => Promise<boolean>;
  initialData?: ScheduleFormData | null;
}

const DAYS_OF_WEEK = [
  { bit: 1, label: "Lun", fullLabel: "Lunes" },
  { bit: 2, label: "Mar", fullLabel: "Martes" },
  { bit: 4, label: "Mié", fullLabel: "Miércoles" },
  { bit: 8, label: "Jue", fullLabel: "Jueves" },
  { bit: 16, label: "Vie", fullLabel: "Viernes" },
  { bit: 32, label: "Sáb", fullLabel: "Sábado" },
  { bit: 64, label: "Dom", fullLabel: "Domingo" },
];

export function ScheduleFormModal({
  isOpen,
  onClose,
  onSave,
  initialData,
}: ScheduleFormModalProps) {
  const isEditing = !!initialData?.id;

  const [locations, setLocations] = useState<Array<{ id: string; name: string }>>([]);
  const [locationId, setLocationId] = useState("");
  const [name, setName] = useState("");
  const [workdaysMask, setWorkdaysMask] = useState(31); // Default Lun-Vie (1+2+4+8+16)
  const [isSplit, setIsSplit] = useState(false);

  // Tramo 1 (Mañana / Jornada Continua)
  const [entryTime, setEntryTime] = useState("08:00");
  const [exitTime, setExitTime] = useState("17:00");
  const [toleranceMinutes, setToleranceMinutes] = useState(10);

  // Tramo 2 (Tarde / Horario Partido)
  const [entryTime2, setEntryTime2] = useState("15:00");
  const [exitTime2, setExitTime2] = useState("19:00");
  const [toleranceMinutes2, setToleranceMinutes2] = useState(10);

  // Template flag
  const [isTemplate, setIsTemplate] = useState(false);

  // Per-day custom hours (Horario súper particular)
  const [useDailyRules, setUseDailyRules] = useState(false);
  const [dailyTimeMap, setDailyTimeMap] = useState<
    Record<string, { entry: string; exit: string; isSplit: boolean; entry2: string; exit2: string }>
  >({});

  const [nameError, setNameError] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (initialData) {
      setName(initialData.name || "");
      setWorkdaysMask(initialData.workdaysMask || 31);
      setIsSplit(Boolean(initialData.isSplit));

      setEntryTime(
        `${String(initialData.entryHour).padStart(2, "0")}:${String(
          initialData.entryMinute
        ).padStart(2, "0")}`
      );
      setExitTime(
        `${String(initialData.exitHour).padStart(2, "0")}:${String(
          initialData.exitMinute
        ).padStart(2, "0")}`
      );
      setToleranceMinutes(initialData.toleranceMinutes ?? 10);

      if (initialData.entryHour2 !== undefined && initialData.entryHour2 !== null) {
        setEntryTime2(
          `${String(initialData.entryHour2).padStart(2, "0")}:${String(
            initialData.entryMinute2 || 0
          ).padStart(2, "0")}`
        );
      } else {
        setEntryTime2("15:00");
      }

      if (initialData.exitHour2 !== undefined && initialData.exitHour2 !== null) {
        setExitTime2(
          `${String(initialData.exitHour2).padStart(2, "0")}:${String(
            initialData.exitMinute2 || 0
          ).padStart(2, "0")}`
        );
      } else {
        setExitTime2("19:00");
      }

      setToleranceMinutes2(initialData.toleranceMinutes2 ?? 10);
      setLocationId(initialData.locationId || "");
      setIsTemplate(initialData.isTemplate || false);

      const rawDaily = initialData.dailyRules;
      if (rawDaily && typeof rawDaily === "object" && Object.keys(rawDaily).length > 0) {
        setUseDailyRules(true);
        const mapped: Record<
          string,
          { entry: string; exit: string; isSplit: boolean; entry2: string; exit2: string }
        > = {};
        for (const [bitKey, rule] of Object.entries(rawDaily)) {
          if (!rule) continue;
          mapped[bitKey] = {
            entry: `${String(rule.entryHour).padStart(2, "0")}:${String(rule.entryMinute || 0).padStart(2, "0")}`,
            exit: `${String(rule.exitHour).padStart(2, "0")}:${String(rule.exitMinute || 0).padStart(2, "0")}`,
            isSplit: Boolean(rule.isSplit),
            entry2:
              rule.entryHour2 !== null && rule.entryHour2 !== undefined
                ? `${String(rule.entryHour2).padStart(2, "0")}:${String(rule.entryMinute2 || 0).padStart(2, "0")}`
                : "15:00",
            exit2:
              rule.exitHour2 !== null && rule.exitHour2 !== undefined
                ? `${String(rule.exitHour2).padStart(2, "0")}:${String(rule.exitMinute2 || 0).padStart(2, "0")}`
                : "19:00",
          };
        }
        setDailyTimeMap(mapped);
      } else {
        setUseDailyRules(false);
        setDailyTimeMap({});
      }
    } else {
      setName("");
      setWorkdaysMask(31);
      setIsSplit(false);
      setEntryTime("08:00");
      setExitTime("17:00");
      setToleranceMinutes(10);
      setEntryTime2("15:00");
      setExitTime2("19:00");
      setToleranceMinutes2(10);
      setLocationId("");
      setIsTemplate(false);
      setUseDailyRules(false);
      setDailyTimeMap({});
    }
    setNameError("");
    setError("");
  }, [initialData, isOpen]);

  useEffect(() => {
    if (isOpen && locations.length === 0) {
      fetch("/api/locations")
        .then((res) => res.json())
        .then((data) => {
          if (data.locations) setLocations(data.locations);
        })
        .catch((err) => console.error("Error fetching locations:", err));
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const toggleDay = (bit: number) => {
    if (workdaysMask & bit) {
      if (workdaysMask === bit) return;
      setWorkdaysMask(workdaysMask & ~bit);
    } else {
      setWorkdaysMask(workdaysMask | bit);
    }
  };

  const applyPreset = (mask: number) => {
    setWorkdaysMask(mask);
  };

  const handleToggleSplit = (split: boolean) => {
    setIsSplit(split);
    if (split && exitTime === "17:00") {
      setExitTime("13:00");
    } else if (!split && exitTime === "13:00") {
      setExitTime("17:00");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNameError("");
    setError("");

    if (!name.trim()) {
      setNameError("El nombre del turno o horario es obligatorio.");
      setError("El nombre del turno o horario es obligatorio.");
      return;
    }

    const [eH, eM] = entryTime.split(":").map(Number);
    const [xH, xM] = exitTime.split(":").map(Number);

    if (Number.isNaN(eH) || Number.isNaN(eM) || Number.isNaN(xH) || Number.isNaN(xM)) {
      setError("Por favor ingresa horas válidas para el Tramo 1.");
      return;
    }

    let eH2: number | null = null;
    let eM2: number | null = null;
    let xH2: number | null = null;
    let xM2: number | null = null;

    if (isSplit) {
      const [parsedEH2, parsedEM2] = entryTime2.split(":").map(Number);
      const [parsedXH2, parsedXM2] = exitTime2.split(":").map(Number);

      if (Number.isNaN(parsedEH2) || Number.isNaN(parsedEM2) || Number.isNaN(parsedXH2) || Number.isNaN(parsedXM2)) {
        setError("Por favor ingresa horas válidas para el Tramo 2 (turno partido).");
        return;
      }

      eH2 = parsedEH2;
      eM2 = parsedEM2;
      xH2 = parsedXH2;
      xM2 = parsedXM2;
    }

    let builtDailyRules: Record<string, DailyScheduleRuleInput> | null = null;
    if (useDailyRules) {
      builtDailyRules = {};
      for (const day of DAYS_OF_WEEK) {
        if ((workdaysMask & day.bit) === 0) continue;
        const bitKey = String(day.bit);
        const cfg = dailyTimeMap[bitKey] || {
          entry: entryTime,
          exit: exitTime,
          isSplit,
          entry2: entryTime2,
          exit2: exitTime2,
        };
        const [dEH, dEM] = cfg.entry.split(":").map(Number);
        const [dXH, dXM] = cfg.exit.split(":").map(Number);
        if (Number.isNaN(dEH) || Number.isNaN(dEM) || Number.isNaN(dXH) || Number.isNaN(dXM)) {
          setError(`Por favor ingresa horas válidas para ${day.fullLabel}.`);
          return;
        }
        let dEH2: number | null = null;
        let dEM2: number | null = null;
        let dXH2: number | null = null;
        let dXM2: number | null = null;
        if (cfg.isSplit) {
          const [pEH2, pEM2] = cfg.entry2.split(":").map(Number);
          const [pXH2, pXM2] = cfg.exit2.split(":").map(Number);
          if (Number.isNaN(pEH2) || Number.isNaN(pEM2) || Number.isNaN(pXH2) || Number.isNaN(pXM2)) {
            setError(`Por favor ingresa horas válidas para el Tramo 2 de ${day.fullLabel}.`);
            return;
          }
          dEH2 = pEH2;
          dEM2 = pEM2;
          dXH2 = pXH2;
          dXM2 = pXM2;
        }
        builtDailyRules[bitKey] = {
          entryHour: dEH,
          entryMinute: dEM,
          exitHour: dXH,
          exitMinute: dXM,
          toleranceMinutes: Number(toleranceMinutes) || 0,
          isSplit: cfg.isSplit,
          entryHour2: dEH2,
          entryMinute2: dEM2,
          exitHour2: dXH2,
          exitMinute2: dXM2,
          toleranceMinutes2: cfg.isSplit ? Number(toleranceMinutes2) || 0 : null,
        };
      }
    }

    setIsSubmitting(true);
    try {
      const success = await onSave({
        id: initialData?.id,
        name: name.trim(),
        workdaysMask,
        entryHour: eH,
        entryMinute: eM,
        exitHour: xH,
        exitMinute: xM,
        toleranceMinutes: Number(toleranceMinutes) || 0,
        isSplit,
        entryHour2: eH2,
        entryMinute2: eM2,
        exitHour2: xH2,
        exitMinute2: xM2,
        toleranceMinutes2: isSplit ? Number(toleranceMinutes2) || 0 : null,
        dailyRules: builtDailyRules,
        locationId: locationId || null,
        isTemplate,
      });
      if (success) {
        onClose();
      }
    } catch (err: any) {
      setError(err?.message || "Ocurrió un error al guardar el horario.");
    } finally {
      setIsSubmitting(false);
    }
  };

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
        form="schedule-form"
        variant="primary"
        size="lg"
        isLoading={isSubmitting}
        icon={isEditing ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
      >
        {isSubmitting
          ? "Guardando horario..."
          : isEditing
            ? "Actualizar Horario"
            : "Crear Horario"}
      </Button>
    </>
  );

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      preventClose={isSubmitting}
      closeOnBackdropClick={false}
      title={isEditing ? "Editar Turno / Horario" : "Nuevo Turno / Horario"}
      description="Define las horas de entrada, salida, modalidad continua o partida y tolerancias"
      icon={CalendarClock}
      iconVariant="primary"
      maxWidth="3xl"
      footer={footer}
    >
      <form onSubmit={handleSubmit} id="schedule-form" className="space-y-6 py-2" noValidate>
        {error && (
          <div
            role="alert"
            aria-live="polite"
            className="px-4 py-3 rounded-2xl bg-danger-500/15 border border-danger-500/30 text-danger-700 dark:text-danger-300 text-xs flex items-center gap-2 animate-shake"
          >
            <span className="w-2 h-2 rounded-full bg-danger-500 flex-shrink-0 animate-ping" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5">
          <FormField
            label="Nombre del Horario / Turno"
            icon={FileText}
            required
            error={nameError}
          >
            <input
              type="text"
              required
              placeholder="Ej: Turno Administrativo (8:00 AM - 5:00 PM)"
              value={name}
              onChange={(e) => {
                const val = e.target.value;
                setName(val);
                if (nameError) {
                  setNameError(!val.trim() ? "El nombre del turno o horario es obligatorio." : "");
                }
              }}
              onBlur={() =>
                setNameError(!name.trim() ? "El nombre del turno o horario es obligatorio." : "")
              }
              className={getFormInputClass({ hasLeftIcon: true, hasError: !!nameError })}
            />
          </FormField>

          <FormField label="Sede" icon={MapPin} optional>
            <CustomSelect
              value={locationId}
              onChange={setLocationId}
              options={[
                { value: "", label: "Aplicar a todas las sedes (Global)" },
                ...locations.map((loc) => ({ value: loc.id, label: loc.name })),
              ]}
              hasLeftIcon
            />
          </FormField>

          <div className="md:col-span-2 space-y-2">
            <label className="block text-xs font-semibold text-surface-900 dark:text-surface-100">
              Tipo de Jornada
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => handleToggleSplit(false)}
                className={clsx(
                  "p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3",
                  !isSplit
                    ? "bg-primary-50 dark:bg-primary-500/10 border-primary-500 text-primary-900 dark:text-primary-100 shadow-sm ring-1 ring-primary-500/50"
                    : "bg-surface-50 dark:bg-surface-800 border-surface-200 dark:border-white/10 text-surface-600 dark:text-surface-400 hover:text-surface-900 hover:bg-surface-100 dark:hover:text-white dark:hover:bg-white/5"
                )}
              >
                <div
                  className={clsx(
                    "p-2 rounded-xl",
                    !isSplit ? "bg-primary-500 text-white" : "bg-surface-200 dark:bg-white/10 text-surface-500 dark:text-surface-400"
                  )}
                >
                  <Sun className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold">Jornada Continua</p>
                  <p className="text-[11px] opacity-70">1 Entrada y 1 Salida por día</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleToggleSplit(true)}
                className={clsx(
                  "p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3",
                  isSplit
                    ? "bg-primary-50 dark:bg-primary-500/10 border-primary-500 text-primary-900 dark:text-primary-100 shadow-sm ring-1 ring-primary-500/50"
                    : "bg-surface-50 dark:bg-surface-800 border-surface-200 dark:border-white/10 text-surface-600 dark:text-surface-400 hover:text-surface-900 hover:bg-surface-100 dark:hover:text-white dark:hover:bg-white/5"
                )}
              >
                <div
                  className={clsx(
                    "p-2 rounded-xl",
                    isSplit ? "bg-primary-500 text-white" : "bg-surface-200 dark:bg-white/10 text-surface-500 dark:text-surface-400"
                  )}
                >
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold">Horario Partido / Doble Turno</p>
                  <p className="text-[11px] opacity-70">2 Tramos (4 marcaciones con receso)</p>
                </div>
              </button>
            </div>
          </div>

          <div className="md:col-span-2 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="text-xs font-semibold text-surface-900 dark:text-surface-100 flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-surface-500" />
                Días Laborables de la Semana
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPreset(31)}
                  className={clsx(
                    "text-xs px-2.5 py-1 rounded-lg font-medium border transition-colors cursor-pointer",
                    workdaysMask === 31
                      ? "bg-primary-100 dark:bg-primary-500/20 text-primary-700 dark:text-primary-300 border-primary-300 dark:border-primary-500/40"
                      : "bg-surface-100 dark:bg-white/5 text-surface-600 dark:text-surface-400 border-surface-200 dark:border-white/10 hover:text-surface-900 dark:hover:text-white hover:bg-surface-200 dark:hover:bg-white/10"
                  )}
                >
                  Lun - Vie
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset(63)}
                  className={clsx(
                    "text-xs px-2.5 py-1 rounded-lg font-medium border transition-colors cursor-pointer",
                    workdaysMask === 63
                      ? "bg-primary-100 dark:bg-primary-500/20 text-primary-700 dark:text-primary-300 border-primary-300 dark:border-primary-500/40"
                      : "bg-surface-100 dark:bg-white/5 text-surface-600 dark:text-surface-400 border-surface-200 dark:border-white/10 hover:text-surface-900 dark:hover:text-white hover:bg-surface-200 dark:hover:bg-white/10"
                  )}
                >
                  Lun - Sáb
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset(127)}
                  className={clsx(
                    "text-xs px-2.5 py-1 rounded-lg font-medium border transition-colors cursor-pointer",
                    workdaysMask === 127
                      ? "bg-primary-100 dark:bg-primary-500/20 text-primary-700 dark:text-primary-300 border-primary-300 dark:border-primary-500/40"
                      : "bg-surface-100 dark:bg-white/5 text-surface-600 dark:text-surface-400 border-surface-200 dark:border-white/10 hover:text-surface-900 dark:hover:text-white hover:bg-surface-200 dark:hover:bg-white/10"
                  )}
                >
                  Todos
                </button>
              </div>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5 sm:gap-2">
              {DAYS_OF_WEEK.map((d) => {
                const isSelected = Boolean(workdaysMask & d.bit);
                return (
                  <button
                    key={d.bit}
                    type="button"
                    onClick={() => toggleDay(d.bit)}
                    className={clsx(
                      "py-2.5 rounded-xl text-xs font-semibold flex flex-col items-center justify-center transition-all cursor-pointer border",
                      isSelected
                        ? "bg-primary-500 text-white shadow-sm border-primary-600"
                        : "bg-surface-50 dark:bg-white/5 text-surface-500 dark:text-surface-400 hover:text-surface-800 dark:hover:text-surface-200 hover:bg-surface-100 dark:hover:bg-white/10 border-surface-200 dark:border-white/10"
                    )}
                  >
                    <span>{d.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="md:col-span-2 p-4 rounded-2xl bg-surface-50 dark:bg-surface-900/50 border border-surface-200 dark:border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sun className="w-4 h-4 text-warning-500" />
                <h4 className="text-xs font-bold text-surface-900 dark:text-white uppercase tracking-wider">
                  {isSplit ? "Tramo 1 (Turno Mañana)" : "Horario de la Jornada"}
                </h4>
              </div>
              <div className="flex items-center gap-2">
                {(() => {
                  const [eH, eM] = entryTime.split(":").map(Number);
                  const [xH, xM] = exitTime.split(":").map(Number);
                  if (!Number.isNaN(eH) && !Number.isNaN(xH) && xH * 60 + xM <= eH * 60 + eM) {
                    const mins = 24 * 60 - (eH * 60 + eM) + (xH * 60 + xM);
                    const hrs = Math.floor(mins / 60);
                    const rem = mins % 60;
                    const durText = rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
                    return (
                      <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-semibold border border-indigo-200 dark:border-indigo-500/30">
                        <Moon className="w-3 h-3" />
                        Turno Nocturno (+1 día · {durText})
                      </span>
                    );
                  }
                  return null;
                })()}
                {isSplit && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-warning-100 dark:bg-warning-500/15 text-warning-700 dark:text-warning-300 font-semibold border border-warning-200 dark:border-warning-500/30">
                    Bloque 1
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Hora de Entrada" icon={Clock} required>
                <input
                  type="time"
                  required
                  value={entryTime}
                  onChange={(e) => setEntryTime(e.target.value)}
                  className={getFormInputClass({ hasLeftIcon: true, className: "font-mono [color-scheme:light] dark:[color-scheme:dark]" })}
                />
              </FormField>

              <FormField
                label={isSplit ? "Hora de Salida (Inicio Receso)" : "Hora de Salida Oficial"}
                icon={Clock}
                required
              >
                <input
                  type="time"
                  required
                  value={exitTime}
                  onChange={(e) => setExitTime(e.target.value)}
                  className={getFormInputClass({ hasLeftIcon: true, className: "font-mono [color-scheme:light] dark:[color-scheme:dark]" })}
                />
              </FormField>
            </div>

            <div className="flex items-center justify-between pt-1 border-t border-surface-200 dark:border-white/10 mt-2">
              <label className="text-xs text-surface-600 dark:text-surface-400 font-medium">
                Tolerancia de Tardanza Tramo 1:
              </label>
              <div className="flex items-center gap-1.5 mt-2">
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={toleranceMinutes}
                  onChange={(e) =>
                    setToleranceMinutes(Math.max(0, Number.parseInt(e.target.value) || 0))
                  }
                  className="w-16 px-2 py-1.5 rounded-lg bg-white dark:bg-surface-850 border border-surface-200 dark:border-white/10 text-surface-900 dark:text-white text-xs font-mono text-center outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
                />
                <span className="text-xs text-surface-500 dark:text-surface-500 font-medium">minutos</span>
              </div>
            </div>
          </div>

          {isSplit && (
            <div className="md:col-span-2 p-4 rounded-2xl bg-info-50 dark:bg-info-900/10 border border-info-200 dark:border-info-500/20 space-y-4 animate-[fade-in_0.2s_ease-out]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Moon className="w-4 h-4 text-info-500" />
                  <h4 className="text-xs font-bold text-surface-900 dark:text-white uppercase tracking-wider">
                    Tramo 2 (Turno Tarde)
                  </h4>
                </div>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-info-100 dark:bg-info-500/20 text-info-700 dark:text-info-300 font-semibold border border-info-200 dark:border-info-500/30">
                  Bloque 2
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="Hora de Retorno (Entrada Tarde)" icon={Clock} required={isSplit}>
                  <input
                    type="time"
                    required={isSplit}
                    value={entryTime2}
                    onChange={(e) => setEntryTime2(e.target.value)}
                    className={getFormInputClass({ hasLeftIcon: true, className: "font-mono [color-scheme:light] dark:[color-scheme:dark]" })}
                  />
                </FormField>

                <FormField label="Hora de Salida Final" icon={Clock} required={isSplit}>
                  <input
                    type="time"
                    required={isSplit}
                    value={exitTime2}
                    onChange={(e) => setExitTime2(e.target.value)}
                    className={getFormInputClass({ hasLeftIcon: true, className: "font-mono [color-scheme:light] dark:[color-scheme:dark]" })}
                  />
                </FormField>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-info-200/50 dark:border-info-500/20 mt-2">
                <label className="text-xs text-surface-600 dark:text-surface-400 font-medium">
                  Tolerancia de Tardanza Tramo 2:
                </label>
                <div className="flex items-center gap-1.5 mt-2">
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={toleranceMinutes2}
                    onChange={(e) =>
                      setToleranceMinutes2(Math.max(0, Number.parseInt(e.target.value) || 0))
                    }
                    className="w-16 px-2 py-1.5 rounded-lg bg-white dark:bg-surface-850 border border-surface-200 dark:border-white/10 text-surface-900 dark:text-white text-xs font-mono text-center outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
                  />
                  <span className="text-xs text-surface-500 dark:text-surface-500 font-medium">minutos</span>
                </div>
              </div>
            </div>
          )}

          {/* Horas personalizadas por día de la semana */}
          <div className="md:col-span-2 p-4 rounded-2xl bg-surface-50 dark:bg-white/5 border border-surface-200 dark:border-white/10 space-y-3">
            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                id="useDailyRules"
                checked={useDailyRules}
                onChange={(e) => {
                  const enabled = e.target.checked;
                  setUseDailyRules(enabled);
                  if (enabled) {
                    setDailyTimeMap((prev) => {
                      const next = { ...prev };
                      for (const day of DAYS_OF_WEEK) {
                        const k = String(day.bit);
                        if (!next[k]) {
                          next[k] = {
                            entry: entryTime,
                            exit: exitTime,
                            isSplit,
                            entry2: entryTime2,
                            exit2: exitTime2,
                          };
                        }
                      }
                      return next;
                    });
                  }
                }}
                className="mt-0.5 w-5 h-5 rounded-md bg-white dark:bg-surface-850 border-surface-300 dark:border-white/20 text-primary-500 focus:ring-primary-500/20 cursor-pointer"
              />
              <label htmlFor="useDailyRules" className="text-sm text-surface-700 dark:text-surface-300 font-medium cursor-pointer select-none flex-1">
                <span className="block text-surface-900 dark:text-white font-semibold">
                  Personalizar horas distintas por día de la semana
                </span>
                <span className="text-xs text-surface-500 dark:text-surface-400 block mt-0.5">
                  Ideal para horarios particulares que se repiten cada semana (ej. Lun 08:00–14:00, Mar 14:00–22:00).
                </span>
              </label>
            </div>

            {useDailyRules && (
              <div className="space-y-2 pt-2 border-t border-surface-200 dark:border-white/10">
                {DAYS_OF_WEEK.filter((d) => Boolean(workdaysMask & d.bit)).map((day) => {
                  const bitKey = String(day.bit);
                  const cfg = dailyTimeMap[bitKey] || {
                    entry: entryTime,
                    exit: exitTime,
                    isSplit,
                    entry2: entryTime2,
                    exit2: exitTime2,
                  };
                  const updateDayCfg = (patch: Partial<typeof cfg>) => {
                    setDailyTimeMap((prev) => ({
                      ...prev,
                      [bitKey]: { ...cfg, ...patch },
                    }));
                  };

                  return (
                    <div
                      key={bitKey}
                      className="p-2.5 rounded-xl bg-white dark:bg-surface-900 border border-surface-200 dark:border-white/10 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-surface-900 dark:text-white w-20">
                          {day.fullLabel}
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap flex-1">
                          <input
                            type="time"
                            aria-label={`Entrada ${day.fullLabel}`}
                            value={cfg.entry}
                            onChange={(e) => updateDayCfg({ entry: e.target.value })}
                            className="px-2 py-1.5 rounded-lg bg-surface-50 dark:bg-surface-850 border border-surface-200 dark:border-white/10 text-xs font-mono text-surface-900 dark:text-white [color-scheme:light] dark:[color-scheme:dark]"
                          />
                          <span className="text-xs text-surface-400">a</span>
                          <input
                            type="time"
                            aria-label={`Salida ${day.fullLabel}`}
                            value={cfg.exit}
                            onChange={(e) => updateDayCfg({ exit: e.target.value })}
                            className="px-2 py-1.5 rounded-lg bg-surface-50 dark:bg-surface-850 border border-surface-200 dark:border-white/10 text-xs font-mono text-surface-900 dark:text-white [color-scheme:light] dark:[color-scheme:dark]"
                          />
                          <label className="ml-auto inline-flex items-center gap-1.5 text-[11px] font-medium text-surface-600 dark:text-surface-400 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={cfg.isSplit}
                              onChange={(e) => updateDayCfg({ isSplit: e.target.checked })}
                              className="w-3.5 h-3.5 rounded text-primary-500"
                            />
                            Partido
                          </label>
                        </div>
                      </div>
                      {cfg.isSplit && (
                        <div className="flex items-center gap-1.5 pl-0 sm:pl-22 text-xs">
                          <span className="text-[11px] font-semibold text-info-600 dark:text-info-400">Tramo 2:</span>
                          <input
                            type="time"
                            aria-label={`Entrada Tramo 2 ${day.fullLabel}`}
                            value={cfg.entry2}
                            onChange={(e) => updateDayCfg({ entry2: e.target.value })}
                            className="px-2 py-1 rounded-lg bg-info-50/50 dark:bg-info-950/30 border border-info-200 dark:border-info-500/30 text-xs font-mono text-surface-900 dark:text-white [color-scheme:light] dark:[color-scheme:dark]"
                          />
                          <span className="text-xs text-surface-400">a</span>
                          <input
                            type="time"
                            aria-label={`Salida Tramo 2 ${day.fullLabel}`}
                            value={cfg.exit2}
                            onChange={(e) => updateDayCfg({ exit2: e.target.value })}
                            className="px-2 py-1 rounded-lg bg-info-50/50 dark:bg-info-950/30 border border-info-200 dark:border-info-500/30 text-xs font-mono text-surface-900 dark:text-white [color-scheme:light] dark:[color-scheme:dark]"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="md:col-span-2 flex items-center space-x-3 p-4 rounded-2xl bg-surface-50 dark:bg-white/5 border border-surface-200 dark:border-white/10">
            <input
              type="checkbox"
              id="isTemplate"
              checked={isTemplate}
              onChange={(e) => setIsTemplate(e.target.checked)}
              className="w-5 h-5 rounded-md bg-white dark:bg-surface-850 border-surface-300 dark:border-white/20 text-primary-500 focus:ring-primary-500/20 cursor-pointer"
            />
            <label htmlFor="isTemplate" className="text-sm text-surface-700 dark:text-surface-300 font-medium cursor-pointer select-none flex-1">
              <span className="block text-surface-900 dark:text-white font-semibold">Guardar como Plantilla Base</span>
              <span className="text-xs text-surface-500 dark:text-surface-400 block mt-0.5">No se asignará directamente, servirá para clonar horarios rápidamente.</span>
            </label>
          </div>
        </div>
      </form>
    </ModalShell>
  );
}
