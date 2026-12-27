import { describe, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  actor: { id: "teacher", role: "lecturer" },
  db: { from: vi.fn(), rpc: vi.fn(), auth: { admin: {createUser: vi.fn(),updateUserById: vi.fn(),getUserById: vi.fn()} } },
}));
vi.mock("@/lib/auth/current-user", () => ({
  requireUserForApi: async () => mocks.actor,
  HttpError: class extends Error { constructor(public status: number, message: string) { super(message); } },
  createErrorResponse: (error: {status?:number; issues?:unknown}) =>
    Response.json({}, { status: error.status ?? (error.issues ? 400 : 500) }),
}));
vi.mock("@/lib/supabase/admin-client", () => ({createAdminSupabaseClient: () => mocks.db}));
import { POST } from "@/app/api/school/route";
import { absenceTally } from "@/lib/common/absence";
import { findClash } from "@/lib/common/schedule-clash";
import { vietnamInput } from "@/lib/common/school";

const courseId = "12345678-1111-4222-8888-123456789abc";
const student = {
  action: "student", name: "Student", courseId, className: "K21", birthday:"2004-01-15", phone:"", faculty:"", studentCode: "abc", email:"test@example.invalid",
  temporaryPassword: "only-for-unit-tests",
};
function request(body: object) {
  return POST(new Request("http://localhost/api/school", {
    method: "POST", headers: {"content-type":"application/json"}, body:JSON.stringify(body),
  }));
}

const insert = vi.fn();
const upsert = vi.fn();
function result(data: unknown, count = 0) {
  return { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), in: vi.fn().mockReturnThis(), maybeSingle: async () => ({data}), insert, upsert, count };
}

/** Kết quả hỏi "sinh viên này có học lớp tôi dạy không"; null là không. */
function owned(row: object | null) {
  const q: any = { insert };
  for (const method of ["select","eq","order"]) q[method] = vi.fn(() => q);
  q.limit = async () => ({ data: row ? [row] : [], error: null });
  return q;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.actor.role = "lecturer";
  mocks.actor.id = "teacher";
  insert.mockResolvedValue({error:null});
  upsert.mockResolvedValue({error:null});
});

describe("Tài khoản theo lớp", () => {
  it("không cấp tài khoản sinh viên ở lớp giảng viên khác", async () => {
    mocks.db.from.mockReturnValue(result({lecturer_id:"someone"}));
    expect((await request(student)).status).toBe(403);
    expect(mocks.db.auth.admin.createUser).not.toHaveBeenCalled();
  });
  it("giảng viên không thể tạo giảng viên, không đặt lại mật khẩu người ngoài lớp mình", async () => {
    mocks.db.from.mockReturnValue(owned(null));
    expect((await request({...student,action:"lecturer"})).status).toBe(403);
    expect((await request({...student,action:"reset",profileId:courseId})).status).toBe(403);
    expect(mocks.db.auth.admin.updateUserById).not.toHaveBeenCalled();
  });
  it("chặn tạo tài khoản mới khi đã đủ sĩ số", async () => {
    mocks.db.from.mockReturnValueOnce(result({lecturer_id:"teacher",capacity:1})).mockReturnValueOnce(result(null,1));
    expect((await request(student)).status).toBe(409);
    expect(mocks.db.auth.admin.createUser).not.toHaveBeenCalled();
  });
  it("tạo hồ sơ yêu cầu đổi mật khẩu, không lưu mật khẩu trong hồ sơ", async () => {
    mocks.db.from.mockReturnValueOnce(result({ lecturer_id:"teacher",capacity:1 })).mockReturnValue(result(null));
    mocks.db.auth.admin.createUser.mockResolvedValue({data:{user:{id:"new"}}});
    mocks.db.rpc.mockResolvedValue({data:"added"});
    const res = await request({...student,role:"admin"});
    expect(res.status).toBe(200);
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({role:"student",must_change_password:true, student_code:"ABC"}));
    expect(JSON.stringify(insert.mock.calls)).not.toContain(student.temporaryPassword);
    expect(await res.text()).not.toContain(student.temporaryPassword);
    expect(mocks.db.rpc).toHaveBeenCalledWith("add_to_course",{p_actor:"teacher",p_course:courseId,p_student:"new"});
  });
  it("không xếp lớp nếu mã đúng nhưng email không khớp", async () => {
    mocks.db.from.mockReturnValueOnce(result({ lecturer_id:"teacher" })).mockReturnValue(result({id:"student",role:"student",email:"other@example.invalid"}));
    expect((await request({...student,action:"enroll"})).status).toBe(404);
    expect(mocks.db.rpc).not.toHaveBeenCalled();
  });
});

describe("Lịch và bài nộp", () => {
  it("đổi ngày khi sang nửa đêm Việt Nam", () => {
    expect(vietnamInput(new Date("2026-07-11T17:01:00Z"))).toBe("2026-07-12T00:01");
  });
  it("không tạo lịch vượt tiết 15", async () => {
    mocks.db.from.mockReturnValue(result({ lecturer_id:"teacher" }));
    expect((await request({action:"schedule",courseId,roomId:courseId,weekday:2,start:14,periods:3})).status).toBe(400);
    expect(insert).not.toHaveBeenCalled();
  });
  it("không nhận bài sau hạn hoặc từ sinh viên ngoài lớp", async () => {
    mocks.actor.role = "student";
    const submission = {action:"submit",assignmentId:courseId,content:"Test"};
    mocks.db.from.mockReturnValueOnce(result({course_id:courseId,due_at:"2020-01-01T00:00:00Z"})).mockReturnValueOnce(result({student_id:"teacher"}));
    expect((await request(submission)).status).toBe(409);
    mocks.db.from.mockReturnValueOnce(result({course_id:courseId,due_at:"2099-01-01T00:00:00Z"})).mockReturnValueOnce(result(null));
    expect((await request(submission)).status).toBe(403);
    expect(upsert).not.toHaveBeenCalled();
  });
  it("luôn dùng sinh viên đang đăng nhập dù biểu mẫu gửi id khác", async () => {
    mocks.actor.role = "student";
    mocks.actor.id = "self";
    mocks.db.from.mockReturnValueOnce(result({course_id:courseId,due_at:"2099-01-01T00:00:00Z"})).mockReturnValue(result({student_id:"self"}));
    expect((await request({action:"submit",assignmentId:courseId,studentId:"another",content:"Test"})).status).toBe(200);
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({student_id:"self"}),expect.anything());
  });
});

describe("Mã không được trùng và cấp mật khẩu cả nhóm",()=>{
  const list=(rows:unknown[])=>({select:vi.fn().mockReturnThis(),order:vi.fn().mockReturnThis(),range:async()=>({data:rows}),insert});
  it("chặn mã học phần chỉ khác hoa thường và khoảng trắng",async()=>{
    mocks.actor.role="admin";
    mocks.db.from.mockReturnValue(list([{id:"a",code:"CS101",name:"Cũ"}]));
    expect((await request({action:"subject",code:"  cs 101 ",name:"Mới",credits:3})).status).toBe(409);
    expect(insert).not.toHaveBeenCalled();
    expect((await request({action:"subject",code:" cs102 ",name:"Mới",credits:3})).status).toBe(200);
    expect(insert).toHaveBeenCalledWith({code:"CS102",name:"Mới",credits:3});
  });
  it("chặn mã lớp trùng trong cùng học kỳ",async()=>{
    mocks.actor.role="admin";
    mocks.db.from.mockReturnValueOnce(result({id:"teacher"})).mockReturnValue(list([{id:"a",code:"ATTT-01",semester:"HK1 2026",archived:false}]));
    expect((await request({action:"batchClass",code:"attt-01",semester:"hk1  2026",email:"gv@example.invalid",name:"Môn",credits:3})).status).toBe(409);
    expect(mocks.db.rpc).not.toHaveBeenCalled();
  });
  it("cấp cả nhóm không đụng người đã tự đặt mật khẩu, giảng viên không dùng được cho người ngoài lớp",async()=>{
    mocks.db.from.mockReturnValue(owned(null));
    expect((await request({action:"reissue",profileId:courseId,temporaryPassword:"only-for-unit-tests"})).status).toBe(403);
    mocks.actor.role="admin";
    mocks.db.from.mockReturnValue(result({role:"student",must_change_password:false,archived:false}));
    expect((await request({action:"reissue",profileId:courseId,temporaryPassword:"only-for-unit-tests"})).status).toBe(409);
    expect(mocks.db.auth.admin.updateUserById).not.toHaveBeenCalled();
  });
});

describe("Nhập hàng loạt và xin vào lớp",()=>{
  it("không để giảng viên cấp quyền giảng viên qua file",async()=>{
    const response=await request([{...student,action:"lecturer"},{...student,action:"newStudent"}]);
    expect((await response.json()).results.map((r:{ok:boolean})=>r.ok)).toEqual([false,false]);
    expect(mocks.db.auth.admin.createUser).not.toHaveBeenCalled();
  });
  it("báo lỗi từng dòng, vẫn cấp tài khoản hợp lệ chưa có lớp",async()=>{
    mocks.actor.role="admin";
    mocks.db.from.mockReturnValue(result(null));
    mocks.db.auth.admin.createUser.mockResolvedValue({data:{user:{id:"new"}}});
    const response=await request([{...student,action:"newStudent",birthday:"bad"},{...student,action:"newStudent"}]);
    const rows=(await response.json()).results;
    expect(rows.map((r:{ok:boolean})=>r.ok)).toEqual([false,true]);
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({role:"student",must_change_password:true}));
    expect(mocks.db.rpc).not.toHaveBeenCalled();
    expect(JSON.stringify(rows)).not.toContain(student.temporaryPassword);
  });
  it("yêu cầu vào lớp chỉ được tạo cho chính người gửi",async()=>{
    mocks.actor.role="student";
    mocks.actor.id="self";
    mocks.db.from.mockReturnValueOnce(result({id:courseId})).mockReturnValue(result(null));
    const res=await request({action:"join",code:"IT01",semester:"2026",studentId:"other"});
    expect(res.status).toBe(200);
    expect(upsert).toHaveBeenCalledWith({course_id:courseId,student_id:"self"});
    expect(mocks.db.rpc).not.toHaveBeenCalled();
  });
  it("không duyệt yêu cầu vào lớp của giảng viên khác",async()=>{
    mocks.db.from.mockReturnValue(result({lecturer_id:"other"}));
    const res=await request({action:"decision",decision:"accept",courseId,studentId:courseId});
    expect(res.status).toBe(403);
    expect(mocks.db.rpc).not.toHaveBeenCalled();
  });
});

describe("Trùng lịch",()=>{
  const slot=(more:object={},course:object={})=>({id:"s1",course_id:"other",weekday:2,start_period:1,periods:3,room_id:"r1",...more,
    courses:{code:"CU-01",semester:"HK1",lecturer_id:"other-teacher",...course}});
  const db=(rows:unknown[])=>({from:()=>({select(){return this},eq(){return this},in(){return this},order(){return this},range:async()=>({data:rows})})}) as any;
  const wanted=(more:object={})=>({courseId:"mine",semester:"hk1",lecturerId:"teacher",slots:[{weekday:2,start_period:3,periods:2,room_id:"r1",...more}]});
  it("báo tên lớp khi trùng phòng hoặc giảng viên, bỏ qua học kỳ khác và tiết kề nhau",async()=>{
    expect(await findClash(db([slot()]),wanted())).toContain("CU-01");
    expect(await findClash(db([slot({room_id:"r2"},{lecturer_id:"teacher"})]),wanted())).toContain("Giảng viên đã dạy");
    expect(await findClash(db([slot({},{semester:"HK2"})]),wanted())).toBeNull();
    expect(await findClash(db([slot()]),wanted({start_period:4}))).toBeNull();
  });
  it("lớp chưa phân công hoặc chưa xếp phòng không bị coi là trùng nhau",async()=>{
    expect(await findClash(db([slot({room_id:null},{lecturer_id:null})]),{...wanted({room_id:null}),lecturerId:null})).toBeNull();
  });
  it("đổi giảng viên chỉ xét lịch của giảng viên mới",async()=>{
    const rows=[slot({id:"mine",course_id:"mine"}),slot()];
    expect(await findClash(db(rows),{courseId:"mine",semester:"HK1",lecturerId:"teacher"})).toBeNull();
    expect(await findClash(db(rows),{courseId:"mine",semester:"HK1",lecturerId:"other-teacher"})).toContain("CU-01");
  });
});

it("đếm vắng theo số buổi sinh viên thật sự thuộc lớp",()=>{
  const tally=absenceTally([{student_id:"muon",status:"absent"},{student_id:"cu",status:"absent"},{student_id:"cu",status:"present"},{student_id:"cu",status:"excused"}]);
  expect(tally.get("muon")).toEqual({absent:1,total:1});
  expect(tally.get("cu")).toEqual({absent:1,total:3});
});

describe("Phân công trực tiếp từ danh sách lớp",()=>{
  const lecturerId="f919f659-80fc-4d63-9837-a514cd372537";
  const input={action:"assignLecturer",courseId,lecturerId};
  it.each(["student","lecturer"])("chặn %s thay giảng viên",async role=>{
    mocks.actor.role=role;
    expect((await request(input)).status).toBe(403);
    expect(mocks.db.from).not.toHaveBeenCalled();
  });
  it("chỉ thay giảng viên, giữ nguyên mã lớp và sĩ số",async()=>{
    mocks.actor.role="admin";
    const teacher=result({id:lecturerId,full_name:"GV mẫu"});
    const course={...result({code:"DEMO"}),update:vi.fn().mockReturnThis()};
    const slots={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),in:vi.fn().mockReturnThis(),order:vi.fn().mockReturnThis(),range:async()=>({data:[]})};
    mocks.db.from.mockReturnValueOnce(teacher).mockReturnValueOnce(result({semester:"HK1"})).mockReturnValueOnce(slots).mockReturnValueOnce(course);
    const response=await request(input);
    expect(response.status).toBe(200);
    expect(teacher.eq).toHaveBeenCalledWith("role","lecturer");
    expect(teacher.eq).toHaveBeenCalledWith("archived",false);
    expect(course.eq).toHaveBeenCalledWith("id",courseId);
    expect(course.eq).toHaveBeenCalledWith("archived",false);
    expect(course.update).toHaveBeenCalledWith({lecturer_id:lecturerId});
  });
  it("không gán tài khoản không hợp lệ",async()=>{
    mocks.actor.role="admin";
    mocks.db.from.mockReturnValueOnce(result(null));
    expect((await request(input)).status).toBe(404);
    expect(mocks.db.from).toHaveBeenCalledTimes(1);
  });
});

it("chỉ từ chối yêu cầu vào lớp khi có lý do và chuyển lý do cho sinh viên",async()=>{
  mocks.db.from.mockReturnValue(result({lecturer_id:"teacher"}));
  const input={action:"decision",courseId,studentId:courseId,decision:"reject"};
  expect((await request(input)).status).toBe(400);
  expect(mocks.db.rpc).not.toHaveBeenCalled();
  mocks.db.rpc.mockResolvedValue({data:true,error:null});
  expect((await request({...input,note:"Sai lớp"})).status).toBe(200);
  expect(mocks.db.rpc).toHaveBeenCalledWith("reject_join",{p_actor:"teacher",p_course:courseId,p_student:courseId,p_note:"Sai lớp"});
});

describe("Thao tác mới sau khi sắp xếp lại",()=>{
  const chain=(data:unknown)=>{
    const q:any={insert,then:(done:(v:unknown)=>unknown)=>done({data,error:null})};
    for(const method of ["select","eq","is","like","limit","update"]) q[method]=vi.fn(()=>q);
    q.single=async()=>({data,error:null});
    q.maybeSingle=async()=>({data,error:null});
    return q;
  };
  it("thông báo lớp chỉ gửi cho sinh viên trong lớp",async()=>{
    mocks.db.from.mockReturnValueOnce(chain({lecturer_id:"teacher"})).mockReturnValueOnce(chain({code:"IT01"}))
      .mockReturnValueOnce(chain([{student_id:"a"},{student_id:"b"}])).mockReturnValue(chain(null));
    expect((await request({action:"classNotice",courseId,title:"Nghỉ học",body:"Nghỉ tuần này"})).status).toBe(200);
    expect(insert).toHaveBeenCalledWith(["a","b"].map(user_id=>({user_id,created_by:"teacher",title:"[IT01] Nghỉ học",body:"Nghỉ tuần này"})));
  });
  it("không gửi thông báo cho lớp của giảng viên khác",async()=>{
    mocks.db.from.mockReturnValue(chain({lecturer_id:"other"}));
    expect((await request({action:"classNotice",courseId,title:"Nghỉ học",body:"x"})).status).toBe(403);
    expect(insert).not.toHaveBeenCalled();
  });
  it("yêu cầu gỡ máy ghi cho chính sinh viên đang đăng nhập",async()=>{
    mocks.actor.role="student";
    mocks.actor.id="self";
    mocks.db.from.mockReturnValueOnce(chain({id:"device"})).mockReturnValueOnce(chain([])).mockReturnValue(chain(null));
    expect((await request({action:"deviceRequest",reason:"Đổi máy",studentId:"other"})).status).toBe(200);
    expect(insert).toHaveBeenCalledWith({student_id:"self",kind:"khac",content:"[Gỡ thiết bị] Đổi máy"});
  });
  it("giảng viên không duyệt gỡ máy cho sinh viên lớp khác",async()=>{
    const requests=chain({student_id:"s",status:"pending",content:"[Gỡ thiết bị] Đổi máy"});
    mocks.db.from.mockReturnValueOnce(requests).mockReturnValue(owned(null));
    expect((await request({action:"deviceResolve",requestId:courseId,approve:"yes"})).status).toBe(403);
    expect(requests.update).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });
  it("chỉ quản trị đổi tên học kỳ, sinh viên không duyệt gỡ máy",async()=>{
    expect((await request({action:"renameSemester",from:"A",to:"2026-2027.1"})).status).toBe(403);
    mocks.actor.role="student";
    expect((await request({action:"deviceResolve",requestId:courseId,approve:"yes"})).status).toBe(403);
    expect(mocks.db.from).not.toHaveBeenCalled();
  });
  it("duyệt gỡ máy thu hồi thiết bị và báo sinh viên",async()=>{
    mocks.actor.role="admin";
    const device=chain(null);
    mocks.db.from.mockReturnValueOnce(chain({student_id:"s",status:"pending",content:"[Gỡ thiết bị] Đổi máy"}))
      .mockReturnValueOnce(device).mockReturnValue(chain(null));
    expect((await request({action:"deviceResolve",requestId:courseId,approve:"yes"})).status).toBe(200);
    expect(device.update).toHaveBeenCalledWith({revoked_at:expect.any(String)});
    expect(device.eq).toHaveBeenCalledWith("user_id","s");
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({user_id:"s",title:"Đã gỡ thiết bị cũ"}));
  });
});

describe("Giảng viên tự quản lớp mình",()=>{
  const DAY=24*3600000;
  const member=(age:number)=>owned({course_id:courseId,created_at:new Date(Date.now()-age).toISOString(),courses:{},
    profiles:{full_name:"SV",student_code:"DTC1",email:"sv@example.invalid"}});
  /** Mỗi bảng một câu trả lời, ghi lại mọi lần sửa. */
  function tables(rows:Record<string,any>){
    const updates:[string,object][]=[];
    mocks.db.from.mockImplementation((table:string)=>{
      if(table==="enrollments")return rows.enrollments;
      const q:any={insert:vi.fn(()=>q),delete:vi.fn(()=>{updates.push([table,{deleted:true}]);return q;}),
        update:vi.fn((value:object)=>{updates.push([table,value]);return q;}),
        then:(done:(v:unknown)=>unknown)=>done({data:rows[table],error:table==="staff_actions"?rows.logError??null:null})};
      for(const method of ["select","eq","in","is","limit"]) q[method]=vi.fn(()=>q);
      q.single=q.maybeSingle=async()=>({data:rows[table],error:table==="staff_actions"?rows.logError??null:null});
      return q;
    });
    return updates;
  }
  const reset={action:"reset",profileId:courseId,temporaryPassword:"only-for-unit-tests"};
  const active={role:"student",must_change_password:false,archived:false,id:courseId};
  it("cấp lại mật khẩu cho sinh viên lớp mình",async()=>{
    tables({enrollments:member(2*DAY),profiles:active,staff_actions:{id:1}});
    mocks.db.auth.admin.updateUserById.mockResolvedValue({error:null});
    expect((await request(reset)).status).toBe(200);
    expect(mocks.db.auth.admin.updateUserById).toHaveBeenCalledTimes(1);
  });
  it("không thêm người đang dùng tài khoản vào lớp rồi chiếm mật khẩu ngay",async()=>{
    tables({enrollments:member(60000),profiles:active,staff_actions:{id:1}});
    mocks.db.auth.admin.getUserById.mockResolvedValue({data:{user:{last_sign_in_at:"2026-01-01"}},error:null});
    expect((await request(reset)).status).toBe(409);
    expect(mocks.db.auth.admin.updateUserById).not.toHaveBeenCalled();
  });
  it("không ghi được nhật ký thì không đổi gì",async()=>{
    const updates=tables({enrollments:member(2*DAY),profiles:active,staff_actions:null,logError:{code:"42P01"}});
    expect((await request(reset)).status).toBe(503);
    expect(updates).toEqual([]);
    expect(mocks.db.auth.admin.updateUserById).not.toHaveBeenCalled();
  });
  it("không đổi email, mã ĐTC của người đã đăng nhập",async()=>{
    const updates=tables({enrollments:member(2*DAY),profiles:{...active,email:"sv@example.invalid"},staff_actions:{id:1}});
    mocks.db.auth.admin.getUserById.mockResolvedValue({data:{user:{last_sign_in_at:"2026-01-01"}},error:null});
    expect((await request({action:"accountEmail",profileId:courseId,email:"new@example.invalid"})).status).toBe(403);
    expect((await request({...student,action:"profile",profileId:courseId,studentCode:"KHAC"})).status).toBe(403);
    expect(updates).toEqual([]);
  });
  it("chỉ khôi phục lớp do chính mình lưu trữ",async()=>{
    const course={id:courseId,code:"IT01",semester:"HK1",lecturer_id:"teacher",archived:true,archived_by:null as string|null};
    const updates=tables({courses:course,staff_actions:{id:1}});
    const restore={action:"manageClass",courseId,state:"restore"};
    expect((await request(restore)).status).toBe(403);
    expect(updates).toEqual([]);
    course.archived_by="teacher";
    expect((await request(restore)).status).toBe(200);
    expect(updates).toEqual([["courses",{archived:false}]]);
    course.lecturer_id="other";
    expect((await request(restore)).status).toBe(403);
  });
  it("không tạo được lớp: lớp do quản trị tạo rồi phân công",async()=>{
    tables({});
    const base={code:"IT02",semester:"HK1",name:"Mạng máy tính",credits:3};
    expect((await request({...base,action:"quick",roomId:""})).status).toBe(400);
    expect((await request({...base,action:"batchClass",email:"gv@example.invalid"})).status).toBe(403);
    expect((await request({action:"course",code:"IT02",semester:"HK1",lecturerId:courseId,roomId:courseId,subjectId:courseId,capacity:50})).status).toBe(403);
    expect(mocks.db.rpc).not.toHaveBeenCalled();
  });
  it("gỡ nhiều sinh viên một lượt vẫn kiểm tra từng dòng",async()=>{
    mocks.db.from.mockReturnValue(result({lecturer_id:"someone",capacity:9,archived:false}));
    const row={action:"removeFromClass",kind:"enrollments",courseId,itemId:courseId};
    const {results}=await (await request([row,row])).json();
    expect(results.map((r:{ok:boolean})=>r.ok)).toEqual([false,false]);
  });
});
