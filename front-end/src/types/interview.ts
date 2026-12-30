import type {
  AreaType,
  DocumentStatus,
  EducationInfo,
  EducationLevel,
  IncomeBracket,
  MaritalStatus,
  RationCardType,
} from "./profile";

export type Topic =
  | "education" | "farming" | "income_support" | "pension" | "health" | "insurance"
  | "business" | "training" | "work_benefits" | "women_family" | "disability";

/** What the citizen has told STARK. Anything empty is treated as "not known". */
export interface CitizenFacts {
  age?: number | null;
  state?: string | null;
  district?: string | null;
  area_type?: AreaType | null;
  gender?: "female" | "male" | "other" | null;
  marital_status?: MaritalStatus | null;
  occupations?: string[];
  custom_occupation?: string | null;
  annual_income?: number | null;
  income_at_most?: number | null;
  income_bracket?: IncomeBracket | null;
  ration_card?: RationCardType | null;
  income_tax_payer?: boolean | null;
  household_size?: number | null;
  dependents?: number | null;
  education_level?: EducationLevel | null;
  course?: string | null;
  course_year?: number | null;
  institution_type?: EducationInfo["institution_type"];
  disability?: boolean | null;
  interests?: Topic[];
  documents?: Record<string, DocumentStatus>;
}

export interface InterviewState {
  facts: CitizenFacts;
  answers: Record<string, boolean | number>;
  skipped: string[];
  pending: string | null;
}

export type InterviewValue = boolean | number | string | string[];

export interface InterviewRequest extends InterviewState {
  action: "start" | "message" | "choose" | "skip";
  value?: InterviewValue;
  offered?: string[];
}

export interface InterviewQuestion {
  field: string;
  kind: "choice" | "multi" | "select" | "number" | "boolean";
  text: string;
  options: Array<{ value: string; label: string }>;
}

export interface InterviewReply extends InterviewState {
  question: InterviewQuestion | null;
  updated: string[];
  can_recommend: boolean;
  complete: boolean;
  possible_count: number;
  groups: string[];
}
