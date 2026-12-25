/** Import the actual reference files as text, never execute them in the web app.
 * Glob imports include new tests and source files automatically without stale copies.
 */
const files = import.meta.glob(
  [
    "../../reference-engine/*.md",
    "../../reference-engine/*.py",
    "../../reference-engine/*.xml",
    "../../reference-engine/*.sql",
    "../../reference-engine/*.yml",
    "../../reference-engine/*.yaml",
    "../../reference-engine/benchmark-results.json",
    "../../reference-engine/src/**/*.java",
  ],
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;

const groupOrder = [
  "Matching core",
  "Account ledger",
  "Event buffer",
  "Persistence",
  "TCP & tooling",
  "Tests",
];
const languages: Record<string, string> = {
  java: "Java",
  py: "Python",
  sql: "SQL",
  xml: "XML",
  md: "Markdown",
  yaml: "YAML",
  yml: "YAML",
  json: "JSON",
};

export const sourceFiles = Object.entries(files)
  .map(([originalPath, content]) => {
    const path = originalPath.replace("../../reference-engine/", "");
    const name = path.split("/").at(-1)!;
    const group =
      path.includes("/test/") || name.startsWith("test_")
        ? "Tests"
        : name === "AccountLedger.java"
          ? "Account ledger"
          : path.includes("/buffer/")
            ? "Event buffer"
            : path.includes("/persistence/") || name.endsWith(".sql")
              ? "Persistence"
              : path.includes("/com/engine/") &&
                  !["Main.java", "ProtocolHandler.java"].includes(name)
                ? "Matching core"
                : "TCP & tooling";
    return { path, name, group, language: languages[name.split(".").at(-1)!] ?? "Text", content };
  })
  .sort(
    (a, b) =>
      groupOrder.indexOf(a.group) - groupOrder.indexOf(b.group) || a.path.localeCompare(b.path),
  );
