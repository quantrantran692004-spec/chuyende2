/**
 * File: app/(portal)/giang-vien/buoi/moi/NewSessionForm.tsx
 * Mục đích: form tạo buổi điểm danh. Tạo xong chuyển sang trang theo dõi buổi đó.
 */
"use client";

import { vietnamInput } from "@/lib/common/school";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type CourseOption = { id: string; label: string; defaultRoomId: string | null };
type RoomOption = { id: string; name: string; hasNetwork: boolean };
type NewSessionFormProps = { courseOptions: CourseOption[]; rooms: RoomOption[]; preselectedCourseId?: string };

const DEFAULT_OPEN_MINUTES = 15;

export function NewSessionForm({ courseOptions, rooms, preselectedCourseId }: NewSessionFormProps) {
  const router = useRouter();
  const firstCourseId = courseOptions.find((course) => course.id === preselectedCourseId)?.id ?? courseOptions[0]?.id ?? "";

  const [courseId, setCourseId] = useState(firstCourseId);
  const [roomId, setRoomId] = useState(courseOptions.find((course) => course.id === firstCourseId)?.defaultRoomId ?? "");
  const [title, setTitle] = useState("");
  const [opensAt, setOpensAt] = useState("");

  const [duration,setDuration]=useState(DEFAULT_OPEN_MINUTES);
  const [rotateSeconds, setRotateSeconds] = useState(10);
  const [checkGps, setCheckGps] = useState(Boolean(roomId));
  const [checkNetwork, setCheckNetwork] = useState(Boolean(rooms.find(r => r.id === roomId)?.hasNetwork));
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const now = new Date();
    setTitle(`Buổi học ngày ${now.toLocaleDateString("vi-VN", {timeZone:"Asia/Ho_Chi_Minh"})}`);
    setOpensAt(vietnamInput(now));

  }, []);

  /** Đổi lớp thì tự chọn phòng mặc định của lớp đó. */
  function handleCourseChange(newCourseId: string) {
    setCourseId(newCourseId);
    const room = courseOptions.find((course) => course.id === newCourseId)?.defaultRoomId ?? "";
    setRoomId(room);
    setCheckGps(Boolean(room));
    setCheckNetwork(Boolean(rooms.find(r => r.id === room)?.hasNetwork));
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
        setErrorMessage("Giờ đóng phải sau giờ mở.");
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

  return (
    <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className="label" htmlFor="session-course">Lớp học phần</label>
        <select disabled={!!preselectedCourseId} id="session-course" className="input" value={courseId} onChange={(event) => handleCourseChange(event.target.value)} required>
          {!courseOptions.length ? <option value="">Chưa có lớp được phân công</option> : null}
          {courseOptions.map((course) => (
            <option key={course.id} value={course.id}>
              {course.label}
            </option>
          ))}
        </select>
        <p className="text-sm text-slate-600 sm:col-span-2">Buổi nháp cần mở thủ công. Khi hết giờ, sinh viên không thể quét thêm. Chọn đóng buổi để chốt danh sách vắng.</p>
      {courseId && <Link href={`/giang-vien/lop/${courseId}/sinh-vien`} className="text-link sm:col-span-2">Thêm sinh viên cho lớp đã chọn</Link>}
      </div>

      <div className="sm:col-span-2">
        <label className="label" htmlFor="session-title">Tên buổi</label>
        <input id="session-title" className="input" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} required />
      </div>

      <div>
        <label className="label" htmlFor="session-room">Phòng học</label>
        <select id="session-room" className="input" value={roomId} onChange={(event) => { setRoomId(event.target.value); setCheckGps(Boolean(event.target.value)); setCheckNetwork(Boolean(rooms.find(r => r.id === event.target.value)?.hasNetwork)); }}>
          <option value="">Không kiểm tra phòng</option>
          {rooms.map((room) => (
            <option key={room.id} value={room.id}>
              {room.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="label" htmlFor="session-rotation">Chu kỳ đổi hình QR (giây)</label>
        <input id="session-rotation" type="number" min={5} max={60} required className="input" value={rotateSeconds} onChange={(event) => setRotateSeconds(Number(event.target.value))} />
      </div>

      <div>
        <label className="label" htmlFor="session-opens">Giờ dự kiến nếu lưu nháp</label>
        <input id="session-opens" type="datetime-local" className="input" value={opensAt} onChange={(event) => setOpensAt(event.target.value)} required />
      </div>

      <div>
        <label className="label" htmlFor="session-minutes">Thời gian điểm danh (phút)</label>
        <input className="input" type="number" id="session-minutes" required min={1} max={240} value={duration||""} onChange={e=>setDuration(Number(e.target.value))}/>
        <small>Mở ngay sẽ tính từ lúc bấm nút. Mã tự đổi trong suốt thời gian này.</small>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={checkGps} onChange={(event) => setCheckGps(event.target.checked)} /> Kiểm tra vị trí GPS
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={checkNetwork} onChange={(event) => setCheckNetwork(event.target.checked)} /> Kiểm tra mạng wifi của trường
      </label>

      {!checkGps && !checkNetwork && <p className="text-sm text-amber-800 sm:col-span-2">Không có GPS hoặc mạng để đối chiếu. Mọi lượt quét cần giảng viên duyệt.</p>}
      {checkNetwork && roomId && !rooms.find((room) => room.id === roomId)?.hasNetwork ? (
        <p className="text-sm text-amber-800 sm:col-span-2">Phòng chưa có dải IP cho phép. Lượt quét sẽ được đánh dấu nghi vấn cho đến khi quản trị cấu hình mạng.</p>
      ) : null}
      {!courseOptions.length ? <p className="text-sm text-ictu-red sm:col-span-2">Chưa có lớp học phần để tạo buổi. Hãy kiểm tra phân công giảng viên.</p> : null}
      {errorMessage ? <p role="alert" className="text-sm text-ictu-red sm:col-span-2">{errorMessage}</p> : null}

      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button type="submit" value="open" className="btn-primary" disabled={isSubmitting || !courseId}>
          {isSubmitting ? "Đang tạo…" : "Tạo và mở mã QR"}
        </button>
        <button type="submit" value="draft" className="btn-outline" disabled={isSubmitting || !courseId}>
          Lưu buổi nháp
        </button>
      </div>
    </form>
  );
}
