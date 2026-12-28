import { buildExport } from "@/lib/agg";
import { todayStr } from "@/lib/dates";
import { getActivePregnancy, getSessionUser } from "@/lib/session";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "未登录" }, { status: 401 });

  const pregnancy = await getActivePregnancy(user.id);
  if (!pregnancy) return Response.json({ error: "尚未创建孕期档案" }, { status: 404 });

  const data = await buildExport(pregnancy, user.email);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="pregnancy-export-${todayStr()}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
