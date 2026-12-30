import { buildFamilyExport } from "@/lib/agg";
import { todayStr } from "@/lib/dates";
import { getMemberByUserId, getSessionUser } from "@/lib/session";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "未登录" }, { status: 401 });
  if (!user.idcardHash) return Response.json({ error: "请先补全身份证号" }, { status: 403 });
  const member = await getMemberByUserId(user.id);
  if (!member || member.role !== "owner") {
    return Response.json({ error: "仅主账号可以导出家庭数据" }, { status: 403 });
  }

  const data = await buildFamilyExport(member.id, user.id);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="family-export-${todayStr()}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
