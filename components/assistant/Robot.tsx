/** Hình robot của trợ lý: nét phẳng, tô theo màu chữ của chỗ đặt nó; `face` là màu mắt và miệng. */
export function Robot({ size = 34, face = "var(--navy)" }: { size?: number; face?: string }) {
  return <svg width={size} height={size} viewBox="0 0 48 48" fill="currentColor" aria-hidden="true">
    <circle cx="24" cy="5.5" r="3.5" />
    <rect x="22.5" y="7" width="3" height="7" />
    <rect x="2.5" y="21" width="5" height="12" rx="2.5" />
    <rect x="40.5" y="21" width="5" height="12" rx="2.5" />
    <rect x="9" y="13" width="30" height="27" rx="9" />
    <g fill={face}><circle cx="18" cy="24.5" r="3.2" /><circle cx="30" cy="24.5" r="3.2" /></g>
    <path d="M18 32.5c3.6 2.8 8.4 2.8 12 0" fill="none" stroke={face} strokeWidth="2.6" strokeLinecap="round" />
  </svg>;
}
