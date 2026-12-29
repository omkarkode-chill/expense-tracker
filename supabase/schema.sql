-- Personal Expense Tracker — Supabase Schema & Row Level Security
-- Paste and run this entire script once in your Supabase Dashboard -> SQL Editor.

create extension if not exists pgcrypto;

-- 1. Expenses table
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  category text not null check (char_length(trim(category)) > 0),
  note text not null default '',
  spending_type text not null default 'need' check (spending_type in ('need', 'want')),
  expense_date date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Safe migration for existing databases created before Needs vs Wants
alter table public.expenses
  add column if not exists spending_type text not null default 'need';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'expenses_spending_type_check'
      and conrelid = 'public.expenses'::regclass
  ) then
    alter table public.expenses
      add constraint expenses_spending_type_check check (spending_type in ('need', 'want'));
  end if;
end
$$;

-- 2. Helpful indexes for fast monthly queries and user scoping
create index if not exists idx_expenses_user_date
  on public.expenses (user_id, expense_date desc, created_at desc);

create index if not exists idx_expenses_user_category
  on public.expenses (user_id, category);

create index if not exists idx_expenses_user_spending_type
  on public.expenses (user_id, spending_type);

-- 3. Auto-update updated_at on row modification
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_expenses_updated_at on public.expenses;
create trigger trg_expenses_updated_at
  before update on public.expenses
  for each row
  execute function public.set_updated_at();

-- 4. Lock down access strictly to the row owner via Row Level Security (RLS)
alter table public.expenses enable row level security;

-- Drop existing policies if re-running this script
drop policy if exists "Users can view their own expenses" on public.expenses;
drop policy if exists "Users can insert their own expenses" on public.expenses;
drop policy if exists "Users can update their own expenses" on public.expenses;
drop policy if exists "Users can delete their own expenses" on public.expenses;

create policy "Users can view their own expenses"
  on public.expenses
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own expenses"
  on public.expenses
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own expenses"
  on public.expenses
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own expenses"
  on public.expenses
  for delete
  to authenticated
  using (auth.uid() = user_id);
