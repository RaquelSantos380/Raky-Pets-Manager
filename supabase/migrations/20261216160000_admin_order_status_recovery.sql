-- Permite corrigir o status de pedidos finalizados sem duplicar ou perder estoque.
-- A reserva/devolução é feita na mesma transação da alteração de status.

DROP TRIGGER IF EXISTS trg_prevent_reopening_finalized_orders ON public.orders;

CREATE OR REPLACE FUNCTION public.admin_update_order_status(
  p_order_id uuid,
  p_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_order public.orders%rowtype;
  v_item record;
  v_rows integer;
  v_inventory_deducted boolean;
BEGIN
  IF NOT public.is_raky_admin() THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;

  IF p_status NOT IN ('received','awaiting_payment','paid','preparing','delivered','cancelled') THEN
    RAISE EXCEPTION 'Status inválido.';
  END IF;

  SELECT * INTO v_order
    FROM public.orders
   WHERE id = p_order_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido não encontrado.';
  END IF;

  IF v_order.status = p_status THEN
    RETURN;
  END IF;

  v_inventory_deducted := COALESCE(v_order.inventory_deducted, false);

  -- Cancelar: devolve o estoque apenas se ele ainda estiver reservado.
  IF p_status = 'cancelled' THEN
    IF v_inventory_deducted THEN
      FOR v_item IN
        SELECT pet_id, SUM(quantity)::integer AS quantity
          FROM public.order_items
         WHERE order_id = p_order_id
         GROUP BY pet_id
      LOOP
        UPDATE public.pets
           SET quantity = quantity + v_item.quantity,
               archived = false
         WHERE id = v_item.pet_id;
      END LOOP;

      IF NOT FOUND AND v_order.pet_id IS NOT NULL THEN
        UPDATE public.pets SET quantity = quantity + 1, archived = false
         WHERE id = v_order.pet_id;
      END IF;
    END IF;

    UPDATE public.orders
       SET status = 'cancelled', inventory_deducted = false
     WHERE id = p_order_id;
    RETURN;
  END IF;

  -- Reabrir pedido cancelado: reserva novamente todas as unidades.
  IF NOT v_inventory_deducted THEN
    FOR v_item IN
      SELECT pet_id, SUM(quantity)::integer AS quantity
        FROM public.order_items
       WHERE order_id = p_order_id
       GROUP BY pet_id
       ORDER BY pet_id
    LOOP
      UPDATE public.pets
         SET quantity = quantity - v_item.quantity,
             archived = (quantity - v_item.quantity = 0)
       WHERE id = v_item.pet_id
         AND quantity >= v_item.quantity;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      IF v_rows = 0 THEN
        RAISE EXCEPTION 'Estoque insuficiente para reabrir este pedido. Confira os pets no inventário.';
      END IF;
    END LOOP;

    IF NOT FOUND AND v_order.pet_id IS NOT NULL THEN
      UPDATE public.pets
         SET quantity = quantity - 1,
             archived = (quantity - 1 = 0)
       WHERE id = v_order.pet_id AND quantity >= 1;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      IF v_rows = 0 THEN
        RAISE EXCEPTION 'Estoque insuficiente para reabrir este pedido.';
      END IF;
    END IF;

    v_inventory_deducted := true;
  END IF;

  UPDATE public.orders
     SET status = p_status,
         inventory_deducted = v_inventory_deducted
   WHERE id = p_order_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_update_order_status(uuid, text) FROM public;
GRANT EXECUTE ON FUNCTION public.admin_update_order_status(uuid, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
