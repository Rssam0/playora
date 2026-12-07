-- Backgammon: must play as many dice as possible; if only one die can be played, the larger one.
alter function public.bg_legal(int[],int[],int[],int,int[]) rename to bg_legal0;

create or replace function public.bg_apply(p_board int[], p_bar int[], p_off int[], p_s int, p_from int, p_dst int, out nb int[], out nbar int[], out noff int[])
language plpgsql immutable as $$
declare me int := case when p_s = 1 then 1 else 2 end; i int; k int;
begin
  nb := p_board; nbar := p_bar; noff := p_off;
  if p_from = 24 then nbar[me] := nbar[me] - 1;
  else i := case when p_s = 1 then p_from else 23 - p_from end; nb[i+1] := nb[i+1] - p_s; end if;
  if p_dst < 0 then noff[me] := noff[me] + 1;
  else
    k := case when p_s = 1 then p_dst else 23 - p_dst end;
    if nb[k+1] = -p_s then nb[k+1] := 0; nbar[3 - me] := nbar[3 - me] + 1; end if;
    nb[k+1] := nb[k+1] + p_s;
  end if;
end $$;

create or replace function public.bg_rest(p_dice int[], p_die int) returns int[]
language plpgsql immutable as $$
declare d int; r int[] := '{}'; done boolean := false;
begin
  foreach d in array p_dice loop
    if d = p_die and not done then done := true; else r := r || d; end if;
  end loop;
  return r;
end $$;

create or replace function public.bg_maxuse(p_board int[], p_bar int[], p_off int[], p_s int, p_dice int[]) returns int
language plpgsql immutable as $$
declare lg jsonb; e jsonb; best int := 0; v int; a record; seen text[] := '{}'; key text;
begin
  if array_length(p_dice, 1) is null then return 0; end if;
  lg := bg_legal0(p_board, p_bar, p_off, p_s, p_dice);
  for e in select * from jsonb_array_elements(lg) loop
    key := (e->>0) || ':' || (e->>1);
    if key = any(seen) then continue; end if;
    seen := seen || key;
    select * into a from bg_apply(p_board, p_bar, p_off, p_s, (e->>0)::int, (e->>2)::int);
    v := 1 + bg_maxuse(a.nb, a.nbar, a.noff, p_s, bg_rest(p_dice, (e->>1)::int));
    if v > best then best := v; end if;
    if best = array_length(p_dice, 1) then exit; end if;
  end loop;
  return best;
end $$;

create or replace function public.bg_legal(p_board int[], p_bar int[], p_off int[], p_s int, p_dice int[]) returns jsonb
language plpgsql immutable as $$
declare lg jsonb; e jsonb; res jsonb := '[]'::jsonb; mu int; a record; big int; res2 jsonb := '[]'::jsonb; nd int;
begin
  lg := bg_legal0(p_board, p_bar, p_off, p_s, p_dice);
  if jsonb_array_length(lg) = 0 then return lg; end if;
  mu := bg_maxuse(p_board, p_bar, p_off, p_s, p_dice);
  for e in select * from jsonb_array_elements(lg) loop
    select * into a from bg_apply(p_board, p_bar, p_off, p_s, (e->>0)::int, (e->>2)::int);
    if 1 + bg_maxuse(a.nb, a.nbar, a.noff, p_s, bg_rest(p_dice, (e->>1)::int)) = mu then res := res || jsonb_build_array(e); end if;
  end loop;
  select count(distinct x) into nd from unnest(p_dice) x;
  if mu = 1 and nd = 2 then
    select max(x) into big from unnest(p_dice) x;
    for e in select * from jsonb_array_elements(res) loop
      if (e->>1)::int = big then res2 := res2 || jsonb_build_array(e); end if;
    end loop;
    if jsonb_array_length(res2) > 0 then res := res2; end if;
  end if;
  return res;
end $$;

revoke execute on function public.bg_legal0(int[],int[],int[],int,int[]), public.bg_apply(int[],int[],int[],int,int,int), public.bg_rest(int[],int), public.bg_maxuse(int[],int[],int[],int,int[]), public.bg_legal(int[],int[],int[],int,int[]) from anon, authenticated, public;

-- self tests: abort the migration if the rule is wrong
do $$
declare b int[]; r jsonb;
begin
  -- single host checker at q7. Opp blocks q0: only one die playable either way, larger (6) must be used.
  b := array_fill(0, array[24]); b[8] := 1; b[1] := -2;
  r := bg_legal(b, '{0,0}', '{0,0}', 1, array[6,1]);
  if r <> '[[7,6,1]]'::jsonb then raise exception 'selftest1 %', r; end if;
  -- opp blocks q1: die 6 first is blocked, so only die 1 first lets both dice be played.
  b := array_fill(0, array[24]); b[8] := 1; b[2] := -2;
  r := bg_legal(b, '{0,0}', '{0,0}', 1, array[6,1]);
  if r <> '[[7,1,6]]'::jsonb then raise exception 'selftest2 %', r; end if;
  -- doubles: four moves possible
  b := array_fill(0, array[24]); b[24] := 1; b[8] := 1;
  r := bg_legal(b, '{0,0}', '{0,0}', 1, array[1,1,1,1]);
  if jsonb_array_length(r) = 0 then raise exception 'selftest3'; end if;
end $$;
