/**
 * File: app/(portal)/giang-vien/buoi/moi/NewSessionForm.tsx
 * Mục đích: form tạo buổi điểm danh. Tạo xong chuyển sang trang theo dõi buổi đó.
 */
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type CourseOption = { id: string; label: string; defaultRoomId: string | null };
type RoomOption = { id: string; name: string };
type NewSessionFormProps = { courseOptions: CourseOption[]; rooms: RoomOption[]; preselectedCourseId?: string };

const DEFAULT_OPEN_MINUTES = 15;

/** Đổi Date thành chuỗi "YYYY-MM-DDTHH:mm" cho ô chọn ngày giờ (datetime-local). */
function toDateTimeInputValue(date: Date): string {
  const twoDigits = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}T${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;
}

export function NewSessionForm({ courseOptions, rooms, preselectedCourseId }: NewSessionFormProps) {
  const router = useRouter();
  const now = new Date();
  const firstCourseId = preselectedCourseId ?? courseOptions[0]?.id ?? "";

  const [courseId, setCourseId] = useState(firstCourseId);
  const [roomId, setRoomId] = useState(courseOptions.find((course) => course.id === firstCourseId)?.defaultRoomId ?? "");
  const [title, setTitle] = useState(`Buổi học ngày ${now.toLocaleDateString("vi-VN")}`);
  const [opensAt, setOpensAt] = useState(toDateTimeInputValue(now));
  const [closesAt, setClosesAt] = useState(toDateTimeInputValue(new Date(now.getTime() + DEFAULT_OPEN_MINUTES * 60_000)));
  const [rotateSeconds, setRotateSeconds] = useState(10);
  const [checkGps, setCheckGps] = useState(true);
  const [checkNetwork, setCheckNetwork] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  /** Đổi lớp thì tự chọn phòng mặc định của lớp đó. */
  function handleCourseChange(newCourseId: string) {
    setCourseId(newCourseId);
    setRoomId(courseOptions.find((course) => course.id === newCourseId)?.defaultRoomId ?? "");
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    const response = await fetch("/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        courseId,
        roomId: roomId || null,
        title,
        opensAt: new Date(opensAt).toISOString(),
        closesAt: new Date(closesAt).toISOString(),
        rotateSeconds,
        checkGps,
        checkNetwork,
      }),
    });
    const responseBody = await response.json().catch(() => ({}));
    setIsSubmitting(false);

    if (!response.ok) return setErrorMessage(responseBody.message ?? "Không tạo được buổi");
    router.push(`/giang-vien/buoi/${responseBody.id}`);
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className="label">Lớp học phần</label>
        <select className="input" value={courseId} onChange={(event) => handleCourseChange(event.target.value)} required>
          {courseOptions.map((course) => (
            <option key={course.id} value={course.id}>
              {course.label}
            </option>
          ))}
        </select>
      </div>

      <div className="sm:col-span-2">
        <label className="label">Tên buổi</label>
        <input className="input" value={title} onChange={(event) => setTitle(event.target.value)} required />
      </div>

      <div>
        <label className="label">Phòng học</label>
        <select className="input" value={roomId} onChange={(event) => setRoomId(event.target.value)}>
          <option value="">Không kiểm tra phòng</option>
          {rooms.map((room) => (
            <option key={room.id} value={room.id}>
              {room.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="label">Đổi mã sau (giây)</label>
        <input type="number" min={5} max={60} className="input" value={rotateSeconds} onChange={(event) => setRotateSeconds(Number(event.target.value))} />
      </div>

      <div>
        <label className="label">Mở điểm danh</label>
        <input type="datetime-local" className="input" value={opensAt} onChange={(event) => setOpensAt(event.target.value)} required />
      </div>

      <div>
        <label className="label">Đóng điểm danh</label>
        <input type="datetime-local" className="input" value={closesAt} onChange={(event) => setClosesAt(event.target.value)} required />
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={checkGps} onChange={(event) => setCheckGps(event.target.checked)} /> Kiểm tra vị trí GPS
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={checkNetwork} onChange={(event) => setCheckNetwork(event.target.checked)} /> Kiểm tra mạng wifi của trường
      </label>

      {errorMessage ? <p className="text-sm text-ictu-red sm:col-span-2">{errorMessage}</p> : null}

      <div className="sm:col-span-2">
        <button className="btn-primary" disabled={isSubmitting || !courseId}>
          Tạo buổi
        </button>
      </div>
    </form>
  );
}
