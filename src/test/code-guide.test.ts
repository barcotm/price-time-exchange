import { describe, expect, it } from "vitest";
import { guideInputSchema, numberedSourceContext, validateGuideAnswer } from "../lib/code-guide";

const files = [{ path: "OrderBook.java", content: "// maker price\nsettle(level.price);\nreturn filled;" }];
const result = { answer: "Trades use the maker price [1].", supported: true, references: [{ path: "OrderBook.java", start: 1, end: 2, quote: "settle(level.price);" }] };

describe("File-grounded code guide", () => {
  it("accepts a cited answer only with real file and line evidence", () => {
    expect(validateGuideAnswer(result, files)).toEqual(result);
  });
  it("rejects invented file paths", () => {
    expect(() => validateGuideAnswer({ ...result, references: [{ ...result.references[0], path: "Secret.java" }] }, files)).toThrow();
  });
  it("rejects out-of-range and reversed line references", () => {
    for (const range of [{ start: 1, end: 9 }, { start: 3, end: 1 }]) {
      expect(() => validateGuideAnswer({ ...result, references: [{ ...result.references[0], ...range }] }, files)).toThrow();
    }
  });
  it("rejects quotes not present in the cited range", () => {
    expect(() => validateGuideAnswer({ ...result, references: [{ ...result.references[0], quote: "settle(incoming.price);" }] }, files)).toThrow();
  });
  it("rejects supported answers without sources or with invalid citation markers", () => {
    expect(() => validateGuideAnswer({ ...result, references: [] }, files)).toThrow();
    expect(() => validateGuideAnswer({ ...result, answer: "Maker price [2]." }, files)).toThrow();
    expect(() => validateGuideAnswer({ ...result, answer: "Maker price." }, files)).toThrow();
  });
  it("allows an honest unsupported answer without invented references", () => {
    expect(validateGuideAnswer({ answer: "The files do not establish that.", supported: false, references: [] }, files).supported).toBe(false);
  });
  it("numbers actual source lines and keeps file content as data", () => {
    const context = JSON.parse(numberedSourceContext(files));
    expect(context.path).toBe("OrderBook.java");
    expect(context.lines[1]).toEqual({ line: 2, text: "settle(level.price);" });
  });
  it("bounds questions and rejects user-selected model parameters", () => {
    expect(guideInputSchema.safeParse({ question: " ", file: "OrderBook.java" }).success).toBe(false);
    expect(guideInputSchema.safeParse({ question: "x".repeat(1201), file: "OrderBook.java" }).success).toBe(false);
    expect(guideInputSchema.safeParse({ question: "How?", file: "OrderBook.java", model: "other" }).success).toBe(false);
  });
});