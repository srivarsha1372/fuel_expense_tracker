-- FuelLog initial schema.
--
-- Security model
--   * Every user-owned table has user_id (defaults to auth.uid()) and RLS enabled.
--   * Policies only grant the `authenticated` role access to rows where
--     user_id = auth.uid(); `anon` has no table privileges at all.
--   * Child tables reference motorcycles through a composite foreign key
--     (motorcycle_id, user_id) -> motorcycles(id, user_id), so a row can only
--     point at a motorcycle owned by the same user. This holds even if a policy
--     were later loosened.
--   * Money and measurements use numeric, never float.

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- motorcycles
-- ---------------------------------------------------------------------------

create table public.motorcycles (
  id                         uuid primary key default gen_random_uuid(),
  user_id                    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name                       text not null check (char_length(btrim(name)) between 1 and 40),
  make                       text not null check (char_length(btrim(make)) between 1 and 40),
  model                      text not null check (char_length(btrim(model)) between 1 and 60),
  year                       integer not null check (year between 1950 and 2100),
  registration_number        text not null check (char_length(btrim(registration_number)) between 2 and 20),
  fuel_tank_capacity_litres  numeric(5, 2) not null check (fuel_tank_capacity_litres > 0 and fuel_tank_capacity_litres <= 50),
  initial_odometer_km        numeric(8, 1) not null default 0 check (initial_odometer_km >= 0),
  colour                     text check (colour is null or char_length(colour) <= 40),
  purchase_date              date,
  is_primary                 boolean not null default false,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now(),
  -- Target of the composite ownership foreign keys below.
  constraint motorcycles_id_user_id_key unique (id, user_id)
);

comment on table public.motorcycles is 'Motorcycles owned by a user.';

create index motorcycles_user_id_idx on public.motorcycles (user_id);

-- At most one primary motorcycle per user.
create unique index motorcycles_one_primary_per_user
  on public.motorcycles (user_id) where is_primary;

-- The same registration cannot be added twice by one user (ignores spaces, dashes and case).
create unique index motorcycles_user_registration_key
  on public.motorcycles (user_id, (regexp_replace(upper(registration_number), '[^A-Z0-9]', '', 'g')));

create trigger motorcycles_set_updated_at
  before update on public.motorcycles
  for each row execute function public.set_updated_at();

-- Making a motorcycle primary demotes the user's previous primary in the same statement.
create or replace function public.motorcycles_single_primary()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.motorcycles
     set is_primary = false
   where user_id = new.user_id
     and id <> new.id
     and is_primary;
  return new;
end;
$$;

create trigger motorcycles_single_primary
  before insert or update of is_primary on public.motorcycles
  for each row when (new.is_primary)
  execute function public.motorcycles_single_primary();

-- Deleting the primary motorcycle promotes the most recently added remaining one.
create or replace function public.motorcycles_promote_after_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.is_primary then
    update public.motorcycles
       set is_primary = true
     where id = (
       select id from public.motorcycles
        where user_id = old.user_id
        order by created_at desc
        limit 1
     );
  end if;
  return null;
end;
$$;

create trigger motorcycles_promote_after_delete
  after delete on public.motorcycles
  for each row execute function public.motorcycles_promote_after_delete();

-- ---------------------------------------------------------------------------
-- fuel_entries
-- ---------------------------------------------------------------------------

create table public.fuel_entries (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null default auth.uid() references auth.users (id) on delete cascade,
  motorcycle_id         uuid not null,
  filled_on             date not null,
  odometer_km           numeric(8, 1) not null check (odometer_km >= 0),
  quantity_litres       numeric(7, 3) not null check (quantity_litres > 0 and quantity_litres <= 100),
  price_per_litre       numeric(7, 2) not null check (price_per_litre > 0 and price_per_litre < 1000),
  -- Business rule: total_amount = fuel_quantity * price_per_litre (rounded to paise).
  total_amount          numeric(12, 2) generated always as (round(quantity_litres * price_per_litre, 2)) stored,
  is_full_tank          boolean not null default true,
  missed_previous_fill  boolean not null default false,
  fuel_type             text not null default 'petrol' check (fuel_type in ('petrol', 'premium_petrol')),
  station               text check (station is null or char_length(station) <= 80),
  notes                 text check (notes is null or char_length(notes) <= 500),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint fuel_entries_motorcycle_owner_fkey
    foreign key (motorcycle_id, user_id) references public.motorcycles (id, user_id) on delete cascade,
  -- Two fill-ups on one motorcycle cannot share an odometer reading (duplicate guard).
  constraint fuel_entries_motorcycle_odometer_key unique (motorcycle_id, odometer_km)
);

create index fuel_entries_user_id_idx on public.fuel_entries (user_id);
create index fuel_entries_motorcycle_date_idx on public.fuel_entries (motorcycle_id, filled_on desc);

create trigger fuel_entries_set_updated_at
  before update on public.fuel_entries
  for each row execute function public.set_updated_at();

-- Odometer readings must not go backwards relative to the fill-up dates.
-- Runs as the invoking user, so it only ever sees that user's rows.
create or replace function public.fuel_entries_check_odometer_order()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  conflict record;
begin
  select filled_on, odometer_km
    into conflict
    from public.fuel_entries
   where motorcycle_id = new.motorcycle_id
     and id <> new.id
     and (
       (filled_on < new.filled_on and odometer_km > new.odometer_km) or
       (filled_on > new.filled_on and odometer_km < new.odometer_km)
     )
   limit 1;

  if found then
    raise exception 'Odometer % km conflicts with the fill-up on % at % km', new.odometer_km, conflict.filled_on, conflict.odometer_km
      using errcode = 'P0001', hint = 'odometer_order';
  end if;
  return new;
end;
$$;

create trigger fuel_entries_check_odometer_order
  before insert or update of filled_on, odometer_km, motorcycle_id on public.fuel_entries
  for each row execute function public.fuel_entries_check_odometer_order();

-- ---------------------------------------------------------------------------
-- expenses
-- ---------------------------------------------------------------------------

create table public.expenses (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  motorcycle_id  uuid not null,
  spent_on       date not null,
  category       text not null check (category in (
                   'service', 'repair', 'parts', 'tyres', 'insurance', 'registration',
                   'accessories', 'parking_toll', 'washing', 'other')),
  title          text not null check (char_length(btrim(title)) between 1 and 80),
  amount         numeric(12, 2) not null check (amount > 0),
  odometer_km    numeric(8, 1) check (odometer_km is null or odometer_km >= 0),
  vendor         text check (vendor is null or char_length(vendor) <= 80),
  notes          text check (notes is null or char_length(notes) <= 500),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint expenses_motorcycle_owner_fkey
    foreign key (motorcycle_id, user_id) references public.motorcycles (id, user_id) on delete cascade
);

create index expenses_user_id_idx on public.expenses (user_id);
create index expenses_motorcycle_date_idx on public.expenses (motorcycle_id, spent_on desc);

create trigger expenses_set_updated_at
  before update on public.expenses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- maintenance_reminders
-- ---------------------------------------------------------------------------

create table public.maintenance_reminders (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null default auth.uid() references auth.users (id) on delete cascade,
  motorcycle_id           uuid not null,
  title                   text not null check (char_length(btrim(title)) between 1 and 60),
  interval_km             numeric(8, 1) check (interval_km is null or interval_km > 0),
  interval_months         integer check (interval_months is null or interval_months between 1 and 120),
  last_done_on            date not null,
  last_done_odometer_km   numeric(8, 1) not null check (last_done_odometer_km >= 0),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint maintenance_reminders_has_interval check (interval_km is not null or interval_months is not null),
  constraint maintenance_reminders_motorcycle_owner_fkey
    foreign key (motorcycle_id, user_id) references public.motorcycles (id, user_id) on delete cascade
);

create index maintenance_reminders_user_id_idx on public.maintenance_reminders (user_id);
create index maintenance_reminders_motorcycle_idx on public.maintenance_reminders (motorcycle_id);

create trigger maintenance_reminders_set_updated_at
  before update on public.maintenance_reminders
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['motorcycles', 'fuel_entries', 'expenses', 'maintenance_reminders'] loop
    execute format('alter table public.%I enable row level security', t);

    -- Least privilege: anonymous clients get nothing; signed-in users get CRUD gated by policies.
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);

    execute format($p$create policy "%1$s: owner can select" on public.%1$I
      for select to authenticated using (user_id = (select auth.uid()))$p$, t);
    execute format($p$create policy "%1$s: owner can insert" on public.%1$I
      for insert to authenticated with check (user_id = (select auth.uid()))$p$, t);
    execute format($p$create policy "%1$s: owner can update" on public.%1$I
      for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))$p$, t);
    execute format($p$create policy "%1$s: owner can delete" on public.%1$I
      for delete to authenticated using (user_id = (select auth.uid()))$p$, t);
  end loop;
end;
$$;

-- Trigger helpers are not callable as RPCs.
revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.motorcycles_single_primary() from public, anon, authenticated;
revoke execute on function public.motorcycles_promote_after_delete() from public, anon, authenticated;
revoke execute on function public.fuel_entries_check_odometer_order() from public, anon, authenticated;
