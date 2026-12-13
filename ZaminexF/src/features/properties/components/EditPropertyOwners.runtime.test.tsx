// @vitest-environment jsdom
import {afterEach,expect,it,vi} from "vitest";
import {cleanup,render,screen} from "@testing-library/react";
import {EditPropertyWizard} from "./EditPropertyWizard";
vi.mock("../../../shared/lib/useAttributeSchema",()=>({useBasicsCatalog:()=>({catalog:{propertyTypes:[],usages:[]}}),useAttributeSchema:()=>({schema:null,loading:false})}));
vi.mock("../../../shared/components/ui/PropertyMapPicker",()=>({PropertyMapPicker:()=>null}));
vi.mock("../../../shared/components/ui/LocationSelect",()=>({LocationSelect:()=>null,useLocationTree:()=>({tree:[]}),findLocationPath:()=>({provinceId:"",cityId:""})}));
afterEach(cleanup);
it("keeps the property title read-only for a consultant",()=>{
 render(<EditPropertyWizard property={{id:1,title:"آپارتمان آزمایشی"} as any} propertyId="1" role="consultant" navigate={vi.fn()} onSubmit={vi.fn()} isSubmitting={false} submitError={null} consultants={[]}/>);
 expect(screen.queryByLabelText("عنوان ملک")).toBeNull();
 expect(screen.getByText("عنوان ملک: آپارتمان آزمایشی")).toBeTruthy();
});
it("shows property party owners rather than legacy first and last name inputs",()=>{
 const property={id:1,title:"ملک آزمایشی",ownerFirstName:"نام قدیمی",ownerLastName:"مالک",area:100,parties:[{contact:4,fullName:"مالک اول",role:"OWNER",sharePercent:"40",isPrimary:true},{contact:5,fullName:"مالک دوم",role:"OWNER",sharePercent:"60",isPrimary:false}]} as any;
 render(<EditPropertyWizard property={property} propertyId="1" role="admin" navigate={vi.fn()} onSubmit={vi.fn()} isSubmitting={false} submitError={null} consultants={[]}/>);
 expect(screen.getByText("مالک اول")).toBeTruthy();expect(screen.getByText("مالک دوم")).toBeTruthy();
 expect((screen.getByLabelText("سهم شخص 2") as HTMLInputElement).value).toBe("60");
 expect(screen.queryByPlaceholderText("نام مالک")).toBeNull();
 expect(screen.queryByText("نام خانوادگی مالک")).toBeNull();
});
