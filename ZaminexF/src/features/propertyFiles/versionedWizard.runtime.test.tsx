// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {render, cleanup, fireEvent,  screen, waitFor} from '@testing-library/react';
import { CreatePropertyFileWizard } from "./components/CreatePropertyFileWizard";
vi.mock("../crm/lib/useCrmLoad",()=>({useLoad:()=>({data:{"/crm/api/scopes/registration-options/":{restricted:false,ranges:[]},"/crm/api/deal-types/":[{id:1,name:"sale",display_name:"فروش",family:"SALE",is_active:true,published_version:{id:20,version_number:2,family:"SALE",terms_schema:{fields:[{key:"new",label:"فیلد جدید",type:"text",required:true}]}},published_versions:[]}]},error:"",loading:false,reload:vi.fn()})}));
vi.mock("../../shared/lib/useAttributeSchema",()=>({useAttributeSchema:()=>({schema:{fields:[],facilities:[]},loading:false}),useBasicsCatalog:()=>({catalog:null})}));
vi.mock("../../shared/lib/permissions",()=>({usePermissions:()=>({can:(code:string)=>code==="listing.edit"})}));
afterEach(cleanup);
it("edits using the file snapshot and submits its historical version and untouched values",async()=> {
  const onSubmit=vi.fn().mockResolvedValue({ok:false});
  render(<CreatePropertyFileWizard navigate={vi.fn()} role="admin" consultants={[]} properties={[{id:9,title:"ملک آزمون",status:"AVAILABLE"} as never]} editingPropertyFile={{can_edit_supply:true,id:7,title:"عرضه آزمایشی",property:9,dealType:1,dealTypeVersion:10,terms:{old:"مقدار قبلی"},termsSchema:{fields:[{key:"old",label:"فیلد قدیمی",type:"text",required:true},{key:"fee",label:"مبلغ اعشاری",type:"decimal",unit:"تومان",required:false},{key:"large",label:"مبلغ بزرگ",type:"integer",unit:"تومان",required:false}]}} as never} onSubmit={onSubmit} isSubmitting={false} submitError={null}/>);
  expect(await screen.findByLabelText("فیلد قدیمی *")).toHaveProperty("value","مقدار قبلی");
  expect(screen.queryByText("فیلد جدید")).toBeNull();
  fireEvent.change(screen.getByLabelText("فیلد قدیمی *"),{target:{value:"مقدار ویرایش‌شده"}});
  fireEvent.change(screen.getByLabelText("مبلغ اعشاری (تومان)"),{target:{value:"12.75"}});
  fireEvent.change(screen.getByLabelText("مبلغ بزرگ (تومان)"),{target:{value:"9007199254740993"}});
  fireEvent.click(screen.getByRole("button",{name:"ذخیره پیش‌نویس"}));
  await waitFor(()=>expect(onSubmit).toHaveBeenCalled());
  expect(onSubmit.mock.calls[0][0]).toMatchObject({dealTypeVersion:10,terms:{old:"مقدار ویرایش‌شده",fee:"12.75",large:"9007199254740993"}});
});


vi.mock("../../shared/lib/marketingChannels", async importOriginal => ({
  ...await importOriginal<typeof import("../../shared/lib/marketingChannels")>(),
  useMarketingChannels: () => ({ rows: [
    {id:1,code:"WEBSITE",label:"وب‌سایت",kind:"publish",is_active:true,retired:false},
    {id:2,code:"OWNER_REFERRAL",label:"معرفی مالک",kind:"incoming",is_active:true,retired:false},
  ], loading:false, error:"" }),
}));
