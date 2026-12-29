"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sessionCookieOptions } from "@/lib/auth";
import { getMemberById, requireViewer, VIEW_COOKIE } from "@/lib/session";

async function setViewCookie(memberId: number) {
  await requireViewer();
  const id = Number(memberId);
  if (!Number.isInteger(id) || id <= 0) return;
  const target = await getMemberById(id);
  if (!target) return;
  const store = await cookies();
  store.set(VIEW_COOKIE, String(id), sessionCookieOptions());
}

export async function setViewTarget(memberId: number): Promise<void> {
  await setViewCookie(memberId);
}

export async function switchView(memberId: number): Promise<void> {
  await setViewCookie(memberId);
  redirect("/");
}
