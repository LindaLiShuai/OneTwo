import Image from "next/image";
import { asGender } from "@/lib/kinship";
import { cn } from "@/lib/utils";

const SIZES = {
  xs: { cls: "size-7 text-xs", px: 28 },
  sm: { cls: "size-9 text-sm", px: 36 },
  md: { cls: "size-12 text-base", px: 48 },
  lg: { cls: "size-16 text-xl", px: 64 },
} as const;

export type AvatarSize = keyof typeof SIZES;

const FALLBACK_PALETTE = [
  "bg-rose-100 text-rose-700",
  "bg-amber-100 text-amber-700",
  "bg-emerald-100 text-emerald-700",
  "bg-sky-100 text-sky-700",
  "bg-violet-100 text-violet-700",
  "bg-teal-100 text-teal-700",
];

export function avatarUrl(memberId: number, avatarVersion: number): string {
  return `/api/avatar/${memberId}?v=${avatarVersion}`;
}

/** 成员头像：有头像时展示数据库中的小图，否则展示姓名首字 + 稳定配色 */
export function MemberAvatar({
  memberId,
  name,
  gender,
  avatarVersion,
  size = "md",
  className,
}: {
  memberId: number;
  name: string;
  gender?: string | null;
  avatarVersion?: number | null;
  size?: AvatarSize;
  className?: string;
}) {
  const s = SIZES[size];
  if (avatarVersion != null) {
    return (
      <span
        className={cn(
          "inline-flex shrink-0 overflow-hidden rounded-full border border-border/60 bg-muted",
          s.cls,
          className
        )}
      >
        <Image
          src={avatarUrl(memberId, avatarVersion)}
          alt={`${name}的头像`}
          width={s.px}
          height={s.px}
          unoptimized
          className="size-full object-cover"
        />
      </span>
    );
  }
  const initial = Array.from(name.trim())[0] ?? "?";
  const g = asGender(gender);
  const palette =
    g === "male"
      ? "bg-sky-100 text-sky-700"
      : g === "female"
        ? "bg-rose-100 text-rose-700"
        : FALLBACK_PALETTE[
            Math.abs(
              Array.from(name).reduce((a, c) => a + (c.codePointAt(0) ?? 0), memberId)
            ) % FALLBACK_PALETTE.length
          ];
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full font-medium",
        s.cls,
        palette,
        className
      )}
    >
      {initial}
    </span>
  );
}
