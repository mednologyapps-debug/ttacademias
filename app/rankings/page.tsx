import {getCurrentUser} from "@/lib/auth";
import RankingDirectory from "./ranking-directory";

export default async function RankingsPage() {
  const user=await getCurrentUser().catch(()=>null);
  return <RankingDirectory member={user?.role==="student"}/>;
}
