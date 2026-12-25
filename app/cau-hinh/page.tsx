import Link from "next/link";

export default function ConfigurationPage() {
  return (
    <main className="mx-auto max-w-xl space-y-4 p-6 sm:py-16">
      <h1 className="text-2xl font-bold text-ictu-dark">Cấu hình kết nối Supabase</h1>
      <p className="text-slate-700">Ứng dụng cần kết nối cơ sở dữ liệu và đăng nhập trước khi sử dụng.</p>
      <ol className="list-decimal space-y-2 pl-5 text-slate-700">
        <li>Sao chép <code>.env.example</code> thành <code>.env.local</code>.</li>
        <li>Điền URL, khóa công khai và khóa máy chủ của dự án Supabase vào tệp đó.</li>
        <li>Áp dụng migration trong thư mục <code>supabase/migrations</code>, rồi khởi động lại ứng dụng.</li>
      </ol>
      <p className="text-sm text-slate-600">Giữ khóa máy chủ trong biến môi trường và không đưa lên Git.</p>
      <Link href="/" className="btn-outline inline-block">Thử lại</Link>
    </main>
  );
}
