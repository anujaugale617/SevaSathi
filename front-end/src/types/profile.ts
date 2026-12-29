export type LocaleCode = "en" | "mr" | "hi";

export type EntryMode = "citizen" | "csc_operator";
export type AreaType = "rural" | "urban";
export type DocumentStatus = "available" | "missing" | "expired" | "mismatch";
export type MaritalStatus =
  | "single"
  | "married"
  | "widowed"
  | "separated"
  | "prefer_not_to_say";
export type RationCardType = "none" | "apl" | "bpl" | "aay" | "phh" | "unknown";
export type IncomeBracket =
  | "under_100k"
  | "100k_to_250k"
  | "250k_to_500k"
  | "500k_to_800k"
  | "above_800k";

export interface LocalizedText {
  en: string;
  mr: string;
  hi: string;
}

export interface LocaleOption {
  code: LocaleCode;
  label: string;
  native_label: string;
}

export interface CitizenCategoryMeta {
  id: string;
  order: number;
  label: LocalizedText;
  description: LocalizedText;
}

export interface OccupationMeta {
  id: string;
  label: LocalizedText;
}

export interface DocumentTypeMeta {
  id: string;
  label: LocalizedText;
  group: string;
}

export interface PlatformMetadata {
  locales: LocaleOption[];
  citizen_categories: CitizenCategoryMeta[];
  occupations: OccupationMeta[];
  document_types: DocumentTypeMeta[];
  document_statuses: DocumentStatus[];
  states: string[];
  database_status: string;
  phase: number;
}

export interface LocationInfo {
  state: string;
  district: string;
  sub_district?: string | null;
  village_or_city?: string | null;
  area_type: AreaType;
  pincode?: string | null;
}

export interface IncomeInfo {
  annual_household_income_inr?: number | null;
  income_bracket?: IncomeBracket | null;
  ration_card_type: RationCardType;
  has_bpl_status: boolean;
  is_income_tax_payer: boolean;
}

export interface FamilyDetails {
  household_size: number;
  marital_status: MaritalStatus;
  dependents_count: number;
  children_count: number;
  senior_members_count: number;
  has_person_with_disability_in_family: boolean;
  is_single_parent_household: boolean;
}

export interface DocumentItem {
  document_id: string;
  status: DocumentStatus;
  note?: string | null;
}

export interface UniversalCitizenProfileInput {
  display_name?: string | null;
  preferred_language: LocaleCode;
  entry_mode: EntryMode;
  csc_center_code?: string | null;
  date_of_birth?: string | null;
  age?: number | null;
  citizen_categories: string[];
  occupations: string[];
  custom_occupation?: string | null;
  location: LocationInfo;
  income: IncomeInfo;
  family: FamilyDetails;
  documents: DocumentItem[];
  consent_acknowledged: boolean;
}

export interface ProfileReadinessSummary {
  completion_percent: number;
  documents_available: number;
  documents_missing: number;
  documents_expired: number;
  documents_mismatch: number;
  readiness_stage: "starter" | "in_progress" | "application_ready";
  warnings: string[];
}

export interface UniversalCitizenProfileRecord {
  profile_id: string;
  created_at: string;
  updated_at: string;
  storage_mode: string;
  profile: UniversalCitizenProfileInput;
  readiness: ProfileReadinessSummary;
}

export interface ModuleStatusItem {
  id: string;
  name: string;
  phase: number;
  status: string;
  description: string;
  metadata: Record<string, string | number | boolean>;
}

export interface ApiResponse<T> {
  ok: boolean;
  message: string;
  data: T;
}
