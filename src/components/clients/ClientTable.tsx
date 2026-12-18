"use client";

import React from "react";
import { Client } from "@/types";
import { User, Phone, Mail, History, Edit, MessageCircle, CheckCheck, Sparkles } from "lucide-react";

interface ClientTableProps {
  clients: Client[];
  onViewHistory: (client: Client) => void;
  onEditClient: (client: Client) => void;
  onMarkAsReviewed?: (client: Client) => void;
}

export function ClientTable({
  clients,
  onViewHistory,
  onEditClient,
  onMarkAsReviewed,
}: ClientTableProps) {
  if (clients.length === 0) {
    return (
      <div className="glass-card p-12 text-center">
        <User className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">
          No hay alumnos registrados
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Los alumnos se registrarán automáticamente al reservar o puedes añadirlos manualmente.
        </p>
      </div>
    );
  }

  return (
    <div className="glass-card overflow-hidden">
      {/* Mobile & Tablet Card List (< lg) */}
      <div className="block lg:hidden divide-y divide-slate-200 dark:divide-slate-800">
        {clients.map((client) => {
          const clientName = (client?.name || "Sin nombre").trim() || "Sin nombre";
          const initialChar = clientName.charAt(0).toUpperCase() || "?";
          const phoneDigits = (client?.phone || "").replace(/\D/g, "");
          const fullPhone = phoneDigits
            ? phoneDigits.startsWith("54")
              ? phoneDigits
              : `549${phoneDigits}`
            : null;
          const customMessage = `¡Hola ${clientName}! Te escribimos de Selene Pilates. ¿Cómo estás?`;
          const waUrl = fullPhone ? `whatsapp://send?phone=${fullPhone}&text=${encodeURIComponent(customMessage)}` : null;

          return (
            <div
              key={client.id}
              className={`p-4 sm:p-5 space-y-3 transition-colors ${
                client.isNewClient ? "bg-violet-50/60 dark:bg-violet-950/20" : ""
              }`}
            >
              {/* Header: Student name & total bookings badge */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-10 h-10 rounded-2xl text-white flex items-center justify-center font-bold text-base shadow-xs shrink-0 ${
                    client.isNewClient ? "bg-violet-600" : "bg-indigo-600"
                  }`}>
                    {initialChar}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2 flex-wrap">
                      <span>{clientName}</span>
                      {client.isNewClient && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-600 text-white text-[10px] font-black uppercase tracking-wider shadow-2xs">
                          <Sparkles className="w-2.5 h-2.5" />
                          Nuevo
                        </span>
                      )}
                    </div>
                    <div className="text-sm text-slate-600 dark:text-slate-400 mt-0.5 flex items-center gap-2">
                      <span className="flex items-center gap-1.5 font-medium">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        {client.phone || "Sin teléfono"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Email & Last Booking */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 space-y-2 text-sm">
                <div className="flex items-center justify-between gap-2 flex-wrap text-slate-600 dark:text-slate-400">
                  <span className="flex items-center gap-1.5 text-xs sm:text-sm break-all">
                    <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{client.email || "Sin email"}</span>
                  </span>
                  <span className="text-xs text-slate-500">
                    Última: {client.lastBookingDate || "Sin clases"}
                  </span>
                </div>

                {client.healthNotes && (
                  <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800 text-xs sm:text-sm text-amber-700 dark:text-amber-300 bg-amber-500/10 p-2.5 rounded-xl">
                    <strong>Observación:</strong> {client.healthNotes}
                  </div>
                )}
              </div>

              {/* Actions with WhatsApp button */}
              <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                {waUrl ? (
                  <a
                    href={waUrl}
                    className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 text-sm font-bold flex items-center gap-1.5 hover:bg-emerald-100 transition-colors"
                    title="Enviar mensaje (Abre la app de WhatsApp de tu dispositivo)"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp</span>
                  </a>
                ) : <div />}

                <div className="flex items-center gap-2 flex-wrap">
                  {client.isNewClient && onMarkAsReviewed && (
                    <button
                      onClick={() => onMarkAsReviewed(client)}
                      type="button"
                      className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                      title="Marcar alumno nuevo como revisado"
                    >
                      <CheckCheck className="w-4 h-4" />
                      <span>Revisado</span>
                    </button>
                  )}

                  <button
                    onClick={() => onViewHistory(client)}
                    type="button"
                    className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-sm font-semibold flex items-center gap-1.5"
                  >
                    <History className="w-4 h-4" />
                    <span>Historial</span>
                  </button>

                  <button
                    onClick={() => onEditClient(client)}
                    type="button"
                    className="px-3.5 py-2 rounded-xl text-sm font-bold btn-primary flex items-center gap-1.5 shadow-2xs"
                  >
                    <Edit className="w-4 h-4" />
                    <span>Ficha</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Table (>= lg) */}
      <div className="hidden lg:block overflow-x-auto">
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-xs">
              <th className="p-4">Alumno</th>
              <th className="p-4">Contacto</th>
              <th className="p-4">Notas de Salud</th>
              <th className="p-4">Última Clase</th>
              <th className="p-4 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:border-slate-800/80">
            {clients.map((client) => {
              const clientName = (client?.name || "Sin nombre").trim() || "Sin nombre";
              const initialChar = clientName.charAt(0).toUpperCase() || "?";
              const phoneDigits = (client?.phone || "").replace(/\D/g, "");
              const fullPhone = phoneDigits ? (phoneDigits.startsWith("54") ? phoneDigits : `549${phoneDigits}`) : null;
              const customMessage = `¡Hola ${clientName}! Te escribimos de Selene Pilates. ¿Cómo estás?`;

              return (
                <tr
                  key={client.id}
                  className={`transition-colors ${
                    client.isNewClient
                      ? "bg-violet-50/60 dark:bg-violet-950/20 hover:bg-violet-100/60 dark:hover:bg-violet-950/35"
                      : "hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                  }`}
                >
                  <td className="p-4">
                    <div
                      onClick={() => onViewHistory(client)}
                      className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2.5 cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400 group"
                    >
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm shrink-0 transition-colors ${
                        client.isNewClient
                          ? "bg-violet-600 text-white"
                          : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 group-hover:bg-indigo-600 group-hover:text-white"
                      }`}>
                        {initialChar}
                      </div>
                      <span className="underline decoration-slate-300 dark:decoration-slate-700 underline-offset-2">{clientName}</span>
                      {client.isNewClient && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-600 text-white text-[10px] font-black uppercase tracking-wider shadow-2xs shrink-0">
                          <Sparkles className="w-2.5 h-2.5" />
                          Nuevo
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <div className="text-slate-800 dark:text-slate-200 flex items-center gap-1.5 font-medium text-sm">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{client.phone || "Sin teléfono"}</span>
                      </div>
                      {fullPhone && (
                        <a
                          href={`whatsapp://send?phone=${fullPhone}&text=${encodeURIComponent(customMessage)}`}
                          className="p-1.5 rounded-lg text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                          title="Enviar mensaje (Abre la app de WhatsApp de tu dispositivo)"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 text-xs flex items-center gap-1.5 mt-1">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate max-w-[220px]">{client.email || "Sin email"}</span>
                    </div>
                  </td>

                  <td className="p-4">
                    {client.healthNotes ? (
                      <span className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 px-2.5 py-1 rounded-md border border-amber-500/20 inline-block max-w-[240px] truncate">
                        {client.healthNotes}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400 italic">Sin observaciones</span>
                    )}
                  </td>

                  <td className="p-4 text-slate-600 dark:text-slate-400 text-sm">
                    {client.lastBookingDate || "N/A"}
                  </td>

                  <td className="p-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {client.isNewClient && onMarkAsReviewed && (
                        <button
                          onClick={() => onMarkAsReviewed(client)}
                          type="button"
                          className="px-2.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                          title="Marcar alumno nuevo como revisado"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          <span>Revisado</span>
                        </button>
                      )}
                      {fullPhone && (
                        <a
                          href={`whatsapp://send?phone=${fullPhone}&text=${encodeURIComponent(customMessage)}`}
                          className="p-2 rounded-lg text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                          title="Enviar mensaje (Abre la app de WhatsApp de tu dispositivo)"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </a>
                      )}
                    <button
                      onClick={() => onViewHistory(client)}
                      className="p-2 rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Ver historial de reservas"
                    >
                      <History className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onEditClient(client)}
                      className="p-2 rounded-lg text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400"
                      title="Editar ficha"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
