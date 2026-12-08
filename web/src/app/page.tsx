import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { startTiming } from "@/lib/timing";

export default async function Home() {
  const tm = startTiming("page /");
  const me = await requireMe();
  tm.mark("requireMe");
  tm.done();
  redirect(me.role === "parent" ? "/parent" : "/kid");
}
