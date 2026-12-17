-- Raky Pets: feedback privado e avaliações públicas verificadas.
create table if not exists public.customer_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  order_id uuid unique references public.orders(id) on delete set null,
  customer_name text not null default 'Cliente Raky Pets',
  anonymous boolean not null default false,
  visibility text not null check (visibility in ('private','public')),
  rating integer not null default 5 check (rating between 1 and 5),
  message text not null check (char_length(trim(message)) between 5 and 1000),
  proof_path text,
  approved boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists customer_feedback_created_idx on public.customer_feedback(created_at desc);
create index if not exists customer_feedback_public_idx on public.customer_feedback(visibility,approved,created_at desc);
alter table public.customer_feedback enable row level security;

drop policy if exists "Feedback visible to owner admin and public approved" on public.customer_feedback;
create policy "Feedback visible to owner admin and public approved"
on public.customer_feedback for select to anon, authenticated
using (
  (visibility='public' and approved=true)
  or user_id=(select auth.uid())
  or public.is_raky_admin()
);

drop policy if exists "Customers submit feedback" on public.customer_feedback;
create policy "Customers submit feedback"
on public.customer_feedback for insert to authenticated
with check (
  user_id=(select auth.uid())
  and approved=false
  and (
    (visibility='private' and order_id is null)
    or
    (visibility='public' and order_id is not null and exists (
      select 1 from public.orders o
      where o.id=customer_feedback.order_id
        and o.user_id=(select auth.uid())
        and o.status='delivered'
    ))
  )
);

drop policy if exists "Admins manage all feedback" on public.customer_feedback;
create policy "Admins manage all feedback"
on public.customer_feedback for all to authenticated
using (public.is_raky_admin()) with check (public.is_raky_admin());

grant select,insert,update,delete on public.customer_feedback to anon,authenticated;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('raky-feedback-images','raky-feedback-images',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false,file_size_limit=5242880,
 allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "Customers upload own feedback images" on storage.objects;
create policy "Customers upload own feedback images" on storage.objects
for insert to authenticated with check (
 bucket_id='raky-feedback-images'
 and (storage.foldername(name))[1]=(select auth.uid())::text
);

drop policy if exists "Feedback images visible to owner admin or public proof" on storage.objects;
create policy "Feedback images visible to owner admin or public proof" on storage.objects
for select to anon,authenticated using (
 bucket_id='raky-feedback-images'
 and (
   public.is_raky_admin()
   or (storage.foldername(name))[1]=(select auth.uid())::text
   or exists (
     select 1 from public.customer_feedback f
     where f.proof_path=storage.objects.name
       and f.visibility='public' and f.approved=true
   )
 )
);

drop policy if exists "Admins delete feedback images" on storage.objects;
create policy "Admins delete feedback images" on storage.objects
for delete to authenticated using (
 bucket_id='raky-feedback-images' and public.is_raky_admin()
);

notify pgrst,'reload schema';
