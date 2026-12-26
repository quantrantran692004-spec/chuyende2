import Image from "next/image";

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth-shell">
      <section className="auth-cover">
        <div className="auth-school">
          <Image src="/logo-ictu.png" alt="ICTU" width={58} height={58} priority />
          <div>Đại học Thái Nguyên<strong>Trường Đại học Công nghệ Thông tin và Truyền thông</strong></div>
        </div>
        <div className="auth-art" aria-hidden="true">
          <svg viewBox="0 0 256 256" fill="none" width="236" height="236">
            <g stroke="currentColor" strokeWidth="5" strokeLinecap="round">
              <path d="M14 58V30Q14 14 30 14H58M198 14H226Q242 14 242 30V58M242 198V226Q242 242 226 242H198M58 242H30Q14 242 14 226V198" />
            </g>
            <g fill="currentColor" fillRule="evenodd">
              <path d="M44 44h72v72H44zm12 12v48h48V56zm12 12h24v24H68zM140 44h72v72h-72zm12 12v48h48V56zm12 12h24v24h-24zM44 140h72v72H44zm12 12v48h48v-48zm12 12h24v24H68z" />
              <path d="M140 140h24v12h-12v12h-12zM176 140h36v24h-12v-12h-24zM140 176h12v24h12v12h-24zM200 176h12v36h-36v-12h24z"/>
              <path d="M158 177l13 13 23-25-7-7-16 17-6-6z" />
            </g>
            <path d="M4 128h248" stroke="var(--scan)" strokeWidth="3" strokeLinecap="round" />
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
