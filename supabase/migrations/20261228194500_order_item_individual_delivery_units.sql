-- Permite marcar cada unidade individualmente, inclusive fora de ordem.
alter table public.order_items
  add column if not exists delivered_units jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.order_items'::regclass
       and conname = 'order_items_delivered_units_check'
  ) then
    alter table public.order_items
      add constraint order_items_delivered_units_check
      check (
        jsonb_typeof(delivered_units) = 'array'
        and jsonb_array_length(delivered_units) <= quantity
      );
  end if;
end
$$;

notify pgrst, 'reload schema';
