-- Cleanup of old rooms. Child tables (messages, secrets, answers) cascade.
-- Never deletes a game that was updated in the last 24 hours, so active games are safe.
create or replace function public.purge_rooms() returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from rooms where
       (status = 'waiting'  and updated_at < now() - interval '3 hours')
    or (status = 'finished' and updated_at < now() - interval '2 days')
    or (status = 'playing'  and updated_at < now() - interval '1 day');
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.purge_rooms() from anon, authenticated, public;

-- Schedule hourly if pg_cron can be enabled; otherwise run select public.purge_rooms(); by hand.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('purge-rooms', '17 * * * *', 'select public.purge_rooms()');
exception when others then
  raise notice 'pg_cron not enabled: %', sqlerrm;
end $$;
