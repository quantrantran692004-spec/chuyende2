/** Sinh viên > Danh sách sinh viên: xem, sửa, gỡ và xuất danh sách của lớp. */
import Link from "next/link";
import { PasswordFile } from "@/components/admin/PasswordFile";
import { ClassHeader } from "@/components/common/ClassHeader";
import { Card, EmptyMessage } from "@/components/common/PageParts";
import { Pager } from "@/components/common/Pager";
import { ClassRoster } from "@/components/lecturer/ClassRoster";
import { RosterFilter } from "@/components/lecturer/RosterFilter";
import { classRoster, type RosterSearch } from "@/lib/common/class-roster";
import { vietnamDate } from "@/lib/common/excel-style";
import { loadClass } from "@/lib/common/load-class";

export default async function ClassStudents({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<RosterSearch> }) {
  const { id: courseId } = await params;
  const { db, course } = await loadClass(courseId);
  const { q, sort, page, size, everyone, filtered, visible, missed } = await classRoster(db, courseId, await searchParams);
  const base = `/giang-vien/lop/${courseId}`;
  const path = base + "/sinh-vien";
  return <>
    <ClassHeader id={courseId} page="danh-sach" />
    <Card main title={`Danh sách sinh viên (${everyone.length}/${course.capacity})`} headerRight={<div className="flex flex-wrap gap-2">
      {!!everyone.length && <a className="btn-outline" href={`/api/courses/${courseId}/roster`}>Xuất danh sách lớp</a>}
      {!course.archived && <Link className="btn-primary" prefetch={false} href={base + "/them-sinh-vien"}>+ Thêm sinh viên</Link>}
    </div>}>
      {!everyone.length ? <EmptyMessage>Lớp chưa có sinh viên.</EmptyMessage> : <>
        {!course.archived && <div className="mb-3"><PasswordFile role="student" courseId={courseId} /></div>}
        <RosterFilter q={q} sort={sort} path={path} />
        {!filtered.length ? <EmptyMessage>Không tìm thấy.</EmptyMessage> :
          <ClassRoster key={`${q}|${sort}|${page}|${size}`} courseId={courseId} archived={course.archived} start={(page - 1) * size} students={visible.map(s => ({
            id: s.id, name: s.full_name, code: s.student_code ?? "", className: s.class_name ?? "", email: s.email ?? "",
            birthday: vietnamDate(s.date_of_birth) ?? "", newAccount: !!s.must_change_password, ...missed(s.id),
          }))} />}
        <Pager path={path} params={{ q, sort }} page={page} size={size} total={filtered.length} />
      </>}
    </Card>
  </>;
}
