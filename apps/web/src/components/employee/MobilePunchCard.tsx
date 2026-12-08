"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import {
  getDeviceLabel,
  getOrCreateDeviceId,
  isEmbeddedInAppBrowser,
  isMobileDevice,
} from "@/lib/deviceId";
import { evaluateGeofence } from "@/lib/geoUtils";
import type { TodayAttendance, UserProfile } from "./types";

interface MobilePunchCardProps {
  profile: UserProfile | null;
  todayAttendance: TodayAttendance | null;
  isLoading: boolean;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

interface GpsReading {
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
}

function getButtonActionLabel(
  profile: UserProfile | null,
  todayAttendance: TodayAttendance | null
): { label: string; completed: boolean } {
  const isSplit = Boolean(profile?.schedule?.isSplit && profile.schedule.entryTime2);
  const hasEntry1 = Boolean(todayAttendance?.entryTime);
  const hasExit1 = Boolean(todayAttendance?.exitTime);
  const hasEntry2 = Boolean(todayAttendance?.entryTime2);
  const hasExit2 = Boolean(todayAttendance?.exitTime2);

  if (!hasEntry1) return { label: "Marcar Entrada desde Teléfono", completed: false };
  if (isSplit) {
    if (!hasExit1) return { label: "Marcar Salida (Tramo 1)", completed: false };
    if (!hasEntry2) return { label: "Marcar Retorno (Tramo 2)", completed: false };
    if (!hasExit2) return { label: "Marcar Salida Final", completed: false };
    return { label: "Jornada Completada", completed: true };
  }
  if (!hasExit1) return { label: "Marcar Salida desde Teléfono", completed: false };
  return { label: "Jornada Completada", completed: true };
}

function readCurrentPosition(): Promise<GpsReading> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    return Promise.resolve({ latitude: null, longitude: null, accuracyMeters: null });
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracyMeters: pos.coords.accuracy,
        }),
      () => resolve({ latitude: null, longitude: null, accuracyMeters: null }),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 }
    );
  });
}

export function MobilePunchCard({
  profile,
  todayAttendance,
  isLoading,
  onSuccess,
  onError,
}: MobilePunchCardProps) {
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [deviceLabel, setDeviceLabel] = useState<string>("Móvil");
  const [embeddedWarning, setEmbeddedWarning] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastGps, setLastGps] = useState<GpsReading | null>(null);

  // Modales de confirmación y contingencia
  const [showBindModal, setShowBindModal] = useState(false);
  const [pendingGps, setPendingGps] = useState<GpsReading | null>(null);
  const [contingencyReasons, setContingencyReasons] = useState<string[]>([]);
  const [showSelfieModal, setShowSelfieModal] = useState(false);
  const [pendingBindOnSelfie, setPendingBindOnSelfie] = useState(false);

  // Cámara en vivo para selfie
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getOrCreateDeviceId().then((id) => {
      if (active) setDeviceId(id);
    });
    setDeviceLabel(getDeviceLabel());
    setEmbeddedWarning(isEmbeddedInAppBrowser());
    setIsDesktop(!isMobileDevice());
    return () => {
      active = false;
    };
  }, []);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!showSelfieModal) {
      stopCamera();
      setCapturedPhoto(null);
      setCameraError(null);
      return;
    }

    let cancelled = false;
    async function startCamera() {
      setCameraError(null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch {
        setCameraError(
          "No se pudo acceder a la cámara frontal. Verifica los permisos de tu navegador o dispositivo."
        );
      }
    }
    void startCamera();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [showSelfieModal]);

  const submitPunch = async (opts: {
    gps: GpsReading;
    bindDevice?: boolean;
    verificationPhotoUrl?: string | null;
  }) => {
    const activeDeviceId = deviceId || (await getOrCreateDeviceId());
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/attendance/mobile-punch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceId: activeDeviceId,
          deviceLabel,
          bindDevice: Boolean(opts.bindDevice),
          latitude: opts.gps.latitude,
          longitude: opts.gps.longitude,
          accuracyMeters: opts.gps.accuracyMeters,
          verificationPhotoUrl: opts.verificationPhotoUrl ?? null,
        }),
      });

      const data = await res.json();

      if (res.status === 409 && data?.code === "DEVICE_BIND_REQUIRED") {
        setPendingGps(opts.gps);
        setShowBindModal(true);
        return;
      }

      if (res.status === 422 && data?.code === "CONTINGENCY_SELFIE_REQUIRED") {
        setPendingGps(opts.gps);
        setPendingBindOnSelfie(Boolean(opts.bindDevice));
        setContingencyReasons(Array.isArray(data.reasons) ? data.reasons : []);
        setShowSelfieModal(true);
        return;
      }

      if (!res.ok) {
        onError(data?.error || "No se pudo registrar la marcación móvil.");
        return;
      }

      setShowBindModal(false);
      setShowSelfieModal(false);
      stopCamera();
      onSuccess(data.message || "Marcación registrada.");
    } catch {
      onError("Error de conexión al registrar la marcación.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePunchClick = async () => {
    setIsSubmitting(true);
    try {
      const gps = await readCurrentPosition();
      setLastGps(gps);
      await submitPunch({ gps });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCaptureSelfie = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = Math.round((video.videoHeight / video.videoWidth) * 480) || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
    setCapturedPhoto(dataUrl);
  };

  const handleConfirmSelfie = async () => {
    if (!capturedPhoto || !pendingGps) return;
    await submitPunch({
      gps: pendingGps,
      bindDevice: pendingBindOnSelfie,
      verificationPhotoUrl: capturedPhoto,
    });
  };

  if (isLoading) {
    return (
      <div className="rounded-2xl p-5 bg-white border border-surface-200 dark:bg-command-card dark:border-white/10 animate-pulse h-44" />
    );
  }

  const { label, completed } = getButtonActionLabel(profile, todayAttendance);
  const hasTrustedDevice = Boolean(profile?.trustedDeviceId);
  const isSameDevice = hasTrustedDevice && deviceId && profile?.trustedDeviceId === deviceId;
  const isDifferentDevice = hasTrustedDevice && deviceId && profile?.trustedDeviceId !== deviceId;

  const geoPreview =
    lastGps && profile?.location?.latitude != null && profile.location.longitude != null
      ? evaluateGeofence({
          userLat: lastGps.latitude,
          userLng: lastGps.longitude,
          accuracyMeters: lastGps.accuracyMeters,
          locationLat: profile.location.latitude,
          locationLng: profile.location.longitude,
          radiusMeters: profile.location.geofenceRadiusMeters,
        })
      : null;

  return (
    <>
      <section
        aria-label="Marcación móvil con geolocalización"
        className="rounded-2xl p-4 sm:p-5 shadow-sm bg-white border border-surface-200 dark:bg-command-card dark:border-white/10 space-y-3.5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-500/10 border border-primary-500/25 text-primary-600 dark:text-primary-400 flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-surface-900 dark:text-white">
                Marcación desde tu Teléfono
              </h2>
              <p className="text-xs text-surface-500 dark:text-surface-400">
                {profile?.location?.latitude != null
                  ? `Sede ${profile.location.name} · Radio ${profile.location.geofenceRadiusMeters ?? 100}m`
                  : `Sede ${profile?.location?.name ?? "Asignada"} · Validación por dispositivo`}
              </p>
            </div>
          </div>

          {isSameDevice && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-success-500/10 text-success-700 dark:text-success-400 border border-success-500/25 shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" />
              Teléfono verificado
            </span>
          )}
          {!hasTrustedDevice && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-info-500/10 text-info-700 dark:text-info-400 border border-info-500/25 shrink-0">
              <Smartphone className="w-3.5 h-3.5" />
              Sin vincular
            </span>
          )}
          {isDifferentDevice && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-warning-500/10 text-warning-700 dark:text-warning-400 border border-warning-500/25 shrink-0">
              <ShieldAlert className="w-3.5 h-3.5" />
              Otro dispositivo
            </span>
          )}
        </div>

        {embeddedWarning && (
          <div className="rounded-xl p-3 bg-warning-500/10 border border-warning-500/30 text-xs text-warning-800 dark:text-warning-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Abriste esto desde un navegador integrado (WhatsApp/Instagram). Para no perder la
              vinculación de tu teléfono, ábrelo en Chrome, Safari o en la App instalada.
            </span>
          </div>
        )}

        {todayAttendance?.requiresManagerApproval && (
          <div className="rounded-xl p-3 bg-warning-500/10 border border-warning-500/30 text-xs text-warning-800 dark:text-warning-300 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Marcación en revisión por supervisor</p>
              {todayAttendance.approvalReason && (
                <p className="opacity-90 mt-0.5">{todayAttendance.approvalReason}</p>
              )}
            </div>
          </div>
        )}

        {geoPreview?.distanceMeters != null && (
          <p className="text-xs text-surface-500 dark:text-surface-400">
            Última lectura GPS: a <strong>{geoPreview.distanceMeters} m</strong> de la sede.
          </p>
        )}

        <button
          type="button"
          disabled={isSubmitting || completed}
          onClick={handlePunchClick}
          className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-primary-600 hover:bg-primary-500 disabled:bg-surface-200 disabled:text-surface-500 dark:disabled:bg-white/10 dark:disabled:text-surface-400 text-white font-bold text-sm shadow-md transition active:scale-[0.99]"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Obteniendo ubicación y registrando...
            </>
          ) : completed ? (
            <>
              <CheckCircle2 className="w-4 h-4" />
              {label}
            </>
          ) : (
            <>
              <MapPin className="w-4 h-4" />
              {label}
            </>
          )}
        </button>
      </section>

      {/* Modal de Vinculación de Primer Dispositivo */}
      {showBindModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-command-card border border-surface-200 dark:border-white/10 p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary-500/15 text-primary-600 dark:text-primary-400 flex items-center justify-center">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-surface-900 dark:text-white">
                    Vincular tu dispositivo
                  </h3>
                  <p className="text-xs text-surface-500 dark:text-surface-400">{deviceLabel}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBindModal(false)}
                className="p-1.5 rounded-lg text-surface-400 hover:text-surface-600 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-surface-700 dark:text-surface-300">
              ¿Deseas vincular este teléfono como tu <strong>único dispositivo autorizado</strong>{" "}
              para marcar asistencia? Si luego cambias de celular, RRHH o tu supervisor deberá
              desvincularlo.
            </p>

            {isDesktop && (
              <div className="rounded-xl p-3 bg-warning-500/10 border border-warning-500/30 text-xs text-warning-800 dark:text-warning-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Detectamos que estás en una computadora de escritorio. Te recomendamos vincular
                  únicamente tu teléfono móvil personal.
                </span>
              </div>
            )}

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowBindModal(false)}
                className="flex-1 min-h-[42px] px-4 py-2 rounded-xl border border-surface-200 dark:border-white/15 text-sm font-semibold text-surface-700 dark:text-surface-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => pendingGps && submitPunch({ gps: pendingGps, bindDevice: true })}
                className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-500 text-white text-sm font-bold disabled:opacity-50"
              >
                {isSubmitting ? "Vinculando..." : "Sí, vincular y marcar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Selfie en Vivo para Contingencia */}
      {showSelfieModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-command-card border border-surface-200 dark:border-white/10 p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-warning-500/15 text-warning-600 dark:text-warning-400 flex items-center justify-center">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-surface-900 dark:text-white">
                    Selfie de Verificación (Contingencia)
                  </h3>
                  <p className="text-xs text-surface-500 dark:text-surface-400">
                    Tu marcación quedará sujeta a aprobación del supervisor.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSelfieModal(false)}
                className="p-1.5 rounded-lg text-surface-400 hover:text-surface-600 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {contingencyReasons.length > 0 && (
              <ul className="text-xs rounded-xl p-3 bg-warning-500/10 border border-warning-500/25 text-warning-800 dark:text-warning-300 space-y-1 list-disc list-inside">
                {contingencyReasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            )}

            <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-black flex items-center justify-center">
              {cameraError ? (
                <p className="text-xs text-white/80 text-center px-4">{cameraError}</p>
              ) : capturedPhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={capturedPhoto}
                  alt="Selfie de verificación"
                  className="w-full h-full object-cover"
                />
              ) : (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover scale-x-[-1]"
                />
              )}
            </div>

            <div className="flex gap-2.5">
              {capturedPhoto ? (
                <>
                  <button
                    type="button"
                    onClick={() => setCapturedPhoto(null)}
                    className="flex-1 min-h-[42px] px-4 py-2 rounded-xl border border-surface-200 dark:border-white/15 text-sm font-semibold text-surface-700 dark:text-surface-200"
                  >
                    Repetir foto
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleConfirmSelfie}
                    className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-500 text-white text-sm font-bold disabled:opacity-50"
                  >
                    {isSubmitting ? "Enviando..." : "Enviar marcación"}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={Boolean(cameraError)}
                  onClick={handleCaptureSelfie}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-500 text-white text-sm font-bold disabled:opacity-50"
                >
                  <Camera className="w-4 h-4" />
                  Tomar Selfie en Vivo
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
