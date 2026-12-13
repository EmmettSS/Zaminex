// @vitest-environment jsdom
import {afterEach, expect, it, vi} from "vitest";
import {render, cleanup, fireEvent, screen, waitFor} from '@testing-library/react';
import {CreatePropertyFileWizard} from "./components/CreatePropertyFileWizard";
vi.mock("../../shared/lib/useAttributeSchema",()=>({useAttributeSchema:()=>({schema:{fields:[],facilities:[]},loading:false})}));
vi.mock("../../shared/lib/permissions",()=>({usePermissions:()=>({can:()=>true})}));
vi.mock("./components/PropertyListingForm",()=>({PropertyListingForm:({children,onSubmit}:any)=><div>{children}<button onClick={()=>void onSubmit({deal_type:1,deal_type_version:2,terms:{},status:"DRAFT",description:"آزمایشی"})}>ثبت آزمایشی</button></div>}));
afterEach(cleanup);
const historical={can_edit_supply:true,id:7,property:9,title:"عرضه آزمایشی",dealType:1,priority:3,is_featured:true,start_date:"2026-11-20T10:12:34+03:30",end_date:"2026-12-01T11:23:45+03:30"};
it.each([true,false])("saves terms without resetting historical exposure metadata (edit=%s)",async editing=>{
 const onSubmit=vi.fn().mockResolvedValue({ok:true});
 render(<CreatePropertyFileWizard navigate={vi.fn()} role="consultant" preselectedPropertyId="9" consultants={[]} properties={[{id:9,title:"ملک آزمایشی",can_manage_listings:true,supply_deal_type_ids:[1]} as any]} editingPropertyFile={editing?historical as any:undefined} onSubmit={onSubmit} isSubmitting={false} submitError={null}/>);
 expect(screen.queryByText("فایل ویژه")).toBeNull();
 expect(screen.queryByLabelText("تاریخ شروع")).toBeNull();
 expect(screen.queryByLabelText("تاریخ پایان")).toBeNull();
 fireEvent.click(screen.getByRole("button",{name:"ثبت آزمایشی"}));
 await waitFor(()=>expect(onSubmit).toHaveBeenCalledOnce());
 const [payload,id]=onSubmit.mock.calls[0];
 expect(id).toBe(editing?"7":null);
 for(const field of ["start_date","end_date","is_featured"]) expect(payload).not.toHaveProperty(field);
 expect(payload).toMatchObject({property:9,priority:editing?3:2,deal_type:1,deal_type_version:2,terms:{},description:"آزمایشی"});
});
