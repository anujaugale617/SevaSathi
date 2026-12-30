"use client";

import React, { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useSavedProfiles } from "@/lib/profiles";
import { EMPTY_FORM, type ProfileForm } from "@/lib/profileForm";
import { ProfileFormSteps } from "./ProfileFormSteps";
import { SavedProfileView } from "./SavedProfileView";

/** Shows the saved profile when this browser has one, otherwise the form. */
export function ProfileWizard() {
  const params = useSearchParams();
  const saved = useSavedProfiles();
  const assisted = params.get("mode") === "csc_operator";
  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState(assisted);
  const [editing, setEditing] = useState<{ id: string; form: ProfileForm; step?: number } | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const current = saved.find((p) => p.id === selected) ?? saved[0];
  const done = (id: string) => {
    setSelected(id);
    setAdding(false);
    setEditing(null);
    setJustSaved(true);
    window.scrollTo({ top: 0 });
  };

  if (editing) {
    return (
      <ProfileFormSteps initial={editing.form} initialStep={editing.step} profileId={editing.id} onSaved={done} onCancel={() => setEditing(null)} />
    );
  }
  if (adding || !current) {
    return (
      <ProfileFormSteps
        initial={{ ...EMPTY_FORM, assisted, centre: params.get("csc")?.slice(0, 24) ?? "" }}
        onSaved={done}
        onCancel={current ? () => setAdding(false) : undefined}
      />
    );
  }
  return (
    <SavedProfileView
      key={current.id}
      current={current}
      saved={saved}
      justSaved={justSaved}
      onSelect={(id) => {
        setSelected(id);
        setJustSaved(false);
      }}
      onEdit={(form, step) => {
        setEditing({ id: current.id, form, step });
        setJustSaved(false);
      }}
      onNew={() => {
        setAdding(true);
        setJustSaved(false);
      }}
    />
  );
}
