"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Bell } from "lucide-react";
import { Modal } from "@/components/Modal";
import { formatMoney } from "@/lib/format";
import {
  dueRecurringThisMonth,
  readDismissedReminders,
  subscribeReminders,
  writeDismissedReminders,
} from "@/lib/reminders";
import { useApp } from "@/lib/store";
import type { TransactionType } from "@/lib/types";

const TYPE_LABELS: Partial<Record<TransactionType, string>> = {
  expense: "Gasto",
  income: "Ingreso",
  transfer: "Transferencia",
  debt_payment: "Pago deuda",
  savings_contribution: "Aporte ahorro",
  savings_withdrawal: "Retiro",
  space_contribution: "Aporte espacio",
};

let lastAutoOpenStamp = "";

export function RecurringReminders() {
  const { ready, user, data, repeatTransaction } = useApp();
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dismissTick, setDismissTick] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 60_000);
    const onFocus = () => setNowTick(Date.now());
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  const now = useMemo(() => new Date(nowTick), [nowTick]);

  const due = useMemo(() => {
    if (!user) return [];
    return dueRecurringThisMonth(data.transactions, user.id, data.categories, now);
  }, [data.categories, data.transactions, now, user]);

  const remaining = useMemo(() => {
    if (!user || due.length === 0) return [];
    return due.filter((item) => {
      const d = readDismissedReminders(user.id, item.targetYear, item.targetMonth);
      return !d.has("*") && !d.has(item.key);
    });
  }, [due, user, dismissTick]);

  useEffect(() => subscribeReminders(() => setDismissTick((n) => n + 1)), []);

  useEffect(() => {
    if (!ready || !user || remaining.length === 0) return;
    const stamp = `${user.id}:${now.toISOString().slice(0, 10)}`;
    if (lastAutoOpenStamp === stamp) return;
    lastAutoOpenStamp = stamp;
    setOpen(true);
  }, [now, ready, remaining.length, user]);

  useEffect(() => {
    function onOpen() {
      setError(null);
      setOpen(true);
    }
    window.addEventListener("presupuesto:open-reminders", onOpen);
    return () => window.removeEventListener("presupuesto:open-reminders", onOpen);
  }, []);

  const persistDismiss = useCallback(
    (items: Array<{ key: string; targetYear: number; targetMonth: number }>, all = false) => {
      if (!user) return;
      const byMonth = new Map<string, string[]>();
      for (const item of items) {
        const k = `${item.targetYear}-${item.targetMonth}`;
        const list = byMonth.get(k) ?? [];
        list.push(item.key);
        byMonth.set(k, list);
      }
      for (const [ym, keys] of byMonth) {
        const [y, m] = ym.split("-").map(Number);
        const prev = [...readDismissedReminders(user.id, y, m)].filter((k) => k !== "*");
        writeDismissedReminders(user.id, y, m, [...new Set([...prev, ...keys])], all);
      }
      setDismissTick((n) => n + 1);
    },
    [user],
  );

  async function repeatOne(sourceId: string) {
    setBusyId(sourceId);
    setError(null);
    const err = repeatTransaction(sourceId);
    setBusyId(null);
    if (err) {
      setError(err);
    }
  }

  function skipOne(key: string, targetYear: number, targetMonth: number) {
    persistDismiss([{ key, targetYear, targetMonth }]);
  }

  function skipAll() {
    persistDismiss(
      remaining.map((item) => ({
        key: item.key,
        targetYear: item.targetYear,
        targetMonth: item.targetMonth,
      })),
      true,
    );
    setOpen(false);
  }

  if (!user) return null;

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title="Recordatorios de pago"
      variant="sheet"
    >
      {remaining.length === 0 ? (
        <p className="muted text-sm">
          No hay recordatorios para hoy. Avisamos el día anterior y el mismo día del pago.
        </p>
      ) : (
        <div className="space-y-3">
          <p className="muted text-sm">
            Estos pagos suelen caer alrededor de hoy y aún no los registraste este ciclo.
          </p>
          <ul className="space-y-2">
            {remaining.map((item) => (
              <li
                key={item.key}
                className="rounded-2xl border border-border px-3 py-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold" title={item.note}>
                      {item.note}
                    </p>
                    <p className="muted text-[11px]">
                      {TYPE_LABELS[item.type] ?? item.type}
                      {item.categoryName ? ` · ${item.categoryName}` : ""}
                      {` · día ${item.dueDay}`}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-bold tabular-nums">
                    {formatMoney(item.amount, user.currency)}
                  </p>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-primary text-xs"
                    disabled={busyId === item.sourceId}
                    onClick={() => void repeatOne(item.sourceId)}
                  >
                    {busyId === item.sourceId ? "Registrando…" : "Registrar ahora"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost text-xs"
                    onClick={() => skipOne(item.key, item.targetYear, item.targetMonth)}
                  >
                    Ya lo pagué
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {error && <p className="text-xs text-danger">{error}</p>}
          <button type="button" className="btn btn-ghost w-full text-sm" onClick={skipAll}>
            Recordar el próximo mes
          </button>
        </div>
      )}
    </Modal>
  );
}

export function RemindersBellButton({ className }: { className?: string }) {
  const { user, data } = useApp();
  const [tick, setTick] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => subscribeReminders(() => setTick((n) => n + 1)), []);
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const now = useMemo(() => new Date(nowTick), [nowTick]);
  const count = useMemo(() => {
    if (!user) return 0;
    const due = dueRecurringThisMonth(data.transactions, user.id, data.categories, now);
    return due.filter((item) => {
      const dismissed = readDismissedReminders(user.id, item.targetYear, item.targetMonth);
      return !dismissed.has("*") && !dismissed.has(item.key);
    }).length;
  }, [data.categories, data.transactions, now, tick, user]);

  return (
    <button
      type="button"
      className={className}
      aria-label={
        count > 0 ? `${count} recordatorios de pagos` : "Recordatorios de pagos"
      }
      onClick={() => window.dispatchEvent(new Event("presupuesto:open-reminders"))}
    >
      <span className="relative grid place-items-center">
        <Bell size={16} />
        {count > 0 && (
          <span className="absolute -right-1 -top-1 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-danger px-0.5 text-[9px] font-bold text-white">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </span>
    </button>
  );
}
