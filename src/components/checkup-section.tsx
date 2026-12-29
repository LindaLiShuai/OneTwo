"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { deleteCheckup, saveCheckup } from "@/actions/day";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/field";
import type { Checkup } from "@/db/schema";

export function CheckupSection({
  date,
  checkups,
  readOnly = false,
}: {
  date: string;
  checkups: Checkup[];
  readOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [results, setResults] = useState("");
  const [doctorNotes, setDoctorNotes] = useState("");
  const [pending, startTransition] = useTransition();

  function handleSave() {
    if (!title.trim()) {
      toast.error("请填写产检项目");
      return;
    }
    startTransition(async () => {
      const res = await saveCheckup(date, { title, results, doctorNotes });
      if (res.ok) {
        toast.success(res.message ?? "已保存");
        setTitle("");
        setResults("");
        setDoctorNotes("");
        setOpen(false);
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleDelete(id: number) {
    startTransition(async () => {
      const res = await deleteCheckup(id);
      if (res.ok) toast.success("已删除");
      else toast.error(res.error);
    });
  }

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div className="space-y-1">
          <CardTitle>产检记录</CardTitle>
          <CardDescription>当天产检项目的关键结果与医生叮嘱</CardDescription>
        </div>
        {!readOnly && (
          <Button size="sm" variant={open ? "secondary" : "outline"} onClick={() => setOpen(!open)}>
            <Plus className="size-3.5" />
            {open ? "收起" : "添加"}
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {checkups.length === 0 && !open && (
          <p className="text-sm text-muted-foreground">这一天暂无产检记录</p>
        )}

        {checkups.map((c) => (
          <div key={c.id} className="rounded-lg border border-border/70 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="text-sm font-medium">{c.title}</div>
              {!readOnly && (
                <button
                  type="button"
                  aria-label="删除产检记录"
                  disabled={pending}
                  onClick={() => handleDelete(c.id)}
                  className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-40"
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </div>
            {c.results && (
              <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                结果：{c.results}
              </p>
            )}
            {c.doctorNotes && (
              <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                医嘱：{c.doctorNotes}
              </p>
            )}
          </div>
        ))}

        {open && !readOnly && (
          <div className="space-y-3 rounded-lg border border-border/70 p-3">
            <div className="space-y-1.5">
              <Label htmlFor="checkup-title">产检项目</Label>
              <Input
                id="checkup-title"
                value={title}
                maxLength={60}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="如：NT 检查、常规产检、OGTT"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="checkup-results">关键结果</Label>
              <Textarea
                id="checkup-results"
                value={results}
                onChange={(e) => setResults(e.target.value)}
                placeholder="如：NT 1.4mm，胎心 152 次/分"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="checkup-notes">医生叮嘱</Label>
              <Textarea
                id="checkup-notes"
                value={doctorNotes}
                onChange={(e) => setDoctorNotes(e.target.value)}
                placeholder="如：下次产检 4 周后，注意补铁"
              />
            </div>
            <Button onClick={handleSave} disabled={pending} size="sm">
              {pending ? "保存中…" : "保存产检记录"}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
