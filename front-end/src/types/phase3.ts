import type { ApplicationBlueprint } from "./blueprint";
import type { CitizenFacts } from "./interview";
import type { DocumentStatus, LocaleCode, UniversalCitizenProfileInput } from "./profile";
import type { EligibilityOutcome, SchemeSummary } from "./scheme";

export type ProvenanceType =
  | "self_reported"
  | "document_supported"
  | "digitally_verified"
  | "unknown";

export type StarkCapability =
  | "scheme_blueprint"
  | "document_guide"
  | "journey_map"
  | "language_translator"
  | "readiness_report";

export type GeminiStatus =
  | "ready"
  | "generated"
  | "blocked_no_api_key"
  | "error_provider_unavailable";

export interface DocumentEvidenceEntry {
  document_id: string;
  status: DocumentStatus;
  provenance: ProvenanceType;
  holder_name?: string | null;
  date_of_birth?: string | null;
  address_district?: string | null;
  address_state?: string | null;
  address_pincode?: string | null;
  expiry_date?: string | null;
  file_hash_sha256?: string | null;
  note?: string | null;
}

export interface ChecklistItem {
  document_id: string;
  label: string;
  category: "common" | "occupation_specific" | "scheme_specific";
  status: DocumentStatus | "not_declared";
  provenance: ProvenanceType;
  depends_on: string[];
  preparation_step_order: number;
  preparation_tip: string;
  required_for_scheme: boolean;
}

export interface ConsistencyIssue {
  issue_id: string;
  issue_type: string;
  severity: "high" | "medium" | "low";
  document_ids: string[];
  field: string;
  summary: string;
  details: string;
  corrective_action: string;
  review_status: "pending_review" | "acknowledged" | "resolved";
}

export interface DocumentDependencyNode {
  document_id: string;
  label: string;
  depends_on: string[];
  unlocks: string[];
  status: string;
  order: number;
}

export interface FieldProvenanceSummary {
  field: string;
  value_preview: string;
  provenance: ProvenanceType;
}

export interface DocumentIntelligenceReport {
  scheme_id: string | null;
  checklist: ChecklistItem[];
  dependency_map: DocumentDependencyNode[];
  preparation_order: string[];
  issues: ConsistencyIssue[];
  provenance_summary: FieldProvenanceSummary[];
  readiness_score: number;
  ready_count: number;
  total_required: number;
  ocr_performed: boolean;
  external_verification_performed: boolean;
}

export interface UploadValidationResponse {
  valid: boolean;
  document_id: string;
  sanitized_filename: string;
  detected_format: string;
  size_bytes: number;
  sha256: string;
  is_duplicate: boolean;
  errors: string[];
  warnings: string[];
  ocr_performed: boolean;
  external_verification_performed: boolean;
  file_stored: boolean;
}

export interface ExplanationSections {
  what_it_means: string;
  why_it_matters: string;
  required_documents: string[];
  recommended_actions: string[];
}

export interface StarkAIEnvelope {
  status: GeminiStatus;
  configured: boolean;
  sdk: string;
  model: string;
  capability: StarkCapability;
  language: LocaleCode;
  text: string | null;
  sections: ExplanationSections | null;
  blocked_reason: string | null;
  error_detail: string | null;
  authority_notice: string;
}

export interface StarkStatusInfo {
  configured: boolean;
  sdk: string;
  model: string;
  status: GeminiStatus;
  blocked_reason: string | null;
  capabilities: StarkCapability[];
}

export interface StarkBlueprintResponse {
  application_blueprint: ApplicationBlueprint;
  scheme: SchemeSummary;
  language: LocaleCode;
  eligibility_outcome: EligibilityOutcome;
  eligibility_outcome_label: string;
  eligibility_authority: string;
  ai_override_allowed: boolean;
  scheme_blueprint: {
    scheme_id: string;
    short_name: string;
    title: string;
    ministry: string;
    department: string;
    jurisdiction: string;
    benefits: string;
    eligibility_outcome: EligibilityOutcome;
    eligibility_outcome_label: string;
    matched_count: number;
    failed_count: number;
    unknown_count: number;
    conditions: Array<{
      rule_id: string;
      label: string;
      result: "PASS" | "FAIL" | "UNKNOWN";
      actual: string;
      explanation: string;
    }>;
    follow_up_questions: Array<{
      answer_key: string;
      question: string;
      answer_type: "boolean" | "number";
    }>;
    official_application_url: string;
    last_verified_date: string;
    effective_date: string | null;
    effective_date_note: string | null;
    deadline_note: string | null;
  };
  document_guide: {
    common_documents: ChecklistItem[];
    occupation_specific_documents: ChecklistItem[];
    scheme_specific_documents: ChecklistItem[];
    document_notes: string | null;
    dependency_map: DocumentDependencyNode[];
  };
  journey_map: Array<{
    step: number;
    phase: "prepare_certificate" | "apply";
    title: string;
    status: string;
    depends_on: string[];
    detail: string;
  }>;
  language_translator: {
    active_language: LocaleCode;
    supported_languages: LocaleCode[];
    verified_translations: Record<LocaleCode, { name: string; benefits: string }>;
    live_ai_translation_available: boolean;
  };
  readiness_report: {
    eligibility_outcome: EligibilityOutcome;
    eligibility_outcome_label: string;
    document_readiness_score: number;
    required_docs_ready: string;
    open_issues_count: number;
    high_severity_issues: number;
    profile_conflicts: string[];
    next_actions: string[];
    ocr_performed: boolean;
    external_verification_performed: boolean;
  };
  document_intelligence: DocumentIntelligenceReport;
  ai_narrative: StarkAIEnvelope;
  verification_disclaimer: string;
}

export interface StarkBlueprintRequest {
  profile_id?: string | null;
  facts?: CitizenFacts;
  profile?: UniversalCitizenProfileInput | null;
  scheme_id: string;
  supplemental_answers?: Record<string, boolean | number | string | null>;
  document_evidence?: DocumentEvidenceEntry[];
  preferred_language?: LocaleCode;
  include_ai_explanation?: boolean;
}
