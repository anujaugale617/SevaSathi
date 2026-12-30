"use client";

import React, { useState } from "react";
import { FALLBACK_METADATA as META } from "@/lib/constants";
import { fetchStarkBlueprint, validateDocumentUpload } from "@/lib/api";
import type { UiKey } from "@/lib/i18n/ui";
import { useLanguage } from "@/lib/LanguageContext";
import type { useProfileChoice } from "./ProfilePicker";
import { Notice, card, inputCls, secondaryBtn } from "./ui";
import { StarkAILoader } from "./StarkAILoader";
import { useStarkAIState } from "@/lib/useStarkAIState";

const ISSUES: Record<string, UiKey> = {
  name_mismatch: "is_name",
  dob_mismatch: "is_date",
  address_mismatch: "is_address",
  expired: "is_expired",
};
const MAX_BYTES = 2 * 1024 * 1024;
const EMPTY = { name: "", dob: "", district: "", expiry: "" };

type Result = { tone: "good" | "warn" | "bad"; lines: string[] };

export function DocumentTools({ subject, schemeId }: {
  subject: ReturnType<typeof useProfileChoice>["subject"];
  schemeId: string;
}) {
  const { locale, pick, u } = useLanguage();
  const [documentId, setDocumentId] = useState("income_certificate");
  const [details, setDetails] = useState(EMPTY);
  const [hashes, setHashes] = useState<string[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const { state: processing, manager } = useStarkAIState();

  const run = async (work: () => Promise<Result>) => {
    if (manager.getSnapshot().active) return;
    const requestId = manager.begin("documents");
    setBusy(true);
    setResult(null);
    try {
      const next = await work();
      if (!manager.isCurrent(requestId)) return;
      setResult(next);
      if (next.tone === "bad") manager.fail(requestId);
      else manager.complete(requestId);
    } catch (err) {
      if (!manager.isCurrent(requestId)) return;
      manager.fail(requestId);
      setResult({ tone: "bad", lines: [(err as Error).message] });
    } finally {
      if (manager.getSnapshot().requestId === requestId) setBusy(false);
    }
  };

  const compare = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const data = await fetchStarkBlueprint(
        {
          ...subject,
          scheme_id: schemeId,
          preferred_language: locale,
          document_evidence: [
            {
              document_id: documentId,
              status: "available",
              provenance: "self_reported",
              holder_name: details.name.trim() || null,
              date_of_birth: details.dob || null,
              address_district: details.district.trim() || null,
              expiry_date: details.expiry || null,
            },
          ],
        },
        locale
      );
      const issues = data.document_intelligence.issues.filter((i) => i.document_ids.includes(documentId));
      return issues.length
        ? { tone: "warn", lines: [u("docDiffers"), ...issues.map((i) => u(ISSUES[i.issue_type] ?? "is_other"))] }
        : { tone: "good", lines: [u("docMatches")] };
    });
  };

  const checkFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_BYTES) return setResult({ tone: "bad", lines: [u("fileBad")] });
    run(async () => {
      const content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error(u("fileBad")));
        reader.readAsDataURL(file);
      });
      const res = await validateDocumentUpload(
        {
          document_id: documentId,
          filename: file.name,
          content_type: file.type || "application/octet-stream",
          content_base64: content,
          existing_hashes: hashes,
        },
        locale
      );
      if (res.is_duplicate) return { tone: "warn", lines: [u("fileDuplicate")] };
      if (!res.valid) return { tone: "bad", lines: [u("fileBad")] };
      setHashes((h) => [...h, res.sha256]);
      return { tone: "good", lines: [u("fileOk")] };
    });
  };

  const field = (key: keyof typeof EMPTY, label: string, type: string) => (
    <label className="block font-semibold text-ink">
      {label}
      <input
        type={type}
        value={details[key]}
        maxLength={100}
        onChange={(e) => setDetails((d) => ({ ...d, [key]: e.target.value }))}
        className={`${inputCls} font-normal`}
      />
    </label>
  );

  return (
    <details className={card}>
      <summary className="min-h-11 cursor-pointer py-2 text-lg font-bold text-ink">{u("docTools")}</summary>
      <div className="space-y-5 pt-3">
        <p className="text-ink-muted">{u("docToolsBody")}</p>
        <label className="block font-semibold text-ink">
          {u("document")}
          <select value={documentId} onChange={(e) => setDocumentId(e.target.value)} className={`${inputCls} font-normal`}>
            {META.document_types.map((d) => <option key={d.id} value={d.id}>{pick(d.label)}</option>)}
          </select>
        </label>
        {/* STARK's answers hold no name or birth date to compare with. */}
        {!("facts" in subject) && <form onSubmit={compare} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {field("name", u("nameOnDoc"), "text")}
            {field("dob", u("dobOnDoc"), "date")}
            {field("district", u("districtOnDoc"), "text")}
            {field("expiry", u("expiryOnDoc"), "date")}
          </div>
          <button type="submit" disabled={busy || !Object.values(details).some(Boolean)} className={secondaryBtn}>{u("compareDoc")}</button>
        </form>}
        <label className="block font-semibold text-ink">
          {u("uploadLabel")}
          <input type="file" accept=".pdf,.jpg,.jpeg,.png" disabled={busy} onChange={checkFile} className={`${inputCls} font-normal`} />
        </label>
        <div role="status">
          <StarkAILoader state={processing} />
          {result && <Notice tone={result.tone}>{result.lines.map((line) => <p key={line}>{line}</p>)}</Notice>}
        </div>
      </div>
    </details>
  );
}
