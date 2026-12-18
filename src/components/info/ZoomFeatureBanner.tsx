"use client";

import React from "react";
import { ZoomIn, Minus, Plus, RotateCcw, Sparkles } from "lucide-react";
import {
  useZoom,
  MIN_UI_ZOOM,
  MAX_UI_ZOOM,
  DEFAULT_UI_ZOOM,
} from "@/context/ZoomContext";

export function ZoomFeatureBanner() {
  const { zoom, zoomIn, zoomOut, resetZoom } = useZoom();

  return (
    <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br from-indigo-50 via-white to-purple-50 dark:from-indigo-950/50 dark:via-slate-900 dark:to-purple-950/40 border border-indigo-200/80 dark:border-indigo-800/60 p-4 sm:p-6 shadow-xs">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0 flex-1">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0 mt-0.5">
            <ZoomIn className="w-5 h-5" />
          </div>

          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black uppercase tracking-wider shadow-2xs">
                <Sparkles className="w-3 h-3" />
                Novedad
              </span>
              <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 uppercase tracking-wider">
                Accesibilidad Visual
              </span>
            </div>

            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 leading-snug">
              Nuevo control de Tamaño de Vista (Zoom) en el menú lateral
            </h2>

            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Ahora podés agrandar o achicar toda la interfaz del sistema (tarjetas, letras, botones y tablas) del <strong>85% al 150%</strong> desde la barrita ubicada en el <strong>menú lateral, justo arriba del usuario conectado</strong>. Toda la página se reacomoda automáticamente hacia abajo para una lectura más cómoda y tu preferencia queda guardada.
            </p>
          </div>
        </div>

        {/* Quick interactive try-it control */}
        <div className="flex items-center justify-between sm:justify-end gap-2 bg-white/90 dark:bg-slate-950/70 border border-indigo-200/80 dark:border-indigo-800/60 rounded-2xl p-2.5 shrink-0 shadow-2xs">
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300 px-1.5">
            Probar ahora:
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={zoomOut}
              disabled={zoom <= MIN_UI_ZOOM}
              aria-label="Reducir tamaño de vista"
              className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-slate-700 dark:text-slate-200 disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={resetZoom}
              disabled={zoom === DEFAULT_UI_ZOOM}
              title={zoom === DEFAULT_UI_ZOOM ? "Tamaño estándar (100%)" : "Restablecer al 100%"}
              className={`min-w-[4rem] h-8 px-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1 transition-colors ${
                zoom === DEFAULT_UI_ZOOM
                  ? "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-default"
                  : "bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
              }`}
            >
              <span>{zoom}%</span>
              {zoom !== DEFAULT_UI_ZOOM && <RotateCcw className="w-3 h-3" />}
            </button>

            <button
              type="button"
              onClick={zoomIn}
              disabled={zoom >= MAX_UI_ZOOM}
              aria-label="Agrandar tamaño de vista"
              className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-slate-700 dark:text-slate-200 disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
