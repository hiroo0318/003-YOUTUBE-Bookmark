// 임시 측정(2026-12-08): 휴대폰에서 보낸 첫 화면 시간 정보를 Vercel 로그에 남긴다. 원인을 찾으면 지운다.
export async function POST(request: Request) {
  const body = await request.text().catch(() => "");
  console.log(`[perf] ${body.slice(0, 500)}`);
  return new Response(null, { status: 204 });
}
