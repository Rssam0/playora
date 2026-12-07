-- generic game dispatch: a game exists when init_<game> exists
create or replace function public.init_xo(p_host uuid, p_guest uuid, p_first uuid) returns jsonb language sql as $$
  select jsonb_build_object('board', jsonb_build_array('','','','','','','','',''),
    'marks', jsonb_build_object(p_host::text, case when p_first = p_host then 'X' else 'O' end,
                                p_guest::text, case when p_first = p_host then 'O' else 'X' end), 'line', null) $$;
create or replace function public.init_c4(p_host uuid, p_guest uuid, p_first uuid) returns jsonb language sql as $$
  select jsonb_build_object('board', (select jsonb_agg(0) from generate_series(1,42)),
    'marks', jsonb_build_object(p_host::text, case when p_first = p_host then 1 else 2 end,
                                p_guest::text, case when p_first = p_host then 2 else 1 end), 'line', null, 'last', null) $$;
create or replace function public.init_rps(p_host uuid, p_guest uuid, p_first uuid) returns jsonb language sql as $$
  select jsonb_build_object('round', 1, 'target', 3, 'chosen', '{}'::jsonb, 'last', null,
    'scores', jsonb_build_object(p_host::text, 0, p_guest::text, 0)) $$;
create or replace function public.init_sos(p_host uuid, p_guest uuid, p_first uuid) returns jsonb language sql as $$
  select jsonb_build_object('size', 6, 'board', (select jsonb_agg(''::text) from generate_series(1,36)),
    'scores', jsonb_build_object(p_host::text, 0, p_guest::text, 0), 'lines', '[]'::jsonb, 'last', null) $$;
create or replace function public.init_nim(p_host uuid, p_guest uuid, p_first uuid) returns jsonb language sql as $$
  select jsonb_build_object('heaps', jsonb_build_array(1,3,5,7), 'last', null) $$;

create or replace function public.game_ok(p_game text) returns boolean language sql stable as $$
  select p_game ~ '^[a-z0-9]{2,8}$' and p_game <> 'state' and exists (select 1 from pg_proc where proname = 'init_' || p_game and pronamespace = 'public'::regnamespace) $$;

create or replace function public.init_state(p_game text, p_host uuid, p_guest uuid, p_first uuid) returns jsonb
language plpgsql as $$
declare s jsonb;
begin
  if not game_ok(p_game) then raise exception 'unknown_game'; end if;
  execute format('select public.%I($1,$2,$3)', 'init_' || p_game) into s using p_host, p_guest, p_first;
  return s;
end $$;

create or replace function public.create_room(p_game text) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare me profiles; r rooms;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into me from profiles where id = auth.uid();
  if not found then raise exception 'no_profile'; end if;
  if not game_ok(p_game) then raise exception 'unknown_game'; end if;
  if (select count(*) from rooms where host = auth.uid() and status <> 'finished' and updated_at > now() - interval '1 hour') >= 3 then
    raise exception 'too_many_rooms';
  end if;
  insert into rooms(code, game, host, host_name, state) values (gen_room_code(), p_game, auth.uid(), me.display_name, '{}'::jsonb) returning * into r;
  return r;
end $$;

create or replace function public.quick_match(p_game text) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not game_ok(p_game) then raise exception 'unknown_game'; end if;
  select * into r from rooms
   where quick and status = 'waiting' and game = p_game and host <> auth.uid()
     and updated_at > now() - interval '2 minutes'
   order by created_at limit 1 for update skip locked;
  if found then return public.join_room(r.code); end if;
  select * into r from rooms where quick and status = 'waiting' and game = p_game and host = auth.uid()
     and updated_at > now() - interval '2 minutes' limit 1;
  if found then
    update rooms set updated_at = now() where id = r.id returning * into r;
    return r;
  end if;
  r := public.create_room(p_game);
  update rooms set quick = true where id = r.id returning * into r;
  return r;
end $$;

-- SOS 6x6
create or replace function public.sos_count(b jsonb, p int, l text, n int) returns jsonb
language plpgsql immutable as $$
declare r int := p / n; c int := p % n; d int; dr int[] := array[-1,-1,-1,0,0,1,1,1]; dc int[] := array[-1,0,1,-1,1,-1,0,1];
  r1 int; c1 int; r2 int; c2 int; res jsonb := '[]'::jsonb;
begin
  for d in 1..8 loop
    if l = 'O' then
      if d > 4 then continue; end if;  -- one of each opposite pair
      r1 := r - dr[d]; c1 := c - dc[d]; r2 := r + dr[d]; c2 := c + dc[d];
      if r1 between 0 and n-1 and c1 between 0 and n-1 and r2 between 0 and n-1 and c2 between 0 and n-1
         and b->>(r1*n+c1) = 'S' and b->>(r2*n+c2) = 'S' then
        res := res || jsonb_build_array(jsonb_build_array(r1*n+c1, p, r2*n+c2));
      end if;
    else
      r1 := r + dr[d]; c1 := c + dc[d]; r2 := r + 2*dr[d]; c2 := c + 2*dc[d];
      if r2 between 0 and n-1 and c2 between 0 and n-1 and b->>(r1*n+c1) = 'O' and b->>(r2*n+c2) = 'S' then
        res := res || jsonb_build_array(jsonb_build_array(p, r1*n+c1, r2*n+c2));
      end if;
    end if;
  end loop;
  return res;
end $$;

create or replace function public.sos_move(p_room uuid, p_cell int, p_letter text) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; b jsonb; found_l jsonb; k int; other uuid; sc jsonb; pts int; is_full boolean; ln jsonb; w uuid; hs int; gs int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'sos' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.turn <> auth.uid() then raise exception 'not_your_turn'; end if;
  if p_letter not in ('S','O') or p_cell is null or p_cell < 0 or p_cell > 35 then raise exception 'bad_move'; end if;
  b := r.state->'board';
  if b->>p_cell <> '' then raise exception 'cell_taken'; end if;
  b := jsonb_set(b, array[p_cell::text], to_jsonb(p_letter));
  found_l := sos_count(b, p_cell, p_letter, 6);
  pts := jsonb_array_length(found_l);
  other := case when r.host = auth.uid() then r.guest else r.host end;
  sc := r.state->'scores';
  if pts > 0 then
    sc := jsonb_set(sc, array[auth.uid()::text], to_jsonb((sc->>(auth.uid()::text))::int + pts));
    ln := r.state->'lines';
    for k in 0..pts-1 loop
      ln := ln || jsonb_build_array(jsonb_build_object('c', found_l->k, 'by', auth.uid()));
    end loop;
  else ln := r.state->'lines'; end if;
  select not exists (select 1 from jsonb_array_elements_text(b) e where e = '') into is_full;
  if is_full then
    hs := (sc->>(r.host::text))::int; gs := (sc->>(r.guest::text))::int;
    w := case when hs > gs then r.host when gs > hs then r.guest else null end;
    update rooms set state = r.state || jsonb_build_object('board', b, 'scores', sc, 'lines', ln, 'last', jsonb_build_object('cell', p_cell, 'letter', p_letter)),
      status='finished', winner=w, result=case when w is null then 'draw' else 'win' end, turn=null, version=version+1, updated_at=now()
      where id=r.id returning * into r;
  else
    update rooms set state = r.state || jsonb_build_object('board', b, 'scores', sc, 'lines', ln, 'last', jsonb_build_object('cell', p_cell, 'letter', p_letter)),
      turn = case when pts > 0 then auth.uid() else other end, version=version+1, updated_at=now()
      where id=r.id returning * into r;
  end if;
  return r;
end $$;

-- Nim: heaps 1,3,5,7. Whoever takes the last object wins.
create or replace function public.nim_move(p_room uuid, p_heap int, p_count int) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; h jsonb; cur int; other uuid; total int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'nim' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.turn <> auth.uid() then raise exception 'not_your_turn'; end if;
  h := r.state->'heaps';
  if p_heap is null or p_heap < 0 or p_heap >= jsonb_array_length(h) then raise exception 'bad_move'; end if;
  cur := (h->>p_heap)::int;
  if p_count is null or p_count < 1 or p_count > cur then raise exception 'bad_move'; end if;
  h := jsonb_set(h, array[p_heap::text], to_jsonb(cur - p_count));
  select coalesce(sum(e::int),0) into total from jsonb_array_elements_text(h) e;
  other := case when r.host = auth.uid() then r.guest else r.host end;
  if total = 0 then
    update rooms set state = jsonb_build_object('heaps', h, 'last', jsonb_build_object('heap', p_heap, 'count', p_count, 'by', auth.uid())),
      status='finished', winner=auth.uid(), result='win', turn=null, version=version+1, updated_at=now() where id=r.id returning * into r;
  else
    update rooms set state = jsonb_build_object('heaps', h, 'last', jsonb_build_object('heap', p_heap, 'count', p_count, 'by', auth.uid())),
      turn=other, version=version+1, updated_at=now() where id=r.id returning * into r;
  end if;
  return r;
end $$;
revoke execute on function public.sos_count(jsonb,int,text,int), public.init_xo(uuid,uuid,uuid), public.init_c4(uuid,uuid,uuid), public.init_rps(uuid,uuid,uuid), public.init_sos(uuid,uuid,uuid), public.init_nim(uuid,uuid,uuid), public.init_state(text,uuid,uuid,uuid) from anon, authenticated, public;
grant execute on function public.sos_move(uuid,int,text), public.nim_move(uuid,int,int) to authenticated;
