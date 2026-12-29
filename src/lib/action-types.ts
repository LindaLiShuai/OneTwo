export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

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

export interface CreateMemberInput {
  name: string;
  relation: string;
  generation: number;
  module: "pregnancy" | "general";
  idcard: string;
  phone?: string;
  email?: string;
  password: string;
  lmpDate?: string;
  nickname?: string;
  gender?: string;
  birthDate?: string;
  avatar?: string | null;
}

export interface UpdateMemberInput {
  name: string;
  relation: string;
  generation: number;
  gender?: string;
  birthDate?: string;
  avatar?: string | null;
}

export interface SelfProfileInput {
  name: string;
  gender?: string;
  birthDate?: string;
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
