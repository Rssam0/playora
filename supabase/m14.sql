-- Guess Who (gw): secrets live in gw_secrets, never readable by clients
create table if not exists public.gw_secrets (room uuid not null references public.rooms(id) on delete cascade, player uuid not null, ch int not null, primary key (room, player));
alter table public.gw_secrets enable row level security;
revoke all on public.gw_secrets from anon, authenticated;

create or replace function public.gw_chars() returns jsonb language sql immutable as $$
  select '[["m","black",0,0,1,"tan",1],["m","brown",1,0,0,"dark",0],["m","gray",0,1,1,"dark",1],["m","none",1,0,0,"tan",1],["m","black",0,1,0,"light",0],["m","red",0,0,1,"light",1],["m","brown",0,0,0,"dark",1],["m","none",0,1,1,"tan",0],["m","gray",1,0,1,"dark",0],["m","black",1,1,0,"tan",1],
  ["f","black",0,0,0,"dark",1],["f","brown",1,0,0,"tan",0],["f","red",0,1,0,"light",1],["f","black",1,0,0,"light",1],["f","gray",1,1,0,"tan",0],["f","brown",0,0,0,"light",1],["f","black",0,1,0,"dark",0],["f","red",1,0,0,"tan",1],["f","brown",0,1,0,"dark",1],["f","gray",0,0,0,"light",0]]'::jsonb $$;

create or replace function public.gw_ans(q int, ch int) returns boolean language plpgsql immutable as $$
declare c jsonb := gw_chars() -> ch;
begin
  return case q
    when 0 then c->>0 = 'm'
    when 1 then c->>1 = 'black' when 2 then c->>1 = 'brown' when 3 then c->>1 = 'red' when 4 then c->>1 = 'gray' when 5 then c->>1 = 'none'
    when 6 then c->>2 = '1' when 7 then c->>3 = '1' when 8 then c->>4 = '1'
    when 9 then c->>5 = 'dark' when 10 then c->>5 = 'light' when 11 then c->>6 = '1'
    else null end;
end $$;

create or replace function public.init_gw(p_host uuid, p_guest uuid, p_first uuid) returns jsonb language sql as $$
  select jsonb_build_object('phase', 'pick', 'picked', jsonb_build_object(p_host::text, false, p_guest::text, false), 'log', '[]'::jsonb) $$;

create or replace function public.gw_pick(p_room uuid, p_char int) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; cnt int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'gw' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.state->>'phase' <> 'pick' then raise exception 'bad_phase'; end if;
  if p_char is null or p_char < 0 or p_char > 19 then raise exception 'bad_move'; end if;
  insert into gw_secrets(room, player, ch) values (p_room, auth.uid(), p_char) on conflict do nothing;
  if not found then raise exception 'already_set'; end if;
  r.state := jsonb_set(r.state, array['picked', auth.uid()::text], 'true'::jsonb);
  select count(*) into cnt from gw_secrets where room = p_room;
  if cnt >= 2 then r.state := jsonb_set(r.state, '{phase}', '"play"'); end if;
  update rooms set state = r.state, version = version + 1, updated_at = now() where id = r.id returning * into r;
  return r;
end $$;

create or replace function public.gw_mine(p_room uuid) returns int
language plpgsql security definer set search_path = public as $$
declare c int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select ch into c from gw_secrets where room = p_room and player = auth.uid();
  return c;
end $$;

create or replace function public.gw_ask(p_room uuid, p_q int) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; opp uuid; oc int; a boolean;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'gw' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.state->>'phase' <> 'play' then raise exception 'bad_phase'; end if;
  if r.turn <> auth.uid() then raise exception 'not_your_turn'; end if;
  if p_q is null or p_q < 0 or p_q > 11 then raise exception 'bad_move'; end if;
  opp := case when r.host = auth.uid() then r.guest else r.host end;
  select ch into oc from gw_secrets where room = p_room and player = opp;
  a := gw_ans(p_q, oc);
  update rooms set state = jsonb_set(r.state, '{log}', (r.state->'log') || jsonb_build_object('by', auth.uid(), 'q', p_q, 'a', a)),
    turn = opp, version = version + 1, updated_at = now() where id = r.id returning * into r;
  return r;
end $$;

create or replace function public.gw_guess(p_room uuid, p_char int) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; opp uuid; oc int; hc int; gc int; w uuid; ok boolean;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'gw' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.state->>'phase' <> 'play' then raise exception 'bad_phase'; end if;
  if r.turn <> auth.uid() then raise exception 'not_your_turn'; end if;
  if p_char is null or p_char < 0 or p_char > 19 then raise exception 'bad_move'; end if;
  opp := case when r.host = auth.uid() then r.guest else r.host end;
  select ch into oc from gw_secrets where room = p_room and player = opp;
  select ch into hc from gw_secrets where room = p_room and player = r.host;
  select ch into gc from gw_secrets where room = p_room and player = r.guest;
  ok := (p_char = oc);
  w := case when ok then auth.uid() else opp end;
  update rooms set state = r.state || jsonb_build_object('phase', 'over', 'guess', p_char, 'guesser', auth.uid(), 'secrets', jsonb_build_object(r.host::text, hc, r.guest::text, gc)),
    status = 'finished', winner = w, result = case when ok then 'win' else 'wrong' end, turn = null, version = version + 1, updated_at = now() where id = r.id returning * into r;
  return r;
end $$;

revoke execute on function public.gw_chars(), public.gw_ans(int,int), public.init_gw(uuid,uuid,uuid) from anon, authenticated, public;
grant execute on function public.gw_pick(uuid,int), public.gw_mine(uuid), public.gw_ask(uuid,int), public.gw_guess(uuid,int) to authenticated;
