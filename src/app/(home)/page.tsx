import type { Metadata } from "next";
import { Suspense } from "react";
import type { TreeMember } from "@/components/family/family-tree";
import { HomeFamilyTree } from "@/components/family/home-family-tree";
import { FamilyTreeSkeleton } from "@/components/skeletons";
import {
  getFamilyMembersWithGrants,
  getFamilyOverviews,
  type FamilyMemberView,
} from "@/lib/agg";
import { getMemberBirthdayInfo } from "@/lib/birthday";
import { todayStr } from "@/lib/dates";
import { requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "家族树" };

export default function HomePage() {
  return (
    <Suspense fallback={<FamilyTreeSkeleton />}>
      <HomeContent />
    </Suspense>
  );
}

async function HomeContent() {
  const viewer = await requireViewer();
  const today = todayStr();
  const managePromise: Promise<FamilyMemberView[]> = viewer.isOwner
    ? getFamilyMembersWithGrants()
    : Promise.resolve([]);
  const [overviews, manageMembers] = await Promise.all([
    getFamilyOverviews(viewer.member.id, viewer.member.id, today),
    managePromise,
  ]);
  const members: TreeMember[] = overviews.map((m) => ({
    id: m.id,
    name: m.name,
    gender: m.gender,
    avatarVersion: m.avatarVersion,
    generation: m.generation,
    module: m.module,
    enabledMetrics: m.enabledMetrics,
    role: m.role,
    relation: m.relation,
    fatherMemberId: m.fatherMemberId,
    motherMemberId: m.motherMemberId,
    spouseMemberId: m.spouseMemberId,
    kinLabel: m.kinLabel,
    age: m.age,
    isSelf: m.isSelf,
    canView: m.canView,
    todayRecorded: m.todayRecorded,
    birthday: getMemberBirthdayInfo(
      {
        birthDate: m.birthDate,
        lunarBirthMonth: m.lunarBirthMonth,
        lunarBirthDay: m.lunarBirthDay,
        lunarBirthIsLeap: m.lunarBirthIsLeap,
      },
      today
    ),
  }));

  return (
    <HomeFamilyTree
      members={members}
      manageMembers={manageMembers}
      viewerMemberId={viewer.member.id}
      isOwner={viewer.isOwner}
      today={today}
    />
  );
}
