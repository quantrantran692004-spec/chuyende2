-- Chỉ chuyển buổi đã chốt vào thùng rác. Khôi phục giữ nguyên kết quả và ảnh.
alter table public.class_sessions add column deleted_at timestamptz,
  add column deleted_by uuid,
  add constraint closed_before_trash check (deleted_at is null or status='closed');

create policy visible_sessions on public.class_sessions as restrictive for select to authenticated
  using (deleted_at is null);
create policy visible_marks on public.attendance as restrictive for select to authenticated
  using (session_id in (select id from public.class_sessions));

-- Luôn kiểm tra lại người phụ trách và khóa buổi trong cùng giao dịch.
create function public.manage_roll(p_actor uuid, p_session uuid, p_action text,
  p_ids uuid[] default null, p_status text default null, p_note text default null, p_title text default null)
returns int language plpgsql security invoker set search_path='' as $$
declare s public.class_sessions; affected int;
begin
  if p_action='edit' and cardinality(p_ids)=1 then
    select session_id into p_session from public.attendance where id=p_ids[1];
  end if;
  select b.* into s from public.class_sessions b
    join public.courses c on c.id=b.course_id
    join public.profiles p on p.id=p_actor
    where b.id=p_session and not c.archived and not p.archived and not p.must_change_password
      and (p.role='admin' or (p.role='lecturer' and c.lecturer_id=p.id))
    for update of b for share of c,p;
  if not found then raise exception 'forbidden' using errcode='42501'; end if;

  if p_action='restore' and s.deleted_at is not null then
    update public.class_sessions set deleted_at=null, deleted_by=null where id=s.id;
    return 1;
  end if;
  if s.deleted_at is not null then raise exception 'deleted'; end if;
  if p_action='trash' and s.status='closed' then
    update public.class_sessions set deleted_at=now(),deleted_by=p_actor where id=s.id;
    return 1;
  elsif p_action='rename' and length(trim(p_title)) between 1 and 200 then
    update public.class_sessions set title=trim(p_title) where id=s.id;
    return 1;
  elsif s.status in ('open','closed') and (
      (p_action='review' and cardinality(p_ids) between 1 and 1000 and p_status in ('present','absent'))
      or (p_action='edit' and cardinality(p_ids)=1 and p_status in ('present','absent','excused','suspect'))
    ) then
    if p_status='absent' and length(trim(coalesce(p_note,'')))<3 then raise exception 'reason'; end if;
    update public.attendance set status=p_status, edited_at=now(), edited_by=p_actor,
      edit_note=coalesce(nullif(trim(p_note),''),case p_status when 'present' then 'Đã duyệt'
        when 'excused' then 'Có phép' else 'Chuyển về chờ duyệt' end)
      where session_id=s.id and id=any(p_ids) and (p_action='edit' or status='suspect');
    get diagnostics affected = row_count;
    return affected;
  end if;
  raise exception 'invalid_state';
end $$;

-- Xếp đúng những sinh viên đã gửi yêu cầu, theo thứ tự, trong giới hạn sĩ số.
create function public.accept_join_batch(p_actor uuid,p_course uuid,p_students uuid[])
returns int language plpgsql security invoker set search_path='' as $$
declare available int; affected int;
begin
  select c.capacity into available from public.courses c join public.profiles p on p.id=p_actor
    where c.id=p_course and not c.archived and not p.archived and not p.must_change_password
    and (p.role='admin' or (p.role='lecturer' and c.lecturer_id=p.id))
    for update of c;
  if not found then raise exception 'forbidden' using errcode='42501'; end if;
  available:=greatest(0,available-(select count(*) from public.enrollments where course_id=p_course));
  insert into public.enrollments(course_id,student_id)
    select r.course_id,r.student_id from public.join_requests r join public.profiles p on p.id=r.student_id
    where r.course_id=p_course and r.student_id=any(p_students) and p.role='student' and not p.archived
      and not exists(select 1 from public.enrollments e where e.course_id=p_course and e.student_id=r.student_id)
    order by r.created_at,r.student_id limit available for update of r
    on conflict do nothing;
  get diagnostics affected = row_count;
  delete from public.join_requests r where r.course_id=p_course and r.student_id=any(p_students)
    and exists(select 1 from public.enrollments e where e.course_id=p_course and e.student_id=r.student_id);
  return affected;
end $$;
revoke execute on function public.manage_roll(uuid,uuid,text,uuid[],text,text,text),
  public.accept_join_batch(uuid,uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.manage_roll(uuid,uuid,text,uuid[],text,text,text),
  public.accept_join_batch(uuid,uuid,uuid[]) to service_role;

-- Yêu cầu ngoài danh sách không phải là điểm danh và không tự cấp quyền truy cập.
create table public.roll_requests (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.class_sessions on delete cascade,
  requester uuid references public.profiles,
  name text not null, student_code text, email text not null, class_name text not null,
  device_hash text not null, photo text, photo_hash text not null unique,
  reasons text[] not null default '{}', submitted_at timestamptz not null default now(),
  state text not null default 'pending' check (state in ('pending','accepted','rejected')),
  reviewed_at timestamptz, reviewer uuid references public.profiles, note text
);
alter table public.roll_requests enable row level security;
revoke all on public.roll_requests from public, anon, authenticated;
grant all on public.roll_requests to service_role;
create unique index one_request_device on public.roll_requests(session_id,device_hash) where state<>'rejected';
create unique index one_request_email on public.roll_requests(session_id,email) where state<>'rejected';
create index requests_by_session on public.roll_requests(session_id,state,submitted_at);

create function public.submit_roll_request(p_session uuid,p_actor uuid,p_device text,p_photo text,
  p_hash text,p_reasons text[],p_name text,p_email text,p_code text,p_class text)
returns void language plpgsql security invoker set search_path='' as $$
declare s public.class_sessions; who public.profiles; dev uuid;
begin
  select b.* into s from public.class_sessions b join public.courses c on b.course_id=c.id
    where b.id=p_session and b.status='open' and not c.archived for update of b;
  if not found or clock_timestamp()<s.opens_at or clock_timestamp()>=s.closes_at then raise exception 'closed'; end if;
  if (select count(*) from public.roll_requests where session_id=p_session)>=1500
    or (select count(*) from public.roll_requests where session_id=p_session and device_hash=p_device)>=5
    or exists(select 1 from public.attendance_photos where photo_hash=p_hash)
    or exists(select 1 from public.attendance a join public.devices d on d.id=a.device_id
        where a.session_id=p_session and d.device_hash=p_device)
    then raise exception 'duplicate'; end if;
  if p_actor is not null then
    select * into who from public.profiles where id=p_actor and role='student' and not archived and not must_change_password;
    if not found or who.email is null then raise exception 'profile'; end if;
    p_name:=who.full_name; p_email:=lower(who.email); p_code:=who.student_code; p_class:=coalesce(who.class_name,'');
    select id into dev from public.devices where user_id=p_actor and device_hash=p_device and revoked_at is null;
    delete from public.capture_receipts where student_id=p_actor and device_id=dev and photo_hash=p_hash
      and received_at between clock_timestamp()-interval '120 seconds' and clock_timestamp()+interval '5 seconds';
    if not found then raise exception 'expired_photo'; end if;
  end if;
  insert into public.roll_requests(session_id,requester,name,student_code,email,class_name,device_hash,photo,photo_hash,reasons)
    values(p_session,p_actor,p_name,p_code,p_email,p_class,p_device,p_photo,p_hash,p_reasons);
end $$;

create function public.decide_roll_request(p_actor uuid,p_session uuid,p_request uuid,p_accept boolean,p_note text)
returns text language plpgsql security invoker set search_path='' as $$
declare s public.class_sessions; r public.roll_requests; target uuid; mark uuid; dev uuid; result text; previous text;
begin
  select b.* into s from public.class_sessions b join public.courses c on c.id=b.course_id
    join public.profiles p on p.id=p_actor where b.id=p_session and b.deleted_at is null
      and not c.archived and not p.archived and not p.must_change_password
      and (p.role='admin' or (p.role='lecturer' and c.lecturer_id=p.id)) for update of b,c;
  if not found then raise exception 'forbidden' using errcode='42501'; end if;
  select * into r from public.roll_requests where session_id=s.id and id=p_request and state='pending' for update;
  if not found then return 'handled'; end if;
  if not p_accept then
    if length(trim(coalesce(p_note,'')))<3 then raise exception 'reason'; end if;
    update public.roll_requests set state='rejected',note=p_note,reviewer=p_actor,reviewed_at=now(),photo=null where id=r.id;
    if r.requester is not null then
      insert into public.notifications(user_id,title,body,created_by)
        values(r.requester,'Từ chối điểm danh '||s.title,p_note,p_actor);
    end if;
    return 'rejected';
  end if;
  select id into target from public.profiles where role='student' and not archived and
    ((r.requester is not null and id=r.requester) or (r.requester is null and lower(email)=r.email
      and (r.student_code is null or student_code=r.student_code))) for share;
  if not found then return 'missing'; end if;
  if exists(select 1 from public.devices where revoked_at is null and
        ((device_hash=r.device_hash and user_id<>target) or (user_id=target and device_hash<>r.device_hash)))
    or exists(select 1 from public.attendance a join public.devices d on d.id=a.device_id
       where a.session_id=s.id and d.device_hash=r.device_hash and a.student_id<>target)
    then return 'device'; end if;
  select id into dev from public.devices where user_id=target and device_hash=r.device_hash and revoked_at is null;
  select id,status into mark,previous from public.attendance where session_id=s.id and student_id=target for update;
  if found and not exists(select 1 from public.attendance where id=mark and status='absent' and edited_at is null and scanned_at is null)
    then return 'exists'; end if;
  result:=public.add_to_course(s.course_id,target,p_actor);
  if result not in ('added','exists') then return result; end if;
  delete from public.join_requests where course_id=s.course_id and student_id=target;
  if mark is null then
    insert into public.attendance(session_id,student_id,device_id,status,scanned_at,reasons,edited_by,edited_at,edit_note)
      values(s.id,target,dev,'present',r.submitted_at,r.reasons,p_actor,now(),'Đã xác minh tại lớp') returning id into mark;
    insert into public.attendance_reviews(attendance_id,reviewer_id,previous_status,new_status,note)
      values(mark,p_actor,'not_scanned','present','Đã xác minh tại lớp');
  else
    update public.attendance set status='present',scanned_at=r.submitted_at,reasons=r.reasons,device_id=dev,
      edited_by=p_actor,edited_at=now(),edit_note='Đã xác minh tại lớp' where id=mark;
  end if;
  insert into public.attendance_photos(attendance_id,photo,photo_hash,received_at) values(mark,r.photo,r.photo_hash,r.submitted_at);
  update public.roll_requests set state='accepted',photo=null,reviewer=p_actor,reviewed_at=now(),requester=target where id=r.id;
  return 'accepted';
end $$;
revoke execute on function public.submit_roll_request(uuid,uuid,text,text,text,text[],text,text,text,text),
  public.decide_roll_request(uuid,uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.submit_roll_request(uuid,uuid,text,text,text,text[],text,text,text,text),
  public.decide_roll_request(uuid,uuid,uuid,boolean,text) to service_role;
