import type { UserRole } from "@/lib/auth/current-user";

export type CourseContext = {id:string; code:string};
export type Entry = [label:string, href:string];
const home:Entry = ["Hôm nay","/trang-chu"];
const classes:Entry = ["Lớp học","/giang-vien/lop"];
const roll:Entry = ["Điểm danh","/diem-danh"];
const tasks:Entry = ["Bài tập","/bai-tap"];
const study:Entry[] = [
  ["Thời khóa biểu","/thoi-khoa-bieu"],["Lịch thi","/ca-nhan/lich-thi"],tasks,["Trợ lý","/tro-ly-ai"],
];
export const menus:Record<UserRole,Entry[]>={
  admin:[["Quản trị","/quan-tri"],classes,["Tài khoản","/quan-tri/tai-khoan"],["Nhập Excel","/quan-tri/nhap"],["Lịch học","/thoi-khoa-bieu"],tasks],
  lecturer:[classes,home,...study],
  student:[home,roll,["Chuyên cần","/diem-danh/lich-su"],...study,["Thiết bị","/ca-nhan/thiet-bi"],["Kết quả","/ca-nhan/ket-qua"]],
};

const labels:Record<string,string>={
  "/trang-chu":"Hôm nay", "/quan-tri":"Tổng quan quản trị", "/quan-tri/lop":"Thiết lập lớp",
  "/quan-tri/ai":"Cấu hình AI", "/quan-tri/du-lieu-mau":"Dữ liệu mẫu", "/quan-tri/nhap":"Nhập Excel",
  "/quan-tri/phong":"Phòng học", "/quan-tri/tai-khoan":"Tài khoản", "/quan-tri/thiet-bi":"Thiết bị sinh viên",
  "/quan-tri/thong-bao":"Gửi thông báo", "/ca-nhan/ho-so":"Hồ sơ cá nhân", "/thong-bao":"Thông báo",
  "/ca-nhan/ket-qua":"Kết quả học tập", "/ca-nhan/lich-thi":"Lịch thi", "/ca-nhan/thiet-bi":"Thiết bị điểm danh",
  "/thoi-khoa-bieu":"Thời khóa biểu", "/tro-ly-ai":"Trợ lý", "/diem-danh":"Điểm danh",
  "/diem-danh/lich-su":"Chuyên cần", "/diem-danh/quet":"Quét mã QR", "/bai-tap":"Bài tập",
  "/giang-vien/lop":"Lớp học", "/giang-vien/lop/moi":"Tạo lớp nhanh", "/giang-vien/buoi/moi":"Tạo buổi QR",
};

export function pageLabel(path:string) {
  if(Object.hasOwn(labels,path)) return labels[path];
  if(/^\/giang-vien\/buoi\/[^/]+$/.test(path))return "Buổi điểm danh";
  if(/^\/bai-tap\/[^/]+$/.test(path))return "Chi tiết bài tập";
  if(/^\/giang-vien\/lop\/[^/]+\/diem$/.test(path))return "Nhập điểm";
  if(/^\/giang-vien\/lop\/[^/]+\/quan-ly$/.test(path))return "Quản lý lớp";
  if(/^\/giang-vien\/lop\/[^/]+$/.test(path))return "Chi tiết lớp";
  return "";
}

export function activeSection(role:UserRole,path:string) {
  if(path.startsWith("/giang-vien/") || path==="/quan-tri/lop")return classes[1];
  if(role==="admin" && path==="/ca-nhan/lich-thi")return "/thoi-khoa-bieu";
  if(role==="admin" && path==="/tro-ly-ai")return "/quan-tri";
  return menus[role].filter(([,href])=>path===href || path.startsWith(href+"/"))
    .sort((a,b)=>b[1].length-a[1].length)[0]?.[1] ?? path;
}

export function portalHome(role:UserRole) {
  return role==="admin"?"/quan-tri":"/trang-chu";
}

export function routeTrail(role:UserRole,path:string,course?:CourseContext):Entry[] {
  const root=portalHome(role);
  if(path===root)return [[pageLabel(path),path]];
  const trail:Entry[]=[[role==="admin"?"Quản trị":"Trang chủ",root]];
  const classPath=course ? classes[1]+"/"+encodeURIComponent(course.id) : "";
  if(path.startsWith("/giang-vien/") || path==="/quan-tri/lop" || (path==="/bai-tap" && course && role!=="student")){
    if(path!==classes[1])trail.push(classes);
    if(classPath && classPath!==path && course)trail.push([course.code,classPath]);
  }
  if(path.startsWith("/diem-danh/") || path==="/ca-nhan/thiet-bi") trail.push(roll);
  if(path.startsWith("/bai-tap/"))trail.push([course ? "Bài tập · "+course.code : tasks[0],
    course?"/bai-tap?course="+encodeURIComponent(course.id):tasks[1]]);
  if(path==="/ca-nhan/lich-thi")trail.push(["Thời khóa biểu","/thoi-khoa-bieu"]);
  trail.push([path===classPath && course ? course.code : pageLabel(path)||"Trang hiện tại",path]);
  return trail;
}

// Chỉ nhớ trang trong cổng ở tab hiện tại, không giữ mã QR, mật khẩu hoặc URL ngoài.
export type Visit={path:string;href:string};
export function visit(path:string,query:string):Visit {
  const filters=new URLSearchParams();
  const params=new URLSearchParams(query);
  for(const key of ["q","p","page","archive","role","by","course","semester"]){
    const value=params.get(key);
    if(value) filters.set(key,value);
  }
  return {path,href:path+(filters.size?"?"+filters:"")};
}

export function recordVisit(history:Visit[],current:Visit) {
  if(!pageLabel(current.path) || /[\\?#]/.test(current.path))return history;
  const last=history.at(-1);
  if(last?.href===current.href)return history;
  const index=history.findIndex(entry=>entry.path===current.path);
  const past=index>=0 ? history.slice(0,index) : history.slice(-24);
  // Tạo thành công thì quay lại lớp thay vì mở lại biểu mẫu đã gửi.
  if(past.at(-1)?.path==="/giang-vien/buoi/moi" && current.path.startsWith("/giang-vien/buoi/"))past.pop();
  if(past.at(-1)?.path==="/giang-vien/lop/moi" && current.path.startsWith("/giang-vien/lop/"))past.pop();
  return [...past,current];
}

// Khi mở thẳng một trang con, trang cha chưa có trong lịch sử.
// Bỏ trang con khi đi lên để nút Quay lại không dẫn ngược vào chính nó.
export function historyForReturn(history:Visit[],href:string) {
  const target=href.split("?")[0];
  const index=history.findIndex(item=>item.path===target);
  return index<0 ? [] : history.slice(0,index+1);
}

export function navigationTargets(history:Visit[],trail:Entry[]) {
  const parents=trail.slice(0,-1).map(([label,href]):Entry=>[
    label,history.find(item=>item.path===href)?.href ?? href,
  ]);
  const last=history.at(-2);
  const back:Entry|undefined=last ? [pageLabel(last.path),last.href] : parents.at(-1);
  return {parents,back};
}
