# Access control example

This is an example of the row-level security pattern I use in my apps. The table
names, columns and policy names below are made up for illustration. This is not
the production schema of this app, and it is not the set of policies that run on
my project. Those stay private.

## The tables

```sql
-- A room. The row itself is not a secret. The question is who may see it.
create table rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid not null references auth.users (id)
);

-- Who belongs to which room. Every other check leans on this table.
create table room_members (
  room_id uuid not null references rooms (id) on delete cascade,
  user_id uuid not null references auth.users (id),
  primary key (room_id, user_id)
);

-- With RLS off, the table is open to anyone holding the public key.
-- Turning it on means no row comes back unless a policy allows it.
alter table rooms enable row level security;
alter table room_members enable row level security;

-- Read a room only if the caller is a member of it.
-- Stops a stranger with the public key from listing every room.
create policy rooms_select_members on rooms
  for select
  using (
    exists (
      select 1 from room_members m
      where m.room_id = rooms.id
        and m.user_id = auth.uid()
    )
  );

-- Create a room only as yourself.
-- Stops a client from inserting a room under someone else's owner_id.
create policy rooms_insert_own on rooms
  for insert
  with check (owner_id = auth.uid());
```

## Why it matters

The key that ships inside the app is public. Anyone can copy it and talk to the
database directly, with no app in the way. That makes the rules in the database
the only thing between one user and another user's rows. RLS off means the table
is open to whoever holds that key. RLS on with no policy means nothing gets
through except the service role.

## What this pattern defends against

- someone else's rows by id. The policy filters by membership instead of trusting the id the client sent, so swapping an id in a request returns nothing rather than another user's row.
- a blocked user reading your profile. A block check inside the read policy makes that user's query come back empty, even though the row still exists in the table.
- an expired row brought back to life. If expiry is a column, the policy can compare it to now(), so a client that ignores the field still gets nothing.
