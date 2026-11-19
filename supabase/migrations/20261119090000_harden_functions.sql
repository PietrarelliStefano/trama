-- Security advisors of Supabase (19/11/2026): Supabase grants EXECUTE on new functions to anon
-- and authenticated by default.
-- - Trigger functions are never called directly.
-- - Sharing is for signed-in owners only (get_shared_board stays open to anon on purpose).
-- - Fixed search_path for touch_updated_at.

alter function public.touch_updated_at() set search_path = '';

revoke execute on function public.touch_updated_at() from public, anon, authenticated;
revoke execute on function public.boards_folder_owner() from public, anon, authenticated;
revoke execute on function public.share_board(uuid) from anon;
revoke execute on function public.unshare_board(uuid) from anon;
