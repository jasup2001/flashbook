grant delete on public.waitlist_entries to authenticated;
create policy admin_waitlist_delete on public.waitlist_entries
  for delete to authenticated using ((select private.is_admin()));
