-- Permite que a proprietária remova as imagens ao excluir uma encomenda personalizada.
drop policy if exists "Owners delete request images" on storage.objects;
create policy "Owners delete request images" on storage.objects
 for delete to authenticated using (
   bucket_id='order-request-images' and public.is_raky_admin()
 );
