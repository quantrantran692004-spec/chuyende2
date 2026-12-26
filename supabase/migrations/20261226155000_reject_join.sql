create function public.reject_join(p_actor uuid,p_course uuid,p_student uuid,p_note text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare course_code text;
begin
  select c.code into course_code from public.courses c join public.profiles p on p.id=p_actor
    where c.id=p_course and not c.archived and not p.archived and not p.must_change_password
      and (p.role='admin' or (p.role='lecturer' and c.lecturer_id=p.id)) for update of c;
  if not found or length(trim(coalesce(p_note,''))) not between 3 and 500 then return false; end if;
  delete from public.join_requests where course_id=p_course and student_id=p_student;
  if not found then return false; end if;
  insert into public.notifications(user_id,created_by,title,body)
    values(p_student,p_actor,'Từ chối yêu cầu vào lớp '||course_code,trim(p_note));
  return true;
end $$;
revoke execute on function public.reject_join(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.reject_join(uuid,uuid,uuid,text) to service_role;
