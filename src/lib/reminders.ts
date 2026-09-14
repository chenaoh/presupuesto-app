import { inPeriod, parseLocalDate } from "./format";
import type { Category, Transaction, TransactionType } from "./types";

export type RecurringDue = {
  key: string;
  sourceId: string;
  type: TransactionType;
  amount: number;
  note: string;
  categoryName: string;
  /** Día del mes en que suele caer el pago (1–31). */
  dueDay: number;
  /** Año/mes del ciclo que se está recordando. */
  targetYear: number;
  targetMonth: number;
};

export function recurringTemplateKey(t: Transaction): string {
  return [t.type, t.categoryId ?? "", t.accountId ?? "", t.note.trim().toLowerCase()].join("|");
}

export function remindersStorageKey(userId: string, year: number, month: number) {
  return `presupuesto-app:reminders:${userId}:${year}-${String(month).padStart(2, "0")}`;
}

export function readDismissedReminders(userId: string, year: number, month: number): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(remindersStorageKey(userId, year, month));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as { keys?: string[]; all?: boolean };
    if (parsed.all) return new Set(["*"]);
    return new Set(parsed.keys ?? []);
  } catch {
    return new Set();
  }
}

const reminderListeners = new Set<() => void>();

export function subscribeReminders(listener: () => void) {
  reminderListeners.add(listener);
  return () => {
    reminderListeners.delete(listener);
  };
}

function notifyRemindersChanged() {
  reminderListeners.forEach((fn) => fn());
}

export function writeDismissedReminders(
  userId: string,
  year: number,
  month: number,
  keys: string[],
  all = false,
) {
  localStorage.setItem(
    remindersStorageKey(userId, year, month),
    JSON.stringify(all ? { all: true, keys } : { keys }),
  );
  notifyRemindersChanged();
}

function daysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

function isLastDayOfMonth(d: Date) {
  return d.getDate() === daysInMonth(d.getFullYear(), d.getMonth() + 1);
}

/**
 * Ciclo y ventana de aviso para un movimiento recurrente.
 * Avisa el día anterior y el mismo día del mes (según la fecha original).
 * Si el pago cae el 1, el día anterior es el último día del mes previo.
 */
export function reminderWindowForSource(
  sourceDate: string,
  now = new Date(),
  remindDay?: number,
): {
  active: boolean;
  dueDay: number;
  targetYear: number;
  targetMonth: number;
} | null {
  const fromDate = parseLocalDate(sourceDate).getDate();
  const sourceDay =
    typeof remindDay === "number" && remindDay >= 1 && remindDay <= 31
      ? remindDay
      : fromDate;
  if (!sourceDay) return null;

  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const today = now.getDate();

  // Caso: hoy es fin de mes y el pago es el día 1 → recordatorio del mes siguiente.
  if (sourceDay === 1 && isLastDayOfMonth(now)) {
    const next = new Date(y, m, 1); // day 1 of next month
    return {
      active: true,
      dueDay: 1,
      targetYear: next.getFullYear(),
      targetMonth: next.getMonth() + 1,
    };
  }

  const dueDay = Math.min(sourceDay, daysInMonth(y, m));
  const isSameDay = today === dueDay;
  const isDayBefore = dueDay > 1 && today === dueDay - 1;

  if (!isSameDay && !isDayBefore) return null;

  return {
    active: true,
    dueDay,
    targetYear: y,
    targetMonth: m,
  };
}

/** Plantillas recurrentes del usuario a recordar hoy (día previo o día del pago). */
export function dueRecurringThisMonth(
  txs: Transaction[],
  userId: string,
  categories: Category[],
  now = new Date(),
): RecurringDue[] {
  const mine = txs.filter((t) => t.createdBy === userId && t.recurring && t.remind);
  const latest = new Map<string, Transaction>();
  for (const t of mine) {
    const key = recurringTemplateKey(t);
    const prev = latest.get(key);
    if (!prev || t.date > prev.date || (t.date === prev.date && t.createdAt > prev.createdAt)) {
      latest.set(key, t);
    }
  }

  const due: RecurringDue[] = [];
  for (const [key, source] of latest) {
    const window = reminderWindowForSource(source.date, now, source.remindDay);
    if (!window?.active) continue;

    const paid = txs.some(
      (t) =>
        t.createdBy === userId &&
        inPeriod(t.date, window.targetYear, window.targetMonth) &&
        recurringTemplateKey(t) === key,
    );
    if (paid) continue;

    const cat = categories.find((c) => c.id === source.categoryId);
    due.push({
      key,
      sourceId: source.id,
      type: source.type,
      amount: source.amount,
      note: source.note || cat?.name || "Movimiento recurrente",
      categoryName: cat?.name ?? "",
      dueDay: window.dueDay,
      targetYear: window.targetYear,
      targetMonth: window.targetMonth,
    });
  }
  return due;
}
