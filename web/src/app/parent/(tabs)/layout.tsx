import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { ParentTabs } from "@/components/tabs";
import { requireMe } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// 레이아웃은 DB를 기다리지 않고 바로 그린다(처음 열 때 흰 화면 대신 하단 탭과 로딩 표시가 바로 보이게).
// 로그인·권한 확인은 각 화면과 아래 배지에서 한다.
export default function ParentTabsLayout({ children }: LayoutProps<"/parent">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="flex flex-1 flex-col">{children}</div>
      <Suspense fallback={<ParentTabs inboxBadge={0} />}>
        <ParentTabsWithBadge />
      </Suspense>
      {/* 대기함은 열어 둔 동안 30초마다, 모든 부모 화면은 알림 수신·앱 복귀 때 대기 건수와 목록을 다시 받는다 */}
      <AutoRefresh pollPaths={["/parent"]} />
    </div>
  );
}

// 승인 대기 건수 배지
async function ParentTabsWithBadge() {
  const me = await requireMe("parent");
  const supabase = await createClient();
  const { count } = await supabase
    .from("channel_requests")
    .select("id", { count: "exact", head: true })
    .eq("family_id", me.familyId)
    .eq("status", "pending");
  return <ParentTabs inboxBadge={count ?? 0} />;
}
