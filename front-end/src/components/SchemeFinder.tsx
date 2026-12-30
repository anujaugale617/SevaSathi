"use client";

import React, { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLanguage } from "@/lib/LanguageContext";
import { EligibilityCheck } from "./EligibilityCheck";
import { SchemeBrowser } from "./SchemeBrowser";
import { Tabs } from "./ui";

export function SchemeFinder() {
  const { u } = useLanguage();
  const params = useSearchParams();
  const [tab, setTab] = useState<"browse" | "finder">(params.get("tab") === "finder" ? "finder" : "browse");
  const [schemeId, setSchemeId] = useState<string | null>(params.get("tab") === "finder" ? params.get("scheme") : null);

  return (
    <div className="space-y-6">
      <Tabs
        label={u("schemesTitle")}
        active={tab}
        onChange={(id) => {
          setSchemeId(null);
          setTab(id);
        }}
        tabs={[{ id: "browse", label: u("tabBrowse") }, { id: "finder", label: u("tabCheck") }]}
      />
      {tab === "browse" ? (
        <SchemeBrowser
          onCheck={(id) => {
            setSchemeId(id);
            setTab("finder");
            window.scrollTo({ top: 0 });
          }}
        />
      ) : (
        <EligibilityCheck schemeId={schemeId} onClearScheme={() => setSchemeId(null)} />
      )}
    </div>
  );
}
