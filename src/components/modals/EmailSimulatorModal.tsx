"use client";

import React from "react";
import Link from "next/link";
import { useData } from "@/context/DataContext";
import {
  Mail,
  X,
  Sparkles,
  Calendar,
  Clock,
  MapPin,
  ExternalLink,
} from "lucide-react";

interface EmailSimulatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedEmailCode?: string | null;
}

export function EmailSimulatorModal({
  isOpen,
  onClose,
  selectedEmailCode,
}: EmailSimulatorModalProps) {
  const { emailLogs, settings } = useData();

  const selectedEmail =
    emailLogs.find((e) => e.cancellationCode === selectedEmailCode) ||
    emailLogs[0] ||
    null;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl p-5 sm:p-6 max-w-2xl w-full shadow-2xl animate-modal my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-2 pb-3 mb-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-indigo-600 flex items-center justify-center text-white shadow-xs shrink-0">
              <Mail className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                Previsualización del Correo
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 truncate">
                Email emitido al alumno con su enlace de cancelación
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1 sm:p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        {/* Scrollable Email Body */}
        <div className="overflow-y-auto flex-1 pr-0.5 space-y-3 scrollbar-thin">
          {selectedEmail ? (
            <div className="space-y-3">
              {/* Email client header */}
              <div className="p-3 sm:p-3.5 rounded-xl bg-slate-100 dark:bg-slate-950 text-xs sm:text-sm space-y-1.5 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 break-words">
                <div>
                  <strong>De:</strong> {settings.studioName || "Selene Pilates"} &lt;turnos@jariel.com.ar&gt;
                </div>
                <div>
                  <strong>Para:</strong> {selectedEmail.recipientName} &lt;{selectedEmail.recipientEmail}&gt;
                </div>
                <div>
                  <strong>Asunto:</strong> {selectedEmail.subject}
                </div>
              </div>

              {/* Simulated Email Card */}
              <div className="border border-slate-200 dark:border-slate-700 rounded-2xl bg-white text-slate-800 p-5 sm:p-6 shadow-xs font-sans space-y-4">
                <div className="text-center pb-3 border-b border-slate-100">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center mx-auto mb-2 shadow-xs">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">{settings.studioName || "Selene Pilates"}</h3>
                  <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold">
                    {settings.tagline || "Estudio Reformer & Mat"}
                  </p>
                </div>

                <div className="space-y-3 text-sm leading-relaxed text-slate-700">
                  <p>
                    ¡Hola <strong>{selectedEmail.recipientName}</strong>! 🎉
                  </p>
                  <p>
                    Tu reserva para la clase de Pilates ha sido confirmada exitosamente. Aquí tienes los detalles de tu turno:
                  </p>

                  <div className="bg-slate-50 p-3.5 sm:p-4 rounded-xl border border-slate-200 space-y-2 text-sm">
                    <div className="font-bold text-slate-900 text-sm sm:text-base">
                      {selectedEmail.shiftTitle}
                    </div>
                    <div className="flex items-center gap-2 text-indigo-700 font-semibold flex-wrap text-sm">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-4 h-4 shrink-0" />
                        <span>{selectedEmail.shiftDate}</span>
                      </div>
                      <span>•</span>
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-4 h-4 shrink-0" />
                        <span>{selectedEmail.shiftTime} hs</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-600 text-xs sm:text-sm">
                      <MapPin className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>{settings.address || "César Díaz 3031, CABA"}</span>
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-500 italic">
                    💡 Recuerda llegar 5 minutos antes y traer tus medias antideslizantes.
                  </p>

                  {/* Single Click Cancellation Section */}
                  <div className="mt-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-2.5">
                    <p className="text-sm font-bold text-slate-900">
                      ¿Surgió un imprevisto y no podrás asistir?
                    </p>
                    <p className="text-xs sm:text-sm text-slate-600">
                      Puedes cancelar automáticamente tu turno y liberar tu lugar haciendo clic en el siguiente botón:
                    </p>

                    <div className="pt-1">
                      <Link
                        href={selectedEmail.cancellationUrl}
                        target="_blank"
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold bg-slate-900 hover:bg-slate-800 text-white shadow-xs transition-colors"
                      >
                        <span>Cancelar mi Turno Automáticamente</span>
                        <ExternalLink className="w-4 h-4 shrink-0" />
                      </Link>
                    </div>

                    <div className="text-xs font-mono text-slate-500 pt-1">
                      Código de cancelación: {selectedEmail.cancellationCode}
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 text-center text-xs text-slate-400">
                  {settings.studioName || "Selene Pilates"} • César Díaz 3031, CABA
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-8 text-sm text-slate-500">
              No hay emails registrados en el historial de simulación.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end pt-3 mt-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
          <button
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2.5 text-sm font-bold btn-primary rounded-xl"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
