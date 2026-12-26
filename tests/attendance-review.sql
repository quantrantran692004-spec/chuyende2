-- Run on a test database after migrations. All fixtures are rolled back.
begin;
do $$
declare t uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); c uuid; b uuid:=gen_random_uuid(); ids uuid[]; students uuid[]; total int;
begin
insert into auth.users(id) values(t),(other);
insert into public.profiles(id,role,full_name) values(t,'lecturer','QA'),(other,'lecturer','QA2');
c:=public.quick_class(t,'QA-'||t::text,'QA','HK test',null,3);
update public.courses set capacity=1000 where id=c;
select array_agg(gen_random_uuid()) into students from generate_series(1,1000);
insert into auth.users(id) select unnest(students);
insert into public.profiles(id,role,full_name) select unnest(students),'student','QA';
insert into public.join_requests(course_id,student_id) select c,unnest(students);
if public.accept_join_batch(t,c,students)<>1000 then raise exception 'join'; end if;
insert into public.class_sessions(id,course_id,title,opens_at,closes_at,status,qr_secret) values(b,c,'QA',now()-interval '1 hour',now(),'closed','sample');
insert into public.attendance(session_id,student_id,status) select b,unnest(students),'suspect';
select array_agg(id) into ids from public.attendance where session_id=b;
begin perform public.manage_roll(other,b,'review',ids,'present'); raise exception 'owner' using errcode='XX000'; exception when insufficient_privilege then null; end;
begin perform public.manage_roll(t,b,'review',ids,'absent',' '); raise exception 'note' using errcode='XX000'; exception when raise_exception then if sqlerrm<>'reason' then raise;end if;end;
total:=public.manage_roll(t,b,'review',ids,'present');
if total<>1000 or public.manage_roll(t,b,'review',ids,'present')<>0 then raise exception 'count'; end if;
if (select count(*) from public.attendance_reviews where attendance_id=any(ids))<>1000 then raise exception 'audit';end if;
perform public.manage_roll(t,null,'edit',array[ids[1]],'absent','QA reject');
perform public.manage_roll(t,b,'rename',p_title=>'QA2');
perform public.manage_roll(t,b,'trash');
perform set_config('request.jwt.claim.sub',students[1]::text,true);
perform set_config('test.roll',b::text,true);
perform set_config('test.teacher',t::text,true);
end $$;
set local role authenticated;
do $$ begin
if exists(select 1 from public.attendance where session_id=current_setting('test.roll')::uuid) or exists(select 1 from public.class_sessions where id=current_setting('test.roll')::uuid)
then raise exception 'visible after delete';end if;end $$;
reset role;
select public.manage_roll(current_setting('test.teacher')::uuid,current_setting('test.roll')::uuid,'restore');
set local role authenticated;
do $$ begin if (select count(*) from public.attendance where session_id=current_setting('test.roll')::uuid)<>1 then raise exception 'restore';end if;end $$;
reset role;
select status,count(*) from public.attendance where session_id=current_setting('test.roll')::uuid group by status;
do $$
declare another uuid; t uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); c uuid; b uuid:=gen_random_uuid(); r uuid; em text:=a::text||'@example.test'; code text:=upper(a::text);
begin
insert into auth.users(id) values(t),(a);
insert into public.profiles(id,role,full_name) values(t,'lecturer','QA');
c:=public.quick_class(t,'QA-'||t::text,'QA','HK test',null,3);
insert into public.class_sessions(id,course_id,title,opens_at,closes_at,status,qr_secret) values(b,c,'QA',now()-interval '1 hour',now()+interval '1 hour','open','sample');
perform public.submit_roll_request(b,null,repeat('a',64),'data:image/jpeg;base64,/9j/'||repeat('a',500),repeat('a',64),'{}','QA',em,code,'K');
select id into strict r from public.roll_requests where session_id=b;
if public.decide_roll_request(t,b,r,true,null)<>'missing' then raise exception 'auto';end if;
insert into public.profiles(id,role,full_name,email,student_code) values(a,'student','QA',em,code);
insert into public.devices(user_id,device_hash) values(a,repeat('c',64));
if public.decide_roll_request(t,b,r,true,null)<>'device' then raise exception 'device';end if;
update public.devices set revoked_at=now() where user_id=a;
insert into auth.users(id) values(gen_random_uuid()) returning id into another;
insert into public.profiles(id,role,full_name,email) values(another,'student','QA',another::text||'@example.test');
insert into public.devices(user_id,device_hash) values(another,repeat('d',64));
insert into public.capture_receipts(student_id,device_id,photo_hash,received_at)
  select another,id,repeat('e',64),now() from public.devices where user_id=another and revoked_at is null;
perform public.submit_roll_request(b,another,repeat('d',64),'sample',repeat('e',64),'{}',null,null,null,null);
if public.decide_roll_request(t,b,(select id from public.roll_requests where requester=another),false,'QA test')<>'rejected' then raise exception 'reject';end if;
perform public.close_roll(b);
if public.decide_roll_request(t,b,r,true,null)<>'accepted' then raise exception 'accept';end if;
if public.decide_roll_request(t,b,r,true,null)<>'handled' then raise exception 'repeat';end if;
if not exists(select 1 from public.attendance where student_id=a and session_id=b and status='present') then raise exception 'no mark';end if;
end $$;
do $$
declare t uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); c uuid;
begin
insert into auth.users(id) values(t),(a);
insert into public.profiles(id,role,full_name) values(t,'lecturer','QA'),(a,'student','QA');
c:=public.quick_class(t,'QA-'||t::text,'QA','HK test',null,3);
insert into public.join_requests(course_id,student_id) values(c,a);
if public.reject_join(t,c,a,' ') or public.reject_join(a,c,a,'QA test') then raise exception 'missing reason or wrong role'; end if;
if not public.reject_join(t,c,a,'QA test') or public.reject_join(t,c,a,'QA test') then raise exception 'reject'; end if;
if not exists(select 1 from public.notifications where user_id=a and body='QA test') then raise exception 'no notice';end if;
end $$;
rollback;
