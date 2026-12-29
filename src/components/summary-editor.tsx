"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveSummary } from "@/actions/summary";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";

export function SummaryEditor({
  type,
  number,
  initial,
  placeholder,
  rows = 3,
  readOnly = false,
}: {
  type: "week" | "month";
  number: number;
  initial: string;
  placeholder?: string;
  rows?: number;
  readOnly?: boolean;
}) {
  const [text, setText] = useState(initial);
  const [pending, startTransition] = useTransition();
  const dirty = text.trim() !== initial.trim();

  function handleSave() {
    startTransition(async () => {
      const res = await saveSummary(type, number, text);
      if (res.ok) toast.success(res.message ?? "已保存");
      else toast.error(res.error);
    });
  }

  if (readOnly) {
    return (
      <div className="space-y-2">
        <Textarea
          rows={rows}
          value={text}
          disabled
          readOnly
          placeholder={placeholder ?? "暂无总结"}
        />
        <p className="text-xs text-muted-foreground">仅可查看，没有该模块的编辑权限</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Textarea
        rows={rows}
        maxLength={1000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{text.length}/1000</span>
        <Button onClick={handleSave} disabled={pending || !dirty} size="sm">
          {pending ? "保存中…" : "保存总结"}
        </Button>
      </div>
    </div>
  );
}
