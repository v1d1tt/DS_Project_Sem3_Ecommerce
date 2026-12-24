import { describe, expect, it, vi } from "vitest";
import { COUNTRIES, countryName, homeCountry, problemsOf, SAMPLE } from "./address";

const empty = { email: "", name: "", line1: "", line2: "", city: "", region: "", postcode: "", country: "" };

describe("the address form", () => {
  it("needs six fields and names each one in its message", () =>
    expect(problemsOf(empty)).toEqual({
      email: "Tell us your email address.", name: "Tell us your name.", line1: "Tell us your street and house number.",
      city: "Tell us your city.", postcode: "Tell us your postcode.", country: "Tell us your country.",
    }));
  it("starts with the field that stands first in the form", () => expect(Object.keys(problemsOf(empty))).toEqual(["email", "name", "line1", "postcode", "city", "country"]));
  it("takes spaces only as empty", () => expect(Object.keys(problemsOf({ ...SAMPLE, name: "   ", postcode: "\t" }))).toEqual(["name", "postcode"]));
  it("has no problem with the sample address, with no second line and no region", () => expect(problemsOf({ ...SAMPLE, line2: "", region: "" })).toEqual({}));
  it.each(["a@b.co", " sam.taylor+1@mail.example.co.uk ", "o'brien@x.ie"])("takes %s as an email address", (email) => expect(problemsOf({ ...SAMPLE, email })).toEqual({}));
  it.each(["sam", "sam@", "@example.com", "sam@example", "sam@example.", "sam@.com", "sam taylor@example.com", "a@b@c.com"])("says that the email address %s is not complete", (email) =>
    expect(problemsOf({ ...SAMPLE, email })).toEqual({ email: "This email address is not complete." }));
  it.each([["97205", "US"], [" 97205-1234 ", "US"], ["SW1A 1AA", "GB"], ["K1A-0B1", "CA"], ["100 0001", "JP"], ["10115", ""]])("takes %s as a postcode in %s", (postcode, country) => expect(problemsOf({ ...SAMPLE, postcode, country }).postcode).toBeUndefined());
  it.each(["!", "9720", "972055", "97205-12", "SW1A 1AA"])("asks for five digits in the United States, not %s", (postcode) => expect(problemsOf({ ...SAMPLE, postcode })).toEqual({ postcode: "A postcode in the United States has five digits, for example 97205." }));
  it.each(["!", "1", "--", "10115!"])("does not take %s as a postcode in another country", (postcode) => expect(problemsOf({ ...SAMPLE, country: "DE", postcode })).toEqual({ postcode: "Type your postcode with letters and digits only." }));
});

describe("countries", () => {
  it("lists each country one time, sorted by name", () => {
    expect(new Set(COUNTRIES.map((c) => c.code)).size).toBe(COUNTRIES.length);
    expect(COUNTRIES.map((c) => c.name)).toEqual(COUNTRIES.map((c) => c.name).sort((a, b) => a.localeCompare(b)));
  });
  it("names a known code and keeps an unknown one", () => expect([countryName("US"), countryName("XX")]).toEqual(["United States", "XX"]));
  it.each([["de-AT", "AT"], ["en-us", "US"], ["en", ""], ["pt-BR", ""]])("takes the home country from the language %s as '%s'", (language, code) => {
    vi.spyOn(navigator, "language", "get").mockReturnValue(language);
    expect(homeCountry()).toBe(code);
    vi.restoreAllMocks();
  });
});
