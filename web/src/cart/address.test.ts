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
  it.each(["97205", "SW1A 1AA", "K1A-0B1", "100 0001"])("takes %s as a postcode", (postcode) => expect(problemsOf({ ...SAMPLE, postcode })).toEqual({}));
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
