-- 0025 · Vibe SEO check-ins (docs/plugin-connection-plan.md). Nov 30, 2026.
-- DRAFT: Angel runs it in the Supabase SQL Editor after review.
--
-- 3 new tables + 1 function. No existing table, check or row is changed or deleted; 0 rows affected.
-- RLS on, no policies: server only. The site key is stored ENCRYPTED by the app (AES-256-GCM with VIBE_KEY_SECRET,
-- which is never in the database). No address column; staff names, ClickUp and the raw check-in are never stored.

begin;

-- ---- One row per connected client: its key, when it last checked in, the latest site-wide numbers --------------
create table if not exists public.seo_sites (
  client_id       uuid primary key references public.seo_clients (id) on delete cascade,
  site_id         text not null unique check (site_id ~ '^[0-9a-f]{32}$'),   -- the site the key was made for
  key_cipher      text check (key_cipher is null or char_length(key_cipher) between 40 and 400),   -- encrypted; null = disconnected
  key_last4       text check (key_last4 is null or char_length(key_last4) = 4),
  key_version     integer not null default 0 check (key_version >= 0),       -- +1 on every new key
  key_made_at     timestamptz,
  last_time       bigint,                                                    -- X-Vibe-Time of the last accepted check-in (replay)
  last_body_sha   text check (last_body_sha is null or last_body_sha ~ '^[0-9a-f]{64}$'),
  last_checkin_at timestamptz,
  refused_at      timestamptz,
  refused_reason  text check (refused_reason is null or refused_reason in ('wrong_key', 'bad_time', 'bad_body')),
  vvda_version    text check (vvda_version is null or char_length(vvda_version) <= 20),
  vseo_version    text check (vseo_version is null or char_length(vseo_version) <= 20),
  seo_plugin      text check (seo_plugin is null or char_length(seo_plugin) <= 60),
  summary         jsonb check (summary is null or jsonb_typeof(summary) = 'object'),
  weekly          jsonb check (weekly is null or jsonb_typeof(weekly) = 'object'),
  qa              jsonb check (qa is null or jsonb_typeof(qa) = 'object'),
  dups            jsonb check (dups is null or jsonb_typeof(dups) = 'array'),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check ((key_cipher is null) = (key_last4 is null)),
  check (key_cipher is null or (key_made_at is not null and key_version > 0))
);
alter table public.seo_sites enable row level security;

-- ---- The site's published pages as last sent. A page that stops coming gets gone_on; nothing is deleted. -----------
create table if not exists public.seo_site_pages (
  client_id      uuid not null references public.seo_clients (id) on delete cascade,
  wp_id          bigint not null check (wp_id > 0),
  url            text not null check (char_length(url) between 1 and 500),
  url_key        text not null check (char_length(url_key) between 1 and 500),   -- host + path, no www, no trailing slash
  post_type      text not null default 'page' check (char_length(post_type) <= 40),
  post_status    text not null default 'publish' check (post_status = 'publish'),  -- published only for now
  title          text check (title is null or char_length(title) <= 300),
  seo_title      text check (seo_title is null or char_length(seo_title) <= 300),
  meta           text check (meta is null or char_length(meta) <= 600),
  keyphrase      text check (keyphrase is null or char_length(keyphrase) <= 200),
  score          smallint check (score is null or score between 0 and 100),
  plugin_score   smallint check (plugin_score is null or plugin_score between 0 and 100),
  missing_alt    integer check (missing_alt is null or missing_alt >= 0),         -- from the last QA scan; null = not scanned
  orphan         boolean,
  links_in       integer check (links_in is null or links_in >= 0),
  indexed        boolean,
  last_edited    timestamptz,
  address_hidden boolean not null default false,                                 -- a text looked like an address, left out
  first_seen     timestamptz not null default now(),
  last_seen      timestamptz not null default now(),
  gone_on        timestamptz,
  primary key (client_id, wp_id)
);
create index if not exists seo_site_pages_url on public.seo_site_pages (client_id, url_key);
alter table public.seo_site_pages enable row level security;

-- ---- The check-in log: one small row per accepted check-in (no raw body) ---------------------------------------
create table if not exists public.seo_site_checkins (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references public.seo_clients (id) on delete cascade,
  sent_at       timestamptz not null,
  received_at   timestamptz not null default now(),
  pages_seen    integer check (pages_seen is null or pages_seen >= 0),            -- null = no page list sent
  pages_new     integer not null default 0 check (pages_new >= 0),
  pages_changed integer not null default 0 check (pages_changed >= 0),
  pages_gone    integer not null default 0 check (pages_gone >= 0),
  pages_cut     boolean not null default false,                                   -- the site has more pages than it sends
  score         smallint check (score is null or score between 0 and 100)
);
create index if not exists seo_site_checkins_client on public.seo_site_checkins (client_id, received_at desc);
alter table public.seo_site_checkins enable row level security;

drop trigger if exists seo_sites_touch on public.seo_sites;
create trigger seo_sites_touch before update on public.seo_sites for each row execute function public.seo_touch_updated_at();

-- ---- Saves one verified check-in, all or nothing. The site row is locked, so two at once can't mix. ----------------
-- Returns: saved · duplicate (the same one again) · older (not newer than the last one) · key_changed · not_connected
-- p_pages null = the site sent no page list (pages are left alone). p_cut = the list isn't complete (nothing is marked gone).
create or replace function public.seo_apply_checkin(
  p_client uuid, p_key_version integer, p_time bigint, p_body_sha text, p_site jsonb, p_pages jsonb, p_cut boolean
) returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  s         public.seo_sites%rowtype;
  v_seen    integer;
  v_new     integer := 0;
  v_changed integer := 0;
  v_gone    integer := 0;
begin
  select * into s from public.seo_sites where client_id = p_client for update;
  if not found or s.key_cipher is null then return 'not_connected'; end if;
  if s.key_version <> p_key_version then return 'key_changed'; end if;
  if s.last_time is not null and p_time <= s.last_time then
    if p_time = s.last_time and p_body_sha = s.last_body_sha then return 'duplicate'; end if;
    return 'older';
  end if;

  if p_pages is not null then
    create temporary table _seo_in on commit drop as
      select distinct on (x.wp_id) x.*
      from jsonb_to_recordset(p_pages) as x(
        wp_id bigint, url text, url_key text, post_type text, title text, seo_title text, meta text, keyphrase text,
        score smallint, plugin_score smallint, missing_alt integer, orphan boolean, links_in integer, indexed boolean,
        last_edited timestamptz, address_hidden boolean)
      order by x.wp_id;

    select count(*),
           count(*) filter (where o.wp_id is null),
           count(*) filter (where o.wp_id is not null and (o.gone_on is not null
             or (o.url, o.title, o.seo_title, o.meta, o.keyphrase) is distinct from (n.url, n.title, n.seo_title, n.meta, n.keyphrase)))
      into v_seen, v_new, v_changed
      from pg_temp._seo_in n
      left join public.seo_site_pages o on o.client_id = p_client and o.wp_id = n.wp_id;

    insert into public.seo_site_pages as t
      (client_id, wp_id, url, url_key, post_type, title, seo_title, meta, keyphrase, score, plugin_score, missing_alt,
       orphan, links_in, indexed, last_edited, address_hidden)
    select p_client, n.wp_id, n.url, n.url_key, coalesce(n.post_type, 'page'), n.title, n.seo_title, n.meta, n.keyphrase, n.score,
           n.plugin_score, n.missing_alt, n.orphan, n.links_in, n.indexed, n.last_edited, coalesce(n.address_hidden, false)
      from pg_temp._seo_in n
    on conflict (client_id, wp_id) do update set
      url = excluded.url, url_key = excluded.url_key, post_type = excluded.post_type, title = excluded.title,
      seo_title = excluded.seo_title, meta = excluded.meta, keyphrase = excluded.keyphrase, score = excluded.score,
      plugin_score = excluded.plugin_score, missing_alt = excluded.missing_alt, orphan = excluded.orphan,
      links_in = excluded.links_in, indexed = excluded.indexed, last_edited = excluded.last_edited,
      address_hidden = excluded.address_hidden, last_seen = now(), gone_on = null;

    if not p_cut then
      update public.seo_site_pages t set gone_on = now()
       where t.client_id = p_client and t.gone_on is null
         and not exists (select 1 from pg_temp._seo_in n where n.wp_id = t.wp_id);
      get diagnostics v_gone = row_count;
    end if;
    drop table pg_temp._seo_in;
  end if;

  update public.seo_sites set
    last_time = p_time, last_body_sha = p_body_sha, last_checkin_at = now(),
    vvda_version = p_site ->> 'vvda', vseo_version = p_site ->> 'vseo', seo_plugin = p_site ->> 'seo_plugin',
    summary = nullif(p_site -> 'summary', 'null'::jsonb), weekly = nullif(p_site -> 'weekly', 'null'::jsonb),
    qa = nullif(p_site -> 'qa', 'null'::jsonb), dups = nullif(p_site -> 'dups', 'null'::jsonb)
  where client_id = p_client;

  insert into public.seo_site_checkins (client_id, sent_at, pages_seen, pages_new, pages_changed, pages_gone, pages_cut, score)
  values (p_client, to_timestamp(p_time), v_seen, v_new, v_changed, v_gone, coalesce(p_cut, false), (p_site -> 'summary' ->> 'score')::smallint);
  return 'saved';
end;
$$;
revoke all on function public.seo_apply_checkin(uuid, integer, bigint, text, jsonb, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.seo_apply_checkin(uuid, integer, bigint, text, jsonb, jsonb, boolean) to service_role;

commit;
