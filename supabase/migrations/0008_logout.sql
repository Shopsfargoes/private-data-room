create function public.log_logout() returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_logs (actor_user_id, action)
  select auth.uid(), 'logout' where auth.uid() is not null
$$;

revoke all on function public.log_logout() from public, anon;
grant execute on function public.log_logout() to authenticated;