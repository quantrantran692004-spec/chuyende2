import Image from "next/image";
import campus from "@/public/anh-truong.jpg";

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth-shell">
      <section className="auth-cover">
        <div className="auth-school">
          <Image src="/logo-ictu.png" alt="ICTU" width={58} height={58} priority />
          <div>Đại học Thái Nguyên<strong>Trường Đại học Công nghệ Thông tin và Truyền thông</strong></div>
        </div>
        {/* Ảnh trường đặt trong khung ngắm máy quét: cùng ngôn ngữ với mã QR của ứng dụng. */}
        <div className="auth-photo">
          <Image src={campus} alt="Khuôn viên Trường Đại học Công nghệ Thông tin và Truyền thông" placeholder="blur" priority sizes="(max-width: 48rem) 100vw, 45vw" />
          <svg className="auth-mark" viewBox="0 0 184 184" aria-hidden="true">
            <path fill="currentColor" fillRule="evenodd" d="M8 8h72v72H8zm12 12v48h48V20zm12 12h24v24H32zM104 8h72v72h-72zm12 12v48h48V20zm12 12h24v24h-24zM8 104h72v72H8zm12 12v48h48v-48zm12 12h24v24H32zM104 104h24v12h-12v12h-12zM140 104h36v24h-12v-12h-24zM104 140h12v24h12v12h-24zM164 140h12v36h-36v-12h24zM122 141l13 13 23-25-7-7-16 17-6-6z" />
          </svg>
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
