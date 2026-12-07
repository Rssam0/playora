-- Animal / Plant / Object (abj): 3 rounds, 5 categories, 60 s writing, 10 s objection window
create table if not exists public.abj_answers (room uuid not null references public.rooms(id) on delete cascade, round int not null, player uuid not null, answers jsonb not null, primary key (room, round, player));
alter table public.abj_answers enable row level security;
revoke all on public.abj_answers from anon, authenticated;

create or replace function public.abj_norm(t text) returns text language plpgsql immutable as $$
declare s text;
begin
  s := lower(btrim(coalesce(t, '')));
  s := regexp_replace(s, E'[\u064B-\u065F\u0640]', '', 'g');
  s := translate(s, 'أإآةى', 'اااهي');
  s := regexp_replace(s, '\s+', ' ', 'g');
  if s like 'ال%' and length(s) > 3 then s := substr(s, 3); end if;
  return s;
end $$;

create or replace function public.abj_letter(p_used text[]) returns text language sql volatile as $$
  select l from unnest(string_to_array('ا,ب,ت,ج,ح,د,ر,س,ش,ص,ع,ف,ق,ك,ل,م,ن,ه,و,ي', ',')) l
  where l <> all (coalesce(p_used, '{}')) order by random() limit 1 $$;

create or replace function public.init_abj(p_host uuid, p_guest uuid, p_first uuid) returns jsonb
language plpgsql as $$
declare l text := abj_letter('{}');
begin
  return jsonb_build_object('round', 1, 'rounds', 3, 'letter', l, 'used', jsonb_build_array(l), 'phase', 'write',
    'cats', jsonb_build_array('حيوان','نبات','جماد','بلاد','اسم'),
    'deadline', extract(epoch from now())::bigint + 60, 'submitted', jsonb_build_object(p_host::text, false, p_guest::text, false),
    'scores', jsonb_build_object(p_host::text, 0, p_guest::text, 0), 'rounds_log', '[]'::jsonb);
end $$;

create or replace function public.abj_reveal(r rooms) returns jsonb language plpgsql security definer set search_path = public as $$
declare ans jsonb := '{}'::jsonb; obj jsonb := '{}'::jsonb; u uuid; a jsonb;
begin
  foreach u in array array[r.host, r.guest] loop
    select answers into a from abj_answers where room = r.id and round = (r.state->>'round')::int and player = u;
    ans := ans || jsonb_build_object(u::text, coalesce(a, '["","","","",""]'::jsonb));
    obj := obj || jsonb_build_object(u::text, '[false,false,false,false,false]'::jsonb);
  end loop;
  return r.state || jsonb_build_object('phase', 'review', 'answers', ans, 'obj', obj, 'rdeadline', extract(epoch from now())::bigint + 12);
end $$;

create or replace function public.abj_score(r rooms) returns jsonb language plpgsql security definer set search_path = public as $$
declare s jsonb := r.state; i int; l text := s->>'letter'; hid text := r.host::text; gid text := r.guest::text;
  ha text; ga text; hv boolean; gv boolean; hp int; gp int; ex boolean; res jsonb := '[]'::jsonb; sc jsonb := s->'scores';
begin
  for i in 0..4 loop
    ha := abj_norm(s->'answers'->hid->>i); ga := abj_norm(s->'answers'->gid->>i);
    ex := (s->'obj'->hid->>i)::boolean or (s->'obj'->gid->>i)::boolean;
    hv := ha <> '' and substr(ha, 1, 1) = l; gv := ga <> '' and substr(ga, 1, 1) = l;
    hp := 0; gp := 0;
    if not ex then
      if hv and gv then
        if ha = ga then hp := 5; gp := 5; else hp := 10; gp := 10; end if;
      elsif hv then hp := 10;
      elsif gv then gp := 10;
      end if;
    end if;
    res := res || jsonb_build_array(jsonb_build_object('h', hp, 'g', gp, 'x', ex, 'hv', hv, 'gv', gv));
    sc := jsonb_set(sc, array[hid], to_jsonb((sc->>hid)::int + hp));
    sc := jsonb_set(sc, array[gid], to_jsonb((sc->>gid)::int + gp));
  end loop;
  return s || jsonb_build_object('scores', sc, 'rounds_log', (s->'rounds_log') || jsonb_build_array(jsonb_build_object('round', s->'round', 'letter', l, 'answers', s->'answers', 'res', res)));
end $$;

create or replace function public.abj_advance(r rooms) returns rooms language plpgsql security definer set search_path = public as $$
declare s jsonb; hs int; gs int; w uuid; l text; n int;
begin
  s := abj_score(r);
  n := (s->>'round')::int;
  hs := (s->'scores'->>(r.host::text))::int; gs := (s->'scores'->>(r.guest::text))::int;
  if n >= (s->>'rounds')::int then
    w := case when hs > gs then r.host when gs > hs then r.guest else null end;
    update rooms set state = s || jsonb_build_object('phase', 'over'), status = 'finished', winner = w, result = case when w is null then 'draw' else 'win' end, turn = null, version = version + 1, updated_at = now() where id = r.id returning * into r;
  else
    l := abj_letter(array(select jsonb_array_elements_text(s->'used')));
    s := s || jsonb_build_object('round', n + 1, 'letter', l, 'used', (s->'used') || to_jsonb(l), 'phase', 'write',
      'deadline', extract(epoch from now())::bigint + 60, 'submitted', jsonb_build_object(r.host::text, false, r.guest::text, false)) - 'answers' - 'obj' - 'rdeadline';
    update rooms set state = s, version = version + 1, updated_at = now() where id = r.id returning * into r;
  end if;
  return r;
end $$;

create or replace function public.abj_submit(p_room uuid, p_answers text[]) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; i int; cleaned jsonb := '[]'::jsonb; cnt int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'abj' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.state->>'phase' <> 'write' then raise exception 'bad_phase'; end if;
  if extract(epoch from now()) > (r.state->>'deadline')::bigint + 3 then raise exception 'time_up'; end if;
  if p_answers is null or array_length(p_answers, 1) <> 5 then raise exception 'bad_move'; end if;
  for i in 1..5 loop cleaned := cleaned || to_jsonb(left(btrim(coalesce(p_answers[i], '')), 30)); end loop;
  insert into abj_answers(room, round, player, answers) values (p_room, (r.state->>'round')::int, auth.uid(), cleaned)
    on conflict (room, round, player) do nothing;
  if not found then raise exception 'already_set'; end if;
  r.state := jsonb_set(r.state, array['submitted', auth.uid()::text], 'true'::jsonb);
  select count(*) into cnt from abj_answers where room = p_room and round = (r.state->>'round')::int;
  if cnt >= 2 then r.state := abj_reveal(r); end if;
  update rooms set state = r.state, version = version + 1, updated_at = now() where id = r.id returning * into r;
  return r;
end $$;

create or replace function public.abj_object(p_room uuid, p_cat int, p_on boolean) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; other uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'abj' or r.status <> 'playing' or r.state->>'phase' <> 'review' then raise exception 'bad_phase'; end if;
  if extract(epoch from now()) > (r.state->>'rdeadline')::bigint then raise exception 'time_up'; end if;
  if p_cat is null or p_cat < 0 or p_cat > 4 then raise exception 'bad_move'; end if;
  update rooms set state = jsonb_set(r.state, array['obj', auth.uid()::text, p_cat::text], to_jsonb(coalesce(p_on, true))), version = version + 1, updated_at = now() where id = r.id returning * into r;
  return r;
end $$;

create or replace function public.abj_tick(p_room uuid) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; now_e bigint := extract(epoch from now())::bigint;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'abj' or r.status <> 'playing' then return r; end if;
  if r.state->>'phase' = 'write' and now_e > (r.state->>'deadline')::bigint + 3 then
    update rooms set state = abj_reveal(r), version = version + 1, updated_at = now() where id = r.id returning * into r;
  elsif r.state->>'phase' = 'review' and now_e > (r.state->>'rdeadline')::bigint then
    r := abj_advance(r);
  end if;
  return r;
end $$;
revoke execute on function public.abj_norm(text), public.abj_letter(text[]), public.init_abj(uuid,uuid,uuid), public.abj_reveal(rooms), public.abj_score(rooms), public.abj_advance(rooms) from anon, authenticated, public;
grant execute on function public.abj_submit(uuid,text[]), public.abj_object(uuid,int,boolean), public.abj_tick(uuid) to authenticated;
