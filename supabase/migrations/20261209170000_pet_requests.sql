-- Raky Pets: propostas de encomenda de pets fora do catálogo.
create table if not exists public.pet_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  customer_name text not null check (char_length(trim(customer_name)) between 2 and 100),
  customer_email text not null,
  roblox_nick text not null check (char_length(trim(roblox_nick)) between 2 and 40),
  image_path text not null,
  offered_price numeric(10,2) not null check (offered_price > 0),
  status text not null default 'pending'
    check (status in ('pending','countered','accepted','declined','counter_accepted','counter_rejected')),
  counter_price numeric(10,2),
  seller_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  responded_at timestamptz
);
create index if not exists pet_requests_user_created_idx on public.pet_requests(user_id, created_at desc);
create index if not exists pet_requests_status_created_idx on public.pet_requests(status, created_at desc);

alter table public.pet_requests enable row level security;
drop policy if exists "Customers read own pet requests" on public.pet_requests;
create policy "Customers read own pet requests" on public.pet_requests
 for select to authenticated using (user_id = (select auth.uid()) or public.is_raky_admin());
drop policy if exists "Customers create own pet requests" on public.pet_requests;
create policy "Customers create own pet requests" on public.pet_requests
 for insert to authenticated with check (
   user_id = (select auth.uid())
   and lower(customer_email) = lower(coalesce(auth.jwt()->>'email',''))
 );
drop policy if exists "Admins manage pet requests" on public.pet_requests;
create policy "Admins manage pet requests" on public.pet_requests
 for all to authenticated using (public.is_raky_admin()) with check (public.is_raky_admin());

grant select, insert, update on public.pet_requests to authenticated;

-- Imagens privadas: cada cliente só envia e visualiza a própria imagem; a proprietária pode visualizar todas.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('order-request-images','order-request-images',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false, file_size_limit=5242880,
 allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "Customers upload own request images" on storage.objects;
create policy "Customers upload own request images" on storage.objects
 for insert to authenticated with check (
   bucket_id='order-request-images'
   and (storage.foldername(name))[1]=(select auth.uid())::text
 );
drop policy if exists "Owners read request images" on storage.objects;
create policy "Owners read request images" on storage.objects
 for select to authenticated using (
   bucket_id='order-request-images'
   and (
     public.is_raky_admin()
     or (storage.foldername(name))[1]=(select auth.uid())::text
   )
 );

create or replace function public.respond_to_pet_request(p_request_id uuid, p_response text)
returns void
language plpgsql
security definer
set search_path=public
as $$
declare v_request public.pet_requests%rowtype;
begin
 select * into v_request from public.pet_requests where id=p_request_id for update;
 if not found then raise exception 'Encomenda não encontrada.'; end if;
 if v_request.user_id <> auth.uid() then raise exception 'Você não tem acesso a esta encomenda.'; end if;
 if v_request.status <> 'countered' then raise exception 'Esta contraproposta não está mais aguardando resposta.'; end if;
 if p_response not in ('accept','reject') then raise exception 'Resposta inválida.'; end if;
 update public.pet_requests
    set status=case when p_response='accept' then 'counter_accepted' else 'counter_rejected' end,
        updated_at=now()
  where id=p_request_id;
end;
$$;
revoke all on function public.respond_to_pet_request(uuid,text) from public;
grant execute on function public.respond_to_pet_request(uuid,text) to authenticated;
notify pgrst, 'reload schema';
