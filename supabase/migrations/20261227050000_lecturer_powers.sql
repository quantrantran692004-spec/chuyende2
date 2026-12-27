-- Giảng viên tự quản lớp mình dạy. Chạy một lần, TRƯỚC khi đưa bản web mới lên.
begin;

-- Nhật ký thao tác nhạy cảm của giảng viên. Không ghi được nhật ký thì máy chủ không cho làm.
create table public.staff_actions (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  course_id uuid references public.courses(id) on delete set null,
  student_id uuid references public.profiles(id) on delete set null,
  detail text not null check (length(detail) between 1 and 1000),
  failed boolean not null default false,
  created_at timestamptz not null default now()
);
create index staff_actions_time on public.staff_actions(created_at desc);
alter table public.staff_actions enable row level security;
revoke all on public.staff_actions from anon, authenticated;
grant select on public.staff_actions to authenticated;
grant all on public.staff_actions to service_role;
grant usage on sequence public.staff_actions_id_seq to service_role;
create policy staff_action_read on public.staff_actions for select to authenticated using ((select public.is_admin()));

-- Ai lưu trữ lớp: giảng viên chỉ tự khôi phục lớp do chính mình lưu trữ, không mở lại học kỳ quản trị đã khóa.
-- Không đặt khóa ngoại để các truy vấn đang nối courses với profiles không bị mơ hồ.
alter table public.courses add column archived_by uuid;
create function public.clear_archived_by() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if not new.archived then new.archived_by := null; end if;
  return new;
end $$;
revoke execute on function public.clear_archived_by() from public, anon, authenticated;
create trigger forget_archiver before update of archived on public.courses
  for each row execute function public.clear_archived_by();

commit;
