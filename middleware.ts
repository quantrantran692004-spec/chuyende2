import { sessionCookie } from "@/lib/supabase/session-cookie";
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
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, sessionCookie(options)));
      },
    },
  });

  const path = request.nextUrl.pathname;
  const isPublicPath = path === "/diem-danh-khach" || PUBLIC_PATH_PREFIXES.some((prefix) => path.startsWith(prefix));

  // Kiểm tra chữ ký phiên tại chỗ (tự làm mới khi hết hạn), không gọi Supabase Auth ở mỗi lần bấm.
  const { data: authData } = await supabase.auth.getClaims();
  const signedIn = !!authData?.claims;
  if (!signedIn && !isPublicPath) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/dang-nhap";
    loginUrl.search = "";
    // Đăng nhập mới bắt đầu ở trang chính. QR chỉ giữ ý định quét, không mang theo mã cũ.
    if (path === "/diem-danh/quet") loginUrl.searchParams.set("scan","1");
    const redirect = NextResponse.redirect(loginUrl);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    redirect.headers.set("Cache-Control","private, no-store");
    return redirect;
  }

  // Chuyển cookie cũ sang cookie phiên khi mở trang, không ghi đè phiên vừa làm mới.
  if (signedIn && request.headers.get("sec-fetch-dest")==="document" && !response.cookies.getAll().length) {
    const key = "sb-" + new URL(SUPABASE_URL).hostname.split(".")[0] + "-auth-token";
    for (const {name,value} of request.cookies.getAll()) {
      if (name===key || name.startsWith(key+".")) {
        response.cookies.set(name,value,{path:"/",sameSite:"lax",secure:request.nextUrl.protocol==="https:"});
      }
    }
  }
  if (path === "/dang-nhap" || !isPublicPath || signedIn) response.headers.set("Cache-Control","private, no-store");
  return response;
}

// Không chạy middleware cho file tĩnh (ảnh, css, js đã build)
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|logo-ictu.png).*)"],
};
