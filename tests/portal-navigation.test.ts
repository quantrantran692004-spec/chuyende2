import {expect,it} from "vitest";
import {activeSection,historyForReturn,menus,navigationTargets,pageLabel,recordVisit,routeTrail,visit,type Visit} from "@/lib/common/portal-navigation";

const course={id:"demo",code:"CNTT-K22"};
const list="/giang-vien/lop";
const detail=list+"/demo";
const session="/giang-vien/buoi/session";

function follow(...urls:string[]){
  return urls.reduce<Visit[]>((history,url)=>{
    const [path,query=""]=url.split("?");
    return recordVisit(history,visit(path,query));
  },[]);
}

it.each(["admin","student","lecturer"] as const)("mỗi mục chính của %s có nhãn và đúng một mục đang mở",role=>{
  for(const [,href] of menus[role]){
    expect(pageLabel(href)).toBeTruthy();
    expect(activeSection(role,href)).toBe(href);
    expect(menus[role].filter(([,p])=>p===activeSection(role,href))).toHaveLength(1);
  }
});
it("phân biệt chức năng con với mục chung",()=>{
  expect(activeSection("admin","/quan-tri/lop")).toBe(list);
  expect(activeSection("admin","/quan-tri/nhap")).toBe("/quan-tri/nhap");
  expect(activeSection("admin","/quan-tri/ai")).toBe("/quan-tri");
  expect(activeSection("lecturer",session)).toBe(list);
  expect(activeSection("lecturer",detail+"/diem")).toBe(list);
  expect(activeSection("student","/diem-danh/lich-su")).toBe("/diem-danh/lich-su");
  expect(activeSection("student","/diem-danh/quet")).toBe("/diem-danh");
  expect(activeSection("student","/bai-tap/abc")).toBe("/bai-tap");
});
it("đổi trang lọc rồi vào buổi và quay lại giữ kết quả cũ",()=>{
  const filtered=list+"?q=K22&page=2";
  const history=follow("/quan-tri",list,filtered,detail,session);
  const targets=navigationTargets(history,routeTrail("admin",session,course));
  expect(targets.parents.map(([,href])=>href)).toEqual(["/quan-tri",filtered,detail]);
  expect(targets.back?.[1]).toBe(detail);
  const returned=recordVisit(history,visit(detail,""));
  expect(navigationTargets(returned,routeTrail("admin",detail,course)).back?.[1]).toBe(filtered);
  expect(recordVisit(returned,visit(detail,""))).toBe(returned);
});
it("liên kết trực tiếp có đường về lớp hoặc mục cha",()=>{
  expect(navigationTargets([],routeTrail("lecturer",session,course)).back?.[1]).toBe(detail);
  expect(navigationTargets([],routeTrail("lecturer",detail+"/quan-ly",course)).back?.[1]).toBe(detail);
  expect(navigationTargets([],routeTrail("student","/diem-danh/quet")).back?.[1]).toBe("/diem-danh");
  expect(navigationTargets([],routeTrail("student","/bai-tap/test",course)).back?.[1]).toBe("/bai-tap?course=demo");
  expect(navigationTargets([],routeTrail("admin","/quan-tri/phong")).back?.[1]).toBe("/quan-tri");
  expect(navigationTargets([],routeTrail("admin","/quan-tri")).back).toBeUndefined();
});
it("không quay lại bước tạo mã đã thành công",()=>{
  const history=follow(list,detail,"/giang-vien/buoi/moi?course=demo",session);
  expect(history.at(-2)?.href).toBe(detail);
});
it("không nhớ liên kết bên ngoài, mã QR hoặc phiên đăng nhập",()=>{
  const history=follow("/dang-nhap","//example.invalid","/api/school","/diem-danh/quet?s=demo&sig=fixture");
  expect(history.map(v=>v.href)).toEqual(["/diem-danh/quet"]);
});
it("mở thẳng buổi rồi quay về lớp và danh sách không lặp lại buổi vừa thoát",()=>{
  let history=follow(session);
  for(const [path,target] of [[session,detail],[detail,list],[list,"/trang-chu"]]){
    const back=navigationTargets(history,routeTrail("lecturer",path,path===list?undefined:course)).back;
    expect(back?.[1]).toBe(target);
    history=recordVisit(historyForReturn(history,target),visit(target,""));
  }
  expect(navigationTargets(history,routeTrail("lecturer","/trang-chu")).back).toBeUndefined();
});
