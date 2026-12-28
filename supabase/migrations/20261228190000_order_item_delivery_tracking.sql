-- Controle de entrega parcial por item nos pedidos da Raky Pets.
alter table public.order_items
  add column if not exists delivered_quantity integer not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.order_items'::regclass
       and conname = 'order_items_delivered_quantity_check'
  ) then
    alter table public.order_items
      add constraint order_items_delivered_quantity_check
      check (delivered_quantity >= 0 and delivered_quantity <= quantity);
  end if;
end
$$;

drop policy if exists "Admins update order item delivery progress" on public.order_items;
create policy "Admins update order item delivery progress"
  on public.order_items
  for update
  to authenticated
  using (public.is_raky_admin())
  with check (public.is_raky_admin());

notify pgrst, 'reload schema';
