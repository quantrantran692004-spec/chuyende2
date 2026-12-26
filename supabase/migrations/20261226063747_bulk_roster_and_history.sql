alter table public.courses add column archived boolean not null default false;
create index class_roster_active on public.courses(archived,code);
create index assignment_by_student on public.submissions(student_id,assignment_id);
create function public.bulk_roster(p_actor uuid,p_rows jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare item jsonb; c uuid; s uuid; result text; out_rows jsonb:='[]'; is_manager boolean;
begin
 if jsonb_array_length(p_rows)>500 then raise exception 'too_many'; end if;
 select role='admin' into is_manager from public.profiles where id=p_actor and role in ('admin','lecturer') and not archived and not must_change_password;
 if is_manager is null then raise exception 'forbidden'; end if;
 perform 1 from public.courses where id in (
 select x.id from public.courses x join jsonb_array_elements(p_rows) j on
 (j->>'action'='enroll' and x.id=(j->>'courseId')::uuid) or (j->>'action'='roster' and x.code=j->>'code' and x.semester=j->>'semester')
 ) and (is_manager or lecturer_id=p_actor) order by id for update;
 for item in select value from jsonb_array_elements(p_rows) loop
   if item->>'action'='roster' and is_manager then
     select id into c from public.courses where code=item->>'code' and semester=item->>'semester' and not archived;
   elsif item->>'action'='enroll' then
     select id into c from public.courses where id=(item->>'courseId')::uuid and not archived and (is_manager or lecturer_id=p_actor);
   else c:=null; end if;
   select id into s from public.profiles where student_code=item->>'studentCode' and lower(email)=item->>'email' and role='student' and not archived;
   if c is null then result:='course';
   elsif s is null then result:='student';
   else result:=public.add_to_course(c,s,p_actor); end if;
   out_rows:=out_rows||jsonb_build_array(result);
 end loop;
 return out_rows;
end $$;
revoke execute on function public.bulk_roster(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.bulk_roster(uuid,jsonb) to service_role;

create function public.protect_academic_history() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_table_name='enrollments' then
  if exists(select 1 from public.class_sessions s where s.course_id=old.course_id and (s.status='open' or exists(select 1 from public.attendance a where a.student_id=old.student_id and a.session_id=s.id)))
   or exists(select 1 from public.grades where student_id=old.student_id and course_id=old.course_id)
   or exists(select 1 from public.submissions b join public.assignments a on a.id=b.assignment_id where a.course_id=old.course_id and b.student_id=old.student_id)
  then raise exception 'has_history';end if;
 elsif tg_table_name='assignments' then
  if exists(select 1 from public.submissions where assignment_id=old.id) then raise exception 'has_history';end if;
 elsif tg_table_name='class_sessions' then
  if old.status<>'draft' then raise exception 'has_history';end if;
 elsif tg_table_name='courses' then
  if exists(select 1 from public.enrollments where course_id=old.id)
    or exists(select 1 from public.class_sessions where course_id=old.id)
    or exists(select 1 from public.assignments where course_id=old.id)
    or exists(select 1 from public.exams where course_id=old.id)
    or exists(select 1 from public.course_schedules where course_id=old.id)
  then raise exception 'has_history';end if;
 end if;
 return old;
end $$;
revoke execute on function public.protect_academic_history() from public,anon,authenticated;
create trigger protect_roster before delete on public.enrollments for each row execute function public.protect_academic_history();
create trigger protect_tasks before delete on public.assignments for each row execute function public.protect_academic_history();
create trigger protect_sessions before delete on public.class_sessions for each row execute function public.protect_academic_history();
create trigger protect_classes before delete on public.courses for each row execute function public.protect_academic_history();
