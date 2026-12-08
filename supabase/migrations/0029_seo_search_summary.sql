-- 0029 · Overview › Search: Claude's bullet summary of the Search Console numbers is saved as seo_autofill kind
-- 'search_summary' (item_count 0, so it never shows in the Review queue; one per range in payload.range).
-- Only the kind check changes: no new table, no data touched.
begin;

alter table public.seo_autofill drop constraint if exists seo_autofill_kind_check;
alter table public.seo_autofill add constraint seo_autofill_kind_check check (kind in (
  'setup_services', 'setup_areas', 'setup_kickoff', 'roles', 'services', 'services_ai', 'intent', 'triage', 'scope',
  'matrix', 'clusters', 'gbp_screenshot', 'map_screenshot',
  'hotspots', 'brandscript', 'page_copy',
  'map_competitors',
  'gbp_products', 'gbp_posts',
  'vibe_summary',
  'search_summary'
));

commit;
