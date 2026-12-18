"use client";

import React from "react";
import Link from "next/link";
import { UserPlus, Sparkles, ArrowRight, CheckCheck } from "lucide-react";
import { useData } from "@/context/DataContext";

export function NewClientNotificationBanner() {
  const { clients } = useData();
  const newClientsCount = clients.filter((c) => Boolean(c?.isNewClient)).length;

  return (
    <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br from-violet-50 via-white to-fuchsia-50 dark:from-violet-950/50 dark:via-slate-900 dark:to-fuchsia-950/30 border border-violet-200/80 dark:border-violet-800/60 p-4 sm:p-6 shadow-xs">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0 flex-1">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-violet-600 text-white flex items-center justify-center shadow-sm shrink-0 mt-0.5">
            <UserPlus className="w-5 h-5" />
          </div>

          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-violet-600 text-white text-[10px] font-black uppercase tracking-wider shadow-2xs">
                <Sparkles className="w-3 h-3" />
                Novedad
              </span>
              <span className="text-[11px] font-bold text-violet-700 dark:text-violet-300 uppercase tracking-wider">
                Control de Alumnos Nuevos
              </span>
            </div>

            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 leading-snug">
              Aviso automático cuando alguien nuevo agenda un turno
            </h2>

            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Como el portal público está abierto para todo el mundo, ahora cada vez que una persona nueva reserva por primera vez recibirás una <strong>notificación en tiempo real</strong> y verás un <strong>aviso numérico en la sección Alumnos</strong>. Ese alumno quedará destacado primero con la etiqueta <strong>Nuevo</strong> hasta que lo revises y toques el botón <strong>Revisado</strong>.
            </p>
          </div>
        </div>

        {/* Quick link to /clientes with live counter */}
        <div className="flex items-center justify-between sm:justify-end gap-2.5 bg-white/90 dark:bg-slate-950/70 border border-violet-200/80 dark:border-violet-800/60 rounded-2xl p-2.5 shrink-0 shadow-2xs">
          {newClientsCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-violet-100 dark:bg-violet-950/80 text-violet-700 dark:text-violet-300 text-xs font-black">
              <span className="w-2 h-2 rounded-full bg-violet-600 animate-pulse" />
              {newClientsCount} {newClientsCount === 1 ? "nuevo" : "nuevos"}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2 py-1 text-xs font-bold text-slate-500 dark:text-slate-400">
              <CheckCheck className="w-3.5 h-3.5 text-emerald-500" />
              Al día
            </span>
          )}

          <Link
            href="/clientes"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-black shadow-2xs transition-colors"
          >
            <span>Ir a Alumnos</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
