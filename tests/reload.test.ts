import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { loginDestination } from "@/lib/auth/login-destination";
import { middleware } from "../middleware";
import { sessionCookie } from "@/lib/supabase/session-cookie";

const auth = vi.hoisted(()=>({
  signOut:vi.fn(),
  getUser:vi.fn(async():Promise<{data:{user:{id:string}|null}}>=>({data:{user:{id:"demo"}}})),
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
it.each(["/","/quan-tri","/giang-vien/lop?q=DEMO","/diem-danh","/chieu/demo","/doi-mat-khau"])("mở lại %s giữ phiên hợp lệ",async path=>{
  const response=await load(path);
  expect(response.headers.has("location")).toBe(false);
  expect(auth.getUser).toHaveBeenCalledOnce();
  expect(auth.signOut).not.toHaveBeenCalled();
  expect(response.cookies.getAll().map(c=>c.value)).toEqual(["a","b"]);
  expect(response.headers.get("set-cookie")).not.toMatch(/expires|max-age/i);
  expect(response.headers.get("cache-control")).toContain("no-store");
});
it("phiên hết hạn chuyển tới đăng nhập và bỏ đường dẫn cũ",async()=>{
  auth.getUser.mockResolvedValueOnce({data:{user:null}});
  const response=await load("/giang-vien/lop?q=DEMO");
  const url=new URL(response.headers.get("location")!);
  expect(url.pathname).toBe("/dang-nhap");
  expect(url.search).toBe("");
});
it("đổi tab và tải Excel không kết thúc phiên",async()=>{
  await load("/quan-tri",{"sec-fetch-dest":"empty",rsc:"1",accept:"*/*"});
  await load("/api/courses/demo/report");
  expect(auth.getUser).toHaveBeenCalledTimes(1);
  expect(auth.signOut).not.toHaveBeenCalled();
});
it("đăng nhập và gia hạn dùng cookie phiên",()=>{
  expect(sessionCookie({maxAge:3600,expires:new Date(),path:"/",sameSite:"lax"})).toEqual({path:"/",sameSite:"lax"});
});
it("đăng xuất vẫn xóa cookie",()=>{
  expect(sessionCookie({maxAge:0,path:"/"})).toEqual({maxAge:0,path:"/"});
});
it("trang đăng nhập không được lưu vào bộ nhớ đệm",async()=>{
  auth.getUser.mockResolvedValueOnce({data:{user:null}});
  const response=await load("/dang-nhap");
  expect(response.headers.get("cache-control")).toContain("no-store");
});
it("chỉ giữ thao tác quét QR khi sinh viên mở liên kết, bỏ thông tin QR cũ",async()=>{
  auth.getUser.mockResolvedValueOnce({data:{user:null}});
  const response=await load("/diem-danh/quet?s=sample&n=1&sig=fixture");
  const url=new URL(response.headers.get("location")!);
  expect(url.search).toBe("?scan=1");
  expect(loginDestination(false,url.searchParams)).toBe("/diem-danh/quet");
  expect(loginDestination(true,url.searchParams)).toBe("/quan-tri");
});
it.each(["","?next=/quan-tri/lop","?next=/giang-vien/buoi/demo","?next=//example.invalid"])("đăng nhập mới luôn về trang chính, bỏ qua %s",query=>{
  const params=new URLSearchParams(query);
  expect(loginDestination(true,params)).toBe("/quan-tri");
  expect(loginDestination(false,params)).toBe("/trang-chu");
});
