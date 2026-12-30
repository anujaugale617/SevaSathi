import type { DeadlineStatus, ScoreComponent } from "./phase4";
import type { DocumentStatus } from "./profile";
import type { ConditionEvaluation, EligibilityOutcome, FollowUpQuestion } from "./scheme";

export interface ApplicationBlueprint {
  overview: {
    scheme_id: string;
    name: string;
    ministry: string;
    department: string;
    level: string;
    states: string[];
    objective: string | null;
    benefits: string;
    sources: string[];
    last_verified_date: string;
    verification_status: string;
    verification_note: string | null;
  };
  eligibility: {
    outcome: EligibilityOutcome;
    outcome_label: string;
    explanation: string;
    satisfied: ConditionEvaluation[];
    failed: ConditionEvaluation[];
    unknown: ConditionEvaluation[];
    needs_verification: ConditionEvaluation[];
    questions: FollowUpQuestion[];
  };
  documents: {
    items: Array<{
      document_id: string;
      label: string;
      status: DocumentStatus | "not_declared";
      required: boolean;
      issued_by: string;
      how_to_get: string;
      depends_on: string[];
    }>;
    ready_count: number;
    total_required: number;
    note: string | null;
  };
  workflow: Array<{ order: number; kind: "prepare_document" | "official_step"; title: string; detail: string | null }>;
  access: {
    portal: string;
    guideline_url: string | null;
    helpline: string | null;
    deadline_status: DeadlineStatus;
    deadline_date: string | null;
    deadline_note: string;
  };
  readiness: { score: number; stage_label: string; components: ScoreComponent[]; note: string };
  action_plan: Array<{ order: number; kind: string; title: string; detail: string | null; url: string | null }>;
  disclaimer: string;
}
