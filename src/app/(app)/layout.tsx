import { Suspense } from "react";
import Link from "next/link";
import { HeartPulse } from "lucide-react";
import { SiteNav, SiteNavFallback } from "@/components/site-nav";
import { ViewSwitcher } from "@/components/view-switcher";
import { getFamilyMembers, getViewableMemberIds, requireView } from "@/lib/session";
import { relationToViewer } from "@/lib/kinship";

async function ViewSwitcherLoader() {
  const ctx = await requireView();
  const [members, viewableIds] = await Promise.all([
    getFamilyMembers(),
    getViewableMemberIds(ctx),
  ]);
  const visible = members.filter((m) => viewableIds.has(m.id));
  if (visible.length <= 1) return null;
  const owner = members.find((m) => m.role === "owner");
  return (
    <ViewSwitcher
      currentId={ctx.target.id}
      members={visible.map((m) => ({
        id: m.id,
        name: m.name,
        kinLabel: relationToViewer(ctx.member, m, owner?.gender),
      }))}
    />
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-border/70 bg-background/85 backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-2 gap-y-1.5 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/"
              className="flex items-center gap-1.5 font-semibold text-primary"
              title="返回家族树"
              aria-label="OneTwo手记 · 返回家族树"
            >
              <HeartPulse className="size-5" />
              <span>OneTwo手记</span>
            </Link>
            <Suspense fallback={null}>
              <ViewSwitcherLoader />
            </Suspense>
          </div>
          <Suspense fallback={<SiteNavFallback />}>
            <SiteNav />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 pb-16">{children}</main>
    </div>
  );
}
