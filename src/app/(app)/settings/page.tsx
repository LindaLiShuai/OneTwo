import type { Metadata } from "next";
import { Suspense } from "react";
import { Download, LogOut } from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { PasswordForm, ProfileForm } from "@/components/profile-forms";
import { SettingsSkeleton } from "@/components/skeletons";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { todayStr } from "@/lib/dates";
import { getActivePregnancy, requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "设置" };

export default function SettingsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">设置</h1>
      <Suspense fallback={<SettingsSkeleton />}>
        <SettingsContent />
      </Suspense>
    </div>
  );
}

async function SettingsContent() {
  const user = await requireUser();
  const pregnancy = await getActivePregnancy(user.id);

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>孕期档案</CardTitle>
          <CardDescription>末次月经日期决定所有孕周、孕月与产检提醒的推算</CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm
            today={todayStr()}
            isNew={!pregnancy}
            initial={{
              nickname: pregnancy?.nickname ?? "",
              lmpDate: pregnancy?.lmpDate ?? "",
              heightCm: pregnancy?.heightCm?.toString() ?? "",
              prePregnancyWeightKg: pregnancy?.prePregnancyWeightKg?.toString() ?? "",
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>账号</CardTitle>
          <CardDescription>
            {user.email}
            {user.displayName ? ` · ${user.displayName}` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <PasswordForm />
          <div className="border-t border-border/70 pt-4">
            <form action={logoutAction}>
              <Button type="submit" variant="outline">
                <LogOut className="size-4" />
                退出登录
              </Button>
            </form>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>数据导出</CardTitle>
          <CardDescription>导出全部记录（JSON 格式），可用于备份或就诊前整理</CardDescription>
        </CardHeader>
        <CardContent>
          <a href="/api/export" className={buttonVariants({ variant: "outline" })}>
            <Download className="size-4" />
            下载 JSON 备份
          </a>
        </CardContent>
      </Card>
    </>
  );
}
