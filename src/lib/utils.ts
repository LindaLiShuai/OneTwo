import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** 数字输入框字符串 → number | null；空串为 null，非法抛出带标签的错误 */
export function parseNumInput(
  raw: string,
  label: string,
  opts: { min?: number; max?: number; int?: boolean } = {}
): number | null {
  const s = raw.trim();
  if (s === "") return null;
  const n = Number(s);
  if (!Number.isFinite(n)) throw new Error(`${label}格式不正确`);
  if (opts.int && !Number.isInteger(n)) throw new Error(`${label}应为整数`);
  if (opts.min !== undefined && n < opts.min) throw new Error(`${label}不能小于 ${opts.min}`);
  if (opts.max !== undefined && n > opts.max) throw new Error(`${label}不能大于 ${opts.max}`);
  return n;
}
