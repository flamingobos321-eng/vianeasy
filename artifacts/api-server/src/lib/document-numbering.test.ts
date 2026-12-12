import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { documentNumberBase, financialYear, nextSequence } from "./document-numbering";

describe("custom document numbering", () => {
  it("uses India’s April-to-March financial year", () => {
    assert.equal(financialYear("2026-03-31"), "2025-26");
    assert.equal(financialYear("2026-04-01"), "2026-27");
    assert.equal(documentNumberBase("INV", "2026-07-12", true), "INV/2026-27/");
  });

  it("continues after every issued or cancelled number and respects a higher start", () => {
    assert.equal(nextSequence(["INV-0001", "INV-0002", "INV-0005", "OLD-0009"], "INV-", 1), 6);
    assert.equal(nextSequence(["INV-0100"], "INV-", 25), 101);
    assert.equal(nextSequence(["INV/2025-26/0005", "INV/2024-25/0009"], "INV/2025-26/", 1), 6);
  });

  it("escapes custom prefixes before matching existing numbers", () => {
    assert.equal(nextSequence(["A+B-0004", "AB-0009"], "A+B-", 1), 5);
  });
});
