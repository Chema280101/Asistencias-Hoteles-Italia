"use client";

import { useState, useEffect, useMemo } from "react";
import { format, addDays, startOfWeek, endOfWeek, isSameDay, getDay } from "date-fns";
import { es } from "date-fns/locale";
import { PageHeader } from "@/components/ui/PageHeader";
import { ArrowLeft, ChevronLeft, ChevronRight, Loader2, Calendar as CalendarIcon, X, Building, FolderTree, Search, Pencil, Copy } from "lucide-react";
import Link from "next/link";
import { useToast } from "@/providers/ToastProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";

interface DailyRuleInfo {
  entryHour: number;
  entryMinute: number;
  exitHour: number;
  exitMinute: number;
  isSplit?: boolean;
}

interface ScheduleInfo {
  id: string;
  name: string;
  entryHour: number;
  entryMinute: number;
  exitHour: number;
  exitMinute: number;
  isSplit?: boolean;
  workdaysMask?: number;
  dailyRules?: Record<string, DailyRuleInfo> | null;
}

interface UserMatrix {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  location?: { id: string; name: string } | null;
  department?: { id: string; name: string } | null;
  additionalLocations?: Array<{ location: { id: string; name: string } }>;
  additionalDepartments?: Array<{ department: { id: string; name: string } }>;
  userSchedules: { schedule: ScheduleInfo; validUntil: string | null }[];
  shiftOverrides: {
    date: string;
    isDayOff?: boolean;
    department?: { id: string; name: string } | null;
    schedule: ScheduleInfo | null;
  }[];
}

function resolveDailyHours(schedule: ScheduleInfo, bitMap: number): ScheduleInfo {
  const rule = schedule.dailyRules?.[String(bitMap)];
  if (!rule || typeof rule.entryHour !== "number" || typeof rule.exitHour !== "number") {
    return schedule;
  }
  return {
    ...schedule,
    entryHour: rule.entryHour,
    entryMinute: rule.entryMinute ?? 0,
    exitHour: rule.exitHour,
    exitMinute: rule.exitMinute ?? 0,
    isSplit: Boolean(rule.isSplit),
  };
}

export default function MatrizRotacionPage() {
  const { toast } = useToast();

  const [weekStart, setWeekStart] = useState<Date>(startOfWeek(new Date(), { weekStartsOn: 1 })); // Monday
  const [weekEnd, setWeekEnd] = useState<Date>(endOfWeek(new Date(), { weekStartsOn: 1 }));
  
  const [users, setUsers] = useState<UserMatrix[]>([]);
  const [schedules, setSchedules] = useState<ScheduleInfo[]>([]);
  const [locations, setLocations] = useState<Array<{ id: string; name: string }>>([]);
  const [departments, setDepartments] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedLocation, setSelectedLocation] = useState<string>("ALL");
  const [selectedDepartment, setSelectedDepartment] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  
  const [editingCell, setEditingCell] = useState<{ userId: string; date: Date } | null>(null);
  const [editingDeptId, setEditingDeptId] = useState<string>("");
  const [isCopyingWeek, setIsCopyingWeek] = useState(false);
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(0);
  const [mobileViewMode, setMobileViewMode] = useState<"day" | "table">("day");
  
  // Array of 7 days
  const days = useMemo(() => {
    return Array.from({ length: 7 }).map((_, i) => addDays(weekStart, i));
  }, [weekStart]);

  const isCurrentWeek = useMemo(() => {
    const currentMonday = startOfWeek(new Date(), { weekStartsOn: 1 });
    return isSameDay(weekStart, currentMonday);
  }, [weekStart]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => {
      const fullName = `${u.firstName} ${u.lastName}`.toLowerCase();
      return fullName.includes(q) || u.email.toLowerCase().includes(q);
    });
  }, [users, searchQuery]);

  useEffect(() => {
    Promise.all([
      fetch("/api/locations").then((r) => r.json()),
      fetch("/api/departments").then((r) => r.json()),
    ])
      .then(([locData, deptData]) => {
        if (locData.locations) setLocations(locData.locations);
        if (deptData.departments) setDepartments(deptData.departments);
      })
      .catch((err) => console.error("Error loading filter data:", err));
  }, []);

  useEffect(() => {
    fetchData();
  }, [weekStart, selectedLocation, selectedDepartment]);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const startStr = format(weekStart, 'yyyy-MM-dd');
      const endStr = format(weekEnd, 'yyyy-MM-dd');
      
      const params = new URLSearchParams({
        startDate: startStr,
        endDate: endStr,
      });
      if (selectedLocation !== "ALL") params.append("locationId", selectedLocation);
      if (selectedDepartment !== "ALL") params.append("departmentId", selectedDepartment);

      const [matrixRes, schedRes] = await Promise.all([
        fetch(`/api/schedules/matrix?${params.toString()}`),
        fetch("/api/schedules")
      ]);
      
      const matrixData = await matrixRes.json();
      const schedData = await schedRes.json();
      
      if (matrixData.users) setUsers(matrixData.users);
      if (schedData.schedules) {
        setSchedules(schedData.schedules.filter((s: any) => !s.isTemplate && s.isActive));
      }
    } catch (error) {
      toast.error("Error al cargar la matriz");
    } finally {
      setIsLoading(false);
    }
  };

  const handlePrevWeek = () => {
    setWeekStart(addDays(weekStart, -7));
    setWeekEnd(addDays(weekEnd, -7));
  };

  const handleNextWeek = () => {
    setWeekStart(addDays(weekStart, 7));
    setWeekEnd(addDays(weekEnd, 7));
  };

  const handleCurrentWeek = () => {
    const today = new Date();
    setWeekStart(startOfWeek(today, { weekStartsOn: 1 }));
    setWeekEnd(endOfWeek(today, { weekStartsOn: 1 }));
  };
  
  const handleCopyPrevWeek = async () => {
    setIsCopyingWeek(true);
    try {
      const res = await fetch("/api/schedules/matrix/copy-week", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetWeekStart: format(weekStart, "yyyy-MM-dd"),
          locationId: selectedLocation,
          departmentId: selectedDepartment,
          overwrite: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al copiar semana");
      if (data.copiedCount > 0) {
        toast.success(data.message);
        fetchData();
      } else {
        toast.info(data.message || "No había excepciones nuevas por copiar");
      }
    } catch (err: any) {
      toast.error(err?.message || "No se pudo copiar la semana anterior");
    } finally {
      setIsCopyingWeek(false);
    }
  };

  const getScheduleForDay = (user: UserMatrix, date: Date) => {
    const dateKey = format(date, "yyyy-MM-dd");
    const jsDay = getDay(date); // 0=Sun, 1=Mon...6=Sat
    const bitMap = jsDay === 0 ? 64 : Math.pow(2, jsDay - 1);

    // Check overrides first (compare calendar date YYYY-MM-DD to avoid UTC->local day shift)
    const override = user.shiftOverrides.find((o) => o.date.slice(0, 10) === dateKey);
    if (override) {
      if (override.isDayOff || !override.schedule) {
        return { schedule: null, isOverride: true, isRestDay: true, overrideDepartment: null };
      }
      return {
        schedule: resolveDailyHours(override.schedule, bitMap),
        isOverride: true,
        overrideDepartment: override.department ?? null,
      };
    }

    // Check base schedule
    if (user.userSchedules.length > 0) {
      const baseSched = user.userSchedules[0].schedule;
      if ((baseSched.workdaysMask ?? 127) & bitMap) {
        return {
          schedule: resolveDailyHours(baseSched, bitMap),
          isOverride: false,
          overrideDepartment: null,
        };
      }
      return { schedule: null, isOverride: false, isRestDay: true, overrideDepartment: null };
    }

    return { schedule: null, isOverride: false, overrideDepartment: null };
  };

  const updateShift = async (
    userId: string,
    date: Date,
    scheduleId: string | null,
    isDayOff = false,
    departmentId?: string | null
  ) => {
    try {
      const dateStr = format(date, 'yyyy-MM-dd');
      if (scheduleId === null && !isDayOff) {
        // Reset (delete override)
        const res = await fetch(`/api/schedules/matrix?userId=${userId}&date=${dateStr}`, {
          method: "DELETE"
        });
        if (!res.ok) throw new Error("DELETE failed");
      } else {
        // Create/Update override (shift or rest day)
        const res = await fetch("/api/schedules/matrix", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId,
            date: dateStr,
            scheduleId: isDayOff ? null : scheduleId,
            departmentId: isDayOff ? null : (departmentId || null),
            isDayOff,
          })
        });
        if (!res.ok) throw new Error("POST failed");
      }
      setEditingCell(null);
      setEditingDeptId("");
      fetchData(); // Reload data
      toast.success(isDayOff ? "Descanso asignado" : "Turno actualizado");
    } catch (error) {
      toast.error("Error al actualizar turno");
    }
  };

  return (
    <div className="flex flex-col h-full overflow-hidden max-h-[calc(100vh-64px)] sm:max-h-[calc(100vh-2rem)] animate-fade-in-up">
      {/* Top Controls Bar */}
      <div className="flex-shrink-0 px-4 sm:px-8 pt-5 sm:pt-6 pb-4 space-y-4">
        {/* Header with Back button */}
        <div className="flex items-center gap-3 sm:gap-4">
          <Link
            href="/horarios"
            className="p-2.5 rounded-xl bg-surface-100 dark:bg-surface-800/80 hover:bg-surface-200 dark:hover:bg-surface-700 text-surface-600 dark:text-surface-300 hover:text-surface-900 dark:hover:text-white border border-surface-200 dark:border-surface-700 transition-colors shadow-xs cursor-pointer"
            title="Volver a Horarios"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <PageHeader
            title="Matriz de Rotación Semanal"
            subtitle="Gestiona las excepciones y turnos rotativos del personal día por día."
            icon={CalendarIcon}
            iconVariant="emerald"
          />
        </div>

        {/* Week Navigator & Filters Card */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 p-3.5 sm:p-4 bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between sm:justify-start gap-2 flex-wrap">
            <button
              type="button"
              onClick={handlePrevWeek}
              aria-label="Semana anterior"
              className="p-2 bg-surface-100 dark:bg-surface-800 hover:bg-surface-200 dark:hover:bg-surface-700 text-surface-700 dark:text-surface-300 hover:text-surface-900 dark:hover:text-white rounded-xl border border-surface-200 dark:border-surface-700 transition cursor-pointer shadow-xs active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              title="Semana anterior"
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-2.5 sm:gap-3 px-2">
              <div className="p-2 rounded-xl bg-primary-50 dark:bg-primary-950/50 text-primary-600 dark:text-primary-400 border border-primary-200/60 dark:border-primary-800/40">
                <CalendarIcon className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
              </div>
              <h3 className="text-xs sm:text-base font-bold text-surface-900 dark:text-white tracking-tight whitespace-nowrap">
                {format(weekStart, "d 'de' MMM", { locale: es })} – {format(weekEnd, "d 'de' MMM, yyyy", { locale: es })}
              </h3>
              {isCurrentWeek ? (
                <span className="hidden xl:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-primary-50 dark:bg-primary-950/50 text-primary-700 dark:text-primary-300 border border-primary-200 dark:border-primary-800/40">
                  Semana Activa
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleCurrentWeek}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold bg-primary-50 dark:bg-primary-950/50 hover:bg-primary-100 dark:hover:bg-primary-900/60 text-primary-700 dark:text-primary-300 border border-primary-200 dark:border-primary-800/40 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                >
                  Hoy
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleNextWeek}
              aria-label="Semana siguiente"
              className="p-2 bg-surface-100 dark:bg-surface-800 hover:bg-surface-200 dark:hover:bg-surface-700 text-surface-700 dark:text-surface-300 hover:text-surface-900 dark:hover:text-white rounded-xl border border-surface-200 dark:border-surface-700 transition cursor-pointer shadow-xs active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              title="Semana siguiente"
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={handleCopyPrevWeek}
              disabled={isCopyingWeek}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-100 dark:bg-surface-800 hover:bg-primary-50 dark:hover:bg-primary-950/50 text-surface-700 dark:text-surface-200 hover:text-primary-700 dark:hover:text-primary-300 border border-surface-200 dark:border-surface-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
              title="Copiar excepciones de la semana anterior a esta semana"
            >
              {isCopyingWeek ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">Copiar sem. anterior</span>
            </button>
          </div>

          {/* Search, Sede and Department Selectors */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[190px] flex-1 sm:flex-initial">
              <Search className="w-4 h-4 text-surface-500 dark:text-surface-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar colaborador…"
                aria-label="Buscar colaborador"
                className="w-full h-10 pl-9 pr-8 rounded-xl bg-surface-50 dark:bg-surface-950 border border-surface-200 dark:border-surface-700 text-xs text-surface-900 dark:text-white placeholder:text-surface-400 focus:outline-none focus:ring-2 focus:ring-primary-500/30 focus:border-primary-500 transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-surface-500 dark:text-surface-400 hover:text-surface-700 dark:hover:text-surface-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="min-w-[170px] flex-1 sm:flex-initial">
              <CustomSelect
                value={selectedLocation}
                onChange={setSelectedLocation}
                hasLeftIcon
                leftIcon={Building}
                options={[
                  { value: "ALL", label: "Todas las sedes" },
                  { value: "GLOBAL", label: "Sin sede asignada" },
                  ...locations.map((l) => ({ value: l.id, label: l.name })),
                ]}
                className="h-10 text-xs"
              />
            </div>
            <div className="min-w-[180px] flex-1 sm:flex-initial">
              <CustomSelect
                value={selectedDepartment}
                onChange={setSelectedDepartment}
                hasLeftIcon
                leftIcon={FolderTree}
                options={[
                  { value: "ALL", label: "Todos los departamentos" },
                  ...departments.map((d) => ({ value: d.id, label: d.name })),
                ]}
                className="h-10 text-xs"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid View */}
      <div className="flex-1 overflow-auto px-4 sm:px-8 pb-8 space-y-4">
        {/* Mobile View Toggle & Day Pills (Visible only on < lg screens) */}
        <div className="lg:hidden space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-surface-700 dark:text-surface-300">
              Rotación del Día: <span className="text-primary-600 dark:text-primary-400 capitalize">{days[selectedDayIdx] ? format(days[selectedDayIdx], "EEEE d 'de' MMMM", { locale: es }) : ""}</span>
            </span>
            <div className="flex bg-surface-100 dark:bg-surface-800 p-0.5 rounded-lg border border-surface-200 dark:border-surface-700 text-[11px] font-semibold">
              <button
                onClick={() => setMobileViewMode("day")}
                className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                  mobileViewMode === "day"
                    ? "bg-white dark:bg-surface-700 text-surface-900 dark:text-white shadow-xs font-bold"
                    : "text-surface-500 dark:text-surface-400 hover:text-surface-900 dark:hover:text-white"
                }`}
              >
                Vista Día
              </button>
              <button
                onClick={() => setMobileViewMode("table")}
                className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                  mobileViewMode === "table"
                    ? "bg-white dark:bg-surface-700 text-surface-900 dark:text-white shadow-xs font-bold"
                    : "text-surface-500 dark:text-surface-400 hover:text-surface-900 dark:hover:text-white"
                }`}
              >
                Tabla 7 Días
              </button>
            </div>
          </div>

          {/* Horizontal Day Pills */}
          {mobileViewMode === "day" && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-subtle">
              {days.map((day, idx) => {
                const isSelected = selectedDayIdx === idx;
                const isToday = isSameDay(day, new Date());
                return (
                  <button
                    key={day.toISOString()}
                    type="button"
                    onClick={() => setSelectedDayIdx(idx)}
                    className={`flex flex-col items-center py-2 px-3 min-w-[56px] rounded-xl border shrink-0 transition-all cursor-pointer ${
                      isSelected
                        ? "bg-primary-500 text-white border-primary-500 shadow-md shadow-primary-500/20"
                        : "bg-white dark:bg-surface-900 text-surface-700 dark:text-surface-300 border-surface-200 dark:border-surface-800 hover:bg-surface-100 dark:hover:bg-surface-800"
                    }`}
                  >
                    <span className="text-[11px] font-bold uppercase tracking-wider">
                      {format(day, "EEE", { locale: es })}
                    </span>
                    <span className="text-base font-extrabold mt-0.5">
                      {format(day, "d")}
                    </span>
                    {isToday && (
                      <span className={`w-1.5 h-1.5 rounded-full mt-1 ${isSelected ? "bg-white" : "bg-primary-500"}`} />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Mobile Cards List (When in 'day' view on < lg screens) */}
        {mobileViewMode === "day" && (
          <div className="lg:hidden space-y-3">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-12 gap-2 text-surface-500 dark:text-surface-400 text-xs">
                <Loader2 className="w-6 h-6 animate-spin text-primary-500" />
                <span>Cargando turnos del día...</span>
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="text-center py-12 text-surface-500 dark:text-surface-400 text-xs">
                {searchQuery.trim()
                  ? "No se encontraron colaboradores con esa búsqueda."
                  : "No hay colaboradores registrados para esta semana."}
              </div>
            ) : (
              filteredUsers.map((user) => {
                const activeDay = days[selectedDayIdx] || days[0];
                const shiftData = getScheduleForDay(user, activeDay);
                const isEditing = editingCell?.userId === user.id && isSameDay(editingCell.date, activeDay);

                return (
                  <div
                    key={`mobile-user-${user.id}`}
                    className="p-4 rounded-2xl border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 shadow-xs space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-primary-50 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300 border border-primary-200 dark:border-primary-800/40 flex items-center justify-center font-bold text-xs shrink-0">
                          {user.firstName.charAt(0)}{user.lastName.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-bold text-sm text-surface-900 dark:text-white truncate">
                            {user.firstName} {user.lastName}
                          </h4>
                          <p className="text-[11px] text-surface-500 dark:text-surface-400 truncate">
                            {user.department?.name || "Sin departamento"}
                          </p>
                        </div>
                      </div>

                      {shiftData.isOverride && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40 shrink-0">
                          Excepción
                        </span>
                      )}
                    </div>

                    {/* Shift details & action */}
                    <div className="pt-2 border-t border-surface-100 dark:border-surface-800 flex items-center justify-between gap-3">
                      <div>
                        <span className="text-[11px] font-bold uppercase text-surface-500 dark:text-surface-400">Turno asignado</span>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span className="font-semibold text-xs text-surface-900 dark:text-white">
                            {shiftData.schedule?.name || (shiftData.isRestDay ? "Descanso" : "Sin turno")}
                          </span>
                          {shiftData.schedule && (
                            <span className="font-mono text-[11px] text-surface-500 dark:text-surface-400">
                              ({String(shiftData.schedule.entryHour).padStart(2, "0")}:{String(shiftData.schedule.entryMinute).padStart(2, "0")} - {String(shiftData.schedule.exitHour).padStart(2, "0")}:{String(shiftData.schedule.exitMinute).padStart(2, "0")})
                            </span>
                          )}
                          {shiftData.overrideDepartment && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/50">
                              {shiftData.overrideDepartment.name}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setEditingCell({ userId: user.id, date: activeDay })}
                        className="px-3 py-1.5 rounded-xl bg-surface-100 dark:bg-surface-800 hover:bg-surface-200 dark:hover:bg-surface-700 text-surface-800 dark:text-white text-xs font-semibold border border-surface-200 dark:border-surface-700 transition cursor-pointer shrink-0"
                      >
                        Cambiar
                      </button>
                    </div>

                    {/* In-place Shift Editor on Mobile */}
                    {isEditing && (
                      <div className="p-3 rounded-xl bg-surface-50 dark:bg-surface-950 border border-primary-500/40 space-y-2 animate-scale-up">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-primary-600 dark:text-primary-400">
                            Asignar Turno para {format(activeDay, "EEEE d", { locale: es })}
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingCell(null)}
                            className="p-1 text-surface-500 dark:text-surface-400 hover:text-surface-700 dark:hover:text-white"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <select
                          aria-label="Área de cobertura opcional"
                          value={editingDeptId || shiftData.overrideDepartment?.id || ""}
                          onChange={(e) => setEditingDeptId(e.target.value)}
                          className="w-full text-[11px] bg-white dark:bg-surface-900 text-surface-700 dark:text-surface-200 border border-surface-200 dark:border-surface-700 rounded-lg p-2 outline-none focus:ring-2 focus:ring-primary-500/30 cursor-pointer"
                        >
                          <option value="">Área habitual ({user.department?.name || "General"})</option>
                          {departments.map((d) => (
                            <option key={d.id} value={d.id}>Cubrir: {d.name}</option>
                          ))}
                        </select>
                        <select
                          className="w-full text-xs bg-white dark:bg-surface-900 text-surface-900 dark:text-white border border-surface-200 dark:border-surface-700 rounded-lg p-2 outline-none focus:ring-2 focus:ring-primary-500/30 cursor-pointer"
                          onChange={(e) => {
                            const val = e.target.value;
                            const deptChoice = editingDeptId || shiftData.overrideDepartment?.id || null;
                            if (val === "__DAY_OFF__") {
                              updateShift(user.id, activeDay, null, true, null);
                            } else {
                              updateShift(user.id, activeDay, val, false, deptChoice);
                            }
                            setEditingCell(null);
                          }}
                          defaultValue={
                            shiftData.isOverride
                              ? shiftData.isRestDay
                                ? "__DAY_OFF__"
                                : shiftData.schedule?.id || ""
                              : ""
                          }
                        >
                          <option value="" disabled>Seleccione turno...</option>
                          <option value="__DAY_OFF__">Designar Descanso (Día libre)</option>
                          {schedules.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({String(s.entryHour).padStart(2, "0")}:{String(s.entryMinute).padStart(2, "0")} - {String(s.exitHour).padStart(2, "0")}:{String(s.exitMinute).padStart(2, "0")})
                            </option>
                          ))}
                        </select>
                        {shiftData.isOverride && (
                          <button
                            type="button"
                            onClick={() => {
                              updateShift(user.id, activeDay, null);
                              setEditingCell(null);
                            }}
                            className="w-full text-xs font-semibold py-1.5 rounded-lg bg-danger-50 dark:bg-danger-500/15 text-danger-700 dark:text-danger-300 hover:bg-danger-100 border border-danger-200 dark:border-danger-500/30 transition cursor-pointer"
                          >
                            Restablecer a Turno Original
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Full 7-Day Table (Always visible on desktop lg+, or toggled on mobile) */}
        <div
          className={`bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl sm:rounded-3xl shadow-sm overflow-auto max-h-full ${
            mobileViewMode === "day" ? "hidden lg:block" : "block"
          }`}
        >
          <div className="lg:hidden px-3 py-1.5 text-[11px] font-medium text-surface-500 dark:text-surface-400 border-b border-surface-200 dark:border-surface-800 bg-surface-50/80 dark:bg-surface-950/60">
            Desliza horizontalmente para ver los 7 días →
          </div>
          <div className="min-w-[920px]">
            {/* Sticky Header Row */}
            <div className="sticky top-0 z-20 grid grid-cols-[260px_repeat(7,minmax(108px,1fr))] border-b border-surface-200 dark:border-surface-800 bg-surface-50 dark:bg-surface-950">
              <div className="sticky left-0 z-30 p-4 font-bold text-xs uppercase tracking-wider text-surface-600 dark:text-surface-400 border-r border-surface-200 dark:border-surface-800 bg-surface-50 dark:bg-surface-950 flex items-center">
                Colaborador
              </div>
              {days.map((day) => {
                const isToday = isSameDay(day, new Date());
                return (
                  <div
                    key={day.toISOString()}
                    className={`p-3 text-center border-r border-surface-200 dark:border-surface-800 last:border-0 ${
                      isToday ? "bg-primary-50/90 dark:bg-primary-950/60" : ""
                    }`}
                  >
                    <p
                      className={`text-[11px] font-semibold uppercase tracking-wider ${
                        isToday
                          ? "text-primary-700 dark:text-primary-400 font-bold"
                          : "text-surface-600 dark:text-surface-400"
                      }`}
                    >
                      {format(day, "EEEE", { locale: es })}
                    </p>
                    <p
                      className={`text-lg font-extrabold mt-0.5 ${
                        isToday
                          ? "text-primary-700 dark:text-primary-400"
                          : "text-surface-900 dark:text-white"
                      }`}
                    >
                      {format(day, "d")}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Body Rows */}
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-24 gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-primary-600 dark:text-primary-400" aria-hidden="true" />
                <p className="text-xs text-surface-600 dark:text-surface-400 font-medium">
                  Cargando matriz semanal...
                </p>
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="text-center py-16 text-surface-500 dark:text-surface-400 text-xs font-medium">
                {searchQuery.trim()
                  ? "No se encontraron colaboradores con esa búsqueda."
                  : "No hay colaboradores registrados o activos para esta semana."}
              </div>
            ) : (
              <div className="divide-y divide-surface-200 dark:divide-surface-800">
                {filteredUsers.map((user, userIdx) => {
                  const isLastRow = userIdx === filteredUsers.length - 1 && filteredUsers.length > 1;
                  return (
                  <div
                    key={user.id}
                    className="grid grid-cols-[260px_repeat(7,minmax(108px,1fr))] hover:bg-surface-50/70 dark:hover:bg-surface-800/40 transition-colors group"
                  >
                    {/* Sticky Collaborator column */}
                    <div className="sticky left-0 z-10 p-4 border-r border-surface-200 dark:border-surface-800 flex items-center gap-3 bg-white dark:bg-surface-900 group-hover:bg-surface-50 dark:group-hover:bg-surface-800/80 transition-colors">
                      <div className="w-9 h-9 rounded-xl bg-primary-50 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300 border border-primary-200 dark:border-primary-800/40 flex items-center justify-center font-bold text-xs shrink-0">
                        {user.firstName.charAt(0)}{user.lastName.charAt(0)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-sm text-surface-900 dark:text-white truncate">
                          {user.firstName} {user.lastName}
                        </p>
                        <div className="flex items-center gap-1.5 text-xs text-surface-600 dark:text-surface-400 truncate">
                          <span className="truncate">{user.email}</span>
                          {user.department?.name && (
                            <>
                              <span aria-hidden="true">•</span>
                              <span className="text-primary-700 dark:text-emerald-400 font-medium shrink-0">
                                {user.department.name}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 7 Days columns */}
                    {days.map((day, dayIdx) => {
                      const shiftData = getScheduleForDay(user, day);
                      const isEditing = editingCell?.userId === user.id && isSameDay(editingCell.date, day);
                      const dayLabel = format(day, "EEEE d 'de' MMMM", { locale: es });

                      return (
                        <div
                          key={day.toISOString()}
                          role="button"
                          tabIndex={0}
                          aria-label={`Editar turno de ${user.firstName} ${user.lastName} para el ${dayLabel}`}
                          onClick={() => !isEditing && setEditingCell({ userId: user.id, date: day })}
                          onKeyDown={(e) => {
                            if (isEditing && e.key === "Escape") {
                              e.stopPropagation();
                              setEditingCell(null);
                              return;
                            }
                            if (!isEditing && (e.key === "Enter" || e.key === " ")) {
                              e.preventDefault();
                              setEditingCell({ userId: user.id, date: day });
                            }
                          }}
                          className={`group/cell p-2.5 border-r border-surface-200 dark:border-surface-800 last:border-0 relative flex items-center justify-center min-h-[88px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-inset ${
                            isEditing
                              ? "bg-primary-50/70 dark:bg-primary-950/40 ring-2 ring-primary-500/40 z-30"
                              : "cursor-pointer hover:bg-surface-100/70 dark:hover:bg-surface-800/50 transition-colors"
                          }`}
                        >
                          {!isEditing && (
                            <span
                              aria-hidden="true"
                              className="absolute top-1.5 right-1.5 opacity-0 group-hover/cell:opacity-100 group-focus-visible/cell:opacity-100 transition-opacity text-surface-400 dark:text-surface-500"
                            >
                              <Pencil className="w-3 h-3" />
                            </span>
                          )}

                          {isEditing ? (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className={`absolute z-40 w-56 bg-white dark:bg-surface-900 border border-primary-400/60 dark:border-primary-500/50 rounded-xl p-3 shadow-2xl flex flex-col gap-2 ${
                                isLastRow ? "bottom-1.5" : "top-1.5"
                              } ${dayIdx >= 5 ? "right-1.5" : "left-1.5"}`}
                            >
                              <div className="flex justify-between items-center">
                                <span className="text-xs font-bold text-primary-700 dark:text-primary-400">
                                  Asignar Turno
                                </span>
                                <button
                                  type="button"
                                  aria-label="Cerrar editor de turno"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingCell(null);
                                  }}
                                  className="text-surface-500 dark:text-surface-400 hover:text-surface-900 dark:hover:text-white p-1 rounded-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                                >
                                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                              <select
                                aria-label="Área de cobertura opcional"
                                value={editingDeptId || shiftData.overrideDepartment?.id || ""}
                                onChange={(e) => setEditingDeptId(e.target.value)}
                                className="w-full text-[11px] bg-surface-50 dark:bg-surface-950 text-surface-700 dark:text-surface-200 border border-surface-200 dark:border-surface-700 rounded-lg p-1.5 outline-none focus:ring-2 focus:ring-primary-500/30 cursor-pointer"
                              >
                                <option value="">Área habitual ({user.department?.name || "General"})</option>
                                {departments.map((d) => (
                                  <option key={d.id} value={d.id}>Cubrir: {d.name}</option>
                                ))}
                              </select>
                              <select
                                aria-label={`Seleccionar turno para ${user.firstName} ${user.lastName}`}
                                className="w-full text-xs bg-surface-50 dark:bg-surface-950 text-surface-900 dark:text-white border border-surface-200 dark:border-surface-700 rounded-lg p-2 outline-none focus:ring-2 focus:ring-primary-500/30 cursor-pointer"
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const deptChoice = editingDeptId || shiftData.overrideDepartment?.id || null;
                                  if (val === "__DAY_OFF__") {
                                    updateShift(user.id, day, null, true, null);
                                  } else {
                                    updateShift(user.id, day, val, false, deptChoice);
                                  }
                                }}
                                defaultValue={
                                  shiftData.isOverride
                                    ? shiftData.isRestDay
                                      ? "__DAY_OFF__"
                                      : shiftData.schedule?.id || ""
                                    : ""
                                }
                                autoFocus
                              >
                                <option value="" disabled>Seleccione turno...</option>
                                <option value="__DAY_OFF__">Designar Descanso (Día libre)</option>
                                {schedules.map((s) => (
                                  <option key={s.id} value={s.id}>{s.name}</option>
                                ))}
                              </select>
                              {shiftData.isOverride && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    updateShift(user.id, day, null);
                                  }}
                                  className="w-full text-[11px] font-semibold bg-danger-50 dark:bg-danger-500/15 hover:bg-danger-100 dark:hover:bg-danger-500/25 text-danger-700 dark:text-danger-300 p-1.5 rounded-lg transition cursor-pointer border border-danger-200/60 dark:border-danger-500/30"
                                >
                                  Restablecer Original
                                </button>
                              )}
                            </div>
                          ) : shiftData.schedule ? (
                            <div className="w-full flex flex-col items-center gap-1.5 p-1">
                              <span
                                className={`text-xs font-mono font-bold px-2.5 py-1 rounded-md border ${
                                  shiftData.isOverride
                                    ? "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50 shadow-xs"
                                    : "bg-surface-100 dark:bg-surface-800 text-surface-800 dark:text-surface-200 border-surface-200 dark:border-surface-700"
                                }`}
                              >
                                {String(shiftData.schedule.entryHour).padStart(2, "0")}:
                                {String(shiftData.schedule.entryMinute).padStart(2, "0")} -{" "}
                                {String(shiftData.schedule.exitHour).padStart(2, "0")}:
                                {String(shiftData.schedule.exitMinute).padStart(2, "0")}
                              </span>
                              <span
                                className={`text-[11px] font-medium truncate max-w-full px-1 text-center ${
                                  shiftData.isOverride
                                    ? "text-amber-700 dark:text-amber-300 font-semibold"
                                    : "text-surface-600 dark:text-surface-400"
                                }`}
                                title={shiftData.schedule.name}
                              >
                                {shiftData.schedule.name}
                              </span>
                              {shiftData.overrideDepartment && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/50 truncate max-w-full">
                                  {shiftData.overrideDepartment.name}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span
                              className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border ${
                                shiftData.isRestDay && shiftData.isOverride
                                  ? "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50 shadow-xs"
                                  : shiftData.isRestDay
                                    ? "text-surface-600 dark:text-surface-400 bg-surface-100 dark:bg-surface-800 border-surface-200 dark:border-surface-700"
                                    : "text-surface-500 dark:text-surface-400 bg-surface-50 dark:bg-surface-950/60 border-surface-200/60 dark:border-surface-800 border-dashed"
                              }`}
                            >
                              {shiftData.isRestDay ? "DESCANSO" : "SIN TURNO"}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
