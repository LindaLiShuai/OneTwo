import { SEED_FOODS, SEED_SCHEDULE } from "./seed-data";
import { checkupSchedule, foods, type CheckupScheduleItem } from "./schema";
import type { DB } from "./index";

/** 幂等写入内置食材库与产检时间表 */
export async function runSeed(db: DB): Promise<void> {
  for (const f of SEED_FOODS) {
    await db
      .insert(foods)
      .values({
        name: f.name,
        category: f.category,
        safetyFlag: f.safetyFlag,
        safetyNote: f.safetyNote ?? null,
        nutrientTags: f.nutrientTags,
      })
      .onConflictDoNothing({ target: foods.name });
  }

  const existing = await db.select({ id: checkupSchedule.id }).from(checkupSchedule).limit(1);
  if (existing.length === 0) {
    await db.insert(checkupSchedule).values(
      SEED_SCHEDULE.map((s, i) => ({
        name: s.name,
        weekStart: s.weekStart,
        weekEnd: s.weekEnd,
        category: s.category,
        description: s.description,
        sortOrder: (i + 1) * 10,
      }))
    );
  }
}

export async function getAllSchedule(db: DB): Promise<CheckupScheduleItem[]> {
  const { asc } = await import("drizzle-orm");
  return db.select().from(checkupSchedule).orderBy(asc(checkupSchedule.sortOrder));
}
