import type { Category, Transaction } from "./types";

export const OPENING_BALANCE_NOTE = "Saldo inicial";

export function isOpeningBalanceTx(
  t: Pick<Transaction, "type" | "note"> | { type?: string; note?: string },
): boolean {
  return t.type === "income" && (t.note?.trim() ?? "") === OPENING_BALANCE_NOTE;
}

export function openingIncomeCategoryId(
  categories: Category[],
  workspaceId: string,
): string | undefined {
  const income = categories.filter(
    (c) => c.workspaceId === workspaceId && c.kind === "income" && !c.isArchived,
  );
  return income.find((c) => c.name === "Otros ingresos")?.id ?? income[0]?.id;
}

export function findOpeningBalanceTx(
  transactions: Transaction[],
  accountId: string,
): Transaction | undefined {
  return transactions.find(
    (t) => t.accountId === accountId && isOpeningBalanceTx(t),
  );
}
