export interface Discipline {
  id: string;
  name: string;
  slug: string;
  description?: string;
  color?: string;
}

export type DisciplineType = 'reformer' | 'mat' | 'cadillac' | 'tower' | 'prenatal' | 'power' | string;

export type ShiftStatus = 'available' | 'almost_full' | 'full' | 'cancelled' | 'completed';

export type BookingStatus = 'confirmed' | 'cancelled' | 'attended' | 'no_show';

export interface Shift {
  id: string;
  title: string;
  discipline: DisciplineType;
  instructorId: string;
  instructorName: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  capacity: number;
  bookedCount: number;
  price: number;
  status: ShiftStatus;
  room: string;
  level: 'Principiante' | 'Intermedio' | 'Avanzado' | 'Todos los niveles';
  description?: string;
  createdAt: string;
}

export interface Booking {
  id: string;
  shiftId: string;
  shiftTitle: string;
  shiftDate: string;
  shiftTime: string;
  discipline: DisciplineType;
  instructorName: string;
  room: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  cancellationCode: string;
  status: BookingStatus;
  cancellationReason?: string;
  cancelledAt?: string;
  createdAt: string;
  notes?: string;
  price: number;
  searchKeywords?: string[];
}

export interface Instructor {
  id: string;
  name: string;
  email: string;
  phone: string;
  specialties: DisciplineType[];
  bio: string;
  avatarUrl?: string;
  active: boolean;
  colorTag: string;
}

export interface Plan {
  id: string;
  name: string; // ej. "Plan 2x por semana"
  classesPerWeek: number; // 1, 2, 3, etc.
  classesPerMonth?: number; // Clases totales por mes (opcional, por defecto classesPerWeek * 4)
  price: number;
  description?: string;
  active: boolean;
  createdAt?: string;
}

export interface Client {
  id: string;
  name: string;
  email: string;
  phone: string;
  totalBookings: number;
  attendedBookings: number;
  cancelledBookings: number;
  lastBookingDate: string;
  healthNotes?: string;
  createdAt: string;
  // Membresía / Plan y Cobro
  planId?: string;
  planName?: string;
  planClassesPerWeek?: number;
  billingFrequency?: "weekly" | "monthly"; // Modalidad de cobro: Semanal o Mensual
  customPrice?: number; // Arancel personalizado
  paymentStatus?: "paid" | "pending" | "overdue";
  lastPaymentDate?: string;
  weeklyPayments?: Record<string, boolean>; // Estado de pago por semana (clave: fecha del lunes de la semana 'YYYY-MM-DD')
  weeklyUsageMap?: Record<string, number>; // Cantidad de turnos reservados por semana (clave: fecha del lunes 'YYYY-MM-DD')
  monthlyPayments?: Record<string, boolean>; // Estado de pago por mes (clave: 'YYYY-MM')
  monthlyUsageMap?: Record<string, number>; // Cantidad de turnos reservados por mes (clave: 'YYYY-MM')
  paymentNotes?: string;
  fixedSubscriptions?: FixedBookingSubscription[]; // Suscripciones a turnos fijos (días y horarios fijos semanales/mensuales)
  isNewClient?: boolean; // Marcado como alumno nuevo registrado desde el portal público hasta ser revisado
}

export interface FixedBookingSubscription {
  id: string;
  dayOfWeek: number; // 0 = Domingo, 1 = Lunes, 2 = Martes, 3 = Miércoles, 4 = Jueves, 5 = Viernes, 6 = Sábado
  dayName: string; // ej. "Martes"
  time: string; // ej. "15:00"
  monthKey: string; // ej. "2026-09"
  dates: string[]; // Fechas agendadas ["2026-09-01", "2026-09-08", ...]
  bookingIds?: string[];
  createdAt: string;
  active: boolean;
  instructorName?: string;
  discipline?: string;
}

export interface EmailLog {
  id: string;
  bookingId: string;
  recipientEmail: string;
  recipientName: string;
  subject: string;
  shiftTitle: string;
  shiftDate: string;
  shiftTime: string;
  cancellationCode: string;
  cancellationUrl: string;
  sentAt: string;
  status: 'sent' | 'opened' | 'cancelled' | 'rescheduled';
  type?: 'confirmation' | 'cancellation' | 'rescheduled';
}

export interface BlockedDate {
  date: string; // YYYY-MM-DD
  reason?: string; // ej. "Feriado Nacional", "Capacitación", "Cerrado"
  createdAt?: string;
}

export interface StudioSettings {
  studioName: string;
  tagline: string;
  address: string;
  phone: string;
  instagram: string;
  cancellationWindowHours: number; // e.g. 2 hours before shift
  allowWaitlist: boolean;
  currency: string;
  // Configuración del portal público de clientas
  bookingWeeksAhead?: number; // Cantidad de semanas visibles (1, 2, 3 o 4; por defecto 2)
  blockedDates?: BlockedDate[]; // Fechas específicas bloqueadas/cerradas
  publicNoticeBanner?: string; // Aviso informativo opcional para clientas
}

export interface FeedbackComment {
  id: string;
  authorName: string;
  authorRole: "Dueña / Estudio" | "Desarrollador (Julián)" | "Profesor / Staff" | "Otro";
  category: "idea" | "error" | "duda" | "general";
  content: string;
  createdAt: string;
  status: "pending" | "in_progress" | "resolved";
  reply?: string;
  replyAuthor?: string;
  replyAt?: string;
}

export type NotificationType =
  | 'booking_created'
  | 'booking_cancelled'
  | 'booking_status_changed'
  | 'client_created'
  | 'system';

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  clientId?: string;
  clientName?: string;
  shiftTitle?: string;
  shiftDate?: string;
  shiftTime?: string;
  bookingId?: string;
  shiftId?: string;
  read: boolean;
  createdAt: string; // ISO string
}
