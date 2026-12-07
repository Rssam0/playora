alter table public.rooms add column if not exists quick boolean not null default false;

create table if not exists public.messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms(id) on delete cascade,
  sender uuid not null,
  sender_name text not null,
  body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now()
);
create index if not exists messages_room_idx on public.messages(room_id, id);
alter table public.messages enable row level security;
drop policy if exists messages_read on public.messages;
create policy messages_read on public.messages for select to authenticated
  using (exists (select 1 from public.rooms r where r.id = room_id and auth.uid() in (r.host, r.guest)));
revoke insert, update, delete on public.messages from anon, authenticated;
do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null; end $$;

create or replace function public.send_message(p_room uuid, p_body text) returns public.messages
language plpgsql security definer set search_path = public as $$
declare r rooms; me profiles; m messages; b text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room;
  if not found or auth.uid() not in (r.host, r.guest) then raise exception 'not_in_room'; end if;
  b := btrim(coalesce(p_body,''));
  if char_length(b) < 1 or char_length(b) > 300 then raise exception 'bad_message'; end if;
  if (select count(*) from messages where sender = auth.uid() and created_at > now() - interval '10 seconds') >= 5 then
    raise exception 'too_fast';
  end if;
  select * into me from profiles where id = auth.uid();
  insert into messages(room_id, sender, sender_name, body) values (p_room, auth.uid(), me.display_name, b) returning * into m;
  return m;
end $$;

create or replace function public.quick_match(p_game text) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_game not in ('xo','rps','c4') then raise exception 'unknown_game'; end if;
  select * into r from rooms
   where quick and status = 'waiting' and game = p_game and host <> auth.uid()
     and updated_at > now() - interval '2 minutes'
   order by created_at limit 1 for update skip locked;
  if found then
    return public.join_room(r.code);
  end if;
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
grant execute on function public.send_message(uuid, text), public.quick_match(text) to authenticated;
