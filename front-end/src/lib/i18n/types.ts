export interface Dictionary {
  errors: {
    unreachable: string; timeout: string; invalid: string; server: string;
    access: string; notFound: string; tooLarge: string; rateLimited: string;
    aiUnavailable: string; retry: string; fieldInvalid: string;
  };
  brand: {
    name: string;
    tagline: string;
    badge: string;
  };
  nav: {
    home: string;
    profile: string;
    schemes: string;
    stark: string;
    languageLabel: string;
  };
  profile: {
    privacyBanner: string;
    stepLabels: [string, string, string, string, string, string];
    backBtn: string;
    nextBtn: string;
    saveBtn: string;
    savingBtn: string;
    resetBtn: string;
    fields: {
      displayName: string;
      displayNameHint: string;
      entryMode: string;
      entryCitizen: string;
      entryCsc: string;
      cscCode: string;
      dob: string;
      age: string;
      ageDerivedHint: string;
      categoriesLabel: string;
      categoriesHint: string;
      occupationsLabel: string;
      occupationsHint: string;
      customOccupation: string;
      state: string;
      district: string;
      subDistrict: string;
      villageCity: string;
      areaType: string;
      rural: string;
      urban: string;
      pincode: string;
      annualIncome: string;
      incomeBracket: string;
      rationCard: string;
      bplLabel: string;
      taxPayerLabel: string;
      householdSize: string;
      maritalStatus: string;
      dependentsCount: string;
      childrenCount: string;
      seniorCount: string;
      pwdFamilyLabel: string;
      singleParentLabel: string;
      documentsHint: string;
    };
  };
}
