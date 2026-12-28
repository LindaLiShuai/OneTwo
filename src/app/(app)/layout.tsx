import { Suspense } from "react";
import Link from "next/link";
import { HeartPulse } from "lucide-react";
import { SiteNav, SiteNavFallback } from "@/components/site-nav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-border/70 bg-background/85 backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2 px-4 py-2.5">
          <Link href="/" className="flex items-center gap-1.5 font-semibold text-primary">
            <HeartPulse className="size-5" />
            <span>OneTwo手记</span>
          </Link>
          <Suspense fallback={<SiteNavFallback />}>
            <SiteNav />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 pb-16">{children}</main>
    </div>
  );
}
