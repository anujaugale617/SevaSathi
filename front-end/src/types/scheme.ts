import type {
  LocaleCode,
  LocalizedText,
  UniversalCitizenProfileInput,
} from "./profile";
import type { CitizenFacts } from "./interview";

export type ConditionResult = "PASS" | "FAIL" | "UNKNOWN";
export type EligibilityOutcome =
  | "eligible"
  | "not_eligible"
  | "more_info_required";

export interface SchemeSourceInfo {
  primary_reference: string;
  official_portal: string;
  verification_method: string;
  note?: string | null;
  helpline?: string | null;
  guideline_url?: string | null;
  references: string[];
}

export interface SchemeSummary {
  id: string;
  short_name: string;
  name: LocalizedText;
  ministry: string;
  department: string;
  jurisdiction: string;
  level: string;
  states: string[];
  citizen_categories: string[];
  target_occupations: string[];
  benefits: LocalizedText;
  required_documents: string[];
  official_application_url: string;
  source: SchemeSourceInfo;
  effective_date: string | null;
  effective_date_note: string | null;
  last_verified_date: string;
  verification_status: string;
  deadline_note: string | null;
  objective: LocalizedText | null;
  benefit_types: string[];
}

export interface SchemeDetail extends SchemeSummary {
  document_notes: string | null;
  application_steps: LocalizedText[];
  conditions: LocalizedText[];
  rules_count: number;
}

export interface SchemeCatalogMeta {
  catalog_version: string;
  generated_on: string | null;
  primary_reference: string;
  verification_disclaimer: string;
  schemes_loaded: number;
}

export interface SchemeListPayload {
  catalog: SchemeCatalogMeta;
  count: number;
  schemes: SchemeDetail[];
}

export interface ConditionEvaluation {
  rule_id: string;
  label: string;
  result: ConditionResult;
  mandatory: boolean;
  expected: string;
  actual: string;
  explanation: string;
  follow_up_question: string | null;
  answer_key: string | null;
  answer_type: "boolean" | "number" | null;
  profile_field: string | null;
  verification: "not_applicable" | "NEEDS_VERIFICATION";
  evidence_documents: string[];
}

export interface RelevanceFactor {
  code: "your_interest" | "your_state" | "your_work" | "conditions_met" | "documents_ready";
  points: number;
  max_points: number;
}

export interface FollowUpQuestion {
  answer_key: string;
  answer_type: "boolean" | "number";
  question: string;
  scheme_ids: string[];
}

export interface DocumentReadinessBreakdown {
  required: string[];
  available: string[];
  missing: string[];
  expired: string[];
  mismatch: string[];
  not_declared: string[];
}

export interface SchemeEvaluationResponse {
  scheme: SchemeSummary;
  outcome: EligibilityOutcome;
  outcome_label: string;
  matched_count: number;
  failed_count: number;
  unknown_count: number;
  conditions: ConditionEvaluation[];
  follow_up_questions: FollowUpQuestion[];
  documents: DocumentReadinessBreakdown;
  conflicts: string[];
  needs_verification_count: number;
  explanation: string;
  relevance: { score: number; factors: RelevanceFactor[] } | null;
  ai_override_allowed: boolean;
}

export interface EligibilityEvaluationRequest {
  profile_id?: string | null;
  profile?: UniversalCitizenProfileInput | null;
  facts?: CitizenFacts;
  scheme_ids?: string[] | null;
  category_filter?: string | null;
  occupation_filter?: string | null;
  include_non_matching_categories?: boolean;
  supplemental_answers?: Record<string, boolean | number | string | null>;
  preferred_language?: LocaleCode;
}

export interface MultiSchemeFinderResponse {
  catalog_version: string;
  verification_disclaimer: string;
  evaluated_count: number;
  eligible_count: number;
  not_eligible_count: number;
  more_info_count: number;
  profile_conflicts: string[];
  results: SchemeEvaluationResponse[];
  aggregated_follow_ups: FollowUpQuestion[];
  engine: string;
  ai_override_allowed: boolean;
}
