"use client";

import React, { useState } from "react";
import Link from "next/link";
import type { ApplicationBlueprint } from "@/types/blueprint";
import type { ReadinessRequest } from "@/types/phase4";
import { exportBlueprint } from "@/lib/api";
import { useLanguage } from "@/lib/LanguageContext";
import {
  ApplicantInformationTable,
  ApplicationProcedure,
  DocumentSection,
  EligibilityReport,
  ImportantInstructions,
  InfoTable,
  OfficialContactSection,
  OfficialDocument,
  RequiredDocumentsTable,
  SchemeInformationSection,
  type InfoRow,
} from "./OfficialDocument";
import { ReadAloud } from "./ReadAloud";
import { SaveSchemeButton } from "./Recommendations";
import { CatalogNote } from "./SchemeBrowser";
import { Notice, primaryBtn, secondaryBtn } from "./ui";

/** The whole application plan on one page: print it, save it, or carry on to the tick list. */
export function BlueprintView({ plan, request, choice }: {
  plan: ApplicationBlueprint;
  request: ReadinessRequest;
  choice: string;
}) {
  const { locale, u } = useLanguage();
  const [failure, setFailure] = useState<string | null>(null);
  const { overview, eligibility, documents, access, readiness } = plan;
  const id = overview.scheme_id;
  const query = `scheme=${encodeURIComponent(id)}&profile_id=${encodeURIComponent(choice)}`;

  const download = async () => {
    setFailure(null);
    try {
      const url = URL.createObjectURL(new Blob([await exportBlueprint(request, locale)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `seva-sathi-${id}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setFailure((err as Error).message);
    }
  };
  const conditions = [...eligibility.failed, ...eligibility.unknown, ...eligibility.satisfied];

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-start gap-3">
        <button type="button" onClick={() => window.print()} className={primaryBtn}>{u("print")}</button>
        <button type="button" onClick={download} className={secondaryBtn}>{u("saveJson")}</button>
        {eligibility.questions.length > 0 && (
          <Link href={`/schemes?tab=finder&${query}`} className={secondaryBtn}>{u("questionsTitle")}</Link>
        )}
        {eligibility.outcome !== "not_eligible" && (
          <Link href={`/apply?scheme=${encodeURIComponent(id)}`} className={secondaryBtn}>{u("tickSteps")}</Link>
        )}
        <SaveSchemeButton schemeId={id} />
        <ReadAloud text={[overview.name, eligibility.explanation, u("planActions"), ...plan.action_plan.map((a) => a.title)].join("\n")} />
      </div>
      {failure && <div role="alert" className="no-print"><Notice tone="bad">{failure}</Notice></div>}

      <OfficialDocument category={u("docBlueprint")} scheme={overview} reference={id}>
        <DocumentSection title={u("docApplicant")}><ApplicantInformationTable subject={request} /></DocumentSection>
        <SchemeInformationSection scheme={overview} />
        <EligibilityReport outcome={eligibility.outcome} explanation={eligibility.explanation} conditions={conditions} />
        <DocumentSection title={`${u("docDocuments")} (${documents.ready_count}/${documents.total_required})`}>
          <RequiredDocumentsTable
            items={documents.items.map((d) => ({
              id: d.document_id,
              label: d.label,
              required: d.required,
              status: d.status,
              detail: (
                <>
                  {!d.required && <p>{u("optional")}</p>}
                  {d.status !== "available" && (
                    <>
                      <p><strong>{u("issuedBy")}: </strong>{d.issued_by}</p>
                      <p>{d.how_to_get}</p>
                      {d.depends_on.length > 0 && <p>{u("needsFirst")}: {d.depends_on.join(", ")}</p>}
                    </>
                  )}
                </>
              ),
            }))}
          />
          {documents.note && <div className="doc-note"><CatalogNote text={documents.note} /></div>}
        </DocumentSection>
        <DocumentSection title={u("docPreparation")}>
          <InfoTable
            caption={u("docPreparation")}
            rows={[
              [u("docStage"), readiness.stage_label],
              [u("planScore"), <strong key="score">{readiness.score}/100</strong>],
              ...readiness.components.map((c): InfoRow => [u(`sc_${c.code}`), `${c.points}/${c.max_points}`]),
            ]}
          />
          <p className="doc-small">{readiness.note}</p>
        </DocumentSection>
        <DocumentSection title={u("docActionPlan")}>
          <ApplicationProcedure
            caption={u("docActionPlan")}
            steps={plan.action_plan.map((a) => ({ id: String(a.order), title: a.title, detail: a.detail }))}
          />
        </DocumentSection>
        <DocumentSection title={u("docProcedure")}>
          {/* Documents to arrange are already listed above, so only the official steps are repeated here. */}
          <ApplicationProcedure
            caption={u("docProcedure")}
            steps={plan.workflow.filter((s) => s.kind === "official_step").map((s) => ({ id: String(s.order), title: s.title, detail: s.detail }))}
          />
        </DocumentSection>
        <ImportantInstructions items={[u("confirmNotice"), u("applySubmitBody"), u("afterApplyBody")]} />
        <OfficialContactSection
          portal={access.portal}
          guideline={access.guideline_url}
          helpline={access.helpline}
          deadline={{ status: access.deadline_status, date: access.deadline_date, note: access.deadline_note }}
          sources={overview.sources}
        />
      </OfficialDocument>
    </div>
  );
}
