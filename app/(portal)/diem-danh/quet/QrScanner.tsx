"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { getDeviceFingerprint } from "@/lib/attendance/device-fingerprint";

/** Nội dung đọc được từ mã QR: s = mã buổi, n = số khung thời gian, sig = chữ ký. */
type ScannedCode = { s: string; n: number; sig: string };
type ScanResult = { result: string; message: string; reasons?: string[]; scannedAt?: string };
type ScreenState = "idle" | "opening" | "preview" | "checking" | "scanning" | "sending" | "done";

/** Đọc đường link trong mã QR. Không đúng định dạng thì trả về null. */
function readCodeFromLink(qrText: string): ScannedCode | null {
  try {
    const link = new URL(qrText);
    if (link.origin !== window.location.origin || link.pathname !== "/diem-danh/quet") return null;
    const sessionId = link.searchParams.get("s");
    const timeSlotNumber = link.searchParams.get("n");
    const signature = link.searchParams.get("sig");
    if (sessionId && timeSlotNumber && signature) return { s: sessionId, n: Number(timeSlotNumber), sig: signature };
  } catch {
    // Không phải đường link
  }
  return null;
}

/** Xin vị trí GPS hiện tại. Người dùng từ chối hoặc quá 8 giây thì trả về null. */
function getCurrentPosition(): Promise<GeolocationPosition | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 });
  });
}

export type GuestInfo = {name:string; email:string; studentCode:string; className:string};
export function QrScanner({ fromLink, guest }: { fromLink: boolean; guest?:GuestInfo }) {
  const [step, setStep] = useState<ScreenState>("idle");
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [cameraError, setCameraError] = useState("");
  const [laptop,setLaptop]=useState(false);
  const [webcams,setWebcams]=useState<MediaDeviceInfo[]>([]);
  const [cameraId,setCameraId]=useState("");
  const chooseFile=useRef<HTMLInputElement>(null);
  const decodeFile=useRef<((file:File)=>Promise<void>) | null>(null);
  const [reading,setReading]=useState(false);
  const [seconds, setSeconds] = useState(0);
  const [invalidQr, setInvalidQr] = useState(false);
  const preview = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const scanner = useRef<import("html5-qrcode").Html5Qrcode | null>(null);
  const generation = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const abort = useRef<AbortController | null>(null);

  const stopVideo = useCallback(() => {
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    if (preview.current) preview.current.srcObject = null;
  }, []);

  const stopReader = useCallback(async () => {
    clearInterval(timer.current);
    decodeFile.current=null;
    const active = scanner.current;
    scanner.current = null;
    try {
      if (active?.isScanning) await active.stop();
      active?.clear();
    } catch { /* Đã tắt camera. */ }
  }, []);

  const cancel = useCallback((message = "") => {
    generation.current++;
    abort.current?.abort();
    stopVideo();
    void stopReader();
    setStep("idle");
    setCameraError(message);
  }, [stopReader, stopVideo]);

  useEffect(() => {
    const onHide = () => cancel();
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      generation.current++;
      abort.current?.abort();
      stopVideo();
      void stopReader();
    };
  }, [cancel, stopVideo, stopReader]);

  async function startCamera(useLaptop:boolean, preferred?:string) {
    clearInterval(timer.current);
    stopVideo();
    setLaptop(useLaptop);
    setReading(false);
    const run = ++generation.current;
    setCameraError("");
    setInvalidQr(false);
    setScanResult(null);
    setStep("opening");
    try {
      const camera = await navigator.mediaDevices.getUserMedia({
        video: {...(preferred ? {deviceId:{exact:preferred}} : useLaptop ? {} : {facingMode:{ideal:"user"}}), width: {ideal: 640}, height: {ideal: 480}},
        audio: false,
      });
      if (run !== generation.current || !preview.current) {
        camera.getTracks().forEach(track => track.stop());
        return;
      }
      stream.current = camera;
      preview.current.srcObject = camera;
      await preview.current.play();
      if (run !== generation.current) return;
      setCameraId(camera.getVideoTracks()[0]?.getSettings?.().deviceId || "");
      setWebcams([]);
      if(useLaptop && navigator.mediaDevices.enumerateDevices){
        void navigator.mediaDevices.enumerateDevices().then(devices=>{
          if(run===generation.current) setWebcams(devices.filter(device=>device.kind==="videoinput" && device.deviceId));
        }).catch(()=>{ /* Dùng webcam mặc định nếu không liệt kê được. */ });
      }
      setStep("preview");
      timer.current = window.setInterval(() => cancel("Camera đã tắt sau hai phút. Hãy bắt đầu lại."),120000);
    } catch (error) {
      if (run !== generation.current) return;
      cancel(error instanceof DOMException && error.name === "NotAllowedError"
        ? "Bạn chưa cho phép dùng camera. Hãy cấp quyền trong cài đặt trang rồi thử lại hoặc báo giảng viên."
        : error instanceof DOMException && error.name==="NotFoundError"
        ? "Không tìm thấy camera. Hãy kiểm tra webcam tích hợp hoặc cắm webcam USB."
        : "Không mở được camera. Hãy dùng HTTPS, đóng ứng dụng đang dùng camera hoặc báo giảng viên.");
    }
  }

  useEffect(()=>{
    if(step!=="scanning" || !laptop) return;
    function paste(event:ClipboardEvent) {
      const file=event.clipboardData?.files[0];
      if(file){
        event.preventDefault();
        void decodeFile.current?.(file);
      }
    }
    window.addEventListener("paste",paste);
    return ()=>window.removeEventListener("paste",paste);
  },[step,laptop]);

  async function capture() {
    const video = preview.current;
    if (!video || !stream.current) return;
    const size = Math.min(video.videoWidth,video.videoHeight);
    if (!size || video.readyState < 2) {
      setCameraError("Đang chờ hình ảnh từ camera. Hãy thử chụp lại.");
      return;
    }
    const run = generation.current;
    const controller = new AbortController();
    abort.current = controller;
    clearInterval(timer.current);
    setCameraError("");
    setStep("checking");
    let switching = false;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 320;
      const context = canvas.getContext("2d");
      if (!context) return cancel("Thiết bị không hỗ trợ chụp ảnh. Hãy báo giảng viên.");
      context.drawImage(video,(video.videoWidth-size)/2,(video.videoHeight-size)/2,size,size,0,0,320,320);
      stopVideo();
      const position = getCurrentPosition();
      const library = import("html5-qrcode").catch(()=>null);
      const deviceFingerprint = await getDeviceFingerprint();
      let photo=canvas.toDataURL("image/jpeg",0.82);
      if (!guest) {
        const receipt = await fetch("/api/attendance/capture", {
          method: "POST", headers: {"content-type":"application/json"}, signal:controller.signal,
          body: JSON.stringify({deviceFingerprint, photo}),
        });
        if (generation.current !== run) return;
        const proof = await receipt.json();
        if (generation.current !== run) return;
        if (!receipt.ok || !proof.photo) return cancel(proof.message || "Không nhận được ảnh. Hãy chụp lại.");
        photo=proof.photo;
      }
      const deadline = Date.now() + 115000;
      setSeconds(115);
      timer.current = window.setInterval(() => {
        const remaining = Math.ceil((deadline-Date.now()) / 1000);
        if (remaining <= 0) cancel("Ảnh đã hết hạn. Hãy chụp lại trước khi quét.");
        else setSeconds(remaining);
      }, 1000);
      switching = true;
      const [module, gps] = await Promise.all([library, position]);
      if(!module) throw new Error("QR");
      const {Html5Qrcode}=module;
      if (generation.current !== run) return;
      setStep("scanning");
      // Chờ vùng quét hiển thị để thư viện đo đúng chiều rộng trên điện thoại.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (generation.current !== run) return;
      const reader = new Html5Qrcode("qr-reader");
      scanner.current = reader;
      let submitted = false;
      const send = async (value:string) => {
        if (submitted || generation.current !== run) return;
        const code = readCodeFromLink(value);
        if (!code) { setInvalidQr(true); return; }
        submitted = true;
        setStep("sending");
        if(!laptop) void stopReader();
        try {
          const current = gps && Date.now() - gps.timestamp > 30000 ? await getCurrentPosition() : gps;
          if(generation.current!==run)return;
          const response = await fetch(guest?"/api/attendance/guest":"/api/attendance/scan", {
            method:"POST", headers:{"content-type":"application/json"}, signal:controller.signal,
            body: JSON.stringify({...guest,...code, deviceFingerprint, photo, qrSource:laptop?"image":"camera",
              latitude: current?.coords.latitude ?? null, longitude:current?.coords.longitude ?? null,
              gpsAccuracyMeters:current?.coords.accuracy ?? null}),
          });
          const body = await response.json();
          if (generation.current !== run) return;
          if(laptop && !response.ok && body.refreshQr && Date.now()<deadline) {
            submitted=false;
            setCameraError("QR đã đổi hoặc không hợp lệ. Hãy chọn hoặc dán ảnh mã mới, không cần chụp lại chân dung.");
            setStep("scanning");
            return;
          }
          if(laptop) void stopReader();
          setScanResult({...body, result:body.result ?? "rejected", message:body.message || "Không thể ghi nhận lượt quét."});
          setStep("done");
        } catch {
          if (generation.current === run) cancel("Mất kết nối. Hãy hỏi giảng viên trước khi quét lại.");
        }
      };
      if(laptop) {
        let busy=false;
        decodeFile.current=async file=>{
          if(busy || submitted || run!==generation.current)return;
          setCameraError("");
          setInvalidQr(false);
          if(!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size>8*1024*1024) {
            setCameraError("Chọn ảnh PNG, JPG hoặc WebP tối đa 8 MB.");
            return;
          }
          busy=true;
          setReading(true);
          try {
            const value=await reader.scanFile(file,false);
            if(run===generation.current) await send(value);
          }catch{
            if(run===generation.current)setCameraError("Không đọc được mã QR. Cắt ảnh sát một mã, giữ đủ viền trắng rồi thử lại.");
          }finally{
            busy=false;
            if(run===generation.current)setReading(false);
          }
        };
        return;
      }
      await reader.start({facingMode:"environment"}, {fps:10}, send, () => {});
      if (generation.current !== run && reader.isScanning) await reader.stop();
    } catch {
      if (generation.current === run) cancel(switching
        ? "Không bật được camera quét QR. Hãy đóng ứng dụng camera khác rồi thử lại hoặc báo giảng viên."
        : "Không gửi được ảnh. Kiểm tra kết nối rồi thử lại.");
    }
  }

  // Màu và tiêu đề hộp kết quả
  const resultColorClasses =
    scanResult?.result === "present"
      ? "border-emerald-300 bg-emerald-50 text-emerald-800"
      : scanResult?.result === "suspect"
        ? "border-amber-300 bg-amber-50 text-amber-800"
        : "border-rose-300 bg-rose-50 text-rose-800";
  const resultTitle =
    scanResult?.result === "present" ? "Có mặt" : scanResult?.result === "suspect" ? "Đã ghi nhận, chờ giảng viên duyệt" : scanResult?.result === "excused" ? "Nghỉ có phép" : scanResult?.result === "absent" ? "Vắng" : "Không điểm danh được";

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="card overflow-hidden">
        <div className="px-5 pt-5 pb-3">
          <p className="text-xs font-semibold text-ictu">
            {step === "done" ? "KẾT QUẢ" : ["scanning","sending"].includes(step) ? "BƯỚC 2 / 2" : "BƯỚC 1 / 2"}
          </p>
          <h2 className="mt-1 font-bold text-lg">{step === "done" ? resultTitle : ["scanning","sending"].includes(step) ? (laptop?"Tải ảnh QR lên":"Quét mã trên màn chiếu") : "Chụp ảnh tại lớp"}</h2>
        </div>
        <video muted autoPlay playsInline aria-label="Xem trước camera" ref={preview}
          className={step === "preview" || step === "opening" ? "block aspect-square w-full -scale-x-100 object-cover bg-slate-100" : "hidden"} />
        <div id="qr-reader" className={step === "scanning" ? "w-full" : "hidden"} />
        <div className="flex flex-col gap-3 px-5 pb-5 text-sm text-slate-600" aria-live="polite">
          {step === "idle" && <>
            <p>Chụp chân dung trực tiếp. Sau đó dùng camera điện thoại quét QR hoặc tải ảnh QR lên từ laptop.</p>
            {fromLink && <p className="font-medium text-ictu">Bạn đã mở liên kết QR. Hãy chụp ảnh rồi quét lại mã đang chiếu để xác nhận.</p>}
            <p>Trang sẽ xin vị trí khi bạn chụp ảnh. Ảnh được lưu cùng lượt điểm danh đã ghi nhận để giảng viên phụ trách và quản trị viên đối chiếu.</p>
            <button className="btn-primary" onClick={()=>startCamera(false)}>Mở camera điện thoại</button>
            <button className="btn-outline" onClick={()=>startCamera(true)}>Mở webcam laptop</button>
          </>}
          {step === "opening" && <p>Đang mở camera…</p>}
          {step === "preview" && <>
            {laptop && webcams.length>1 && <label className="label mt-3">Chọn webcam
              <select className="input mt-1" value={cameraId} onChange={e=>startCamera(true,e.target.value)}>
                {webcams.map((device,i)=><option key={device.deviceId} value={device.deviceId}>{device.label || "Webcam "+(i+1)}</option>)}
              </select></label>}
            <p className="pt-3">Nhìn thẳng vào camera, giữ mặt ở giữa khung và chọn nơi đủ sáng.</p>
            <button className="btn-primary" onClick={capture}>{laptop?"Chụp chân dung và chọn ảnh QR":"Chụp ảnh và quét QR"}</button>
          </>}
          {step === "checking" && <p>Đang kiểm tra ảnh và lấy vị trí…</p>}
          {step === "scanning" && <>
            {laptop ? <>
              <p>Webcam đã tắt. Chọn ảnh mã QR hiện tại hoặc dán ảnh chụp màn hình bằng <strong>Ctrl + V</strong> hay <strong>⌘ + V</strong>.</p>
              <input hidden ref={chooseFile} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Ảnh QR" onChange={e=>{
                const file=e.currentTarget.files?.[0];
                e.currentTarget.value="";
                if(file)void decodeFile.current?.(file);
              }}/>
              <button className="btn-primary" disabled={reading} onClick={()=>chooseFile.current?.click()}>{reading?"Đang đọc ảnh…":"Chọn ảnh QR trên máy"}</button>
              <p>PNG, JPG, WebP · Tối đa 8 MB. Ảnh QR được đọc trên máy. Chọn ảnh hợp lệ sẽ tự gửi yêu cầu cho giảng viên duyệt.</p>
              <p>Chân dung còn hiệu lực {seconds} giây. QR có thời hạn riêng.</p>
            </> : <p className="pt-3">Giữ mã QR trong khung hình. Còn {seconds} giây.</p>}
            {invalidQr && <p>Mã này không thuộc trang điểm danh đang mở. Hãy kiểm tra lại địa chỉ web.</p>}
          </>}
          {step === "sending" && <p>Đang gửi điểm danh…</p>}
          {step === "done" && <button className="btn-outline" onClick={() => {setScanResult(null); cancel();}}>Bắt đầu lại</button>}
          {["opening","preview","checking","scanning"].includes(step) && <button className="btn-outline" onClick={() => cancel()}>{laptop && step==="scanning"?"Hủy điểm danh":"Hủy và tắt camera"}</button>}
        </div>
      </div>
      {cameraError && <p role="alert" className="rounded-md bg-rose-50 p-3 text-sm text-rose-700">{cameraError}</p>}
      {/* Hộp kết quả điểm danh */}
      {scanResult ? (
        <div role="status" className={`rounded-lg border p-4 ${resultColorClasses}`}>
          <div className="text-sm">{scanResult.message}</div>
          {scanResult.reasons?.length ? (
            <ul className="mt-2 list-disc pl-5 text-sm">
              {scanResult.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          ) : null}
          {scanResult.scannedAt ? <div className="mt-2 text-xs opacity-80">Lúc {new Date(scanResult.scannedAt).toLocaleTimeString("vi-VN")}</div> : null}
        </div>
      ) : null}

      <div className="rounded-md bg-white p-3 text-xs text-slate-500 ring-1 ring-slate-200">
        Nếu không dùng được camera, hãy báo giảng viên để xác nhận tại lớp. {!guest && <>Chưa gắn máy?{" "}
        <Link href="/ca-nhan/thiet-bi" className="text-ictu underline">
          Gắn thiết bị
        </Link>
        .</>}
      </div>
    </div>
  );
}
