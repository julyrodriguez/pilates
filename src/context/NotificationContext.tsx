"use client";

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import { NotificationItem, NotificationType, Booking } from "@/types";
import { getFirebaseDb } from "@/lib/firebase";
import {
  collection,
  query,
  orderBy,
  limit,
  onSnapshot,
  setDoc,
  doc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { playNotificationSound } from "@/lib/sound";
import {
  sendDesktopNotification,
  getDesktopNotificationPermission,
  requestDesktopNotificationPermission,
} from "@/lib/desktopNotification";

interface NotificationContextType {
  notifications: NotificationItem[];
  unreadCount: number;
  activeToast: NotificationItem | null;
  isToastExiting: boolean;
  soundEnabled: boolean;
  toggleSound: () => void;
  desktopPermission: NotificationPermission | "unsupported";
  requestDesktopPermission: () => Promise<boolean>;
  addNotification: (
    item: Omit<NotificationItem, "id" | "createdAt" | "read">
  ) => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  dismissToast: () => void;
  sendTestNotification: () => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

const LOCAL_STORAGE_KEY = "pilates_studio_notifications_v1";
const LAST_SEEN_KEY = "pilates_studio_notifications_last_seen_v1";

function getNotificationDedupeKey(item: { id: string; type?: NotificationType; bookingId?: string; clientId?: string }): string {
  if (item.type === "booking_cancelled" && item.bookingId) {
    return `booking-cancel-${item.bookingId}`;
  }
  if (item.type === "client_created" && item.clientId) {
    return `client-new-${item.clientId}`;
  }
  return item.id;
}

function deduplicateNotifications(items: NotificationItem[]): NotificationItem[] {
  const map = new Map<string, NotificationItem>();
  for (const item of items) {
    const key = getNotificationDedupeKey(item);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, { ...item, id: key });
    } else {
      const existingTime = new Date(existing.createdAt).getTime() || 0;
      const itemTime = new Date(item.createdAt).getTime() || 0;
      map.set(key, {
        ...(itemTime > existingTime ? item : existing),
        id: key,
        read: existing.read && item.read,
      });
    }
  }
  return Array.from(map.values())
    .sort((a, b) => (new Date(b.createdAt).getTime() || 0) - (new Date(a.createdAt).getTime() || 0))
    .slice(0, 30);
}

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [notifications, setNotifications] = useState<NotificationItem[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      return saved ? deduplicateNotifications(JSON.parse(saved)) : [];
    } catch {
      return [];
    }
  });

  const [activeToast, setActiveToast] = useState<NotificationItem | null>(null);
  const [isToastExiting, setIsToastExiting] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [desktopPermission, setDesktopPermission] = useState<NotificationPermission | "unsupported">("unsupported");

  // Sync desktop permission state
  useEffect(() => {
    setDesktopPermission(getDesktopNotificationPermission());
  }, []);

  const requestDesktopPermission = async (): Promise<boolean> => {
    const granted = await requestDesktopNotificationPermission();
    setDesktopPermission(getDesktopNotificationPermission());
    if (granted) {
      sendDesktopNotification("🎉 Notificaciones en Windows activadas", {
        body: "A partir de ahora recibirás avisos de reservas directamente en tu pantalla de Windows aunque tengas el navegador minimizado.",
        tag: `desktop-welcome-${Date.now()}`,
      });
    }
    return granted;
  };

  // Set of recently triggered notification IDs to prevent duplicates
  const processedIdsRef = useRef<Set<string>>(new Set());
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const exitTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  // Persist notifications to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(notifications.slice(0, 30)));
    } catch {}
  }, [notifications]);

  // Load sound setting from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem("pilates_sound_notifications");
      if (saved !== null) {
        setSoundEnabled(saved === "true");
      }
    } catch {}
  }, []);

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("pilates_sound_notifications", String(next));
      } catch {}
      return next;
    });
  };

  // Helper to trigger the animated floating banner & desktop alert
  const triggerToast = useCallback((item: NotificationItem) => {
    const dedupeKey = getNotificationDedupeKey(item);
    // If this notification was already shown recently, avoid double toast
    if (processedIdsRef.current.has(dedupeKey)) return;
    processedIdsRef.current.add(dedupeKey);

    // Keep set bounded
    if (processedIdsRef.current.size > 100) {
      const arr = Array.from(processedIdsRef.current);
      processedIdsRef.current = new Set(arr.slice(arr.length - 50));
    }

    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    if (exitTimeoutRef.current) clearTimeout(exitTimeoutRef.current);

    setIsToastExiting(false);
    setActiveToast(item);

    // 1. Sonido suave de campanita
    if (soundEnabledRef.current) {
      playNotificationSound();
    }

    // 2. Notificación nativa de Windows (aparece abajo a la derecha de Windows)
    sendDesktopNotification(
      item.type === "booking_cancelled"
        ? "❌ Reserva Cancelada - Selene Pilates"
        : item.type === "client_created"
        ? "🎉 Nuevo Alumno - Selene Pilates"
        : "✨ Nueva Reserva - Selene Pilates",
      {
        body: `${item.message}${item.shiftDate ? ` (${item.shiftDate} ${item.shiftTime || ""} hs)` : ""}`,
        tag: item.id,
      }
    );

    // 3. After 5.2 seconds, begin sliding up animation
    toastTimeoutRef.current = setTimeout(() => {
      setIsToastExiting(true);
      exitTimeoutRef.current = setTimeout(() => {
        setActiveToast(null);
        setIsToastExiting(false);
      }, 450);
    }, 5200);
  }, []);

  const dismissToast = () => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setIsToastExiting(true);
    exitTimeoutRef.current = setTimeout(() => {
      setActiveToast(null);
      setIsToastExiting(false);
    }, 450);
  };

  // 1. Listen for cross-tab & in-window events (instant local/same-browser delivery)
  useEffect(() => {
    const handleCustomEvent = (event: Event) => {
      const customEvt = event as CustomEvent<Omit<NotificationItem, "id" | "createdAt" | "read"> & { id?: string; createdAt?: string }>;
      if (!customEvt.detail) return;

      const detail = customEvt.detail;
      const rawId = detail.id || `notif-local-${Date.now()}`;
      const notifId = getNotificationDedupeKey({
        id: rawId,
        type: detail.type,
        bookingId: detail.bookingId,
      });
      const newNotif: NotificationItem = {
        ...detail,
        id: notifId,
        createdAt: detail.createdAt || new Date().toISOString(),
        read: false,
      };

      setNotifications((prev) => [
        newNotif,
        ...prev.filter((n) => getNotificationDedupeKey(n) !== notifId).slice(0, 29),
      ]);
      triggerToast(newNotif);
    };

    window.addEventListener("pilates_booking_event", handleCustomEvent);

    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel("pilates_notifications_channel");
      channel.onmessage = (e) => {
        if (e.data) {
          const detail = e.data;
          const rawId = detail.id || `notif-bc-${Date.now()}`;
          const notifId = getNotificationDedupeKey({
            id: rawId,
            type: detail.type,
            bookingId: detail.bookingId,
          });
          const newNotif: NotificationItem = {
            ...detail,
            id: notifId,
            createdAt: detail.createdAt || new Date().toISOString(),
            read: false,
          };

          setNotifications((prev) => [
            newNotif,
            ...prev.filter((n) => getNotificationDedupeKey(n) !== notifId).slice(0, 29),
          ]);
          triggerToast(newNotif);
        }
      };
    } catch {}

    return () => {
      window.removeEventListener("pilates_booking_event", handleCustomEvent);
      if (channel) {
        try {
          channel.close();
        } catch {}
      }
    };
  }, [triggerToast]);

  // 2. Realtime listener directly on pilates_bookings (authorized by default in Firestore)
  useEffect(() => {
    const db = getFirebaseDb();
    if (!db) return;

    let isInitial = true;
    let unsub: (() => void) | null = null;

    const setupListener = (withOrderBy = true) => {
      try {
        const bookingsQ = withOrderBy
          ? query(
              collection(db, "pilates_bookings"),
              orderBy("createdAt", "desc"),
              limit(15)
            )
          : query(
              collection(db, "pilates_bookings"),
              limit(15)
            );

        unsub = onSnapshot(
          bookingsQ,
          (snap) => {
            if (isInitial) {
              let lastSeenMs: number | null = null;
              try {
                const rawLastSeen = localStorage.getItem(LAST_SEEN_KEY);
                if (rawLastSeen) {
                  const parsed = new Date(rawLastSeen).getTime();
                  if (!isNaN(parsed)) lastSeenMs = parsed;
                } else {
                  localStorage.setItem(LAST_SEEN_KEY, new Date().toISOString());
                }
              } catch {}

              // Map recent bookings from Firestore into NotificationItems
              const seeded: NotificationItem[] = snap.docs
                .map((docSnap) => {
                  const b = docSnap.data() as Booking;
                  if (!b || !b.id || b.id.startsWith("_") || b.shiftId === "deleted") return null;
                  const isCancelled = b.status === "cancelled";
                  const createdAt =
                    b.createdAt ||
                    (b.shiftDate ? `${b.shiftDate}T${b.shiftTime || "10:00"}:00` : new Date().toISOString());
                  const createdMs = new Date(createdAt).getTime();
                  const isNewSinceLastSeen =
                    lastSeenMs !== null && !isNaN(createdMs) && createdMs > lastSeenMs;
                  return {
                    id: isCancelled ? `booking-cancel-${b.id}` : `booking-${b.id}`,
                    type: isCancelled ? "booking_cancelled" : "booking_created",
                    title: isCancelled ? "Reserva Cancelada" : "Nueva Reserva",
                    message: isCancelled
                      ? `${b.clientName} canceló su turno en ${b.shiftTitle}`
                      : `${b.clientName} reservó en ${b.shiftTitle}`,
                    clientName: b.clientName,
                    shiftTitle: b.shiftTitle,
                    shiftDate: b.shiftDate,
                    shiftTime: b.shiftTime,
                    bookingId: b.id,
                    shiftId: b.shiftId,
                    read: !isNewSinceLastSeen,
                    createdAt,
                  };
                })
                .filter(Boolean) as NotificationItem[];

              // Combine DB bookings with existing notifications (from localStorage)
              setNotifications((prev) => {
                const existingMap = new Map<string, NotificationItem>();
                for (const item of prev) {
                  const key = getNotificationDedupeKey(item);
                  if (!existingMap.has(key)) {
                    existingMap.set(key, { ...item, id: key });
                  }
                }
                const updatedList: NotificationItem[] = [];

                // 1. Add all seeded bookings from Firestore (preserving read state if user already saw it)
                for (const s of seeded) {
                  const key = getNotificationDedupeKey(s);
                  const existing = existingMap.get(key);
                  if (existing) {
                    updatedList.push({
                      ...s,
                      id: key,
                      read: existing.read,
                    });
                    existingMap.delete(key);
                  } else {
                    updatedList.push({ ...s, id: key });
                  }
                }

                // 2. Keep any other notifications (test alerts, custom notices, etc.)
                for (const remaining of existingMap.values()) {
                  updatedList.push(remaining);
                }

                // 3. Sort by createdAt descending (newest first)
                updatedList.sort((a, b) => {
                  const timeA = new Date(a.createdAt).getTime() || 0;
                  const timeB = new Date(b.createdAt).getTime() || 0;
                  return timeB - timeA;
                });

                return updatedList.slice(0, 30);
              });

              // Mark all current initial bookings as processed so they don't fire toasts on page load
              snap.docs.forEach((d) => {
                const data = d.data() as Booking;
                processedIdsRef.current.add(`booking-${d.id}`);
                if (data?.status === "cancelled") {
                  processedIdsRef.current.add(`booking-cancel-${d.id}`);
                }
              });

              isInitial = false;
              return;
            }

            // Listen for new booking additions or status changes
            snap.docChanges().forEach((change) => {
              const b = change.doc.data() as Booking;
              if (!b || !b.id || b.id.startsWith("_")) return;

              if (change.type === "added") {
                const notifId = `booking-${b.id}`;
                if (!processedIdsRef.current.has(notifId)) {
                  const newNotif: NotificationItem = {
                    id: notifId,
                    type: "booking_created",
                    title: "Nueva Reserva",
                    message: `${b.clientName} reservó en ${b.shiftTitle}`,
                    clientName: b.clientName,
                    shiftTitle: b.shiftTitle,
                    shiftDate: b.shiftDate,
                    shiftTime: b.shiftTime,
                    bookingId: b.id,
                    shiftId: b.shiftId,
                    read: false,
                    createdAt: b.createdAt || new Date().toISOString(),
                  };

                  setNotifications((prev) => [
                    newNotif,
                    ...prev.filter((n) => getNotificationDedupeKey(n) !== notifId).slice(0, 29),
                  ]);
                  triggerToast(newNotif);
                }
              } else if (change.type === "modified" && b.status === "cancelled") {
                const cancelId = `booking-cancel-${b.id}`;
                if (!processedIdsRef.current.has(cancelId)) {
                  const cancelNotif: NotificationItem = {
                    id: cancelId,
                    type: "booking_cancelled",
                    title: "Reserva Cancelada",
                    message: `${b.clientName} canceló su turno en ${b.shiftTitle}`,
                    clientName: b.clientName,
                    shiftTitle: b.shiftTitle,
                    shiftDate: b.shiftDate,
                    shiftTime: b.shiftTime,
                    bookingId: b.id,
                    shiftId: b.shiftId,
                    read: false,
                    createdAt: new Date().toISOString(),
                  };

                  setNotifications((prev) => [
                    cancelNotif,
                    ...prev.filter((n) => getNotificationDedupeKey(n) !== cancelId).slice(0, 29),
                  ]);
                  triggerToast(cancelNotif);
                }
              }
            });
          },
          (err) => {
            console.warn("Realtime bookings listener warning:", err);
            if (withOrderBy && err.message && err.message.includes("requires an index")) {
              setupListener(false);
            }
          }
        );
      } catch (e) {
        console.warn("Error setting up bookings realtime listener:", e);
      }
    };

    setupListener(true);

    return () => {
      if (unsub) unsub();
    };
  }, [triggerToast]);

  // 3. Realtime listener on pilates_notifications (catches cancellations of older bookings & status changes)
  useEffect(() => {
    const db = getFirebaseDb();
    if (!db) return;

    let isInitial = true;
    let unsub: (() => void) | null = null;

    try {
      const notifsQ = query(
        collection(db, "pilates_notifications"),
        orderBy("createdAt", "desc"),
        limit(15)
      );

      unsub = onSnapshot(
        notifsQ,
        (snap) => {
          if (isInitial) {
            const seededClientNotifs: NotificationItem[] = [];
            snap.docs.forEach((docSnap) => {
              const item = docSnap.data() as NotificationItem;
              if (item && item.id) {
                const key = getNotificationDedupeKey(item);
                processedIdsRef.current.add(key);
                if (item.type === "client_created") {
                  seededClientNotifs.push({ ...item, id: key });
                }
              }
            });

            if (seededClientNotifs.length > 0) {
              setNotifications((prev) => {
                const merged = deduplicateNotifications([...seededClientNotifs, ...prev]);
                return merged;
              });
            }

            isInitial = false;
            return;
          }

          snap.docChanges().forEach((change) => {
            if (change.type !== "added") return;
            const raw = change.doc.data() as NotificationItem;
            if (!raw || !raw.id) return;

            const dedupeKey = getNotificationDedupeKey(raw);
            if (!processedIdsRef.current.has(dedupeKey)) {
              const newNotif: NotificationItem = {
                ...raw,
                id: dedupeKey,
                read: false,
                createdAt: raw.createdAt || new Date().toISOString(),
              };

              setNotifications((prev) => [
                newNotif,
                ...prev.filter((n) => getNotificationDedupeKey(n) !== dedupeKey).slice(0, 29),
              ]);
              triggerToast(newNotif);
            }
          });
        },
        (err) => {
          console.warn("Realtime notifications listener warning:", err);
        }
      );
    } catch (e) {
      console.warn("Error setting up notifications realtime listener:", e);
    }

    return () => {
      if (unsub) unsub();
    };
  }, [triggerToast]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const addNotification = async (
    item: Omit<NotificationItem, "id" | "createdAt" | "read">
  ) => {
    const newNotif: NotificationItem = {
      ...item,
      id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
      read: false,
    };

    setNotifications((prev) => [newNotif, ...prev.slice(0, 29)]);
    triggerToast(newNotif);

    const db = getFirebaseDb();
    if (!db) return;

    try {
      await setDoc(doc(db, "pilates_notifications", newNotif.id), newNotif);
    } catch {}
  };

  const markAsRead = async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );

    const db = getFirebaseDb();
    if (!db) return;

    try {
      await updateDoc(doc(db, "pilates_notifications", id), { read: true });
    } catch {}
  };

  const markAllAsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      localStorage.setItem(LAST_SEEN_KEY, new Date().toISOString());
    } catch {}

    const db = getFirebaseDb();
    if (!db) return;

    try {
      const batch = writeBatch(db);
      notifications
        .filter((n) => !n.read)
        .forEach((n) => {
          batch.update(doc(db, "pilates_notifications", n.id), { read: true });
        });
      await batch.commit();
    } catch {}
  };

  const sendTestNotification = async () => {
    const testNotif: NotificationItem = {
      id: `test-${Date.now()}`,
      type: "booking_created",
      title: "Nueva Reserva (Prueba)",
      message: "María López reservó en Pilates Reformer",
      clientName: "María López",
      shiftTitle: "Pilates Reformer",
      shiftDate: new Date().toISOString().split("T")[0],
      shiftTime: "18:00",
      read: false,
      createdAt: new Date().toISOString(),
    };

    setNotifications((prev) => [testNotif, ...prev.slice(0, 29)]);
    triggerToast(testNotif);

    // Si aún no se pidió permiso de Windows, solicitarlo para que la prueba se vea también en Windows
    if (desktopPermission === "default") {
      await requestDesktopPermission();
    }
  };

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        activeToast,
        isToastExiting,
        soundEnabled,
        toggleSound,
        desktopPermission,
        requestDesktopPermission,
        addNotification,
        markAsRead,
        markAllAsRead,
        dismissToast,
        sendTestNotification,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error("useNotifications must be used within a NotificationProvider");
  }
  return context;
}
