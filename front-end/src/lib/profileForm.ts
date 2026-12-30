import type { CitizenFacts } from "@/types/interview";
import type {
  AreaType,
  DocumentStatus,
  EducationInfo,
  IncomeBracket,
  LocaleCode,
  MaritalStatus,
  RationCardType,
  UniversalCitizenProfileInput,
} from "@/types/profile";
import type { UiKey } from "./i18n/ui";

export interface ProfileForm {
  mobile: string;
  email: string;
  gender: "" | "female" | "male" | "other";
  address: string;
  employment: "" | "student" | "employed" | "self_employed" | "unemployed" | "retired" | "other";
  incomeSource: string;
  householdStructure: "" | "single" | "nuclear" | "joint" | "other";
  starkConsent: boolean;
  sensitiveConsent: boolean;
  assisted: boolean;
  centre: string;
  name: string;
  dob: string;
  age: string;
  categories: string[];
  occupations: string[];
  otherWork: string;
  state: string;
  district: string;
  subDistrict: string;
  village: string;
  area: AreaType | "";
  pincode: string;
  income: string;
  bracket: IncomeBracket | "";
  ration: RationCardType;
  bpl: boolean;
  taxPayer: boolean;
  household: string;
  marital: MaritalStatus;
  dependents: string;
  children: string;
  seniors: string;
  disability: boolean;
  singleParent: boolean;
  education: EducationInfo | null; // Told to STARK; the form keeps it unchanged.
  documents: Record<string, DocumentStatus>;
  consent: boolean;
}

export type FormErrors = Partial<Record<keyof ProfileForm, UiKey>>;

export const EMPTY_FORM: ProfileForm = {
  mobile: "", email: "", gender: "", address: "", employment: "", incomeSource: "", householdStructure: "", starkConsent: false, sensitiveConsent: false,
  assisted: false, centre: "", name: "", dob: "", age: "",
  categories: [], occupations: [], otherWork: "",
  state: "", district: "", subDistrict: "", village: "", area: "", pincode: "",
  income: "", bracket: "", ration: "unknown", bpl: false, taxPayer: false,
  household: "", marital: "prefer_not_to_say", dependents: "0", children: "0", seniors: "0",
  disability: false, singleParent: false, education: null,
  documents: {}, consent: false,
};

/** Which step each answer is on, so a problem can be shown where it is fixed. */
export const STEP_FIELDS: Array<Array<keyof ProfileForm>> = [
  ["centre", "name", "dob", "age", "mobile", "email"],
  ["state", "district", "subDistrict", "village", "area", "pincode", "address"],
  ["occupations", "otherWork", "education", "employment"],
  ["household", "marital", "dependents", "children", "seniors"],
  ["income", "bracket", "ration", "incomeSource"],
  ["categories", "documents", "sensitiveConsent"],
  ["consent"],
];

const BRACKETS: Record<IncomeBracket, [number, number]> = {
  under_100k: [0, 100000],
  "100k_to_250k": [100000, 250000],
  "250k_to_500k": [250000, 500000],
  "500k_to_800k": [500000, 800000],
  above_800k: [800000, Infinity],
};

export function ageFromDob(dob: string): number | null {
  const born = new Date(`${dob}T00:00:00`);
  if (!dob || Number.isNaN(born.getTime())) return null;
  const now = new Date();
  const hadBirthday =
    now.getMonth() > born.getMonth() || (now.getMonth() === born.getMonth() && now.getDate() >= born.getDate());
  return now.getFullYear() - born.getFullYear() - (hadBirthday ? 0 : 1);
}

const whole = (text: string, min: number, max: number) => /^\d+$/.test(text) && +text >= min && +text <= max;

export function validate(f: ProfileForm): FormErrors {
  const e: FormErrors = {};
  if (!f.name.trim()) e.name = "fixThis";
  if (f.mobile && !/^[6-9][0-9]{9}$/.test(f.mobile)) e.mobile = "fixThis";
  if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) e.email = "fixThis";
  if (f.dob) {
    const age = ageFromDob(f.dob);
    if (age === null || age < 0 || age > 120) e.dob = "needAge";
  } else if (!whole(f.age, 0, 120)) e.age = "needAge";
  if (!f.occupations.length) e.occupations = "needWork";
  if (f.occupations.includes("other") && f.otherWork.trim().length < 2) e.otherWork = "needCustom";
  if (!f.state) e.state = "needState";
  if (f.district.trim().length < 2) e.district = "needDistrict";
  if (!f.area) e.area = "needArea";
  if (f.pincode && !/^\d{6}$/.test(f.pincode)) e.pincode = "badPincode";
  if (!f.income && !f.bracket) e.income = "needIncome";
  else if (f.income && !whole(f.income, 0, 50_000_000)) e.income = "needIncome";
  else if (f.income && f.bracket) {
    const [low, high] = BRACKETS[f.bracket];
    if (+f.income < low || +f.income > high) e.bracket = "incomeMismatch";
  }
  if (!whole(f.household, 1, 30)) e.household = "badHousehold";
  else {
    const size = +f.household;
    if (!whole(f.dependents, 0, Math.min(29, size))) e.dependents = "badMembers";
    if (!whole(f.children, 0, Math.min(20, size))) e.children = "badMembers";
    else if (!whole(f.seniors, 0, Math.min(20, size - +f.children))) e.seniors = "badMembers";
  }
  if (!f.consent) e.consent = "needConsent";
  return e;
}

export function toPayload(f: ProfileForm, locale: LocaleCode): UniversalCitizenProfileInput {
  return {
    details: { mobile: f.mobile || null, email: f.email || null, gender: f.gender || null, address: f.address || null, employment_status: f.employment || null, income_source: f.incomeSource || null, household_structure: f.householdStructure || null, stark_consent: f.starkConsent, sensitive_consent: f.sensitiveConsent },
    display_name: f.name.trim() || null,
    preferred_language: locale,
    entry_mode: f.assisted ? "csc_operator" : "citizen",
    csc_center_code: f.assisted ? f.centre.trim() || null : null,
    date_of_birth: f.dob || null,
    age: f.dob ? null : Number(f.age),
    citizen_categories: f.categories,
    occupations: f.occupations,
    custom_occupation: f.occupations.includes("other") ? f.otherWork.trim() : null,
    location: {
      state: f.state,
      district: f.district.trim(),
      sub_district: f.subDistrict.trim() || null,
      village_or_city: f.village.trim() || null,
      area_type: f.area || "rural",
      pincode: f.pincode || null,
    },
    income: {
      annual_household_income_inr: f.income ? Number(f.income) : null,
      income_bracket: f.bracket || null,
      ration_card_type: f.ration,
      has_bpl_status: f.bpl,
      is_income_tax_payer: f.taxPayer,
    },
    family: {
      household_size: Number(f.household),
      marital_status: f.marital,
      dependents_count: Number(f.dependents),
      children_count: Number(f.children),
      senior_members_count: Number(f.seniors),
      has_person_with_disability_in_family: f.disability,
      is_single_parent_household: f.singleParent,
    },
    education: f.education,
    documents: Object.entries(f.documents)
      .filter(([id]) => f.sensitiveConsent || !["caste_certificate", "disability_certificate"].includes(id))
      .map(([document_id, status]) => ({ document_id, status })),
    consent_acknowledged: f.consent,
  };
}

export function fromProfile(p: UniversalCitizenProfileInput): ProfileForm {
  return {
    mobile: p.details?.mobile ?? "", email: p.details?.email ?? "", gender: p.details?.gender ?? "", address: p.details?.address ?? "", employment: p.details?.employment_status ?? "", incomeSource: p.details?.income_source ?? "", householdStructure: p.details?.household_structure ?? "", starkConsent: p.details?.stark_consent ?? false, sensitiveConsent: p.details?.sensitive_consent ?? false,
    assisted: p.entry_mode === "csc_operator",
    centre: p.csc_center_code ?? "",
    name: p.display_name ?? "",
    dob: p.date_of_birth ?? "",
    age: String(p.age ?? ""),
    categories: p.citizen_categories,
    occupations: p.occupations,
    otherWork: p.custom_occupation ?? "",
    state: p.location.state,
    district: p.location.district,
    subDistrict: p.location.sub_district ?? "",
    village: p.location.village_or_city ?? "",
    area: p.location.area_type,
    pincode: p.location.pincode ?? "",
    income: String(p.income.annual_household_income_inr ?? ""),
    bracket: p.income.income_bracket ?? "",
    ration: p.income.ration_card_type,
    bpl: p.income.has_bpl_status,
    taxPayer: p.income.is_income_tax_payer,
    household: String(p.family.household_size),
    marital: p.family.marital_status,
    dependents: String(p.family.dependents_count),
    children: String(p.family.children_count),
    seniors: String(p.family.senior_members_count),
    disability: p.family.has_person_with_disability_in_family,
    singleParent: p.family.is_single_parent_household,
    education: p.education ?? null,
    documents: Object.fromEntries(p.documents.map((d) => [d.document_id, d.status])),
    consent: false, // Permission is asked again for every save.
  };
}

/** What STARK can reuse from a saved profile, so it does not ask again. */
export function factsFromProfile(p: UniversalCitizenProfileInput): CitizenFacts {
  const groups = p.citizen_categories;
  const ration = p.income.ration_card_type;
  return {
    age: p.age ?? (p.date_of_birth ? ageFromDob(p.date_of_birth) : null),
    state: p.location.state,
    district: p.location.district,
    area_type: p.location.area_type,
    gender: p.details?.gender ?? (groups.includes("women") ? "female" : null),
    marital_status: p.family.marital_status === "prefer_not_to_say" ? null : p.family.marital_status,
    occupations: p.occupations,
    custom_occupation: p.custom_occupation,
    annual_income: p.income.annual_household_income_inr,
    income_bracket: p.income.annual_household_income_inr == null ? p.income.income_bracket : null,
    ration_card: ration === "unknown" ? null : ration,
    income_tax_payer: p.income.is_income_tax_payer,
    household_size: p.family.household_size,
    dependents: p.family.dependents_count,
    education_level: p.education?.level,
    course: p.education?.course,
    course_year: p.education?.year,
    institution_type: p.education?.institution_type,
    disability: groups.includes("persons_with_disabilities") ? true : null,
    documents: Object.fromEntries(p.documents.map((d) => [d.document_id, d.status])),
  };
}

const AGE_GROUPS = ["children_adolescents", "senior_citizens"];

/** Puts STARK's facts into the profile form. `base` keeps answers STARK never asks about. */
export function formFromFacts(facts: CitizenFacts, groups: string[], base: ProfileForm = EMPTY_FORM): ProfileForm {
  const age = facts.age == null ? base.age : String(facts.age);
  const income = facts.annual_income;
  return {
    ...base,
    dob: base.dob && String(ageFromDob(base.dob)) === age ? base.dob : "",
    age,
    categories: [...new Set([...base.categories.filter((c) => !AGE_GROUPS.includes(c)), ...groups])],
    occupations: facts.occupations?.length ? facts.occupations : base.occupations,
    otherWork: facts.custom_occupation ?? base.otherWork,
    state: facts.state ?? base.state,
    district: facts.district ?? base.district,
    area: facts.area_type ?? base.area,
    income: income != null ? String(income) : facts.income_bracket || facts.income_at_most != null ? "" : base.income,
    bracket: income != null ? "" : facts.income_bracket ?? (facts.income_at_most != null ? "" : base.bracket),
    ration: facts.ration_card ?? base.ration,
    bpl: facts.ration_card ? ["bpl", "aay"].includes(facts.ration_card) : base.bpl,
    taxPayer: facts.income_tax_payer ?? base.taxPayer,
    household: facts.household_size ? String(facts.household_size) : base.household,
    marital: facts.marital_status ?? base.marital,
    dependents: facts.dependents != null ? String(facts.dependents) : base.dependents,
    disability: facts.disability || base.disability,
    education: facts.education_level
      ? {
          level: facts.education_level,
          course: facts.course ?? null,
          year: facts.course_year ?? null,
          institution_type: facts.institution_type ?? null,
        }
      : base.education,
    documents: { ...base.documents, ...facts.documents },
  };
}

const SERVER_FIELDS: Record<string, keyof ProfileForm> = {
  "details.mobile": "mobile", "details.email": "email", "details.address": "address",
  "details.income_source": "incomeSource", "education.course": "education",
  csc_center_code: "centre", display_name: "name", date_of_birth: "dob", age: "age",
  citizen_categories: "categories", occupations: "occupations", custom_occupation: "otherWork",
  "location.state": "state", "location.district": "district", "location.sub_district": "subDistrict",
  "location.village_or_city": "village", "location.pincode": "pincode",
  "income.annual_household_income_inr": "income", "income.income_bracket": "bracket",
  family: "household", "family.household_size": "household", "family.dependents_count": "dependents",
  "family.children_count": "children", "family.senior_members_count": "seniors",
};

export function serverErrors(fields: Array<{ field: string }>): FormErrors {
  const e: FormErrors = {};
  for (const { field } of fields) {
    const name = SERVER_FIELDS[field];
    if (name) e[name] = "fixThis";
  }
  return e;
}
