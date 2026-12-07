-- Battleship (bs): 8x8, fleet 4,3,3,2. Ship positions live in bs_secrets, never readable by clients.
create table if not exists public.bs_secrets (room uuid not null references public.rooms(id) on delete cascade, player uuid not null, ships jsonb not null, primary key (room, player));
alter table public.bs_secrets enable row level security;
revoke all on public.bs_secrets from anon, authenticated;

create or replace function public.init_bs(p_host uuid, p_guest uuid, p_first uuid) returns jsonb language sql as $$
  select jsonb_build_object('phase','place','placed',jsonb_build_object(p_host::text,false,p_guest::text,false),
    'shots',jsonb_build_object(p_host::text,'[]'::jsonb,p_guest::text,'[]'::jsonb),
    'sunk',jsonb_build_object(p_host::text,'[]'::jsonb,p_guest::text,'[]'::jsonb)) $$;

-- ships: jsonb array of arrays of cell indexes (0..63). Validates lengths, lines, no overlap.
create or replace function public.bs_valid(p_ships jsonb) returns boolean language plpgsql immutable as $$
declare s jsonb; lens int[] := '{}'; seen int[] := '{}'; n int; a int; b int; c int; k int; ok boolean; horiz boolean;
begin
  if jsonb_typeof(p_ships) <> 'array' or jsonb_array_length(p_ships) <> 4 then return false; end if;
  for s in select * from jsonb_array_elements(p_ships) loop
    if jsonb_typeof(s) <> 'array' then return false; end if;
    n := jsonb_array_length(s);
    if n < 2 or n > 4 then return false; end if;
    lens := lens || n;
    a := (s->>0)::int; b := (s->>1)::int;
    if a < 0 or a > 63 or b < 0 or b > 63 then return false; end if;
    horiz := (b = a + 1);
    if not horiz and b <> a + 8 then return false; end if;
    for k in 0..n-1 loop
      c := (s->>k)::int;
      if c < 0 or c > 63 then return false; end if;
      if horiz then
        if c <> a + k or (c / 8) <> (a / 8) then return false; end if;
      else
        if c <> a + 8 * k then return false; end if;
      end if;
      if c = any(seen) then return false; end if;
      seen := seen || c;
    end loop;
  end loop;
  select array_agg(x order by x) into lens from unnest(lens) x;
  return lens = array[2,3,3,4];
end $$;

create or replace function public.bs_place(p_room uuid, p_ships jsonb) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; cnt int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'bs' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.state->>'phase' <> 'place' then raise exception 'bad_phase'; end if;
  if not bs_valid(p_ships) then raise exception 'bad_move'; end if;
  insert into bs_secrets(room, player, ships) values (p_room, auth.uid(), p_ships) on conflict do nothing;
  if not found then raise exception 'already_set'; end if;
  r.state := jsonb_set(r.state, array['placed', auth.uid()::text], 'true'::jsonb);
  select count(*) into cnt from bs_secrets where room = p_room;
  if cnt >= 2 then r.state := jsonb_set(r.state, '{phase}', '"play"'); end if;
  update rooms set state = r.state, version = version + 1, updated_at = now() where id = r.id returning * into r;
  return r;
end $$;

create or replace function public.bs_mine(p_room uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c jsonb;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select ships into c from bs_secrets where room = p_room and player = auth.uid();
  return c;
end $$;

create or replace function public.bs_shoot(p_room uuid, p_cell int) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; opp uuid; os jsonb; hs jsonb; s jsonb; cells int[]; hit boolean := false; sunkship jsonb := null; allsunk boolean := true;
  mine jsonb; shots jsonb; shotcells int[]; hostsh jsonb; guestsh jsonb; ship_cells int[];
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'bs' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.state->>'phase' <> 'play' then raise exception 'bad_phase'; end if;
  if r.turn <> auth.uid() then raise exception 'not_your_turn'; end if;
  if p_cell is null or p_cell < 0 or p_cell > 63 then raise exception 'bad_move'; end if;
  opp := case when r.host = auth.uid() then r.guest else r.host end;
  shots := r.state->'shots'->(auth.uid()::text);
  select coalesce(array_agg((x->>0)::int), '{}') into shotcells from jsonb_array_elements(shots) x;
  if p_cell = any(shotcells) then raise exception 'bad_move'; end if;
  select ships into os from bs_secrets where room = p_room and player = opp;
  for s in select * from jsonb_array_elements(os) loop
    select array_agg(v::int) into ship_cells from jsonb_array_elements_text(s) v;
    if p_cell = any(ship_cells) then
      hit := true;
      if ship_cells <@ (shotcells || p_cell) then sunkship := s; end if;
    end if;
  end loop;
  shotcells := shotcells || p_cell;
  -- all opponent ships sunk?
  for s in select * from jsonb_array_elements(os) loop
    select array_agg(v::int) into ship_cells from jsonb_array_elements_text(s) v;
    if not (ship_cells <@ shotcells) then allsunk := false; end if;
  end loop;
  r.state := jsonb_set(r.state, array['shots', auth.uid()::text], shots || jsonb_build_array(jsonb_build_array(p_cell, case when hit then 1 else 0 end)));
  if sunkship is not null then
    r.state := jsonb_set(r.state, array['sunk', auth.uid()::text], (r.state->'sunk'->(auth.uid()::text)) || jsonb_build_array(sunkship));
  end if;
  r.state := r.state || jsonb_build_object('last', jsonb_build_object('by', auth.uid(), 'cell', p_cell, 'hit', hit, 'sunk', sunkship is not null));
  if allsunk then
    select ships into hs from bs_secrets where room = p_room and player = auth.uid();
    r.state := r.state || jsonb_build_object('phase','over','reveal', jsonb_build_object(opp::text, os, auth.uid()::text, hs));
    update rooms set state = r.state, status = 'finished', winner = auth.uid(), result = 'win', turn = null, version = version + 1, updated_at = now() where id = r.id returning * into r;
  else
    update rooms set state = r.state, turn = opp, version = version + 1, updated_at = now() where id = r.id returning * into r;
  end if;
  return r;
end $$;

revoke execute on function public.bs_valid(jsonb), public.init_bs(uuid,uuid,uuid) from anon, authenticated, public;
grant execute on function public.bs_place(uuid,jsonb), public.bs_mine(uuid), public.bs_shoot(uuid,int) to authenticated;
