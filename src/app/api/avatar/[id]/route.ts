import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { memberAvatars } from "@/db/schema";
import { getSessionUser } from "@/lib/session";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const { id } = await params;
  const memberId = Number(id);
  if (!Number.isInteger(memberId) || memberId <= 0) {
    return new Response("Not Found", { status: 404 });
  }
  const [row] = await getDb()
    .select()
    .from(memberAvatars)
    .where(eq(memberAvatars.memberId, memberId))
    .limit(1);
  if (!row) return new Response("Not Found", { status: 404 });

  const bytes = Uint8Array.from(Buffer.from(row.dataBase64, "base64"));
  return new Response(bytes, {
    headers: {
      "Content-Type": row.mime,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
