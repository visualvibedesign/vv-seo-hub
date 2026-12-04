-- 0028 · page views per page from the site's own counter (Vibe SEO 1.4.0+ `pages[].views30`). Dec 4, 2026.
-- Plan: docs/vibe-seo-1.4.0-leads-ai-page-visits.md §4 + docs/vibe-seo-show-more-checkin-data.md (step D).
-- DRAFT: Angel runs it in the Supabase SQL Editor after review. All or nothing. Running it twice changes nothing.
-- Only seo_ tables.
--
-- 0 rows deleted, 0 rows changed: the 124 rows of seo_site_pages get two empty (null) columns. They fill in from
-- each site's next check-in. null = the site didn't send it (counter off / older plugin), never 0.
-- Runs BEFORE the checkin-more-2 code goes to main (the new Site check reads these columns). The app that's live
-- now keeps working after it: it doesn't read them, and the check-in function still takes the same arguments.

begin;

-- ---- Two numbers per page: page views in the last 30 days and in the 30 before (same days as weekly.days30) -------
alter table public.seo_site_pages
  add column if not exists views30 integer,
  add column if not exists views30_before integer;

alter table public.seo_site_pages drop constraint if exists seo_site_pages_views30_check;
alter table public.seo_site_pages add constraint seo_site_pages_views30_check check (
  (views30 is null or views30 >= 0)
  and (views30_before is null or views30_before >= 0)
  and (views30_before is null or views30 is not null) -- "before" never without "now"
);

-- ---- Saves one verified check-in for one site: 0026's function + the two columns ---------------------------------
-- Same name, arguments and result, so `create or replace` keeps it in place. Only changes from 0026:
-- the page list reads views30 / views30_before and saves them. A change in views alone doesn't count as a changed
-- page in the check-in log (only url, titles, meta, keyphrase and noindex do, as before).
create or replace function public.seo_apply_site_checkin(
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
        last_edited timestamptz, address_hidden boolean, views30 integer, views30_before integer)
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
       orphan, links_in, indexed, last_edited, address_hidden, views30, views30_before)
    select s.id, s.client_id, n.wp_id, n.url, n.url_key, coalesce(n.post_type, 'page'), n.title, n.seo_title, n.meta, n.keyphrase,
           n.score, n.plugin_score, n.missing_alt, n.orphan, n.links_in, n.indexed, n.last_edited, coalesce(n.address_hidden, false),
           n.views30, case when n.views30 is null then null else n.views30_before end
      from pg_temp._seo_in n
    on conflict (site, wp_id) do update set
      url = excluded.url, url_key = excluded.url_key, post_type = excluded.post_type, title = excluded.title,
      seo_title = excluded.seo_title, meta = excluded.meta, keyphrase = excluded.keyphrase, score = excluded.score,
      plugin_score = excluded.plugin_score, missing_alt = excluded.missing_alt, orphan = excluded.orphan,
      links_in = excluded.links_in, indexed = excluded.indexed, last_edited = excluded.last_edited,
      address_hidden = excluded.address_hidden, views30 = excluded.views30, views30_before = excluded.views30_before,
      last_seen = now(), gone_on = null;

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

-- Same as 0026: server only.
revoke all on function public.seo_apply_site_checkin(uuid, integer, bigint, text, jsonb, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.seo_apply_site_checkin(uuid, integer, bigint, text, jsonb, jsonb, boolean) to service_role;

commit;
