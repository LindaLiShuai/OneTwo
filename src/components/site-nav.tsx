"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const items = [
  { href: "/", label: "家族树" },
  { href: "/trends", label: "趋势" },
  { href: "/checkups", label: "产检" },
  { href: "/settings", label: "设置" },
];

function LinkHint() {
  const { pending } = useLinkStatus();
  return <span aria-hidden="true" className={cn("link-hint", pending && "is-pending")} />;
}

function NavItems({ pathname }: { pathname: string | null }) {
  return (
    <nav className="flex items-center gap-1">
      {items.map((it) => {
        const active =
          pathname != null &&
          (it.href === "/"
            ? pathname === "/" || pathname.startsWith("/member")
            : pathname.startsWith(it.href));
        return (
          <Link
            key={it.href}
            href={it.href}
            className={cn(
              "relative rounded-full px-3 py-1.5 text-sm transition-colors",
              active
                ? "bg-primary font-medium text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {it.label}
            <LinkHint />
          </Link>
        );
      })}
    </nav>
  );
}

export function SiteNav() {
  const pathname = usePathname();
  return <NavItems pathname={pathname} />;
}

export function SiteNavFallback() {
  return <NavItems pathname={null} />;
}
