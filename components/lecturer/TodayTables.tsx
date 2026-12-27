/** Hai bảng đầu trang của giảng viên: lịch dạy hôm nay và việc còn dang dở. */
import Link from "next/link";
import { Card, EmptyMessage } from "@/components/common/PageParts";

export type TodayLesson = {
  key: string; period: string; subject: string; code: string; room: string; courseHref: string; actionHref: string; live: boolean;
};
export type TodoItem = { key: string; tag: string; title: string; detail: string; href: string; action: string };

export function TodayTables({ lessons, todos }: { lessons: TodayLesson[]; todos: TodoItem[] }) {
  return <div className="space-y-5">
    <Card main title="Dạy hôm nay">
      {!lessons.length ? <EmptyMessage>Hôm nay không có lịch dạy. Cần điểm danh bù thì chọn lớp ở nút phía trên.</EmptyMessage> :
        <table className="table">
          <thead><tr><th className="max-sm:hidden">STT</th><th>Tiết</th><th>Học phần</th><th className="max-sm:hidden">Phòng</th><th className="max-sm:hidden">Trạng thái</th><th>Thao tác</th></tr></thead>
          <tbody>{lessons.map((lesson, index) => <tr key={lesson.key}>
            <td className="stt max-sm:hidden">{index + 1}</td>
            <td className="center whitespace-nowrap">{lesson.period}</td>
            <td><strong>{lesson.subject}</strong><small className="block">{lesson.code}</small></td>
            <td className="center max-sm:hidden">{lesson.room || "—"}</td>
            <td className="center max-sm:hidden">{lesson.live ? <span className="chip chip-warn">Đang điểm danh</span> : "Chưa mở"}</td>
            <td><div className="acts">
              <Link className="act" prefetch={false} href={lesson.courseHref}>Sổ lớp</Link>
              <Link className="act solid" prefetch={false} href={lesson.actionHref}>{lesson.live ? "Vào bảng QR" : "Mở điểm danh"}</Link>
            </div></td>
          </tr>)}</tbody>
        </table>}
    </Card>
    <Card title={`Cần xử lý (${todos.length})`}>
      {!todos.length ? <EmptyMessage>Không còn việc nào đang chờ.</EmptyMessage> : <div className="max-h-[28rem] overflow-auto">
        <table className="table">
          <thead><tr><th className="max-sm:hidden">STT</th><th className="max-sm:hidden">Loại việc</th><th>Nội dung</th><th className="max-sm:hidden">Lớp, buổi</th><th>Thao tác</th></tr></thead>
          <tbody>{todos.map((todo, index) => <tr key={todo.key}>
            <td className="stt max-sm:hidden">{index + 1}</td>
            <td className="center whitespace-nowrap max-sm:hidden"><span className="chip chip-warn">{todo.tag}</span></td>
            <td><strong>{todo.title}</strong><small className="block sm:hidden">{todo.detail}</small></td>
            <td className="max-sm:hidden">{todo.detail}</td>
            <td className="center"><Link className="act" prefetch={false} href={todo.href}>{todo.action}</Link></td>
          </tr>)}</tbody>
        </table>
      </div>}
    </Card>
  </div>;
}
