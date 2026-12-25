-- =====================================================================
-- Cổng quản lý trường học + điểm danh QR chống gian lận
-- Đồ án Chuyên đề 2 (bản demo sinh viên, không phải hệ thống chính thức)
-- =====================================================================

-- ---------- Danh mục đào tạo ----------
create table public.programs (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  faculty text not null,
  total_credits int not null default 150
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  credits int not null check (credits between 1 and 10)
);

create table public.program_courses (
  program_id uuid not null references public.programs(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  semester int not null check (semester between 1 and 10),
  primary key (program_id, subject_id)
);

-- ---------- Người dùng ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('student', 'lecturer', 'admin')),
  full_name text not null,
  email text,
  student_code text unique,
  class_name text,
  faculty text,
  program_id uuid references public.programs(id),
  phone text,
  date_of_birth date,
  created_at timestamptz not null default now()
);

-- ---------- Phòng học (dùng cho chống gian lận) ----------
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  lat double precision not null,
  lng double precision not null,
  radius_m int not null default 50 check (radius_m between 10 and 1000),
  allowed_ip_cidrs text[] not null default '{}'
);

-- ---------- Lớp học phần, lịch, đăng ký ----------
create table public.registration_periods (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  semester text not null,
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  check (closes_at > opens_at)
);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id),
  code text not null,
  semester text not null,
  lecturer_id uuid references public.profiles(id),
  room_id uuid references public.rooms(id),
  capacity int not null default 60 check (capacity > 0),
  period_id uuid references public.registration_periods(id),
  unique (code, semester)
);

create table public.course_schedules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  weekday int not null check (weekday between 2 and 8), -- 2 = Thứ 2 ... 8 = Chủ nhật
  start_period int not null check (start_period between 1 and 15),
  periods int not null check (periods between 1 and 6),
  room_id uuid references public.rooms(id)
);

create table public.enrollments (
  course_id uuid not null references public.courses(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (course_id, student_id)
);

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  exam_at timestamptz not null,
  room text not null,
  form text not null default 'Tự luận'
);

create table public.grades (
  course_id uuid not null references public.courses(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  process_score numeric(4, 2) check (process_score between 0 and 10),
  exam_score numeric(4, 2) check (exam_score between 0 and 10),
  total_score numeric(4, 2) generated always as (round(process_score * 0.3 + exam_score * 0.7, 1)) stored,
  updated_at timestamptz not null default now(),
  primary key (course_id, student_id)
);

-- ---------- Điểm danh ----------
create table public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  device_hash text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
-- Mỗi sinh viên chỉ một thiết bị đang hoạt động; mỗi thiết bị chỉ gắn một tài khoản.
create unique index devices_one_active_per_user on public.devices (user_id) where revoked_at is null;
create unique index devices_one_user_per_device on public.devices (device_hash) where revoked_at is null;

create table public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  room_id uuid references public.rooms(id),
  title text not null,
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  rotate_seconds int not null default 10 check (rotate_seconds between 5 and 60),
  qr_secret text not null, -- sinh ở server, KHÔNG bao giờ gửi xuống trình duyệt
  check_gps boolean not null default true,
  check_ip boolean not null default true,
  status text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  check (closes_at > opens_at)
);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.class_sessions(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  device_id uuid references public.devices(id),
  status text not null check (status in ('present', 'suspect', 'absent', 'excused')),
  reasons text[] not null default '{}',
  lat double precision,
  lng double precision,
  accuracy_m double precision,
  ip text,
  scanned_at timestamptz,
  edited_by uuid references public.profiles(id),
  edit_note text,
  edited_at timestamptz,
  unique (session_id, student_id), -- một sinh viên một bản ghi mỗi buổi
  unique (session_id, device_id)   -- một máy chỉ điểm danh cho một người mỗi buổi
);

create table public.scan_logs (
  id bigint generated always as identity primary key,
  session_id uuid references public.class_sessions(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  result text not null check (result in ('present', 'suspect', 'rejected')),
  reason text,
  ip text,
  created_at timestamptz not null default now()
);
create index scan_logs_user_time on public.scan_logs (user_id, created_at desc);

-- ---------- Dịch vụ sinh viên ----------
create table public.evaluations (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  rating int not null check (rating between 1 and 5),
  comment text check (char_length(comment) <= 1000),
  created_at timestamptz not null default now(),
  unique (course_id, student_id)
);

create table public.tuition (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  semester text not null,
  amount_due bigint not null,
  amount_paid bigint not null default 0,
  due_date date,
  unique (student_id, semester)
);

create table public.service_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('xac_nhan_sinh_vien', 'bang_diem', 'the_sinh_vien', 'khac')),
  content text not null check (char_length(content) between 1 and 2000),
  status text not null default 'pending' check (status in ('pending', 'processing', 'done', 'rejected')),
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade, -- null = gửi tất cả
  title text not null,
  body text not null,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.notification_reads (
  notification_id uuid not null references public.notifications(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  read_at timestamptz not null default now(),
  primary key (notification_id, user_id)
);

-- ---------- Trợ lý AI ----------
create table public.ai_settings (
  id int primary key default 1 check (id = 1), -- chỉ một dòng cấu hình
  provider text not null check (provider in ('openai', 'anthropic', 'gemini', 'openai_compatible')),
  model text not null,
  base_url text,
  api_key_enc text not null, -- AES-256-GCM, chỉ server giải mã
  api_key_last4 text not null,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

create table public.chat_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now(),
  hidden_at timestamptz -- người dùng bấm "Xoá lịch sử" thì chỉ ẩn đi, vẫn giữ để đếm giới hạn số câu hỏi
);
create index chat_messages_user_time on public.chat_messages (user_id, created_at desc);

-- =====================================================================
-- Hàm hỗ trợ phân quyền (security definer để tránh vòng lặp RLS)
-- =====================================================================
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'admin', false)
$$;

create or replace function public.teaches(p_course uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.courses where id = p_course and lecturer_id = auth.uid())
$$;

create or replace function public.enrolled(p_course uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.enrollments where course_id = p_course and student_id = auth.uid())
$$;

create or replace function public.teaches_session(p_session uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.class_sessions s join public.courses c on c.id = s.course_id
    where s.id = p_session and c.lecturer_id = auth.uid()
  )
$$;

-- Đếm sĩ số lớp (sinh viên không đọc được danh sách người khác nên cần hàm này)
create or replace function public.course_counts() returns table (course_id uuid, enrolled int)
language sql stable security definer set search_path = public as $$
  select course_id, count(*)::int from public.enrollments group by course_id
$$;

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.programs enable row level security;
alter table public.subjects enable row level security;
alter table public.program_courses enable row level security;
alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.registration_periods enable row level security;
alter table public.courses enable row level security;
alter table public.course_schedules enable row level security;
alter table public.enrollments enable row level security;
alter table public.exams enable row level security;
alter table public.grades enable row level security;
alter table public.devices enable row level security;
alter table public.class_sessions enable row level security;
alter table public.attendance enable row level security;
alter table public.scan_logs enable row level security;
alter table public.evaluations enable row level security;
alter table public.tuition enable row level security;
alter table public.service_requests enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_reads enable row level security;
alter table public.ai_settings enable row level security;   -- không có policy: trình duyệt không đọc được
alter table public.chat_messages enable row level security;

-- =====================================================================
-- Quyền truy cập bảng (GRANT)
-- Dự án Supabase mới không tự mở bảng cho API nữa, nên phải cấp quyền rõ ràng.
-- Cấp quyền ở đây KHÔNG có nghĩa là ai cũng đọc được: RLS ở dưới vẫn lọc từng dòng.
-- =====================================================================
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
-- Người chưa đăng nhập (anon) không được đọc bảng nào
revoke all on all tables in schema public from anon;
-- Bảng cấu hình AI chứa API key đã mã hoá: chỉ server (service role) mới đụng tới
revoke all on public.ai_settings from authenticated;

-- Hàm hỗ trợ: chỉ người đã đăng nhập mới được gọi, người lạ (anon) không gọi được
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;

-- Danh mục: ai đăng nhập cũng đọc được, chỉ quản trị sửa
create policy "đọc danh mục" on public.programs for select to authenticated using (true);
create policy "qt sửa" on public.programs for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "đọc danh mục" on public.subjects for select to authenticated using (true);
create policy "qt sửa" on public.subjects for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "đọc danh mục" on public.program_courses for select to authenticated using (true);
create policy "qt sửa" on public.program_courses for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "đọc danh mục" on public.rooms for select to authenticated using (true);
create policy "qt sửa" on public.rooms for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "đọc danh mục" on public.registration_periods for select to authenticated using (true);
create policy "qt sửa" on public.registration_periods for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "đọc danh mục" on public.courses for select to authenticated using (true);
create policy "qt sửa" on public.courses for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "đọc danh mục" on public.course_schedules for select to authenticated using (true);
create policy "qt sửa" on public.course_schedules for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "đọc danh mục" on public.exams for select to authenticated using (true);
create policy "qt sửa" on public.exams for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Hồ sơ: đọc của mình; giảng viên và quản trị đọc được sinh viên; ai cũng đọc được tên giảng viên
create policy "đọc hồ sơ" on public.profiles for select to authenticated using (
  id = auth.uid() or public.is_admin() or public.my_role() = 'lecturer' or role in ('lecturer', 'admin')
);
create policy "qt sửa hồ sơ" on public.profiles for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Đăng ký học: ghi qua API (service role) để kiểm sĩ số, trùng lịch, đợt đăng ký
create policy "đọc đăng ký" on public.enrollments for select to authenticated using (
  student_id = auth.uid() or public.teaches(course_id) or public.is_admin()
);

create policy "đọc điểm" on public.grades for select to authenticated using (
  student_id = auth.uid() or public.teaches(course_id) or public.is_admin()
);

create policy "đọc thiết bị" on public.devices for select to authenticated using (user_id = auth.uid() or public.is_admin());

create policy "đọc buổi học" on public.class_sessions for select to authenticated using (
  public.enrolled(course_id) or public.teaches(course_id) or public.is_admin()
);
-- Che cột qr_secret khỏi trình duyệt bằng quyền theo cột
revoke select on public.class_sessions from anon, authenticated;
grant select (id, course_id, room_id, title, opens_at, closes_at, rotate_seconds, check_gps, check_ip, status, created_by, created_at)
  on public.class_sessions to authenticated;

create policy "đọc điểm danh" on public.attendance for select to authenticated using (
  student_id = auth.uid() or public.teaches_session(session_id) or public.is_admin()
);
-- Không có policy insert/update: chỉ API trên Vercel (service role) mới ghi được.

create policy "đọc nhật ký quét" on public.scan_logs for select to authenticated using (
  public.is_admin() or public.teaches_session(session_id)
);

create policy "đọc đánh giá" on public.evaluations for select to authenticated using (student_id = auth.uid() or public.is_admin());
create policy "gửi đánh giá" on public.evaluations for insert to authenticated with check (
  student_id = auth.uid() and public.enrolled(course_id)
);

create policy "đọc học phí" on public.tuition for select to authenticated using (student_id = auth.uid() or public.is_admin());
create policy "qt sửa học phí" on public.tuition for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "đọc yêu cầu" on public.service_requests for select to authenticated using (student_id = auth.uid() or public.is_admin());
create policy "gửi yêu cầu" on public.service_requests for insert to authenticated with check (
  student_id = auth.uid() and status = 'pending' and admin_note is null
);
create policy "qt xử lý yêu cầu" on public.service_requests for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "đọc thông báo" on public.notifications for select to authenticated using (
  user_id is null or user_id = auth.uid() or public.is_admin()
);
create policy "qt gửi thông báo" on public.notifications for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "đọc đã xem" on public.notification_reads for select to authenticated using (user_id = auth.uid());
create policy "đánh dấu đã xem" on public.notification_reads for insert to authenticated with check (user_id = auth.uid());

-- Chat: chỉ đọc tin của mình chưa bị ẩn. Ẩn lịch sử làm qua API (service role),
-- không cho xoá thật từ trình duyệt để không lách được giới hạn 20 câu mỗi giờ.
create policy "đọc chat của mình" on public.chat_messages for select to authenticated using (user_id = auth.uid() and hidden_at is null);

-- =====================================================================
-- Realtime: màn giảng viên nghe bảng attendance (Realtime tôn trọng RLS)
-- =====================================================================
alter publication supabase_realtime add table public.attendance;
