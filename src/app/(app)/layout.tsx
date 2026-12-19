import Shell from "@/components/Shell";
import { getCtx } from "@/lib/ctx";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { org, orgs, user } = await getCtx();
  return <Shell org={org} orgs={orgs} email={user.email ?? "pengguna"}>{children}</Shell>;
}
