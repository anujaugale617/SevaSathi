import type { CitizenFacts } from "./interview";
import type { LocaleCode, UniversalCitizenProfileInput } from "./profile";
import type { DocumentEvidenceEntry, DocumentIntelligenceReport } from "./phase3";
import type { SchemeEvaluationResponse } from "./scheme";

export type ReadinessStage =
  | "ready_to_apply"
  | "almost_ready"
  | "blocked_prerequisites"
  | "needs_eligibility_info"
  | "not_eligible";

export type ActionPriority = "P0_blocker" | "P1_high" | "P2_recommended";

export type DeadlineStatus =
  | "verified_deadline"
  | "rolling_no_fixed_cutoff"
  | "verify_official_portal"
  | "expired";

export type HelperMode = "csc_operator" | "family_member";
export type ConsentScope = "read_profile" | "evaluate_eligibility" | "view_readiness";

export interface PrioritizedAction {
  order: number;
  priority: ActionPriority;
  category: string;
  title: string;
  detail: string;
  related_ids: string[];
}

export interface ErrorPreventionFinding {
  code: string;
  severity: "blocker" | "warning";
  category: string;
  message: string;
  fix_suggestion: string;
  related_ids: string[];
}

export interface DeadlineItem {
  scheme_id: string;
  short_name: string;
  scheme_name: string;
  status: DeadlineStatus;
  verified_deadline_date: string | null;
  days_remaining: number | null;
  deadline_note: string;
  last_verified_date: string;
  official_application_url: string;
  verification_status: string;
}

export interface ScoreComponent {
  code: "profile" | "eligibility" | "documents" | "prerequisites";
  points: number;
  max_points: number;
  done: number;
  total: number;
}

export interface ApplicationReadinessReport {
  generated_at: string;
  language: LocaleCode;
  scheme_id: string;
  readiness_stage: ReadinessStage;
  readiness_stage_label: string;
  readiness_score: number;
  score_components: ScoreComponent[];
  can_proceed_to_apply: boolean;
  eligibility_authority: string;
  ai_override_allowed: boolean;
  evaluation: SchemeEvaluationResponse;
  document_intelligence: DocumentIntelligenceReport;
  error_prevention_findings: ErrorPreventionFinding[];
  prioritized_actions: PrioritizedAction[];
  deadline: DeadlineItem;
  verification_disclaimer: string;
  ocr_performed: boolean;
  external_verification_performed: boolean;
}

export interface ReadinessRequest {
  profile_id?: string | null;
  profile?: UniversalCitizenProfileInput | null;
  facts?: CitizenFacts;
  scheme_id: string;
  supplemental_answers?: Record<string, boolean | number | string | null>;
  document_evidence?: DocumentEvidenceEntry[];
  preferred_language?: LocaleCode;
}

export interface AssistedSessionPublic {
  session_id: string;
  profile_id: string;
  helper_mode: HelperMode;
  helper_label: string;
  consent_granted: boolean;
  consent_scopes: ConsentScope[];
  consent_granted_at: string;
  expires_at: string;
  revoked_at: string | null;
  is_active: boolean;
  storage_mode: string;
}

export interface AssistedSessionCreatedResponse {
  session: AssistedSessionPublic;
  access_token: string;
  token_warning: string;
}

export interface AssistedReadinessSummary {
  session_id: string;
  helper_mode: HelperMode;
  consent_scopes: ConsentScope[];
  profile_alias: string | null;
  citizen_categories: string[];
  readiness: ApplicationReadinessReport;
}
