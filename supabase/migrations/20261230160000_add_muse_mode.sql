alter table public.shop_settings
  add column if not exists muse_mode boolean not null default false;

-- Enable the dedicated Muse safety mode for the current inventory session.
update public.shop_settings
set muse_mode = true, updated_at = now()
where id = 1;

insert into public.shop_settings (id, muse_mode)
values (1, true)
on conflict (id) do update
set muse_mode = true, updated_at = now();
