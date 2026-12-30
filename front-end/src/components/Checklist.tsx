"use client";

import React from "react";
import type { ApplicationReadinessReport } from "@/types/phase4";
import { useLanguage } from "@/lib/LanguageContext";
import {
  ApplicationProcedure,
  DocumentSection,
  EligibilityReport,
  ImportantInstructions,
  InfoTable,
  OfficialContactSection,
  OfficialDocument,
  RequiredDocumentsTable,
  SchemeInformationSection,
  useSchemeInfo,
} from "./OfficialDocument";
import { ReadAloud } from "./ReadAloud";
import { CatalogNote } from "./SchemeBrowser";
import { primaryBtn } from "./ui";

/** The printable list a citizen or helper takes to the office. */
export function Checklist({ report, applicant }: { report: ApplicationReadinessReport; applicant?: React.ReactNode }) {
  const { u } = useLanguage();
  const schemeInfo = useSchemeInfo();
  const { scheme, outcome, explanation, conditions, follow_up_questions: questions, conflicts } = report.evaluation;
  const documents = report.document_intelligence.checklist.filter((d) => d.required_for_scheme);
  const pending = documents.filter((d) => d.status !== "available");
  const info = schemeInfo(scheme);
  const { deadline } = report;
  const closed = deadline.status === "expired";

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap gap-3">
        <button type="button" onClick={() => window.print()} className={primaryBtn}>{u("print")}</button>
        <ReadAloud
          text={[info.name, u(report.readiness_stage), ...questions.map((q) => q.question), ...pending.map((d) => `${d.label}: ${u(d.status)}`)].join("\n")}
        />
      </div>
      <OfficialDocument category={u("docChecklist")} scheme={info} reference={scheme.id} generatedAt={report.generated_at}>
        {applicant && <DocumentSection title={u("docApplicant")}>{applicant}</DocumentSection>}
        <DocumentSection title={u("docPreparation")}>
          <InfoTable
            caption={u("docPreparation")}
            rows={[
              [u("docStage"), <strong key="stage">{u(report.readiness_stage)}</strong>],
              [u("docsReady"), `${documents.length - pending.length}/${documents.length}`],
            ]}
          />
          {closed && (
            <div className="doc-note"><strong>{u("deadline_expired")}</strong><p><CatalogNote text={deadline.deadline_note} /></p></div>
          )}
          {report.can_proceed_to_apply && !closed && <p className="doc-note">{u("todoNone")}</p>}
        </DocumentSection>
        <SchemeInformationSection scheme={info} />
        <EligibilityReport outcome={outcome} explanation={explanation} conditions={conditions}>
          {conflicts.length > 0 && <div className="doc-note"><strong>{u("conflictTitle")}</strong><p>{u("conflictBody")}</p></div>}
        </EligibilityReport>
        {questions.length > 0 && (
          <DocumentSection title={u("needs_eligibility_info")}>
            <ApplicationProcedure caption={u("needs_eligibility_info")} column={u("docQuestion")} steps={questions.map((q) => ({ id: q.answer_key, title: q.question }))} />
          </DocumentSection>
        )}
        <DocumentSection title={u("docDocuments")}>
          <RequiredDocumentsTable
            items={documents.map((d) => ({ id: d.document_id, label: d.label, required: true, status: d.status, detail: d.preparation_tip }))}
          />
        </DocumentSection>
        <ImportantInstructions items={[u("confirmNotice"), u("applySubmitBody"), u("afterApplyBody")]} />
        <OfficialContactSection
          portal={scheme.official_application_url}
          guideline={scheme.source.guideline_url}
          helpline={scheme.source.helpline}
          deadline={{ status: deadline.status, date: deadline.verified_deadline_date, note: deadline.deadline_note }}
        />
      </OfficialDocument>
    </div>
  );
}
