-- 0031 · Hub Overview "All visitors · 6 weeks": a weekly history of the visitors each live site's Vibe SEO check-in
-- sends. (0030 was the client color column, taken out before it ran: colors are kept in the browser.)
-- DRAFT: Angel runs it in the Supabase SQL Editor after review.
--
-- 1 new table. No existing table, check or row is changed or deleted; 0 rows affected.
-- RLS on, no policies: server only (same as every seo_ table).
--
-- How it fills: every saved check-in that has weekly visitors upserts the row for its calendar week (Monday start,
-- agency time). The plugin's "week" is the 7 days ending at the check-in, so a later check-in in the same week replaces
-- the row: a finished week keeps the 7 days ending on its last check-in. Nothing is back-filled (no history exists).

begin;

create table if not exists public.seo_site_visit_weeks (
  site        uuid not null references public.seo_sites (id) on delete cascade,
  client_id   uuid not null references public.seo_clients (id) on delete cascade,
  week_start  date not null check (extract(isodow from week_start) = 1),   -- a Monday
  period_from timestamptz,                                                 -- the 7 days the site counted
  period_to   timestamptz,
  visitors    integer check (visitors is null or visitors >= 0),
  views       integer check (views is null or views >= 0),
  received_at timestamptz not null default now(),
  primary key (site, week_start)
);
create index if not exists seo_site_visit_weeks_week on public.seo_site_visit_weeks (week_start desc);
create index if not exists seo_site_visit_weeks_client on public.seo_site_visit_weeks (client_id);
alter table public.seo_site_visit_weeks enable row level security;

commit;
