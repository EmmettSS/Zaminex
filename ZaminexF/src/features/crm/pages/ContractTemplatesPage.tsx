import { ContractSettingsManager } from "../components/ContractSettingsManager";
import { PageHeader } from "../../../shared/components/ui/PageHeader";
import { Card } from "../../../shared/components/ui/Card";

export default function ContractTemplatesPage({ csrfToken }: { csrfToken: string }) {
  return <div className="p-6 space-y-6">
    <PageHeader title="تنظیمات قراردادها" subtitle="تعریف تب‌ها، فیلدها و بندهای قرارداد" />
    <Card className="p-6"><ContractSettingsManager csrfToken={csrfToken} /></Card>
  </div>;
}
