import type { UserRole } from "@/lib/auth/current-user";
import { classPages } from "@/lib/common/class-menu";

export type CourseContext = {id:string; code:string};
export type Entry = [label:string, href:string];
const allClasses:Entry = ["Danh sách lớp","/giang-vien/lop"];
const myClasses:Entry = ["Lớp của tôi","/lop"];
/** Quản trị xếp lịch trong từng lớp; trang lịch chung chỉ để tra phòng và giảng viên. */
const ROOM_TIMES="Lịch theo phòng, giảng viên";

/** Một mục trên menu. Có `items` thì bấm vào mở danh sách mục con; mỗi mục con là một chức năng riêng. */
export type MenuItem={label:string;href:string;items?:Entry[]};
export const menus:Record<UserRole,MenuItem[]>={
  admin:[
    {label:"Tổng quan",href:"/quan-tri"},
    {label:"Sinh viên",href:"/quan-tri/sinh-vien",items:[
      ["Sinh viên theo lớp","/quan-tri/sinh-vien"],["Thêm sinh viên","/quan-tri/sinh-vien/them"],["Thêm nhiều sinh viên","/quan-tri/sinh-vien/them-nhieu"],
      ["Sinh viên chưa vào lớp","/quan-tri/sinh-vien/chua-vao-lop"],["Xin vào lớp, xin đổi máy","/quan-tri/sinh-vien/yeu-cau"],["Sinh viên vắng nhiều","/quan-tri/chuyen-can"]]},
    {label:"Giảng viên",href:"/quan-tri/giang-vien",items:[
      ["Danh sách giảng viên","/quan-tri/giang-vien"],["Thêm giảng viên","/quan-tri/giang-vien/them"],
      ["Thêm nhiều giảng viên","/quan-tri/giang-vien/them-nhieu"]]},
    {label:"Lớp học phần",href:"/giang-vien/lop",items:[
      ["Danh sách lớp","/giang-vien/lop"],["Tạo lớp","/quan-tri/lop"],["Tạo nhiều lớp","/quan-tri/lop/them-nhieu"],
      ["Xếp sinh viên vào lớp","/quan-tri/xep-lop"],["Duyệt điểm danh","/giang-vien/duyet"],["Lớp chưa có giảng viên","/giang-vien/lop?archive=unassigned"],
      ["Lớp đã lưu trữ","/giang-vien/lop?archive=1"],[ROOM_TIMES,"/thoi-khoa-bieu"],["Lịch thi","/ca-nhan/lich-thi"]]},
    {label:"Danh mục",href:"/quan-tri/danh-muc",items:[
      ["Học phần","/quan-tri/danh-muc"],["Phòng học","/quan-tri/danh-muc?tab=phong"],["Học kỳ","/quan-tri/danh-muc?tab=hoc-ky"]]},
    {label:"Hệ thống",href:"/quan-tri/he-thong",items:[
      ["Nhật ký quét mã","/quan-tri/nhat-ky"],["Thao tác của giảng viên","/quan-tri/nhat-ky?tab=giang-vien"],
      ["Thông báo toàn trường","/quan-tri/thong-bao"],["Trợ lý AI","/quan-tri/ai"],["Dữ liệu mẫu","/quan-tri/du-lieu-mau"]]},
  ],
  lecturer:[
    {label:"Hôm nay",href:"/trang-chu"},
    {label:"Lớp học phần",href:"/giang-vien/lop",items:[
      ["Danh sách lớp","/giang-vien/lop"],["Tạo mã QR điểm danh","/giang-vien/buoi/moi"],["Duyệt điểm danh","/giang-vien/duyet"],["Lớp đã lưu trữ","/giang-vien/lop?archive=1"]]},
    {label:"Lịch",href:"/thoi-khoa-bieu",items:[["Lịch dạy","/thoi-khoa-bieu"],["Lịch thi","/ca-nhan/lich-thi"]]},
    {label:"Cá nhân",href:"/ca-nhan/ho-so",items:[["Hồ sơ","/ca-nhan/ho-so"],["Thông báo","/thong-bao"],["Đổi mật khẩu","/doi-mat-khau"]]},
  ],
  student:[
    {label:"Hôm nay",href:"/trang-chu"},
    {label:"Điểm danh",href:"/diem-danh/quet",items:[["Quét mã QR","/diem-danh/quet"],["Chuyên cần cả kỳ","/diem-danh/lich-su"]]},
    {label:"Học tập",href:"/lop",items:[["Lớp của tôi","/lop"],["Bài tập","/bai-tap"],["Bảng điểm","/ca-nhan/ket-qua"]]},
    {label:"Lịch",href:"/thoi-khoa-bieu",items:[["Lịch học","/thoi-khoa-bieu"],["Lịch thi","/ca-nhan/lich-thi"]]},
    {label:"Cá nhân",href:"/ca-nhan/ho-so",items:[["Hồ sơ","/ca-nhan/ho-so"],["Thiết bị điểm danh","/ca-nhan/thiet-bi"],
      ["Thông báo","/thong-bao"],["Đổi mật khẩu","/doi-mat-khau"]]},
  ],
};

const labels:Record<string,string>={
  "/trang-chu":"Hôm nay", "/quan-tri":"Tổng quan", "/quan-tri/lop":"Tạo lớp học phần",
  "/quan-tri/lop/them-nhieu":"Tạo nhiều lớp học phần", "/quan-tri/xep-lop":"Xếp sinh viên vào lớp",
  "/quan-tri/sinh-vien":"Sinh viên theo lớp", "/quan-tri/sinh-vien/them":"Thêm sinh viên", "/quan-tri/sinh-vien/them-nhieu":"Thêm nhiều sinh viên",
  "/quan-tri/sinh-vien/chua-vao-lop":"Sinh viên chưa vào lớp", "/quan-tri/sinh-vien/yeu-cau":"Xin vào lớp, xin đổi máy",
  "/quan-tri/giang-vien":"Danh sách giảng viên", "/quan-tri/giang-vien/them":"Thêm giảng viên", "/quan-tri/giang-vien/them-nhieu":"Thêm nhiều giảng viên",
  "/quan-tri/danh-muc":"Danh mục", "/quan-tri/he-thong":"Hệ thống",
  "/quan-tri/ai":"Cấu hình AI", "/quan-tri/nhat-ky":"Nhật ký quét mã", "/quan-tri/du-lieu-mau":"Dữ liệu mẫu",
  "/quan-tri/thong-bao":"Thông báo toàn trường", "/quan-tri/chuyen-can":"Sinh viên vắng nhiều", "/ca-nhan/ho-so":"Hồ sơ cá nhân", "/thong-bao":"Thông báo",
  "/ca-nhan/ket-qua":"Bảng điểm", "/ca-nhan/lich-thi":"Lịch thi", "/ca-nhan/thiet-bi":"Thiết bị điểm danh",
  "/thoi-khoa-bieu":"Lịch học", "/doi-mat-khau":"Đổi mật khẩu", "/lop":"Lớp của tôi",
  "/diem-danh/lich-su":"Chuyên cần cả kỳ", "/diem-danh/quet":"Quét mã QR", "/bai-tap":"Bài tập",
  "/giang-vien/lop":"Danh sách lớp", "/giang-vien/buoi/moi":"Tạo mã QR điểm danh", "/giang-vien/duyet":"Duyệt điểm danh", "/bai-tap/moi":"Giao bài mới",
};

export function pageLabel(path:string) {
  if(Object.hasOwn(labels,path)) return labels[path];
  if(/^\/giang-vien\/buoi\/[^/]+$/.test(path))return "Buổi điểm danh";
  if(/^\/bai-tap\/[^/]+$/.test(path))return "Chi tiết bài tập";
  if(/^\/giang-vien\/lop\/[^/]+\/sinh-vien\/[^/]+$/.test(path))return "Sinh viên của lớp";
  const page=path.match(/^\/giang-vien\/lop\/[^/]+(\/.+)$/)?.[1];
  if(page){
    const found=classPages().find(item=>item.path===page);
    if(found)return found.label;
  }
  if(/^\/giang-vien\/lop\/[^/]+$/.test(path))return "Buổi điểm danh của lớp";
  if(/^\/lop\/[^/]+$/.test(path))return "Chi tiết lớp";
  if(/^\/quan-tri\/sinh-vien\/[^/]+$/.test(path))return "Hồ sơ sinh viên";
  if(/^\/quan-tri\/giang-vien\/[^/]+$/.test(path))return "Hồ sơ giảng viên";
  return "";
}

/** Trang không nằm trên menu thì sáng mục chứa nó. */
const sections:Record<UserRole,[prefix:string,section:string][]>={
  admin:[["/giang-vien/","/giang-vien/lop"],["/bai-tap","/giang-vien/lop"],["/quan-tri/lop","/giang-vien/lop"],["/quan-tri/xep-lop","/giang-vien/lop"]],
  lecturer:[["/giang-vien/","/giang-vien/lop"],["/bai-tap","/giang-vien/lop"]],
  student:[["/bai-tap","/lop"],["/diem-danh","/diem-danh/quet"]],
};

/** Mục con khớp với địa chỉ đang mở; mục có tham số (?tab=...) phải khớp cả tham số. */
export function activeEntry(role:UserRole,path:string,query=""):{section:MenuItem;entry:Entry}|undefined {
  const now=new URLSearchParams(query);
  let best:{section:MenuItem;entry:Entry;score:number}|undefined;
  for(const section of menus[role])for(const entry of section.items??[[section.label,section.href] as Entry]){
    const [target,params=""]=entry[1].split("?");
    if(target!==path)continue;
    const wanted=[...new URLSearchParams(params)];
    if(wanted.some(([key,value])=>now.get(key)!==value))continue;
    if(!best||wanted.length>best.score)best={section,entry,score:wanted.length};
  }
  return best;
}

export function activeSection(role:UserRole,path:string,query="") {
  const exact=activeEntry(role,path,query);
  if(exact)return exact.section.href;
  const parent=sections[role].find(([prefix])=>path.startsWith(prefix));
  if(parent)return parent[1];
  return menus[role].filter(({href})=>path===href || path.startsWith(href+"/"))
    .sort((a,b)=>b.href.length-a.href.length)[0]?.href ?? path;
}

export function portalHome(role:UserRole) {
  return role==="admin"?"/quan-tri":"/trang-chu";
}

export function routeTrail(role:UserRole,path:string,course?:CourseContext):Entry[] {
  const root=portalHome(role);
  if(path===root)return [[pageLabel(path),path]];
  const trail:Entry[]=[[pageLabel(root),root]];
  const list=role==="student"?myClasses:allClasses;
  const classPath=course ? list[1]+"/"+encodeURIComponent(course.id) : "";
  const inClass=path.startsWith("/giang-vien/") || path.startsWith("/quan-tri/lop") || path==="/quan-tri/xep-lop" || path.startsWith("/lop/")
    || path.startsWith("/bai-tap/") || (path==="/bai-tap" && !!course);
  if(inClass){
    if(path!==list[1])trail.push(list);
    if(classPath && classPath!==path && course)trail.push([course.code,classPath]);
  }
  const member=path.match(/^(\/giang-vien\/lop\/[^/]+\/sinh-vien)\/[^/]+$/);
  if(member)trail.push(["Danh sách sinh viên",member[1]]);
  if(path.startsWith("/bai-tap/") && role!=="student")trail.push([course ? "Bài tập · "+course.code : "Bài tập",
    course?"/bai-tap?course="+encodeURIComponent(course.id):"/bai-tap"]);
  if(role==="admin" && (path==="/thoi-khoa-bieu" || path==="/ca-nhan/lich-thi"))trail.push(allClasses);
  if(path==="/ca-nhan/thiet-bi")trail.push(["Hồ sơ cá nhân","/ca-nhan/ho-so"]);
  const person=path.match(/^(\/quan-tri\/(sinh-vien|giang-vien))\/[^/]+$/);
  if(person)trail.push([pageLabel(person[1]),person[1]]);
  if(/^\/quan-tri\/(thong-bao|ai|du-lieu-mau|nhat-ky)$/.test(path))trail.push(["Hệ thống","/quan-tri/he-thong"]);
  trail.push([path===classPath && course ? course.code : path==="/thoi-khoa-bieu"&&role!=="student" ? role==="admin"?ROOM_TIMES:"Lịch dạy" : pageLabel(path)||"Trang hiện tại",path]);
  return trail;
}

// Chỉ nhớ trang trong cổng ở tab hiện tại, không giữ mã QR, mật khẩu hoặc URL ngoài.
export type Visit={path:string;href:string};
export function visit(path:string,query:string):Visit {
  const filters=new URLSearchParams();
  const params=new URLSearchParams(query);
  for(const key of ["q","p","page","archive","by","course","semester","tab","lop","khoa","state","sort","dir","size","lecturer","room","result","loai","xem","vao","cach","muc","tuan"]){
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
