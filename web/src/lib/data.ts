import "server-only";
import { createAdminClient, createClient } from "@/lib/supabase/server";

// admin: 서버에서 권한 확인을 마친 뒤 RLS 밖의 캐시를 읽을 때만 쓴다(예: 승인 모드 꺼짐 재생 화면).
type ReadOpts = { admin?: boolean };
const reader = async (o?: ReadOpts) => (o?.admin ? createAdminClient() : await createClient());

export type ChannelStatus = "approved" | "rejected" | "pending" | "none";

export type FeedVideo = {
  videoId: string;
  channelId: string;
  channelTitle: string;
  title: string;
  thumbnailUrl: string | null;
  publishedAt: string | null;
  durationSeconds: number | null;
  isShort: boolean;
  playable: boolean;
};

export type ChannelLite = { channelId: string; title: string; thumbnailUrl: string | null };

export async function getChannelLites(channelIds: string[], opts?: ReadOpts): Promise<Map<string, ChannelLite>> {
  const map = new Map<string, ChannelLite>();
  if (channelIds.length === 0) return map;
  const supabase = await reader(opts);
  const { data } = await supabase
    .from("yt_channel_cache")
    .select("channel_id, title, thumbnail_url")
    .in("channel_id", [...new Set(channelIds)]);
  for (const c of data ?? []) map.set(c.channel_id, { channelId: c.channel_id, title: c.title, thumbnailUrl: c.thumbnail_url });
  return map;
}

export async function getApprovedChannelIds(profileId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("channel_states")
    .select("channel_id, decided_at")
    .eq("profile_id", profileId)
    .eq("status", "approved")
    .order("decided_at", { ascending: false });
  return (data ?? []).map((s) => s.channel_id as string);
}

// 채널 영상 탭 첫 화면에 필요한 것: 승인 채널(로고 줄), 마지막 갱신 시각, 좋아요 순서. 영상 목록은 getFeedPage로 나눠 받는다.
export async function getFeedShell(profileId: string) {
  const supabase = await createClient();
  const [channels, { data: likes }] = await Promise.all([
    getApprovedChannels(profileId),
    supabase.from("video_likes").select("video_id").eq("profile_id", profileId).order("created_at", { ascending: false }),
  ]);
  return {
    channels: channels.list,
    lastFetchedAt: channels.lastFetchedAt,
    likedIds: (likes ?? []).map((l) => l.video_id as string),
  };
}

// 승인 채널(최근 승인 순)과 채널별 마지막 영상 갱신 시각
async function getApprovedChannels(profileId: string) {
  const supabase = await createClient();
  const channelIds = await getApprovedChannelIds(profileId);
  if (channelIds.length === 0) return { list: [] as ChannelLite[], lastFetchedAt: null as string | null };
  const { data: chans } = await supabase
    .from("yt_channel_cache")
    .select("channel_id, title, thumbnail_url, videos_fetched_at")
    .in("channel_id", channelIds);
  const chanMap = new Map((chans ?? []).map((c) => [c.channel_id as string, c]));
  const list: ChannelLite[] = channelIds
    .filter((id) => chanMap.has(id))
    .map((id) => ({ channelId: id, title: chanMap.get(id)!.title, thumbnailUrl: chanMap.get(id)!.thumbnail_url }));
  const times = (chans ?? []).map((c) => c.videos_fetched_at).filter(Boolean) as string[];
  return { list, lastFetchedAt: times.sort().at(-1) ?? null };
}

// 채널 영상 탭 목록 한 쪽. chip: "all" | "liked" | 채널 ID. 최신순, FEED_PAGE개씩.
// 예전에는 전체를 한 번에 받았는데, DB가 한 번에 1,000개까지만 돌려줘 오래된 영상이 빠지고 첫 화면이 무거웠다(2026-12-05).
export const FEED_PAGE = 40;
export type FeedQuery = { chip: string; kind: "video" | "short"; q: string; offset: number };
const VIDEO_COLS = "video_id, channel_id, title, thumbnail_url, published_at, duration_seconds, is_short, playable";
// PostgREST 필터 문법을 깨는 문자는 검색어에서 뺀다.
const cleanQuery = (q: string) => q.replace(/[,()*%\\"'.:]/g, " ").replace(/\s+/g, " ").trim().slice(0, 50);

export async function getFeedPage(
  profileId: string,
  fq: FeedQuery,
  channels?: ChannelLite[],
): Promise<{ items: FeedVideo[]; hasMore: boolean }> {
  const supabase = await createClient();
  const chans = channels ?? (await getApprovedChannels(profileId)).list;
  const titleOf = new Map(chans.map((c) => [c.channelId, c.title]));
  const q = cleanQuery(fq.q).toLowerCase();
  const offset = Math.max(0, Math.floor(fq.offset));
  type Row = { video_id: string; channel_id: string; title: string; thumbnail_url: string | null; published_at: string | null; duration_seconds: number | null; is_short: boolean | null; playable: boolean };
  const toFeed = (v: Row): FeedVideo => ({
    videoId: v.video_id,
    channelId: v.channel_id,
    channelTitle: titleOf.get(v.channel_id) ?? "",
    title: v.title,
    thumbnailUrl: v.thumbnail_url,
    publishedAt: v.published_at,
    durationSeconds: v.duration_seconds,
    isShort: v.is_short === true,
    playable: v.playable === true,
  });

  // 좋아요: 누른 순서(최근 먼저). 재생 불가로 바뀐 영상도 '볼 수 없는 영상'으로 남긴다. 승인 취소된 채널 영상은 뺀다.
  if (fq.chip === "liked") {
    const { data: likes } = await supabase.from("video_likes").select("video_id").eq("profile_id", profileId).order("created_at", { ascending: false });
    const ids = (likes ?? []).map((l) => l.video_id as string);
    const rows: Row[] = [];
    for (let i = 0; i < ids.length; i += 150) {
      const { data } = await supabase.from("yt_video_cache").select(VIDEO_COLS).in("video_id", ids.slice(i, i + 150));
      rows.push(...((data ?? []) as Row[]));
    }
    const byId = new Map(rows.filter((r) => titleOf.has(r.channel_id)).map((r) => [r.video_id, toFeed(r)]));
    const list = ids
      .map((id) => byId.get(id))
      .filter((v): v is FeedVideo => !!v && v.isShort === (fq.kind === "short"))
      .filter((v) => !q || v.title.toLowerCase().includes(q) || v.channelTitle.toLowerCase().includes(q));
    return { items: list.slice(offset, offset + FEED_PAGE), hasMore: list.length > offset + FEED_PAGE };
  }

  const ids = fq.chip === "all" ? chans.map((c) => c.channelId) : titleOf.has(fq.chip) ? [fq.chip] : [];
  if (ids.length === 0) return { items: [], hasMore: false };
  let query = supabase.from("yt_video_cache").select(VIDEO_COLS).in("channel_id", ids).eq("playable", true);
  query = fq.kind === "short" ? query.eq("is_short", true) : query.or("is_short.is.null,is_short.eq.false");
  if (q) {
    // 제목에 검색어가 있거나, 채널 이름에 검색어가 있는 채널의 영상
    const byChannel = chans.filter((c) => ids.includes(c.channelId) && c.title.toLowerCase().includes(q)).map((c) => c.channelId);
    query = query.or([`title.ilike.*${q}*`, ...(byChannel.length ? [`channel_id.in.(${byChannel.join(",")})`] : [])].join(","));
  }
  const { data, error } = await query
    .order("published_at", { ascending: false })
    .order("video_id")
    .range(offset, offset + FEED_PAGE); // 한 개 더 받아 다음 쪽이 있는지 안다
  if (error) console.error("feed page failed", error.message);
  const rows = (data ?? []) as Row[];
  return { items: rows.slice(0, FEED_PAGE).map(toFeed), hasMore: rows.length > FEED_PAGE };
}

// 검색 결과 표시용: 채널별 상태(승인/거절/대기/없음)
export async function getChannelStatusMap(profileId: string, channelIds: string[]) {
  const supabase = await createClient();
  const ids = [...new Set(channelIds)];
  const map = new Map<string, ChannelStatus>();
  if (ids.length === 0) return map;
  const [{ data: states }, { data: pending }] = await Promise.all([
    supabase.from("channel_states").select("channel_id, status").eq("profile_id", profileId).in("channel_id", ids),
    supabase
      .from("channel_requests")
      .select("channel_id")
      .eq("profile_id", profileId)
      .eq("status", "pending")
      .in("channel_id", ids),
  ]);
  for (const p of pending ?? []) map.set(p.channel_id, "pending");
  for (const s of states ?? []) map.set(s.channel_id, s.status as ChannelStatus);
  return map;
}

export async function getVideoLites(videoIds: string[], opts?: ReadOpts) {
  const supabase = await reader(opts);
  const ids = [...new Set(videoIds)].filter(Boolean);
  const map = new Map<string, { title: string; thumbnailUrl: string | null; channelId: string; durationSeconds: number | null }>();
  if (ids.length === 0) return map;
  const { data } = await supabase
    .from("yt_video_cache")
    .select("video_id, title, thumbnail_url, channel_id, duration_seconds")
    .in("video_id", ids);
  for (const v of data ?? [])
    map.set(v.video_id, { title: v.title, thumbnailUrl: v.thumbnail_url, channelId: v.channel_id, durationSeconds: v.duration_seconds });
  return map;
}

export async function isLiked(profileId: string, videoId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("video_likes").select("video_id").eq("profile_id", profileId).eq("video_id", videoId).maybeSingle();
  return !!data;
}
