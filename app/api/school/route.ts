import { requireUserForApi, HttpError, createErrorResponse } from "@/lib/auth/current-user";
import { canManage, schoolAction } from "@/lib/common/school";
import { createAdminSupabaseClient } from "@/lib/supabase/admin-client";

function check(error: { code: string } | null) {
  if (error?.code === "23505") throw new HttpError(409, "Dữ liệu đã tồn tại. Hãy kiểm tra mã hoặc lịch.");
  if (error?.code === "P0001") throw new HttpError(409, "Đã hết hạn hoặc bạn không còn trong lớp.");
  if (error) throw error;
}

export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new HttpError(415, "Yêu cầu không hợp lệ.");
    const actor = await requireUserForApi();
    const input = schoolAction.parse(await request.json());
    const db = createAdminSupabaseClient();
    const ok = (message: string) => Response.json({ message });

    if (input.action === "submit") {
      if (actor.role !== "student") throw new HttpError(403, "Chỉ sinh viên được nộp bài.");
      const { data: task, error } = await db.from("assignments").select("course_id, due_at").eq("id", input.assignmentId).maybeSingle();
      check(error);
      if (!task) throw new HttpError(404, "Không tìm thấy bài tập.");
      const member = await db.from("enrollments").select("student_id").eq("student_id", actor.id).eq("course_id", task.course_id).maybeSingle();
      check(member.error);
      if (!member.data) throw new HttpError(403, "Bạn không thuộc lớp này.");
      if (Date.parse(task.due_at) <= Date.now()) throw new HttpError(409, "Đã hết hạn nộp bài.");
      check((await db.from("submissions").upsert({
        assignment_id: input.assignmentId, student_id: actor.id, content: input.content,
      }, { onConflict: "assignment_id,student_id" })).error);
      return ok("Đã lưu bài nộp.");
    }

    if (input.action === "quick") {
      if (actor.role !== "lecturer") throw new HttpError(403,"Chỉ giảng viên tạo lớp nhanh.");
      const result = await db.rpc("quick_class", {p_teacher:actor.id,p_code:input.code,p_name:input.name,
        p_term:input.semester,p_room:input.roomId || null,p_credits:input.credits});
      check(result.error);
      return Response.json({ message:"Đã tạo lớp.", courseId:result.data });
    }
    if ("courseId" in input) {
      const { data, error } = await db.from("courses").select("lecturer_id, capacity").eq("id", input.courseId).maybeSingle();
      check(error);
      if (!data || !canManage(actor.role, actor.id, data.lecturer_id)) throw new HttpError(403, "Bạn không phụ trách lớp này.");
      if (input.action === "student") {
        const enrolled = await db.from("enrollments").select("student_id", {count: "exact", head: true}).eq("course_id", input.courseId);
        check(enrolled.error);
        if ((enrolled.count ?? 0) >= data.capacity) throw new HttpError(409, "Lớp đã đủ sĩ số.");
      }
    } else if (actor.role !== "admin") throw new HttpError(403, "Chỉ quản trị được thực hiện thao tác này.");

    switch (input.action) {
      case "profile": {
        const changed = await db.from("profiles").update({
          full_name:input.name,student_code:input.studentCode,class_name:input.className,
          date_of_birth:input.birthday,faculty:input.faculty || null,phone:input.phone || null,
        }).eq("id",input.profileId).eq("role","student").select("id").maybeSingle();
        check(changed.error);
        if (!changed.data) throw new HttpError(404, "Không tìm thấy sinh viên.");
        return ok("Đã cập nhật hồ sơ sinh viên.");
      }
      case "reset": {
        const profile = await db.from("profiles").select("role,must_change_password").eq("id",input.profileId)
          .in("role",["student","lecturer"]).maybeSingle();
        check(profile.error);
        if (!profile.data) throw new HttpError(403, "Chỉ cấp lại cho sinh viên hoặc giảng viên.");
        // Lock portal access before issuing the new credential.
        check((await db.from("profiles").update({must_change_password:true}).eq("id",input.profileId)
          .eq("role",profile.data.role).select("id").single()).error);
        const result = await db.auth.admin.updateUserById(input.profileId, {password:input.temporaryPassword});
        if (result.error) {
          if (!profile.data.must_change_password) {
            check((await db.from("profiles").update({must_change_password:false}).eq("id",input.profileId)).error);
          }
          throw new HttpError(400, "Chưa cấp lại được. Hãy kiểm tra mật khẩu và thử lại.");
        }
        return ok("Đã cấp lại mật khẩu tạm. Người nhận phải đổi mật khẩu khi đăng nhập.");
      }
      case "subject":
        check((await db.from("subjects").insert({ code: input.code, name: input.name, credits: input.credits })).error);
        return ok("Đã tạo học phần.");
      case "course": {
        const lecturer = await db.from("profiles").select("id").eq("id", input.lecturerId).eq("role","lecturer").maybeSingle();
        check(lecturer.error);
        if (!lecturer.data) throw new HttpError(400, "Hãy chọn giảng viên.");
        check((await db.from("courses").insert({
          code: input.code, subject_id: input.subjectId, semester: input.semester, lecturer_id: input.lecturerId,
          room_id: input.roomId, capacity: input.capacity,
        })).error);
        return ok("Đã tạo lớp và phân công giảng viên.");
      }
      case "schedule": {
        if (input.start + input.periods > 16) throw new HttpError(400, "Tiết kết thúc phải trong khoảng 1–15.");
        const slots = await db.from("course_schedules").select("start_period, periods, course_id, room_id, courses!inner(lecturer_id, semester)")
          .eq("weekday", input.weekday);
        check(slots.error);
        const course = await db.from("courses").select("semester, lecturer_id").eq("id",input.courseId).single();
        check(course.error);
        const conflict = slots.data?.some((s: any) => s.courses.semester === course.data?.semester &&
          (s.course_id === input.courseId || s.room_id === input.roomId || s.courses.lecturer_id === course.data?.lecturer_id)
          && s.start_period < input.start + input.periods && input.start < s.start_period + s.periods);
        if (conflict) throw new HttpError(409, "Trùng lịch lớp, phòng hoặc giảng viên trong học kỳ.");
        check((await db.from("course_schedules").insert({ course_id: input.courseId, room_id: input.roomId,
          weekday: input.weekday, start_period: input.start, periods: input.periods })).error);
        return ok("Đã thêm lịch học.");
      }
      case "exam":
        if (Date.parse(input.examAt) <= Date.now()) throw new HttpError(400, "Hãy chọn thời gian thi sắp tới.");
        check((await db.from("exams").insert({ course_id: input.courseId, exam_at: input.examAt, room: input.room, form: input.form })).error);
        return ok("Đã thêm lịch thi.");
      case "removeSchedule":
      case "removeExam": {
        const result = await db.from(input.action === "removeExam" ? "exams" : "course_schedules")
          .delete().eq("course_id", input.courseId).eq("id", input.itemId).select("id").maybeSingle();
        check(result.error);
        if (!result.data) throw new HttpError(404, "Không tìm thấy lịch này trong lớp.");
        return ok("Đã gỡ lịch.");
      }
      case "assignment":
        if (Date.parse(input.dueAt) <= Date.now()) throw new HttpError(400, "Hạn nộp phải ở tương lai.");
        check((await db.from("assignments").insert({ course_id: input.courseId, author_id: actor.id,
          title: input.title, instructions: input.instructions, due_at: input.dueAt })).error);
        return ok("Đã giao bài cho lớp.");
      case "lecturer":
      case "student":
      case "enroll": {
        let studentId: string;
        const existing = input.action === "lecturer" ? null :
          await db.from("profiles").select("id, email, role").eq("student_code",input.studentCode).maybeSingle();
        if (existing?.error) throw existing.error;
        if (input.action === "enroll") {
          if (existing?.data?.role !== "student" || existing.data.email?.toLowerCase() !== input.email)
            throw new HttpError(404, "Không tìm thấy sinh viên khớp mã và email.");
          studentId = existing.data.id;
        } else {
          if (existing?.data) throw new HttpError(409, "Mã sinh viên đã có. Hãy chọn thêm sinh viên đã có tài khoản.");
          const { data, error } = await db.auth.admin.createUser({
            email: input.email, password: input.temporaryPassword, email_confirm: true,
          });
          if (error || !data.user) throw new HttpError(409, "Không thể cấp tài khoản. Kiểm tra email đã dùng và độ mạnh mật khẩu.");
          studentId = data.user.id;
          const profile = await db.from("profiles").insert({
            id: studentId, role: input.action, full_name: input.name, email: input.email, must_change_password: true,
            ...(input.action === "student" ? { student_code: input.studentCode, class_name: input.className, date_of_birth:input.birthday, faculty:input.faculty || null, phone:input.phone || null } : {}),
          });
          if (profile.error) {
            // Only compensate the Auth identity created by this request, never an existing account.
            const cleanup = await db.auth.admin.deleteUser(studentId);
            throw new HttpError(409, cleanup.error ? "Đã tạo đăng nhập nhưng lỗi hồ sơ. Liên hệ quản trị để kiểm tra." : "Không lưu được hồ sơ. Hãy kiểm tra mã và thử lại.");
          }
          if (input.action === "lecturer") return ok("Đã tạo giảng viên. Hãy bàn giao riêng email và mật khẩu tạm.");
        }
        const enrollment = await db.rpc("add_to_course", { p_course: input.courseId, p_student: studentId, p_actor: actor.id });
        if (enrollment.error || enrollment.data !== "added") {
          if (enrollment.data === "exists") return ok("Sinh viên đã có trong lớp.");
          const reason = enrollment.data === "full" ? "Lớp đã đầy." : "Không thể thêm vào lớp.";
          throw new HttpError(409, input.action === "student" ? "Đã tạo tài khoản. " + reason + " Hãy thêm lại bằng mã và email." : reason);
        }
        return ok(input.action === "student" ? "Đã cấp tài khoản và thêm vào lớp. Hãy bàn giao riêng email và mật khẩu tạm." : "Đã thêm sinh viên vào lớp.");
      }
    }
  } catch (error) { return createErrorResponse(error); }
}
