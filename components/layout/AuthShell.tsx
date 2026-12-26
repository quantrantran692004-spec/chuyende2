import Image from "next/image";
import campus from "@/public/anh-truong.jpg";

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth-shell">
      <section className="auth-cover">
        {/* Ảnh trường phủ kín nửa trái; lớp xanh đậm ở trên và dưới để chữ đọc rõ. */}
        <Image className="auth-photo" src={campus} alt="Khuôn viên trường, toà C5 và Hội trường đa năng bên hồ" fill placeholder="blur" priority sizes="(max-width: 60rem) 100vw, 50vw" />
        <div className="auth-school">
          <Image src="/logo-ictu.png" alt="ICTU" width={58} height={58} priority />
          <div>Đại học Thái Nguyên<strong>Trường Đại học Công nghệ Thông tin và Truyền thông</strong></div>
        </div>
        <div className="cover-title"><strong>Điểm danh QR</strong><p>Lịch học, bài tập và chuyên cần của từng lớp.</p></div>
      </section>
      <section className="auth-side">
        <div className="auth-form">{children}</div>
        <p className="auth-caption">Bản demo đồ án sinh viên, không phải hệ thống chính thức của trường.</p>
      </section>
    </main>
  );
}
