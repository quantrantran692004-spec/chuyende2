/**
 * File: app/(portal)/tai-chinh/hoc-phi/page.tsx
 * Trang: /tai-chinh/hoc-phi
 * Mục đích: sinh viên xem học phí phải nộp, đã nộp và còn nợ theo từng học kỳ (chỉ xem, không thanh toán).
 */
import { Card, EmptyMessage, PageTitle } from "@/components/common/PageParts";
import { requireUserForPage } from "@/lib/auth/current-user";
import { formatDate, formatMoney } from "@/lib/common/format-display";
import { createServerSupabaseClient } from "@/lib/supabase/server-client";

export default async function TuitionPage() {
  const currentUser = await requireUserForPage(["student"]);
  const supabase = await createServerSupabaseClient();
  const { data: tuitionRows } = await supabase.from("tuition").select("*").eq("student_id", currentUser.id).order("semester", { ascending: false });

  const totalOwed = (tuitionRows ?? []).reduce((sum, tuition) => sum + (tuition.amount_due - tuition.amount_paid), 0);

  return (
    <>
      <PageTitle title="Học phí" breadcrumb="Tài chính" />
      <div className={`mb-6 rounded-lg p-4 ${totalOwed > 0 ? "bg-rose-50 text-rose-800 ring-1 ring-rose-200" : "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"}`}>
        <div className="text-sm">Tổng còn phải nộp</div>
        <div className="text-2xl font-bold">{formatMoney(totalOwed)}</div>
      </div>

      <Card title="Công nợ theo học kỳ">
        {tuitionRows?.length ? (
          <table className="table">
            <thead>
              <tr>
                <th>Học kỳ</th>
                <th>Phải nộp</th>
                <th>Đã nộp</th>
                <th>Còn nợ</th>
                <th>Hạn nộp</th>
              </tr>
            </thead>
            <tbody>
              {tuitionRows.map((tuition) => {
                const amountOwed = tuition.amount_due - tuition.amount_paid;
                return (
                  <tr key={tuition.id}>
                    <td>{tuition.semester}</td>
                    <td>{formatMoney(tuition.amount_due)}</td>
                    <td>{formatMoney(tuition.amount_paid)}</td>
                    <td className={amountOwed > 0 ? "font-semibold text-ictu-red" : ""}>{formatMoney(amountOwed)}</td>
                    <td>{formatDate(tuition.due_date)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <EmptyMessage>Chưa có dữ liệu học phí</EmptyMessage>
        )}
        <p className="mt-3 text-xs text-slate-500">Bản demo chỉ hiển thị dữ liệu mẫu, không có chức năng thanh toán.</p>
      </Card>
    </>
  );
}
