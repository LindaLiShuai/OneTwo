"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveDayNote } from "@/actions/day";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/field";

export function NoteEditor({ date, initial }: { date: string; initial: string }) {
  const [text, setText] = useState(initial);
  const [pending, startTransition] = useTransition();

  function handleSave() {
    startTransition(async () => {
      const res = await saveDayNote(date, text);
      if (res.ok) toast.success(res.message ?? "已保存");
      else toast.error(res.error);
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>自由笔记</CardTitle>
        <CardDescription>一两句话记录今天，比如第一次胎动、吃了新食物后的感受</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Textarea
          rows={3}
          maxLength={2000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="今天感觉怎么样？"
        />
        <div className="flex justify-end">
          <Button onClick={handleSave} disabled={pending} variant="outline">
            {pending ? "保存中…" : "保存笔记"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
