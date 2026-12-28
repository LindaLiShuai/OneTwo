import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { drizzle as drizzleNodePg } from "drizzle-orm/node-postgres";
import { migrate as migrateNodePg } from "drizzle-orm/node-postgres/migrator";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import * as schema from "./schema";
import { runSeed } from "./seed";
import type { DB } from "./index";

const migrationsFolder = path.join(process.cwd(), "drizzle");

async function main() {
  if (process.env.DATABASE_URL) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const db = drizzleNodePg(pool, { schema });
    await migrateNodePg(db, { migrationsFolder });
    await runSeed(db as unknown as DB);
    await pool.end();
    console.log("已对 PostgreSQL 应用迁移并写入种子数据");
  } else {
    const dataDir = path.join(process.cwd(), ".data", "pglite");
    fs.mkdirSync(dataDir, { recursive: true });
    const client = new PGlite(dataDir);
    const db = drizzlePglite(client, { schema });
    await migratePglite(db, { migrationsFolder });
    await runSeed(db as unknown as DB);
    await client.close();
    console.log(`已对本地 PGlite（${dataDir}）应用迁移并写入种子数据`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
