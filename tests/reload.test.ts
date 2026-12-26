import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { middleware } from "../middleware";

const auth = vi.hoisted(()=>({
  signOut:vi.fn(),
  getUser:vi.fn(async()=>({data:{user:{id:"demo"}}})),
}));
vi.mock("@/lib/supabase/environment",()=>({
  SUPABASE_URL:"https://test.supabase.co", SUPABASE_PUBLIC_KEY:"fixture"
}));
vi.mock("@supabase/ssr",()=>({createServerClient:()=>({auth})}));
beforeEach(()=>vi.clearAllMocks());

function load(path:string,headers:Record<string,string>={}){
  return middleware(new NextRequest("https://example.invalid"+path,{
    headers:{"sec-fetch-dest":"document",accept:"text/html",cookie:"sb-test-auth-token.0=a; sb-test-auth-token.1=b; other=1",...headers}
  }));
}
it.each(["/","/quan-tri","/giang-vien/lop?q=DEMO","/diem-danh","/chieu/demo","/doi-mat-khau"])("mở lại %s phải đăng nhập",async path=>{
  const response=await load(path);
  const target=new URL(response.headers.get("location")!);
  expect(target.pathname).toBe("/dang-nhap");
  expect(target.searchParams.get("next")).toBe(path);
  expect(auth.signOut).toHaveBeenCalledWith({scope:"local"});
  expect(response.cookies.getAll().map(c=>c.name)).toEqual(["sb-test-auth-token.0","sb-test-auth-token.1"]);
  expect(response.cookies.getAll().every(c=>!c.value)).toBe(true);
  expect(response.headers.get("cache-control")).toContain("no-store");
});
it("xóa phiên dù dịch vụ Auth lỗi",async()=>{
  auth.signOut.mockRejectedValueOnce(new Error("offline"));
  const response=await load("/dang-nhap");
  expect(response.cookies.get("sb-test-auth-token.0")?.value).toBe("");
});
it("chuyển trang nội bộ và API không đăng xuất",async()=>{
  await load("/quan-tri",{"sec-fetch-dest":"empty",rsc:"1",accept:"*/*"});
  await load("/api/courses/demo/report");
  expect(auth.getUser).toHaveBeenCalledTimes(1);
  expect(auth.signOut).not.toHaveBeenCalled();
});
it.each([["/chieu/demo","ictu-projector","demo"],["/doi-mat-khau","ictu-recovery","1"]])("chỉ cho chuyển tiếp một lần tới %s và vẫn kiểm tra phiên",async(path,name,value)=>{
  const response=await load(path,{cookie:name+"="+value});
  expect(auth.getUser).toHaveBeenCalledOnce();
  expect(response.cookies.get(name)?.maxAge).toBe(0);
  expect(response.headers.has("location")).toBe(false);
});
