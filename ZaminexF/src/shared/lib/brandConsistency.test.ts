import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
const source = (file: string) => readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
it("keeps navigation markers and published file labels on the configurable palette", () => {
  expect(source("features/auth/Sidebar.tsx")).not.toMatch(/bg-emerald-/);
  for (const file of ["features/propertyFiles/pages/PropertyFilesPage.tsx", "features/propertyFiles/pages/PropertyFileDetailPage.tsx"]) {
    const text = source(file);
    expect(text).toMatch(/"?ACTIVE"?: "bg-primary text-primary-foreground"/);
  }
  expect(source("features/propertyFiles/components/PropertyFileExplorer.tsx")).not.toMatch(/bg-emerald-/);
});
it("keeps selection and AI chrome on palette tokens rather than a second purple brand", () => {
  for (const file of ["features/propertyFiles/components/MatchAssistantDrawer.tsx", "shared/components/ui/AIDescription.tsx", "shared/components/ui/AttributeCombobox.tsx", "shared/components/ui/DealTypeListCombobox.tsx", "shared/components/ui/CategoryCombobox.tsx"]) {
    expect(source(file)).not.toMatch(/(?:bg|text|border|ring|from|via|to)-(?:purple|violet|fuchsia)-\d/);
  }
  expect(source("features/crm/components/NeedsEditor.tsx")).not.toContain("border-emerald-600");
  expect(source("features/crm/components/IntroductionsComparison.tsx")).not.toContain("accent-emerald-");
});
it("uses palette tokens for legacy tab selection", () => {
  for (const file of ["features/activity/pages/NotificationsRecordsPage.tsx", "features/crm/pages/PipelinesPage.tsx", "features/crm/pages/ReportsPage.tsx"]) {
    expect(source(file)).not.toContain("bg-emerald-700");
  }
});
