"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { monthLabel } from "./format";

/** Cómo se interpreta el periodo para mostrarlo (chip / etiquetas). */
export type PeriodMode = "current" | "previous" | "custom" | "other";

export type ChartSpan = "week" | "month" | "year";

export type DateRange = {
  from: string;
  to: string;
};

/** Periodo único compartido por Inicio, Movimientos, Cuentas y Consejos. */
type PeriodState = {
  span: ChartSpan;
  /** Fecha de referencia (YYYY-MM-DD). null = hoy (se actualiza solo). */
  anchor: string | null;
  custom: boolean;
  customFrom: string;
  customTo: string;
};

type PeriodValue = {
  mode: PeriodMode;
  span: ChartSpan;
  anchorDate: Date;
  customFrom: string;
  customTo: string;
  range: DateRange;
  compareRange: DateRange;
  label: string;
  shortLabel: string;
  monthTitle: string;
  setMode: (mode: "current" | "previous" | "custom") => void;
  setCustomRange: (from: string, to: string) => void;
  setSpan: (span: ChartSpan) => void;
  setAnchor: (date: Date) => void;
  shiftPeriod: (delta: number) => void;
};

const LEGACY_STORAGE_KEY = "presupuesto-app:period";

const DEFAULT_PERIOD: PeriodState = {
  span: "month",
  anchor: null,
  custom: false,
  customFrom: "",
  customTo: "",
};

const PeriodContext = createContext<PeriodValue | null>(null);

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function toIso(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function startOfMonth(year: number, month: number) {
  return `${year}-${pad(month)}-01`;
}

function endOfMonth(year: number, month: number) {
  const last = new Date(year, month, 0).getDate();
  return `${year}-${pad(month)}-${pad(last)}`;
}

export function resolvePeriodRange(
  mode: "current" | "previous" | "custom",
  customFrom: string,
  customTo: string,
  now = new Date(),
): DateRange {
  if (mode === "custom" && customFrom && customTo) {
    const from = customFrom <= customTo ? customFrom : customTo;
    const to = customFrom <= customTo ? customTo : customFrom;
    return { from, to };
  }
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  if (mode === "previous") {
    const d = new Date(y, m - 2, 1);
    return {
      from: startOfMonth(d.getFullYear(), d.getMonth() + 1),
      to: endOfMonth(d.getFullYear(), d.getMonth() + 1),
    };
  }
  return {
    from: startOfMonth(y, m),
    to: endOfMonth(y, m),
  };
}

export function shiftRangeBack(range: DateRange): DateRange {
  const from = new Date(`${range.from}T12:00:00`);
  const to = new Date(`${range.to}T12:00:00`);
  const days = Math.max(1, Math.round((to.getTime() - from.getTime()) / 86400000) + 1);
  const prevTo = new Date(from);
  prevTo.setDate(prevTo.getDate() - 1);
  const prevFrom = new Date(prevTo);
  prevFrom.setDate(prevFrom.getDate() - (days - 1));
  return { from: toIso(prevFrom), to: toIso(prevTo) };
}

export function inDateRange(isoDate: string, range: DateRange) {
  const day = isoDate.slice(0, 10);
  return day >= range.from && day <= range.to;
}

/** Año/mes del final del rango (para presupuestos). */
export function rangeAnchorMonth(range: DateRange) {
  const [y, m] = range.to.split("-").map(Number);
  return { year: y, month: m };
}

function startOfWeekMonday(d: Date) {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

export function chartRangeFor(span: ChartSpan, anchor: Date): DateRange {
  const y = anchor.getFullYear();
  const m = anchor.getMonth() + 1;
  if (span === "year") {
    return { from: `${y}-01-01`, to: `${y}-12-31` };
  }
  if (span === "month") {
    return { from: startOfMonth(y, m), to: endOfMonth(y, m) };
  }
  const start = startOfWeekMonday(anchor);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { from: toIso(start), to: toIso(end) };
}

export function shiftChartAnchor(span: ChartSpan, anchor: Date, delta: number) {
  if (span === "year") return new Date(anchor.getFullYear() + delta, 0, 1);
  // Mes: siempre desde el día 1 para no saltar de mes (p. ej. 31 → 3 del siguiente).
  if (span === "month") return new Date(anchor.getFullYear(), anchor.getMonth() + delta, 1);
  const next = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  next.setDate(next.getDate() + delta * 7);
  return next;
}

export function chartSpanTitle(span: ChartSpan) {
  if (span === "week") return "Gastos de la semana";
  if (span === "year") return "Gastos del año";
  return "Gastos del mes";
}

export function chartRangeCaption(span: ChartSpan, range: DateRange, locale = "es-CO") {
  const from = new Date(`${range.from}T12:00:00`);
  const to = new Date(`${range.to}T12:00:00`);
  if (span === "year") return String(from.getFullYear());
  if (span === "month") {
    return monthLabel(from.getFullYear(), from.getMonth() + 1, locale);
  }
  const fromText = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(from);
  const toText = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(to);
  return `${fromText} – ${toText}`;
}

/** Texto corto del periodo (chip): mes y año, semana o año. */
function spanCaption(span: ChartSpan, range: DateRange) {
  if (span === "year") return chartRangeCaption("year", range);
  if (span === "week") return chartRangeCaption("week", range);
  const [y, m] = range.from.split("-").map(Number);
  return monthLabel(y, m);
}

export function periodLabel(mode: PeriodMode, range: DateRange, span: ChartSpan = "month") {
  if (mode === "current") {
    const [y, m] = range.from.split("-").map(Number);
    return `Este mes · ${monthLabel(y, m)}`;
  }
  if (mode === "previous") {
    const [y, m] = range.from.split("-").map(Number);
    return `Mes anterior · ${monthLabel(y, m)}`;
  }
  if (mode === "other") return spanCaption(span, range);
  return `Del ${range.from} al ${range.to}`;
}

/** Si la fecha cae en el periodo de hoy, usa null para seguir al día actual. */
function normalizeAnchor(span: ChartSpan, date: Date, now: Date): string | null {
  const a = chartRangeFor(span, date).from;
  const b = chartRangeFor(span, now).from;
  return a === b ? null : toIso(date);
}

export function PeriodProvider({ children }: { children: ReactNode }) {
  const [period, setPeriod] = useState<PeriodState>(DEFAULT_PERIOD);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    try {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  // Recalcular “este mes” si el día cambia (medianoche / pestaña abierta).
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 60_000);
    const onFocus = () => setTick((t) => t + 1);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  const patch = useCallback((next: Partial<PeriodState>) => {
    setPeriod((prev) => ({ ...prev, ...next }));
  }, []);

  const value = useMemo<PeriodValue>(() => {
    const now = new Date();
    const { span, anchor, custom, customFrom, customTo } = period;
    const hasCustom = custom && Boolean(customFrom) && Boolean(customTo);
    const anchorBase = anchor ? new Date(`${anchor}T12:00:00`) : now;

    const range = hasCustom
      ? resolvePeriodRange("custom", customFrom, customTo, now)
      : chartRangeFor(span, anchorBase);
    const compareRange = shiftRangeBack(range);

    let mode: PeriodMode = "other";
    if (hasCustom) mode = "custom";
    else if (span === "month") {
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const monthStart = range.from;
      if (monthStart === startOfMonth(now.getFullYear(), now.getMonth() + 1)) mode = "current";
      else if (monthStart === startOfMonth(prev.getFullYear(), prev.getMonth() + 1)) mode = "previous";
    }

    const { year, month } = rangeAnchorMonth(range);
    const anchorDate = hasCustom ? new Date(year, month - 1, 1) : anchorBase;
    const label = periodLabel(mode, range, span);
    const shortLabel =
      mode === "current"
        ? "Este mes"
        : mode === "previous"
          ? "Mes anterior"
          : mode === "custom"
            ? "Rango"
            : spanCaption(span, range);

    const setMode = (next: "current" | "previous" | "custom") => {
      if (next === "custom") {
        patch({
          custom: true,
          customFrom: customFrom || range.from,
          customTo: customTo || range.to,
        });
        return;
      }
      if (next === "previous") {
        const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        patch({ span: "month", anchor: toIso(prev), custom: false });
        return;
      }
      patch({ span: "month", anchor: null, custom: false });
    };

    const setCustomRange = (from: string, to: string) => {
      patch({ custom: true, customFrom: from, customTo: to });
    };

    const setSpan = (nextSpan: ChartSpan) => {
      patch({
        span: nextSpan,
        custom: false,
        anchor: normalizeAnchor(nextSpan, anchorDate, now),
      });
    };

    const setAnchor = (date: Date) => {
      patch({ custom: false, anchor: normalizeAnchor(span, date, now) });
    };

    const shiftPeriod = (delta: number) => {
      const next = shiftChartAnchor(span, anchorDate, delta);
      patch({ custom: false, anchor: normalizeAnchor(span, next, now) });
    };

    return {
      mode,
      span,
      anchorDate,
      customFrom,
      customTo,
      range,
      compareRange,
      label,
      shortLabel,
      monthTitle: monthLabel(year, month),
      setMode,
      setCustomRange,
      setSpan,
      setAnchor,
      shiftPeriod,
    };
    // tick fuerza recompute cuando el día cambia con anchor=null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, tick, patch]);

  return <PeriodContext.Provider value={value}>{children}</PeriodContext.Provider>;
}

export function usePeriod() {
  const ctx = useContext(PeriodContext);
  if (!ctx) throw new Error("usePeriod debe usarse dentro de PeriodProvider");
  return ctx;
}
