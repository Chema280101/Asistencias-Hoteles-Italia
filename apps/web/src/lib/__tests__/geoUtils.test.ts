import { describe, expect, it } from "vitest";
import { calculateDistanceMeters, evaluateGeofence } from "../geoUtils";

describe("geoUtils", () => {
  it("calcula distancia 0 cuando las coordenadas son idénticas", () => {
    expect(calculateDistanceMeters(-12.046374, -77.042793, -12.046374, -77.042793)).toBe(0);
  });

  it("permite marcación cuando la sede no tiene geocerca configurada", () => {
    const res = evaluateGeofence({
      userLat: null,
      userLng: null,
      locationLat: null,
      locationLng: null,
    });
    expect(res.hasGeofence).toBe(false);
    expect(res.isWithinGeofence).toBe(true);
    expect(res.reason).toBeNull();
  });

  it("marca contingencia si la sede tiene geocerca pero el GPS no está disponible", () => {
    const res = evaluateGeofence({
      userLat: null,
      userLng: null,
      locationLat: -12.046374,
      locationLng: -77.042793,
      radiusMeters: 100,
    });
    expect(res.hasGeofence).toBe(true);
    expect(res.isWithinGeofence).toBe(false);
    expect(res.reason).toContain("Ubicación GPS no disponible");
  });

  it("aprueba cuando está dentro del radio y con buena precisión", () => {
    const res = evaluateGeofence({
      userLat: -12.0465,
      userLng: -77.0429,
      accuracyMeters: 20,
      locationLat: -12.046374,
      locationLng: -77.042793,
      radiusMeters: 100,
    });
    expect(res.isWithinGeofence).toBe(true);
    expect(res.isLowAccuracy).toBe(false);
    expect(res.reason).toBeNull();
  });

  it("marca contingencia cuando excede el radio permitido", () => {
    const res = evaluateGeofence({
      userLat: -12.05,
      userLng: -77.05,
      accuracyMeters: 15,
      locationLat: -12.046374,
      locationLng: -77.042793,
      radiusMeters: 100,
    });
    expect(res.isWithinGeofence).toBe(false);
    expect(res.reason).toContain("Fuera de geocerca");
  });

  it("marca contingencia cuando la precisión GPS es muy baja (>150m)", () => {
    const res = evaluateGeofence({
      userLat: -12.046374,
      userLng: -77.042793,
      accuracyMeters: 300,
      locationLat: -12.046374,
      locationLng: -77.042793,
      radiusMeters: 100,
    });
    expect(res.isWithinGeofence).toBe(true);
    expect(res.isLowAccuracy).toBe(true);
    expect(res.reason).toContain("Precisión GPS baja");
  });
});
