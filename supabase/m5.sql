-- Dots and Boxes: 5x5 dots, 4x4 boxes
create or replace function public.init_dots(p_host uuid, p_guest uuid, p_first uuid) returns jsonb language sql as $$
  select jsonb_build_object('h', (select jsonb_agg(0) from generate_series(1,20)), 'v', (select jsonb_agg(0) from generate_series(1,20)),
    'boxes', (select jsonb_agg(''::text) from generate_series(1,16)),
    'scores', jsonb_build_object(p_host::text, 0, p_guest::text, 0), 'last', null) $$;

create or replace function public.dots_move(p_room uuid, p_kind text, p_idx int) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; h jsonb; v jsonb; bx jsonb; sc jsonb; er int; ec int; got int := 0; other uuid; done boolean; cand int[]; k int; br int; bc int; hs int; gs int; w uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'dots' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.turn <> auth.uid() then raise exception 'not_your_turn'; end if;
  if p_kind not in ('h','v') or p_idx is null or p_idx < 0 or p_idx > 19 then raise exception 'bad_move'; end if;
  h := r.state->'h'; v := r.state->'v'; bx := r.state->'boxes'; sc := r.state->'scores';
  if p_kind = 'h' then
    if (h->>p_idx)::int <> 0 then raise exception 'cell_taken'; end if;
    h := jsonb_set(h, array[p_idx::text], '1'::jsonb);
    er := p_idx / 4; ec := p_idx % 4;
    cand := array[(er-1)*4+ec, er*4+ec]; -- boxes (er-1,ec) and (er,ec) as r*4+c
    if er = 0 then cand := array[-1, er*4+ec]; end if;
    if er = 4 then cand := array[(er-1)*4+ec, -1]; end if;
  else
    if (v->>p_idx)::int <> 0 then raise exception 'cell_taken'; end if;
    v := jsonb_set(v, array[p_idx::text], '1'::jsonb);
    er := p_idx / 5; ec := p_idx % 5;
    cand := array[er*4+ec-1, er*4+ec];
    if ec = 0 then cand := array[-1, er*4+ec]; end if;
    if ec = 4 then cand := array[er*4+ec-1, -1]; end if;
  end if;
  foreach k in array cand loop
    if k < 0 then continue; end if;
    br := k / 4; bc := k % 4;
    if bx->>k = '' and (h->>(br*4+bc))::int = 1 and (h->>((br+1)*4+bc))::int = 1
       and (v->>(br*5+bc))::int = 1 and (v->>(br*5+bc+1))::int = 1 then
      bx := jsonb_set(bx, array[k::text], to_jsonb(auth.uid()::text));
      got := got + 1;
    end if;
  end loop;
  if got > 0 then sc := jsonb_set(sc, array[auth.uid()::text], to_jsonb((sc->>(auth.uid()::text))::int + got)); end if;
  other := case when r.host = auth.uid() then r.guest else r.host end;
  select not exists (select 1 from jsonb_array_elements_text(bx) e where e = '') into done;
  if done then
    hs := (sc->>(r.host::text))::int; gs := (sc->>(r.guest::text))::int;
    w := case when hs > gs then r.host when gs > hs then r.guest else null end;
    update rooms set state = jsonb_build_object('h', h, 'v', v, 'boxes', bx, 'scores', sc, 'last', jsonb_build_object('kind', p_kind, 'idx', p_idx)),
      status='finished', winner=w, result=case when w is null then 'draw' else 'win' end, turn=null, version=version+1, updated_at=now()
      where id=r.id returning * into r;
  else
    update rooms set state = jsonb_build_object('h', h, 'v', v, 'boxes', bx, 'scores', sc, 'last', jsonb_build_object('kind', p_kind, 'idx', p_idx)),
      turn = case when got > 0 then auth.uid() else other end, version=version+1, updated_at=now()
      where id=r.id returning * into r;
  end if;
  return r;
end $$;

-- Othello 8x8. 1 moves first (black), 2 second (white).
create or replace function public.init_oth(p_host uuid, p_guest uuid, p_first uuid) returns jsonb language sql as $$
  select jsonb_build_object('board', (select jsonb_agg(case g when 27 then 2 when 28 then 1 when 35 then 1 when 36 then 2 else 0 end order by g) from generate_series(0,63) g),
    'marks', jsonb_build_object(p_host::text, case when p_first = p_host then 1 else 2 end, p_guest::text, case when p_first = p_host then 2 else 1 end),
    'counts', jsonb_build_object('1', 2, '2', 2), 'last', null, 'passed', null) $$;

create or replace function public.oth_flips(b int[], p int, m int) returns int[]
language plpgsql immutable as $$
declare r int := p / 8; c int := p % 8; d int; dr int[] := array[-1,-1,-1,0,0,1,1,1]; dc int[] := array[-1,0,1,-1,1,-1,0,1];
  rr int; cc int; tmp int[]; res int[] := '{}'; o int := 3 - m;
begin
  if b[p+1] <> 0 then return '{}'; end if;
  for d in 1..8 loop
    tmp := '{}'; rr := r + dr[d]; cc := c + dc[d];
    while rr between 0 and 7 and cc between 0 and 7 and b[rr*8+cc+1] = o loop
      tmp := tmp || (rr*8+cc); rr := rr + dr[d]; cc := cc + dc[d];
    end loop;
    if rr between 0 and 7 and cc between 0 and 7 and b[rr*8+cc+1] = m and coalesce(array_length(tmp,1),0) > 0 then
      res := res || tmp;
    end if;
  end loop;
  return res;
end $$;

create or replace function public.oth_has_move(b int[], m int) returns boolean
language plpgsql immutable as $$
declare p int;
begin
  for p in 0..63 loop
    if b[p+1] = 0 and coalesce(array_length(oth_flips(b, p, m),1),0) > 0 then return true; end if;
  end loop;
  return false;
end $$;

create or replace function public.oth_move(p_room uuid, p_cell int) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; b int[]; m int; om int; fl int[]; f int; other uuid; c1 int; c2 int; nxt uuid; passed text := null; fin boolean := false; w uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'oth' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.turn <> auth.uid() then raise exception 'not_your_turn'; end if;
  if p_cell is null or p_cell < 0 or p_cell > 63 then raise exception 'bad_move'; end if;
  b := array(select (e)::int from jsonb_array_elements_text(r.state->'board') e);
  m := (r.state->'marks'->>(auth.uid()::text))::int; om := 3 - m;
  other := case when r.host = auth.uid() then r.guest else r.host end;
  if b[p_cell+1] <> 0 then raise exception 'cell_taken'; end if;
  fl := oth_flips(b, p_cell, m);
  if coalesce(array_length(fl,1),0) = 0 then raise exception 'bad_move'; end if;
  b[p_cell+1] := m;
  foreach f in array fl loop b[f+1] := m; end loop;
  if oth_has_move(b, om) then nxt := other;
  elsif oth_has_move(b, m) then nxt := auth.uid(); passed := other::text;
  else fin := true; end if;
  c1 := (select count(*) from unnest(b) x where x = 1); c2 := (select count(*) from unnest(b) x where x = 2);
  if fin then
    w := case when c1 = c2 then null when (c1 > c2) = ((r.state->'marks'->>(r.host::text))::int = 1) then r.host else r.guest end;
    update rooms set state = jsonb_build_object('board', to_jsonb(b), 'marks', r.state->'marks', 'counts', jsonb_build_object('1', c1, '2', c2),
        'last', jsonb_build_object('cell', p_cell, 'flips', to_jsonb(fl)), 'passed', null),
      status='finished', winner=w, result=case when w is null then 'draw' else 'win' end, turn=null, version=version+1, updated_at=now()
      where id=r.id returning * into r;
  else
    update rooms set state = jsonb_build_object('board', to_jsonb(b), 'marks', r.state->'marks', 'counts', jsonb_build_object('1', c1, '2', c2),
        'last', jsonb_build_object('cell', p_cell, 'flips', to_jsonb(fl)), 'passed', passed),
      turn = nxt, version=version+1, updated_at=now() where id=r.id returning * into r;
  end if;
  return r;
end $$;
revoke execute on function public.init_dots(uuid,uuid,uuid), public.init_oth(uuid,uuid,uuid), public.oth_flips(int[],int,int), public.oth_has_move(int[],int) from anon, authenticated, public;
grant execute on function public.dots_move(uuid,text,int), public.oth_move(uuid,int) to authenticated;
