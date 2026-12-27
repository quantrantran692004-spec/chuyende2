import type { UserRole } from "@/lib/auth/current-user";

export type CourseContext = {id:string; code:string};
export type Entry = [label:string, href:string];
const home:Entry = ["Hôm nay","/trang-chu"];
const classes:Entry = ["Lớp của tôi","/giang-vien/lop"];
const allClasses:Entry = ["Lớp học phần","/giang-vien/lop"];
const myClasses:Entry = ["Lớp của tôi","/lop"];
const timetable:Entry = ["Lịch","/thoi-khoa-bieu"];
/** Quản trị xếp lịch trong từng lớp; trang lịch chung chỉ để tra phòng và giảng viên. */
const ROOM_TIMES="Lịch theo phòng và giảng viên";
const assistant:Entry = ["Trợ lý","/tro-ly-ai"];
export const menus:Record<UserRole,Entry[]>={
  admin:[["Tổng quan","/quan-tri"],["Sinh viên","/quan-tri/sinh-vien"],["Giảng viên","/quan-tri/giang-vien"],
    allClasses,["Danh mục","/quan-tri/danh-muc"],["Hệ thống","/quan-tri/he-thong"]],
  lecturer:[home,classes,timetable,assistant],
  student:[home,myClasses,["Thời khóa biểu","/thoi-khoa-bieu"],["Bảng điểm","/ca-nhan/ket-qua"],assistant],
};

const labels:Record<string,string>={
  "/trang-chu":"Hôm nay", "/quan-tri":"Tổng quan", "/quan-tri/lop":"Tạo lớp học phần",
  "/quan-tri/sinh-vien":"Sinh viên", "/quan-tri/giang-vien":"Giảng viên",
  "/quan-tri/danh-muc":"Danh mục", "/quan-tri/he-thong":"Hệ thống",
  "/quan-tri/ai":"Cấu hình AI", "/quan-tri/nhat-ky":"Nhật ký quét mã", "/quan-tri/du-lieu-mau":"Dữ liệu mẫu", "/quan-tri/nhap":"Nhập Excel",
  "/quan-tri/thong-bao":"Gửi thông báo", "/quan-tri/chuyen-can":"Sinh viên vắng quá 20%", "/ca-nhan/ho-so":"Hồ sơ cá nhân", "/thong-bao":"Thông báo",
  "/ca-nhan/ket-qua":"Bảng điểm", "/ca-nhan/lich-thi":"Lịch thi", "/ca-nhan/thiet-bi":"Thiết bị điểm danh",
  "/thoi-khoa-bieu":"Thời khóa biểu", "/tro-ly-ai":"Trợ lý", "/lop":"Lớp của tôi",
  "/diem-danh/lich-su":"Chuyên cần cả kỳ", "/diem-danh/quet":"Quét mã QR", "/bai-tap":"Bài tập",
  "/giang-vien/lop":"Danh sách lớp", "/giang-vien/lop/moi":"Tạo lớp nhanh", "/giang-vien/buoi/moi":"Tạo buổi QR",
};

const classTabs:Record<string,string>={
  "sinh-vien":"Sổ lớp", diem:"Sổ điểm", lich:"Lịch và thông báo", "thong-bao":"Thông báo lớp", "thiet-lap":"Thiết lập lớp",
};

export function pageLabel(path:string) {
  if(Object.hasOwn(labels,path)) return labels[path];
  if(/^\/giang-vien\/buoi\/[^/]+$/.test(path))return "Buổi điểm danh";
  if(/^\/bai-tap\/[^/]+$/.test(path))return "Chi tiết bài tập";
  if(/^\/giang-vien\/lop\/[^/]+\/sinh-vien\/[^/]+$/.test(path))return "Sinh viên của lớp";
  const tab=path.match(/^\/giang-vien\/lop\/[^/]+\/([^/]+)$/)?.[1];
  if(tab && Object.hasOwn(classTabs,tab))return classTabs[tab];
  if(/^\/giang-vien\/lop\/[^/]+$/.test(path))return "Điểm danh của lớp";
  if(/^\/lop\/[^/]+$/.test(path))return "Chi tiết lớp";
  if(/^\/quan-tri\/sinh-vien\/[^/]+$/.test(path))return "Hồ sơ sinh viên";
  if(/^\/quan-tri\/giang-vien\/[^/]+$/.test(path))return "Hồ sơ giảng viên";
  return "";
}

/** Trang con không có mục riêng trên menu thì sáng mục cha. */
const sections:Record<UserRole,[prefix:string,section:string][]>={
  admin:[
    ["/giang-vien/","/giang-vien/lop"],["/quan-tri/lop","/giang-vien/lop"],["/bai-tap","/giang-vien/lop"],
    ["/thoi-khoa-bieu","/giang-vien/lop"],["/ca-nhan/lich-thi","/giang-vien/lop"],
    ["/quan-tri/thong-bao","/quan-tri/he-thong"],["/quan-tri/ai","/quan-tri/he-thong"],
    ["/quan-tri/du-lieu-mau","/quan-tri/he-thong"],["/quan-tri/nhat-ky","/quan-tri/he-thong"],["/quan-tri/nhap","/quan-tri"],["/quan-tri/chuyen-can","/quan-tri"],["/tro-ly-ai","/quan-tri"],
  ],
  lecturer:[["/giang-vien/","/giang-vien/lop"],["/bai-tap","/giang-vien/lop"],["/ca-nhan/lich-thi","/thoi-khoa-bieu"]],
  student:[["/diem-danh/lich-su","/lop"],["/diem-danh","/trang-chu"],["/bai-tap","/lop"],["/ca-nhan/lich-thi","/thoi-khoa-bieu"]],
};

export function activeSection(role:UserRole,path:string) {
  const parent=sections[role].find(([prefix])=>path.startsWith(prefix));
  if(parent)return parent[1];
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
  const list=role==="admin"?allClasses:role==="lecturer"?classes:myClasses;
  const classPath=course ? list[1]+"/"+encodeURIComponent(course.id) : "";
  const inClass=path.startsWith("/giang-vien/") || path==="/quan-tri/lop" || path.startsWith("/lop/")
    || path.startsWith("/bai-tap/") || (path==="/bai-tap" && !!course) || path==="/diem-danh/lich-su";
  if(inClass){
    if(path!==list[1])trail.push(list);
    if(classPath && classPath!==path && course)trail.push([course.code,classPath]);
  }
  const member=path.match(/^(\/giang-vien\/lop\/[^/]+\/sinh-vien)\/[^/]+$/);
  if(member)trail.push(["Sinh viên",member[1]]);
  if(path.startsWith("/bai-tap/") && role!=="student")trail.push([course ? "Bài tập · "+course.code : "Bài tập",
    course?"/bai-tap?course="+encodeURIComponent(course.id):"/bai-tap"]);
  if(role==="admin" && (path==="/thoi-khoa-bieu" || path==="/ca-nhan/lich-thi"))trail.push(allClasses);
  if(path==="/ca-nhan/lich-thi")trail.push([role==="admin"?ROOM_TIMES:"Thời khóa biểu","/thoi-khoa-bieu"]);
  if(path==="/ca-nhan/thiet-bi")trail.push(["Hồ sơ cá nhân","/ca-nhan/ho-so"]);
  const person=path.match(/^(\/quan-tri\/(sinh-vien|giang-vien))\/[^/]+$/);
  if(person)trail.push([pageLabel(person[1]),person[1]]);
  if(/^\/quan-tri\/(thong-bao|ai|du-lieu-mau|nhat-ky)$/.test(path))trail.push(["Hệ thống","/quan-tri/he-thong"]);
  trail.push([path===classPath && course ? course.code : role==="admin"&&path==="/thoi-khoa-bieu" ? ROOM_TIMES : pageLabel(path)||"Trang hiện tại",path]);
  return trail;
}

// Chỉ nhớ trang trong cổng ở tab hiện tại, không giữ mã QR, mật khẩu hoặc URL ngoài.
export type Visit={path:string;href:string};
export function visit(path:string,query:string):Visit {
  const filters=new URLSearchParams();
  const params=new URLSearchParams(query);
  for(const key of ["q","p","page","archive","by","course","semester","tab","lop","khoa","state","sort","dir","size","lecturer","room","result"]){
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
