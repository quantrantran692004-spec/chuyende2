/**
 * File: app/(portal)/giang-vien/buoi/moi/NewSessionForm.tsx
 * Mục đích: form tạo buổi điểm danh. Bên trái chọn lớp, thời gian, cách chống gian lận;
 * bên phải tóm tắt và nút mở mã QR. Tạo xong chuyển sang trang theo dõi buổi đó.
 */
"use client";

import { formatTime } from "@/lib/common/format-display";
import { sessionTitle } from "@/lib/common/session-title";
import { vietnamInput } from "@/lib/common/school";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type CourseOption = { id: string; label: string; students: number; defaultRoomId: string | null; /** Số buổi đã có. */ held: number };
type RoomOption = { id: string; name: string; hasNetwork: boolean };
type NewSessionFormProps = { courseOptions: CourseOption[]; rooms: RoomOption[]; preselectedCourseId?: string; /** Lớp đang hoặc sắp học, chọn sẵn nhưng vẫn đổi được. */ suggestedCourseId?: string };

const DEFAULT_OPEN_MINUTES = 15;
const QUICK_MINUTES = [5, 10, 15, 30];

export function NewSessionForm({ courseOptions, rooms, preselectedCourseId, suggestedCourseId }: NewSessionFormProps) {
  const router = useRouter();
  const firstCourseId = courseOptions.find((course) => course.id === (preselectedCourseId ?? suggestedCourseId))?.id ?? courseOptions[0]?.id ?? "";

  const [courseId, setCourseId] = useState(firstCourseId);
  const [roomId, setRoomId] = useState(courseOptions.find((course) => course.id === firstCourseId)?.defaultRoomId ?? "");
  const heldBy = (id: string) => courseOptions.find((option) => option.id === id)?.held ?? 0;
  const [title, setTitle] = useState("");
  const [opensAt, setOpensAt] = useState("");
  const [now, setNow] = useState<number | null>(null);

  const [duration,setDuration]=useState(DEFAULT_OPEN_MINUTES);
  const [rotateSeconds, setRotateSeconds] = useState(10);
  const [checkGps, setCheckGps] = useState(Boolean(roomId));
  const [checkNetwork, setCheckNetwork] = useState(Boolean(rooms.find(r => r.id === roomId)?.hasNetwork));
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const start = new Date();
    setTitle(sessionTitle(heldBy(firstCourseId), start));
    setOpensAt(vietnamInput(start));
    setNow(start.getTime());
    const clock = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(clock);
    // Chỉ đặt giá trị đầu; sau đó người dùng tự sửa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Đổi phòng thì bật sẵn các kiểm tra phòng đó hỗ trợ. */
  function chooseRoom(room: string) {
    setRoomId(room);
    setCheckGps(Boolean(room));
    setCheckNetwork(Boolean(rooms.find(r => r.id === room)?.hasNetwork));
  }

  function handleCourseChange(newCourseId: string) {
    // Chưa tự đặt tên thì tên buổi đi theo lớp vừa chọn.
    if (title === sessionTitle(heldBy(courseId), new Date())) setTitle(sessionTitle(heldBy(newCourseId), new Date()));
    setCourseId(newCourseId);
    chooseRoom(courseOptions.find((course) => course.id === newCourseId)?.defaultRoomId ?? "");
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
      const openImmediately = submitter?.value !== "draft";
      const openingDate = openImmediately ? new Date() : new Date(opensAt + ":00+07:00");
      const closingDate = new Date(+openingDate + duration*60000);
      if (!Number.isFinite(openingDate.getTime()) || !Number.isFinite(closingDate.getTime()) || closingDate <= openingDate) {
        setErrorMessage(openImmediately ? "Nhập thời gian điểm danh." : "Chọn giờ dự kiến cho buổi nháp.");
        return;
      }
      if ((checkGps || checkNetwork) && !roomId) {
        setErrorMessage("Chọn phòng học để kiểm tra GPS hoặc mạng.");
        return;
      }
      const response = await fetch("/api/sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          courseId,
          roomId: roomId || null,
          title: title.trim(),
          opensAt: openingDate.toISOString(),
          closesAt: closingDate.toISOString(),
          durationMinutes:duration,
          rotateSeconds,
          checkGps,
          checkNetwork,
          openImmediately,
        }),
      });
      const responseBody = await response.json().catch(() => ({}));
      if (!response.ok || !responseBody.id) {
        setErrorMessage(responseBody.message ?? "Không tạo được buổi điểm danh.");
        return;
      }
      router.push(`/giang-vien/buoi/${responseBody.id}`);

    } catch {
      setErrorMessage("Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const course = courseOptions.find((option) => option.id === courseId);
  const room = rooms.find((option) => option.id === roomId);
  const checks = [checkGps && "vị trí GPS", checkNetwork && "wifi trường"].filter(Boolean).join(" và ");

  return (
    <form onSubmit={handleSubmit} className="session-setup">
      <div className="space-y-4">
        <section className="card setup-block">
          <h2><span className="step-number">1</span>Buổi nào</h2>
          <div>
            <label className="label" htmlFor="session-course">Lớp học phần</label>
            <select disabled={!!preselectedCourseId} id="session-course" className="input" value={courseId} onChange={(event) => handleCourseChange(event.target.value)} required>
              {!courseOptions.length ? <option value="">Chưa có lớp được phân công</option> : null}
              {courseOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
            {course?.students === 0 && <p className="mt-2 text-sm text-ictu-red">Lớp chưa có sinh viên. <Link href={`/giang-vien/lop/${courseId}/them-sinh-vien`} className="text-link">Thêm sinh viên</Link></p>}
          </div>
          <div>
            <label className="label" htmlFor="session-title">Tên buổi</label>
            <input id="session-title" className="input" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} required />
          </div>
        </section>

        <section className="card setup-block">
          <h2><span className="step-number">2</span>Cho quét trong bao lâu</h2>
          <div className="quick-pick" role="group" aria-label="Chọn nhanh số phút">
            {QUICK_MINUTES.map((minutes) => <button type="button" key={minutes} aria-pressed={duration === minutes} onClick={() => setDuration(minutes)}>{minutes} phút</button>)}
            <label>Khác<input className="input" type="number" id="session-minutes" aria-label="Thời gian điểm danh (phút)" required min={1} max={240} value={duration||""} onChange={e=>setDuration(Number(e.target.value))}/></label>
          </div>
        </section>

        <section className="card setup-block">
          <h2><span className="step-number">3</span>Chống điểm danh hộ</h2>
          <div>
            <label className="label" htmlFor="session-room">Phòng học</label>
            <select id="session-room" className="input" value={roomId} onChange={(event) => chooseRoom(event.target.value)}>
              <option value="">Không kiểm tra phòng</option>
              {rooms.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
            </select>
          </div>
          <label className="check-row"><input type="checkbox" checked={checkGps} onChange={(event) => setCheckGps(event.target.checked)} />
            <span><strong>Kiểm tra vị trí GPS</strong><small>Điện thoại phải ở trong phạm vi phòng học.</small></span></label>
          <label className="check-row"><input type="checkbox" checked={checkNetwork} onChange={(event) => setCheckNetwork(event.target.checked)} />
            <span><strong>Kiểm tra wifi của trường</strong><small>Lượt quét ngoài mạng trường bị đánh dấu chờ duyệt.</small></span></label>
          {!checkGps && !checkNetwork && <p className="class-note">Không có gì để đối chiếu nên mọi lượt quét sẽ chờ giảng viên duyệt.</p>}
          {checkNetwork && room && !room.hasNetwork ? <p className="class-note">Phòng chưa khai báo mạng. Lượt quét sẽ chờ duyệt cho đến khi quản trị cấu hình.</p> : null}
          <details>
            <summary className="text-link cursor-pointer">Tùy chọn khác</summary>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="session-rotation">Đổi mã QR sau (giây)</label>
                <input id="session-rotation" type="number" min={5} max={60} required className="input" value={rotateSeconds} onChange={(event) => setRotateSeconds(Number(event.target.value))} />
              </div>
              <div>
                <label className="label" htmlFor="session-opens">Giờ dự kiến (chỉ khi lưu nháp)</label>
                <input id="session-opens" type="datetime-local" className="input" value={opensAt} onChange={(event) => setOpensAt(event.target.value)} />
              </div>
            </div>
          </details>
        </section>
      </div>

      <aside className="card setup-summary">
        <p className="summary-time">{duration || 0}<small>phút</small></p>
        <dl>
          <div><dt>Lớp</dt><dd>{course?.label ?? "Chưa chọn"}</dd></div>
          <div><dt>Đóng lúc</dt><dd>{now ? formatTime(new Date(now + duration * 60000)) : "—"} nếu mở ngay</dd></div>
          <div><dt>Phòng</dt><dd>{room?.name ?? "Không kiểm tra"}</dd></div>
          <div><dt>Đối chiếu</dt><dd>{checks || "Giảng viên duyệt tay"}</dd></div>
        </dl>
        {!courseOptions.length ? <p className="text-sm text-ictu-red">Chưa có lớp học phần để tạo buổi. Hãy kiểm tra phân công giảng viên.</p> : null}
        {errorMessage ? <p role="alert" className="text-sm text-ictu-red">{errorMessage}</p> : null}
        <button type="submit" value="open" className="btn-primary big" disabled={isSubmitting || !courseId}>
          {isSubmitting ? "Đang tạo…" : "Tạo và mở mã QR"}
        </button>
        <button type="submit" value="draft" className="btn-outline" disabled={isSubmitting || !courseId}>Lưu buổi nháp</button>
        <p className="text-sm text-slate-600">Hết giờ thì không quét thêm được. Bấm Đóng điểm danh để chốt danh sách vắng.</p>
      </aside>
    </form>
  );
}
