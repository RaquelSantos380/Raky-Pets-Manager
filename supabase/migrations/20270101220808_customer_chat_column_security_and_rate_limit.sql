
revoke update on public.customer_chat_conversations from authenticated;
grant update(customer_name,customer_avatar_url,updated_at,last_message_sender_role) on public.customer_chat_conversations to authenticated;
revoke update on public.customer_chat_messages from authenticated;
grant update(read_at) on public.customer_chat_messages to authenticated;
create or replace function public.enforce_customer_chat_rate_limit() returns trigger language plpgsql set search_path=public as $$
declare recent_count integer;
begin
 select count(*) into recent_count from public.customer_chat_messages where sender_id=new.sender_id and created_at>now()-interval '60 seconds';
 if recent_count>=8 then raise exception 'Limite de mensagens atingido. Aguarde um minuto para enviar novamente.'; end if;
 return new;
end; $$;
drop trigger if exists customer_chat_rate_limit on public.customer_chat_messages;
create trigger customer_chat_rate_limit before insert on public.customer_chat_messages for each row execute function public.enforce_customer_chat_rate_limit();
