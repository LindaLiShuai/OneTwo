import { isValidDateStr } from "./dates";
import { asGender, type Gender } from "./kinship";

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function parseGenderInput(raw: unknown): ParseResult<Gender | null> {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (s === "") return { ok: true, value: null };
  const g = asGender(s);
  if (!g) return { ok: false, error: "性别取值无效" };
  return { ok: true, value: g };
}

export function parseBirthDateInput(raw: unknown, today: string): ParseResult<string | null> {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (s === "") return { ok: true, value: null };
  if (!isValidDateStr(s)) return { ok: false, error: "出生日期格式不正确" };
  if (s > today) return { ok: false, error: "出生日期不能晚于今天" };
  if (s < "1900-01-01") return { ok: false, error: "出生日期过久远" };
  return { ok: true, value: s };
}
