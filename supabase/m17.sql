-- Backgammon (bg). board[0..23]: host checkers positive, guest negative.
-- Each player moves in own coordinates q: host q=idx, guest q=23-idx; moves go to lower q; home q 0..5; bar entry with die d lands on q=24-d.
create or replace function public.bg_legal(p_board int[], p_bar int[], p_off int[], p_s int, p_dice int[]) returns jsonb
language plpgsql immutable as $$
declare res jsonb := '[]'::jsonb; d int; q int; dst int; my int; opp int; i int; mybar int; allhome boolean; higher boolean; k int; seen int[] := '{}';
begin
  mybar := case when p_s = 1 then p_bar[1] else p_bar[2] end;
  allhome := mybar = 0;
  if allhome then
    for q in 6..23 loop
      i := case when p_s = 1 then q else 23 - q end;
      if p_s * p_board[i + 1] > 0 then allhome := false; end if;
    end loop;
  end if;
  foreach d in array p_dice loop
    if d = any(seen) then continue; end if;
    seen := seen || d;
    if mybar > 0 then
      dst := 24 - d; i := case when p_s = 1 then dst else 23 - dst end;
      if -p_s * p_board[i + 1] < 2 then res := res || jsonb_build_array(jsonb_build_array(24, d, dst)); end if;
    else
      for q in 0..23 loop
        i := case when p_s = 1 then q else 23 - q end;
        if p_s * p_board[i + 1] <= 0 then continue; end if;
        dst := q - d;
        if dst >= 0 then
          k := case when p_s = 1 then dst else 23 - dst end;
          if -p_s * p_board[k + 1] < 2 then res := res || jsonb_build_array(jsonb_build_array(q, d, dst)); end if;
        elsif allhome then
          if dst = -1 then res := res || jsonb_build_array(jsonb_build_array(q, d, -1));
          else
            higher := false;
            for k in q + 1..5 loop
              if p_s * p_board[case when p_s = 1 then k else 23 - k end + 1] > 0 then higher := true; end if;
            end loop;
            if not higher then res := res || jsonb_build_array(jsonb_build_array(q, d, -1)); end if;
          end if;
        end if;
      end loop;
    end if;
  end loop;
  return res;
end $$;


create or replace function public.bg_arr(j jsonb) returns int[] language sql immutable as $$
  select coalesce(array_agg(x::int order by ord), '{}') from jsonb_array_elements_text(j) with ordinality t(x, ord) $$;

create or replace function public.init_bg(p_host uuid, p_guest uuid, p_first uuid) returns jsonb language sql as $$
  select jsonb_build_object('phase','roll',
    'board', to_jsonb(array[-2,0,0,0,0,5,0,3,0,0,0,-5,5,0,0,0,-3,0,-5,0,0,0,0,2]),
    'bar', '[0,0]'::jsonb, 'off', '[0,0]'::jsonb, 'dice','[]'::jsonb, 'legal','[]'::jsonb) $$;

create or replace function public.bg_roll(p_room uuid) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; s int; a int; b int; dice int[]; lg jsonb; opp uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'bg' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.state->>'phase' <> 'roll' then raise exception 'bad_phase'; end if;
  if r.turn <> auth.uid() then raise exception 'not_your_turn'; end if;
  s := case when r.host = auth.uid() then 1 else -1 end;
  opp := case when s = 1 then r.guest else r.host end;
  a := floor(random()*6)::int + 1; b := floor(random()*6)::int + 1;
  dice := case when a = b then array[a,a,a,a] else array[a,b] end;
  lg := bg_legal(bg_arr(r.state->'board'), bg_arr(r.state->'bar'), bg_arr(r.state->'off'), s, dice);
  if jsonb_array_length(lg) = 0 then
    r.state := r.state || jsonb_build_object('phase','roll','dice','[]'::jsonb,'legal','[]'::jsonb,
      'last', jsonb_build_object('by', auth.uid(), 'dice', to_jsonb(dice), 'pass', true));
    update rooms set state = r.state, turn = opp, version = version + 1, updated_at = now() where id = r.id returning * into r;
  else
    r.state := r.state || jsonb_build_object('phase','move','dice',to_jsonb(dice),'legal',lg,
      'last', jsonb_build_object('by', auth.uid(), 'dice', to_jsonb(dice), 'pass', false));
    update rooms set state = r.state, version = version + 1, updated_at = now() where id = r.id returning * into r;
  end if;
  return r;
end $$;

create or replace function public.bg_move(p_room uuid, p_from int, p_die int) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; s int; me int; board int[]; bar int[]; off int[]; dice int[]; dst int; i int; k int; lg jsonb; opp uuid; okm boolean := false; e jsonb; nd int[]; removed boolean := false; d int; hit boolean := false;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'bg' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.state->>'phase' <> 'move' then raise exception 'bad_phase'; end if;
  if r.turn <> auth.uid() then raise exception 'not_your_turn'; end if;
  s := case when r.host = auth.uid() then 1 else -1 end; me := case when s = 1 then 1 else 2 end;
  opp := case when s = 1 then r.guest else r.host end;
  board := bg_arr(r.state->'board'); bar := bg_arr(r.state->'bar'); off := bg_arr(r.state->'off'); dice := bg_arr(r.state->'dice');
  for e in select * from jsonb_array_elements(r.state->'legal') loop
    if (e->>0)::int = p_from and (e->>1)::int = p_die then okm := true; dst := (e->>2)::int; end if;
  end loop;
  if not okm then raise exception 'bad_move'; end if;
  if p_from = 24 then bar[me] := bar[me] - 1;
  else i := case when s = 1 then p_from else 23 - p_from end; board[i+1] := board[i+1] - s; end if;
  if dst < 0 then off[me] := off[me] + 1;
  else
    k := case when s = 1 then dst else 23 - dst end;
    if board[k+1] = -s then board[k+1] := 0; bar[3 - me] := bar[3 - me] + 1; hit := true; end if;
    board[k+1] := board[k+1] + s;
  end if;
  foreach d in array dice loop
    if d = p_die and not removed then removed := true; else nd := nd || d; end if;
  end loop;
  nd := coalesce(nd, '{}');
  r.state := r.state || jsonb_build_object('board', to_jsonb(board), 'bar', to_jsonb(bar), 'off', to_jsonb(off),
    'last', jsonb_build_object('by', auth.uid(), 'from', p_from, 'to', dst, 'die', p_die, 'hit', hit, 'dice', r.state->'last'->'dice'));
  if off[me] >= 15 then
    r.state := r.state || jsonb_build_object('phase','over','dice','[]'::jsonb,'legal','[]'::jsonb);
    update rooms set state = r.state, status = 'finished', winner = auth.uid(), result = 'win', turn = null, version = version + 1, updated_at = now() where id = r.id returning * into r;
    return r;
  end if;
  lg := case when array_length(nd,1) is null then '[]'::jsonb else bg_legal(board, bar, off, s, nd) end;
  if jsonb_array_length(lg) = 0 then
    r.state := r.state || jsonb_build_object('phase','roll','dice','[]'::jsonb,'legal','[]'::jsonb);
    update rooms set state = r.state, turn = opp, version = version + 1, updated_at = now() where id = r.id returning * into r;
  else
    r.state := r.state || jsonb_build_object('dice', to_jsonb(nd), 'legal', lg);
    update rooms set state = r.state, version = version + 1, updated_at = now() where id = r.id returning * into r;
  end if;
  return r;
end $$;

revoke execute on function public.bg_legal(int[],int[],int[],int,int[]), public.bg_arr(jsonb), public.init_bg(uuid,uuid,uuid) from anon, authenticated, public;
grant execute on function public.bg_roll(uuid), public.bg_move(uuid,int,int) to authenticated;
