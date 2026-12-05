import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { KidTabs } from "@/components/tabs";
import { requireMe } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// 레이아웃은 DB를 기다리지 않고 바로 그린다(처음 열 때 흰 화면 대신 하단 탭과 로딩 표시가 바로 보이게).
// 로그인·권한 확인은 각 화면과 아래 배지에서 한다.
export default function KidLayout({ children }: LayoutProps<"/kid">) {
  return (
    // 화면 높이에 고정: 상단(타이틀·검색·탭)과 하단 탭은 그대로 두고, 각 화면의 목록 영역(ScrollArea)만 스크롤한다.
    <div className="flex h-dvh flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      <Suspense fallback={<KidTabs requestBadge={0} />}>
        <KidTabsWithBadge />
      </Suspense>
      {/* 내 요청은 열어 둔 동안 30초마다, 모든 아이 화면은 알림 수신·앱 복귀 때 다시 받는다 */}
      <AutoRefresh pollPaths={["/kid/requests"]} />
    </div>
  );
}

// 새 요청 결과 배지(아직 확인하지 않은 결과 수)
async function KidTabsWithBadge() {
  const me = await requireMe("child");
  const supabase = await createClient();
  const { count } = await supabase
    .from("channel_requests")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", me.profileId!)
    .eq("seen_by_child", false);
  return <KidTabs requestBadge={count ?? 0} />;
}
