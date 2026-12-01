-- 0026 · a client's staging site + moving to a new domain (docs/staging-site-plan.md). Dec 2, 2026.
-- DRAFT: Angel runs it in the Supabase SQL Editor after review. All or nothing; running it twice changes nothing (it
-- stops at the first line). Only seo_ tables.
--
-- 0 rows deleted. Every existing row of seo_sites becomes kind 'live'; every row of seo_site_pages and
-- seo_site_checkins gets the id of its site. The app that's live now keeps working on it (it only knows live sites),
-- so this runs BEFORE the new code goes to main.

begin;

-- ---- Sites: one live and at most one staging site in use per client. The live site's URL stays in seo_clients. ------
-- A staging site that was removed is kept (hidden) with its pages and check-ins unless Angel chooses to clear it.
alter table public.seo_sites
  add column id uuid not null default gen_random_uuid(),
  add column kind text not null default 'live' check (kind in ('live', 'staging')),
  add column site_url text check (site_url is null or char_length(site_url) <= 300),
  add column removed_at timestamptz,
  add column removed_why text check (removed_why is null or removed_why in ('removed', 'launched')),
  add constraint seo_sites_staging_url check (kind = 'live' or site_url is not null),
  add constraint seo_sites_removed check ((removed_at is null) = (removed_why is null)
    and (removed_at is null or (kind = 'staging' and key_cipher is null)));
alter table public.seo_sites drop constraint seo_sites_pkey, add primary key (id);
alter table public.seo_sites drop constraint seo_sites_site_id_key;
create unique index seo_sites_one_live on public.seo_sites (client_id) where kind = 'live';
create unique index seo_sites_one_staging on public.seo_sites (client_id) where kind = 'staging' and removed_at is null;
create unique index seo_sites_address on public.seo_sites (site_id) where removed_at is null;

-- ---- Pages and check-ins belong to a site (clearing a site removes its own only) -----------------------------------
alter table public.seo_site_pages add column site uuid references public.seo_sites (id) on delete cascade;
update public.seo_site_pages p set site = s.id from public.seo_sites s where s.client_id = p.client_id;
alter table public.seo_site_pages alter column site set not null;
alter table public.seo_site_pages drop constraint seo_site_pages_pkey, add primary key (site, wp_id);
create index seo_site_pages_site_url on public.seo_site_pages (site, url_key);

alter table public.seo_site_checkins add column site uuid references public.seo_sites (id) on delete cascade;
update public.seo_site_checkins k set site = s.id from public.seo_sites s where s.client_id = k.client_id;
alter table public.seo_site_checkins alter column site set not null;
create index seo_site_checkins_site on public.seo_site_checkins (site, received_at desc);

-- ---- Where a client was before: old links, files and CSVs are still found -------------------------------------------
create table public.seo_site_moves (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references public.seo_clients (id) on delete cascade,
  what          text not null check (what in ('domain', 'launch')),
  from_site_id  text not null check (from_site_id ~ '^[0-9a-f]{32}$'),
  from_url      text not null check (char_length(from_url) <= 300),
  to_site_id    text not null check (to_site_id ~ '^[0-9a-f]{32}$'),
  to_url        text not null check (char_length(to_url) <= 300),
  moved_at      timestamptz not null default now()
);
create index seo_site_moves_client on public.seo_site_moves (client_id, moved_at desc);
create index seo_site_moves_from on public.seo_site_moves (from_site_id);
alter table public.seo_site_moves enable row level security;

-- ---- Saves one verified check-in for one site (0025's function, per site) ------------------------------------------
-- New: the log also counts a page whose noindex was switched on or off.
create function public.seo_apply_site_checkin(
  p_site_row uuid, p_key_version integer, p_time bigint, p_body_sha text, p_site jsonb, p_pages jsonb, p_cut boolean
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
  select * into s from public.seo_sites where id = p_site_row for update;
  if not found or s.key_cipher is null or s.removed_at is not null then return 'not_connected'; end if;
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
             or (o.url, o.title, o.seo_title, o.meta, o.keyphrase) is distinct from (n.url, n.title, n.seo_title, n.meta, n.keyphrase)
             or (o.indexed is not null and n.indexed is not null and o.indexed <> n.indexed)))
      into v_seen, v_new, v_changed
      from pg_temp._seo_in n
      left join public.seo_site_pages o on o.site = s.id and o.wp_id = n.wp_id;

    insert into public.seo_site_pages as t
      (site, client_id, wp_id, url, url_key, post_type, title, seo_title, meta, keyphrase, score, plugin_score, missing_alt,
       orphan, links_in, indexed, last_edited, address_hidden)
    select s.id, s.client_id, n.wp_id, n.url, n.url_key, coalesce(n.post_type, 'page'), n.title, n.seo_title, n.meta, n.keyphrase,
           n.score, n.plugin_score, n.missing_alt, n.orphan, n.links_in, n.indexed, n.last_edited, coalesce(n.address_hidden, false)
      from pg_temp._seo_in n
    on conflict (site, wp_id) do update set
      url = excluded.url, url_key = excluded.url_key, post_type = excluded.post_type, title = excluded.title,
      seo_title = excluded.seo_title, meta = excluded.meta, keyphrase = excluded.keyphrase, score = excluded.score,
      plugin_score = excluded.plugin_score, missing_alt = excluded.missing_alt, orphan = excluded.orphan,
      links_in = excluded.links_in, indexed = excluded.indexed, last_edited = excluded.last_edited,
      address_hidden = excluded.address_hidden, last_seen = now(), gone_on = null;

    if not p_cut then
      update public.seo_site_pages t set gone_on = now()
       where t.site = s.id and t.gone_on is null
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
  where id = s.id;

  insert into public.seo_site_checkins (site, client_id, sent_at, pages_seen, pages_new, pages_changed, pages_gone, pages_cut, score)
  values (s.id, s.client_id, to_timestamp(p_time), v_seen, v_new, v_changed, v_gone, coalesce(p_cut, false), (p_site -> 'summary' ->> 'score')::smallint);
  return 'saved';
end;
$$;

-- 0025's function stays for the app that's live now: same name and arguments, the client's live site.
create or replace function public.seo_apply_checkin(
  p_client uuid, p_key_version integer, p_time bigint, p_body_sha text, p_site jsonb, p_pages jsonb, p_cut boolean
) returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_site uuid;
begin
  select id into v_site from public.seo_sites where client_id = p_client and kind = 'live';
  if v_site is null then return 'not_connected'; end if;
  return public.seo_apply_site_checkin(v_site, p_key_version, p_time, p_body_sha, p_site, p_pages, p_cut);
end;
$$;

-- ---- Moves a client to a new domain, all or nothing. Every keyword, page, report, number and check-in stays. --------
-- p_urls = [{id, old, new}]: the planned pages' URLs Angel ticked (changed only if they still hold the old one).
-- Returns: moved · changed (someone edited the client meanwhile) · taken (another client or site in use has that address)
create function public.seo_move_domain(p_client uuid, p_from text, p_to text, p_to_url text, p_urls jsonb) returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  c public.seo_clients%rowtype;
begin
  select * into c from public.seo_clients where id = p_client for update;
  if not found or c.site_id <> p_from or p_from = p_to then return 'changed'; end if;
  if exists (select 1 from public.seo_clients where site_id = p_to)
     or exists (select 1 from public.seo_sites where site_id = p_to and removed_at is null) then return 'taken'; end if;

  insert into public.seo_site_moves (client_id, what, from_site_id, from_url, to_site_id, to_url)
  values (p_client, 'domain', p_from, c.site_url, p_to, p_to_url);
  update public.seo_clients set site_id = p_to, site_url = p_to_url where id = p_client;
  -- The key was made for the old address: the site needs a new one. Its numbers and pages stay.
  update public.seo_sites set site_id = p_to, key_cipher = null, key_last4 = null, refused_at = null, refused_reason = null
   where client_id = p_client and kind = 'live';
  update public.seo_pages p set url = x.new
    from jsonb_to_recordset(coalesce(p_urls, '[]'::jsonb)) as x(id uuid, old text, new text)
   where p.id = x.id and p.client_id = p_client and p.url = x.old;
  return 'moved';
end;
$$;

revoke all on function public.seo_apply_site_checkin(uuid, integer, bigint, text, jsonb, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.seo_apply_checkin(uuid, integer, bigint, text, jsonb, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.seo_move_domain(uuid, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.seo_apply_site_checkin(uuid, integer, bigint, text, jsonb, jsonb, boolean) to service_role;
grant execute on function public.seo_apply_checkin(uuid, integer, bigint, text, jsonb, jsonb, boolean) to service_role;
grant execute on function public.seo_move_domain(uuid, text, text, text, jsonb) to service_role;

commit;
