// The rules of the address form. The engine checks an order again with the same sentences.
import { buyer } from "../shop/prefs";

export type Field = keyof typeof buyer.value;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@.]+$/;

const RULES: [Field, (text: string) => string | false][] = [
  ["email", (t) => (!t ? "Tell us your email address." : !EMAIL.test(t) && "This email address is not complete.")],
  ["name", (t) => !t && "Tell us your name."],
  ["line1", (t) => !t && "Tell us your street and house number."],
  ["postcode", (t) => !t && "Tell us your postcode."],
  ["city", (t) => !t && "Tell us your city."],
  ["country", (t) => !t && "Tell us your country."],
];

/** One sentence for each field that is not right yet, in the order of the form. */
export const problemsOf = (form: Record<Field, string>): Partial<Record<Field, string>> =>
  Object.fromEntries(RULES.map(([field, rule]) => [field, rule(form[field].trim())]).filter(([, problem]) => problem));

export const SAMPLE: Record<Field, string> = { email: "sam.taylor@example.com", name: "Sam Taylor", line1: "14 Ruler Lane", line2: "", city: "Portland", region: "Oregon", postcode: "97205", country: "US" };

const CODES = "AE AT AU BE CA CH CZ DE DK ES FI FR GB GR IE IN IT JP KR MX NL NO NZ PL PT SE SG US ZA".split(" ");
const names = new Intl.DisplayNames("en", { type: "region" });
export const countryName = (code: string) => (CODES.includes(code) ? names.of(code)! : code);
export const COUNTRIES = CODES.map((code) => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name));
/** The country of the visitor's language setting, when we deliver there. */
export const homeCountry = () => { const code = navigator.language.split("-")[1]?.toUpperCase() ?? ""; return CODES.includes(code) ? code : ""; };
