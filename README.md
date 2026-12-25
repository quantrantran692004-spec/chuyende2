# Cổng quản lý đào tạo + Điểm danh QR chống gian lận

Đồ án môn **Chuyên đề 2**: “Xây dựng hệ thống web điểm danh sinh viên sử dụng mã QR chống gian lận”.
Đây là **bản demo đồ án sinh viên**, không phải hệ thống chính thức của trường. Dữ liệu là dữ liệu mẫu.

- Giao diện kiểu cổng thông tin trường đại học (đầu trang, menu chức năng, bảng tin, thông báo), màu theo nhận diện ICTU.
- Phân hệ trọng tâm: điểm danh bằng **mã QR động** có nhiều lớp chống gian lận.
- Các phân hệ quản lý trường: chương trình đào tạo, đăng ký học phần, thời khoá biểu, kết quả học tập, lịch thi, đánh giá, học phí, dịch vụ một cửa, thông báo.
- **Trợ lý AI (chatbot)** gọi AI bên ngoài bằng API key quản trị nhập; key mã hoá ở server.

## Công nghệ

| Lớp | Công nghệ |
| --- | --- |
| Giao diện + API | Next.js 15 (App Router, TypeScript), Tailwind CSS, chạy trên **Vercel** |
| CSDL, đăng nhập, thời gian thực | **Supabase** (PostgreSQL + Row Level Security, Auth, Realtime) |
| QR | `qrcode.react` (vẽ), `html5-qrcode` (quét bằng camera trong trang) |
| Khác | Zod (kiểm dữ liệu), ExcelJS (xuất Excel), Vitest (kiểm thử) |

## Chống gian lận hoạt động thế nào

| Gian lận | Cách chặn | Ở đâu trong code |
| --- | --- | --- |
| Chụp mã gửi bạn ở nhà | Mã đổi mỗi 10 giây, sống tối đa 15 giây | `lib/attendance/qr-code-token.ts` |
| Tự tạo mã giả, sửa mã | Chữ ký HMAC-SHA256 bằng khoá riêng từng buổi, khoá không rời server | `lib/attendance/qr-code-token.ts`, cột `qr_secret` bị che bằng quyền theo cột |
| Một người đăng nhập nhiều tài khoản để điểm danh hộ | Mỗi tài khoản một thiết bị; mỗi thiết bị một người mỗi buổi | `app/api/attendance/scan/route.ts`, ràng buộc `unique (session_id, device_id)` |
| Ở ngoài lớp | GPS trong bán kính phòng + IP thuộc mạng trường | `lib/attendance/anti-cheat-checks.ts` |
| Giả GPS | Đối chiếu mạng; độ chính xác bất thường → Nghi vấn | `lib/attendance/anti-cheat-checks.ts` |
| Giả địa chỉ IP bằng header | Chỉ đọc header IP khi chạy trên Vercel | `getClientIpAddress` trong `lib/attendance/anti-cheat-checks.ts` |
| Tự ghi điểm danh qua API Supabase | RLS không có policy ghi; chỉ API (service role) ghi sau khi kiểm đủ | `supabase/migrations` |
| Dò mã liên tục | Tối đa 10 lần quét mỗi phút | `lib/attendance/rate-limit.ts` |

Kết quả quét: **Có mặt**, **Nghi vấn** (giảng viên duyệt) hoặc **Từ chối**. Mọi lần quét ghi vào `scan_logs`.

## Tạo và chiếu mã điểm danh

1. Đăng nhập tài khoản giảng viên đã được phân công lớp hoặc tài khoản quản trị.
2. Vào **Giảng dạy → Tạo buổi điểm danh**, chọn lớp, phòng và giờ đóng.
3. Bấm **Tạo và mở mã QR** để hiển thị mã ngay trên bảng theo dõi. Bấm **Chiếu mã QR** để mở màn chiếu riêng.
4. Nếu muốn lưu trước, chọn **Lưu buổi nháp** rồi mở thủ công khi bắt đầu.
5. Sinh viên gắn thiết bị tại **Thông tin cá nhân → Thiết bị điểm danh**, sau đó quét mã đang hiển thị.

Khi bật kiểm tra mạng, quản trị cần điền dải IP công cộng của trường trong **Quản trị → Phòng học**. Phòng chưa có dải IP sẽ khiến lượt quét được đánh dấu nghi vấn.
Khi chạy ngoài Vercel, ứng dụng không tin header IP từ máy khách. Lượt quét có kiểm tra mạng sẽ cần giảng viên xem lại. Trên Vercel, xem [tài liệu về request headers](https://vercel.com/docs/headers/request-headers).

## Các lớp bảo mật khác

- Người chưa đăng nhập không đọc được bảng nào, không gọi được hàm nào trong CSDL.
- Đã tắt tự đăng ký tài khoản trên Supabase: chỉ quản trị tạo tài khoản.
- Đăng nhập xong chỉ chuyển về trang nội bộ (chặn link chuyển hướng sang trang lạ).
- Header bảo mật cho mọi trang: chống nhúng iframe, chỉ cho chính trang dùng camera và GPS (`next.config.ts`).
- API key AI mã hoá AES-256-GCM; trình duyệt chỉ thấy 4 ký tự cuối. "Xoá lịch sử chat" chỉ ẩn tin nhắn nên không lách được giới hạn 20 câu mỗi giờ.
- Không có mật khẩu nào viết sẵn trong code: mật khẩu tài khoản demo do quản trị tự đặt khi tạo dữ liệu mẫu.

## Chạy trên máy (local)

Cần: Node.js 22+, Docker Desktop, [Supabase CLI](https://supabase.com/docs/guides/cli).

```bash
npm install
supabase init                # lần đầu, nếu chưa có supabase/config.toml
supabase start               # chạy Postgres, Auth, Realtime trên máy; in ra URL và các khoá
supabase db reset            # tạo bảng + RLS từ supabase/migrations
cp .env.example .env.local   # điền URL, anon key, service role key in ra ở trên, và DEMO_PASSWORD
npm run seed                 # tạo dữ liệu mẫu (mật khẩu là DEMO_PASSWORD bạn đặt)
npm run dev                  # mở http://localhost:3000
```

**Thử quét bằng điện thoại thật:** camera và GPS chỉ chạy trên HTTPS. Dùng `npm run dev:https` và mở bằng IP máy tính trong cùng wifi, hoặc thử trên bản deploy Vercel.

## Deploy lên Vercel + Supabase

1. Tạo dự án trên [supabase.com](https://supabase.com) (vùng Asia-Pacific).
2. Supabase → SQL Editor: dán toàn bộ file `supabase/migrations/20261225000000_init.sql` rồi bấm Run.
3. Supabase → Authentication → Sign In / Providers: tắt "Allow new users to sign up".
4. Supabase → Authentication → Users → Add user: tạo tài khoản quản trị (email + mật khẩu của bạn), rồi trong SQL Editor chạy:
   `insert into public.profiles (id, role, full_name, email) select id, 'admin', 'Quản trị hệ thống', email from auth.users where email = 'email-cua-ban@...';`
5. Đưa code lên Vercel (`npx vercel deploy --prod` hoặc Import từ GitHub).
6. Vercel → Settings → Environment Variables, thêm (lấy ở Supabase → Project Settings → API Keys):
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (chỉ đặt ở đây, **không** đưa lên GitHub)
   - `ENCRYPTION_KEY` không bắt buộc: bỏ trống thì khoá mã hoá được suy ra từ service role key.
   Thêm xong thì Redeploy.
7. Supabase → Authentication → URL Configuration: đặt **Site URL** là tên miền vercel.app.
8. Đăng nhập bằng tài khoản quản trị → **Quản trị → Dữ liệu mẫu**: đặt mật khẩu chung rồi bấm Tạo.
9. **Phòng học**: sửa toạ độ phòng thật (nút "Lấy vị trí hiện tại" khi đứng trong phòng), thêm dải IP wifi trường nếu biết.
10. **Cấu hình AI**: chọn nhà cung cấp, nhập API key, bấm **Kiểm tra key**.

Gói miễn phí: Vercel Hobby dùng cho dự án cá nhân không thương mại; dự án Supabase miễn phí có thể bị tạm dừng khi lâu không dùng, nên mở lại vài ngày trước buổi báo cáo.

## Kiểm thử

```bash
npm test        # kiểm thử tạo buổi, mã QR, chống gian lận, lấy IP, mã hoá API key
npm run lint    # kiểm kiểu TypeScript
npm run build   # build bản production
```

Kịch bản gian lận cần chứng minh bị chặn (làm bảng kết quả trong báo cáo): mã quá 15 giây, sửa chữ ký, hai tài khoản một máy, máy chưa gắn, ngoài phòng nhưng dùng wifi trường (Nghi vấn), ngoài phòng dùng 4G (Từ chối), quét sau khi đóng buổi, quét hai lần, tự ghi qua API Supabase bằng anon key, gửi 30 request/phút.

## Cấu trúc thư mục

Mỗi file đều có chú thích ở đầu nói file đó làm gì. Tên biến, tên hàm viết đầy đủ, không viết tắt.

```
diem-danh-qr/
├── app/                              Các trang web và API (Next.js: mỗi thư mục là một đường dẫn)
│   ├── layout.tsx                    Khung HTML gốc, font chữ
│   ├── globals.css                   CSS dùng chung (card, nút, bảng...)
│   ├── dang-nhap/                    Trang đăng nhập
│   ├── chieu/[id]/                   Màn chiếu mã QR toàn màn hình cho giảng viên
│   ├── (portal)/                     Các trang sau khi đăng nhập (có đầu trang, menu, nút chat)
│   │   ├── trang-chu/                Trang chủ: thông báo, lịch hôm nay
│   │   ├── diem-danh/                Sinh viên: buổi đang mở, quét mã, lịch sử chuyên cần
│   │   ├── giang-vien/               Giảng viên: lớp, tạo buổi, theo dõi trực tiếp, nhập điểm
│   │   ├── quan-tri/                 Quản trị: tổng quan, phòng, thiết bị, thông báo, dịch vụ, AI, dữ liệu mẫu
│   │   ├── dao-tao/ dang-ky/ ca-nhan/ danh-gia/ tai-chinh/ dich-vu/ thong-bao/ tro-ly-ai/
│   └── api/                          API phía server (mỗi file route.ts là một API)
│       ├── attendance/scan/          Lõi chống gian lận khi quét mã
│       ├── sessions/                 Tạo, mở, đóng buổi; lấy mã QR mới
│       ├── devices/ registrations/ grades/ courses/ chat/
│       └── admin/                    API chỉ quản trị dùng (cấu hình AI, gỡ thiết bị, dữ liệu mẫu)
├── components/                       Mảnh giao diện dùng lại
│   ├── layout/                       Đầu trang, menu, nút đăng xuất
│   ├── chatbot/                      Khung chat và nút chat nổi
│   └── common/                       Tiêu đề trang, khung Card, nhãn trạng thái
├── lib/                              Code xử lý (không phải giao diện)
│   ├── supabase/                     3 kiểu kết nối CSDL: trình duyệt, server, quản trị
│   ├── auth/                         Lấy người đang đăng nhập, kiểm tra vai trò
│   ├── attendance/                   Mã QR động, kiểm tra GPS/IP, mã thiết bị, giới hạn tần suất
│   ├── chatbot/                      Gọi AI bên ngoài, mã hoá API key
│   ├── common/                       Định dạng ngày giờ/tiền, nhãn tiếng Việt, kiểm tra dữ liệu
│   └── demo-data/                    Tạo dữ liệu mẫu
├── supabase/migrations/              File SQL: bảng, ràng buộc, phân quyền RLS, Realtime
├── scripts/seed.mts                  Tạo dữ liệu mẫu từ máy tính
├── tests/                            Kiểm thử tự động (Vitest)
├── middleware.ts                     Chạy trước mỗi trang: chưa đăng nhập thì về trang đăng nhập
└── next.config.ts                    Cấu hình Next.js và header bảo mật
```

## Hạn chế (ghi trong báo cáo)

- Mã thiết bị lưu trong trình duyệt; xoá dữ liệu trình duyệt thì phải nhờ quản trị gỡ máy cũ.
- GPS trong nhà có thể lệch 20–50 m nên chỉ đánh dấu Nghi vấn, không từ chối khi mạng đúng.
- Trên Vercel, IP là IP công cộng của cả trường: biết có dùng wifi trường, không biết phòng nào.
- Không chặn được việc đưa cả điện thoại cho bạn mang tới lớp; giảm bằng gọi tên kiểm tra ngẫu nhiên.
- Trang web không chặn được chụp màn hình; hệ thống làm ảnh chụp vô dụng sau 15 giây.
