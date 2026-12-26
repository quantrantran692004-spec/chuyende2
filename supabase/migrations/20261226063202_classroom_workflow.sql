alter table public.profiles add column archived boolean not null default false;
create index profiles_role_created on public.profiles(role,created_at desc,id);
create index profiles_email_idx on public.profiles(email);
create index courses_teacher on public.courses(lecturer_id,semester);
create index sessions_course_time on public.class_sessions(course_id,opens_at);
create index attendance_student_idx on public.attendance(student_id,session_id);
create or replace function public.my_role() returns text language sql stable security definer set search_path='' as $$
select role from public.profiles where id=auth.uid() and not archived and not must_change_password
$$;
create table public.join_requests (
 course_id uuid references public.courses on delete cascade,
 student_id uuid references public.profiles on delete cascade,
 created_at timestamptz default now(), primary key(course_id,student_id)
);
alter table public.join_requests enable row level security;
revoke all on public.join_requests from anon,authenticated;
grant all on public.join_requests to service_role;
create index join_by_student on public.join_requests(student_id);
create function public.mark_in_person(p_session uuid,p_student uuid,p_actor uuid,p_note text)
returns void language plpgsql security invoker set search_path='' as $$
declare s public.class_sessions; mark uuid;
begin
 select * into s from public.class_sessions where id=p_session for update;
 if not found or s.status<>'open' or length(trim(p_note))<3 or not exists (
 select 1 from public.courses c join public.profiles p on p.id=p_actor
 where c.id=s.course_id and not p.archived and (p.role='admin' or (p.role='lecturer' and c.lecturer_id=p_actor)))
 or not exists(select 1 from public.enrollments where course_id=s.course_id and student_id=p_student and created_at<=s.closes_at)
 then raise exception 'invalid_mark'; end if;
 insert into public.attendance(session_id,student_id,status,edited_by,edit_note,edited_at)
 values(s.id,p_student,'present',p_actor,p_note,now()) returning id into mark;
 insert into public.attendance_reviews(attendance_id,reviewer_id,previous_status,new_status,note)
 values(mark,p_actor,'not_scanned','present',p_note);
end $$;
revoke execute on function public.mark_in_person(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.mark_in_person(uuid,uuid,uuid,text) to service_role;
create or replace function public.quick_class(p_teacher uuid,p_code text,p_name text,p_term text,p_room uuid,p_credits int)
returns uuid language plpgsql security invoker set search_path='' as $$
declare subject uuid; course uuid;
begin
  if not exists(select 1 from public.profiles where id=p_teacher and role='lecturer' and not archived)
    then raise exception 'invalid_teacher'; end if;
  insert into public.subjects(code,name,credits) values('QR-'||gen_random_uuid()::text,p_name,p_credits) returning id into subject;
  insert into public.courses(code,subject_id,semester,lecturer_id,room_id,capacity)
    values(p_code,subject,p_term,p_teacher,p_room,300) returning id into course;
  return course;
end $$;
