/** Phần đầu chung của một lớp: tên lớp, nút mở điểm danh, các mục và mục con đang mở. */
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/common/PageParts";
import { SwipeTabs } from "@/components/common/SwipeTabs";
import { CLASS_MENU, classPageHref } from "@/lib/common/class-menu";
import { loadClass } from "@/lib/common/load-class";

export async function ClassHeader({ id, page }: { id: string; page: string }) {
  const { course, openSession: open, students, pending, leaves, devices, rolls } = await loadClass(id);
  const groups = CLASS_MENU.map(group => ({ ...group, items: group.items.filter(item => !course.archived || !item.live) })).filter(group => group.items.length);
  const current = groups.find(group => group.items.some(item => item.key === page));
  if (!current) redirect("/giang-vien/lop/" + id); // mục chỉ dành cho lớp đang hoạt động
  const waiting: Record<string, number> = course.archived ? {} : { duyet: rolls, "don-nghi": leaves.length, "yeu-cau": pending + devices.length };
  const badge = (keys: string[]) => {
    const count = keys.reduce((sum, key) => sum + (waiting[key] ?? 0), 0);
    return !!count && <b title="Đang chờ duyệt">{count}</b>;
  };
  return <>
    <PageTitle title={`${course.subjects?.name} · ${course.code}`} course={{ id, code: course.code }}
      note={[`Học kỳ ${course.semester}`, `${students}/${course.capacity} sinh viên`, course.profiles ? "Giảng viên: " + course.profiles.full_name : "Chưa phân công giảng viên", course.archived && "Lớp đã lưu trữ, chỉ xem"].filter(Boolean).join(" · ")}
      actions={!course.archived && page !== "buoi" && <Link className="btn-primary" href={open ? "/giang-vien/buoi/" + open : "/giang-vien/lop/" + id}>
        {open ? "Mã QR đang mở" : "Tạo mã QR điểm danh"}
      </Link>} />
    <SwipeTabs className="tabs class-tabs" label="Chức năng của lớp" current={current.key}>
      {groups.map(group => <Link key={group.key} href={classPageHref(id, group.items[0])} prefetch={false} aria-current={group === current ? "page" : undefined}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={group.icon} /></svg>
        <span>{group.label}</span>{badge(group.items.map(item => item.key))}
      </Link>)}
    </SwipeTabs>
    {current.items.length > 1 && <SwipeTabs className="sub-tabs" label={"Mục con của " + current.label} current={page}>
      {current.items.map(item => <Link key={item.key} href={classPageHref(id, item)} prefetch={false} aria-current={item.key === page ? "page" : undefined}>{item.label}{badge([item.key])}</Link>)}
    </SwipeTabs>}
  </>;
}
