-- Bản nâng cấp cho CSDL đã chạy 20261225000000_init.sql. Chạy một lần, trong một giao dịch.
begin;

alter table public.profiles add column must_change_password boolean not null default false;
create index enrollments_student_idx on public.enrollments(student_id, course_id);
-- Không để mật khẩu tạm mở được dữ liệu lớp qua REST trước khi kích hoạt.
create or replace function public.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid() and not must_change_password
$$;
alter policy "đọc hồ sơ" on public.profiles using (
  id = (select auth.uid()) or public.is_admin()
  or (public.my_role() = 'lecturer' and exists (select 1 from public.enrollments e where e.student_id = profiles.id and public.teaches(e.course_id)))
);
-- Chỉ trả các cột phục vụ trang thiết bị, không tiết lộ mã dùng để xác minh lượt quét.
revoke select on public.devices from authenticated;
grant select (id, user_id, user_agent, created_at, revoked_at) on public.devices to authenticated;

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete cascade,
  author_id uuid not null references public.profiles,
  title text not null check (length(trim(title)) between 1 and 160),
  instructions text not null check (length(trim(instructions)) between 1 and 5000),
  due_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (due_at > created_at)
);
create index assignments_by_course on public.assignments(course_id, due_at);
create table public.submissions (
  assignment_id uuid not null references public.assignments on delete cascade,
  student_id uuid not null references public.profiles on delete cascade,
  content text not null check (length(trim(content)) between 1 and 8000),
  submitted_at timestamptz not null default now(),
  primary key (assignment_id, student_id)
);
create index submissions_by_student on public.submissions(student_id);
alter table public.assignments enable row level security;
alter table public.submissions enable row level security;
revoke all on public.assignments, public.submissions from anon, authenticated;
grant select on public.assignments, public.submissions to authenticated;
grant all on public.assignments, public.submissions to service_role;
create policy assignment_read on public.assignments for select to authenticated using (
  public.enrolled(course_id) or public.teaches(course_id) or public.is_admin()
);
create policy submission_read on public.submissions for select to authenticated using (
  exists (select 1 from public.assignments a where a.id = assignment_id
    and (student_id = (select auth.uid()) or public.teaches(a.course_id) or public.is_admin()))
);

-- Bảo đảm nộp lại đúng người, đúng hạn kể cả khi hai yêu cầu cùng tới.
create function public.validate_submission() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.submitted_at := clock_timestamp();
  if not exists (select 1 from public.assignments a join public.enrollments e using (course_id)
    where a.id = new.assignment_id and e.student_id = new.student_id and a.due_at > new.submitted_at)
  then raise exception 'submission_not_allowed' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger submission_guard before insert or update on public.submissions
  for each row execute function public.validate_submission();

-- Khóa theo lớp khi xếp sinh viên, để không vượt sĩ số khi thêm đồng thời.
create function public.add_to_course(p_course uuid, p_student uuid, p_actor uuid) returns text
language plpgsql security invoker set search_path = '' as $$
declare c public.courses;
begin
  select * into c from public.courses where id=p_course for update;
  if not found or not exists (select 1 from public.profiles where id=p_actor
    and (role='admin' or (role='lecturer' and id=c.lecturer_id))) then return 'forbidden'; end if;
  if not exists (select 1 from public.profiles where id=p_student and role='student') then return 'invalid'; end if;
  if exists (select 1 from public.enrollments where course_id=p_course and student_id=p_student) then return 'exists'; end if;
  if (select count(*) from public.enrollments where course_id=p_course) >= c.capacity then return 'full'; end if;
  insert into public.enrollments(course_id,student_id) values (p_course,p_student);
  return 'added';
end $$;

-- Giữ một lượt trước khi xác minh. Truy vấn đồng thời không dùng chung hạn mức.
create function public.reserve_scan(p_student uuid, p_ip text) returns bigint
language plpgsql security invoker set search_path = '' as $$
declare attempt bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_student::text, 0));
  if (select count(*) from public.scan_logs where user_id=p_student
      and created_at > clock_timestamp() - interval '60 seconds') >= 10 then return null; end if;
  insert into public.scan_logs(user_id,ip,result,reason,created_at)
    values(p_student,p_ip,'rejected','Lượt quét chưa hoàn tất',clock_timestamp()) returning id into attempt;
  return attempt;
end $$;

-- Chốt sổ và điền các lượt vắng trong cùng giao dịch. Không ghi vắng hồi tố.
create function public.close_roll(p_session uuid) returns int
language plpgsql security invoker set search_path = '' as $$
declare s public.class_sessions; rows_added int;
begin
  select * into s from public.class_sessions where id=p_session for update;
  if not found or s.status='draft' then raise exception 'not_open'; end if;
  if s.status='closed' then return 0; end if;
  update public.class_sessions set status='closed', closes_at=least(closes_at,clock_timestamp())
    where id=p_session returning * into s;
  insert into public.attendance(session_id,student_id,status)
    select s.id, e.student_id, 'absent' from public.enrollments e
    where e.course_id=s.course_id and e.created_at <= s.closes_at
    on conflict(session_id,student_id) do nothing;
  get diagnostics rows_added = row_count;
  return rows_added;
end $$;

create table public.capture_receipts (
  student_id uuid primary key references public.profiles on delete cascade,
  device_id uuid not null references public.devices on delete cascade,
  photo_hash text not null,
  received_at timestamptz not null
);
create table public.attendance_photos (
  attendance_id uuid primary key references public.attendance on delete cascade,
  photo text not null check (length(photo) between 30 and 180000),
  photo_hash text not null unique,
  received_at timestamptz not null
);
alter table public.capture_receipts enable row level security;
alter table public.attendance_photos enable row level security;
revoke all on public.capture_receipts, public.attendance_photos from anon,authenticated;
grant all on public.capture_receipts, public.attendance_photos to service_role;
grant select on public.attendance_photos to authenticated;
create policy evidence_read on public.attendance_photos for select to authenticated using (
  exists (select 1 from public.attendance a where a.id=attendance_id and (public.is_admin() or public.teaches_session(a.session_id)))
);

create function public.record_scan(p_session uuid, p_student uuid, p_device uuid, p_log bigint,
  p_status text, p_reasons text[], p_lat double precision, p_lng double precision, p_accuracy double precision, p_ip text, p_photo text, p_hash text)
returns timestamptz language plpgsql security invoker set search_path = '' as $$
declare s public.class_sessions; scan_time timestamptz; received timestamptz; mark_id uuid;
begin
  select * into s from public.class_sessions where id=p_session for share;
  scan_time := clock_timestamp();
  if not found or s.status <> 'open' or scan_time < s.opens_at or scan_time >= s.closes_at
    or p_status not in ('present','suspect') then return null; end if;
  perform 1 from public.enrollments where student_id=p_student and course_id=s.course_id for share;
  if not found then return null; end if;
  perform 1 from public.devices where id=p_device and user_id=p_student and revoked_at is null for share;
  if not found then return null; end if;
  if exists (select 1 from public.attendance a join public.devices d on d.id=a.device_id
      where a.session_id=p_session and d.device_hash=(select device_hash from public.devices where id=p_device))
    then return null; end if;
  delete from public.capture_receipts where student_id=p_student and device_id=p_device and photo_hash=p_hash
    and received_at between scan_time-interval '120 seconds' and scan_time+interval '5 seconds'
    returning received_at into received;
  if not found then raise exception 'expired_photo' using errcode='P0001'; end if;
  insert into public.attendance(session_id,student_id,device_id,status,reasons,lat,lng,accuracy_m,ip,scanned_at)
    values(p_session,p_student,p_device,p_status,p_reasons,p_lat,p_lng,p_accuracy,p_ip,scan_time) returning id into mark_id;
  insert into public.attendance_photos(attendance_id,photo,photo_hash,received_at) values(mark_id,p_photo,p_hash,received);
  update public.scan_logs set session_id=p_session,result=p_status,reason=nullif(array_to_string(p_reasons,'; '),'')
    where id=p_log and user_id=p_student and session_id is null;
  if not found then raise exception 'missing_scan'; end if;
  return scan_time;
end $$;

-- Những hàm này chỉ dùng phía máy chủ.
revoke execute on function public.validate_submission(), public.add_to_course(uuid,uuid,uuid),
  public.reserve_scan(uuid,text), public.close_roll(uuid),
  public.record_scan(uuid,uuid,uuid,bigint,text,text[],double precision,double precision,double precision,text,text,text)
  from public, anon, authenticated;
grant execute on function public.add_to_course(uuid,uuid,uuid), public.reserve_scan(uuid,text), public.close_roll(uuid),
  public.record_scan(uuid,uuid,uuid,bigint,text,text[],double precision,double precision,double precision,text,text,text)
  to service_role;
do $$
declare table_name text;
begin
  foreach table_name in array array['enrollments','attendance','class_sessions','devices','grades',
    'assignments','submissions','courses','rooms','course_schedules','exams','notifications','notification_reads','scan_logs']
  loop
    execute format('create policy active_profile on public.%I as restrictive to authenticated
      using ((select public.my_role()) is not null) with check ((select public.my_role()) is not null)', table_name);
  end loop;
end $$;

-- Lịch sử duyệt, kể cả khi sửa lại nhiều lần.
create table public.attendance_reviews (
  id bigint generated always as identity primary key,
  attendance_id uuid not null references public.attendance on delete cascade,
  reviewer_id uuid not null references public.profiles,
  previous_status text not null,
  new_status text not null,
  note text not null,
  reviewed_at timestamptz not null default now()
);
create index reviews_by_mark on public.attendance_reviews(attendance_id,reviewed_at desc);
alter table public.attendance_reviews enable row level security;
revoke all on public.attendance_reviews from anon,authenticated;
grant select on public.attendance_reviews to authenticated;
grant all on public.attendance_reviews to service_role;
grant usage on sequence public.attendance_reviews_id_seq to service_role;
create policy review_read on public.attendance_reviews for select to authenticated using (
  exists (select 1 from public.attendance a where a.id=attendance_id and (public.is_admin() or public.teaches_session(a.session_id)))
);
create function public.audit_attendance() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.attendance_reviews(attendance_id,reviewer_id,previous_status,new_status,note)
    values (new.id,new.edited_by,old.status,new.status,new.edit_note);
  return new;
end $$;
revoke execute on function public.audit_attendance() from public, anon, authenticated;
create trigger audit_status after update of status,edit_note on public.attendance
  for each row execute function public.audit_attendance();

create table public.profile_photos (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  photo text not null check (length(photo) between 30 and 180000 and photo like 'data:image/jpeg;base64,%'),
  updated_at timestamptz not null default now()
);
alter table public.profile_photos enable row level security;
revoke all on public.profile_photos from anon,authenticated;
grant select on public.profile_photos to authenticated;
grant all on public.profile_photos to service_role;
create policy photo_read on public.profile_photos for select to authenticated using (
  (select public.my_role()) is not null and exists (select 1 from public.profiles where id=user_id)
);

create function public.reserve_question(p_user uuid,p_question text) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,1));
  if (select count(*) from public.chat_messages where user_id=p_user and role='user'
    and created_at>clock_timestamp()-interval '1 hour')>=20 then return false; end if;
  insert into public.chat_messages(user_id,role,content) values(p_user,'user',p_question);
  return true;
end $$;

create function public.quick_class(p_teacher uuid,p_code text,p_name text,p_term text,p_room uuid,p_credits int)
returns uuid language plpgsql security invoker set search_path='' as $$
declare subject uuid; course uuid;
begin
  if not exists(select 1 from public.profiles where id=p_teacher and role='lecturer' and not must_change_password)
    then raise exception 'invalid_teacher'; end if;
  insert into public.subjects(code,name,credits) values('QR-'||gen_random_uuid()::text,p_name,p_credits) returning id into subject;
  insert into public.courses(code,subject_id,semester,lecturer_id,room_id,capacity)
    values(p_code,subject,p_term,p_teacher,p_room,300) returning id into course;
  return course;
end $$;
revoke execute on function public.reserve_question(uuid,text),public.quick_class(uuid,text,text,text,uuid,int) from public,anon,authenticated;
grant execute on function public.reserve_question(uuid,text),public.quick_class(uuid,text,text,text,uuid,int) to service_role;

create function public.single_live_session() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if new.status='open' and new.closes_at>clock_timestamp() then
    perform pg_advisory_xact_lock(hashtextextended(new.course_id::text,2));
    if exists(select 1 from public.class_sessions where course_id=new.course_id and id<>new.id
      and status='open' and closes_at>clock_timestamp() and opens_at<new.closes_at)
    then raise exception 'already_open'; end if;
  end if;
  return new;
end $$;
revoke execute on function public.single_live_session() from public,anon,authenticated;
create trigger guard_live_session before insert or update of status,closes_at on public.class_sessions
  for each row execute function public.single_live_session();
create index class_live_by_course on public.class_sessions(course_id,closes_at) where status='open';

commit;
