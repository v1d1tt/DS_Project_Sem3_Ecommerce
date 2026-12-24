// The rules of the address form. The engine checks again that nothing is missing, with the same sentences.
import { buyer } from "../shop/prefs";

export type Field = keyof typeof buyer.value;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@.]+$/;

/** Five digits, or five and four, in the United States. Elsewhere letters and digits, with single spaces or hyphens between them. */
const POSTCODE = { us: /^\d{5}(-\d{4})?$/, other: /^[a-z\d]+([ -][a-z\d]+)*$/i };
const postcode = (text: string, country: string) => {
  if (!text) return "Enter your postcode.";
  if (country === "US") return !POSTCODE.us.test(text) && "A US ZIP code has five digits, for example 97205.";
  return !(text.length > 1 && POSTCODE.other.test(text)) && "Use only letters and digits in your postcode.";
};

const RULES: [Field, (text: string, country: string) => string | false][] = [
  ["email", (t) => (!t ? "Enter your email address." : !EMAIL.test(t) && "Enter a complete email address, for example kim@example.com.")],
  ["name", (t) => !t && "Enter your full name."],
  ["line1", (t) => !t && "Enter your street and house number."],
  ["postcode", postcode],
  ["city", (t) => !t && "Enter your city."],
  ["country", (t) => !t && "Choose your country."],
];

/** One sentence for each field that is not right yet, in the order of the form. */
export const problemsOf = (form: Record<Field, string>): Partial<Record<Field, string>> =>
  Object.fromEntries(RULES.map(([field, rule]) => [field, rule(form[field].trim(), form.country)]).filter(([, problem]) => problem));

export const SAMPLE: Record<Field, string> = { email: "sam.taylor@example.com", name: "Sam Taylor", line1: "14 Ruler Lane", line2: "", city: "Portland", region: "Oregon", postcode: "97205", country: "US" };

const CODES = "AE AT AU BE CA CH CZ DE DK ES FI FR GB GR IE IN IT JP KR MX NL NO NZ PL PT SE SG US ZA".split(" ");
const names = new Intl.DisplayNames("en", { type: "region" });
export const countryName = (code: string) => (CODES.includes(code) ? names.of(code)! : code);
export const COUNTRIES = CODES.map((code) => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name));
/** The country of the visitor's language setting, when we deliver there. */
export const homeCountry = () => { const code = navigator.language.split("-")[1]?.toUpperCase() ?? ""; return CODES.includes(code) ? code : ""; };
