"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { AlertTriangle, Copy, Plus, X } from "lucide-react";
import { addMealItem, copyYesterdayMeals, removeMealItem } from "@/actions/day";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { MEAL_TYPES, NUTRIENT_LABEL, SAFETY_FLAG_LABELS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { MealItemView, MealView } from "@/lib/agg";
import type { Food } from "@/db/schema";

function flagBorderClass(flag: string) {
  if (flag === "avoid") return "border-destructive/40 text-destructive";
  if (flag === "caution") return "border-warning/50 text-warning-foreground";
  return "border-border text-foreground";
}

function ItemChip({
  item,
  onRemove,
  disabled,
  readOnly = false,
}: {
  item: MealItemView;
  onRemove: () => void;
  disabled: boolean;
  readOnly?: boolean;
}) {
  const flagLabel =
    item.safetyFlag !== "safe" ? SAFETY_FLAG_LABELS[item.safetyFlag]?.label : null;
  return (
    <span
      title={item.safetyNote ?? undefined}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border bg-card px-2.5 py-1 text-xs",
        flagBorderClass(item.safetyFlag)
      )}
    >
      <span>{item.foodName}</span>
      {item.nutrientTags.length > 0 && (
        <span className="text-[10px] text-muted-foreground">
          {item.nutrientTags.map((t) => NUTRIENT_LABEL[t] ?? t).join("·")}
        </span>
      )}
      {flagLabel && <span className="text-[10px] font-medium">{flagLabel}</span>}
      {!readOnly && (
        <button
          type="button"
          aria-label={`移除${item.foodName}`}
          disabled={disabled}
          onClick={onRemove}
          className="ml-0.5 cursor-pointer rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
        >
          <X className="size-3" />
        </button>
      )}
    </span>
  );
}

function FoodPicker({
  date,
  mealType,
  foods,
  onAdded,
}: {
  date: string;
  mealType: string;
  foods: Food[];
  onAdded: () => void;
}) {
  const [q, setQ] = useState("");
  const [custom, setCustom] = useState("");
  const [pending, startTransition] = useTransition();

  const groups = useMemo(() => {
    const s = q.trim();
    const list = s ? foods.filter((f) => f.name.includes(s)) : foods;
    const m = new Map<string, Food[]>();
    for (const f of list) {
      const arr = m.get(f.category) ?? [];
      arr.push(f);
      m.set(f.category, arr);
    }
    return [...m.entries()];
  }, [q, foods]);

  function add(foodId: number | null, foodName?: string) {
    startTransition(async () => {
      const res = await addMealItem(date, mealType, { foodId, foodName });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const food = foodId != null ? foods.find((f) => f.id === foodId) : undefined;
      if (food?.safetyFlag === "avoid") {
        toast.warning(`「${food.name}」建议孕期避免：${food.safetyNote ?? "请留意食品安全"}`, {
          duration: 6000,
        });
      } else if (food?.safetyFlag === "caution") {
        toast.warning(`「${food.name}」需慎用：${food.safetyNote ?? "注意适量"}`, { duration: 5000 });
      }
      if (foodId != null && q.trim()) onAdded();
    });
  }

  return (
    <div className="mt-2 space-y-2">
      <Input
        placeholder="搜索食材，如：菠菜"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoFocus
      />
      <div className="max-h-56 divide-y divide-border/50 overflow-y-auto rounded-lg border border-border/70">
        {groups.length === 0 && (
          <div className="p-3 text-xs text-muted-foreground">
            没有找到匹配的食材，可在下方添加自定义项
          </div>
        )}
        {groups.map(([cat, list]) => (
          <div key={cat} className="p-2">
            <div className="px-1 pb-1 text-[11px] text-muted-foreground">{cat}</div>
            <div className="flex flex-wrap gap-1.5">
              {list.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  disabled={pending}
                  onClick={() => add(f.id)}
                  className={cn(
                    "cursor-pointer rounded-full border bg-card px-2.5 py-1 text-xs transition-colors hover:bg-muted disabled:opacity-50",
                    flagBorderClass(f.safetyFlag)
                  )}
                >
                  {f.name}
                  {f.safetyFlag === "avoid" && <span className="ml-0.5 text-[10px]">避免</span>}
                  {f.safetyFlag === "caution" && <span className="ml-0.5 text-[10px]">慎用</span>}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <Input
          placeholder="自定义食材名称"
          value={custom}
          maxLength={30}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && custom.trim()) {
              e.preventDefault();
              add(null, custom);
              setCustom("");
            }
          }}
        />
        <Button
          size="sm"
          variant="outline"
          disabled={pending || !custom.trim()}
          onClick={() => {
            add(null, custom);
            setCustom("");
          }}
        >
          添加
        </Button>
      </div>
      <button
        type="button"
        onClick={onAdded}
        className="cursor-pointer text-xs text-muted-foreground underline-offset-2 hover:underline"
      >
        收起食材选择
      </button>
    </div>
  );
}

export function MealsEditor({
  date,
  meals,
  foods,
  readOnly = false,
}: {
  date: string;
  meals: MealView[];
  foods: Food[];
  readOnly?: boolean;
}) {
  const [openMeal, setOpenMeal] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const byType = new Map(meals.map((m) => [m.mealType, m]));

  function copyYesterday() {
    startTransition(async () => {
      const res = await copyYesterdayMeals(date);
      if (res.ok) toast.success(res.message ?? "已复制");
      else toast.error(res.error);
    });
  }

  function remove(itemId: number) {
    startTransition(async () => {
      const res = await removeMealItem(itemId);
      if (!res.ok) toast.error(res.error);
    });
  }

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div className="space-y-1">
          <CardTitle>每日菜单</CardTitle>
          <CardDescription>点选食材自动带上安全标记与营养标签</CardDescription>
        </div>
        {!readOnly && (
          <Button variant="outline" size="sm" disabled={pending} onClick={copyYesterday}>
            <Copy className="size-3.5" />
            复制昨日
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {MEAL_TYPES.map((mt) => {
          const meal = byType.get(mt.key);
          const items = meal?.items ?? [];
          const open = openMeal === mt.key;
          const issues = items.filter((i) => i.safetyFlag !== "safe");
          return (
            <div key={mt.key} className="rounded-lg border border-border/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-medium">
                  {mt.label}
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    {items.length > 0 ? `${items.length} 项` : "未记录"}
                  </span>
                </div>
                {!readOnly && (
                  <Button
                    size="sm"
                    variant={open ? "secondary" : "outline"}
                    onClick={() => setOpenMeal(open ? null : mt.key)}
                  >
                    <Plus className="size-3.5" />
                    {open ? "收起" : "添加"}
                  </Button>
                )}
              </div>

              {items.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {items.map((it) => (
                    <ItemChip
                      key={it.id}
                      item={it}
                      disabled={pending}
                      readOnly={readOnly}
                      onRemove={() => remove(it.id)}
                    />
                  ))}
                </div>
              )}

              {issues.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {issues.map((it) => (
                    <li
                      key={it.id}
                      className={cn(
                        "flex items-start gap-1 text-xs",
                        it.safetyFlag === "avoid" ? "text-destructive" : "text-warning-foreground"
                      )}
                    >
                      <AlertTriangle className="mt-0.5 size-3 shrink-0" />
                      <span>
                        {it.foodName}：{it.safetyNote ?? "注意食品安全"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {open && !readOnly && (
                <FoodPicker
                  date={date}
                  mealType={mt.key}
                  foods={foods}
                  onAdded={() => setOpenMeal(null)}
                />
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
