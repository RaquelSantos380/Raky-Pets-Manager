-- Raky Pets: clientes podem oferecer pets próprios para compra pela loja.
-- Reutiliza o bucket privado order-request-images, sem alterar a tabela de encomendas pet_requests.
create table if not exists public.seller_pet_offers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  customer_name text not null check (char_length(trim(customer_name)) between 2 and 100),
  customer_email text not null,
  roblox_nick text not null check (char_length(trim(roblox_nick)) between 2 and 40),
  pet_name text not null check (char_length(trim(pet_name)) between 2 and 100),
  pet_variation text,
  description text,
  image_path text not null,
  asking_price numeric(10,2) check (asking_price is null or asking_price > 0),
  seller_offer numeric(10,2) check (seller_offer is null or seller_offer > 0),
  customer_counter numeric(10,2) check (customer_counter is null or customer_counter > 0),
  seller_message text,
  status text not null default 'pending'
    check (status in ('pending','offer_made','countered','accepted','declined','completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  responded_at timestamptz
);
create index if not exists seller_pet_offers_user_created_idx
  on public.seller_pet_offers(user_id, created_at desc);
create index if not exists seller_pet_offers_status_created_idx
  on public.seller_pet_offers(status, created_at desc);

alter table public.seller_pet_offers enable row level security;
drop policy if exists "Customers read own seller pet offers" on public.seller_pet_offers;
create policy "Customers read own seller pet offers" on public.seller_pet_offers
 for select to authenticated using (user_id = (select auth.uid()) or public.is_raky_admin());
drop policy if exists "Customers create own seller pet offers" on public.seller_pet_offers;
create policy "Customers create own seller pet offers" on public.seller_pet_offers
 for insert to authenticated with check (
   user_id = (select auth.uid())
   and lower(customer_email) = lower(coalesce(auth.jwt()->>'email',''))
 );
drop policy if exists "Admins manage seller pet offers" on public.seller_pet_offers;
create policy "Admins manage seller pet offers" on public.seller_pet_offers
 for all to authenticated using (public.is_raky_admin()) with check (public.is_raky_admin());
grant select, insert, update on public.seller_pet_offers to authenticated;

create or replace function public.respond_to_seller_pet_offer(
  p_offer_id uuid,
  p_response text,
  p_counter_price numeric default null
) returns void
language plpgsql
security definer
set search_path=public
as $$
declare v_offer public.seller_pet_offers%rowtype;
begin
 select * into v_offer from public.seller_pet_offers where id=p_offer_id for update;
 if not found then raise exception 'Oferta não encontrada.'; end if;
 if v_offer.user_id <> auth.uid() then raise exception 'Você não tem acesso a esta oferta.'; end if;
 if v_offer.status <> 'offer_made' then raise exception 'Esta proposta não está mais aguardando resposta.'; end if;
 if p_response not in ('accept','reject','counter') then raise exception 'Resposta inválida.'; end if;
 if p_response='counter' and (p_counter_price is null or p_counter_price<=0) then
   raise exception 'Informe um valor válido para a contraproposta.';
 end if;
 update public.seller_pet_offers
    set status=case p_response when 'accept' then 'accepted' when 'reject' then 'declined' else 'countered' end,
        customer_counter=case when p_response='counter' then p_counter_price else customer_counter end,
        updated_at=now()
  where id=p_offer_id;
end;
$$;
revoke all on function public.respond_to_seller_pet_offer(uuid,text,numeric) from public;
grant execute on function public.respond_to_seller_pet_offer(uuid,text,numeric) to authenticated;
notify pgrst, 'reload schema';
