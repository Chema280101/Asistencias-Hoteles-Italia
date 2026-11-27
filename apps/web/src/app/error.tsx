"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Global Error Boundary caught:", error);
  }, [error]);

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-4 bg-surface-950 text-surface-100">
      <div className="max-w-md w-full p-8 rounded-3xl bg-surface-900/90 border border-surface-800 shadow-2xl text-center space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <h2 className="text-xl font-bold tracking-tight text-white">
            Algo no salió como esperábamos
          </h2>
          <p className="text-sm text-surface-400">
            Se ha producido un error inesperado al procesar la solicitud.
          </p>
          {error?.digest && (
            <p className="text-xs text-surface-500 font-mono">
              Código de referencia: {error.digest}
            </p>
          )}
        </div>

        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            onClick={() => reset()}
            className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-surface-950 font-semibold text-sm transition-colors flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            Reintentar
          </button>
          <Link
            href="/login"
            className="px-4 py-2.5 rounded-xl bg-surface-800 hover:bg-surface-700 text-surface-200 font-medium text-sm transition-colors flex items-center gap-2"
          >
            <Home className="w-4 h-4" />
            Ir a Iniciar Sesión
          </Link>
        </div>
      </div>
    </div>
  );
}
