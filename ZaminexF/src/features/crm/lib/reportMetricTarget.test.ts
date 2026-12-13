import { expect, it } from "vitest";
import { reportMetricTarget } from "./reportMetricTarget";
const range={from:"2026-10-01",to:"2026-10-31"};
it("opens only active negotiations, with personal scope when requested",()=>{
 expect(reportMetricTarget("open_deals","admin",range)).toBe("/app/crm/deals/?active=1");
 expect(reportMetricTarget("my_open_deals","consultant",range)).toBe("/app/crm/deals/?active=1&mine=1");
});
it("opens the actor's exact Tehran calendar day instead of the notifications tab",()=>{
 expect(reportMetricTarget("today_activity","admin",range,new Date("2026-11-09T21:00:00Z"))).toBe("/app/activity/?tab=activity&from=2026-11-10&to=2026-11-10&mine=1");
});
it("preserves report range and filters pending unassigned leads",()=>{
 expect(reportMetricTarget("new_contracts","admin",range)).toBe("/app/crm/contracts/?from=2026-10-01&to=2026-10-31");
 expect(reportMetricTarget("unassigned_leads","range_manager",range)).toBe("/app/crm/pipelines/?kind=leads&unassigned=1");
 expect(reportMetricTarget("active_listings","admin",range)).toBe("/app/property-files/?status=ACTIVE&responsibility=all");
 expect(reportMetricTarget("unassigned_inquiries","admin",range)).toBe("/app/crm/pipelines/?kind=inquiries&unassigned=1");
 expect(reportMetricTarget("open_inquiries","admin",range)).toBe("/app/crm/inquiries/?status=ACTIVE");
 expect(reportMetricTarget("other","admin",range)).toBeNull();
});
