"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sessionCookieOptions } from "@/lib/auth";
import {
  canView,
  getMemberById,
  requireViewer,
  VIEW_COOKIE,
  type Viewer,
} from "@/lib/session";
import type { FamilyMember } from "@/db/schema";

async function resolveTarget(memberId: number): Promise<FamilyMember | null> {
  const id = Number(memberId);
  if (!Number.isInteger(id) || id <= 0) return null;
  return getMemberById(id);
}

/** 仅在有权查看该成员时切换当前查看目标；无权时不改动 cookie */
async function applyViewCookie(viewer: Viewer, target: FamilyMember): Promise<void> {
  if (!(await canView(viewer, target))) return;
  const store = await cookies();
  store.set(VIEW_COOKIE, String(target.id), sessionCookieOptions());
}

export async function setViewTarget(memberId: number): Promise<void> {
  const viewer = await requireViewer();
  const target = await resolveTarget(memberId);
  if (!target) return;
  await applyViewCookie(viewer, target);
}

export async function switchView(memberId: number): Promise<void> {
  const viewer = await requireViewer();
  const target = await resolveTarget(memberId);
  if (!target) redirect("/");
  await applyViewCookie(viewer, target);
  redirect(`/member/${target.id}`);
}
