import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Demo } from "../routes/index";
import { sourceFiles } from "../lib/source-code";

describe("portfolio demo", () => {
  it("executes a fill, displays the four journal entries, and resets", () => {
    render(<Demo />);
    fireEvent.click(screen.getByRole("button", { name: "Submit limit order" }));
    expect(screen.getByRole("status")).toHaveTextContent("Executed 50 of 50 units");
    fireEvent.click(screen.getByRole("button", { name: "Journal" }));
    expect(screen.getAllByRole("row")).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: "Accounts" }));
    expect(screen.getAllByRole("row")).toHaveLength(9);
    fireEvent.click(screen.getByRole("button", { name: "Reset demo" }));
    fireEvent.click(screen.getByRole("button", { name: "Journal" }));
    expect(screen.getByText("No entries yet. Try a quick fill.")).toBeVisible();
  });

  it("bundles the actual ledger, tests and benchmark source files", () => {
    for (const name of ["AccountLedger.java", "PostgresIntegrationTest.java", "seed.sql", "compose.yml", "benchmark-results.json"]) {
      expect(sourceFiles.find(file => file.name === name)?.content.trim().length).toBeGreaterThan(0);
    }
  });
});
