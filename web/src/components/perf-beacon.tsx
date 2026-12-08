"use client";

import { useEffect } from "react";

// 임시 측정(2026-12-08): 앱을 처음 열 때(전체 페이지 로드) 휴대폰 쪽 시간 정보를 서버 로그로 보낸다. 원인을 찾으면 지운다.
// 서버 응답 시작(ttfb)·HTML 수신 완료·화면에 처음 그려진 시점(fcp)·페이지 준비(dcl)를 ms로 보낸다.
export function PerfBeacon() {
  useEffect(() => {
    const t = setTimeout(() => {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      const fcp = performance.getEntriesByName("first-contentful-paint")[0];
      if (!nav) return;
      const r = (n: number) => Math.round(n);
      const body = {
        path: location.pathname,
        standalone: window.matchMedia("(display-mode: standalone)").matches,
        redirects: nav.redirectCount,
        dns: r(nav.domainLookupEnd - nav.domainLookupStart),
        connect: r(nav.connectEnd - nav.connectStart),
        ttfb: r(nav.responseStart),
        htmlDone: r(nav.responseEnd),
        fcp: fcp ? r(fcp.startTime) : null,
        dcl: r(nav.domContentLoadedEventEnd),
        load: r(nav.loadEventEnd),
        transferKB: r((nav.transferSize || 0) / 1024),
      };
      navigator.sendBeacon?.("/api/perf", new Blob([JSON.stringify(body)], { type: "application/json" }));
    }, 4000);
    return () => clearTimeout(t);
  }, []);
  return null;
}
