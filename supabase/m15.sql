-- Proverb game: solo mode (host = guest = the one player, state.solo = true)
create or replace function public.mth_solo() returns public.rooms
language plpgsql security definer set search_path = public as $$
declare me profiles; r rooms;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into me from profiles where id = auth.uid();
  if not found then raise exception 'no_profile'; end if;
  if (select count(*) from rooms where host = auth.uid() and status <> 'finished' and updated_at > now() - interval '10 minutes') >= 6 then
    raise exception 'too_many_rooms';
  end if;
  insert into rooms(code, game, host, guest, host_name, guest_name, status, turn, state)
  values (gen_room_code(), 'mathal', auth.uid(), auth.uid(), me.display_name, me.display_name, 'playing', null,
          init_mathal(auth.uid(), auth.uid(), auth.uid()) || '{"solo": true}'::jsonb)
  returning * into r;
  return r;
end $$;

create or replace function public.mth_reveal(r rooms) returns rooms language plpgsql security definer set search_path = public as $$
declare sec mth_secrets; p proverbs; n int := (r.state->>'round')::int; picks jsonb := '{}'::jsonb; pts jsonb := '{}'::jsonb; u uuid; a mth_answers; first_u uuid; sc jsonb := r.state->'scores'; pt int;
  solo boolean := coalesce((r.state->>'solo')::boolean, false); dl bigint := (r.state->>'deadline')::bigint;
begin
  select * into sec from mth_secrets where room = r.id and round = n;
  select * into p from proverbs where id = sec.proverb_id;
  select player into first_u from mth_answers where room = r.id and round = n and pick = sec.correct order by at limit 1;
  foreach u in array (case when solo then array[r.host] else array[r.host, r.guest] end) loop
    select * into a from mth_answers where room = r.id and round = n and player = u;
    picks := picks || jsonb_build_object(u::text, coalesce(a.pick, -1));
    pt := 0;
    if a.pick is not null and a.pick = sec.correct then
      pt := 10;
      if solo then
        if extract(epoch from a.at) <= dl - 15 then pt := 15; end if;   -- solo bonus: correct within the first 10 seconds
      elsif u = first_u then pt := 15; end if;
    end if;
    pts := pts || jsonb_build_object(u::text, pt);
    sc := jsonb_set(sc, array[u::text], to_jsonb((sc->>(u::text))::int + pt));
  end loop;
  update rooms set state = r.state || jsonb_build_object('phase', 'reveal', 'picks', picks, 'correct', sec.correct, 'full', p.txt, 'pts', pts, 'scores', sc,
      'rdeadline', extract(epoch from now())::bigint + 6, 'log', (r.state->'log') || jsonb_build_array(jsonb_build_object('round', n, 'full', p.txt, 'pts', pts))),
    version = version + 1, updated_at = now() where id = r.id returning * into r;
  return r;
end $$;

create or replace function public.mth_advance(r rooms) returns rooms language plpgsql security definer set search_path = public as $$
declare hs int; gs int; w uuid;
begin
  if (r.state->>'round')::int >= (r.state->>'rounds')::int then
    if coalesce((r.state->>'solo')::boolean, false) then
      update rooms set state = r.state || jsonb_build_object('phase', 'over'), status = 'finished', winner = null, result = 'solo', turn = null, version = version + 1, updated_at = now() where id = r.id returning * into r;
      return r;
    end if;
    hs := (r.state->'scores'->>(r.host::text))::int; gs := (r.state->'scores'->>(r.guest::text))::int;
    w := case when hs > gs then r.host when gs > hs then r.guest else null end;
    update rooms set state = r.state || jsonb_build_object('phase', 'over'), status = 'finished', winner = w, result = case when w is null then 'draw' else 'win' end, turn = null, version = version + 1, updated_at = now() where id = r.id returning * into r;
    return r;
  end if;
  return mth_prepare(r);
end $$;

create or replace function public.mth_answer(p_room uuid, p_pick int) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; cnt int; need int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'mathal' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.state->>'phase' <> 'ask' then raise exception 'bad_phase'; end if;
  if extract(epoch from now()) > (r.state->>'deadline')::bigint + 2 then raise exception 'time_up'; end if;
  if p_pick is null or p_pick < 0 or p_pick > 3 then raise exception 'bad_move'; end if;
  insert into mth_answers(room, round, player, pick) values (p_room, (r.state->>'round')::int, auth.uid(), p_pick) on conflict do nothing;
  if not found then raise exception 'already_set'; end if;
  r.state := jsonb_set(r.state, array['answered', auth.uid()::text], 'true'::jsonb);
  update rooms set state = r.state, version = version + 1, updated_at = now() where id = r.id returning * into r;
  need := case when coalesce((r.state->>'solo')::boolean, false) then 1 else 2 end;
  select count(*) into cnt from mth_answers where room = p_room and round = (r.state->>'round')::int;
  if cnt >= need then r := mth_reveal(r); end if;
  return r;
end $$;

grant execute on function public.mth_solo() to authenticated;
