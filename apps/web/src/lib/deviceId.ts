"use client";

import { Capacitor } from "@capacitor/core";

const STORAGE_KEY = "presenxa_trusted_device_id";
const IDB_NAME = "presenxa_device_store";
const IDB_STORE = "device";
const IDB_KEY = "trusted_device_id";

function readFromIndexedDb(): Promise<string | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction(IDB_STORE, "readonly");
          const getReq = tx.objectStore(IDB_STORE).get(IDB_KEY);
          getReq.onsuccess = () => resolve(typeof getReq.result === "string" ? getReq.result : null);
          getReq.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function writeToIndexedDb(value: string): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction(IDB_STORE, "readwrite");
          tx.objectStore(IDB_STORE).put(value, IDB_KEY);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      };
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `dev-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Obtiene o crea un identificador persistente del dispositivo usando almacenamiento redundante
 * (localStorage + IndexedDB) para sobrevivir limpiezas parciales de caché.
 */
export async function getOrCreateDeviceId(): Promise<string> {
  if (typeof window === "undefined") return "server";

  let fromLs: string | null = null;
  try {
    fromLs = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    fromLs = null;
  }

  const fromIdb = await readFromIndexedDb();
  const existing = fromLs || fromIdb;

  if (existing) {
    if (!fromLs) {
      try {
        window.localStorage.setItem(STORAGE_KEY, existing);
      } catch { /* ignorado */ }
    }
    if (!fromIdb) {
      await writeToIndexedDb(existing);
    }
    return existing;
  }

  const created = generateUuid();
  try {
    window.localStorage.setItem(STORAGE_KEY, created);
  } catch { /* ignorado */ }
  await writeToIndexedDb(created);
  return created;
}

export function getDeviceLabel(): string {
  if (typeof window === "undefined") return "Desconocido";

  if (Capacitor.isNativePlatform()) {
    const platform = Capacitor.getPlatform();
    return platform === "ios" ? "App iOS" : "App Android";
  }

  const ua = navigator.userAgent || "";
  const isMobile = /Android|iPhone|iPad|iPod/i.test(ua);
  const os = /Android/i.test(ua)
    ? "Android"
    : /iPhone|iPad|iPod/i.test(ua)
      ? "iOS"
      : /Windows/i.test(ua)
        ? "Windows"
        : /Mac/i.test(ua)
          ? "Mac"
          : "Web";

  const browser = /Edg/i.test(ua)
    ? "Edge"
    : /Chrome|CriOS/i.test(ua)
      ? "Chrome"
      : /Safari/i.test(ua)
        ? "Safari"
        : /Firefox/i.test(ua)
          ? "Firefox"
          : "Navegador";

  return `${isMobile ? "Móvil" : "Escritorio"} · ${os} (${browser})`;
}

export function isEmbeddedInAppBrowser(): boolean {
  if (typeof window === "undefined" || Capacitor.isNativePlatform()) return false;
  const ua = navigator.userAgent || "";
  return /WhatsApp|FBAN|FBAV|Instagram|Line|MicroMessenger|wv\)/i.test(ua);
}

export function isMobileDevice(): boolean {
  if (typeof window === "undefined") return false;
  if (Capacitor.isNativePlatform()) return true;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
}
