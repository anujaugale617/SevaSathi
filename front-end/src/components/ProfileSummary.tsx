"use client";
import { useLanguage } from "@/lib/LanguageContext";
import { onboardingText } from "@/lib/onboardingCopy";
import { FALLBACK_METADATA as META } from "@/lib/constants";
import type { UniversalCitizenProfileInput } from "@/types/profile";
import type { UiKey } from "@/lib/i18n/ui";

/** Shared read-only review: every collected answer has a visible label. */
export function ProfileSummary({ profile: p }: { profile: UniversalCitizenProfileInput }) {
  const { locale, t, u, pick } = useLanguage();
  const f = t.profile.fields;
  const c = (key: Parameters<typeof onboardingText>[1]) => onboardingText(locale, key);
  const yes = (value: boolean | undefined) => u(value ? "yes" : "no");
  const names = (ids: string[], options: typeof META.occupations) => options.filter(o => ids.includes(o.id)).map(o => pick(o.label)).join(", ");
  const rows: Array<{ title: string; values: Array<[string, string | number | null | undefined]> }> = [
    { title: c("personal"), values: [
      [c("fullName"), p.display_name], [f.dob, p.date_of_birth], [f.age, p.age],
      [c("mobile"), p.details?.mobile], [c("email"), p.details?.email],
      [c("gender"), p.details?.gender ? c(p.details.gender) : null],
      [c("language"), {en:"English",hi:"हिन्दी",mr:"मराठी"}[p.preferred_language]],
    ]},
    { title: c("address"), values: [
      [f.state,p.location.state], [f.district,p.location.district], [f.subDistrict,p.location.sub_district],
      [f.villageCity,p.location.village_or_city], [f.pincode,p.location.pincode], [c("residential"),p.details?.address],
      [f.areaType,p.location.area_type === "rural" ? f.rural : f.urban],
    ]},
    { title: c("education"), values: [
      [f.occupationsLabel,names(p.occupations,META.occupations)], [f.customOccupation,p.custom_occupation],
      [c("employment"),p.details?.employment_status ? c(p.details.employment_status) : null],
      [c("qualification"),p.education ? c(p.education.level) : null], [c("course"),p.education?.course],
    ]},
    { title: c("family"), values: [
      [f.householdSize,p.family.household_size], [f.dependentsCount,p.family.dependents_count],
      [f.childrenCount,p.family.children_count], [f.seniorCount,p.family.senior_members_count],
      [f.maritalStatus,u(("ms_" + p.family.marital_status) as UiKey)],
      [c("structure"),p.details?.household_structure ? c(p.details.household_structure) : null],
      [f.singleParentLabel,yes(p.family.is_single_parent_household)],
    ]},
    { title: c("finance"), values: [
      [f.annualIncome,p.income.annual_household_income_inr == null ? null : "₹" + p.income.annual_household_income_inr.toLocaleString("en-IN")],
      [f.incomeBracket,p.income.income_bracket ? ({under_100k:u("under")+" ₹1,00,000", "100k_to_250k":"₹1,00,000–₹2,50,000", "250k_to_500k":"₹2,50,000–₹5,00,000", "500k_to_800k":"₹5,00,000–₹8,00,000",above_800k:u("above")+" ₹8,00,000"}[p.income.income_bracket]) : null],
      [c("source"),p.details?.income_source], [f.rationCard,u(("rc_" + p.income.ration_card_type) as UiKey)],
      [f.bplLabel,yes(p.income.has_bpl_status)], [f.taxPayerLabel,yes(p.income.is_income_tax_payer)],
    ]},
    { title: c("schemes"), values: [
      [f.categoriesLabel,names(p.citizen_categories,META.citizen_categories)],
      [f.pwdFamilyLabel,p.details?.sensitive_consent ? yes(p.family.has_person_with_disability_in_family) : null],
      ...p.documents.map(d => [names([d.document_id], META.document_types), u(d.status)] as [string,string]),
    ]},
  ];
  return <div className="space-y-6">{rows.map(section => <section key={section.title} className="border-t border-line pt-4"><h3 className="mb-3 text-lg font-semibold text-brand">{section.title}</h3><dl className="grid gap-4 sm:grid-cols-2">{section.values.map(([label,value]) => <div key={label}><dt className="text-sm text-ink-muted">{label}</dt><dd className="break-words text-ink">{value === "" || value == null ? "—" : String(value)}</dd></div>)}</dl></section>)}</div>;
}
