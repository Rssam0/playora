-- Word challenge (wch): 3 rounds, rack of 8 letters, up to 5 words of 3+ letters built from the rack, 60 s writing, 10 s objection window. Word length = points, shared word = half.
create table if not exists public.wch_answers (room uuid not null references public.rooms(id) on delete cascade, round int not null, player uuid not null, answers jsonb not null, primary key (room, round, player));
alter table public.wch_answers enable row level security;
revoke all on public.wch_answers from anon, authenticated;

create or replace function public.wch_norm(t text) returns text language plpgsql immutable as $$
declare s text;
begin
  s := lower(btrim(coalesce(t, '')));
  s := regexp_replace(s, E'[\u064B-\u065F\u0640]', '', 'g');
  s := translate(s, 'أإآةى', 'اااهي');
  s := regexp_replace(s, '\s+', ' ', 'g');
  if s like 'ال%' and length(s) > 3 then s := substr(s, 3); end if;
  return s;
end $$;

create or replace function public.wch_rack() returns text language sql volatile as $$
  select string_agg(l, '' order by random()) from (
    (select l from unnest(string_to_array('ا,ا,ا,ل,ل,ر,ن,م,ي,و,ت,ب,س,ك,ه,د,ع,ف,ق,ح', ',')) with ordinality t(l,o) order by random() limit 8)) x $$;

create or replace function public.init_wch(p_host uuid, p_guest uuid, p_first uuid) returns jsonb
language plpgsql as $$
declare l text := wch_rack();
begin
  return jsonb_build_object('round', 1, 'rounds', 3, 'letter', l, 'phase', 'write',
    'cats', jsonb_build_array('1','2','3','4','5'),
    'deadline', extract(epoch from now())::bigint + 60, 'submitted', jsonb_build_object(p_host::text, false, p_guest::text, false),
    'scores', jsonb_build_object(p_host::text, 0, p_guest::text, 0), 'rounds_log', '[]'::jsonb);
end $$;

create or replace function public.wch_fits(w text, rack text) returns boolean language plpgsql immutable as $$
declare i int; ch text; r text := wch_norm_w(rack); p int;
begin
  for i in 1..length(w) loop
    ch := substr(w, i, 1); p := position(ch in r);
    if p = 0 then return false; end if;
    r := substr(r, 1, p - 1) || substr(r, p + 1);
  end loop;
  return true;
end $$;

create or replace function public.wch_reveal(r rooms) returns jsonb language plpgsql security definer set search_path = public as $$
declare ans jsonb := '{}'::jsonb; obj jsonb := '{}'::jsonb; u uuid; a jsonb;
begin
  foreach u in array array[r.host, r.guest] loop
    select answers into a from wch_answers where room = r.id and round = (r.state->>'round')::int and player = u;
    ans := ans || jsonb_build_object(u::text, coalesce(a, '["","","","",""]'::jsonb));
    obj := obj || jsonb_build_object(u::text, '[false,false,false,false,false]'::jsonb);
  end loop;
  return r.state || jsonb_build_object('phase', 'review', 'answers', ans, 'obj', obj, 'rdeadline', extract(epoch from now())::bigint + 12);
end $$;

create or replace function public.wch_score(r rooms) returns jsonb language plpgsql security definer set search_path = public as $$
declare s jsonb := r.state; i int; j int; rack text := s->>'letter'; hid text := r.host::text; gid text := r.guest::text;
  ha text; ga text; hv boolean; gv boolean; hp int; gp int; ex boolean; res jsonb := '[]'::jsonb; sc jsonb := s->'scores'; dup boolean;
  hw text[] := '{}'; gw text[] := '{}';
begin
  for i in 0..4 loop hw := hw || wch_norm_w(s->'answers'->hid->>i); gw := gw || wch_norm_w(s->'answers'->gid->>i); end loop;
  for i in 0..4 loop
    ha := hw[i+1]; ga := gw[i+1];
    ex := (s->'obj'->hid->>i)::boolean or (s->'obj'->gid->>i)::boolean;
    hv := length(ha) >= 3 and wch_fits(ha, rack); gv := length(ga) >= 3 and wch_fits(ga, rack);
    -- own duplicates count once
    for j in 1..i loop if hw[j] = ha and ha <> '' then hv := false; end if; if gw[j] = ga and ga <> '' then gv := false; end if; end loop;
    hp := 0; gp := 0;
    if not ex then
      -- objection on a word invalidates that word only; the objected slot belongs to the author of the word
      if hv then hp := length(ha); if ha = any(gw) and gv then hp := length(ha) / 2; end if; end if;
      if gv then gp := length(ga); if ga = any(hw) and hv then gp := length(ga) / 2; end if; end if;
    end if;
    res := res || jsonb_build_array(jsonb_build_object('h', hp, 'g', gp, 'x', ex, 'hv', hv, 'gv', gv));
    sc := jsonb_set(sc, array[hid], to_jsonb((sc->>hid)::int + hp));
    sc := jsonb_set(sc, array[gid], to_jsonb((sc->>gid)::int + gp));
  end loop;
  return s || jsonb_build_object('scores', sc, 'rounds_log', (s->'rounds_log') || jsonb_build_array(jsonb_build_object('round', s->'round', 'letter', rack, 'answers', s->'answers', 'res', res)));
end $$;

create or replace function public.wch_norm_w(t text) returns text language sql immutable as $$
  select translate(regexp_replace(lower(btrim(coalesce(t, ''))), E'[\u064B-\u065F\u0640\\s]', '', 'g'), 'أإآةى', 'اااهي') $$;

create or replace function public.wch_advance(r rooms) returns rooms language plpgsql security definer set search_path = public as $$
declare s jsonb; hs int; gs int; w uuid; l text; n int;
begin
  s := wch_score(r);
  n := (s->>'round')::int;
  hs := (s->'scores'->>(r.host::text))::int; gs := (s->'scores'->>(r.guest::text))::int;
  if n >= (s->>'rounds')::int then
    w := case when hs > gs then r.host when gs > hs then r.guest else null end;
    update rooms set state = s || jsonb_build_object('phase', 'over'), status = 'finished', winner = w, result = case when w is null then 'draw' else 'win' end, turn = null, version = version + 1, updated_at = now() where id = r.id returning * into r;
  else
    l := wch_rack();
    s := s || jsonb_build_object('round', n + 1, 'letter', l, 'phase', 'write',
      'deadline', extract(epoch from now())::bigint + 60, 'submitted', jsonb_build_object(r.host::text, false, r.guest::text, false)) - 'answers' - 'obj' - 'rdeadline';
    update rooms set state = s, version = version + 1, updated_at = now() where id = r.id returning * into r;
  end if;
  return r;
end $$;

create or replace function public.wch_submit(p_room uuid, p_answers text[]) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; i int; cleaned jsonb := '[]'::jsonb; cnt int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'wch' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.state->>'phase' <> 'write' then raise exception 'bad_phase'; end if;
  if extract(epoch from now()) > (r.state->>'deadline')::bigint + 3 then raise exception 'time_up'; end if;
  if p_answers is null or array_length(p_answers, 1) <> 5 then raise exception 'bad_move'; end if;
  for i in 1..5 loop cleaned := cleaned || to_jsonb(left(btrim(coalesce(p_answers[i], '')), 30)); end loop;
  insert into wch_answers(room, round, player, answers) values (p_room, (r.state->>'round')::int, auth.uid(), cleaned)
    on conflict (room, round, player) do nothing;
  if not found then raise exception 'already_set'; end if;
  r.state := jsonb_set(r.state, array['submitted', auth.uid()::text], 'true'::jsonb);
  select count(*) into cnt from wch_answers where room = p_room and round = (r.state->>'round')::int;
  if cnt >= 2 then r.state := wch_reveal(r); end if;
  update rooms set state = r.state, version = version + 1, updated_at = now() where id = r.id returning * into r;
  return r;
end $$;

create or replace function public.wch_object(p_room uuid, p_cat int, p_on boolean) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; other uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'wch' or r.status <> 'playing' or r.state->>'phase' <> 'review' then raise exception 'bad_phase'; end if;
  if extract(epoch from now()) > (r.state->>'rdeadline')::bigint then raise exception 'time_up'; end if;
  if p_cat is null or p_cat < 0 or p_cat > 4 then raise exception 'bad_move'; end if;
  update rooms set state = jsonb_set(r.state, array['obj', auth.uid()::text, p_cat::text], to_jsonb(coalesce(p_on, true))), version = version + 1, updated_at = now() where id = r.id returning * into r;
  return r;
end $$;

create or replace function public.wch_tick(p_room uuid) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; now_e bigint := extract(epoch from now())::bigint;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'wch' or r.status <> 'playing' then return r; end if;
  if r.state->>'phase' = 'write' and now_e > (r.state->>'deadline')::bigint + 3 then
    update rooms set state = wch_reveal(r), version = version + 1, updated_at = now() where id = r.id returning * into r;
  elsif r.state->>'phase' = 'review' and now_e > (r.state->>'rdeadline')::bigint then
    r := wch_advance(r);
  end if;
  return r;
end $$;
revoke execute on function public.wch_norm(text), public.wch_norm_w(text), public.wch_rack(), public.wch_fits(text,text), public.init_wch(uuid,uuid,uuid), public.wch_reveal(rooms), public.wch_score(rooms), public.wch_advance(rooms) from anon, authenticated, public;
grant execute on function public.wch_submit(uuid,text[]), public.wch_object(uuid,int,boolean), public.wch_tick(uuid) to authenticated;
