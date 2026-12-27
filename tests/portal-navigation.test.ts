import {expect,it} from "vitest";
import {activeEntry,activeSection,historyForReturn,menus,navigationTargets,pageLabel,recordVisit,routeTrail,visit,type Visit} from "@/lib/common/portal-navigation";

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
  for(const {href,items} of menus[role]){
    for(const [name,target] of items??[["",href]]){
      const [path,query=""]=target.split("?");
      expect(pageLabel(path)).toBeTruthy();
      expect(activeSection(role,path,query)).toBe(href);
      if(name)expect(activeEntry(role,path,query)?.entry).toEqual([name,target]);
    }
  }
  expect(new Set(menus[role].map(item=>item.href)).size).toBe(menus[role].length);
});
it("lịch học và lịch thi là hai mục con riêng của Lịch",()=>{
  for(const role of ["lecturer","student"] as const){
    const items=menus[role].find(item=>item.label==="Lịch")?.items?.map(([,href])=>href);
    expect(items).toEqual(["/thoi-khoa-bieu","/ca-nhan/lich-thi"]);
  }
});
it("giảng viên không có lối tạo lớp",()=>{
  const all=menus.lecturer.flatMap(item=>item.items??[]).map(([,href])=>href);
  expect(all.some(href=>href.includes("/lop/moi")||href.startsWith("/quan-tri"))).toBe(false);
});
it("phân biệt chức năng con với mục chung",()=>{
  expect(activeSection("admin","/quan-tri/lop")).toBe(list);
  expect(activeSection("admin","/quan-tri/nhap")).toBe("/quan-tri");
  expect(activeSection("admin","/quan-tri/ai")).toBe("/quan-tri/he-thong");
  expect(activeSection("admin","/quan-tri/sinh-vien/abc")).toBe("/quan-tri/sinh-vien");
  expect(activeSection("admin","/quan-tri/giang-vien/abc")).toBe("/quan-tri/giang-vien");
  expect(activeSection("lecturer",session)).toBe(list);
  expect(activeSection("lecturer",detail+"/diem")).toBe(list);
  expect(activeSection("student","/diem-danh/lich-su")).toBe("/diem-danh/quet");
  expect(activeSection("student","/lop/abc")).toBe("/lop");
  expect(activeSection("student","/bai-tap/abc")).toBe("/lop");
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
  expect(navigationTargets([],routeTrail("lecturer",detail+"/sinh-vien",course)).back?.[1]).toBe(detail);
  expect(navigationTargets([],routeTrail("student","/diem-danh/quet")).back?.[1]).toBe("/trang-chu");
  expect(navigationTargets([],routeTrail("student","/bai-tap/test",course)).back?.[1]).toBe("/lop/demo");
  expect(navigationTargets([],routeTrail("lecturer","/bai-tap/test",course)).back?.[1]).toBe("/bai-tap?course=demo");
  expect(navigationTargets([],routeTrail("admin","/quan-tri/sinh-vien/abc")).back?.[1]).toBe("/quan-tri/sinh-vien");
  expect(navigationTargets([],routeTrail("admin","/quan-tri/thong-bao")).back?.[1]).toBe("/quan-tri/he-thong");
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
