"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from "react";
import { usePathname } from "next/navigation";
import { Shift, Booking, Instructor, Client, EmailLog, StudioSettings, ShiftStatus, Discipline, Plan, FeedbackComment } from "@/types";
import {
  initialShifts,
  initialBookings,
  initialInstructors,
  initialClients,
  initialEmailLogs,
  initialStudioSettings,
  initialDisciplines,
  initialPlans,
} from "@/lib/mockData";
import { generateBookingSearchKeywords } from "@/lib/searchKeywords";
import { parseShiftDateTime, isShiftInFuture, isShiftPast, getHoursUntilShift } from "@/lib/dateUtils";
import { getFirebaseDb } from "@/lib/firebase";
import {
  collection,
  getDocs,
  getDoc,
  setDoc,
  doc,
  deleteDoc,
  writeBatch,
  onSnapshot,
  query,
  where,
  deleteField,
} from "firebase/firestore";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

// Helpers para sanitizar datos antes de enviar a Firestore (reemplaza undefined por deleteField para merge o los filtra)
function prepareFirestoreMerge(updates: Record<string, any>): Record<string, any> {
  const clean: Record<string, any> = {};
  for (const [key, value] of Object.entries(updates)) {
    if (value === undefined) {
      clean[key] = deleteField();
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

function prepareFirestoreDoc(data: Record<string, any>): Record<string, any> {
  const clean: Record<string, any> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) {
      clean[key] = value;
    }
  }
  return clean;
}

function getMondayDate(dateStr?: string): string {
  if (!dateStr) return "";
  const parts = dateStr.split("-").map(Number);
  const base = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1, 12, 0, 0);
  const day = base.getDay();
  const diff = base.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(base);
  monday.setDate(diff);
  const yy = monday.getFullYear();
  const mm = String(monday.getMonth() + 1).padStart(2, "0");
  const dd = String(monday.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export interface ToastNotification {
  id: string;
  message: string;
  type: "success" | "error" | "info";
}

interface DataContextType {
  shifts: Shift[];
  bookings: Booking[];
  instructors: Instructor[];
  clients: Client[];
  plans: Plan[];
  feedbackComments: FeedbackComment[];
  feedbackLoaded: boolean;
  emailLogs: EmailLog[];
  settings: StudioSettings;
  disciplines: Discipline[];
  loading: boolean;
  isFirebaseActive: boolean;
  showToast: (message: string, type?: "success" | "error" | "info") => void;
  addFeedbackComment: (comment: Omit<FeedbackComment, "id" | "createdAt">) => Promise<FeedbackComment>;
  deleteFeedbackComment: (id: string) => Promise<void>;
  updateFeedbackCommentStatus: (id: string, status: FeedbackComment["status"]) => Promise<void>;
  replyFeedbackComment: (id: string, reply: string, replyAuthor: string) => Promise<void>;
  addDiscipline: (data: { name: string; slug?: string; description?: string; color?: string }) => Promise<Discipline>;
  deleteDiscipline: (id: string) => Promise<void>;
  updateDiscipline: (id: string, updates: Partial<Discipline>) => Promise<void>;
  addPlan: (data: Omit<Plan, "id">) => Promise<Plan>;
  updatePlan: (id: string, updates: Partial<Plan>) => Promise<void>;
  deletePlan: (id: string) => Promise<void>;
  getClientWeeklyUsage: (clientIdOrEmail: string, targetDate?: string) => {
    used: number;
    total: number;
    remaining: number;
    planName: string;
    hasPlan: boolean;
  };
  getClientMonthlyUsage: (clientIdOrEmail: string, targetMonthOrDate?: string) => {
    used: number;
    total: number;
    remaining: number;
    planName: string;
    hasPlan: boolean;
  };
  toggleClientWeeklyPayment: (clientId: string, mondayDateStr: string) => Promise<void>;
  toggleClientMonthlyPayment: (clientId: string, monthKey: string) => Promise<void>;
  addShift: (shift: Omit<Shift, "id" | "bookedCount" | "status" | "createdAt">) => Promise<Shift>;
  addShiftsBatch: (shiftsData: Omit<Shift, "id" | "bookedCount" | "status" | "createdAt">[]) => Promise<Shift[]>;
  updateShift: (id: string, updates: Partial<Shift>) => Promise<void>;
  deleteShift: (id: string) => Promise<void>;
  createBooking: (bookingInput: {
    shiftId: string;
    clientName: string;
    clientEmail?: string;
    clientPhone?: string;
    notes?: string;
    allowPast?: boolean;
    planId?: string;
    planName?: string;
    planClassesPerWeek?: number;
  }) => Promise<{ booking: Booking; cancellationCode: string; cancellationUrl: string }>;
  cancelBookingByCode: (
    cancellationCode: string,
    reason?: string,
    force?: boolean
  ) => Promise<{ success: boolean; message: string; booking?: Booking }>;
  rescheduleBooking: (
    cancellationCode: string,
    newShiftId: string
  ) => Promise<{ success: boolean; message: string; booking?: Booking }>;
  updateBookingStatus: (id: string, status: Booking["status"]) => Promise<void>;
  addInstructor: (instructor: Omit<Instructor, "id">) => Promise<Instructor>;
  updateInstructor: (id: string, updates: Partial<Instructor>) => Promise<void>;
  deleteInstructor: (id: string) => Promise<void>;
  addClient: (client: Omit<Client, "id" | "totalBookings" | "attendedBookings" | "cancelledBookings" | "lastBookingDate" | "createdAt"> & Partial<Client>) => Promise<Client>;
  updateClient: (id: string, updates: Partial<Client>) => Promise<void>;
  deleteClient: (id: string) => Promise<void>;
  updateSettings: (updates: Partial<StudioSettings>) => Promise<void>;
  resetToMockData: () => Promise<void>;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

const LOCAL_STORAGE_KEY_PREFIX = "pilates_app_v2_";

function calculateShiftStatus(capacity: number, bookedCount: number): ShiftStatus {
  if (bookedCount >= capacity) return "full";
  if (bookedCount >= capacity - 2 && capacity > 2) return "almost_full";
  return "available";
}

function migrateWeeklyToMonthlyUsage(weeklyUsageMap?: Record<string, number>): Record<string, number> {
  const monthly: Record<string, number> = {};
  if (!weeklyUsageMap) return monthly;

  Object.entries(weeklyUsageMap).forEach(([mondayStr, count]) => {
    if (typeof count === "number" && count > 0) {
      try {
        const mon = new Date(mondayStr + "T12:00:00");
        const midWeek = new Date(mon);
        midWeek.setDate(mon.getDate() + 3);
        const monthKey = midWeek.toISOString().slice(0, 7);
        monthly[monthKey] = (monthly[monthKey] || 0) + count;
      } catch {
        const fallbackMonth = mondayStr.slice(0, 7);
        monthly[fallbackMonth] = (monthly[fallbackMonth] || 0) + count;
      }
    }
  });

  return monthly;
}

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [instructors, setInstructors] = useState<Instructor[]>([]);
  const [rawClients, setRawClients] = useState<Client[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>([]);
  const [settings, setSettings] = useState<StudioSettings>(initialStudioSettings);
  const [disciplines, setDisciplines] = useState<Discipline[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [feedbackComments, setFeedbackComments] = useState<FeedbackComment[]>([]);
  const [feedbackLoaded, setFeedbackLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isFirebaseActive, setIsFirebaseActive] = useState(false);
  const [toasts, setToasts] = useState<ToastNotification[]>([]);

  // Clientes calculados en tiempo real sincronizados con la lista activa de bookings
  const clients: Client[] = useMemo(() => {
    return (rawClients || [])
      .filter((client): client is Client => Boolean(client && typeof client === "object"))
      .map((client) => {
        const clientName = (client.name || "Sin nombre").trim() || "Sin nombre";
        const clientEmail = client.email || "";
        const clientPhone = client.phone || "";
        const clientEmailNorm = clientEmail.trim().toLowerCase();
        const clientPhoneDigits = clientPhone.replace(/\D/g, "");

        const clientBookings = bookings.filter((b) => {
          const bEmailNorm = (b.clientEmail || "").trim().toLowerCase();
          const bPhoneDigits = (b.clientPhone || "").replace(/\D/g, "");

          const matchEmail = Boolean(clientEmailNorm && bEmailNorm && bEmailNorm === clientEmailNorm);
          const matchPhone = Boolean(
            clientPhoneDigits.length >= 6 &&
            bPhoneDigits.length >= 6 &&
            (bPhoneDigits.endsWith(clientPhoneDigits) || clientPhoneDigits.endsWith(bPhoneDigits) || bPhoneDigits === clientPhoneDigits)
          );

          return matchEmail || matchPhone;
        });

        const confirmedCount = clientBookings.filter((b) => b.status === "confirmed").length;
        const cancelledCount = clientBookings.filter((b) => b.status === "cancelled").length;
        const attendedCount = clientBookings.filter((b) => b.status === "attended").length;

        // Última fecha de clase activa o asistida
        const sortedDates = clientBookings
          .filter((b) => b.status !== "cancelled")
          .map((b) => `${b.shiftDate} ${b.shiftTime}`)
          .sort()
          .reverse();

        const lastBookingDate = sortedDates[0] ? sortedDates[0].split(" ")[0] : client.lastBookingDate || "";

        // Estado de pago del mes en curso: cada mes inicia como pendiente si no está marcado como pagado
        const currentMonthKey = new Date().toISOString().slice(0, 7);
        const isCurrentMonthPaid = Boolean(client.monthlyPayments?.[currentMonthKey]);
        const currentMonthStatus: "paid" | "pending" | "overdue" = client.planId
          ? (isCurrentMonthPaid ? "paid" : "pending")
          : (client.paymentStatus || "pending");

        return {
          ...client,
          id: client.id || `client_${Math.random().toString(36).substring(2, 9)}`,
          name: clientName,
          email: clientEmail,
          phone: clientPhone,
          totalBookings: confirmedCount,
          cancelledBookings: cancelledCount,
          attendedBookings: attendedCount,
          lastBookingDate,
          paymentStatus: currentMonthStatus,
        };
      });
  }, [rawClients, bookings]);

  const showToast = useCallback((message: string, type: "success" | "error" | "info" = "info") => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const pathname = usePathname();
  const isPublicRoute = Boolean(pathname?.startsWith("/reservar") || pathname?.startsWith("/cancelar"));

  // Load data from Firestore & LocalStorage cache with Realtime Synchronization
  useEffect(() => {
    let isMounted = true;
    const unsubscribes: Array<() => void> = [];

    async function initRealtimeData() {
      try {
        // Limpiar caches anteriores con datos de muestra
        ["shifts", "bookings", "instructors", "clients", "emails"].forEach((k) => {
          localStorage.removeItem("pilates_app_" + k);
        });

        // 1. Cargar caché de LocalStorage para renderizado inicial instantáneo
        const cachedSettings = localStorage.getItem(LOCAL_STORAGE_KEY_PREFIX + "settings");
        const cachedDisciplines = localStorage.getItem(LOCAL_STORAGE_KEY_PREFIX + "disciplines");
        const cachedPlans = localStorage.getItem(LOCAL_STORAGE_KEY_PREFIX + "plans");

        if (cachedSettings) {
          try {
            const parsed = JSON.parse(cachedSettings);
            setSettings({
              ...initialStudioSettings,
              ...parsed,
              bookingWeeksAhead: parsed.bookingWeeksAhead ?? initialStudioSettings.bookingWeeksAhead ?? 2,
              blockedDates: Array.isArray(parsed.blockedDates) ? parsed.blockedDates : [],
              publicNoticeBanner: parsed.publicNoticeBanner || "",
            });
          } catch {}
        }
        if (cachedDisciplines) {
          try {
            setDisciplines(JSON.parse(cachedDisciplines));
          } catch {}
        }
        if (cachedPlans) {
          try {
            setPlans(JSON.parse(cachedPlans));
          } catch {}
        }

        if (!isPublicRoute) {
          const cachedShifts = localStorage.getItem(LOCAL_STORAGE_KEY_PREFIX + "shifts");
          const cachedBookings = localStorage.getItem(LOCAL_STORAGE_KEY_PREFIX + "bookings");
          const cachedInstructors = localStorage.getItem(LOCAL_STORAGE_KEY_PREFIX + "instructors");
          const cachedClients = localStorage.getItem(LOCAL_STORAGE_KEY_PREFIX + "clients");
          const cachedEmails = localStorage.getItem(LOCAL_STORAGE_KEY_PREFIX + "emails");

          if (cachedShifts) {
            try {
              setShifts(JSON.parse(cachedShifts));
            } catch {}
          }
          if (cachedBookings) {
            try {
              setBookings(JSON.parse(cachedBookings));
            } catch {}
          }
          if (cachedInstructors) {
            try {
              setInstructors(JSON.parse(cachedInstructors));
            } catch {}
          }
          if (cachedClients) {
            try {
              const parsed = JSON.parse(cachedClients);
              if (Array.isArray(parsed)) {
                setRawClients(
                  parsed
                    .filter((c) => Boolean(c && typeof c === "object"))
                    .map((c) => ({
                      ...c,
                      id: c.id || `client_${Math.random().toString(36).substring(2, 9)}`,
                      name: (c.name || "Sin nombre").trim() || "Sin nombre",
                      email: c.email || "",
                      phone: c.phone || "",
                    }))
                );
              }
            } catch {}
          }
          if (cachedEmails) {
            try {
              setEmailLogs(JSON.parse(cachedEmails));
            } catch {}
          }
        }

        // 2. Suscribirse a Firestore en tiempo real con onSnapshot (Fuente única de la verdad)
        const db = getFirebaseDb();
        if (db) {
          try {
            // Si es ruta pública (/reservar, /cancelar), no suscribimos a colecciones privadas
            if (!isPublicRoute) {
              // Alumnos / Clientes en tiempo real con auto-migración de weeklyUsageMap a monthlyUsageMap
              const unsubClients = onSnapshot(
                collection(db, "pilates_clients"),
                (snap) => {
                  if (isMounted) {
                    const dbClients = snap.docs.map((d) => {
                      const data = d.data();
                      return {
                        id: d.id,
                        ...data,
                        name: (data?.name || data?.clientName || data?.fullName || "Sin nombre").trim() || "Sin nombre",
                        email: data?.email || "",
                        phone: data?.phone || "",
                      } as Client;
                    });

                    const clientsToPersist: Client[] = [];
                    const updatedClients = dbClients.map((client) => {
                      if (!client.weeklyUsageMap || Object.keys(client.weeklyUsageMap).length === 0) {
                        return client;
                      }
                      // Si la clienta ya tiene monthlyUsageMap inicializado, no migrar desde weeklyUsageMap
                      if (client.monthlyUsageMap && Object.keys(client.monthlyUsageMap).length > 0) {
                        return client;
                      }

                      const calculatedMonthly = migrateWeeklyToMonthlyUsage(client.weeklyUsageMap);
                      if (Object.keys(calculatedMonthly).length > 0) {
                        const updatedClient = { ...client, monthlyUsageMap: calculatedMonthly };
                        clientsToPersist.push(updatedClient);
                        return updatedClient;
                      }
                      return client;
                    });

                    setRawClients(updatedClients);
                    setIsFirebaseActive(true);
                    setLoading(false);

                    // Persistir migraciones pendientes en Firestore (asíncrono en background)
                    if (clientsToPersist.length > 0) {
                      clientsToPersist.forEach(async (c) => {
                        try {
                          await setDoc(
                            doc(db, "pilates_clients", c.id),
                            { monthlyUsageMap: c.monthlyUsageMap },
                            { merge: true }
                          );
                        } catch (mErr) {
                          console.warn(`Error guardando migración monthlyUsageMap para ${c.name}:`, mErr);
                        }
                      });
                    }
                  }
                },
                (err) => {
                  console.warn("Realtime clients listener error:", err);
                  if (isMounted) setLoading(false);
                }
              );
              unsubscribes.push(unsubClients);

              // Instructores en tiempo real
              const unsubInstructors = onSnapshot(
                collection(db, "pilates_instructors"),
                (snap) => {
                  if (isMounted) {
                    const dbInstructors = snap.docs.map((d) => d.data() as Instructor);
                    setInstructors(dbInstructors);
                  }
                },
                (err) => console.warn("Realtime instructors listener error:", err)
              );
              unsubscribes.push(unsubInstructors);
            }

            // Planes en tiempo real (Persistidos en pilates_settings/plans)
            const unsubPlans = onSnapshot(
              doc(db, "pilates_settings", "plans"),
              (snap) => {
                if (isMounted && snap.exists()) {
                  const data = snap.data();
                  if (data?.list && Array.isArray(data.list)) {
                    setPlans(data.list as Plan[]);
                  }
                }
              },
              (err) => console.warn("Realtime plans listener error:", err)
            );
            unsubscribes.push(unsubPlans);

            // Disciplinas en tiempo real (Persistidos en pilates_settings/disciplines)
            const unsubDisciplines = onSnapshot(
              doc(db, "pilates_settings", "disciplines"),
              (snap) => {
                if (isMounted && snap.exists()) {
                  const data = snap.data();
                  if (data?.list && Array.isArray(data.list)) {
                    setDisciplines(data.list as Discipline[]);
                  }
                }
              },
              (err) => console.warn("Realtime disciplines listener error:", err)
            );
            unsubscribes.push(unsubDisciplines);

            // Comentarios y Feedback en tiempo real (Persistidos en pilates_settings/feedback_comments)
            const unsubFeedback = onSnapshot(
              doc(db, "pilates_settings", "feedback_comments"),
              (snap) => {
                if (isMounted) {
                  if (snap.exists()) {
                    const data = snap.data();
                    if (data?.list && Array.isArray(data.list)) {
                      setFeedbackComments(data.list as FeedbackComment[]);
                    }
                  }
                  setFeedbackLoaded(true);
                }
              },
              (err) => {
                console.warn("Realtime feedback listener error:", err);
                if (isMounted) setFeedbackLoaded(true);
              }
            );
            unsubscribes.push(unsubFeedback);

            // Settings en tiempo real
            const unsubSettings = onSnapshot(
              collection(db, "pilates_settings"),
              async (snap) => {
                if (isMounted && !snap.empty) {
                  const generalDoc = snap.docs.find((d) => d.id === "general");
                  if (generalDoc) {
                    const loaded = generalDoc.data() as Partial<StudioSettings>;
                    const officialAddress = "Cesar Diaz 3031, CABA";
                    const officialStudioName = "Selene Pilates";
                    const officialInstagram = "@selene.pilates";

                    setSettings({
                      ...initialStudioSettings,
                      ...loaded,
                      bookingWeeksAhead: loaded.bookingWeeksAhead ?? initialStudioSettings.bookingWeeksAhead ?? 2,
                      blockedDates: Array.isArray(loaded.blockedDates) ? loaded.blockedDates : [],
                      publicNoticeBanner: loaded.publicNoticeBanner || "",
                      address: officialAddress,
                      studioName: officialStudioName,
                      instagram: officialInstagram,
                    });

                    if (loaded.address !== officialAddress || loaded.studioName !== officialStudioName) {
                      try {
                        await setDoc(
                          doc(db, "pilates_settings", "general"),
                          {
                            ...loaded,
                            address: officialAddress,
                            studioName: officialStudioName,
                            instagram: officialInstagram,
                          },
                          { merge: true }
                        );
                      } catch (syncErr) {
                        console.warn("Could not sync updated address to firestore:", syncErr);
                      }
                    }
                  }
                }
              },
              (err) => console.warn("Realtime settings listener error:", err)
            );
            unsubscribes.push(unsubSettings);
          } catch (fireErr) {
            console.warn("Firestore sync status (check rules):", fireErr);
          }
        }
      } catch (err) {
        console.warn("Storage loading error:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    initRealtimeData();

    return () => {
      isMounted = false;
      unsubscribes.forEach((unsub) => unsub());
    };
  }, [isPublicRoute]);

  // Save changes to localStorage cache
  useEffect(() => {
    if (loading) return;
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY_PREFIX + "shifts", JSON.stringify(shifts));
      localStorage.setItem(LOCAL_STORAGE_KEY_PREFIX + "bookings", JSON.stringify(bookings));
      localStorage.setItem(LOCAL_STORAGE_KEY_PREFIX + "instructors", JSON.stringify(instructors));
      localStorage.setItem(LOCAL_STORAGE_KEY_PREFIX + "clients", JSON.stringify(clients));
      localStorage.setItem(LOCAL_STORAGE_KEY_PREFIX + "emails", JSON.stringify(emailLogs));
      localStorage.setItem(LOCAL_STORAGE_KEY_PREFIX + "settings", JSON.stringify(settings));
      localStorage.setItem(LOCAL_STORAGE_KEY_PREFIX + "disciplines", JSON.stringify(disciplines));
      localStorage.setItem(LOCAL_STORAGE_KEY_PREFIX + "plans", JSON.stringify(plans));
    } catch (e) {
      console.warn("LocalStorage save error:", e);
    }
  }, [shifts, bookings, instructors, clients, emailLogs, settings, disciplines, plans, loading]);

  const addShift = useCallback(
    async (
      shiftData: Omit<Shift, "id" | "bookedCount" | "status" | "createdAt">
    ): Promise<Shift> => {
      const dayOfWeek = new Date(shiftData.date + "T12:00:00").getDay();
      if (dayOfWeek === 0) {
        throw new Error("No está permitido crear clases los domingos.");
      }

      const newShift: Shift = {
        ...shiftData,
        id: `shift-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        bookedCount: 0,
        status: "available",
        createdAt: new Date().toISOString(),
      };

      setShifts((prev) => [newShift, ...prev]);

      const db = getFirebaseDb();
      if (db) {
        try {
          await setDoc(doc(db, "pilates_shifts", newShift.id), newShift);
          setIsFirebaseActive(true);
        } catch (e) {
          console.warn("Firestore error adding shift:", e);
        }
      }

      showToast(`Clase "${newShift.title}" programada exitosamente`, "success");
      return newShift;
    },
    [showToast]
  );

  const addShiftsBatch = useCallback(
    async (
      shiftsData: Omit<Shift, "id" | "bookedCount" | "status" | "createdAt">[]
    ): Promise<Shift[]> => {
      const nowStr = new Date().toISOString();
      const validShiftsData = shiftsData.filter((s) => {
        const day = new Date(s.date + "T12:00:00").getDay();
        return day !== 0;
      });

      const newShifts: Shift[] = validShiftsData.map((shiftData, idx) => ({
        ...shiftData,
        id: `shift-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
        bookedCount: 0,
        status: "available",
        createdAt: nowStr,
      }));

      setShifts((prev) => [...newShifts, ...prev]);

      const db = getFirebaseDb();
      if (db && newShifts.length > 0) {
        try {
          const batch = writeBatch(db);
          newShifts.forEach((s) => {
            batch.set(doc(db, "pilates_shifts", s.id), s);
          });
          await batch.commit();
          setIsFirebaseActive(true);
        } catch (e) {
          console.warn("Firestore error batch adding shifts:", e);
        }
      }

      showToast(`Se programaron ${newShifts.length} turnos con éxito`, "success");
      return newShifts;
    },
    [showToast]
  );

  const updateShift = useCallback(async (id: string, updates: Partial<Shift>) => {
    if (updates.date) {
      const day = new Date(updates.date + "T12:00:00").getDay();
      if (day === 0) {
        throw new Error("No está permitido programar clases los domingos.");
      }
    }

    setShifts((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const updated = { ...s, ...updates };
        updated.status = calculateShiftStatus(updated.capacity, updated.bookedCount);
        return updated;
      })
    );

    const db = getFirebaseDb();
    if (db) {
      try {
        await setDoc(doc(db, "pilates_shifts", id), updates, { merge: true });
      } catch (e) {
        console.warn("Firestore error updating shift:", e);
      }
    }

    showToast("Clase actualizada correctamente", "success");
  }, [showToast]);

  const deleteShift = useCallback(async (id: string) => {
    setShifts((prev) => prev.filter((s) => s.id !== id));
    setBookings((prev) => prev.filter((b) => b.shiftId !== id));

    const db = getFirebaseDb();
    if (db) {
      try {
        await deleteDoc(doc(db, "pilates_shifts", id));
        
        // Eliminación en cascada de reservas asociadas en Firestore
        const bookingsQuery = query(collection(db, "pilates_bookings"), where("shiftId", "==", id));
        const bookingsSnap = await getDocs(bookingsQuery);
        if (!bookingsSnap.empty) {
          const batch = writeBatch(db);
          bookingsSnap.docs.forEach((bDoc) => {
            batch.delete(bDoc.ref);
          });
          await batch.commit();
        }
      } catch (e) {
        console.warn("Firestore error deleting shift & cascade bookings:", e);
      }
    }

    showToast("Clase eliminada y reservas asociadas liberadas", "info");
  }, [showToast]);

  const createBooking = useCallback(
    async (input: {
      shiftId: string;
      clientName: string;
      clientEmail?: string;
      clientPhone?: string;
      notes?: string;
      allowPast?: boolean;
      planId?: string;
      planName?: string;
      planClassesPerWeek?: number;
    }) => {
      const db = getFirebaseDb();
      let targetShift = shifts.find((s) => s.id === input.shiftId);
      let existingShiftBookings: Booking[] | null = null;

      if (db) {
        try {
          const [sSnap, bSnap] = await Promise.all([
            getDoc(doc(db, "pilates_shifts", input.shiftId)),
            getDocs(query(collection(db, "pilates_bookings"), where("shiftId", "==", input.shiftId))),
          ]);
          if (sSnap.exists()) {
            targetShift = sSnap.data() as Shift;
          }
          existingShiftBookings = bSnap.docs
            .map((d) => d.data() as Booking)
            .filter((b) => b && b.id && !b.id.startsWith("_"));
        } catch (err) {
          console.warn("Error fetching shift directly from firestore:", err);
        }
      }

      if (!targetShift) {
        throw new Error("El turno seleccionado no existe.");
      }

      // Validar que la clase no haya comenzado ya
      if (!input.allowPast) {
        try {
          const now = new Date();
          const [year, month, day] = targetShift.date.split("-").map(Number);
          const [hours, minutes] = targetShift.startTime.split(":").map(Number);
          const shiftStartDateTime = new Date(year, month - 1, day, hours, minutes, 0, 0);
          if (now.getTime() >= shiftStartDateTime.getTime()) {
            throw new Error("No es posible reservar un turno que ya ha comenzado o pertenece a un horario pasado.");
          }
        } catch (e: any) {
          if (e.message.includes("No es posible reservar")) {
            throw e;
          }
        }
      }

      // Calcular los cupos realmente ocupados (excluyendo canceladas y ausentes)
      const currentOccupiedCount =
        existingShiftBookings !== null
          ? existingShiftBookings.filter((b) => b.status !== "cancelled" && b.status !== "no_show").length
          : targetShift.bookedCount;

      if (currentOccupiedCount >= targetShift.capacity) {
        throw new Error("Lo sentimos, este turno ya está completo.");
      }

      const trimmedName = input.clientName.trim();
      const trimmedEmail = (input.clientEmail || "").trim().toLowerCase();
      const trimmedPhone = (input.clientPhone || "").trim();

      if (!trimmedName) {
        throw new Error("Por favor ingresa tu nombre y apellido.");
      }

      if (!trimmedEmail && !trimmedPhone) {
        throw new Error("Debes proporcionar al menos un medio de contacto: Correo electrónico o Teléfono / WhatsApp.");
      }

      // Check if client is already booked in this shift
      const phoneDigits = trimmedPhone.replace(/\D/g, "");
      const bookingsToCheck = existingShiftBookings !== null ? existingShiftBookings : bookings;
      const isDuplicate = bookingsToCheck.some((b) => {
        if (b.shiftId !== input.shiftId || b.status === "cancelled") return false;
        const matchEmail = Boolean(trimmedEmail && b.clientEmail && b.clientEmail.toLowerCase() === trimmedEmail);
        const bPhoneDigits = (b.clientPhone || "").replace(/\D/g, "");
        const matchPhone = Boolean(
          phoneDigits.length >= 6 &&
          bPhoneDigits.length >= 6 &&
          (bPhoneDigits.endsWith(phoneDigits) || phoneDigits.endsWith(bPhoneDigits) || bPhoneDigits === phoneDigits)
        );
        return matchEmail || matchPhone;
      });

      if (isDuplicate) {
        throw new Error("Ya te encuentras inscripta/o en este turno.");
      }

      // Generate unique alphanumeric cancellation token
      const randomCode = Math.random().toString(36).substring(2, 6).toUpperCase();
      const clientInitials = trimmedName.replace(/\s+/g, "").substring(0, 4).toUpperCase();
      const cancellationCode = `PIL-${clientInitials}-${randomCode}`;
      const cancellationUrl = `/cancelar/${cancellationCode}`;

      const newBooking: Booking = {
        id: `book-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
        shiftId: targetShift.id,
        shiftTitle: targetShift.title,
        shiftDate: targetShift.date,
        shiftTime: targetShift.startTime,
        discipline: targetShift.discipline,
        instructorName: targetShift.instructorName,
        room: targetShift.room,
        clientName: trimmedName,
        clientEmail: trimmedEmail,
        clientPhone: trimmedPhone,
        cancellationCode,
        status: "confirmed",
        notes: input.notes || "",
        price: targetShift.price,
        createdAt: new Date().toISOString(),
      };
      newBooking.searchKeywords = generateBookingSearchKeywords(newBooking);

      // 1. Update Shift booked count
      const updatedBookedCount = currentOccupiedCount + 1;
      const updatedShiftStatus = calculateShiftStatus(targetShift.capacity, updatedBookedCount);

      setShifts((prev) =>
        prev.map((s) =>
          s.id === targetShift.id
            ? { ...s, bookedCount: updatedBookedCount, status: updatedShiftStatus }
            : s
        )
      );

      // 2. Add Booking
      setBookings((prev) => [newBooking, ...prev]);

      // 3. Upsert Client (Buscar o crear alumno)
      let targetClient: Client;
      let existingClient = clients.find(
        (c) =>
          (trimmedEmail && c.email && c.email.toLowerCase() === trimmedEmail) ||
          (trimmedPhone && c.phone && c.phone === trimmedPhone)
      );

      // Si no está en memoria local, buscar en Firestore para no duplicar ni perder su plan
      if (!existingClient && db) {
        try {
          if (trimmedEmail) {
            const snap = await getDocs(
              query(collection(db, "pilates_clients"), where("email", "==", trimmedEmail))
            );
            if (!snap.empty) {
              const matches = snap.docs.map((d) => d.data() as Client);
              existingClient = matches.find((m) => m.planId || m.planName || m.planClassesPerWeek) || matches[0];
            }
          }
          if (!existingClient && trimmedPhone) {
            const snap = await getDocs(
              query(collection(db, "pilates_clients"), where("phone", "==", trimmedPhone))
            );
            if (!snap.empty) {
              const matches = snap.docs.map((d) => d.data() as Client);
              existingClient = matches.find((m) => m.planId || m.planName || m.planClassesPerWeek) || matches[0];
            }
          }
        } catch (err) {
          console.warn("Error searching existing client in Firestore:", err);
        }
      }

      const isNewClient = !existingClient;
      const shiftMonday = getMondayDate(targetShift.date);
      const shiftMonth = targetShift.date.slice(0, 7);

      if (existingClient) {
        const currentUsageMap = existingClient.weeklyUsageMap || {};
        const currentMonthlyMap = existingClient.monthlyUsageMap || migrateWeeklyToMonthlyUsage(currentUsageMap);
        targetClient = {
          ...existingClient,
          name: trimmedName || existingClient.name,
          email: trimmedEmail || existingClient.email,
          phone: trimmedPhone || existingClient.phone,
          totalBookings: (existingClient.totalBookings || 0) + 1,
          lastBookingDate: targetShift.date,
          planId: input.planId !== undefined ? input.planId : existingClient.planId,
          planName: input.planName !== undefined ? input.planName : existingClient.planName,
          planClassesPerWeek: input.planClassesPerWeek !== undefined ? input.planClassesPerWeek : existingClient.planClassesPerWeek,
          weeklyUsageMap: {
            ...currentUsageMap,
            [shiftMonday]: (currentUsageMap[shiftMonday] || 0) + 1,
          },
          monthlyUsageMap: {
            ...currentMonthlyMap,
            [shiftMonth]: (currentMonthlyMap[shiftMonth] || 0) + 1,
          },
        };
        setRawClients((prev) =>
          prev.map((c) => (c.id === existingClient!.id ? targetClient : c))
        );
      } else {
        targetClient = {
          id: `cli-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          name: trimmedName,
          email: trimmedEmail,
          phone: trimmedPhone,
          totalBookings: 1,
          attendedBookings: 0,
          cancelledBookings: 0,
          lastBookingDate: targetShift.date,
          healthNotes: input.notes || "",
          createdAt: new Date().toISOString().split("T")[0],
          planId: input.planId,
          planName: input.planName,
          planClassesPerWeek: input.planClassesPerWeek,
          weeklyUsageMap: {
            [shiftMonday]: 1,
          },
          monthlyUsageMap: {
            [shiftMonth]: 1,
          },
          ...(isPublicRoute ? { isNewClient: true } : {}),
        };
        setRawClients((prev) => [targetClient, ...prev]);
      }

      // 4. Log Confirmation Email Notification (solo si hay email y la clase es estrictamente FUTURA)
      const shiftDateTime = new Date(`${targetShift.date}T${targetShift.startTime}:00`);
      const isFutureShift = !isNaN(shiftDateTime.getTime()) && shiftDateTime.getTime() > Date.now();

      let newEmailLog: EmailLog | null = null;
      if (trimmedEmail && isFutureShift) {
        newEmailLog = {
          id: `email-${Date.now()}`,
          bookingId: newBooking.id,
          recipientEmail: trimmedEmail,
          recipientName: trimmedName,
          subject: `✨ ¡Confirmación de reserva en ${settings.studioName}! - ${targetShift.title}`,
          shiftTitle: targetShift.title,
          shiftDate: targetShift.date,
          shiftTime: targetShift.startTime,
          cancellationCode,
          cancellationUrl,
          sentAt: new Date().toISOString(),
          status: "sent",
        };

        setEmailLogs((prev) => [newEmailLog!, ...prev]);
      }

      // 5. Enviar Email: comprobante a la alumna y reporte administrativo a selenepilates@gmail.com vía Nodemailer
      try {
        fetch("/api/send-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "confirmation",
            recipientEmail: newBooking.clientEmail || "",
            recipientName: newBooking.clientName,
            clientPhone: newBooking.clientPhone || "",
            shiftTitle: targetShift.title,
            shiftDate: targetShift.date,
            shiftTime: targetShift.startTime,
            instructorName: targetShift.instructorName,
            room: targetShift.room,
            cancellationCode,
            cancellationUrl,
            studioName: settings.studioName,
          }),
        }).catch((mailErr) => {
          console.warn("Error enviando email de confirmación o reporte admin:", mailErr);
        });
      } catch (e) {
        console.warn("Mail dispatch error:", e);
      }

      // 6. Sync to Firebase Firestore (Persistir Shift, Booking, Alumno y Log)
      if (db) {
        try {
          await setDoc(doc(db, "pilates_bookings", newBooking.id), newBooking);
          await setDoc(
            doc(db, "pilates_shifts", targetShift.id),
            { bookedCount: updatedBookedCount, status: updatedShiftStatus },
            { merge: true }
          );
          await setDoc(doc(db, "pilates_clients", targetClient.id), prepareFirestoreDoc(targetClient), { merge: true });
          if (newEmailLog) {
            await setDoc(doc(db, "pilates_emails", newEmailLog.id), newEmailLog);
          }

          // Registrar notificación en tiempo real y emitir eventos locales/cross-tab
          const notifPayload = {
            id: `booking-${newBooking.id}`,
            type: "booking_created" as const,
            title: "Nueva Reserva",
            message: `${targetClient.name} reservó en ${targetShift.title}`,
            clientName: targetClient.name,
            shiftTitle: targetShift.title,
            shiftDate: targetShift.date,
            shiftTime: targetShift.startTime,
            bookingId: newBooking.id,
            shiftId: targetShift.id,
            read: false,
            createdAt: newBooking.createdAt || new Date().toISOString(),
          };

          if (typeof window !== "undefined") {
            try {
              window.dispatchEvent(new CustomEvent("pilates_booking_event", { detail: notifPayload }));
              const bc = new BroadcastChannel("pilates_notifications_channel");
              bc.postMessage(notifPayload);
              bc.close();
            } catch {}
          }

          try {
            await setDoc(doc(db, "pilates_notifications", notifPayload.id), notifPayload);
          } catch {}

          // Si es un alumno nuevo registrado desde el portal público, emitir notificación dedicada
          if (isNewClient && isPublicRoute) {
            const newClientNotifPayload = {
              id: `client-new-${targetClient.id}`,
              type: "client_created" as const,
              title: "Nuevo Alumno",
              message: `${targetClient.name} se registró desde el portal público al reservar ${targetShift.title}`,
              clientId: targetClient.id,
              clientName: targetClient.name,
              shiftTitle: targetShift.title,
              shiftDate: targetShift.date,
              shiftTime: targetShift.startTime,
              bookingId: newBooking.id,
              shiftId: targetShift.id,
              read: false,
              createdAt: new Date(Date.now() + 1).toISOString(),
            };

            if (typeof window !== "undefined") {
              try {
                window.dispatchEvent(new CustomEvent("pilates_booking_event", { detail: newClientNotifPayload }));
                const bc = new BroadcastChannel("pilates_notifications_channel");
                bc.postMessage(newClientNotifPayload);
                bc.close();
              } catch {}
            }

            try {
              await setDoc(doc(db, "pilates_notifications", newClientNotifPayload.id), newClientNotifPayload);
            } catch {}
          }

          setIsFirebaseActive(true);
        } catch (e) {
          console.warn("Firestore save error on booking:", e);
        }
      }

      return { booking: newBooking, cancellationCode, cancellationUrl };
    },
    [shifts, clients, settings.studioName, isPublicRoute]
  );

  const cancelBookingByCode = useCallback(
    async (
      cancellationCode: string,
      reason?: string,
      force?: boolean
    ): Promise<{ success: boolean; message: string; booking?: Booking }> => {
      const cleanCode = cancellationCode.trim().toUpperCase();
      const db = getFirebaseDb();
      let targetBooking = bookings.find(
        (b) => b.cancellationCode.toUpperCase() === cleanCode
      );

      if (!targetBooking && db) {
        try {
          const bSnap = await getDocs(
            query(collection(db, "pilates_bookings"), where("cancellationCode", "==", cleanCode))
          );
          if (!bSnap.empty) {
            targetBooking = bSnap.docs[0].data() as Booking;
          }
        } catch (err) {
          console.warn("Error fetching booking by cancellation code from firestore:", err);
        }
      }

      if (!targetBooking) {
        return {
          success: false,
          message: "Código de reserva no encontrado o enlace inválido.",
        };
      }

      if (targetBooking.status === "cancelled") {
        return {
          success: false,
          message: "Esta reserva ya había sido cancelada previamente.",
          booking: targetBooking,
        };
      }

      // Validar que el turno no haya finalizado ni esté a menos de 3 horas (a menos que sea forzado por el admin)
      if (!force) {
        const hoursLeft = getHoursUntilShift(targetBooking.shiftDate, targetBooking.shiftTime);
        if (hoursLeft <= 0) {
          return {
            success: false,
            message: "No es posible cancelar un turno que ya ha comenzado o finalizado.",
            booking: targetBooking,
          };
        }
        if (hoursLeft < 3) {
          return {
            success: false,
            message: "Las cancelaciones solo pueden realizarse con un mínimo de 3 horas de anticipación. Para esta clase faltan menos de 3 horas. Si tienes un imprevisto, por favor comunícate directamente con el estudio.",
            booking: targetBooking,
          };
        }
      }

      // Update Booking
      const updatedBooking: Booking = {
        ...targetBooking,
        status: "cancelled",
        cancellationReason: reason || "Cancelado por el alumno vía enlace único",
        cancelledAt: new Date().toISOString(),
      };

      setBookings((prev) =>
        prev.map((b) => (b.id === targetBooking.id ? updatedBooking : b))
      );

      const shouldRefundPlanUsage = targetBooking.status !== "no_show";

      // Decrement bookedCount in Shift only if the booking was currently occupying a spot (not already no_show)
      if (shouldRefundPlanUsage) {
        setShifts((prev) =>
          prev.map((s) => {
            if (s.id === targetBooking.shiftId) {
              const newCount = Math.max(0, s.bookedCount - 1);
              return {
                ...s,
                bookedCount: newCount,
                status: calculateShiftStatus(s.capacity, newCount),
              };
            }
            return s;
          })
        );
      }

      const cleanPhone = (p?: string) => (p || "").replace(/\D/g, "");
      const targetEmailNorm = (targetBooking.clientEmail || "").trim().toLowerCase();
      const targetPhoneDigits = cleanPhone(targetBooking.clientPhone);
      const targetNameNorm = (targetBooking.clientName || "").trim().toLowerCase();

      const matchesTargetClient = (c: Client) => {
        if (!c) return false;
        const cEmailNorm = (c.email || "").trim().toLowerCase();
        if (targetEmailNorm && cEmailNorm && cEmailNorm === targetEmailNorm) return true;
        const cPhoneDigits = cleanPhone(c.phone);
        if (targetPhoneDigits.length >= 6 && cPhoneDigits.length >= 6) {
          if (
            cPhoneDigits.endsWith(targetPhoneDigits) ||
            targetPhoneDigits.endsWith(cPhoneDigits) ||
            cPhoneDigits === targetPhoneDigits
          ) {
            return true;
          }
        }
        const cNameNorm = (c.name || "").trim().toLowerCase();
        if (targetNameNorm && cNameNorm && cNameNorm === targetNameNorm) return true;
        return false;
      };

      // Update Client stats in memory immediately
      setRawClients((prev) =>
        prev.map((c) => {
          if (!matchesTargetClient(c)) return c;
          const shiftMonday = getMondayDate(targetBooking.shiftDate);
          const shiftMonth = targetBooking.shiftDate.slice(0, 7);
          const currentMap = c.weeklyUsageMap || {};
          const updatedWeeklyMap = shouldRefundPlanUsage
            ? { ...currentMap, [shiftMonday]: Math.max(0, (currentMap[shiftMonday] ?? 1) - 1) }
            : currentMap;
          const currentMonthlyMap = c.monthlyUsageMap || migrateWeeklyToMonthlyUsage(currentMap);
          const updatedMonthlyMap = shouldRefundPlanUsage
            ? { ...currentMonthlyMap, [shiftMonth]: Math.max(0, (currentMonthlyMap[shiftMonth] ?? 1) - 1) }
            : currentMonthlyMap;

          return {
            ...c,
            totalBookings: Math.max(0, (c.totalBookings || 1) - 1),
            cancelledBookings: (c.cancelledBookings || 0) + 1,
            weeklyUsageMap: updatedWeeklyMap,
            monthlyUsageMap: updatedMonthlyMap,
          };
        })
      );

      // Update Email Logs to reflect cancellation
      setEmailLogs((prev) =>
        prev.map((e) =>
          e.cancellationCode.toUpperCase() === cleanCode
            ? { ...e, status: "cancelled", type: "cancellation" }
            : e
        )
      );

      // Send real cancellation email
      try {
        fetch("/api/send-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "cancellation",
            recipientEmail: targetBooking.clientEmail || "",
            recipientName: targetBooking.clientName,
            clientPhone: targetBooking.clientPhone || "",
            shiftTitle: targetBooking.shiftTitle,
            shiftDate: targetBooking.shiftDate,
            shiftTime: targetBooking.shiftTime,
            cancellationCode: targetBooking.cancellationCode,
            studioName: settings.studioName,
          }),
        }).catch((err) => {
          console.warn("Error enviando email real de cancelación:", err);
        });
      } catch (e) {
        console.warn("Mail cancellation dispatch error:", e);
      }

      // Sync with Firestore
      if (db) {
        try {
          await setDoc(doc(db, "pilates_bookings", targetBooking.id), updatedBooking, {
            merge: true,
          });
          if (shouldRefundPlanUsage) {
            let currentShift: Shift | undefined;
            const sSnap = await getDoc(doc(db, "pilates_shifts", targetBooking.shiftId));
            if (sSnap.exists()) {
              currentShift = sSnap.data() as Shift;
            } else {
              currentShift = shifts.find((s) => s.id === targetBooking.shiftId);
            }
            if (currentShift) {
              const bSnap = await getDocs(
                query(collection(db, "pilates_bookings"), where("shiftId", "==", targetBooking.shiftId))
              );
              const activeOccupiedCount = bSnap.docs
                .map((d) => d.data() as Booking)
                .filter((b) => b && b.id && !b.id.startsWith("_") && b.id !== targetBooking!.id && b.status !== "cancelled" && b.status !== "no_show")
                .length;
              const newCount = !bSnap.empty ? activeOccupiedCount : Math.max(0, currentShift.bookedCount - 1);
              await setDoc(
                doc(db, "pilates_shifts", targetBooking.shiftId),
                {
                  bookedCount: newCount,
                  status: calculateShiftStatus(currentShift.capacity, newCount),
                },
                { merge: true }
              );
            }
          }
          const matchingClientsInMem = clients.filter(matchesTargetClient);
          let clientObj =
            matchingClientsInMem.find((m) => m.planId || m.planName || m.planClassesPerWeek) ||
            matchingClientsInMem[0];

          if (!clientObj && db) {
            if (targetEmailNorm) {
              const cSnap = await getDocs(
                query(collection(db, "pilates_clients"), where("email", "==", targetEmailNorm))
              );
              if (!cSnap.empty) {
                const matches = cSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Client));
                clientObj = matches.find((m) => m.planId || m.planName || m.planClassesPerWeek) || matches[0];
              }
            }
            if (!clientObj && targetBooking.clientPhone) {
              const cSnap = await getDocs(
                query(collection(db, "pilates_clients"), where("phone", "==", targetBooking.clientPhone.trim()))
              );
              if (!cSnap.empty) {
                const matches = cSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Client));
                clientObj = matches.find((m) => m.planId || m.planName || m.planClassesPerWeek) || matches[0];
              }
            }
            if (!clientObj && targetBooking.clientName) {
              const cSnap = await getDocs(
                query(collection(db, "pilates_clients"), where("name", "==", targetBooking.clientName.trim()))
              );
              if (!cSnap.empty) {
                const matches = cSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Client));
                clientObj = matches.find((m) => m.planId || m.planName || m.planClassesPerWeek) || matches[0];
              }
            }
          }
          if (clientObj) {
            const shiftMonday = getMondayDate(targetBooking.shiftDate);
            const currentMap = clientObj.weeklyUsageMap || {};
            const newWeekCount = shouldRefundPlanUsage
              ? Math.max(0, (currentMap[shiftMonday] ?? 1) - 1)
              : (currentMap[shiftMonday] ?? 0);
            const updatedWeeklyMap = { ...currentMap, [shiftMonday]: newWeekCount };

            const shiftMonth = targetBooking.shiftDate.slice(0, 7);
            const currentMonthlyMap = clientObj.monthlyUsageMap || migrateWeeklyToMonthlyUsage(currentMap);
            const newMonthCount = shouldRefundPlanUsage
              ? Math.max(0, (currentMonthlyMap[shiftMonth] ?? 1) - 1)
              : (currentMonthlyMap[shiftMonth] ?? 0);
            const updatedMonthlyMap = { ...currentMonthlyMap, [shiftMonth]: newMonthCount };

            await setDoc(
              doc(db, "pilates_clients", clientObj.id),
              {
                totalBookings: Math.max(0, (clientObj.totalBookings || 1) - 1),
                cancelledBookings: (clientObj.cancelledBookings || 0) + 1,
                weeklyUsageMap: updatedWeeklyMap,
                monthlyUsageMap: updatedMonthlyMap,
              },
              { merge: true }
            );

            setRawClients((prev) =>
              prev.map((c) =>
                c.id === clientObj!.id
                  ? {
                      ...c,
                      totalBookings: Math.max(0, (c.totalBookings || 1) - 1),
                      cancelledBookings: (c.cancelledBookings || 0) + 1,
                      weeklyUsageMap: updatedWeeklyMap,
                      monthlyUsageMap: updatedMonthlyMap,
                    }
                  : c
              )
            );
          }
          // Update email log in Firestore
          const targetEmail = emailLogs.find(
            (e) => e.cancellationCode.toUpperCase() === cleanCode
          );
          if (targetEmail) {
            await setDoc(
              doc(db, "pilates_emails", targetEmail.id),
              { status: "cancelled", type: "cancellation" },
              { merge: true }
            );
          }

          // Registrar notificación de cancelación en tiempo real y emitir eventos locales/cross-tab
          const cancelPayload = {
            id: `booking-cancel-${targetBooking.id}-${Date.now()}`,
            type: "booking_cancelled" as const,
            title: "Reserva Cancelada",
            message: `${targetBooking.clientName} canceló su turno en ${targetBooking.shiftTitle}`,
            clientName: targetBooking.clientName,
            shiftTitle: targetBooking.shiftTitle,
            shiftDate: targetBooking.shiftDate,
            shiftTime: targetBooking.shiftTime,
            bookingId: targetBooking.id,
            shiftId: targetBooking.shiftId,
            read: false,
            createdAt: new Date().toISOString(),
          };

          if (typeof window !== "undefined") {
            try {
              window.dispatchEvent(new CustomEvent("pilates_booking_event", { detail: cancelPayload }));
              const bc = new BroadcastChannel("pilates_notifications_channel");
              bc.postMessage(cancelPayload);
              bc.close();
            } catch {}
          }

          try {
            await setDoc(doc(db, "pilates_notifications", cancelPayload.id), cancelPayload);
          } catch {}
        } catch (e) {
          console.warn("Firestore cancellation sync warning:", e);
        }
      }

      return {
        success: true,
        message: "Tu turno ha sido cancelado exitosamente y el cupo fue liberado.",
        booking: updatedBooking,
      };
    },
    [bookings, shifts, clients, settings.studioName, emailLogs]
  );

  const rescheduleBooking = useCallback(
    async (
      cancellationCode: string,
      newShiftId: string
    ): Promise<{ success: boolean; message: string; booking?: Booking }> => {
      const cleanCode = cancellationCode.trim().toUpperCase();
      const db = getFirebaseDb();
      let targetBooking = bookings.find(
        (b) => b.cancellationCode.toUpperCase() === cleanCode
      );

      if (!targetBooking && db) {
        try {
          const bSnap = await getDocs(
            query(collection(db, "pilates_bookings"), where("cancellationCode", "==", cleanCode))
          );
          if (!bSnap.empty) {
            targetBooking = bSnap.docs[0].data() as Booking;
          }
        } catch (err) {
          console.warn("Error fetching booking by code from firestore:", err);
        }
      }

      if (!targetBooking) {
        return {
          success: false,
          message: "Código de reserva no encontrado.",
        };
      }

      if (targetBooking.status === "cancelled") {
        return {
          success: false,
          message: "No se puede modificar una reserva cancelada.",
        };
      }

      // Validar que el turno actual no haya finalizado ni esté a menos de 3 horas
      const hoursLeft = getHoursUntilShift(targetBooking.shiftDate, targetBooking.shiftTime);
      if (hoursLeft <= 0) {
        return {
          success: false,
          message: "No es posible modificar un turno que ya ha comenzado o finalizado.",
          booking: targetBooking,
        };
      }
      if (hoursLeft < 3) {
        return {
          success: false,
          message: "Las modificaciones de turno solo pueden realizarse con un mínimo de 3 horas de anticipación.",
          booking: targetBooking,
        };
      }

      let newShift = shifts.find((s) => s.id === newShiftId);
      if (!newShift && db) {
        try {
          const sSnap = await getDoc(doc(db, "pilates_shifts", newShiftId));
          if (sSnap.exists()) {
            newShift = sSnap.data() as Shift;
          }
        } catch (err) {
          console.warn("Error fetching newShift from firestore:", err);
        }
      }

      if (!newShift) {
        return {
          success: false,
          message: "El nuevo turno seleccionado no existe.",
        };
      }

      if (isShiftPast(newShift.date, newShift.startTime)) {
        return {
          success: false,
          message: "No puedes reprogramar a un horario que ya ha comenzado o finalizado.",
        };
      }

      if (newShift.bookedCount >= newShift.capacity) {
        return {
          success: false,
          message: "El turno de destino seleccionado ya no tiene cupos disponibles.",
        };
      }

      // Validar que el nuevo turno sea futuro
      if (isShiftPast(newShift.date, newShift.startTime)) {
        return {
          success: false,
          message: "No se puede seleccionar un turno que ya ha comenzado o pasado.",
        };
      }

      const oldShiftId = targetBooking.shiftId;

      // Update Booking
      const updatedBooking: Booking = {
        ...targetBooking,
        shiftId: newShift.id,
        shiftDate: newShift.date,
        shiftTime: newShift.startTime,
        shiftTitle: newShift.title,
        instructorName: newShift.instructorName,
        room: newShift.room,
        notes: targetBooking.notes ? `${targetBooking.notes} (Reprogramado)` : "Reprogramado",
      };
      updatedBooking.searchKeywords = generateBookingSearchKeywords(updatedBooking);

      setBookings((prev) =>
        prev.map((b) => (b.id === targetBooking.id ? updatedBooking : b))
      );

      // Decrement bookedCount in old shift & increment in new shift
      setShifts((prev) =>
        prev.map((s) => {
          if (s.id === oldShiftId) {
            const newCount = Math.max(0, s.bookedCount - 1);
            return {
              ...s,
              bookedCount: newCount,
              status: calculateShiftStatus(s.capacity, newCount),
            };
          }
          if (s.id === newShift.id) {
            const newCount = s.bookedCount + 1;
            return {
              ...s,
              bookedCount: newCount,
              status: calculateShiftStatus(s.capacity, newCount),
            };
          }
          return s;
        })
      );

      // Update Email Logs to reflect new shifted shift
      setEmailLogs((prev) =>
        prev.map((e) =>
          e.cancellationCode.toUpperCase() === cleanCode
            ? {
                ...e,
                shiftTitle: newShift.title,
                shiftDate: newShift.date,
                shiftTime: newShift.startTime,
                status: "rescheduled",
                type: "rescheduled",
                subject: `✨ ¡Turno Modificado! - ${newShift.title} (${newShift.date} ${newShift.startTime}hs)`,
              }
            : e
        )
      );

      // Send real email with updated shift info
      try {
        fetch("/api/send-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "rescheduled",
            recipientEmail: targetBooking.clientEmail || "",
            recipientName: targetBooking.clientName,
            clientPhone: targetBooking.clientPhone || "",
            shiftTitle: newShift.title,
            shiftDate: newShift.date,
            shiftTime: newShift.startTime,
            instructorName: newShift.instructorName,
            room: newShift.room,
            cancellationCode: targetBooking.cancellationCode,
            cancellationUrl: `/cancelar/${targetBooking.cancellationCode}`,
            studioName: settings.studioName,
          }),
        }).catch((err) => {
          console.warn("Error enviando email real de reprogramación:", err);
        });
      } catch (e) {
        console.warn("Mail dispatch error on reschedule:", e);
      }

      // Sync with Firestore
      if (db) {
        try {
          await setDoc(doc(db, "pilates_bookings", targetBooking.id), updatedBooking, {
            merge: true,
          });

          let oldShift = shifts.find((s) => s.id === oldShiftId);
          if (!oldShift) {
            const oSnap = await getDoc(doc(db, "pilates_shifts", oldShiftId));
            if (oSnap.exists()) {
              oldShift = oSnap.data() as Shift;
            }
          }
          if (oldShift) {
            const decrementedCount = Math.max(0, oldShift.bookedCount - 1);
            await setDoc(
              doc(db, "pilates_shifts", oldShiftId),
              {
                bookedCount: decrementedCount,
                status: calculateShiftStatus(oldShift.capacity, decrementedCount),
              },
              { merge: true }
            );
          }

          const incrementedCount = newShift.bookedCount + 1;
          await setDoc(
            doc(db, "pilates_shifts", newShift.id),
            {
              bookedCount: incrementedCount,
              status: calculateShiftStatus(newShift.capacity, incrementedCount),
            },
            { merge: true }
          );

          const cleanPhone = (p?: string) => (p || "").replace(/\D/g, "");
          const targetEmailNorm = (targetBooking.clientEmail || "").trim().toLowerCase();
          const targetPhoneDigits = cleanPhone(targetBooking.clientPhone);
          const targetNameNorm = (targetBooking.clientName || "").trim().toLowerCase();

          const matchingClientsInMem = clients.filter((c) => {
            if (!c) return false;
            const cEmailNorm = (c.email || "").trim().toLowerCase();
            if (targetEmailNorm && cEmailNorm && cEmailNorm === targetEmailNorm) return true;
            const cPhoneDigits = cleanPhone(c.phone);
            if (targetPhoneDigits.length >= 6 && cPhoneDigits.length >= 6) {
              if (
                cPhoneDigits.endsWith(targetPhoneDigits) ||
                targetPhoneDigits.endsWith(cPhoneDigits) ||
                cPhoneDigits === targetPhoneDigits
              ) {
                return true;
              }
            }
            const cNameNorm = (c.name || "").trim().toLowerCase();
            if (targetNameNorm && cNameNorm && cNameNorm === targetNameNorm) return true;
            return false;
          });

          let clientObj =
            matchingClientsInMem.find((m) => m.planId || m.planName || m.planClassesPerWeek) ||
            matchingClientsInMem[0];

          if (!clientObj && db) {
            if (targetEmailNorm) {
              const cSnap = await getDocs(
                query(collection(db, "pilates_clients"), where("email", "==", targetEmailNorm))
              );
              if (!cSnap.empty) {
                const matches = cSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Client));
                clientObj = matches.find((m) => m.planId || m.planName || m.planClassesPerWeek) || matches[0];
              }
            }
            if (!clientObj && targetBooking.clientPhone) {
              const cSnap = await getDocs(
                query(collection(db, "pilates_clients"), where("phone", "==", targetBooking.clientPhone.trim()))
              );
              if (!cSnap.empty) {
                const matches = cSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Client));
                clientObj = matches.find((m) => m.planId || m.planName || m.planClassesPerWeek) || matches[0];
              }
            }
            if (!clientObj && targetBooking.clientName) {
              const cSnap = await getDocs(
                query(collection(db, "pilates_clients"), where("name", "==", targetBooking.clientName.trim()))
              );
              if (!cSnap.empty) {
                const matches = cSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Client));
                clientObj = matches.find((m) => m.planId || m.planName || m.planClassesPerWeek) || matches[0];
              }
            }
          }
          if (clientObj) {
            const oldMonday = getMondayDate(targetBooking.shiftDate);
            const newMonday = getMondayDate(newShift.date);
            const currentMap = clientObj.weeklyUsageMap || {};
            const updatedMap = { ...currentMap };
            if (oldMonday !== newMonday) {
              updatedMap[oldMonday] = Math.max(0, (updatedMap[oldMonday] ?? 1) - 1);
              updatedMap[newMonday] = (updatedMap[newMonday] ?? 0) + 1;
            }

            const oldMonth = targetBooking.shiftDate.slice(0, 7);
            const newMonth = newShift.date.slice(0, 7);
            const currentMonthlyMap = clientObj.monthlyUsageMap || migrateWeeklyToMonthlyUsage(currentMap);
            const updatedMonthlyMap = { ...currentMonthlyMap };
            if (oldMonth !== newMonth) {
              updatedMonthlyMap[oldMonth] = Math.max(0, (updatedMonthlyMap[oldMonth] ?? 1) - 1);
              updatedMonthlyMap[newMonth] = (updatedMonthlyMap[newMonth] ?? 0) + 1;
            }

            await setDoc(
              doc(db, "pilates_clients", clientObj.id),
              { weeklyUsageMap: updatedMap, monthlyUsageMap: updatedMonthlyMap },
              { merge: true }
            );
            setRawClients((prev) =>
              prev.map((c) =>
                c.id === clientObj!.id
                  ? { ...c, weeklyUsageMap: updatedMap, monthlyUsageMap: updatedMonthlyMap }
                  : c
              )
            );
          }

          // Update email log in Firestore
          const targetEmail = emailLogs.find(
            (e) => e.cancellationCode.toUpperCase() === cleanCode
          );
          if (targetEmail) {
            await setDoc(
              doc(db, "pilates_emails", targetEmail.id),
              {
                shiftTitle: newShift.title,
                shiftDate: newShift.date,
                shiftTime: newShift.startTime,
                status: "rescheduled",
                type: "rescheduled",
              },
              { merge: true }
            );
          }
        } catch (e) {
          console.warn("Firestore error during reschedule:", e);
        }
      }

      return {
        success: true,
        message: `¡Turno reprogramado exitosamente! Tu nueva clase es el ${newShift.date} a las ${newShift.startTime} hs con Prof. ${newShift.instructorName}.`,
        booking: updatedBooking,
      };
    },
    [bookings, shifts, clients, emailLogs, settings.studioName]
  );

  const updateBookingStatus = useCallback(
    async (id: string, status: Booking["status"]) => {
      const db = getFirebaseDb();
      let target = bookings.find((b) => b.id === id);

      if (!target && db) {
        try {
          const bSnap = await getDoc(doc(db, "pilates_bookings", id));
          if (bSnap.exists()) {
            target = bSnap.data() as Booking;
          }
        } catch (err) {
          console.warn("Error fetching booking in updateBookingStatus:", err);
        }
      }

      if (!target) return;

      const wasCancelled = target.status === "cancelled";
      const isNowCancelled = status === "cancelled";

      // Determinar si el estado anterior y el nuevo cuentan para el plan del alumno y ocupan un cupo en la clase
      // Tanto "cancelled" como "no_show" (ausente) NO cuentan para el plan semanal/mensual y LIBERAN el cupo en la clase
      const prevCountsForPlan = target.status !== "cancelled" && target.status !== "no_show";
      const newCountsForPlan = status !== "cancelled" && status !== "no_show";
      const planDelta = prevCountsForPlan !== newCountsForPlan ? (newCountsForPlan ? 1 : -1) : 0;

      // Consultar la capacidad actual de la clase para validar si se intenta desausentar/reactivar y para sincronizar el cupo
      let shiftDoc = shifts.find((s) => s.id === target!.shiftId);
      let activeOccupiedOthersCount: number | null = null;

      if (db) {
        try {
          const [sSnap, bSnap] = await Promise.all([
            getDoc(doc(db, "pilates_shifts", target.shiftId)),
            getDocs(query(collection(db, "pilates_bookings"), where("shiftId", "==", target.shiftId))),
          ]);
          if (sSnap.exists()) {
            shiftDoc = sSnap.data() as Shift;
          }
          activeOccupiedOthersCount = bSnap.docs
            .map((d) => d.data() as Booking)
            .filter(
              (b) =>
                b &&
                b.id &&
                !b.id.startsWith("_") &&
                b.id !== id &&
                b.status !== "cancelled" &&
                b.status !== "no_show"
            ).length;
        } catch (err) {
          console.warn("Error checking shift capacity in updateBookingStatus:", err);
        }
      }

      // Si pasa de ausente/cancelada a confirmada/presente, verificar que la clase no se haya llenado con otra alumna
      if (!prevCountsForPlan && newCountsForPlan && shiftDoc) {
        const currentOccupied =
          activeOccupiedOthersCount !== null
            ? activeOccupiedOthersCount
            : bookings.filter(
                (b) =>
                  b.shiftId === target!.shiftId &&
                  b.id !== id &&
                  b.status !== "cancelled" &&
                  b.status !== "no_show"
              ).length || shiftDoc.bookedCount;

        if (currentOccupied >= shiftDoc.capacity) {
          showToast(
            "No se puede desausentar a la alumna porque el cupo liberado ya fue ocupado por otra persona y la clase está completa.",
            "error"
          );
          return;
        }
      }

      setBookings((prev) => {
        const exists = prev.some((b) => b.id === id);
        if (exists) {
          return prev.map((b) => (b.id === id ? { ...b, status } : b));
        }
        return [{ ...target!, status }, ...prev];
      });

      // Ajustar capacidad de la clase en memoria cuando cambia el estado (cancelada o ausente liberan 1 cupo)
      if (planDelta !== 0) {
        setShifts((prev) =>
          prev.map((s) => {
            if (s.id === target!.shiftId) {
              const newCount =
                activeOccupiedOthersCount !== null
                  ? Math.max(0, activeOccupiedOthersCount + (newCountsForPlan ? 1 : 0))
                  : Math.max(0, s.bookedCount + planDelta);
              return { ...s, bookedCount: newCount, status: calculateShiftStatus(s.capacity, newCount) };
            }
            return s;
          })
        );
      }

      // Actualizar uso semanal y mensual del cliente en memoria inmediatamente si cambió el cómputo de plan
      if (planDelta !== 0) {
        const shiftMonday = getMondayDate(target.shiftDate);
        const shiftMonth = target.shiftDate.slice(0, 7);
        const cleanPhone = (p?: string) => (p || "").replace(/\D/g, "");
        const targetPhoneDigits = cleanPhone(target.clientPhone);
        const targetEmailNorm = (target.clientEmail || "").trim().toLowerCase();
        const targetNameNorm = (target.clientName || "").trim().toLowerCase();

        setRawClients((prev) =>
          prev.map((c) => {
            if (!c) return c;
            const cEmailNorm = (c.email || "").trim().toLowerCase();
            const cPhoneDigits = cleanPhone(c.phone);
            const cNameNorm = (c.name || "").trim().toLowerCase();

            const matchEmail = Boolean(targetEmailNorm && cEmailNorm && cEmailNorm === targetEmailNorm);
            const matchPhone = Boolean(
              targetPhoneDigits.length >= 6 &&
              cPhoneDigits.length >= 6 &&
              (cPhoneDigits.endsWith(targetPhoneDigits) || targetPhoneDigits.endsWith(cPhoneDigits) || cPhoneDigits === targetPhoneDigits)
            );
            const matchName = Boolean(targetNameNorm && cNameNorm && cNameNorm === targetNameNorm);

            if (!matchEmail && !matchPhone && !matchName) return c;

            const currentMap = c.weeklyUsageMap || {};
            const currentWeekCount = currentMap[shiftMonday] ?? (planDelta < 0 ? 1 : 0);
            const newWeekCount = Math.max(0, currentWeekCount + planDelta);
            const updatedWeeklyMap = { ...currentMap, [shiftMonday]: newWeekCount };

            const currentMonthlyMap = c.monthlyUsageMap || migrateWeeklyToMonthlyUsage(currentMap);
            const currentMonthCount = currentMonthlyMap[shiftMonth] ?? (planDelta < 0 ? 1 : 0);
            const newMonthCount = Math.max(0, currentMonthCount + planDelta);
            const updatedMonthlyMap = { ...currentMonthlyMap, [shiftMonth]: newMonthCount };

            return {
              ...c,
              weeklyUsageMap: updatedWeeklyMap,
              monthlyUsageMap: updatedMonthlyMap,
            };
          })
        );
      }

      // Send cancellation email & admin report if booking was cancelled by admin
      if (!wasCancelled && isNowCancelled) {
        try {
          fetch("/api/send-email", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              type: "cancellation",
              recipientEmail: target.clientEmail || "",
              recipientName: target.clientName,
              clientPhone: target.clientPhone || "",
              shiftTitle: target.shiftTitle,
              shiftDate: target.shiftDate,
              shiftTime: target.shiftTime,
              cancellationCode: target.cancellationCode,
              studioName: settings.studioName,
            }),
          }).catch((err) => {
            console.warn("Error enviando email de cancelación en updateBookingStatus:", err);
          });
        } catch (e) {}
      }

      // Sync with Firestore
      if (db) {
        try {
          await setDoc(doc(db, "pilates_bookings", id), { status }, { merge: true });

          // Actualizar capacidad del turno si cambió el estado de ocupación (cancelación o ausencia)
          if (planDelta !== 0 && shiftDoc) {
            const newCount =
              activeOccupiedOthersCount !== null
                ? Math.max(0, activeOccupiedOthersCount + (newCountsForPlan ? 1 : 0))
                : Math.max(0, shiftDoc.bookedCount + planDelta);
            await setDoc(
              doc(db, "pilates_shifts", target.shiftId),
              {
                bookedCount: newCount,
                status: calculateShiftStatus(shiftDoc.capacity, newCount),
              },
              { merge: true }
            );
          }

          // Sync client weeklyUsageMap and monthlyUsageMap si cambió el cómputo del plan (ausente o cancelada)
          if (planDelta !== 0) {
            const cleanPhone = (p?: string) => (p || "").replace(/\D/g, "");
            const targetPhoneDigits = cleanPhone(target.clientPhone);
            const targetEmailNorm = (target.clientEmail || "").trim().toLowerCase();
            const targetNameNorm = (target.clientName || "").trim().toLowerCase();

            let clientObj = clients.find((c) => {
              if (!c) return false;
              const cEmailNorm = (c.email || "").trim().toLowerCase();
              if (targetEmailNorm && cEmailNorm && cEmailNorm === targetEmailNorm) return true;
              const cPhoneDigits = cleanPhone(c.phone);
              if (targetPhoneDigits.length >= 6 && cPhoneDigits.length >= 6) {
                if (cPhoneDigits.endsWith(targetPhoneDigits) || targetPhoneDigits.endsWith(cPhoneDigits) || cPhoneDigits === targetPhoneDigits) {
                  return true;
                }
              }
              const cNameNorm = (c.name || "").trim().toLowerCase();
              if (targetNameNorm && cNameNorm && cNameNorm === targetNameNorm) return true;
              return false;
            });

            if (!clientObj) {
              if (targetEmailNorm) {
                const cSnap = await getDocs(
                  query(collection(db, "pilates_clients"), where("email", "==", targetEmailNorm))
                );
                if (!cSnap.empty) {
                  clientObj = { id: cSnap.docs[0].id, ...cSnap.docs[0].data() } as Client;
                }
              }
              if (!clientObj && target.clientPhone) {
                const cSnap = await getDocs(
                  query(collection(db, "pilates_clients"), where("phone", "==", target.clientPhone))
                );
                if (!cSnap.empty) {
                  clientObj = { id: cSnap.docs[0].id, ...cSnap.docs[0].data() } as Client;
                }
              }
              if (!clientObj && target.clientName) {
                const cSnap = await getDocs(
                  query(collection(db, "pilates_clients"), where("name", "==", target.clientName))
                );
                if (!cSnap.empty) {
                  clientObj = { id: cSnap.docs[0].id, ...cSnap.docs[0].data() } as Client;
                }
              }
            }

            if (clientObj) {
              const shiftMonday = getMondayDate(target.shiftDate);
              const shiftMonth = target.shiftDate.slice(0, 7);

              const currentWeeklyMap = clientObj.weeklyUsageMap || {};
              const currentMonthlyMap = clientObj.monthlyUsageMap || migrateWeeklyToMonthlyUsage(currentWeeklyMap);

              const currentWeekCount = currentWeeklyMap[shiftMonday] ?? (planDelta < 0 ? 1 : 0);
              const newWeekCount = Math.max(0, currentWeekCount + planDelta);
              const updatedWeeklyMap = { ...currentWeeklyMap, [shiftMonday]: newWeekCount };

              const currentMonthCount = currentMonthlyMap[shiftMonth] ?? (planDelta < 0 ? 1 : 0);
              const newMonthCount = Math.max(0, currentMonthCount + planDelta);
              const updatedMonthlyMap = { ...currentMonthlyMap, [shiftMonth]: newMonthCount };

              await setDoc(
                doc(db, "pilates_clients", clientObj.id),
                { weeklyUsageMap: updatedWeeklyMap, monthlyUsageMap: updatedMonthlyMap },
                { merge: true }
              );
              setRawClients((prev) =>
                prev.map((c) =>
                  c.id === clientObj!.id
                    ? { ...c, weeklyUsageMap: updatedWeeklyMap, monthlyUsageMap: updatedMonthlyMap }
                    : c
                )
              );
            }
          }

          // Si el estado pasó a cancelado o ausente, notificar en tiempo real y emitir eventos locales/cross-tab
          if (isNowCancelled || status === "no_show") {
            const statusPayload = {
              id: `booking-${status}-${target.id}-${Date.now()}`,
              type: isNowCancelled ? ("booking_cancelled" as const) : ("booking_status_changed" as const),
              title: isNowCancelled ? "Reserva Cancelada" : "Alumno Ausente",
              message: isNowCancelled
                ? `${target.clientName} canceló su turno en ${target.shiftTitle}`
                : `${target.clientName} fue marcado/a ausente en ${target.shiftTitle}`,
              clientName: target.clientName,
              shiftTitle: target.shiftTitle,
              shiftDate: target.shiftDate,
              shiftTime: target.shiftTime,
              bookingId: target.id,
              shiftId: target.shiftId,
              read: false,
              createdAt: new Date().toISOString(),
            };

            if (typeof window !== "undefined") {
              try {
                window.dispatchEvent(new CustomEvent("pilates_booking_event", { detail: statusPayload }));
                const bc = new BroadcastChannel("pilates_notifications_channel");
                bc.postMessage(statusPayload);
                bc.close();
              } catch {}
            }

            try {
              await setDoc(doc(db, "pilates_notifications", statusPayload.id), statusPayload);
            } catch {}
          }
        } catch (e) {
          console.warn("Firestore sync booking status warning:", e);
        }
      }
    },
    [bookings, shifts, clients, showToast, settings.studioName]
  );

  const addInstructor = useCallback(
    async (data: Omit<Instructor, "id">): Promise<Instructor> => {
      const newInst: Instructor = {
        ...data,
        id: `inst-${Date.now()}`,
      };
      setInstructors((prev) => [...prev, newInst]);

      const db = getFirebaseDb();
      if (db) {
        try {
          await setDoc(doc(db, "pilates_instructors", newInst.id), newInst);
        } catch (e) {
          console.warn("Firestore add instructor warning:", e);
        }
      }
      return newInst;
    },
    []
  );

  const updateInstructor = useCallback(async (id: string, updates: Partial<Instructor>) => {
    setInstructors((prev) =>
      prev.map((inst) => (inst.id === id ? { ...inst, ...updates } : inst))
    );
    const db = getFirebaseDb();
    if (db) {
      try {
        await setDoc(doc(db, "pilates_instructors", id), updates, { merge: true });
      } catch (e) {
        console.warn("Firestore update instructor warning:", e);
      }
    }
  }, []);

  const deleteInstructor = useCallback(async (id: string) => {
    setInstructors((prev) => prev.filter((inst) => inst.id !== id));
    const db = getFirebaseDb();
    if (db) {
      try {
        await deleteDoc(doc(db, "pilates_instructors", id));
      } catch (e) {
        console.warn("Firestore delete instructor warning:", e);
      }
    }
  }, []);

  const addClient = useCallback(
    async (
      data: Omit<
        Client,
        | "id"
        | "totalBookings"
        | "attendedBookings"
        | "cancelledBookings"
        | "lastBookingDate"
        | "createdAt"
      > &
        Partial<Client>
    ): Promise<Client> => {
      const newClient: Client = {
        id: data.id || `cli-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        name: data.name,
        email: data.email,
        phone: data.phone,
        totalBookings: data.totalBookings || 0,
        attendedBookings: data.attendedBookings || 0,
        cancelledBookings: data.cancelledBookings || 0,
        lastBookingDate: data.lastBookingDate || "",
        healthNotes: data.healthNotes || "",
        createdAt: data.createdAt || new Date().toISOString().split("T")[0],
      };

      setRawClients((prev) => [newClient, ...prev]);

      const db = getFirebaseDb();
      if (db) {
        try {
          await setDoc(doc(db, "pilates_clients", newClient.id), prepareFirestoreDoc(newClient));
          setIsFirebaseActive(true);
        } catch (e) {
          console.warn("Firestore add client warning:", e);
        }
      }
      return newClient;
    },
    []
  );

  const updateClient = useCallback(async (id: string, updates: Partial<Client>) => {
    setRawClients((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...updates } : c))
    );
    const db = getFirebaseDb();
    if (db) {
      try {
        await setDoc(doc(db, "pilates_clients", id), prepareFirestoreMerge(updates), { merge: true });
      } catch (e) {
        console.warn("Firestore update client warning:", e);
      }
    }
  }, []);

  const deleteClient = useCallback(async (id: string) => {
    setRawClients((prev) => prev.filter((c) => c.id !== id));
    const db = getFirebaseDb();
    if (db) {
      try {
        await deleteDoc(doc(db, "pilates_clients", id));
      } catch (e) {
        console.warn("Firestore delete client warning:", e);
      }
    }
  }, []);

  const updateSettings = useCallback(async (updates: Partial<StudioSettings>) => {
    setSettings((prev) => ({ ...prev, ...updates }));
    const db = getFirebaseDb();
    if (db) {
      try {
        await setDoc(doc(db, "pilates_settings", "general"), prepareFirestoreMerge(updates), { merge: true });
      } catch (e) {
        console.warn("Firestore update settings warning:", e);
      }
    }
  }, []);

  const addDiscipline = useCallback(
    async (data: { name: string; slug?: string; description?: string; color?: string }): Promise<Discipline> => {
      const slug =
        data.slug ||
        data.name
          .toLowerCase()
          .trim()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/\s+/g, "-")
          .replace(/[^a-z0-9-]/g, "");

      const newDisc: Discipline = {
        id: `disc-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
        name: data.name.trim(),
        slug,
        description: data.description || "",
        color: data.color || "indigo",
      };

      const updated = [...disciplines, newDisc];
      setDisciplines(updated);

      const db = getFirebaseDb();
      if (db) {
        try {
          await setDoc(doc(db, "pilates_settings", "disciplines"), { list: updated });
        } catch (e) {
          console.warn("Firestore add discipline error:", e);
        }
      }
      return newDisc;
    },
    [disciplines]
  );

  const deleteDiscipline = useCallback(async (id: string) => {
    const updated = disciplines.filter((d) => d.id !== id);
    setDisciplines(updated);
    const db = getFirebaseDb();
    if (db) {
      try {
        await setDoc(doc(db, "pilates_settings", "disciplines"), { list: updated });
      } catch (e) {
        console.warn("Firestore delete discipline error:", e);
      }
    }
  }, [disciplines]);

  const updateDiscipline = useCallback(async (id: string, updates: Partial<Discipline>) => {
    const updated = disciplines.map((d) => (d.id === id ? { ...d, ...updates } : d));
    setDisciplines(updated);
    const db = getFirebaseDb();
    if (db) {
      try {
        await setDoc(doc(db, "pilates_settings", "disciplines"), { list: updated });
      } catch (e) {
        console.warn("Firestore update discipline error:", e);
      }
    }
  }, [disciplines]);

  const addPlan = useCallback(
    async (data: Omit<Plan, "id">): Promise<Plan> => {
      const newPlan: Plan = {
        id: `plan-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
        name: data.name.trim(),
        classesPerWeek: Number(data.classesPerWeek) || 1,
        price: Number(data.price) || 0,
        description: data.description || "",
        active: data.active !== undefined ? data.active : true,
        createdAt: new Date().toISOString(),
      };

      const updated = [...plans, newPlan];
      setPlans(updated);

      const db = getFirebaseDb();
      if (db) {
        try {
          await setDoc(doc(db, "pilates_settings", "plans"), { list: updated });
        } catch (e) {
          console.warn("Firestore add plan error:", e);
        }
      }
      return newPlan;
    },
    [plans]
  );

  const updatePlan = useCallback(async (id: string, updates: Partial<Plan>) => {
    const updated = plans.map((p) => (p.id === id ? { ...p, ...updates } : p));
    setPlans(updated);
    const db = getFirebaseDb();
    if (db) {
      try {
        await setDoc(doc(db, "pilates_settings", "plans"), { list: updated });
      } catch (e) {
        console.warn("Firestore update plan error:", e);
      }
    }
  }, [plans]);

  const deletePlan = useCallback(async (id: string) => {
    const updated = plans.filter((p) => p.id !== id);
    setPlans(updated);
    const db = getFirebaseDb();
    if (db) {
      try {
        await setDoc(doc(db, "pilates_settings", "plans"), { list: updated });
      } catch (e) {
        console.warn("Firestore delete plan error:", e);
      }
    }
  }, [plans]);

  const addFeedbackComment = useCallback(
    async (data: Omit<FeedbackComment, "id" | "createdAt">): Promise<FeedbackComment> => {
      const newComment: FeedbackComment = {
        id: `fb-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        authorName: data.authorName.trim(),
        authorRole: data.authorRole || "Dueña / Estudio",
        category: data.category || "general",
        content: data.content.trim(),
        status: data.status || "pending",
        createdAt: new Date().toISOString(),
      };

      const updated = [newComment, ...feedbackComments];
      setFeedbackComments(updated);

      const db = getFirebaseDb();
      if (db) {
        try {
          await setDoc(doc(db, "pilates_settings", "feedback_comments"), { list: updated });
        } catch (e) {
          console.warn("Firestore add feedback error:", e);
        }
      }
      return newComment;
    },
    [feedbackComments]
  );

  const deleteFeedbackComment = useCallback(
    async (id: string) => {
      const updated = feedbackComments.filter((c) => c.id !== id);
      setFeedbackComments(updated);

      const db = getFirebaseDb();
      if (db) {
        try {
          await setDoc(doc(db, "pilates_settings", "feedback_comments"), { list: updated });
        } catch (e) {
          console.warn("Firestore delete feedback error:", e);
        }
      }
    },
    [feedbackComments]
  );

  const updateFeedbackCommentStatus = useCallback(
    async (id: string, status: FeedbackComment["status"]) => {
      const updated = feedbackComments.map((c) => (c.id === id ? { ...c, status } : c));
      setFeedbackComments(updated);

      const db = getFirebaseDb();
      if (db) {
        try {
          await setDoc(doc(db, "pilates_settings", "feedback_comments"), { list: updated });
        } catch (e) {
          console.warn("Firestore update feedback status error:", e);
        }
      }
    },
    [feedbackComments]
  );

  const replyFeedbackComment = useCallback(
    async (id: string, reply: string, replyAuthor: string) => {
      const updated = feedbackComments.map((c) =>
        c.id === id
          ? {
              ...c,
              reply: reply.trim(),
              replyAuthor: replyAuthor.trim(),
              replyAt: new Date().toISOString(),
            }
          : c
      );
      setFeedbackComments(updated);

      const db = getFirebaseDb();
      if (db) {
        try {
          await setDoc(doc(db, "pilates_settings", "feedback_comments"), { list: updated });
        } catch (e) {
          console.warn("Firestore reply feedback error:", e);
        }
      }
    },
    [feedbackComments]
  );

  const getClientWeeklyUsage = useCallback(
    (clientIdOrEmail: string, targetDate?: string) => {
      const normalizedQuery = (clientIdOrEmail || "").trim().toLowerCase();
      if (!normalizedQuery) {
        return { used: 0, total: 0, remaining: 0, planName: "", hasPlan: false };
      }

      const cleanPhone = (p: string) => (p || "").replace(/\D/g, "");
      const queryDigits = cleanPhone(clientIdOrEmail);

      const client = clients.find((c) => {
        if (c.id === clientIdOrEmail) return true;
        const cEmailNorm = (c.email || "").trim().toLowerCase();
        if (cEmailNorm && cEmailNorm === normalizedQuery) return true;
        const cPhoneDigits = cleanPhone(c.phone || "");
        if (queryDigits.length >= 6 && cPhoneDigits.length >= 6) {
          if (cPhoneDigits.endsWith(queryDigits) || queryDigits.endsWith(cPhoneDigits) || cPhoneDigits === queryDigits) {
            return true;
          }
        }
        const cNameNorm = (c.name || "").trim().toLowerCase();
        if (cNameNorm && cNameNorm === normalizedQuery) return true;
        return false;
      });

      if (!client || !client.planId) {
        return { used: 0, total: 0, remaining: 0, planName: "", hasPlan: false };
      }

      const plan = plans.find((p) => p.id === client.planId);
      const totalAllowed = plan ? plan.classesPerWeek : (client.planClassesPerWeek || 0);

      // Determinar la semana de targetDate (Lunes a Domingo) sin desfasaje horario
      let baseDate: Date;
      if (targetDate && targetDate.includes("-")) {
        const [y, m, d] = targetDate.split("-").map(Number);
        baseDate = new Date(y, m - 1, d, 12, 0, 0);
      } else {
        baseDate = new Date();
      }

      const day = baseDate.getDay();
      const diff = baseDate.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(baseDate);
      monday.setDate(diff);

      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);

      const formatYMD = (date: Date) => {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, "0");
        const d = String(date.getDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
      };

      const mondayStr = formatYMD(monday);
      const sundayStr = formatYMD(sunday);

      const clientEmailNorm = (client.email || "").trim().toLowerCase();
      const clientPhoneDigits = cleanPhone(client.phone || "");
      const clientNameNorm = (client.name || "").trim().toLowerCase();

      // Contar reservas activas del cliente en esa semana específica (IGNORANDO CANCELADAS Y AUSENTES)
      const weeklyAllBookings = bookings.filter((b) => {
        if (!b.shiftDate) return false;

        const bEmailNorm = (b.clientEmail || "").trim().toLowerCase();
        const bPhoneDigits = cleanPhone(b.clientPhone || "");
        const bNameNorm = (b.clientName || "").trim().toLowerCase();

        const matchEmail = Boolean(clientEmailNorm && bEmailNorm && bEmailNorm === clientEmailNorm);
        const matchPhone = Boolean(
          clientPhoneDigits.length >= 6 &&
          bPhoneDigits.length >= 6 &&
          (bPhoneDigits.endsWith(clientPhoneDigits) || clientPhoneDigits.endsWith(bPhoneDigits) || bPhoneDigits === clientPhoneDigits)
        );
        const matchName = Boolean(clientNameNorm && bNameNorm && bNameNorm === clientNameNorm);

        if (!matchEmail && !matchPhone && !matchName) return false;
        return b.shiftDate >= mondayStr && b.shiftDate <= sundayStr;
      });

      let used = client.weeklyUsageMap?.[mondayStr] || 0;
      const remaining = Math.max(0, totalAllowed - used);

      return {
        used,
        total: totalAllowed,
        remaining,
        planName: plan ? plan.name : (client.planName || "Plan Asignado"),
        hasPlan: true,
      };
    },
    [clients, plans]
  );

  const getClientMonthlyUsage = useCallback(
    (clientIdOrEmail: string, targetMonthOrDate?: string) => {
      const normalizedQuery = (clientIdOrEmail || "").trim().toLowerCase();
      if (!normalizedQuery) {
        return { used: 0, total: 0, remaining: 0, planName: "", hasPlan: false };
      }

      const cleanPhone = (p: string) => (p || "").replace(/\D/g, "");
      const queryDigits = cleanPhone(clientIdOrEmail);

      const client = clients.find((c) => {
        if (c.id === clientIdOrEmail) return true;
        const cEmailNorm = (c.email || "").trim().toLowerCase();
        if (cEmailNorm && cEmailNorm === normalizedQuery) return true;
        const cPhoneDigits = cleanPhone(c.phone || "");
        if (queryDigits.length >= 6 && cPhoneDigits.length >= 6) {
          if (cPhoneDigits.endsWith(queryDigits) || queryDigits.endsWith(cPhoneDigits) || cPhoneDigits === queryDigits) {
            return true;
          }
        }
        const cNameNorm = (c.name || "").trim().toLowerCase();
        if (cNameNorm && cNameNorm === normalizedQuery) return true;
        return false;
      });

      if (!client) {
        return { used: 0, total: 0, remaining: 0, planName: "", hasPlan: false };
      }

      let targetMonthKey: string;
      if (targetMonthOrDate && targetMonthOrDate.length >= 7) {
        targetMonthKey = targetMonthOrDate.slice(0, 7);
      } else {
        targetMonthKey = new Date().toISOString().slice(0, 7);
      }

      const plan = plans.find((p) => p.id === client.planId);
      const totalAllowed = plan
        ? (plan.classesPerMonth || plan.classesPerWeek * 4)
        : ((client.planClassesPerWeek || 0) * 4);

      const clientEmailNorm = (client.email || "").trim().toLowerCase();
      const clientPhoneDigits = cleanPhone(client.phone || "");
      const clientNameNorm = (client.name || "").trim().toLowerCase();

      // Obtener todas las reservas del cliente registradas en ese mes
      const clientMonthAllBookings = bookings.filter((b) => {
        if (!b.shiftDate) return false;

        const bEmailNorm = (b.clientEmail || "").trim().toLowerCase();
        const bPhoneDigits = cleanPhone(b.clientPhone || "");
        const bNameNorm = (b.clientName || "").trim().toLowerCase();

        const matchEmail = Boolean(clientEmailNorm && bEmailNorm && bEmailNorm === clientEmailNorm);
        const matchPhone = Boolean(
          clientPhoneDigits.length >= 6 &&
          bPhoneDigits.length >= 6 &&
          (bPhoneDigits.endsWith(clientPhoneDigits) || clientPhoneDigits.endsWith(bPhoneDigits) || bPhoneDigits === clientPhoneDigits)
        );
        const matchName = Boolean(clientNameNorm && bNameNorm && bNameNorm === clientNameNorm);

        if (!matchEmail && !matchPhone && !matchName) return false;
        return b.shiftDate.startsWith(targetMonthKey);
      });

      // Contador optimizado de clases usadas en el mes para /planes:
      // Si la clienta ya tiene monthlyUsageMap inicializado, lee directamente el mes (o 0 si no tiene reservas en ese mes),
      // evitando caer al fallback de weeklyUsageMap que mezcla semanas que cruzan de mes.
      let used: number;
      if (client.monthlyUsageMap && Object.keys(client.monthlyUsageMap).length > 0) {
        used = client.monthlyUsageMap[targetMonthKey] ?? 0;
      } else {
        // Fallback solo si la clienta nunca tuvo monthlyUsageMap inicializado
        let weeklyMapSum = 0;
        if (client.weeklyUsageMap) {
          Object.entries(client.weeklyUsageMap).forEach(([mondayStr, count]) => {
            if (typeof count === "number" && count > 0 && mondayStr.startsWith(targetMonthKey)) {
              weeklyMapSum += count;
            }
          });
        }
        used = weeklyMapSum;
      }

      const remaining = Math.max(0, totalAllowed - used);

      return {
        used,
        total: totalAllowed,
        remaining,
        planName: plan ? plan.name : (client.planName || "Plan Asignado"),
        hasPlan: Boolean(client.planId),
      };
    },
    [clients, plans]
  );

  const toggleClientWeeklyPayment = useCallback(async (clientId: string, mondayDateStr: string) => {
    setRawClients((prev) =>
      prev.map((c) => {
        if (c.id !== clientId) return c;
        const currentWeekly = c.weeklyPayments || {};
        const isPaid = !!currentWeekly[mondayDateStr];
        const nextWeekly = { ...currentWeekly, [mondayDateStr]: !isPaid };
        return {
          ...c,
          weeklyPayments: nextWeekly,
          paymentStatus: !isPaid ? "paid" : "pending",
          lastPaymentDate: !isPaid ? new Date().toISOString().split("T")[0] : c.lastPaymentDate,
        };
      })
    );

    const client = rawClients.find((c) => c.id === clientId);
    if (client) {
      const currentWeekly = client.weeklyPayments || {};
      const isPaid = !currentWeekly[mondayDateStr];
      const nextWeekly = { ...currentWeekly, [mondayDateStr]: isPaid };
      const db = getFirebaseDb();
      if (db) {
        try {
          await setDoc(
            doc(db, "pilates_clients", clientId),
            {
              weeklyPayments: nextWeekly,
              paymentStatus: isPaid ? "paid" : "pending",
              lastPaymentDate: isPaid ? new Date().toISOString().split("T")[0] : client.lastPaymentDate,
            },
            { merge: true }
          );
        } catch (e) {
          console.warn("Firestore toggle weekly payment error:", e);
        }
      }
    }
  }, [rawClients]);

  const toggleClientMonthlyPayment = useCallback(async (clientId: string, monthKey: string) => {
    let nextPaid = false;
    let nextMonthly: Record<string, boolean> = {};
    let lastPayDate: string | undefined;

    const currentRealMonthKey = new Date().toISOString().slice(0, 7);

    setRawClients((prev) =>
      prev.map((c) => {
        if (c.id !== clientId) return c;
        const currentMonthly = c.monthlyPayments || {};
        // Cada mes es 100% independiente: si no está registrado específicamente para este monthKey, está pendiente
        const isCurrentlyPaid = Boolean(currentMonthly[monthKey]);
        nextPaid = !isCurrentlyPaid;
        nextMonthly = { ...currentMonthly, [monthKey]: nextPaid };
        lastPayDate = nextPaid ? new Date().toISOString().split("T")[0] : c.lastPaymentDate;

        const isCurrentMonthPaid = monthKey === currentRealMonthKey ? nextPaid : Boolean(nextMonthly[currentRealMonthKey]);

        return {
          ...c,
          monthlyPayments: nextMonthly,
          paymentStatus: isCurrentMonthPaid ? "paid" : "pending",
          lastPaymentDate: lastPayDate,
        };
      })
    );

    const client = rawClients.find((c) => c.id === clientId);
    if (client) {
      const currentMonthly = client.monthlyPayments || {};
      const isCurrentlyPaid = Boolean(currentMonthly[monthKey]);
      const targetPaid = !isCurrentlyPaid;
      const targetMonthly = { ...currentMonthly, [monthKey]: targetPaid };
      const targetLastPayment = targetPaid ? new Date().toISOString().split("T")[0] : client.lastPaymentDate;
      const isCurrentMonthPaid = monthKey === currentRealMonthKey ? targetPaid : Boolean(targetMonthly[currentRealMonthKey]);

      const db = getFirebaseDb();
      if (db) {
        try {
          await setDoc(
            doc(db, "pilates_clients", clientId),
            {
              monthlyPayments: targetMonthly,
              paymentStatus: isCurrentMonthPaid ? "paid" : "pending",
              lastPaymentDate: targetLastPayment,
            },
            { merge: true }
          );
        } catch (e) {
          console.warn("Firestore toggle monthly payment error:", e);
        }
      }
    }
  }, [rawClients]);

  const resetToMockData = useCallback(async () => {
    // Vaciar todo en lugar de inyectar mock inventado
    setShifts([]);
    setBookings([]);
    setInstructors([]);
    setRawClients([]);
    setEmailLogs([]);
  }, []);

  return (
    <DataContext.Provider
      value={{
        shifts,
        bookings,
        instructors,
        clients,
        plans,
        feedbackComments,
        feedbackLoaded,
        emailLogs,
        settings,
        disciplines,
        loading,
        isFirebaseActive,
        showToast,
        addFeedbackComment,
        deleteFeedbackComment,
        updateFeedbackCommentStatus,
        replyFeedbackComment,
        addDiscipline,
        deleteDiscipline,
        updateDiscipline,
        addPlan,
        updatePlan,
        deletePlan,
        getClientWeeklyUsage,
        getClientMonthlyUsage,
        toggleClientWeeklyPayment,
        toggleClientMonthlyPayment,
        addShift,
        addShiftsBatch,
        updateShift,
        deleteShift,
        createBooking,
        cancelBookingByCode,
        rescheduleBooking,
        updateBookingStatus,
        addInstructor,
        updateInstructor,
        deleteInstructor,
        addClient,
        updateClient,
        deleteClient,
        updateSettings,
        resetToMockData,
      }}
    >
      {children}

      {/* Floating Toast Notification Center */}
      {toasts.length > 0 && (
        <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none max-w-sm w-full px-4 sm:px-0">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto p-3.5 rounded-2xl shadow-xl border flex items-center justify-between gap-3 text-xs font-semibold backdrop-blur-md transition-all animate-in slide-in-from-bottom-2 ${
                t.type === "success"
                  ? "bg-emerald-950/90 text-emerald-100 border-emerald-700/50 shadow-emerald-950/20"
                  : t.type === "error"
                  ? "bg-rose-950/90 text-rose-100 border-rose-700/50 shadow-rose-950/20"
                  : "bg-slate-900/90 text-slate-100 border-slate-700/50 shadow-slate-950/20"
              }`}
            >
              <div className="flex items-center gap-2.5">
                {t.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : t.type === "error" ? (
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                ) : (
                  <Info className="w-4 h-4 text-indigo-400 shrink-0" />
                )}
                <span>{t.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="p-1 rounded-lg hover:bg-white/10 text-white/60 hover:text-white shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </DataContext.Provider>
  );
}

export function useData() {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error("useData must be used within a DataProvider");
  }
  return context;
}
