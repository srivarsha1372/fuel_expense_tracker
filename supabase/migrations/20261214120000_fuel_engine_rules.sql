-- Phase 3: fuel tracking engine rules.
--
--   1. A fill-up's odometer can't be below the motorcycle's initial odometer.
--   2. A motorcycle's initial odometer can't be raised above an existing fill-up.
--   3. Deleting a fill-up flagged "missed a fill-up before this" moves the flag
--      to the next fill-up, so mileage is never computed across unlogged fuel.
--
-- All functions run as the invoking user (security invoker), so RLS limits
-- them to that user's own rows.

-- ---------------------------------------------------------------------------
-- 1. Odometer order + initial odometer (replaces the Phase 2 function)
-- ---------------------------------------------------------------------------

create or replace function public.fuel_entries_check_odometer_order()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  conflict record;
  initial_km numeric;
begin
  select m.initial_odometer_km
    into initial_km
    from public.motorcycles m
   where m.id = new.motorcycle_id;

  -- A missing motorcycle is reported by the foreign key, not here.
  if found and new.odometer_km < initial_km then
    raise exception 'Odometer % km is below the motorcycle''s initial odometer % km', new.odometer_km, initial_km
      using errcode = 'P0001', hint = 'odometer_below_initial';
  end if;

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

-- ---------------------------------------------------------------------------
-- 2. Initial odometer can't overtake existing fill-ups
-- ---------------------------------------------------------------------------

create or replace function public.motorcycles_check_initial_odometer()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.fuel_entries f
     where f.motorcycle_id = new.id
       and f.odometer_km < new.initial_odometer_km
  ) then
    raise exception 'Initial odometer % km is above an existing fill-up', new.initial_odometer_km
      using errcode = 'P0001', hint = 'initial_odometer_above_fill';
  end if;
  return new;
end;
$$;

create trigger motorcycles_check_initial_odometer
  before update of initial_odometer_km on public.motorcycles
  for each row
  when (new.initial_odometer_km > old.initial_odometer_km)
  execute function public.motorcycles_check_initial_odometer();

-- ---------------------------------------------------------------------------
-- 3. Keep the "missed fill-up" gap when its entry is deleted
-- ---------------------------------------------------------------------------

-- AFTER (not BEFORE) so that cascading deletes of a whole motorcycle are
-- unaffected: by the time this runs, the sibling rows are already gone.
create or replace function public.fuel_entries_carry_gap_on_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.missed_previous_fill then
    update public.fuel_entries
       set missed_previous_fill = true
     where id = (
       select id from public.fuel_entries
        where motorcycle_id = old.motorcycle_id
          and odometer_km > old.odometer_km
        order by odometer_km
        limit 1
     )
       and not missed_previous_fill;
  end if;
  return null;
end;
$$;

create trigger fuel_entries_carry_gap_on_delete
  after delete on public.fuel_entries
  for each row execute function public.fuel_entries_carry_gap_on_delete();

-- Trigger helpers are not callable as RPCs.
revoke execute on function public.motorcycles_check_initial_odometer() from public, anon, authenticated;
revoke execute on function public.fuel_entries_carry_gap_on_delete() from public, anon, authenticated;
