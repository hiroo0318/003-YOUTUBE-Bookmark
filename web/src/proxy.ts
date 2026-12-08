import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// 요청마다 Supabase 세션을 갱신하고, 로그인하지 않은 사용자는 로그인 화면으로 보낸다.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    },
  );

  const t0 = performance.now();
  const { data } = await supabase.auth.getClaims();
  const claimsMs = Math.round(performance.now() - t0);
  const path = request.nextUrl.pathname;
  // /api/cron은 로그인 대신 CRON_SECRET으로 보호한다. /api/health는 서버 깨우기용(내용 없음).
  const isPublic = path === "/login" || path.startsWith("/auth/") || path.startsWith("/api/cron/") || path === "/api/health" || path === "/api/perf";
  // 임시 측정(2026-12-08): 로그인 확인(세션 갱신 포함)에 걸린 시간
  if (!path.startsWith("/_next") && !path.startsWith("/api/")) console.log(`[timing] proxy ${path} getClaims=${claimsMs}ms`);

  if (!data?.claims && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
