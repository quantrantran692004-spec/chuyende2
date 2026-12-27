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

notify pgrst, 'reload schema';
