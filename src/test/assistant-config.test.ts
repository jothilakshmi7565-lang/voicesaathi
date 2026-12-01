import { describe, expect, it } from "vitest";

import { languageOptions } from "@/lib/assistant-config";

describe("Voice Saathi language support", () => {
  it("includes Tamil, English, and Hindi", () => {
    expect(languageOptions.map(({ code }) => code)).toEqual(["ta", "en", "hi"]);
  });
});