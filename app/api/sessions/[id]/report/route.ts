import ExcelJS from "exceljs";
import { createErrorResponse, requireUserForApi } from "@/lib/auth/current-user";
import { loadClassSessionOfLecturer } from "@/lib/attendance/class-session-access";
import { formatDateTime } from "@/lib/common/format-display";
import { ATTENDANCE_STATUS_NAMES } from "@/lib/common/labels";

export async function GET(_request:Request, {params}:{params:Promise<{id:string}>}) {
  try {
    const user = await requireUserForApi(["lecturer","admin"]);
    const {id} = await params;
    const {adminDatabase:db,classSession:s} = await loadClassSessionOfLecturer(user,id);
    const [list,marks] = await Promise.all([
      db.from("enrollments").select("created_at,profiles(id,full_name,student_code,class_name)").eq("course_id",s.course_id),
      db.from("attendance").select("student_id,scanned_at,status,reasons,edit_note,edited_at").eq("session_id",id),
    ]);
    if (list.error || marks.error) throw new Error("Không tải được sổ điểm danh");
    const byId = new Map(marks.data.map(m => [m.student_id,m]));
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Điểm danh");
    sheet.addRow([s.courses.code,s.title,formatDateTime(s.opens_at),s.status === "closed" ? "Đã chốt" : "Tạm tính"]);
    sheet.addRow(["STT","Mã ĐTC","Họ tên","Lớp","Giờ quét","Trạng thái","Lý do kiểm tra","Ghi chú giảng viên","Sửa lúc"]);
    sheet.getRow(2).font = {bold:true};
    list.data.filter((e:any)=>!e.created_at || Date.parse(e.created_at)<=Date.parse(s.closes_at) || byId.has(e.profiles?.id)).map((e:any)=>e.profiles).filter(Boolean).sort((a,b)=>(a.student_code??"").localeCompare(b.student_code??""))
      .forEach((p,i) => {
        const m = byId.get(p.id);
        sheet.addRow([i+1,p.student_code,p.full_name,p.class_name,formatDateTime(m?.scanned_at),
          m ? ATTENDANCE_STATUS_NAMES[m.status] : "Chưa quét", m?.reasons?.join(", "),m?.edit_note,formatDateTime(m?.edited_at)]);
      });
    sheet.columns.forEach((column,i)=>{column.width=[8,21,30,19,24,19,48,42,24][i];});
    sheet.views = [{state:"frozen", ySplit:2}];
    return new Response(await workbook.xlsx.writeBuffer() as ArrayBuffer, {headers:{
      "content-type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition":`attachment; filename="diem-danh-${s.id}.xlsx"`,
      "cache-control":"private, no-store",
    }});
  } catch(error) { return createErrorResponse(error); }
}
