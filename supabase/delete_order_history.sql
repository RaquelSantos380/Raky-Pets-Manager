-- Raky Pets: permite à administradora remover pedidos de teste/concluídos do histórico.
-- A função só permite excluir pedidos já cancelados ou entregues.
create or replace function public.delete_order_history(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  if not public.is_raky_admin() then
    raise exception 'Acesso negado';
  end if;

  select status
    into v_status
    from public.orders
   where id = p_order_id
   for update;

  if not found then
    raise exception 'Pedido não encontrado';
  end if;

  if v_status not in ('delivered', 'cancelled') then
    raise exception 'Só é possível excluir pedidos cancelados ou entregues pelo histórico';
  end if;

  delete from public.order_items where order_id = p_order_id;
  delete from public.orders where id = p_order_id;
end;
$$;

revoke all on function public.delete_order_history(uuid) from public;
grant execute on function public.delete_order_history(uuid) to authenticated;
