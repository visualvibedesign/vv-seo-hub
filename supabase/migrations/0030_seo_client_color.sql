-- 0030 · Client color: the square shown next to each client (sidebar, switcher), picked on Client setup.
-- null = automatic color (from the site id). Only a #RRGGBB hex is allowed. No rows change.
begin;

alter table public.seo_clients
  add column if not exists color text
  check (color is null or color ~ '^#[0-9A-Fa-f]{6}$');

commit;
