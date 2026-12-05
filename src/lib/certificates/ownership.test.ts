import { describe, expect, it } from "vitest";

import { certificateBelongsTo } from "@/lib/certificates/ownership";

describe("certificateBelongsTo", () => {
  it("accepts the volunteer whose profile address it was opened under", () => {
    expect(certificateBelongsTo({ volunteerUsername: "aziza_k" }, "aziza_k")).toBe(
      true,
    );
  });

  it("ignores the case of the address", () => {
    expect(certificateBelongsTo({ volunteerUsername: "aziza_k" }, "Aziza_K")).toBe(
      true,
    );
  });

  it("refuses a certificate that belongs to another volunteer", () => {
    expect(certificateBelongsTo({ volunteerUsername: "bekzod_t" }, "aziza_k")).toBe(
      false,
    );
    expect(certificateBelongsTo({ volunteerUsername: "aziza_k" }, "aziza_kx")).toBe(
      false,
    );
  });

  it("refuses a certificate whose volunteer keeps their profile hidden", () => {
    expect(certificateBelongsTo({ volunteerUsername: null }, "aziza_k")).toBe(false);
  });
});
