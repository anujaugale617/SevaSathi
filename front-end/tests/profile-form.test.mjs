import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const ts = createRequire(import.meta.url)('typescript');
function load(path) {
  const output = {};
  new Function('exports', ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(output);
  return output;
}
const {EMPTY_FORM, toPayload, fromProfile, validate, STEP_FIELDS} = load('../src/lib/profileForm.ts');
const form = {...EMPTY_FORM, name:'Test Citizen', age:'24', occupations:['student'], state:'Maharashtra', district:'Pune', area:'urban', income:'200000', household:'4', consent:true, mobile:'9876543210', starkConsent:true, education:{level:'graduate', course:'BSc'}};
test('profile details round-trip without silently enabling save consent', () => {
  const restored = fromProfile(toPayload(form, 'mr'));
  assert.equal(restored.mobile, form.mobile);
  assert.equal(restored.starkConsent, true);
  assert.equal(restored.education.course, 'BSc');
  assert.equal(restored.consent, false);
  assert.deepEqual(validate(form), {});
});
test('validation targets the correct steps for contact and household errors', () => {
  const errors = validate({...form, mobile:'123', email:'bad', dependents:'5', consent:false});
  assert.ok(errors.mobile && errors.email && errors.dependents && errors.consent);
  assert.ok(STEP_FIELDS[0].includes('mobile'));
  assert.ok(STEP_FIELDS[3].includes('dependents'));
  assert.ok(STEP_FIELDS[6].includes('consent'));
});
test('other occupation requires details, income zero remains zero', () => {
  assert.ok(validate({...form, occupations:['other']}).otherWork);
  assert.equal(toPayload({...form, income:'0'}, 'hi').income.annual_household_income_inr, 0);
});
test('every onboarding step has English Hindi and Marathi copy', () => {
  const {onboardingText, onboardingSteps} = load('../src/lib/onboardingCopy.ts');
  assert.equal(onboardingSteps.length, 7);
  for(const key of onboardingSteps) for(const locale of ['en','hi','mr']) assert.ok(onboardingText(locale,key).length > 0);
});
