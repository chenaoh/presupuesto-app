-- Día del mes para avisar en movimientos recurrentes (1–31)
alter table public.transactions
  add column if not exists remind_day smallint
  check (remind_day is null or (remind_day >= 1 and remind_day <= 31));
