import { PageLoading } from "@/components/page-loading";

// 첫 화면(/)에서 로그인·역할을 확인해 아이·부모 화면으로 보내는 동안 흰 화면 대신 로딩 표시를 보여준다.
export default function Loading() {
  return <PageLoading />;
}
