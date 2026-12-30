"use client";

import { useEffect, useRef, useTransition, type ComponentProps, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { setViewTarget } from "@/actions/view";

type ViewTargetLinkProps = Omit<ComponentProps<typeof Link>, "href"> & { memberId: number };

/** 指向成员指标页的链接：普通左键点击时先同步「当前查看」目标，再跳转 */
export function ViewTargetLink({ memberId, onClick, ...props }: ViewTargetLinkProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    onClick?.(e);
    if (e.defaultPrevented) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      void setViewTarget(memberId);
      return;
    }
    e.preventDefault();
    startTransition(async () => {
      await setViewTarget(memberId);
      router.push(`/member/${memberId}`);
    });
  }

  return <Link href={`/member/${memberId}`} {...props} onClick={handleClick} />;
}

/** 直接通过地址访问成员页时，把「当前查看」目标同步为该成员（供其他页面沿用） */
export function SyncViewTarget({ memberId, currentId }: { memberId: number; currentId: number }) {
  const router = useRouter();
  const synced = useRef(false);

  useEffect(() => {
    if (currentId === memberId || synced.current) return;
    synced.current = true;
    void setViewTarget(memberId).then(() => router.refresh());
  }, [currentId, memberId, router]);

  return null;
}
