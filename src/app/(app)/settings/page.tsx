import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Download, LogOut } from "lucide-react";
import { logoutAction } from "@/actions/auth";
import {
  LoginMethodsForm,
  PasswordForm,
  ProfileForm,
  SelfProfileForm,
} from "@/components/profile-forms";
import { SettingsSkeleton } from "@/components/skeletons";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getMemberPregnancySafe } from "@/lib/agg";
import { todayStr } from "@/lib/dates";
import { requireViewer } from "@/lib/session";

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
  const { user, member, isOwner } = await requireViewer();
  const pregnancy =
    member.module === "pregnancy" ? await getMemberPregnancySafe(member) : null;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>个人资料</CardTitle>
          <CardDescription>
            头像、姓名、性别与出生日期会展示在家族树中；老人与孩子建议由主账号在「家庭」中维护
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SelfProfileForm
            key={member.id}
            memberId={member.id}
            avatarVersion={
              member.avatarUpdatedAt ? member.avatarUpdatedAt.getTime() : null
            }
            today={todayStr()}
            initial={{
              name: member.name,
              gender: member.gender ?? "",
              birthDate: member.birthDate ?? "",
            }}
          />
        </CardContent>
      </Card>

      {member.module === "pregnancy" && (
        <Card>
          <CardHeader>
            <CardTitle>孕期档案</CardTitle>
            <CardDescription>末次月经日期决定所有孕周、孕月与产检提醒的推算</CardDescription>
          </CardHeader>
          <CardContent>
            {pregnancy ? (
              <ProfileForm
                today={todayStr()}
                isNew={false}
                initial={{
                  nickname: pregnancy.nickname ?? "",
                  lmpDate: pregnancy.lmpDate,
                  heightCm: pregnancy.heightCm?.toString() ?? "",
                  prePregnancyWeightKg: pregnancy.prePregnancyWeightKg?.toString() ?? "",
                }}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                尚未建立孕期档案，请联系主账号在
                <Link href="/family" className="mx-1 text-primary underline-offset-2 hover:underline">
                  家庭
                </Link>
                中处理。
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>账号</CardTitle>
          <CardDescription>
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <span>{member.name}
                {member.relation ? `（${member.relation}）` : ""}</span>
              <Badge variant={isOwner ? "default" : "secondary"}>
                {isOwner ? "主账号" : "家庭成员"}
              </Badge>
              {user.displayName && <span>· {user.displayName}</span>}
            </span>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border border-border/70 p-3">
            <div className="mb-2 text-sm font-medium">登录方式</div>
            <LoginMethodsForm
              key={user.id}
              idcardMasked={user.idcardMasked ?? ""}
              phoneMasked={user.phoneMasked}
              emailMasked={user.emailMasked}
            />
          </div>
          <div className="rounded-lg border border-border/70 p-3">
            <div className="mb-2 text-sm font-medium">修改密码</div>
            <PasswordForm />
          </div>
          {isOwner && (
            <p className="text-xs text-muted-foreground">
              创建/管理家庭成员账号与分配模块权限，请前往
              <Link href="/family" className="mx-1 text-primary underline-offset-2 hover:underline">
                家庭
              </Link>
              页。
            </p>
          )}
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

      {isOwner && (
        <Card>
          <CardHeader>
            <CardTitle>数据导出</CardTitle>
            <CardDescription>
              导出全家所有成员的记录（JSON 格式），可用于备份或就诊前整理
            </CardDescription>
          </CardHeader>
          <CardContent>
            <a href="/api/export" className={buttonVariants({ variant: "outline" })}>
              <Download className="size-4" />
              下载全家 JSON 备份
            </a>
          </CardContent>
        </Card>
      )}
    </>
  );
}
