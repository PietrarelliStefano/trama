-- Player photos of the boards (docs/BOARDMIND_PROGETTAZIONE.md §4.1 `photo.asset`; corsia 2, 03/12/2026).
-- A private bucket: every account reads and writes only its own folder (`<user id>/<asset>.jpg`). Small JPEGs only
-- (the app reduces them to 320 px). Public links never read them: there the players show the number. In the app the
-- feature stays off until Stefano decides (photos of minors, docs/STATO.md); the bucket alone changes nothing.
-- Deleting the account removes the folder from the app first (Storage files cannot be deleted from SQL).

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage')
     and exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
                 where n.nspname = 'storage' and c.relname = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('board-photos', 'board-photos', false, 307200, array['image/jpeg'])
    on conflict (id) do nothing;
    execute $p$create policy board_photos_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'board-photos' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
    execute $p$create policy board_photos_select on storage.objects for select to authenticated
      using (bucket_id = 'board-photos' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
    execute $p$create policy board_photos_delete on storage.objects for delete to authenticated
      using (bucket_id = 'board-photos' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
  end if;
end $$;
