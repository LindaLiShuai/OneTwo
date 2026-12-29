import type { Metadata } from "next";
import { Suspense } from "react";
import { FamilyManager } from "@/components/family/family-manager";
import { SettingsSkeleton } from "@/components/skeletons";
import { getFamilyMembersWithGrants } from "@/lib/agg";
import { todayStr } from "@/lib/dates";
import { requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "家庭" };

export default function FamilyPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">家庭</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          管理家族成员账号、模块与代记权限
        </p>
      </div>
      <Suspense fallback={<SettingsSkeleton />}>
        <FamilyContent />
      </Suspense>
    </div>
  );
}

async function FamilyContent() {
  const viewer = await requireViewer();
  const members = await getFamilyMembersWithGrants();
  return (
    <FamilyManager
      key={viewer.member.id}
      members={members}
      viewerMemberId={viewer.member.id}
      isOwner={viewer.isOwner}
      today={todayStr()}
    />
  );
}
