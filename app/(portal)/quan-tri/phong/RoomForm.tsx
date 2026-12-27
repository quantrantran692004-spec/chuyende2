/**
 * File: app/(portal)/quan-tri/phong/RoomForm.tsx
 * Mục đích: form thêm/sửa phòng học. Trùng tên phòng thì cập nhật phòng cũ.
 * Quản trị ghi thẳng vào bảng rooms từ trình duyệt (RLS chỉ cho quản trị).
 * Giảng viên (addOnly) chỉ thêm được phòng mới, đi qua API của máy chủ.
 */
"use client";

import { isIpRange } from "@/lib/attendance/anti-cheat-checks";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser-client";

type RoomFormValues = { name: string; latitude: string; longitude: string; radiusMeters: string; ipRanges: string };

export function RoomForm({room,addOnly}:{addOnly?:boolean;room?:{id:string;name:string;lat:number;lng:number;radius_m:number;allowed_ip_cidrs:string[]}}) {
  const router = useRouter();
  const [formValues, setFormValues] = useState<RoomFormValues>(room?{name:room.name,latitude:String(room.lat),longitude:String(room.lng),radiusMeters:String(room.radius_m),ipRanges:room.allowed_ip_cidrs.join(", ")}:{ name: "", latitude: "", longitude: "", radiusMeters: "50", ipRanges: "" });
  const [resultMessage, setResultMessage] = useState<string | null>(null);

  /** Tạo hàm xử lý gõ phím cho từng ô nhập. */
  function updateField(fieldName: keyof RoomFormValues) {
    return (event: React.ChangeEvent<HTMLInputElement>) => setFormValues({ ...formValues, [fieldName]: event.target.value });
  }

  /** Điền toạ độ hiện tại của máy (quản trị đứng trong phòng rồi bấm). */
  function fillCurrentPosition() {
    navigator.geolocation?.getCurrentPosition((position) =>
      setFormValues((values) => ({ ...values, latitude: String(position.coords.latitude), longitude: String(position.coords.longitude) })),
    );
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const roomRow = {
      name: formValues.name.trim(),
      lat: Number(formValues.latitude),
      lng: Number(formValues.longitude),
      radius_m: Number(formValues.radiusMeters),
      allowed_ip_cidrs: formValues.ipRanges
        .split(",")
        .map((ipRange) => ipRange.trim())
        .filter(Boolean),
    };
    if (!roomRow.name || !formValues.latitude.trim() || !formValues.longitude.trim() ||
        !Number.isFinite(roomRow.lat) || Math.abs(roomRow.lat) > 90 ||
        !Number.isFinite(roomRow.lng) || Math.abs(roomRow.lng) > 180) {
      return setResultMessage("Tên hoặc tọa độ phòng không hợp lệ.");
    }
    if (!roomRow.allowed_ip_cidrs.every(isIpRange)) return setResultMessage("Hãy nhập IPv4 hoặc CIDR từ /1 đến /32.");
    if (addOnly) {
      try {
        const response = await fetch("/api/school", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
          action: "roomAdd", name: roomRow.name, lat: roomRow.lat, lng: roomRow.lng, radius: roomRow.radius_m, ipRanges: roomRow.allowed_ip_cidrs }) });
        setResultMessage((await response.json()).message);
        if (response.ok) router.refresh();
      } catch { setResultMessage("Lỗi kết nối. Hãy thử lại."); }
      return;
    }
    const db=createBrowserSupabaseClient();
    const { error } = await (room?db.from("rooms").update(roomRow).eq("id",room.id):db.from("rooms").insert(roomRow));
    setResultMessage(error ? "Không lưu được. Kiểm tra tên phòng có trùng không." : "Đã lưu phòng " + roomRow.name);
    if (!error) router.refresh();
  }

  return (
    <form className="space-y-3" onSubmit={handleSubmit}>
      <div>
        <label className="label">Tên phòng</label>
        <input className="input" value={formValues.name} onChange={updateField("name")} required placeholder="C1-301" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label">Vĩ độ</label>
          <input className="input" value={formValues.latitude} onChange={updateField("latitude")} required />
        </div>
        <div>
          <label className="label">Kinh độ</label>
          <input className="input" value={formValues.longitude} onChange={updateField("longitude")} required />
        </div>
      </div>
      <button type="button" className="text-xs text-ictu underline" onClick={fillCurrentPosition}>
        Lấy vị trí hiện tại của máy này
      </button>
      <div>
        <label className="label">Bán kính cho phép (m)</label>
        <input className="input" type="number" min={10} max={1000} value={formValues.radiusMeters} onChange={updateField("radiusMeters")} />
      </div>
      <div>
        <label className="label">Dải IP wifi (cách nhau dấu phẩy)</label>
        <input className="input" value={formValues.ipRanges} onChange={updateField("ipRanges")} placeholder="203.162.0.0/24" />
      </div>
      {resultMessage ? <p className="text-sm">{resultMessage}</p> : null}
      <button className="btn-primary w-full">Lưu phòng</button>
    </form>
  );
}
