"use client";

import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { MemberAvatar } from "@/components/family/member-avatar";
import { Button } from "@/components/ui/button";
import { compressAvatarFile } from "@/lib/avatar-client";

/**
 * 头像选择器（受控）：
 * value === undefined 未改动（展示 initialUrl）；null 已移除；string 新选的 data URL
 */
export function AvatarPicker({
  name,
  gender,
  memberId,
  initialUrl,
  value,
  onChange,
  inputName,
  disabled,
}: {
  name: string;
  gender?: string | null;
  memberId?: number;
  initialUrl?: string | null;
  value: string | null | undefined;
  onChange: (value: string | null | undefined) => void;
  /** 传入时额外输出隐藏域，供 FormData 表单（如 /setup）使用 */
  inputName?: string;
  disabled?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const previewSrc = value === undefined ? initialUrl ?? null : value;

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const dataUrl = await compressAvatarFile(file);
      onChange(dataUrl);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "图片处理失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      {previewSrc ? (
        <span className="inline-flex size-16 shrink-0 overflow-hidden rounded-full border border-border bg-muted">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={previewSrc} alt="头像预览" className="size-full object-cover" />
        </span>
      ) : (
        <MemberAvatar
          memberId={memberId ?? 0}
          name={name || "?"}
          gender={gender}
          avatarVersion={null}
          size="lg"
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label="选择头像图片"
          disabled={disabled || busy}
          onChange={onFile}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || busy}
          onClick={() => fileRef.current?.click()}
        >
          <ImagePlus className="size-3.5" />
          {busy ? "处理中…" : previewSrc ? "更换头像" : "上传头像"}
        </Button>
        {previewSrc && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled || busy}
            onClick={() => onChange(null)}
          >
            <Trash2 className="size-3.5" />
            移除
          </Button>
        )}
        <span className="text-xs text-muted-foreground">
          支持 JPG/PNG/WebP，自动裁剪为方形小图（≤100KB）
        </span>
      </div>
      {inputName && (
        <input
          type="hidden"
          name={inputName}
          value={typeof value === "string" ? value : ""}
        />
      )}
    </div>
  );
}
