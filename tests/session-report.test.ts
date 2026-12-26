import ExcelJS from "exceljs";
import { expect, it, vi } from "vitest";

vi.mock("@/lib/auth/current-user", () => ({
  requireUserForApi:async () => ({id:"teacher",role:"lecturer"}),
  createErrorResponse:() => new Response(null,{status:500}),
}));
vi.mock("@/lib/attendance/class-session-access", () => ({
  loadClassSessionOfLecturer:async () => ({
    classSession:{id:"sample",course_id:"test",title:"Test",courses:{code:"CN01"},status:"closed",
      opens_at:"2026-01-01T00:00:00Z",closes_at:"2026-01-01T00:15:00Z"},
    adminDatabase:{from:(table:string)=>({
      select(){return this;},eq(){return this;},lte(){return this;},
      data:table==="enrollments"?[{created_at:"2026-02-01T00:00:00Z",profiles:{id:"late",student_code:"DTC000"}},{created_at:"2026-02-01T00:00:00Z",profiles:{id:"s",full_name:"Sinh viên mẫu",student_code:"DTC123",class_name:"K21"}}]
        :[{student_id:"s",status:"excused",reasons:["Cần xác nhận"],edit_note:"Nghỉ có phép",ip:"private",lat:21}],
    })},
  }),
}));

import { GET } from "@/app/api/sessions/[id]/report/route";

it("đọc lại file Excel của buổi với mã ĐTC, kết quả duyệt và không xuất vị trí/IP",async()=>{
  const response=await GET(new Request("https://example.invalid/"),{params:Promise.resolve({id:"sample"})});
  expect(response.status).toBe(200);
  const book=new ExcelJS.Workbook();
  await book.xlsx.load(await response.arrayBuffer());
  const sheet=book.worksheets[0];
  expect(sheet.getCell("B3").value).toBe("DTC123");
  expect(sheet.getCell("F3").value).toBe("Có phép");
  expect(sheet.getCell("H3").value).toBe("Nghỉ có phép");
  expect(sheet.rowCount).toBe(3);
  expect(sheet.columnCount).toBe(9);
  expect(JSON.stringify(sheet.getSheetValues())).not.toContain("private");
});
