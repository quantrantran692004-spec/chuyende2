import ExcelJS from "exceljs";
import { expect, it, vi } from "vitest";

vi.mock("@/lib/auth/current-user", () => ({
  requireUserForApi: async () => ({id:"teacher",role:"lecturer"}),
  createErrorResponse: () => new Response(null,{status:500}),
}));
vi.mock("@/lib/supabase/admin-client", () => ({
  createAdminSupabaseClient: () => ({
    from(table:string) {
      const tables: Record<string, unknown> = {
        courses: { lecturer_id:"teacher", code:"DEMO", semester:"HK1" },
        enrollments: [{profiles:{id:"sv",student_code:"DTC1234567890",full_name:"Sinh viên thử"}}],
        class_sessions: ["Lý thuyết","Thực hành","Ôn tập","Kiểm tra"].map((title,id)=>({
          title,id,opens_at:"2026-12-01T03:00:00Z"
        })),
        attendance: ["present","absent","excused","suspect"].map((status,session_id)=>({
          status,session_id,student_id:"sv"
        })),
      };
      return {
        select(){return this;}, eq(){return this;}, is(){return this;}, order(){return this;}, in(){return this;},
        maybeSingle(){return this;}, range(){return this;}, data:tables[table],
      };
    }
  }),
}));
import { GET } from "@/app/api/courses/[id]/report/route";

it("phân biệt các buổi cùng ngày và chỉ cộng vắng không phép vào tổng",async()=>{
  const response=await GET(new Request("https://example.invalid/"),{params:Promise.resolve({id:"demo"})});
  expect(response.status).toBe(200);
  const book=new ExcelJS.Workbook();
  await book.xlsx.load(await response.arrayBuffer());
  const sheet=book.worksheets[0];
  expect(sheet.getRow(4).values).toEqual([,1,"DTC1234567890","Sinh viên thử","x","v","p","?",1]);
  expect(sheet.getCell("D3").text).toContain("Lý thuyết");
  expect(sheet.getCell("E3").text).toContain("Thực hành");
  expect(sheet.getColumn(2).width).toBeGreaterThanOrEqual(18);
  expect(response.headers.get("cache-control")).toContain("no-store");
});
