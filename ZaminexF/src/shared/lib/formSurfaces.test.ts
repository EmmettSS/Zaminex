import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const root = path.resolve(process.cwd(), "src");
function files(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(directory, entry.name);
    return entry.isDirectory() ? files(full) : /\.tsx?$/.test(entry.name) && !entry.name.includes(".test.") ? [full] : [];
  });
}
const sources = files(root).map(file => ({ file: path.relative(root, file).split(path.sep).join("/"), text: readFileSync(file, "utf8") }));

// These are composition wrappers: their children or modal already own the panel.
const layoutWrappers = new Set([
  "features/crm/components/DealBehaviorManager.tsx",
  "features/crm/components/DealVersionBuilder.tsx",
  "features/crm/components/CommissionReceipt.tsx",
]);

describe("form surface consistency across the frontend", () => {
  it("reserves transparent Card layout for reviewed composition wrappers", () => {
    const offenders = sources.filter(source => /variant=["']layout["']/.test(source.text) && !layoutWrappers.has(source.file)).map(source => source.file);
    expect(offenders).toEqual([]);
  });

  it("uses the visible field boundary token on all input surface recipes", () => {
    const offenders: string[] = [];
    for (const source of sources) {
      if (!source.text.includes("bg-input-background")) continue;
      const tree = ts.createSourceFile(source.file, source.text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      function visit(node: ts.Node) {
        if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
          const classes = node.text.split(/\s+/);
          if (classes.includes("bg-input-background") && classes.includes("border") && !classes.includes("border-input")) {
            offenders.push(`${source.file}:${tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1}`);
          }
        }
        ts.forEachChild(node, visit);
      }
      visit(tree);
    }
    expect(offenders).toEqual([]);
  });
});
