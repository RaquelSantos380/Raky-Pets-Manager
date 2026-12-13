-- Prevent finalized orders from being reopened by direct status updates.
-- Stock-sensitive transitions into delivered/cancelled remain handled by their RPC functions.
CREATE OR REPLACE FUNCTION public.prevent_reopening_finalized_orders()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF OLD.status IN ('delivered', 'cancelled')
     AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Pedidos entregues ou cancelados não podem ser reabertos.';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_prevent_reopening_finalized_orders ON public.orders;

CREATE TRIGGER trg_prevent_reopening_finalized_orders
BEFORE UPDATE OF status ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.prevent_reopening_finalized_orders();
