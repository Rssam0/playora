-- Checkers 8x8. cells: 0 empty, 1 man(P1), 2 man(P2), 3 king(P1), 4 king(P2). P1 moves up (rows 5-7), moves first.
create or replace function public.init_chk(p_host uuid, p_guest uuid, p_first uuid) returns jsonb language sql as $$
  select jsonb_build_object('board', (select jsonb_agg(case when (g/8 + g%8) % 2 = 1 and g/8 <= 2 then 2 when (g/8 + g%8) % 2 = 1 and g/8 >= 5 then 1 else 0 end order by g) from generate_series(0,63) g),
    'marks', jsonb_build_object(p_host::text, case when p_first = p_host then 1 else 2 end, p_guest::text, case when p_first = p_host then 2 else 1 end),
    'must', null, 'last', null, 'quiet', 0) $$;

create or replace function public.chk_owner(v int) returns int language sql immutable as $$ select case when v in (1,3) then 1 when v in (2,4) then 2 else 0 end $$;

-- destinations of a simple step (kind='s') or a jump (kind='j') for piece at p
create or replace function public.chk_dests(b int[], p int, kind text) returns int[]
language plpgsql immutable as $$
declare v int := b[p+1]; m int := chk_owner(v); r int := p / 8; c int := p % 8; dr int; dc int; res int[] := '{}'; r1 int; c1 int; r2 int; c2 int; drs int[];
begin
  if v = 0 then return res; end if;
  if v in (3,4) then drs := array[-1,1]; elsif m = 1 then drs := array[-1]; else drs := array[1]; end if;
  foreach dr in array drs loop
    foreach dc in array array[-1,1] loop
      r1 := r + dr; c1 := c + dc; r2 := r + 2*dr; c2 := c + 2*dc;
      if kind = 's' then
        if r1 between 0 and 7 and c1 between 0 and 7 and b[r1*8+c1+1] = 0 then res := res || (r1*8+c1); end if;
      else
        if r2 between 0 and 7 and c2 between 0 and 7 and chk_owner(b[r1*8+c1+1]) = 3 - m and b[r2*8+c2+1] = 0 then res := res || (r2*8+c2); end if;
      end if;
    end loop;
  end loop;
  return res;
end $$;

create or replace function public.chk_any(b int[], m int, kind text) returns boolean
language plpgsql immutable as $$
declare p int;
begin
  for p in 0..63 loop
    if chk_owner(b[p+1]) = m and coalesce(array_length(chk_dests(b, p, kind),1),0) > 0 then return true; end if;
  end loop;
  return false;
end $$;

create or replace function public.chk_move(p_room uuid, p_from int, p_to int) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; b int[]; m int; v int; other uuid; isjump boolean; mid int; promoted boolean := false; must int; nxt uuid; quiet int; mustp int;
  fin boolean := false; w uuid; om int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'chk' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.turn <> auth.uid() then raise exception 'not_your_turn'; end if;
  if p_from is null or p_to is null or p_from < 0 or p_from > 63 or p_to < 0 or p_to > 63 then raise exception 'bad_move'; end if;
  b := array(select (e)::int from jsonb_array_elements_text(r.state->'board') e);
  m := (r.state->'marks'->>(auth.uid()::text))::int; om := 3 - m;
  other := case when r.host = auth.uid() then r.guest else r.host end;
  v := b[p_from+1];
  if chk_owner(v) <> m then raise exception 'bad_move'; end if;
  mustp := case when r.state->>'must' is null then null else (r.state->>'must')::int end;
  if mustp is not null and mustp <> p_from then raise exception 'must_continue'; end if;
  isjump := p_to = any(chk_dests(b, p_from, 'j'));
  if not isjump then
    if chk_any(b, m, 'j') then raise exception 'must_capture'; end if;
    if not (p_to = any(chk_dests(b, p_from, 's'))) then raise exception 'bad_move'; end if;
  end if;
  b[p_from+1] := 0; b[p_to+1] := v;
  quiet := (r.state->>'quiet')::int + 1;
  if isjump then
    mid := ((p_from/8 + p_to/8)/2)*8 + (p_from%8 + p_to%8)/2;
    b[mid+1] := 0; quiet := 0;
  end if;
  if v = 1 and p_to / 8 = 0 then b[p_to+1] := 3; promoted := true; end if;
  if v = 2 and p_to / 8 = 7 then b[p_to+1] := 4; promoted := true; end if;
  must := null; nxt := other;
  if isjump and not promoted and coalesce(array_length(chk_dests(b, p_to, 'j'),1),0) > 0 then must := p_to; nxt := auth.uid(); end if;
  if nxt = other and not (chk_any(b, om, 'j') or chk_any(b, om, 's')) then fin := true; w := auth.uid(); end if;
  if fin then
    update rooms set state = jsonb_build_object('board', to_jsonb(b), 'marks', r.state->'marks', 'must', null, 'last', jsonb_build_object('from', p_from, 'to', p_to), 'quiet', quiet),
      status='finished', winner=w, result='win', turn=null, version=version+1, updated_at=now() where id=r.id returning * into r;
  elsif quiet >= 80 then
    update rooms set state = jsonb_build_object('board', to_jsonb(b), 'marks', r.state->'marks', 'must', null, 'last', jsonb_build_object('from', p_from, 'to', p_to), 'quiet', quiet),
      status='finished', winner=null, result='draw', turn=null, version=version+1, updated_at=now() where id=r.id returning * into r;
  else
    update rooms set state = jsonb_build_object('board', to_jsonb(b), 'marks', r.state->'marks', 'must', must, 'last', jsonb_build_object('from', p_from, 'to', p_to), 'quiet', quiet),
      turn = nxt, version=version+1, updated_at=now() where id=r.id returning * into r;
  end if;
  return r;
end $$;
revoke execute on function public.init_chk(uuid,uuid,uuid), public.chk_owner(int), public.chk_dests(int[],int,text), public.chk_any(int[],int,text) from anon, authenticated, public;
grant execute on function public.chk_move(uuid,int,int) to authenticated;
