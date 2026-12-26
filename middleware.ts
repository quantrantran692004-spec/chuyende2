// Mỗi lần mở tài liệu mới cần đăng nhập lại. Điều hướng Next.js vẫn xác thực bằng Supabase.
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_PUBLIC_KEY, SUPABASE_URL } from "@/lib/supabase/environment";

type CookieToSet = { name: string; value: string; options: CookieOptions };

/** Các đường dẫn không cần đăng nhập. */
const PUBLIC_PATH_PREFIXES = ["/dang-nhap", "/quen-mat-khau", "/auth/khoi-phuc", "/api", "/_next"];

export async function middleware(request: NextRequest) {
  if (!SUPABASE_URL || !SUPABASE_PUBLIC_KEY) {
    if (request.nextUrl.pathname === "/cau-hinh") return NextResponse.next();
    if (request.nextUrl.pathname.startsWith("/api/")) {
      return NextResponse.json({ message: "Chưa cấu hình kết nối Supabase" }, { status: 503 });
    }
    return NextResponse.redirect(new URL("/cau-hinh", request.url));
  }

  // Supabase may fall back to the configured site URL for a recovery link.
  if (request.nextUrl.pathname === "/" && request.nextUrl.searchParams.has("code")) {
    const callback = request.nextUrl.clone();
    callback.pathname = "/auth/khoi-phuc";
    return NextResponse.redirect(callback);
  }
  if (request.nextUrl.pathname === "/cau-hinh") {
    return NextResponse.redirect(new URL("/", request.url));
  }

  // Các API tự xác thực và làm mới phiên bằng server client của chúng.
  // Tránh thêm một lượt gọi Auth cho từng yêu cầu quét QR và cập nhật trực tiếp.
  if (request.nextUrl.pathname.startsWith("/api/")) return NextResponse.next();

  let response = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLIC_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet: CookieToSet[]) => {
        // Ghi cookie mới vào cả request (cho trang phía sau đọc) và response (gửi về trình duyệt)
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const path = request.nextUrl.pathname;
  const isPublicPath = PUBLIC_PATH_PREFIXES.some((prefix) => path.startsWith(prefix));

  const documentLoad = request.method === "GET" &&
    (request.headers.get("sec-fetch-dest") === "document" ||
      (request.headers.get("rsc") !== "1" && request.headers.get("accept")?.includes("text/html")));
  // Vé chuyển trang chỉ tránh kết thúc phiên khi mở màn chiếu hoặc vừa khôi phục.
  // Vẫn phải xác thực và kiểm tra quyền như mọi trang khác.
  const handoff = documentLoad && (
    (path === "/doi-mat-khau" && request.cookies.get("ictu-recovery")?.value === "1") ||
    (path.startsWith("/chieu/") && request.cookies.get("ictu-projector")?.value === path.slice(7))
  );

  function loginRedirect() {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/dang-nhap";
    loginUrl.search = "";
    loginUrl.searchParams.set("next", path + request.nextUrl.search); // đăng nhập xong quay lại đúng trang
    return NextResponse.redirect(loginUrl);
  }

  if (documentLoad && !handoff && (!isPublicPath || path === "/dang-nhap")) {
    const result = isPublicPath ? NextResponse.next() : loginRedirect();
    result.headers.set("Cache-Control","private, no-store");
    const key = "sb-" + new URL(SUPABASE_URL).hostname.split(".")[0] + "-auth-token";
    const session = request.cookies.getAll().filter(({name}) => name === key || name.startsWith(key + "."));
    if (session.length) {
      try {
        await supabase.auth.signOut({scope:"local"});
      } catch {
        // Vẫn xóa cookie của trình duyệt nếu máy chủ xác thực không phản hồi.
      }
      for (const {name} of session) result.cookies.delete(name);
    }
    return result;
  }

  const { data: authData } = await supabase.auth.getUser();
  if (!authData.user && !isPublicPath) return loginRedirect();
  if (handoff) {
    const name = path === "/doi-mat-khau" ? "ictu-recovery" : "ictu-projector";
    response.cookies.set(name, "", {path, maxAge:0});
  }
  if (!isPublicPath) response.headers.set("Cache-Control","private, no-store");
  return response;
}

// Không chạy middleware cho file tĩnh (ảnh, css, js đã build)
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logo-ictu.png).*)"],
};
