-- Mancala (Kalah): pits 0-5 host, 6 host store, 7-12 guest pits, 13 guest store
create or replace function public.init_man(p_host uuid, p_guest uuid, p_first uuid) returns jsonb language sql as $$
  select jsonb_build_object('board', jsonb_build_array(4,4,4,4,4,4,0,4,4,4,4,4,4,0), 'last', null) $$;

create or replace function public.man_move(p_room uuid, p_pit int) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; b int[]; i int; n int; lo int; own_store int; opp_store int; other uuid; extra boolean := false;
  top int; bot int; hs int; gs int; w uuid; fin boolean := false; first_i int;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'man' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.turn <> auth.uid() then raise exception 'not_your_turn'; end if;
  if p_pit is null or p_pit < 0 or p_pit > 5 then raise exception 'bad_move'; end if;
  select array_agg(e::int order by o) into b from jsonb_array_elements_text(r.state->'board') with ordinality t(e,o);
  if r.host = auth.uid() then lo := 0; own_store := 6; opp_store := 13;
  else lo := 7; own_store := 13; opp_store := 6; end if;
  other := case when r.host = auth.uid() then r.guest else r.host end;
  i := lo + p_pit; first_i := i;
  n := b[i+1];
  if n = 0 then raise exception 'bad_move'; end if;
  b[i+1] := 0;
  while n > 0 loop
    i := (i + 1) % 14;
    if i = opp_store then continue; end if;
    b[i+1] := b[i+1] + 1; n := n - 1;
  end loop;
  if i = own_store then extra := true;
  elsif i >= lo and i < lo + 6 and b[i+1] = 1 and b[(12-i)+1] > 0 then
    b[own_store+1] := b[own_store+1] + 1 + b[(12-i)+1];
    b[i+1] := 0; b[(12-i)+1] := 0;
  end if;
  top := b[1]+b[2]+b[3]+b[4]+b[5]+b[6];
  bot := b[8]+b[9]+b[10]+b[11]+b[12]+b[13];
  if top = 0 or bot = 0 then
    b[7] := b[7] + top; b[14] := b[14] + bot;
    b[1]:=0;b[2]:=0;b[3]:=0;b[4]:=0;b[5]:=0;b[6]:=0;b[8]:=0;b[9]:=0;b[10]:=0;b[11]:=0;b[12]:=0;b[13]:=0;
    fin := true;
  end if;
  if fin then
    hs := b[7]; gs := b[14];
    w := case when hs > gs then r.host when gs > hs then r.guest else null end;
    update rooms set state = jsonb_build_object('board', to_jsonb(b), 'last', jsonb_build_object('pit', first_i, 'by', auth.uid())),
      status='finished', winner=w, result=case when w is null then 'draw' else 'win' end, turn=null, version=version+1, updated_at=now()
      where id=r.id returning * into r;
  else
    update rooms set state = jsonb_build_object('board', to_jsonb(b), 'last', jsonb_build_object('pit', first_i, 'by', auth.uid())),
      turn = case when extra then auth.uid() else other end, version=version+1, updated_at=now()
      where id=r.id returning * into r;
  end if;
  return r;
end $$;
revoke execute on function public.init_man(uuid,uuid,uuid) from anon, authenticated, public;
grant execute on function public.man_move(uuid,int) to authenticated;
