-- The product is now called ARTANG. This only changes the words people read: messages the database
-- sends and notes already in someone's notifications. Internal names such as the 'kala:' hint stay.
do $$
declare f record;
begin
  for f in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and p.prokind = 'f' and p.prosrc like '%KALA%' loop
    execute replace(pg_get_functiondef(f.oid), 'KALA', 'ARTANG');
  end loop;
end $$;
update public.notifications set body = 'ARTANG' where kind = 'picked' and body = 'KALA';
