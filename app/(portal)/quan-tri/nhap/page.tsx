import {ImportList} from "@/components/common/ImportList";
import {Card,PageTitle} from "@/components/common/PageParts";
import {requireUserForPage} from "@/lib/auth/current-user";
export default async function Page({searchParams}:{searchParams:Promise<{loai?:string}>}){
 const user=await requireUserForPage(["admin"]);
 const {loai}=await searchParams;
 return <><PageTitle title="Nhập danh sách từ Excel"/>
 <div className="grid gap-6 lg:grid-cols-3 items-start"><Card className="lg:col-span-2" title="Tải mẫu, điền, rồi chọn tệp"><ImportList key={loai} owner={user.id} initial={loai}/></Card>
 <Card title="Thứ tự khi bắt đầu học kỳ"><ol className="list-decimal pl-4 space-y-4 text-sm"><li>Tạo tài khoản giảng viên. Để trống cột mật khẩu nếu muốn tạo tự động rồi tải danh sách về trước khi nhập.</li><li>Tạo lớp bằng email giảng viên phụ trách.</li><li>Tạo tài khoản sinh viên mới.</li><li>Xếp sinh viên vào lớp bằng mã ĐTC và email. Mỗi lần xếp lớp dùng một dòng.</li></ol></Card></div></>
}
