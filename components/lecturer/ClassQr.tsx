"use client";
/**
 * Khung mã QR đầu trang lớp, việc chính của cả hệ thống:
 * chưa mở thì chọn số phút, phòng rồi bấm một nút; đang mở thì hiện luôn mã, số người có mặt và giờ còn lại.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useSessionQr } from "@/lib/attendance/use-session-qr";
import { sessionTitle } from "@/lib/common/session-title";

export type QrRoom = { id: string; name: string; hasNetwork: boolean };
type LiveSession = { id: string; title: string; closesAt: string };
const MINUTES = [5, 10, 15, 30];

export function ClassQr({ courseId, students, held, rooms, defaultRoomId, live }: {
  courseId: string; students: number; /** Số buổi đã có, để đặt tên buổi mới. */ held: number; rooms: QrRoom[]; defaultRoomId: string | null; live?: LiveSession;
}) {
  return live ? <OpenQr key={live.id} session={live} /> : <CreateQr courseId={courseId} students={students} held={held} rooms={rooms} defaultRoomId={defaultRoomId} />;
}

function CreateQr({ courseId, students, held, rooms, defaultRoomId }: { courseId: string; students: number; held: number; rooms: QrRoom[]; defaultRoomId: string | null }) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [sending, setSending] = useState(false);
  const [minutes, setMinutes] = useState(15);
  const [roomId, setRoomId] = useState(defaultRoomId ?? "");
  const [error, setError] = useState("");
  const room = rooms.find(item => item.id === roomId);
  const busy = sending || refreshing;

  async function create() {
    setSending(true); setError("");
    try {
      const now = new Date();
      const response = await fetch("/api/sessions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        courseId, roomId: roomId || null, title: sessionTitle(held, now), opensAt: now.toISOString(), closesAt: new Date(+now + minutes * 60000).toISOString(),
        durationMinutes: minutes, rotateSeconds: 10, checkGps: !!room, checkNetwork: !!room?.hasNetwork, openImmediately: true,
      }) });
      if (!response.ok) setError((await response.json()).message ?? "Chưa tạo được mã.");
      else startRefresh(() => router.refresh());
    } catch { setError("Không kết nối được máy chủ. Hãy thử lại."); }
    finally { setSending(false); }
  }

  return <section className="card qr-stage" aria-labelledby="qr-title">
    <div className="qr-side" aria-hidden="true"><svg viewBox="0 0 21 21"><path fillRule="evenodd" d="M0 0h7v7H0zM1 1v5h5V1zM2 2h3v3H2zM14 0h7v7h-7zM15 1v5h5V1zM16 2h3v3h-3zM0 14h7v7H0zM1 15v5h5v-5zM2 16h3v3H2zM9 0h2v1H9zM12 1h1v3h-1zM9 2h1v2H9zM10 5h2v2h-2zM8 8h3v1H8zM0 9h2v2H0zM3 8h2v1H3zM5 10h3v1H5zM12 8h1v3h-1zM14 9h3v1h-3zM18 8h3v2h-3zM9 11h2v2H9zM15 12h2v2h-2zM19 11h1v3h-1zM12 13h2v1h-2zM8 14h2v3H8zM11 16h3v1h-3zM15 16h2v3h-2zM18 15h3v2h-3zM12 18h1v3h-1zM9 19h2v1H9zM18 18h1v3h-1zM20 19h1v2h-1z" /></svg></div>
    <div className="qr-body">
      <h2 id="qr-title">Tạo mã QR điểm danh</h2>
      {students ? <>
        <div className="qr-fields">
          <div>
            <span id="qr-minutes">Cho quét trong</span>
            <div className="qr-minutes" role="group" aria-labelledby="qr-minutes">
              {MINUTES.map(value => <button type="button" key={value} aria-pressed={minutes === value} onClick={() => setMinutes(value)}>{value} phút</button>)}
            </div>
          </div>
          <label>Phòng học
            <select className="input" value={roomId} onChange={event => setRoomId(event.target.value)}>
              <option value="">Không kiểm tra phòng</option>
              {rooms.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
        </div>
        <p>{room ? `Quét đúng vị trí phòng${room.hasNetwork ? " và đúng wifi trường" : ""} thì được ghi có mặt ngay.` : "Không chọn phòng thì mọi lượt quét chờ bạn duyệt."}</p>
        {error && <p role="alert" className="qr-error">{error}</p>}
        <div className="qr-actions">
          <button type="button" className="btn-primary" disabled={busy} onClick={create}>{busy ? "Đang tạo mã…" : "Tạo mã QR"}</button>
          <Link className="text-link" href={"/giang-vien/buoi/moi?course=" + courseId}>Đặt tên, hẹn giờ</Link>
        </div>
      </> : <>
        <p>Lớp chưa có sinh viên. Thêm sinh viên trước rồi mới mở mã được.</p>
        <div className="qr-actions"><Link className="btn-primary" href={`/giang-vien/lop/${courseId}/them-sinh-vien`}>Thêm sinh viên</Link></div>
      </>}
    </div>
  </section>;
}

function OpenQr({ session }: { session: LiveSession }) {
  const router = useRouter();
  const { code, secondsLeft, error } = useSessionQr(session.id);
  const [left, setLeft] = useState<number>();
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((Date.parse(session.closesAt) - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [session.closesAt]);
  const over = left === 0;
  useEffect(() => { if (over) router.refresh(); }, [over, router]);

  return <section className="card qr-stage live" aria-labelledby="qr-title">
    <div className="qr-side">
      <div className="qr-code">{code ? <QRCodeSVG value={code.url} size={216} level="M" marginSize={2} aria-label="Mã QR điểm danh" /> : <p role="status">{error ?? "Đang tải mã…"}</p>}</div>
      <small>Mã đổi sau {code ? secondsLeft : "—"} giây</small>
    </div>
    <div className="qr-body">
      <h2 id="qr-title">Đang điểm danh</h2>
      <p>{session.title}</p>
      <dl className="qr-numbers">
        <div><dt>Có mặt</dt><dd>{code ? `${code.presentCount}/${code.totalStudents}` : "—"}</dd></div>
        <div role="timer"><dt>Còn lại</dt><dd>{left === undefined ? "—" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}</dd></div>
      </dl>
      <div className="qr-actions">
        <Link className="btn-primary" href={`/chieu/${session.id}`} target="_blank" rel="noopener">Chiếu lên màn hình</Link>
        <Link className="btn-outline" prefetch={false} href={`/giang-vien/buoi/${session.id}`}>Xem ai đã quét</Link>
      </div>
    </div>
  </section>;
}
