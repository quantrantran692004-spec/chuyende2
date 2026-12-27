-- CẬP NHẬT CƠ SỞ DỮ LIỆU 27/12/2026: dán cả file vào Supabase > SQL Editor rồi bấm Run.
-- Chạy TRƯỚC khi đưa bản web mới lên. Bản web đang chạy vẫn dùng bình thường sau khi chạy.
-- Chạy lại nhiều lần không lỗi. Không xóa hay sửa dữ liệu đang có. Lỗi giữa chừng thì không có gì thay đổi.
begin;

-- ===== 1. Ẩn tọa độ và dải mạng của phòng học với sinh viên =====
-- Sinh viên chỉ cần tên phòng. Tọa độ, bán kính và dải IP là dữ liệu chống gian lận:
-- biết chúng thì giả được vị trí. Máy chủ (service_role) vẫn đọc đủ; quản trị vẫn thêm, sửa, xóa được.
revoke select on public.rooms from authenticated;
grant select (id, name) on public.rooms to authenticated;

-- ===== 2. Sổ điểm và chấm bài =====
-- Sổ điểm có điểm chuyên cần và tối đa 3 bài kiểm tra; giảng viên chấm từng bài tập.
-- Chỉ thêm cột, không xóa hay đổi dữ liệu cũ. Chạy một lần trong Supabase > SQL Editor.
-- Quyền đọc giữ nguyên: sinh viên chỉ đọc được dòng của mình; ghi vẫn chỉ qua máy chủ.

alter table public.grades
  add column if not exists attendance_score numeric(4, 2) check (attendance_score between 0 and 10),
  add column if not exists attendance_manual boolean not null default false,
  add column if not exists test_scores numeric(4, 2)[] not null default '{}'
    check (cardinality(test_scores) <= 3 and 0 <= all (test_scores) and 10 >= all (test_scores));

alter table public.submissions
  add column if not exists score numeric(4, 2) check (score between 0 and 10),
  add column if not exists feedback text check (length(feedback) <= 2000),
  add column if not exists graded_at timestamptz;

-- Kiểm tra hạn nộp chỉ áp dụng khi sinh viên gửi bài, không chặn giảng viên chấm sau hạn.
-- Nộp lại bài thì điểm cũ bị xóa vì nội dung đã khác.
create or replace function public.validate_submission() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.submitted_at := clock_timestamp();
  if not exists (select 1 from public.assignments a join public.enrollments e using (course_id)
    where a.id = new.assignment_id and e.student_id = new.student_id and a.due_at > new.submitted_at)
  then raise exception 'submission_not_allowed' using errcode = 'P0001'; end if;
  if tg_op = 'UPDATE' then
    new.score := null;
    new.feedback := null;
    new.graded_at := null;
  end if;
  return new;
end $$;

drop trigger if exists submission_guard on public.submissions;
create trigger submission_guard before insert or update of content on public.submissions
  for each row execute function public.validate_submission();

-- ===== 3. Giảng viên tự quản lớp mình =====
-- Giảng viên tự quản lớp mình dạy. Chạy lại nhiều lần không lỗi. Chạy TRƯỚC khi đưa bản web mới lên.

-- Nhật ký thao tác nhạy cảm của giảng viên. Không ghi được nhật ký thì máy chủ không cho làm.
create table if not exists public.staff_actions (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  course_id uuid references public.courses(id) on delete set null,
  student_id uuid references public.profiles(id) on delete set null,
  detail text not null check (length(detail) between 1 and 1000),
  failed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists staff_actions_time on public.staff_actions(created_at desc);
alter table public.staff_actions enable row level security;
revoke all on public.staff_actions from anon, authenticated;
grant select on public.staff_actions to authenticated;
grant all on public.staff_actions to service_role;
grant usage on sequence public.staff_actions_id_seq to service_role;
drop policy if exists staff_action_read on public.staff_actions;
create policy staff_action_read on public.staff_actions for select to authenticated using ((select public.is_admin()));

-- Ai lưu trữ lớp: giảng viên chỉ tự khôi phục lớp do chính mình lưu trữ, không mở lại học kỳ quản trị đã khóa.
-- Không đặt khóa ngoại để các truy vấn đang nối courses với profiles không bị mơ hồ.
alter table public.courses add column if not exists archived_by uuid;
create or replace function public.clear_archived_by() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if not new.archived then new.archived_by := null; end if;
  return new;
end $$;
revoke execute on function public.clear_archived_by() from public, anon, authenticated;
drop trigger if exists forget_archiver on public.courses;
create trigger forget_archiver before update of archived on public.courses
  for each row execute function public.clear_archived_by();

notify pgrst, 'reload schema';
commit;

-- Kiểm tra: cả 5 dòng phải ghi "Đã xong".
select muc as "Mục", case when dat then 'Đã xong' else 'CÒN THIẾU' end as "Kết quả" from (values
  (1, 'Ẩn vị trí phòng học', not has_column_privilege('authenticated', 'public.rooms', 'lat', 'select')
      and has_column_privilege('authenticated', 'public.rooms', 'name', 'select')),
  (2, 'Điểm chuyên cần và bài kiểm tra', (select count(*) = 3 from information_schema.columns where table_schema = 'public' and table_name = 'grades'
      and column_name in ('attendance_score', 'attendance_manual', 'test_scores'))),
  (3, 'Chấm bài tập', (select count(*) = 3 from information_schema.columns where table_schema = 'public' and table_name = 'submissions'
      and column_name in ('score', 'feedback', 'graded_at'))
      and exists (select 1 from pg_trigger where tgname = 'submission_guard' and tgrelid = 'public.submissions'::regclass)),
  (4, 'Nhật ký thao tác của giảng viên', exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'staff_actions' and policyname = 'staff_action_read')),
  (5, 'Giảng viên lưu trữ lớp mình', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'courses' and column_name = 'archived_by')
      and exists (select 1 from pg_trigger where tgname = 'forget_archiver' and tgrelid = 'public.courses'::regclass))
) as kiem_tra(thu_tu, muc, dat) order by thu_tu;
