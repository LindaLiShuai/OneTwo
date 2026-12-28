import fs from "node:fs";
import path from "node:path";
import { drizzle as drizzleNodePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type DB = NodePgDatabase<typeof schema>;

const g = globalThis as unknown as {
  __ptDb?: DB;
  __ptPool?: Pool;
  __ptPglite?: { close(): Promise<void> };
};

/**
 * 双驱动：
 * - 设置了 DATABASE_URL → 连接真实 PostgreSQL（生产）
 * - 否则 → 内嵌 PGlite，数据存放在 .data/pglite（开发）
 * 两者共用同一套 pg schema 与迁移文件。PGlite 实例被强转为 DB 类型，
 * 查询构建完全一致，仅底层执行器不同。
 */
export function getDb(): DB {
  if (g.__ptDb) return g.__ptDb;

  if (process.env.DATABASE_URL) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    g.__ptPool = pool;
    g.__ptDb = drizzleNodePg(pool, { schema });
    return g.__ptDb;
  }

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PGlite } = require("@electric-sql/pglite") as typeof import("@electric-sql/pglite");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { drizzle: drizzlePglite } = require("drizzle-orm/pglite") as typeof import("drizzle-orm/pglite");
  const dataDir = path.join(process.cwd(), ".data", "pglite");
  fs.mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  g.__ptPglite = client;
  g.__ptDb = drizzlePglite(client, { schema }) as unknown as DB;
  return g.__ptDb;
}

export { schema };
