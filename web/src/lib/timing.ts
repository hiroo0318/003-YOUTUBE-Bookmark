// 임시 측정(2026-12-08): 첫 화면 지연 원인을 찾기 위해 서버 처리 단계별 시간을 Vercel 로그에 남긴다. 원인을 찾으면 지운다.
export function startTiming(label: string) {
  const t0 = performance.now();
  let last = t0;
  const parts: string[] = [];
  return {
    mark(name: string) {
      const now = performance.now();
      parts.push(`${name}=${Math.round(now - last)}ms`);
      last = now;
    },
    done() {
      console.log(`[timing] ${label} ${parts.join(" ")} total=${Math.round(performance.now() - t0)}ms`);
    },
  };
}
