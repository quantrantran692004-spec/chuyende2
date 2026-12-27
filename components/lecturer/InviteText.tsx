import { CopyButton } from "@/components/common/CopyButton";

/** Cách sinh viên tự xin vào lớp, kèm nút chép để gửi vào nhóm. */
export function InviteText({ code, semester }: { code: string; semester: string }) {
  return <>Sinh viên cũng tự xin vào được: mục <strong>Lớp của tôi</strong>, nhập mã <strong>{code}</strong> và học kỳ <strong>{semester}</strong>.{" "}
    <CopyButton label="Chép lời mời" value={`Vào lớp ${code}: đăng nhập, mở "Lớp của tôi", nhập mã lớp ${code} và học kỳ ${semester}.`} /></>;
}
