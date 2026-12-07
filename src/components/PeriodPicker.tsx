"use client";

import { useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Modal } from "@/components/Modal";
import { usePeriod } from "@/lib/period";

const MODES: Array<{ value: "current" | "previous" | "custom"; label: string }> = [
  { value: "current", label: "Este mes" },
  { value: "previous", label: "Mes anterior" },
  { value: "custom", label: "Rango" },
];

/** El periodo es único: al cambiarlo aquí también cambia en Inicio, Movimientos, Cuentas y Consejos. */
export function PeriodPicker({ compact }: { compact?: boolean }) {
  const { mode, span, label, shortLabel, shiftPeriod } = usePeriod();
  const [open, setOpen] = useState(false);

  if (!compact) {
    return <PeriodFields />;
  }

  const canStep = mode !== "custom";
  const stepName = span === "week" ? "semana" : span === "year" ? "año" : "mes";

  return (
    <>
      <div className="inline-flex items-center gap-1">
        {canStep && (
          <button
            type="button"
            className="rounded-full p-1 muted hover:text-fg"
            aria-label={`Ir al ${stepName} anterior`}
            onClick={() => shiftPeriod(-1)}
          >
            <ChevronLeft size={18} />
          </button>
        )}
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold capitalize"
          onClick={() => setOpen(true)}
        >
          <CalendarDays size={14} />
          {shortLabel}
          <ChevronDown size={14} className="muted" />
        </button>
        {canStep && (
          <button
            type="button"
            className="rounded-full p-1 muted hover:text-fg"
            aria-label={`Ir al ${stepName} siguiente`}
            onClick={() => shiftPeriod(1)}
          >
            <ChevronRight size={18} />
          </button>
        )}
      </div>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Selecciona un período"
        variant="sheet"
        hideFooter
      >
        <PeriodFields onApply={() => setOpen(false)} />
        <p className="muted mt-2 text-[11px] capitalize">{label}</p>
      </Modal>
    </>
  );
}

function PeriodFields({ onApply }: { onApply?: () => void }) {
  const { mode, customFrom, customTo, setMode, setCustomRange } = usePeriod();

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        {MODES.map((m) => (
          <label
            key={m.value}
            className="flex cursor-pointer items-center gap-3 rounded-xl border border-border px-3 py-2.5 text-sm font-semibold"
          >
            <input
              type="radio"
              name="period-mode"
              checked={mode === m.value}
              onChange={() => setMode(m.value)}
            />
            {m.label}
          </label>
        ))}
      </div>
      {mode === "custom" && (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label">Desde</label>
            <input
              className="input"
              type="date"
              value={customFrom}
              onChange={(e) => setCustomRange(e.target.value, customTo || e.target.value)}
            />
          </div>
          <div>
            <label className="label">Hasta</label>
            <input
              className="input"
              type="date"
              value={customTo}
              onChange={(e) => setCustomRange(customFrom || e.target.value, e.target.value)}
            />
          </div>
        </div>
      )}
      {onApply && (
        <button type="button" className="btn btn-primary w-full" onClick={onApply}>
          Aplicar
        </button>
      )}
    </div>
  );
}
