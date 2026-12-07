create table if not exists public.room_secrets (
  room_id uuid not null references public.rooms(id) on delete cascade,
  uid uuid not null,
  round int not null,
  choice text not null,
  primary key (room_id, uid, round)
);
alter table public.room_secrets enable row level security;
revoke all on public.room_secrets from anon, authenticated;

create or replace function public.init_state(p_game text, p_host uuid, p_guest uuid, p_first uuid) returns jsonb
language plpgsql as $$
begin
  if p_game = 'xo' then
    return jsonb_build_object('board', jsonb_build_array('','','','','','','','',''),
      'marks', jsonb_build_object(p_host::text, case when p_first = p_host then 'X' else 'O' end,
                                  p_guest::text, case when p_first = p_host then 'O' else 'X' end), 'line', null);
  elsif p_game = 'c4' then
    return jsonb_build_object('board', (select jsonb_agg(0) from generate_series(1,42)),
      'marks', jsonb_build_object(p_host::text, case when p_first = p_host then 1 else 2 end,
                                  p_guest::text, case when p_first = p_host then 2 else 1 end), 'line', null, 'last', null);
  elsif p_game = 'rps' then
    return jsonb_build_object('round', 1, 'target', 3, 'chosen', '{}'::jsonb, 'last', null,
      'scores', jsonb_build_object(p_host::text, 0, p_guest::text, 0));
  end if;
  raise exception 'unknown_game';
end $$;

create or replace function public.create_room(p_game text) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare me profiles; r rooms;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into me from profiles where id = auth.uid();
  if not found then raise exception 'no_profile'; end if;
  if p_game not in ('xo','rps','c4') then raise exception 'unknown_game'; end if;
  if (select count(*) from rooms where host = auth.uid() and status <> 'finished' and updated_at > now() - interval '1 hour') >= 3 then
    raise exception 'too_many_rooms';
  end if;
  insert into rooms(code, game, host, host_name, state) values (gen_room_code(), p_game, auth.uid(), me.display_name, '{}'::jsonb) returning * into r;
  return r;
end $$;

create or replace function public.join_room(p_code text) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare me profiles; r rooms; first_turn uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into me from profiles where id = auth.uid();
  if not found then raise exception 'no_profile'; end if;
  select * into r from rooms where code = upper(btrim(p_code)) for update;
  if not found then raise exception 'room_not_found'; end if;
  if r.host = auth.uid() or r.guest = auth.uid() then return r; end if;
  if r.guest is not null or r.status <> 'waiting' then raise exception 'room_full'; end if;
  if r.updated_at < now() - interval '1 hour' then raise exception 'room_expired'; end if;
  first_turn := case when random() < 0.5 then r.host else auth.uid() end;
  update rooms set guest = auth.uid(), guest_name = me.display_name, status = 'playing',
    turn = case when r.game = 'rps' then null else first_turn end, version = version + 1, updated_at = now(),
    state = init_state(r.game, r.host, auth.uid(), first_turn)
  where id = r.id returning * into r;
  return r;
end $$;

create or replace function public.rematch(p_room uuid) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; first_turn uuid;
begin
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.status <> 'finished' or r.guest is null then raise exception 'not_finished'; end if;
  first_turn := case when random() < 0.5 then r.host else r.guest end;
  delete from room_secrets where room_id = r.id;
  update rooms set status='playing', winner=null, result=null, turn = case when r.game='rps' then null else first_turn end,
    version=version+1, updated_at=now(), state = init_state(r.game, r.host, r.guest, first_turn)
  where id = r.id returning * into r;
  return r;
end $$;

create or replace function public.c4_check(b jsonb, m int) returns int[]
language plpgsql immutable as $$
declare r int; c int; d int; k int; dr int[] := array[0,1,1,1]; dc int[] := array[1,0,1,-1]; ok boolean; res int[];
begin
  for r in 0..5 loop for c in 0..6 loop for d in 1..4 loop
    ok := true; res := '{}';
    for k in 0..3 loop
      if r + dr[d]*k > 5 or c + dc[d]*k < 0 or c + dc[d]*k > 6 or (b->>((r+dr[d]*k)*7 + c + dc[d]*k))::int <> m then ok := false; exit; end if;
      res := res || ((r+dr[d]*k)*7 + c + dc[d]*k);
    end loop;
    if ok then return res; end if;
  end loop; end loop; end loop;
  return null;
end $$;

create or replace function public.c4_move(p_room uuid, p_col int) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; b jsonb; m int; other uuid; row_i int := -1; i int; ln int[]; is_full boolean;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'c4' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.turn <> auth.uid() then raise exception 'not_your_turn'; end if;
  if p_col is null or p_col < 0 or p_col > 6 then raise exception 'bad_move'; end if;
  b := r.state->'board'; m := (r.state->'marks'->>(auth.uid()::text))::int;
  for i in reverse 5..0 loop
    if (b->>(i*7+p_col))::int = 0 then row_i := i; exit; end if;
  end loop;
  if row_i < 0 then raise exception 'column_full'; end if;
  b := jsonb_set(b, array[(row_i*7+p_col)::text], to_jsonb(m));
  other := case when r.host = auth.uid() then r.guest else r.host end;
  ln := c4_check(b, m);
  select not exists (select 1 from jsonb_array_elements_text(b) e where e = '0') into is_full;
  if ln is not null then
    update rooms set state = jsonb_set(jsonb_set(jsonb_set(r.state,'{board}',b),'{line}',to_jsonb(ln)),'{last}',to_jsonb(row_i*7+p_col)),
      status='finished', winner=auth.uid(), result='win', turn=null, version=version+1, updated_at=now() where id=r.id returning * into r;
  elsif is_full then
    update rooms set state = jsonb_set(jsonb_set(r.state,'{board}',b),'{last}',to_jsonb(row_i*7+p_col)), status='finished', result='draw', turn=null,
      version=version+1, updated_at=now() where id=r.id returning * into r;
  else
    update rooms set state = jsonb_set(jsonb_set(r.state,'{board}',b),'{last}',to_jsonb(row_i*7+p_col)), turn=other,
      version=version+1, updated_at=now() where id=r.id returning * into r;
  end if;
  return r;
end $$;

create or replace function public.rps_choose(p_room uuid, p_choice text) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; rnd int; n int; ca text; cb text; w uuid; sc jsonb; tgt int; other uuid; st jsonb;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_choice not in ('rock','paper','scissors') then raise exception 'bad_move'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'rps' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  rnd := (r.state->>'round')::int; tgt := (r.state->>'target')::int;
  if exists (select 1 from room_secrets where room_id = r.id and uid = auth.uid() and round = rnd) then raise exception 'already_chosen'; end if;
  insert into room_secrets(room_id, uid, round, choice) values (r.id, auth.uid(), rnd, p_choice);
  select count(*) into n from room_secrets where room_id = r.id and round = rnd;
  if n < 2 then
    update rooms set state = jsonb_set(r.state, '{chosen}', coalesce(r.state->'chosen','{}'::jsonb) || jsonb_build_object(auth.uid()::text, true)),
      version=version+1, updated_at=now() where id=r.id returning * into r;
    return r;
  end if;
  select choice into ca from room_secrets where room_id=r.id and round=rnd and uid=r.host;
  select choice into cb from room_secrets where room_id=r.id and round=rnd and uid=r.guest;
  w := case when ca = cb then null
            when (ca='rock' and cb='scissors') or (ca='scissors' and cb='paper') or (ca='paper' and cb='rock') then r.host
            else r.guest end;
  sc := r.state->'scores';
  if w is not null then sc := jsonb_set(sc, array[w::text], to_jsonb((sc->>(w::text))::int + 1)); end if;
  st := jsonb_set(jsonb_set(jsonb_set(jsonb_set(r.state,'{scores}',sc),'{round}',to_jsonb(rnd+1)),'{chosen}','{}'::jsonb),
        '{last}', jsonb_build_object('round', rnd, 'choices', jsonb_build_object(r.host::text, ca, r.guest::text, cb), 'winner', w));
  if w is not null and (sc->>(w::text))::int >= tgt then
    update rooms set state = st, status='finished', winner=w, result='win', version=version+1, updated_at=now() where id=r.id returning * into r;
  else
    update rooms set state = st, version=version+1, updated_at=now() where id=r.id returning * into r;
  end if;
  return r;
end $$;

revoke all on function public.init_state(text,uuid,uuid,uuid), public.c4_check(jsonb,int), public.c4_move(uuid,int), public.rps_choose(uuid,text) from public, anon, authenticated;
grant execute on function public.c4_move(uuid,int), public.rps_choose(uuid,text) to authenticated;
