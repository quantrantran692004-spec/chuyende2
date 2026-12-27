/** Thông báo > Thông báo đã gửi: sửa hoặc thu hồi thông báo đã gửi cho lớp. */
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card, EmptyMessage } from "@/components/common/PageParts";
import styles from "@/components/student/student.module.css";
import { SchoolForm } from "@/components/common/SchoolForm";
import { sentNotices } from "@/lib/common/class-notices";
import { formatDateTime } from "@/lib/common/format-display";
import { loadClass } from "@/lib/common/load-class";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

export default async function ClassNotices({params}:{params:Promise<{id:string}>}) {
  const { id } = await params;
  const { user, course } = await loadClass(id);
  const notices = await sentNotices(createAdminSupabaseClient(),user.id,course.code);
  const courseField = <input name="courseId" value={id} type="hidden" />;
  return <>
    <ClassHeader id={id} page="da-gui" />
    <Card main title={`Thông báo bạn đã gửi (${notices.length})`}>
      {!notices.length ? <EmptyMessage>Chưa gửi thông báo nào cho lớp này.</EmptyMessage> : <div className="table-scroll"><table className={"sheet " + styles.stack}>
        <thead><tr><th>STT</th><th>Gửi lúc</th><th>Tiêu đề</th><th>Nội dung</th><th>Người nhận</th>{!course.archived && <th>Thao tác</th>}</tr></thead>
        <tbody>{notices.map((notice,i) => <tr key={notice.sentAt}>
          <td className="num" data-label="STT">{i+1}</td>
          <td className="num">{formatDateTime(notice.sentAt)}</td>
          <td className={"font-semibold " + styles.wide}>{notice.title}</td>
          <td className={styles.wide}><p className="line-clamp-3 whitespace-pre-wrap">{notice.body}</p></td>
          <td className="num" data-label="Người nhận">{notice.people}</td>
          {!course.archived && <td className={styles.wide}><div className="row-edit">
            <details><summary className="text-link">Sửa</summary><SchoolForm action="classNoticeEdit" label="Lưu thông báo">
              {courseField}<input type="hidden" name="sentAt" value={notice.sentAt}/>
              <label className="col-span-full">Tiêu đề<input name="title" className="input" required minLength={2} maxLength={100} defaultValue={notice.title}/></label>
              <label className="col-span-full">Nội dung<textarea name="body" className="input" rows={4} required maxLength={5000} defaultValue={notice.body}/></label>
            </SchoolForm></details>
            <SchoolForm action="classNoticeRecall" compact label="Thu hồi">{courseField}<input type="hidden" name="sentAt" value={notice.sentAt}/></SchoolForm>
          </div></td>}
        </tr>)}</tbody>
      </table></div>}
    </Card>
  </>;
}
