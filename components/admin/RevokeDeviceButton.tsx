/**
 * File: components/admin/RevokeDeviceButton.tsx
 * Mục đích: nút "Gỡ" một thiết bị của sinh viên.
 */
"use client";

import { useRouter } from "next/navigation";

export function RevokeDeviceButton({ deviceId }: { deviceId: string }) {
  const router = useRouter();

  async function revokeDevice() {
    if (!confirm("Gỡ thiết bị này? Sinh viên sẽ phải gắn lại máy.")) return;
    await fetch(`/api/admin/devices/${deviceId}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <button type="button" className="btn-outline" onClick={revokeDevice}>
      Gỡ máy này
    </button>
  );
}
