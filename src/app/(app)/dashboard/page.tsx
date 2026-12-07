"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Lightbulb } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { CategoryIcon } from "@/components/CategoryIcon";
import { RemindersBellButton } from "@/components/RecurringReminders";
import { UserAvatar } from "@/components/UserAvatar";
import { formatMoney, monthLabel } from "@/lib/format";
import { buildTips, filterTxs } from "@/lib/insights";
import {
  chartRangeCaption,
  chartSpanTitle,
  rangeAnchorMonth,
  usePeriod,
  type ChartSpan,
} from "@/lib/period";
import { useApp } from "@/lib/store";

type CategorySlice = {
  id: string;
  name: string;
  value: number;
  color: string;
  icon?: string;
};

const CHART_SPANS: Array<{ value: ChartSpan; label: string }> = [
  { value: "week", label: "Semana" },
  { value: "month", label: "Mes" },
  { value: "year", label: "Año" },
];

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => ({
  value: i,
  label: new Intl.DateTimeFormat("es-CO", { month: "long" }).format(new Date(2020, i, 1)),
}));

export default function DashboardPage() {
  const router = useRouter();
  const {
    workspace,
    user,
    myWorkspaces,
    setActiveWorkspace,
    workspaceBudgets,
    spentInCategory,
    workspaceCategories,
    workspaceTransactions,
  } = useApp();
  const [previewCategoryId, setPreviewCategoryId] = useState<string | null>(null);
  // Periodo compartido con Movimientos, Cuentas y Consejos.
  const {
    mode: periodMode,
    span: chartSpan,
    anchorDate: chartAnchor,
    range: activeRange,
    compareRange,
    setSpan: setChartSpan,
    setAnchor: setChartAnchor,
    shiftPeriod,
    label: periodLabelText,
  } = usePeriod();
  const gastosCardRef = useRef<HTMLElement>(null);

  const { year, month } = rangeAnchorMonth(activeRange);
  const periodTitle =
    chartSpan === "year"
      ? String(year)
      : chartSpan === "week"
        ? chartRangeCaption("week", activeRange)
        : monthLabel(year, month);
  const periodSubtitle = (() => {
    const now = new Date();
    if (chartSpan !== "month") return chartSpanTitle(chartSpan).toLowerCase();
    if (year === now.getFullYear() && month === now.getMonth() + 1) {
      return `este mes · ${monthLabel(year, month)}`;
    }
    return monthLabel(year, month);
  })();

  function shiftActivePeriod(delta: number) {
    shiftPeriod(delta);
  }

  function setChartMonth(nextMonth: number) {
    setChartAnchor(new Date(chartAnchor.getFullYear(), nextMonth, 1));
  }

  function setChartYear(nextYear: number) {
    setChartAnchor(
      chartSpan === "year" ? new Date(nextYear, 0, 1) : new Date(nextYear, chartAnchor.getMonth(), 1),
    );
  }

  useEffect(() => {
    setPreviewCategoryId(null);
  }, [workspace?.id, activeRange.from, activeRange.to]);

  useEffect(() => {
    if (!previewCategoryId) return;
    function onDismiss(event: Event) {
      const card = gastosCardRef.current;
      if (card && !card.contains(event.target as Node)) {
        setPreviewCategoryId(null);
      }
    }
    document.addEventListener("click", onDismiss, true);
    document.addEventListener("touchend", onDismiss, true);
    return () => {
      document.removeEventListener("click", onDismiss, true);
      document.removeEventListener("touchend", onDismiss, true);
    };
  }, [previewCategoryId]);

  const currency = user?.currency ?? "COP";
  const isPersonal = workspace?.type === "personal";
  const allWsTxs = workspaceTransactions();
  const txs = filterTxs(allWsTxs, activeRange);
  const compareTxs = filterTxs(allWsTxs, compareRange);
  const income = txs.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const expensePersonal = txs
    .filter((t) => t.type === "expense" && t.workspaceId === workspace?.id)
    .reduce((s, t) => s + t.amount, 0);
  const expenseOtherSpaces = isPersonal
    ? txs
        .filter((t) => t.type === "expense" && t.workspaceId !== workspace?.id)
        .reduce((s, t) => s + t.amount, 0)
    : 0;
  const expense = isPersonal ? expensePersonal + expenseOtherSpaces : expensePersonal;
  /** En personal el pastel solo usa gastos del espacio personal; el total va en las tarjetas. */
  const chartTxs = isPersonal ? txs.filter((t) => t.workspaceId === workspace?.id) : txs;
  const debtPayment = txs
    .filter((t) => t.type === "debt_payment")
    .reduce((s, t) => s + t.amount, 0);
  const outflow = expense + debtPayment;
  const prevExpense = compareTxs
    .filter((t) => t.type === "expense")
    .reduce((s, t) => s + t.amount, 0);
  const expenseDelta =
    prevExpense > 0 ? Math.round(((expense - prevExpense) / prevExpense) * 100) : null;
  const categories = workspaceCategories("expense");
  const budgets = workspaceBudgets(year, month);

  const byCategory: CategorySlice[] = categories
    .map((c) => ({
      id: c.id,
      name: c.name,
      value: chartTxs
        .filter((t) => t.type === "expense" && t.categoryId === c.id)
        .reduce((s, t) => s + t.amount, 0),
      color: c.color,
      icon: c.icon,
    }))
    .filter((c) => c.value > 0)
    .sort((a, b) => b.value - a.value);

  const totalCat = byCategory.reduce((s, c) => s + c.value, 0) || 1;
  const pocketTotal = budgets.reduce((s, b) => s + b.limitAmount, 0);

  const tips = buildTips({
    currency,
    range: activeRange,
    compareRange,
    transactions: txs,
    compareTransactions: compareTxs,
    categories: workspaceCategories(),
    budgets,
    spentInCategory: (categoryId) =>
      txs
        .filter((t) => t.type === "expense" && t.categoryId === categoryId)
        .reduce((s, t) => s + t.amount, 0),
    workspaceName: workspace?.name,
  });
  const firstName = user?.displayName?.split(/\s+/)[0] || "tú";
  const chartYears = (() => {
    const nowY = new Date().getFullYear();
    const years = new Set<number>([nowY, chartAnchor.getFullYear()]);
    for (const t of allWsTxs) {
      const y = Number(t.date.slice(0, 4));
      if (Number.isFinite(y) && y >= 2000) years.add(y);
    }
    return [...years].sort((a, b) => b - a);
  })();

  const categoryPreview =
    previewCategoryId != null
      ? (byCategory.find((c) => c.id === previewCategoryId) ?? null)
      : null;

  function openCategoryPreview(id: string) {
    setPreviewCategoryId(id);
  }

  function dismissCategoryPreview() {
    setPreviewCategoryId(null);
  }

  function onGastosCardClick(event: React.MouseEvent<HTMLElement>) {
    const target = event.target as HTMLElement;
    if (
      target.closest("[data-category-trigger]") ||
      target.closest("[data-category-preview]") ||
      target.closest("[data-chart-controls]") ||
      target.closest(".recharts-pie-sector")
    ) {
      return;
    }
    dismissCategoryPreview();
  }

  function goToCategory(id: string) {
    setPreviewCategoryId(null);
    router.push(`/transactions?category=${encodeURIComponent(id)}`);
  }

  const greeting = (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Hola, {firstName} <span aria-hidden>👋</span>
        </h1>
        <select
          className="mt-1 block w-[min(100%,12rem)] max-w-full border-0 bg-transparent p-0 text-sm font-semibold text-accent outline-none md:hidden"
          value={workspace?.id ?? ""}
          onChange={(e) => setActiveWorkspace(e.target.value)}
          aria-label="Espacio"
        >
          {myWorkspaces.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <p className="muted mt-1 hidden text-sm font-semibold capitalize md:block">
          {workspace?.name} · {periodSubtitle}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <RemindersBellButton className="grid rounded-full border border-border p-2 muted hover:text-fg" />
        <Link href="/settings" className="md:hidden" aria-label="Perfil">
          <UserAvatar src={user?.avatarData} name={user?.displayName} size={44} />
        </Link>
      </div>
    </div>
  );

  const periodRow = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-1">
        <button
          type="button"
          className="rounded-full p-1 muted hover:text-fg"
          aria-label="Periodo anterior"
          onClick={() => shiftActivePeriod(-1)}
        >
          <ChevronLeft size={18} />
        </button>
        <p className="min-w-[9rem] text-center text-sm font-semibold capitalize">{periodTitle}</p>
        <button
          type="button"
          className="rounded-full p-1 muted hover:text-fg"
          aria-label="Periodo siguiente"
          onClick={() => shiftActivePeriod(1)}
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );

  const periodSummary = (
    <section className="grid grid-cols-2 gap-2">
      <div className="card px-3 py-2.5">
        <p className="muted text-[11px]">Ingresos del periodo</p>
        <p className="text-sm font-bold text-income">{formatMoney(income, currency)}</p>
      </div>
      {isPersonal ? (
        <>
          <div className="card px-3 py-2.5">
            <p className="muted text-[11px]">Gasto personal</p>
            <p className="text-sm font-bold text-expense">
              {formatMoney(expensePersonal, currency)}
            </p>
          </div>
          <div className="card px-3 py-2.5">
            <p className="muted text-[11px]">Gasto otros espacios</p>
            <p className="text-sm font-bold text-expense">
              {formatMoney(expenseOtherSpaces, currency)}
            </p>
          </div>
          <div className="card px-3 py-2.5">
            <p className="muted text-[11px]">Gasto total</p>
            <p className="text-sm font-bold text-expense">{formatMoney(expense, currency)}</p>
            {expenseDelta !== null && (
              <p
                className={`mt-0.5 text-[11px] font-semibold ${
                  expenseDelta > 0 ? "text-expense" : "text-income"
                }`}
              >
                {expenseDelta > 0 ? "+" : ""}
                {expenseDelta}% vs. periodo anterior
              </p>
            )}
          </div>
        </>
      ) : (
        <div className="card px-3 py-2.5">
          <p className="muted text-[11px]">Gastos del periodo</p>
          <p className="text-sm font-bold text-expense">{formatMoney(expense, currency)}</p>
          {expenseDelta !== null && (
            <p
              className={`mt-0.5 text-[11px] font-semibold ${
                expenseDelta > 0 ? "text-expense" : "text-income"
              }`}
            >
              {expenseDelta > 0 ? "+" : ""}
              {expenseDelta}% vs. periodo anterior
            </p>
          )}
        </div>
      )}
      {debtPayment > 0 && (
        <>
          <Link href="/transactions" className="card px-3 py-2.5">
            <p className="muted text-[11px]">Pagos de deuda</p>
            <p className="text-sm font-bold text-expense">{formatMoney(debtPayment, currency)}</p>
          </Link>
          <div className="card px-3 py-2.5">
            <p className="muted text-[11px]">Salidas (gastos + deudas)</p>
            <p className="text-sm font-bold tabular-nums">{formatMoney(outflow, currency)}</p>
          </div>
        </>
      )}
    </section>
  );

  const gastosCard = (
    <section
      ref={gastosCardRef}
      className="card p-4 sm:p-5"
      onClick={onGastosCardClick}
    >
      <div data-chart-controls="" className="mb-3 flex justify-center">
        <div className="inline-flex rounded-full border border-border bg-[color-mix(in_oklab,var(--border)_28%,transparent)] p-0.5">
          {CHART_SPANS.map((item) => (
            <button
              key={item.value}
              type="button"
              className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                periodMode !== "custom" && chartSpan === item.value
                  ? "bg-accent text-white"
                  : "muted hover:text-fg"
              }`}
              onClick={() => setChartSpan(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{chartSpanTitle(chartSpan)}</h2>
        <Link href="/transactions" className="shrink-0 text-xs font-bold text-accent">
          Ver todos
        </Link>
      </div>
      <div data-chart-controls="" className="mb-3">
        {periodMode === "custom" && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2">
            <p className="muted min-w-0 text-xs capitalize">{periodLabelText}</p>
            <button
              type="button"
              className="shrink-0 text-xs font-bold text-accent"
              onClick={() => setChartSpan("month")}
            >
              Ver por mes
            </button>
          </div>
        )}
        {chartSpan === "week" && (
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              className="rounded-full p-1 muted hover:text-fg"
              aria-label="Semana anterior"
              onClick={() => shiftActivePeriod(-1)}
            >
              <ChevronLeft size={18} />
            </button>
            <p className="min-w-0 text-center text-xs font-semibold capitalize">
              {chartRangeCaption("week", activeRange)}
            </p>
            <button
              type="button"
              className="rounded-full p-1 muted hover:text-fg"
              aria-label="Semana siguiente"
              onClick={() => shiftActivePeriod(1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
        {chartSpan === "month" && (
          <div className="grid grid-cols-2 gap-2">
            <select
              className="select py-1.5 text-xs capitalize"
              value={chartAnchor.getMonth()}
              aria-label="Mes"
              onChange={(e) => setChartMonth(Number(e.target.value))}
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
            <select
              className="select py-1.5 text-xs"
              value={chartAnchor.getFullYear()}
              aria-label="Año del mes"
              onChange={(e) => setChartYear(Number(e.target.value))}
            >
              {chartYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        )}
        {chartSpan === "year" && (
          <select
            className="select py-1.5 text-xs"
            value={chartAnchor.getFullYear()}
            aria-label="Año"
            onChange={(e) => setChartYear(Number(e.target.value))}
          >
            {chartYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        )}
      </div>
      {byCategory.length === 0 ? (
        <p className="muted text-sm">
          {debtPayment > 0
            ? "No hay gastos por categoría en este periodo. Los pagos de deuda están abajo."
            : "Aún no hay gastos en este periodo."}
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-[minmax(0,180px)_1fr] sm:items-center">
          <div className="relative mx-auto h-44 w-full max-w-[200px]">
            {categoryPreview && (
              <div
                data-category-preview=""
                className="absolute inset-x-0 top-0 z-10 mx-auto flex w-max max-w-[calc(100%-0.5rem)] items-center gap-1.5 rounded-md border border-border bg-bg-elevated px-2 py-1 text-[11px] shadow-sm"
              >
                <span className="max-w-[7.5rem] truncate font-semibold" style={{ color: categoryPreview.color }}>
                  {categoryPreview.name}
                </span>
                <span className="font-bold tabular-nums">
                  {formatMoney(categoryPreview.value, currency)}
                </span>
                <button
                  type="button"
                  className="shrink-0 font-bold text-accent"
                  onClick={() => goToCategory(categoryPreview.id)}
                >
                  Ver
                </button>
              </div>
            )}
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={byCategory}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={2}
                  cursor="pointer"
                  onClick={(_, index) => {
                    const item = byCategory[index];
                    if (item) openCategoryPreview(item.id);
                  }}
                >
                  {byCategory.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={entry.color}
                      cursor="pointer"
                      data-category-trigger=""
                      onClick={() => openCategoryPreview(entry.id)}
                    />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <p className="pointer-events-none absolute inset-0 grid place-content-center text-center">
              <span className="text-[10px] font-semibold uppercase tracking-wide muted">
                {isPersonal ? "Personal" : "Gastos"}
              </span>
              <span className="text-xs font-bold">
                {formatMoney(expensePersonal, currency)}
              </span>
            </p>
          </div>
          <ul className="grid grid-cols-1 gap-0.5">
            {byCategory.slice(0, 8).map((c) => {
              const selected = previewCategoryId === c.id;
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    data-category-trigger=""
                    className={`flex w-full items-center gap-1.5 rounded-lg px-1.5 py-1 text-left text-[11px] leading-tight transition ${
                      selected
                        ? "bg-[color-mix(in_oklab,var(--accent)_10%,transparent)] ring-1 ring-[color-mix(in_oklab,var(--accent)_25%,var(--border))]"
                        : "hover:bg-[color-mix(in_oklab,var(--border)_35%,transparent)]"
                    }`}
                    onClick={() => openCategoryPreview(c.id)}
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: c.color }}
                    />
                    <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                    <span className="w-7 shrink-0 text-right muted tabular-nums">
                      {Math.round((c.value / totalCat) * 100)}%
                    </span>
                    <span className="shrink-0 tabular-nums font-semibold">
                      {formatMoney(c.value, currency)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {byCategory.length > 8 && (
        <p className="muted mt-1.5 text-[10px]">
          +{byCategory.length - 8} categorías más · toca el gráfico para ver detalle
        </p>
      )}
      {isPersonal && expenseOtherSpaces > 0 && (
        <p className="muted mt-2 text-xs">
          Otros espacios {formatMoney(expenseOtherSpaces, currency)}
          {" · "}
          Total {formatMoney(expense, currency)}
        </p>
      )}
      {debtPayment > 0 && (
        <p className="muted mt-2 text-xs">
          Pagos de deuda {formatMoney(debtPayment, currency)}
          {" · "}
          Salidas {formatMoney(outflow, currency)}
        </p>
      )}
    </section>
  );

  const insightsCard = (
    <section className="card p-4">
      <p className="mb-3 text-sm font-bold">Insights</p>
      <ul className="space-y-3">
        {tips.slice(0, 3).map((tip) => (
          <li key={tip.id} className="flex items-start gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[color-mix(in_oklab,var(--accent)_12%,transparent)] text-accent">
              <Lightbulb size={15} />
            </span>
            <div>
              <p className="text-sm font-semibold">{tip.title}</p>
              <p className="muted mt-0.5 text-xs leading-relaxed">{tip.body}</p>
            </div>
          </li>
        ))}
      </ul>
      <Link href="/consejos" className="mt-3 inline-block text-xs font-bold text-accent">
        Ver análisis →
      </Link>
    </section>
  );

  const pocketsCard = budgets.length > 0 && (
    <section className="card p-4">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-lg font-bold">Bolsillos</h2>
        <Link href="/budgets" className="text-xs font-bold text-accent">
          Ver
        </Link>
      </div>
      <p className="muted mb-3 text-xs">
        Total {formatMoney(pocketTotal, currency)} · {budgets.length} bolsillos
      </p>
      <div className="space-y-3">
        {budgets.slice(0, 5).map((b) => {
          const cat = workspaceCategories().find((c) => c.id === b.categoryId);
          const spent = spentInCategory(b.categoryId, year, month);
          const pct = Math.min(100, Math.round((spent / b.limitAmount) * 100));
          const over = spent >= b.limitAmount;
          return (
            <div key={b.id} className="flex items-center gap-2.5">
              <CategoryIcon icon={cat?.icon} color={cat?.color} size={16} />
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex justify-between gap-2 text-sm">
                  <span className="truncate font-medium">{cat?.name ?? "Categoría"}</span>
                  <span className={over ? "text-danger" : "muted"}>
                    {formatMoney(spent, currency)} / {formatMoney(b.limitAmount, currency)}
                  </span>
                </div>
                <div className="progress h-2">
                  <span
                    style={{
                      width: `${pct}%`,
                      background: over
                        ? "var(--danger)"
                        : pct >= 80
                          ? "var(--warning)"
                          : "var(--accent)",
                    }}
                  />
                </div>
              </div>
              <span className="w-8 text-right text-[11px] font-semibold muted">{pct}%</span>
            </div>
          );
        })}
      </div>
    </section>
  );

  return (
    <div className="min-w-0 space-y-4">
      {greeting}
      {periodRow}

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(16rem,1fr)]">
        <div className="min-w-0 space-y-4">
          {periodSummary}
          {gastosCard}
        </div>
        <div className="min-w-0 space-y-4">
          {insightsCard}
          {pocketsCard}
        </div>
      </div>
    </div>
  );
}
