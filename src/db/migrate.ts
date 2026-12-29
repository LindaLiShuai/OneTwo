import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { Pool } from "pg";
import { drizzle as drizzleNodePg } from "drizzle-orm/node-postgres";
import { migrate as migrateNodePg } from "drizzle-orm/node-postgres/migrator";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import * as schema from "./schema";
import { runSeed } from "./seed";
import type { DB } from "./index";
import { hashIdentifier, maskIdentifier } from "../lib/identifier";

const migrationsFolder = path.join(process.cwd(), "drizzle");

async function rawRows<T>(res: unknown): Promise<T[]> {
  const r = res as { rows?: T[] };
  if (Array.isArray(r?.rows)) return r.rows;
  return Array.isArray(res) ? (res as T[]) : [];
}

/**
 * 旧数据兼容：把原本用 email 登录的账号迁移为新的登录标识（哈希 + 脱敏），
 * 并为没有成员记录的旧账号补一条 owner 成员（保留原孕期档案归属）。
 * 全部语句幂等，可随每次部署重复执行。
 */
async function backfillLegacyData(db: DB) {
  const colRes = await db.execute(
    sql`SELECT count(*)::int AS c FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'email'`
  );
  const cols = await rawRows<{ c: number }>(colRes);
  if (Number(cols[0]?.c ?? 0) > 0) {
    const legacy = await rawRows<{ id: number; email: string | null }>(
      await db.execute(sql`SELECT id, email FROM "users" WHERE identifier_hash IS NULL`)
    );
    for (const row of legacy) {
      if (!row.email) continue;
      await db.execute(
        sql`UPDATE "users" SET identifier_hash = ${hashIdentifier(row.email)}, identifier_masked = ${maskIdentifier(row.email)} WHERE id = ${row.id}`
      );
    }
    await db.execute(
      sql`UPDATE "users" SET identifier_hash = 'legacy-' || id, identifier_masked = '未绑定登录标识' WHERE identifier_hash IS NULL`
    );
    await db.execute(
      sql`UPDATE "users" SET identifier_masked = '未绑定登录标识' WHERE identifier_masked IS NULL`
    );
    await db.execute(sql`ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_email_unique"`);
    await db.execute(sql`ALTER TABLE "users" DROP COLUMN IF EXISTS "email"`);
  }
  await db.execute(sql`ALTER TABLE "users" ALTER COLUMN "identifier_hash" SET NOT NULL`);
  await db.execute(sql`ALTER TABLE "users" ALTER COLUMN "identifier_masked" SET NOT NULL`);

  await db.execute(sql`
    INSERT INTO "family_members" ("user_id", "name", "relation", "generation", "module", "role", "pregnancy_id")
    SELECT u.id,
           COALESCE(NULLIF(u.display_name, ''), '我'),
           '本人', 0,
           CASE WHEN p.id IS NOT NULL THEN 'pregnancy' ELSE 'general' END,
           'owner', p.id
    FROM "users" u
    LEFT JOIN LATERAL (
      SELECT id FROM "pregnancies" WHERE user_id = u.id ORDER BY id LIMIT 1
    ) p ON true
    WHERE NOT EXISTS (SELECT 1 FROM "family_members" fm WHERE fm.user_id = u.id)
  `);
}

async function main() {
  let db: DB;
  let close: () => Promise<void>;
  let target: string;

  if (process.env.DATABASE_URL) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const pgDb = drizzleNodePg(pool, { schema });
    await migrateNodePg(pgDb, { migrationsFolder });
    db = pgDb as unknown as DB;
    close = () => pool.end();
    target = "PostgreSQL";
  } else {
    const dataDir = path.join(process.cwd(), ".data", "pglite");
    fs.mkdirSync(dataDir, { recursive: true });
    const client = new PGlite(dataDir);
    const liteDb = drizzlePglite(client, { schema });
    await migratePglite(liteDb, { migrationsFolder });
    db = liteDb as unknown as DB;
    close = () => client.close();
    target = `本地 PGlite（${dataDir}）`;
  }

  await backfillLegacyData(db);
  await runSeed(db);
  await close();
  console.log(`已对 ${target} 应用迁移、回填并写入种子数据`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
