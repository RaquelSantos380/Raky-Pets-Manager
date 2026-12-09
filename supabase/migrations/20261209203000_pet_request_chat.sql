-- Chat e conclusão das encomendas personalizadas Raky Pets.
alter table public.pet_requests
  add column if not exists completed_at timestamptz;

alter table public.pet_requests drop constraint if exists pet_requests_status_check;
alter table public.pet_requests add constraint pet_requests_status_check
  check (status in ('pending','countered','accepted','declined','counter_accepted','counter_rejected','completed'));

create table if not exists public.pet_request_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.pet_requests(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  sender_role text not null check (sender_role in ('seller','customer')),
  message text not null check (char_length(trim(message)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists pet_request_messages_request_created_idx
  on public.pet_request_messages(request_id, created_at);

alter table public.pet_request_messages enable row level security;
drop policy if exists "Participants read pet request messages" on public.pet_request_messages;
create policy "Participants read pet request messages" on public.pet_request_messages
 for select to authenticated using (
   public.is_raky_admin()
   or exists (
     select 1 from public.pet_requests r
     where r.id = request_id and r.user_id = (select auth.uid())
   )
 );
drop policy if exists "Participants send pet request messages" on public.pet_request_messages;
create policy "Participants send pet request messages" on public.pet_request_messages
 for insert to authenticated with check (
   (
     sender_role = 'seller'
     and sender_id = (select auth.uid())
     and public.is_raky_admin()
   )
   or
   (
     sender_role = 'customer'
     and sender_id = (select auth.uid())
     and exists (
       select 1 from public.pet_requests r
       where r.id = request_id
         and r.user_id = (select auth.uid())
         and r.status in ('accepted','counter_accepted')
     )
   )
 );
grant select, insert on public.pet_request_messages to authenticated;
notify pgrst, 'reload schema';
