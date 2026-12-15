-- Controles adicionais das encomendas personalizadas.
alter table public.pet_requests
  add column if not exists show_in_orders boolean not null default false,
  add column if not exists cancel_reason text;

alter table public.pet_requests drop constraint if exists pet_requests_status_check;
alter table public.pet_requests add constraint pet_requests_status_check
  check (status in ('pending','countered','accepted','declined','counter_accepted','counter_rejected','completed','cancelled'));

create or replace function public.raise_pet_request_offer(p_request_id uuid, p_new_price numeric)
returns void language plpgsql security definer set search_path=public as $$
declare v public.pet_requests%rowtype;
begin
  if p_new_price is null or p_new_price <= 0 then raise exception 'Informe um valor válido.'; end if;
  select * into v from public.pet_requests where id=p_request_id for update;
  if not found or v.user_id <> auth.uid() then raise exception 'Encomenda não encontrada.'; end if;
  if v.status in ('completed','cancelled','declined','counter_rejected') then raise exception 'Esta encomenda não aceita novos valores.'; end if;
  if p_new_price <= v.offered_price then raise exception 'O novo valor precisa ser maior que a oferta atual.'; end if;
  update public.pet_requests set offered_price=p_new_price, status='pending',
    counter_price=null, seller_message=null, updated_at=now(), responded_at=null
  where id=p_request_id;
end; $$;
revoke all on function public.raise_pet_request_offer(uuid,numeric) from public;
grant execute on function public.raise_pet_request_offer(uuid,numeric) to authenticated;

create or replace function public.cancel_pet_request(p_request_id uuid, p_reason text)
returns void language plpgsql security definer set search_path=public as $$
declare v public.pet_requests%rowtype;
begin
  if not public.is_raky_admin() then raise exception 'Acesso negado.'; end if;
  if p_reason is null or char_length(trim(p_reason)) < 3 then raise exception 'O motivo do cancelamento é obrigatório.'; end if;
  select * into v from public.pet_requests where id=p_request_id for update;
  if not found then raise exception 'Encomenda não encontrada.'; end if;
  if v.status in ('completed','cancelled') then raise exception 'Esta encomenda já foi finalizada.'; end if;
  update public.pet_requests set status='cancelled', cancel_reason=trim(p_reason),
    updated_at=now(), responded_at=now() where id=p_request_id;
end; $$;
revoke all on function public.cancel_pet_request(uuid,text) from public;
grant execute on function public.cancel_pet_request(uuid,text) to authenticated;
notify pgrst, 'reload schema';
