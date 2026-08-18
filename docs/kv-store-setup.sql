-- Run this once in your Supabase project's SQL editor (Supabase dashboard
-- -> SQL Editor -> New query) after connecting the Supabase integration to
-- this Vercel project. It creates the single table lib/storage/kv.ts reads
-- and writes for concept storage, anonymous-trial tracking, and monthly
-- usage counts (see that file's top comment for the full explanation).
--
-- Safe to re-run: IF NOT EXISTS guards mean running this twice does nothing
-- the second time.

create table if not exists kv_store (
  key text primary key,
  value jsonb not null,
  expires_at timestamptz
);

-- Not required for correctness (kv.ts checks expiry in application code),
-- but makes a future cleanup job (e.g. "delete where expires_at < now()")
-- cheap if one gets added later. See lib/storage/kv.ts for why Postgres
-- doesn't expire these rows on its own the way Redis would.
create index if not exists kv_store_expires_at_idx on kv_store (expires_at);

-- No Row Level Security policy is added here on purpose: lib/storage/kv.ts
-- connects using the Supabase service role key (server-side only, never
-- exposed to the browser), which bypasses RLS entirely. If you later add
-- other tables that ARE queried from client-side code, those need their
-- own RLS policies — this table does not, because nothing but this
-- server-only file ever touches it.
