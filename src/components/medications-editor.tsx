"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Pill, Plus, Trash2 } from "lucide-react";
import { addMedication, deleteMedication } from "@/actions/general";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/field";
import type { Medication } from "@/db/schema";

export function MedicationsEditor({
  date,
  medications,
  readOnly = false,
}: {
  date: string;
  medications: Medication[];
  readOnly?: boolean;
}) {
  const [name, setName] = useState("");
  const [dose, setDose] = useState("");
  const [time, setTime] = useState("");
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();

  function handleAdd() {
    if (!name.trim()) {
      toast.error("请填写药品名称");
      return;
    }
    startTransition(async () => {
      const res = await addMedication(date, { name, dose, time, note });
      if (res.ok) {
        toast.success(res.message ?? "已记录");
        setName("");
        setDose("");
        setTime("");
        setNote("");
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleDelete(id: number) {
    startTransition(async () => {
      const res = await deleteMedication(id);
      if (res.ok) toast.success(res.message ?? "已删除");
      else toast.error(res.error);
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <Pill className="size-4 text-primary" />
          用药记录
        </CardTitle>
        <CardDescription>记录当天的药品、剂量与服用时间</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {medications.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {readOnly ? "这一天暂无用药记录" : "这一天还没有用药记录"}
          </p>
        ) : (
          <ul className="space-y-2">
            {medications.map((m) => (
              <li
                key={m.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-border/70 px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-sm">
                    {m.time && (
                      <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                        {m.time}
                      </span>
                    )}
                    <span className="font-medium">{m.name}</span>
                    {m.dose && <span className="text-xs text-muted-foreground">{m.dose}</span>}
                  </div>
                  {m.note && (
                    <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">
                      {m.note}
                    </p>
                  )}
                </div>
                {!readOnly && (
                  <button
                    type="button"
                    aria-label="删除用药记录"
                    disabled={pending}
                    onClick={() => handleDelete(m.id)}
                    className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-40"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {!readOnly && (
          <div className="space-y-3 rounded-lg border border-border/70 p-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor="med-name">药品名称</Label>
                <Input
                  id="med-name"
                  value={name}
                  maxLength={40}
                  placeholder="如：降压药"
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="med-dose">剂量（可选）</Label>
                <Input
                  id="med-dose"
                  value={dose}
                  maxLength={60}
                  placeholder="如：1 片 / 5mg"
                  onChange={(e) => setDose(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="med-time">时间（可选）</Label>
                <Input
                  id="med-time"
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="med-note">备注（可选）</Label>
                <Input
                  id="med-note"
                  value={note}
                  maxLength={200}
                  placeholder="如：饭后服用"
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button size="sm" onClick={handleAdd} disabled={pending || !name.trim()}>
                <Plus className="size-3.5" />
                {pending ? "保存中…" : "添加用药"}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
