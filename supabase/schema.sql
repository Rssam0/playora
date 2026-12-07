create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 20),
  created_at timestamptz not null default now()
);
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  game text not null,
  host uuid not null references public.profiles(id),
  guest uuid references public.profiles(id),
  host_name text not null,
  guest_name text,
  status text not null default 'waiting' check (status in ('waiting','playing','finished')),
  turn uuid,
  winner uuid,
  result text,
  state jsonb not null default '{}'::jsonb,
  version int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
drop policy if exists profiles_self on public.profiles;
create policy profiles_self on public.profiles for select to authenticated using (id = auth.uid());
drop policy if exists rooms_members_read on public.rooms;
create policy rooms_members_read on public.rooms for select to authenticated using (auth.uid() = host or auth.uid() = guest);
revoke all on public.profiles, public.rooms from anon, authenticated;
grant select on public.profiles, public.rooms to authenticated;

create or replace function public.set_profile(p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  p_name := btrim(p_name);
  if p_name is null or char_length(p_name) < 1 or char_length(p_name) > 20 then raise exception 'bad_name'; end if;
  insert into profiles(id, display_name) values (auth.uid(), p_name)
  on conflict (id) do update set display_name = excluded.display_name;
end $$;

create or replace function public.gen_room_code() returns text
language plpgsql as $$
declare chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; c text; i int;
begin
  loop
    c := '';
    for i in 1..6 loop c := c || substr(chars, 1 + floor(random()*32)::int, 1); end loop;
    exit when not exists (select 1 from rooms where code = c);
  end loop;
  return c;
end $$;

create or replace function public.create_room(p_game text) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare me profiles; r rooms;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into me from profiles where id = auth.uid();
  if not found then raise exception 'no_profile'; end if;
  if p_game not in ('xo') then raise exception 'unknown_game'; end if;
  if (select count(*) from rooms where host = auth.uid() and status <> 'finished' and updated_at > now() - interval '1 hour') >= 3 then
    raise exception 'too_many_rooms';
  end if;
  insert into rooms(code, game, host, host_name, state)
  values (gen_room_code(), p_game, auth.uid(), me.display_name, '{}'::jsonb)
  returning * into r;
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
    turn = first_turn, version = version + 1, updated_at = now(),
    state = jsonb_build_object('board', jsonb_build_array('','','','','','','','',''),
      'marks', jsonb_build_object(r.host::text, case when first_turn = r.host then 'X' else 'O' end,
                                  auth.uid()::text, case when first_turn = r.host then 'O' else 'X' end),
      'line', null)
  where id = r.id returning * into r;
  return r;
end $$;

create or replace function public.xo_move(p_room uuid, p_cell int) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; b jsonb; m text; other uuid; ln int[];
  lines int[][] := array[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  i int; won boolean := false; is_full boolean;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'xo' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.turn <> auth.uid() then raise exception 'not_your_turn'; end if;
  if p_cell is null or p_cell < 0 or p_cell > 8 then raise exception 'bad_move'; end if;
  b := r.state->'board';
  if b->>p_cell <> '' then raise exception 'cell_taken'; end if;
  m := r.state->'marks'->>(auth.uid()::text);
  b := jsonb_set(b, array[p_cell::text], to_jsonb(m));
  other := case when r.host = auth.uid() then r.guest else r.host end;
  for i in 1..8 loop
    if b->>(lines[i][1]) = m and b->>(lines[i][2]) = m and b->>(lines[i][3]) = m then
      won := true; ln := array[lines[i][1], lines[i][2], lines[i][3]]; exit;
    end if;
  end loop;
  select not exists (select 1 from jsonb_array_elements_text(b) e where e = '') into is_full;
  if won then
    update rooms set state = jsonb_set(jsonb_set(r.state,'{board}',b),'{line}',to_jsonb(ln)), status='finished',
      winner = auth.uid(), result='win', turn = null, version = version+1, updated_at = now() where id = r.id returning * into r;
  elsif is_full then
    update rooms set state = jsonb_set(r.state,'{board}',b), status='finished', result='draw', turn = null,
      version = version+1, updated_at = now() where id = r.id returning * into r;
  else
    update rooms set state = jsonb_set(r.state,'{board}',b), turn = other, version = version+1, updated_at = now()
      where id = r.id returning * into r;
  end if;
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
  update rooms set status='playing', winner=null, result=null, turn=first_turn, version=version+1, updated_at=now(),
    state = jsonb_build_object('board', jsonb_build_array('','','','','','','','',''),
      'marks', jsonb_build_object(r.host::text, case when first_turn=r.host then 'X' else 'O' end,
                                  r.guest::text, case when first_turn=r.host then 'O' else 'X' end), 'line', null)
  where id = r.id returning * into r;
  return r;
end $$;

create or replace function public.resign(p_room uuid) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms;
begin
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.status <> 'playing' then return r; end if;
  update rooms set status='finished', result='resign', turn=null, version=version+1, updated_at=now(),
    winner = case when r.host = auth.uid() then r.guest else r.host end where id = r.id returning * into r;
  return r;
end $$;

revoke all on function public.set_profile(text), public.create_room(text), public.join_room(text),
  public.xo_move(uuid,int), public.rematch(uuid), public.resign(uuid), public.gen_room_code() from public, anon;
grant execute on function public.set_profile(text), public.create_room(text), public.join_room(text),
  public.xo_move(uuid,int), public.rematch(uuid), public.resign(uuid) to authenticated;

alter table public.rooms replica identity full;
do $$ begin
  begin alter publication supabase_realtime add table public.rooms; exception when duplicate_object then null; end;
end $$;
