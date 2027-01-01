-- Chat persistente da Raky Pets: isolamento por cliente e perfil da loja.
create table if not exists public.customer_chat_conversations (
 customer_id uuid primary key references auth.users(id) on delete cascade,
 customer_name text not null default 'Cliente',
 customer_avatar_url text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 last_message_sender_role text check (last_message_sender_role in ('customer','seller'))
);
create table if not exists public.customer_chat_messages (
 id uuid primary key default gen_random_uuid(),
 customer_id uuid not null references public.customer_chat_conversations(customer_id) on delete cascade,
 sender_id uuid not null references auth.users(id) on delete cascade,
 sender_role text not null check (sender_role in ('customer','seller')),
 message text not null check (char_length(trim(message)) between 1 and 2000),
 created_at timestamptz not null default now(),
 read_at timestamptz
);
create index if not exists customer_chat_messages_customer_created_idx on public.customer_chat_messages(customer_id,created_at);
create index if not exists customer_chat_messages_unread_idx on public.customer_chat_messages(customer_id,sender_role,read_at);
alter table public.customer_chat_conversations enable row level security;
alter table public.customer_chat_messages enable row level security;
grant select,insert,update on public.customer_chat_conversations to authenticated;
grant select,insert,update on public.customer_chat_messages to authenticated;
revoke update on public.customer_chat_conversations from authenticated;
grant update(customer_name,customer_avatar_url,updated_at,last_message_sender_role) on public.customer_chat_conversations to authenticated;
revoke update on public.customer_chat_messages from authenticated;
grant update(read_at) on public.customer_chat_messages to authenticated;
drop policy if exists "Chat participants read own conversations" on public.customer_chat_conversations;
create policy "Chat participants read own conversations" on public.customer_chat_conversations for select to authenticated using(customer_id=(select auth.uid()) or public.is_raky_admin());
drop policy if exists "Customers create own conversation" on public.customer_chat_conversations;
create policy "Customers create own conversation" on public.customer_chat_conversations for insert to authenticated with check(customer_id=(select auth.uid()));
drop policy if exists "Chat participants update own conversation" on public.customer_chat_conversations;
create policy "Chat participants update own conversation" on public.customer_chat_conversations for update to authenticated using(customer_id=(select auth.uid()) or public.is_raky_admin()) with check(customer_id=(select auth.uid()) or public.is_raky_admin());
drop policy if exists "Chat participants read own messages" on public.customer_chat_messages;
create policy "Chat participants read own messages" on public.customer_chat_messages for select to authenticated using(customer_id=(select auth.uid()) or public.is_raky_admin());
drop policy if exists "Chat participants send messages" on public.customer_chat_messages;
create policy "Chat participants send messages" on public.customer_chat_messages for insert to authenticated with check(sender_id=(select auth.uid()) and ((sender_role='customer' and customer_id=(select auth.uid())) or (sender_role='seller' and public.is_raky_admin())));
drop policy if exists "Chat participants mark messages read" on public.customer_chat_messages;
create policy "Chat participants mark messages read" on public.customer_chat_messages for update to authenticated using(public.is_raky_admin() or (customer_id=(select auth.uid()) and sender_role='seller')) with check(public.is_raky_admin() or (customer_id=(select auth.uid()) and sender_role='seller'));
create or replace function public.enforce_customer_chat_rate_limit() returns trigger language plpgsql set search_path=public as $$
declare recent_count integer;
begin
 select count(*) into recent_count from public.customer_chat_messages where sender_id=new.sender_id and created_at>now()-interval '60 seconds';
 if recent_count>=8 then raise exception 'Limite de mensagens atingido. Aguarde um minuto para enviar novamente.'; end if;
 return new;
end; $$;
drop trigger if exists customer_chat_rate_limit on public.customer_chat_messages;
create trigger customer_chat_rate_limit before insert on public.customer_chat_messages for each row execute function public.enforce_customer_chat_rate_limit();
alter table public.shop_settings add column if not exists chat_owner_name text not null default 'Raky Pets';
alter table public.shop_settings add column if not exists chat_owner_avatar_url text;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('shop-chat-avatars','shop-chat-avatars',true,5242880,array['image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
drop policy if exists "Admin uploads chat owner avatar" on storage.objects;
create policy "Admin uploads chat owner avatar" on storage.objects for insert to authenticated with check(bucket_id='shop-chat-avatars' and public.is_raky_admin());
drop policy if exists "Admin updates chat owner avatar" on storage.objects;
create policy "Admin updates chat owner avatar" on storage.objects for update to authenticated using(bucket_id='shop-chat-avatars' and public.is_raky_admin()) with check(bucket_id='shop-chat-avatars' and public.is_raky_admin());
drop policy if exists "Public reads chat owner avatar" on storage.objects;
create policy "Public reads chat owner avatar" on storage.objects for select to anon,authenticated using(bucket_id='shop-chat-avatars');
do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='customer_chat_conversations') then alter publication supabase_realtime add table public.customer_chat_conversations; end if;
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='customer_chat_messages') then alter publication supabase_realtime add table public.customer_chat_messages; end if;
end $$;
alter table public.seller_pet_offers alter column image_path drop not null;
