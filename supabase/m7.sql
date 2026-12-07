-- only recently active unfinished rooms count toward the limit
create or replace function public.create_room(p_game text) returns public.rooms
language plpgsql security definer set search_path = public as $$
declare me profiles; r rooms;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into me from profiles where id = auth.uid();
  if not found then raise exception 'no_profile'; end if;
  if not game_ok(p_game) then raise exception 'unknown_game'; end if;
  if (select count(*) from rooms where host = auth.uid() and status <> 'finished' and updated_at > now() - interval '10 minutes') >= 6 then
    raise exception 'too_many_rooms';
  end if;
  insert into rooms(code, game, host, host_name, state) values (gen_room_code(), p_game, auth.uid(), me.display_name, '{}'::jsonb) returning * into r;
  return r;
end $$;
