import { redirect } from "next/navigation";
import { requireUserForPage } from "@/lib/auth/current-user";
import { portalHome } from "@/lib/common/portal-navigation";

/** Trợ lý giờ là nút robot trên mọi trang; đường dẫn cũ mở sẵn khung đó. */
export default async function OldAssistantPage() {
  const user = await requireUserForPage();
  redirect(portalHome(user.role) + "#tro-ly");
}
