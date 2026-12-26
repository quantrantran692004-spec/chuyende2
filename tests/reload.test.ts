import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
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
it("phiên không hợp lệ chuyển tới đăng nhập và giữ đường dẫn",async()=>{
  auth.getUser.mockResolvedValueOnce({data:{user:null}});
  const response=await load("/giang-vien/lop?q=DEMO");
  const url=new URL(response.headers.get("location")!);
  expect(url.pathname).toBe("/dang-nhap");
  expect(url.searchParams.get("next")).toBe("/giang-vien/lop?q=DEMO");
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
