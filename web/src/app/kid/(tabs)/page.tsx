import { after } from "next/server";
import { BrandHeader, ModeBanner } from "@/components/chrome";
import { requireMe } from "@/lib/auth";
import { startTiming } from "@/lib/timing";
import { getFeedPage, getFeedShell } from "@/lib/data";
import { getSearchRemaining, purgeCache, recheckUnplayableLikes, recheckVideos, refreshProfileChannels } from "@/lib/yt-cache";
import { Feed } from "./feed";

export default async function KidHome({ searchParams }: PageProps<"/kid">) {
  const tm = startTiming("page /kid");
  const me = await requireMe("child");
  tm.mark("requireMe");
  const { channel } = await searchParams;
  const [{ channels, lastFetchedAt, likedIds }, searchRemaining] = await Promise.all([getFeedShell(me.profileId!), getSearchRemaining()]);
  tm.mark("shell");
  const wanted = typeof channel === "string" ? channel : "all";
  const initialChannel = wanted === "liked" || channels.some((c) => c.channelId === wanted) ? wanted : "all";
  if (initialChannel === "liked") await recheckUnplayableLikes(me.profileId!).catch(() => undefined);
  // 첫 화면은 최근 영상 한 쪽만 받는다. 나머지는 스크롤·채널 선택·검색 때 이어 받는다.
  const initialPage = channels.length
    ? await getFeedPage(me.profileId!, { chip: initialChannel, kind: "video", q: "", offset: 0 }, channels)
    : { items: [], hasMore: false };
  tm.mark("feedPage");
  tm.done();

  // 응답 뒤에: 6시간 지난 승인 채널의 새 영상 추가, 7일 지난 저장 영상 재확인, 30일 넘은 캐시 정리.
  after(async () => {
    try {
      await refreshProfileChannels(me.profileId!);
      await recheckVideos(200);
      await purgeCache();
    } catch (e) {
      console.error("background refresh failed", e);
    }
  });

  return (
    <>
      <BrandHeader name={me.displayName} email={me.email} />
      <ModeBanner approvalMode={me.approvalMode} tab="feed" />
      <Feed
        key={initialChannel}
        initialPage={initialPage}
        channels={channels}
        likedIds={likedIds}
        searchRemaining={searchRemaining}
        lastFetchedAt={lastFetchedAt}
        initialChannel={initialChannel}
      />
    </>
  );
}
