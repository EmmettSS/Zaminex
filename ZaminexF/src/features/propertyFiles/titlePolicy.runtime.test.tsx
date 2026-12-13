// @vitest-environment jsdom
import {afterEach, expect, it, vi} from "vitest";
import {render, cleanup, fireEvent, screen, waitFor} from '@testing-library/react';
import {CreatePropertyFileWizard} from "./components/CreatePropertyFileWizard";
import type {Role} from "../../shared/lib/types";
vi.mock("../../shared/lib/useAttributeSchema",()=>({useAttributeSchema:()=>({schema:{fields:[],facilities:[]},loading:false})}));
vi.mock("../../shared/lib/permissions",()=>({usePermissions:()=>({can:()=>true})}));
vi.mock("./components/PropertyListingForm",()=>({PropertyListingForm:({children,onSubmit}:any)=><div>{children}<button onClick={()=>void onSubmit({deal_type:1,deal_type_version:2,terms:{},status:"DRAFT",description:"آزمایشی"})}>ثبت آزمایشی</button></div>}));
afterEach(cleanup);
const listing={can_edit_supply:true,id:7,property:9,title:"فروش آپارتمان آزمایشی",dealType:1};
function mount(role:Role,editing=true){
 const onSubmit=vi.fn().mockResolvedValue({ok:true});
 render(<CreatePropertyFileWizard navigate={vi.fn()} role={role} preselectedPropertyId="9" consultants={[]} properties={[{id:9,title:"آپارتمان آزمایشی",can_manage_listings:true,supply_deal_type_ids:[1]} as any]} editingPropertyFile={editing?listing as any:undefined} onSubmit={onSubmit} isSubmitting={false} submitError={null}/>);
 return onSubmit;
}
it.each(["consultant","finance"] as Role[])("keeps title read-only for %s despite edit and assign grants",async role=>{
 const submit=mount(role);
 expect(screen.queryByLabelText(/عنوان فایل/)).toBeNull();
 expect(screen.getByText(/عنوان فایل: فروش آپارتمان آزمایشی/)).toBeTruthy();
 fireEvent.click(screen.getByRole("button",{name:"ثبت آزمایشی"}));
 await waitFor(()=>expect(submit).toHaveBeenCalled());
 expect(submit.mock.calls[0][0]).not.toHaveProperty("title");
 expect(submit.mock.calls[0][1]).toBe("7");
});
it("lets a delegated employee prepare a draft without a manual title",async()=>{
 const submit=mount("consultant",false);
 expect(screen.getByText(/خودکار از نوع معامله/)).toBeTruthy();
 fireEvent.click(screen.getByRole("button",{name:"ثبت آزمایشی"}));
 await waitFor(()=>expect(submit).toHaveBeenCalled());
 expect(submit.mock.calls[0][0]).not.toHaveProperty("title");
 expect(submit.mock.calls[0][1]).toBeNull();
});
it.each(["admin","general_manager","internal_manager","range_manager"] as Role[])("lets %s override title",async role=>{
 const submit=mount(role);
 fireEvent.change(screen.getByLabelText("عنوان فایل (اختیاری)"),{target:{value:"عنوان مدیر آزمایشی"}});
 fireEvent.click(screen.getByRole("button",{name:"ثبت آزمایشی"}));
 await waitFor(()=>expect(submit).toHaveBeenCalled());
 expect(submit.mock.calls[0][0].title).toBe("عنوان مدیر آزمایشی");
});
it("allows a manager to leave a new title empty for automatic naming",async()=>{
 const submit=mount("range_manager",false);
 fireEvent.click(screen.getByRole("button",{name:"ثبت آزمایشی"}));
 await waitFor(()=>expect(submit).toHaveBeenCalled());
 expect(submit.mock.calls[0][0]).not.toHaveProperty("title");
});
