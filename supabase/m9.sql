-- Mastermind: each player sets a secret code of 4 colours (0-5, repeats allowed); players alternate guessing the other's code.
create table if not exists public.game_secrets (room uuid not null references public.rooms(id) on delete cascade, player uuid not null, code int[] not null, primary key (room, player));
alter table public.game_secrets enable row level security;
revoke all on public.game_secrets from anon, authenticated;

create or replace function public.init_mm(p_host uuid, p_guest uuid, p_first uuid) returns jsonb language sql as $$
  select jsonb_build_object('phase','setup','ready',jsonb_build_object(p_host::text,false,p_guest::text,false),
    'guesses',jsonb_build_object(p_host::text,'[]'::jsonb,p_guest::text,'[]'::jsonb),'max',10,'last',null) $$;

create or replace function public.mm_valid(c int[]) returns boolean language sql immutable as $$
  select c is not null and array_length(c,1) = 4 and not exists (select 1 from unnest(c) x where x is null or x < 0 or x > 5) $$;

create or replace function public.mm_set(p_room uuid, p_code int[]) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; other uuid; rd jsonb;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'mm' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.state->>'phase' <> 'setup' then raise exception 'bad_phase'; end if;
  if not mm_valid(p_code) then raise exception 'bad_move'; end if;
  if (r.state->'ready'->>(auth.uid()::text))::boolean then raise exception 'already_set'; end if;
  insert into game_secrets(room, player, code) values (p_room, auth.uid(), p_code);
  rd := jsonb_set(r.state->'ready', array[auth.uid()::text], 'true'::jsonb);
  if (select bool_and(v::boolean) from jsonb_each_text(rd) e(k,v)) then
    update rooms set state = r.state || jsonb_build_object('ready', rd, 'phase', 'guess'), version=version+1, updated_at=now() where id=r.id returning * into r;
  else
    update rooms set state = r.state || jsonb_build_object('ready', rd), version=version+1, updated_at=now() where id=r.id returning * into r;
  end if;
  return r;
end $$;

create or replace function public.mm_guess(p_room uuid, p_guess int[]) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; other uuid; sec int[]; i int; j int; b int := 0; w int := 0; us boolean[] := array[false,false,false,false]; gu boolean[] := array[false,false,false,false];
  gl jsonb; mine int; theirs int; mx int; fin boolean := false;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'mm' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.state->>'phase' <> 'guess' then raise exception 'bad_phase'; end if;
  if r.turn <> auth.uid() then raise exception 'not_your_turn'; end if;
  if not mm_valid(p_guess) then raise exception 'bad_move'; end if;
  other := case when r.host = auth.uid() then r.guest else r.host end;
  select code into sec from game_secrets where room = p_room and player = other;
  for i in 1..4 loop if p_guess[i] = sec[i] then b := b + 1; us[i] := true; gu[i] := true; end if; end loop;
  for i in 1..4 loop
    if not gu[i] then
      for j in 1..4 loop
        if not us[j] and not gu[i] and p_guess[i] = sec[j] and p_guess[i] <> sec[i] then w := w + 1; us[j] := true; gu[i] := true; end if;
      end loop;
    end if;
  end loop;
  gl := (r.state->'guesses'->(auth.uid()::text)) || jsonb_build_array(jsonb_build_object('g', to_jsonb(p_guess), 'b', b, 'w', w));
  mx := (r.state->>'max')::int;
  r.state := jsonb_set(r.state, array['guesses', auth.uid()::text], gl);
  r.state := r.state || jsonb_build_object('last', jsonb_build_object('by', auth.uid(), 'b', b, 'w', w));
  mine := jsonb_array_length(gl);
  theirs := jsonb_array_length(r.state->'guesses'->(other::text));
  if b = 4 then
    update rooms set state = r.state || jsonb_build_object('secrets', (select jsonb_object_agg(player::text, code) from game_secrets where room = p_room)),
      status='finished', winner=auth.uid(), result='win', turn=null, version=version+1, updated_at=now() where id=r.id returning * into r;
  elsif mine >= mx and theirs >= mx then
    update rooms set state = r.state || jsonb_build_object('secrets', (select jsonb_object_agg(player::text, code) from game_secrets where room = p_room)),
      status='finished', winner=null, result='draw', turn=null, version=version+1, updated_at=now() where id=r.id returning * into r;
  else
    update rooms set state = r.state, turn = other, version=version+1, updated_at=now() where id=r.id returning * into r;
  end if;
  return r;
end $$;
revoke execute on function public.init_mm(uuid,uuid,uuid), public.mm_valid(int[]) from anon, authenticated, public;
grant execute on function public.mm_set(uuid,int[]), public.mm_guess(uuid,int[]) to authenticated;
