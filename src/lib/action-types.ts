import type { FamilyModule } from "./permissions";
import type { RelativeType } from "./relatives";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };
export type CreateRelativeResult =
  | { ok: true; message?: string; memberId: number }
  | { ok: false; error: string };

export interface DayMetricsInput {
  weightKg: number | null;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  glucoseFasting: number | null;
  glucosePostprandial: number | null;
  hcgMiuMl: number | null;
  progesteroneNgMl: number | null;
  fetalMovementCount: number | null;
  fetalMovementMinutes: number | null;
  mood: number | null;
  sleepHours: number | null;
  sleepQuality: number | null;
  nausea: number | null;
  fatigue: number | null;
  edema: number | null;
}

export interface MealItemInput {
  foodId: number | null;
  foodName?: string;
}

export interface CheckupInput {
  title: string;
  results?: string;
  doctorNotes?: string;
}

export interface ProfileInput {
  nickname: string;
  lmpDate: string;
  heightCm: number | null;
  prePregnancyWeightKg: number | null;
}

export interface GeneralMetricsInput {
  weightKg: number | null;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  glucoseFasting: number | null;
  glucosePostprandial: number | null;
  heartRate: number | null;
  temperatureC: number | null;
  spo2: number | null;
  sleepHours: number | null;
  sleepQuality: number | null;
  notes: string;
}

export interface MedicationInput {
  name: string;
  dose?: string;
  time?: string;
  note?: string;
}

export interface CreateRelativeInput {
  anchorMemberId: number;
  relativeType: RelativeType;
  name: string;
  idcard: string;
  phone?: string;
  email?: string;
  password: string;
  gender?: string;
  birthDate?: string;
  lunarBirthMonth?: number | null;
  lunarBirthDay?: number | null;
  lunarBirthIsLeap?: boolean;
  avatar?: string | null;
  /** 仅儿子/女儿：另一位家长（可选，不填则按已有配偶自动关联） */
  otherParentId?: number | null;
}

export interface UpdateRecordSettingsInput {
  module: FamilyModule;
  enabledMetrics: string[];
  lmpDate?: string;
  nickname?: string;
  /** 可查看该成员全部已启用记录的成员 userId 列表 */
  viewers?: number[];
  /** 权限项 key → 被授权代记的成员 userId 列表（可写自动包含可见） */
  grants: Record<string, number[]>;
}

export interface UpdateMemberInput {
  name: string;
  relation: string;
  generation: number;
  gender?: string;
  birthDate?: string;
  lunarBirthMonth?: number | null;
  lunarBirthDay?: number | null;
  lunarBirthIsLeap?: boolean;
  avatar?: string | null;
  fatherMemberId?: number | null;
  motherMemberId?: number | null;
}

export interface SelfProfileInput {
  name: string;
  gender?: string;
  birthDate?: string;
  lunarBirthMonth?: number | null;
  lunarBirthDay?: number | null;
  lunarBirthIsLeap?: boolean;
  avatar?: string | null;
}

export interface UpdateLoginMethodsInput {
  currentPassword: string;
  idcard?: string;
  phone?: string;
  email?: string;
  clearPhone?: boolean;
  clearEmail?: boolean;
}

export type AuthFormState = { error?: string } | null;
