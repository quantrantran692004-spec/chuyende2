"use client";
/** Ảnh hồ sơ đặt cạnh ảnh chụp lúc quét để so mặt ngay trong bảng; bấm vào thì phóng to cả hai. */
import { useRef, useState } from "react";

function Shot({ src, label, name, onOpen }: { src?: string; label: string; name: string; onOpen?: () => void }) {
  const [missing, setMissing] = useState(!src);
  const picture = missing ? <span className="no-shot">Chưa có ảnh</span>
    : <img loading="lazy" src={src} alt={`${label} của ${name}`} width={280} height={280} onError={() => setMissing(true)} />;
  return <figure>
    {onOpen && !missing ? <button type="button" onClick={onOpen} aria-label={`Phóng to ảnh của ${name}`}>{picture}</button> : picture}
    <figcaption>{label}</figcaption>
  </figure>;
}

export function PhotoPair({ name, scan, studentId }: { name: string; /** Địa chỉ ảnh chụp lúc quét. */ scan: string; /** Không có thì chưa có hồ sơ để so. */ studentId?: string | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const show = () => { setOpen(true); dialog.current?.showModal(); };
  const shots = (onOpen?: () => void) => <>
    <Shot src={studentId ? "/api/profile-photo?id=" + studentId : undefined} label="Ảnh hồ sơ" name={name} onOpen={onOpen} />
    <Shot src={scan} label="Ảnh khi quét" name={name} onOpen={onOpen} />
  </>;
  return <>
    <div className="photo-pair">{shots(show)}</div>
    <dialog ref={dialog} className="ask photo-zoom" aria-label={"Ảnh của " + name} onClose={() => setOpen(false)} onClick={event => { if (event.target === dialog.current) dialog.current?.close(); }}>
      {open && <><h2>{name}</h2><div className="photo-pair">{shots()}</div>
        <button type="button" className="btn-outline" onClick={() => dialog.current?.close()}>Đóng</button></>}
    </dialog>
  </>;
}
