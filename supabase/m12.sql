-- Higher / Lower: one shared secret number 1-100, players alternate guesses, 7 guesses each.
create table if not exists public.hl_secrets (room uuid primary key references public.rooms(id) on delete cascade, n int not null);
alter table public.hl_secrets enable row level security;
revoke all on public.hl_secrets from anon, authenticated;

create or replace function public.init_hl(p_host uuid, p_guest uuid, p_first uuid) returns jsonb language sql as $$
  select jsonb_build_object('lo', 1, 'hi', 100, 'max', 7, 'guesses', '[]'::jsonb, 'last', null) $$;

create or replace function public.hl_guess(p_room uuid, p_n int) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare r rooms; sec int; other uuid; d text; g jsonb; lo int; hi int; mine int; theirs int; mx int; hd int; gd int; w uuid; s jsonb;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into r from rooms where id = p_room for update;
  if not found or (r.host <> auth.uid() and r.guest <> auth.uid()) then raise exception 'not_in_room'; end if;
  if r.game <> 'hl' or r.status <> 'playing' then raise exception 'not_playing'; end if;
  if r.turn <> auth.uid() then raise exception 'not_your_turn'; end if;
  if p_n is null or p_n < 1 or p_n > 100 then raise exception 'bad_move'; end if;
  select n into sec from hl_secrets where room = p_room;
  if sec is null then sec := 1 + floor(random() * 100)::int; insert into hl_secrets(room, n) values (p_room, sec); end if;
  other := case when r.host = auth.uid() then r.guest else r.host end;
  s := r.state; lo := (s->>'lo')::int; hi := (s->>'hi')::int; mx := (s->>'max')::int;
  d := case when p_n = sec then 'hit' when p_n < sec then 'higher' else 'lower' end;
  if d = 'higher' and p_n + 1 > lo then lo := p_n + 1; end if;
  if d = 'lower' and p_n - 1 < hi then hi := p_n - 1; end if;
  g := (s->'guesses') || jsonb_build_array(jsonb_build_object('by', auth.uid(), 'n', p_n, 'd', d));
  s := s || jsonb_build_object('lo', lo, 'hi', hi, 'guesses', g, 'last', jsonb_build_object('by', auth.uid(), 'n', p_n, 'd', d));
  select count(*) into mine from jsonb_array_elements(g) e where (e->>'by')::uuid = auth.uid();
  select count(*) into theirs from jsonb_array_elements(g) e where (e->>'by')::uuid = other;
  if d = 'hit' then
    update rooms set state = s || jsonb_build_object('secret', sec), status='finished', winner=auth.uid(), result='win', turn=null, version=version+1, updated_at=now() where id=r.id returning * into r;
  elsif mine >= mx and theirs >= mx then
    select coalesce(min(abs((e->>'n')::int - sec)), 999) into hd from jsonb_array_elements(g) e where (e->>'by')::uuid = r.host;
    select coalesce(min(abs((e->>'n')::int - sec)), 999) into gd from jsonb_array_elements(g) e where (e->>'by')::uuid = r.guest;
    w := case when hd < gd then r.host when gd < hd then r.guest else null end;
    update rooms set state = s || jsonb_build_object('secret', sec), status='finished', winner=w, result=case when w is null then 'draw' else 'win' end, turn=null, version=version+1, updated_at=now() where id=r.id returning * into r;
  else
    update rooms set state = s, turn = other, version=version+1, updated_at=now() where id=r.id returning * into r;
  end if;
  return r;
end $$;
revoke execute on function public.init_hl(uuid,uuid,uuid) from anon, authenticated, public;
grant execute on function public.hl_guess(uuid,int) to authenticated;
