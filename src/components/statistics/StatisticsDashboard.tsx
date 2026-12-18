"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import { useData } from "@/context/DataContext";
import { Shift, Booking } from "@/types";
import { getFirebaseDb } from "@/lib/firebase";
import { collection, query, where, onSnapshot, doc, getDoc, setDoc } from "firebase/firestore";
import {
  DollarSign,
  Users,
  Award,
  Calendar,
  BarChart3,
  CalendarDays,
  Activity,
  Loader2,
} from "lucide-react";

const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

type StatTab = "overview" | "finance" | "plans" | "disciplines";

interface MonthlyStatsDoc {
  totalShifts: number;
  totalBookings: number;
  totalCancelled: number;
  occupancyRate: number;
  disciplineDistribution: Record<string, number>;
  lastUpdated?: string;
}

export function StatisticsDashboard() {
  const { clients, plans, bookings: fallbackBookings, shifts: fallbackShifts } = useData();

  // Fecha actual como referencia
  const currentDate = new Date();
  const currentYear = currentDate.getFullYear();
  const currentMonthIdx = currentDate.getMonth(); // 0-11

  // Filtros y Pestaña activa
  const [activeTab, setActiveTab] = useState<StatTab>("overview");
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number | "all">(currentMonthIdx);

  // Firestore on-demand state for selected year/month
  const [fetchedShifts, setFetchedShifts] = useState<Shift[]>([]);
  const [fetchedBookings, setFetchedBookings] = useState<Booking[]>([]);
  const [monthlySummaryDoc, setMonthlySummaryDoc] = useState<MonthlyStatsDoc | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const cacheRef = useRef<Record<string, { shifts: Shift[]; bookings: Booking[]; summary?: MonthlyStatsDoc }>>({});

  useEffect(() => {
    let isMounted = true;
    const db = getFirebaseDb();
    const cacheKey = `${selectedYear}_${selectedMonth}`;

    let startDate: string;
    let endDate: string;

    if (selectedMonth === "all") {
      startDate = `${selectedYear}-01-01`;
      endDate = `${selectedYear}-12-31`;
    } else {
      const monthStr = String(selectedMonth + 1).padStart(2, "0");
      startDate = `${selectedYear}-${monthStr}-01`;
      endDate = `${selectedYear}-${monthStr}-31`;
    }

    if (cacheRef.current[cacheKey]) {
      setFetchedShifts(cacheRef.current[cacheKey].shifts);
      setFetchedBookings(cacheRef.current[cacheKey].bookings);
      setMonthlySummaryDoc(cacheRef.current[cacheKey].summary || null);
      setIsLoading(false);
    } else {
      setIsLoading(true);
    }

    if (!db) {
      setFetchedShifts(fallbackShifts);
      setFetchedBookings(fallbackBookings);
      setIsLoading(false);
      return;
    }

    const unsubscribes: Array<() => void> = [];

    // Opción 1: Primero intentamos leer el documento precalculado de resumen (1 sola lectura)
    const monthDocKey = selectedMonth === "all" ? `${selectedYear}_annual` : `${selectedYear}_${String(selectedMonth + 1).padStart(2, "0")}`;
    const summaryDocRef = doc(db, "pilates_monthly_stats", monthDocKey);

    const unsubSummary = onSnapshot(summaryDocRef, (snap) => {
      if (!isMounted) return;
      if (snap.exists()) {
        const data = snap.data() as MonthlyStatsDoc;
        setMonthlySummaryDoc(data);
        if (!cacheRef.current[cacheKey]) {
          cacheRef.current[cacheKey] = { shifts: [], bookings: [], summary: data };
        } else {
          cacheRef.current[cacheKey].summary = data;
        }
        setIsLoading(false);
      } else {
        // Si aún no existe el documento resumen mensual, consultar los turnos y reservas del mes, calcularlo y guardarlo
        try {
          const shiftsQuery = query(
            collection(db, "pilates_shifts"),
            where("date", ">=", startDate),
            where("date", "<=", endDate)
          );
          const unsubShifts = onSnapshot(shiftsQuery, (sSnap) => {
            if (!isMounted) return;
            const loadedShifts = sSnap.docs
              .map((d) => d.data() as Shift)
              .filter((s) => s && s.id && !s.id.startsWith("_"));
            setFetchedShifts(loadedShifts);

            const bookingsQuery = query(
              collection(db, "pilates_bookings"),
              where("shiftDate", ">=", startDate),
              where("shiftDate", "<=", endDate)
            );
            const unsubBookings = onSnapshot(bookingsQuery, (bSnap) => {
              if (!isMounted) return;
              const loadedBookings = bSnap.docs
                .map((d) => d.data() as Booking)
                .filter((b) => b && b.id && !b.id.startsWith("_") && b.shiftId !== "deleted");

              setFetchedBookings(loadedBookings);

              // Generar y persistir el documento resumen para futuras visitas (1 sola lectura)
              const totalCapacity = loadedShifts.reduce((acc, s) => acc + s.capacity, 0);
              const activeBookings = loadedBookings.filter((b) => b.status !== "cancelled");
              const occRate = totalCapacity > 0 ? Math.round((activeBookings.length / totalCapacity) * 100) : 0;

              const discMap: Record<string, number> = {};
              loadedShifts.forEach((s) => {
                discMap[s.discipline] = (discMap[s.discipline] || 0) + s.bookedCount;
              });

              const autoSummary: MonthlyStatsDoc = {
                totalShifts: loadedShifts.length,
                totalBookings: loadedBookings.length,
                totalCancelled: loadedBookings.filter((b) => b.status === "cancelled").length,
                occupancyRate: occRate,
                disciplineDistribution: discMap,
                lastUpdated: new Date().toISOString(),
              };

              setMonthlySummaryDoc(autoSummary);
              cacheRef.current[cacheKey] = {
                shifts: loadedShifts,
                bookings: loadedBookings,
                summary: autoSummary,
              };

              setDoc(summaryDocRef, autoSummary, { merge: true }).catch(() => {});
              setIsLoading(false);
            });
            unsubscribes.push(unsubBookings);
          });
          unsubscribes.push(unsubShifts);
        } catch (err) {
          console.warn("Error calculating monthly stats:", err);
          if (isMounted) setIsLoading(false);
        }
      }
    });
    unsubscribes.push(unsubSummary);

    return () => {
      isMounted = false;
      unsubscribes.forEach((u) => u());
    };
  }, [selectedYear, selectedMonth, fallbackShifts, fallbackBookings]);

  const shifts = fetchedShifts.length > 0 || isLoading ? fetchedShifts : fallbackShifts;
  const bookings = fetchedBookings.length > 0 || isLoading ? fetchedBookings : fallbackBookings;

  // Lista de años disponibles
  const availableYears = useMemo(() => {
    const yearsSet = new Set<number>([currentYear, currentYear - 1, 2025, 2026]);
    return Array.from(yearsSet).sort((a, b) => b - a);
  }, [currentYear]);

  // 1. Estadísticas Económicas (Calculadas mes a mes con estados 100% independientes)
  const economicStats = useMemo(() => {
    let monthlyProjectedFromPlans = 0;

    clients.forEach((c) => {
      if (c.planId) {
        const assignedPlan = plans.find((p) => p.id === c.planId);
        const fee = c.customPrice !== undefined ? c.customPrice : assignedPlan?.price || 0;
        monthlyProjectedFromPlans += fee;
      }
    });

    // Desglose mensual independiente para cada uno de los 12 meses
    const monthlyBreakdown = MONTH_NAMES.map((monthName, idx) => {
      const monthStr = String(idx + 1).padStart(2, "0");
      const monthKey = `${selectedYear}-${monthStr}`;
      const isCurrentMonth = selectedYear === currentYear && idx === currentMonthIdx;

      const mBookings = bookings.filter((b) => {
        if (!b.shiftDate || b.status === "cancelled") return false;
        const [yStr, mStr] = b.shiftDate.split("-");
        return parseInt(yStr, 10) === selectedYear && parseInt(mStr, 10) - 1 === idx;
      });

      let paidRevenue = 0;
      let pendingRevenue = 0;
      let paidClientsInMonth = 0;
      let pendingClientsInMonth = 0;

      clients.forEach((c) => {
        if (c.planId) {
          // Si el alumno se creó después de este mes y no tiene pagos ni turnos en este mes, no genera deuda retroactiva
          if (c.createdAt && c.createdAt.slice(0, 7) > monthKey && !c.monthlyPayments?.[monthKey]) {
            return;
          }

          const assignedPlan = plans.find((p) => p.id === c.planId);
          const fee = c.customPrice !== undefined ? c.customPrice : assignedPlan?.price || 0;

          // Estado del mes específico:
          const isPaid = Boolean(c.monthlyPayments?.[monthKey]);
          if (isPaid) {
            paidRevenue += fee;
            paidClientsInMonth++;
          } else {
            pendingRevenue += fee;
            pendingClientsInMonth++;
          }
        }
      });

      const totalEstimated = paidRevenue + pendingRevenue;

      return {
        monthName,
        monthIndex: idx,
        monthKey,
        bookingsCount: mBookings.length,
        revenueFromPlans: totalEstimated,
        totalEstimated,
        paidRevenue,
        pendingRevenue,
        paidClientsInMonth,
        pendingClientsInMonth,
        isCurrentMonth,
      };
    });

    const annualTotalProjected = monthlyBreakdown.reduce((acc, m) => acc + m.totalEstimated, 0);
    const annualTotalPaid = monthlyBreakdown.reduce((acc, m) => acc + m.paidRevenue, 0);
    const annualTotalPending = monthlyBreakdown.reduce((acc, m) => acc + m.pendingRevenue, 0);

    const activeMonthData =
      selectedMonth !== "all" ? monthlyBreakdown[selectedMonth] : null;

    const totalPeriodRevenue =
      selectedMonth === "all" ? annualTotalProjected : activeMonthData ? activeMonthData.totalEstimated : monthlyProjectedFromPlans;

    const totalPaidRevenue =
      selectedMonth === "all" ? annualTotalPaid : activeMonthData ? activeMonthData.paidRevenue : 0;

    const totalPendingRevenue =
      selectedMonth === "all" ? annualTotalPending : activeMonthData ? activeMonthData.pendingRevenue : 0;

    const clientsWithPlanCount = clients.filter((c) => Boolean(c.planId)).length;
    const averageTicket =
      clientsWithPlanCount > 0
        ? Math.round(monthlyProjectedFromPlans / clientsWithPlanCount)
        : 0;

    return {
      monthlyProjectedFromPlans,
      totalPeriodRevenue,
      totalPaidRevenue,
      totalPendingRevenue,
      averageTicket,
      monthlyBreakdown,
      annualTotalProjected,
      annualTotalPaid,
      annualTotalPending,
      activeMonthData,
    };
  }, [clients, plans, bookings, selectedYear, selectedMonth, currentYear, currentMonthIdx]);

  // 2. Estadísticas de Clientes y Planes (Sincronizadas con el mes seleccionado)
  const clientStats = useMemo(() => {
    const totalClients = clients.length;
    const clientsWithPlan = clients.filter((c) => Boolean(c.planId));
    const clientsWithoutPlan = clients.filter((c) => !c.planId);

    const planBreakdown = plans.map((plan) => {
      const matchingClients = clients.filter((c) => c.planId === plan.id);
      const count = matchingClients.length;
      const percentage = totalClients > 0 ? (count / totalClients) * 100 : 0;
      const monthlyRevenue = matchingClients.reduce((acc, c) => {
        const price = c.customPrice !== undefined ? c.customPrice : plan.price;
        return acc + price;
      }, 0);

      return { plan, count, percentage, monthlyRevenue };
    });

    const singleClassCount = clientsWithoutPlan.length;
    const singleClassPercentage = totalClients > 0 ? (singleClassCount / totalClients) * 100 : 0;

    // Alumnos al día vs pendientes en el período seleccionado:
    const paidClientsCount =
      selectedMonth === "all"
        ? economicStats.monthlyBreakdown.reduce((acc, m) => acc + m.paidClientsInMonth, 0)
        : economicStats.activeMonthData
        ? economicStats.activeMonthData.paidClientsInMonth
        : 0;

    const pendingClientsCount =
      selectedMonth === "all"
        ? economicStats.monthlyBreakdown.reduce((acc, m) => acc + m.pendingClientsInMonth, 0)
        : economicStats.activeMonthData
        ? economicStats.activeMonthData.pendingClientsInMonth
        : 0;

    return {
      totalClients,
      clientsWithPlanCount: clientsWithPlan.length,
      planBreakdown,
      singleClassCount,
      singleClassPercentage,
      paidClientsCount,
      pendingClientsCount,
    };
  }, [clients, plans, economicStats, selectedMonth]);

  // 3. Estadísticas de Disciplinas
  const disciplineStats = useMemo(() => {
    const disciplineCount: Record<string, number> = {};
    bookings.forEach((b) => {
      if (b.status !== "cancelled" && b.discipline) {
        disciplineCount[b.discipline] = (disciplineCount[b.discipline] || 0) + 1;
      }
    });
    const total = Object.values(disciplineCount).reduce((a, b) => a + b, 0);
    return Object.entries(disciplineCount)
      .map(([name, count]) => ({
        name,
        count,
        percentage: total > 0 ? (count / total) * 100 : 0,
      }))
      .sort((a, b) => b.count - a.count);
  }, [bookings]);

  const formatMoney = (val: number) => `$${val.toLocaleString("es-AR")}`;

  const periodLabel =
    selectedMonth === "all"
      ? `Año ${selectedYear}`
      : `${MONTH_NAMES[selectedMonth]} ${selectedYear}`;

  return (
    <div className="space-y-4 sm:space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Header Card Propio de la Página */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-xs">
        <div className="flex items-center gap-3.5 sm:gap-4">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shadow-2xs shrink-0">
            <BarChart3 className="w-5 h-5 sm:w-5 sm:h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 leading-tight">
              Estadísticas y Métricas
            </h1>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Rendimiento del estudio, facturación proyectada y análisis de ocupación en tiempo real
            </p>
          </div>
        </div>
      </div>

      {/* Selector de Período y Pestañas */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-3.5 sm:p-4 shadow-xs space-y-2.5 sm:space-y-3">
        {/* VISTA MOBILE: Segmented Control 2x2 nativo */}
        <div className="block sm:hidden space-y-2.5">
          <div className="grid grid-cols-2 gap-1.5 p-1.5 bg-slate-100 dark:bg-slate-950/80 rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab("overview")}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs transition-all cursor-pointer ${
                activeTab === "overview"
                  ? "bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-xs font-black"
                  : "text-slate-600 dark:text-slate-400 font-semibold hover:text-slate-900"
              }`}
            >
              <span>📊</span>
              <span>Resumen</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("finance")}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs transition-all cursor-pointer ${
                activeTab === "finance"
                  ? "bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-xs font-black"
                  : "text-slate-600 dark:text-slate-400 font-semibold hover:text-slate-900"
              }`}
            >
              <span>💰</span>
              <span>Facturación</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("plans")}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs transition-all cursor-pointer ${
                activeTab === "plans"
                  ? "bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-xs font-black"
                  : "text-slate-600 dark:text-slate-400 font-semibold hover:text-slate-900"
              }`}
            >
              <span>👥</span>
              <span>Alumnos</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("disciplines")}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs transition-all cursor-pointer ${
                activeTab === "disciplines"
                  ? "bg-white dark:bg-indigo-600 text-slate-900 dark:text-white shadow-xs font-black"
                  : "text-slate-600 dark:text-slate-400 font-semibold hover:text-slate-900"
              }`}
            >
              <span>🧘‍♀️</span>
              <span>Disciplinas</span>
            </button>
          </div>

          {/* Selectores Mobile */}
          <div className="grid grid-cols-2 gap-2">
            <select
              value={selectedMonth}
              onChange={(e) =>
                setSelectedMonth(e.target.value === "all" ? "all" : parseInt(e.target.value, 10))
              }
              className="w-full px-2.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer shadow-2xs truncate"
            >
              <option value="all">🗓️ Todo el Año</option>
              {MONTH_NAMES.map((m, idx) => (
                <option key={idx} value={idx}>
                  {m}
                </option>
              ))}
            </select>

            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
              className="w-full px-2.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer shadow-2xs"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* VISTA DESKTOP / TABLET */}
        <div className="hidden sm:flex flex-wrap sm:items-center justify-between gap-2.5">
          {/* Pestañas de Navegación */}
          <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
            <button
              type="button"
              onClick={() => setActiveTab("overview")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeTab === "overview"
                  ? "bg-slate-900 text-white dark:bg-indigo-600 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              📊 Resumen General
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("finance")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeTab === "finance"
                  ? "bg-slate-900 text-white dark:bg-indigo-600 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              💰 Ingresos & Facturación
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("plans")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeTab === "plans"
                  ? "bg-slate-900 text-white dark:bg-indigo-600 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              👥 Alumnos & Planes
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("disciplines")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeTab === "disciplines"
                  ? "bg-slate-900 text-white dark:bg-indigo-600 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              🧘‍♀️ Disciplinas
            </button>
          </div>

          {/* Filtros de Mes y Año */}
          <div className="grid grid-cols-2 gap-2 shrink-0">
            <select
              value={selectedMonth}
              onChange={(e) =>
                setSelectedMonth(e.target.value === "all" ? "all" : parseInt(e.target.value, 10))
              }
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer shadow-2xs truncate"
            >
              <option value="all">🗓️ Todo el Año</option>
              {MONTH_NAMES.map((m, idx) => (
                <option key={idx} value={idx}>
                  {m}
                </option>
              ))}
            </select>

            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer shadow-2xs"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 1. PESTAÑA: RESUMEN GENERAL (OVERVIEW) */}
      {/* ============================================================ */}
      {activeTab === "overview" && (
        <div className="space-y-4 sm:space-y-6">
          {/* 4 KPIs Clave */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-xs space-y-1.5 sm:space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 truncate">
                  Ingresos ({periodLabel})
                </span>
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <DollarSign className="w-4 h-4" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 dark:text-slate-100 truncate">
                {formatMoney(economicStats.totalPeriodRevenue)}
              </div>
              <div className="text-[10px] sm:text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 truncate">
                Cobrado: {formatMoney(economicStats.totalPaidRevenue)}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-xs space-y-1.5 sm:space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 truncate">
                  Alumnos Activos
                </span>
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 dark:text-slate-100">
                {clientStats.totalClients}
              </div>
              <div className="text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {clientStats.clientsWithPlanCount} con plan activo
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-xs space-y-1.5 sm:space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 truncate">
                  Turnos Reservados
                </span>
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 dark:text-slate-100">
                {monthlySummaryDoc ? monthlySummaryDoc.totalBookings : bookings.length}
              </div>
              <div className="text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                En {periodLabel}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-xs space-y-1.5 sm:space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 truncate">
                  Arancel Promedio
                </span>
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                  <Award className="w-4 h-4" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 dark:text-slate-100 truncate">
                {formatMoney(economicStats.averageTicket)}
              </div>
              <div className="text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                Por alumno mensual
              </div>
            </div>
          </div>

          {/* Resumen rápido de Pagos & Estado */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-xs space-y-3 sm:space-y-4">
              <h3 className="text-xs font-bold uppercase text-slate-400 tracking-wider">
                Estado de Cobros ({periodLabel})
              </h3>
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <div className="p-3 sm:p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/40">
                  <span className="text-[10px] sm:text-[11px] font-bold text-emerald-700 dark:text-emerald-400 block">
                    Al Día
                  </span>
                  <div className="text-lg sm:text-xl font-black text-emerald-900 dark:text-emerald-200 mt-0.5">
                    {clientStats.paidClientsCount} {selectedMonth === "all" ? "cuotas" : "alumnos"}
                  </div>
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold block mt-1 truncate">
                    Cobrado: {formatMoney(economicStats.totalPaidRevenue)}
                  </span>
                </div>

                <div className="p-3 sm:p-4 rounded-2xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/40">
                  <span className="text-[10px] sm:text-[11px] font-bold text-amber-700 dark:text-amber-400 block">
                    Pendientes
                  </span>
                  <div className="text-lg sm:text-xl font-black text-amber-900 dark:text-amber-200 mt-0.5">
                    {clientStats.pendingClientsCount} {selectedMonth === "all" ? "cuotas" : "alumnos"}
                  </div>
                  <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold block mt-1 truncate">
                    Pendiente: {formatMoney(economicStats.totalPendingRevenue)}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-xs space-y-3 sm:space-y-4">
              <h3 className="text-xs font-bold uppercase text-slate-400 tracking-wider">
                Modalidad de Alumnos
              </h3>
              <div className="space-y-2.5 sm:space-y-3 pt-1">
                <div>
                  <div className="flex justify-between text-[11px] sm:text-xs font-bold mb-1">
                    <span>Con Plan / Abono Fijo</span>
                    <span className="text-indigo-600 dark:text-indigo-400">
                      {clientStats.clientsWithPlanCount} alumnos (
                      {clientStats.totalClients > 0
                        ? `${((clientStats.clientsWithPlanCount / clientStats.totalClients) * 100).toFixed(0)}%`
                        : "0%"}
                      )
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 sm:h-2.5 overflow-hidden">
                    <div
                      className="bg-indigo-600 h-full rounded-full"
                      style={{
                        width: `${
                          clientStats.totalClients > 0
                            ? (clientStats.clientsWithPlanCount / clientStats.totalClients) * 100
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] sm:text-xs font-bold mb-1">
                    <span>Clases Sueltas (Sin Plan)</span>
                    <span className="text-slate-500">
                      {clientStats.singleClassCount} alumnos ({clientStats.singleClassPercentage.toFixed(0)}%)
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 sm:h-2.5 overflow-hidden">
                    <div
                      className="bg-slate-400 h-full rounded-full"
                      style={{ width: `${clientStats.singleClassPercentage}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* 2. PESTAÑA: FINANZAS & FACTURACIÓN */}
      {/* ============================================================ */}
      {activeTab === "finance" && (
        <div className="space-y-4 sm:space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-xs space-y-4 sm:space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Evolución Mensual ({selectedYear})</span>
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Haz clic en cualquier mes para filtrar el período
                </p>
              </div>
              <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                Total Anual Estimado: {formatMoney(economicStats.annualTotalProjected)}
              </span>
            </div>

            {/* Grilla de 12 meses adaptada a Mobile */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
              {economicStats.monthlyBreakdown.map((m) => {
                const isSelected = selectedMonth === m.monthIndex;
                return (
                  <button
                    key={m.monthIndex}
                    type="button"
                    onClick={() => setSelectedMonth(m.monthIndex)}
                    className={`p-3 sm:p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? "bg-indigo-600 text-white border-indigo-600 shadow-md ring-2 ring-indigo-400/40"
                        : m.isCurrentMonth
                        ? "bg-indigo-50/60 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800 text-slate-900 dark:text-slate-100"
                        : "bg-slate-50 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-indigo-300"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>{m.monthName}</span>
                      {m.isCurrentMonth && !isSelected && (
                        <span className="w-2 h-2 rounded-full bg-indigo-600" />
                      )}
                    </div>
                    <div className="text-sm sm:text-base font-black mt-1">
                      {formatMoney(m.totalEstimated)}
                    </div>
                    <div
                      className={`text-[10px] font-bold mt-0.5 truncate ${
                        isSelected ? "text-emerald-200" : "text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      Cobrado: {formatMoney(m.paidRevenue)}
                    </div>
                    <div
                      className={`text-[10px] mt-0.5 font-medium truncate ${
                        isSelected ? "text-indigo-100" : "text-slate-400"
                      }`}
                    >
                      {m.bookingsCount} turnos • {m.paidClientsInMonth} al día
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* 3. PESTAÑA: ALUMNOS & PLANES */}
      {/* ============================================================ */}
      {activeTab === "plans" && (
        <div className="space-y-4 sm:space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Users className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>Distribución de Alumnos por Plan</span>
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Desglose de alumnos inscriptos en cada modalidad
                </p>
              </div>
              <span className="text-xs font-black text-indigo-600 dark:text-indigo-400">
                {clientStats.totalClients} Alumnos en total
              </span>
            </div>

            <div className="space-y-2.5 sm:space-y-3">
              {clientStats.planBreakdown.map(({ plan, count, percentage, monthlyRevenue }) => (
                <div
                  key={plan.id}
                  className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800/80 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <div className="font-bold text-slate-900 dark:text-slate-100 truncate pr-2">
                      {plan.name} ({plan.classesPerWeek}x sem)
                    </div>
                    <div className="font-black text-slate-900 dark:text-slate-100 shrink-0">
                      {count} alumnos ({percentage.toFixed(0)}%)
                    </div>
                  </div>

                  <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-indigo-600 h-full rounded-full transition-all duration-500"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-medium gap-0.5 pt-0.5">
                    <span>Arancel base: ${plan.price.toLocaleString("es-AR")}</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      Total: {formatMoney(monthlyRevenue)} / mes
                    </span>
                  </div>
                </div>
              ))}

              <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800/80 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <div className="font-bold text-slate-800 dark:text-slate-200 truncate pr-2">
                    Sin Plan (Clases Sueltas)
                  </div>
                  <div className="font-black text-slate-700 dark:text-slate-300 shrink-0">
                    {clientStats.singleClassCount} alumnos ({clientStats.singleClassPercentage.toFixed(0)}%)
                  </div>
                </div>
                <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-slate-400 h-full rounded-full"
                    style={{ width: `${clientStats.singleClassPercentage}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* 4. PESTAÑA: DISCIPLINAS */}
      {/* ============================================================ */}
      {activeTab === "disciplines" && (
        <div className="space-y-4 sm:space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-purple-600 shrink-0" />
                  <span>Disciplinas Más Demandadas</span>
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Volumen de turnos por especialidad
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
              {disciplineStats.map((disc) => (
                <div
                  key={disc.name}
                  className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800/80 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900 dark:text-slate-100 truncate pr-2">
                      {disc.name}
                    </span>
                    <span className="font-black text-purple-600 dark:text-purple-400 shrink-0">
                      {disc.percentage.toFixed(0)}%
                    </span>
                  </div>
                  <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-purple-600 h-full rounded-full transition-all duration-500"
                      style={{ width: `${disc.percentage}%` }}
                    />
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                    {disc.count} turnos tomados
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
