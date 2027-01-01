-- Raky Pets: checkout identifica todos os itens que ficaram sem estoque ou foram reservados.
-- Mantém a reserva transacional e não altera registros de inventário fora do fluxo normal do pedido.

create or replace function public.create_grouped_public_order(
  p_request_id uuid,
  p_items jsonb,
  p_customer_name text,
  p_customer_email text,
  p_roblox_nick text,
  p_customer_message text default ''
)
returns json
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_item record;
  v_pet public.pets%rowtype;
  v_first_pet public.pets%rowtype;
  v_order public.orders%rowtype;
  v_existing public.public_order_requests%rowtype;
  v_total numeric := 0;
  v_count integer := 0;
  v_fingerprint text;
  v_unavailable text := '';
  v_reserved_quantity integer := 0;
begin
  if p_request_id is null then
    raise exception 'Identificador da tentativa ausente. Atualize a página e tente novamente.';
  end if;

  if length(trim(coalesce(p_customer_name, ''))) < 2
     or length(trim(coalesce(p_roblox_nick, ''))) < 2 then
    raise exception 'Preencha corretamente seus dados.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'O carrinho está vazio.';
  end if;

  v_fingerprint := md5(jsonb_build_object(
    'items', p_items,
    'customer_name', trim(p_customer_name),
    'customer_email', coalesce(trim(p_customer_email), ''),
    'roblox_nick', trim(p_roblox_nick),
    'customer_message', left(coalesce(p_customer_message, ''), 1000),
    'user_id', auth.uid()
  )::text);

  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));

  select * into v_existing
    from public.public_order_requests
   where request_id = p_request_id;

  if found then
    if v_existing.request_fingerprint <> v_fingerprint then
      raise exception 'Esta tentativa já foi usada para outro carrinho. Atualize e inicie um novo pedido.';
    end if;

    select * into v_order from public.orders where id = v_existing.order_id;
    if not found then
      raise exception 'O pedido associado a esta tentativa não está mais disponível.';
    end if;

    return json_build_object(
      'id', v_order.id,
      'order_code', v_order.order_code,
      'status', v_order.status,
      'total', v_order.pet_price
    );
  end if;

  -- Bloqueia as linhas em ordem estável e reúne TODOS os itens indisponíveis
  -- antes de criar pedido ou descontar qualquer quantidade.
  for v_item in
    select (value->>'pet_id')::uuid as pet_id,
           sum((value->>'quantity')::integer)::integer as quantity
      from jsonb_array_elements(p_items)
     group by (value->>'pet_id')::uuid
     order by (value->>'pet_id')::uuid
  loop
    if v_item.pet_id is null or v_item.quantity is null or v_item.quantity < 1 then
      raise exception 'Quantidade ou pet inválido no carrinho.';
    end if;

    select * into v_pet
      from public.pets
     where id = v_item.pet_id
     for update;

    if not found then
      v_unavailable := concat_ws(E'\n', nullif(v_unavailable, ''),
        format('• Item (ID: %s) — não existe mais no inventário; indisponível.', v_item.pet_id));
      continue;
    end if;

    if v_pet.archived = true or coalesce(v_pet.quantity, 0) < v_item.quantity then
      -- Considera reserva somente em pedido ativo que efetivamente descontou estoque.
      select coalesce(sum(oi.quantity), 0)::integer
        into v_reserved_quantity
        from public.order_items oi
        join public.orders o on o.id = oi.order_id
       where oi.pet_id = v_pet.id
         and o.inventory_deducted = true
         and o.status in ('received', 'awaiting_payment', 'paid', 'preparing');

      v_unavailable := concat_ws(E'\\n', nullif(v_unavailable, ''),
        format('• %s%s — solicitado: %s; disponível: %s; motivo: %s.',
          v_pet.name,
          case when nullif(trim(coalesce(v_pet.variation, '')), '') is null
               or upper(trim(v_pet.variation)) = 'NORMAL'
               then '' else ' · ' || trim(v_pet.variation) end,
          v_item.quantity,
          greatest(coalesce(v_pet.quantity, 0), 0),
          case when v_reserved_quantity > 0
               then 'reservado agora por pedido em andamento'
               else 'estoque esgotado ou item indisponível' end));
      continue;
    end if;

    if v_count = 0 then v_first_pet := v_pet; end if;
    v_total := v_total + (v_pet.price * v_item.quantity);
    v_count := v_count + 1;
  end loop;

  if v_unavailable <> '' then
    raise exception 'Não foi possível finalizar o pedido. Estes itens ficaram sem estoque ou foram reservados por outra pessoa:%', E'\n' || v_unavailable;
  end if;

  insert into public.orders (
    user_id, pet_id, pet_name, pet_variation, pet_price,
    customer_name, customer_email, roblox_nick,
    customer_message, inventory_deducted
  )
  values (
    auth.uid(), v_first_pet.id,
    case when v_count = 1 then v_first_pet.name
         else 'Pedido com ' || v_count || ' tipos de pets' end,
    v_first_pet.variation, v_total,
    trim(p_customer_name), coalesce(trim(p_customer_email), ''),
    trim(p_roblox_nick), left(coalesce(p_customer_message, ''), 1000),
    true
  )
  returning * into v_order;

  for v_item in
    select (value->>'pet_id')::uuid as pet_id,
           sum((value->>'quantity')::integer)::integer as quantity
      from jsonb_array_elements(p_items)
     group by (value->>'pet_id')::uuid
     order by (value->>'pet_id')::uuid
  loop
    select * into v_pet from public.pets where id = v_item.pet_id for update;

    insert into public.order_items (
      order_id, pet_id, pet_name, pet_variation, unit_price, quantity
    )
    values (
      v_order.id, v_pet.id, v_pet.name,
      coalesce(v_pet.variation, 'Normal'), v_pet.price, v_item.quantity
    );

    update public.pets
       set quantity = quantity - v_item.quantity,
           archived = (quantity - v_item.quantity = 0)
     where id = v_item.pet_id;
  end loop;

  insert into public.public_order_requests(request_id, request_fingerprint, order_id)
  values (p_request_id, v_fingerprint, v_order.id);

  return json_build_object(
    'id', v_order.id,
    'order_code', v_order.order_code,
    'status', v_order.status,
    'total', v_total
  );
end;
$function$;

revoke all on function public.create_grouped_public_order(uuid, jsonb, text, text, text, text) from public;
grant execute on function public.create_grouped_public_order(uuid, jsonb, text, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
