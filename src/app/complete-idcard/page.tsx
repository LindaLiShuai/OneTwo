import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { CompleteIdcardForm } from "@/components/auth-forms";
import { getSessionUser } from "@/lib/session";

export const metadata: Metadata = { title: "补全身份证号" };

export default function CompleteIdcardPage() {
  return (
    <Suspense
      fallback={
        <AuthShell title="补全身份证号" subtitle="为便于家庭成员身份管理，请先补填身份证号后继续使用">
          <p className="text-center text-sm text-muted-foreground">正在检查账号状态…</p>
        </AuthShell>
      }
    >
      <CompleteIdcardGate />
    </Suspense>
  );
}

async function CompleteIdcardGate() {
  await connection();
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.idcardHash) redirect("/");
  return (
    <AuthShell title="补全身份证号" subtitle="为便于家庭成员身份管理，请先补填身份证号后继续使用">
      <CompleteIdcardForm
        idcardMasked={user.idcardMasked ?? ""}
        phoneMasked={user.phoneMasked}
        emailMasked={user.emailMasked}
      />
    </AuthShell>
  );
}
