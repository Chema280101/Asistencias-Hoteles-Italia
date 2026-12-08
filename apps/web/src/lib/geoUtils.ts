export const LOW_GPS_ACCURACY_THRESHOLD_METERS = 150;

/**
 * Calcula la distancia en metros entre dos coordenadas geográficas usando la fórmula de Haversine.
 */
export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const EARTH_RADIUS_METERS = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c);
}

export interface GeofenceEvaluation {
  hasGeofence: boolean;
  distanceMeters: number | null;
  isWithinGeofence: boolean;
  isLowAccuracy: boolean;
  reason: string | null;
}

export function evaluateGeofence(params: {
  userLat?: number | null;
  userLng?: number | null;
  accuracyMeters?: number | null;
  locationLat?: number | null;
  locationLng?: number | null;
  radiusMeters?: number | null;
}): GeofenceEvaluation {
  const { userLat, userLng, accuracyMeters, locationLat, locationLng } = params;
  const radiusMeters = params.radiusMeters ?? 100;

  if (locationLat == null || locationLng == null) {
    return {
      hasGeofence: false,
      distanceMeters: null,
      isWithinGeofence: true,
      isLowAccuracy: false,
      reason: null,
    };
  }

  if (userLat == null || userLng == null) {
    return {
      hasGeofence: true,
      distanceMeters: null,
      isWithinGeofence: false,
      isLowAccuracy: false,
      reason: "Ubicación GPS no disponible",
    };
  }

  const distanceMeters = calculateDistanceMeters(userLat, userLng, locationLat, locationLng);
  const isWithinGeofence = distanceMeters <= radiusMeters;
  const isLowAccuracy =
    typeof accuracyMeters === "number" &&
    Number.isFinite(accuracyMeters) &&
    accuracyMeters > LOW_GPS_ACCURACY_THRESHOLD_METERS;

  if (!isWithinGeofence) {
    return {
      hasGeofence: true,
      distanceMeters,
      isWithinGeofence: false,
      isLowAccuracy,
      reason: `Fuera de geocerca (${distanceMeters}m / máx ${radiusMeters}m)`,
    };
  }

  if (isLowAccuracy && accuracyMeters != null) {
    return {
      hasGeofence: true,
      distanceMeters,
      isWithinGeofence: true,
      isLowAccuracy: true,
      reason: `Precisión GPS baja (±${Math.round(accuracyMeters)}m)`,
    };
  }

  return {
    hasGeofence: true,
    distanceMeters,
    isWithinGeofence: true,
    isLowAccuracy: false,
    reason: null,
  };
}
