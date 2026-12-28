import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-3 px-4 text-center">
      <div className="text-5xl font-bold text-primary/70">404</div>
      <h1 className="text-lg font-semibold">页面不存在</h1>
      <p className="text-sm text-muted-foreground">
        链接可能已失效，或输入了无效的日期 / 孕周 / 孕月。
      </p>
      <Link href="/" className={buttonVariants({ variant: "outline" })}>
        回到首页
      </Link>
    </div>
  );
}
