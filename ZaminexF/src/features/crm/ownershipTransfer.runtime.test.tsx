// @vitest-environment jsdom
import {afterEach, expect, it, vi} from "vitest";
import {render, cleanup, fireEvent, screen, waitFor} from '@testing-library/react';
import {OwnershipTransferPanel, OwnershipHistory} from "./components/OwnershipTransferPanel";

afterEach(cleanup);
it("never offers the source person as a destination and clears a changed self destination",()=>{
 const save=vi.fn(async()=>true);
 const people=[...parties,{id:30,contact:2,contact_name:"خریدار آزمایشی",party_role:"SELLER"}];
 render(<OwnershipTransferPanel ownershipPolicy={{from_roles:["SELLER"],to_roles:["BUYER"]}} ownership={initial} parties={people} locked={false} busy={false} onSave={save} onDirtyChange={()=>{}}/>);
 fireEvent.change(document.querySelector<HTMLSelectElement>('select[aria-label="انتقال‌دهنده ۱"]')!,{target:{value:"10"}});
 fireEvent.change(document.querySelector<HTMLSelectElement>('select[aria-label="گیرنده ۱"]')!,{target:{value:"20"}});
 fireEvent.change(document.querySelector<HTMLSelectElement>('select[aria-label="انتقال‌دهنده ۱"]')!,{target:{value:"30"}});
 expect((document.querySelector<HTMLSelectElement>('select[aria-label="گیرنده ۱"]')! as HTMLSelectElement).value).toBe("");
 expect(document.querySelector<HTMLSelectElement>('select[aria-label="گیرنده ۱"]')!.querySelector('option[value="20"]')).toBeNull();
 expect((screen.getByRole("button",{name:"ذخیره درصدهای انتقال"}) as HTMLButtonElement).disabled).toBe(true);
});
it("can restore an existing current owner as a source after removing an unused role",async()=>{
 const add=vi.fn(async()=>true);
 render(<OwnershipTransferPanel ownershipPolicy={{from_roles:["SELLER"],to_roles:["BUYER"]}} ownership={{...initial,before:[...initial.before,{contact:2,name:"مالک خریدار آزمایشی",share_percent:"40"}]}} parties={parties} locked={false} busy={false} onSave={async()=>true} onDirtyChange={()=>{}} onAddSource={add}/>);
 fireEvent.change(document.querySelector<HTMLSelectElement>('select[aria-label="مالک واگذارکننده"]')!,{target:{value:"2"}});
 fireEvent.click(screen.getByRole("button",{name:"افزودن مالک به انتقال‌دهندگان"}));
 await waitFor(()=>expect(add).toHaveBeenCalledWith(2,"SELLER"));
});
const parties = [{id:10, contact:1, contact_name:"مالک آزمایشی", party_role:"SELLER"}, {id:20, contact:2, contact_name:"خریدار آزمایشی", party_role:"BUYER"}];
const initial = {ready:false, applied:false, party_names:{"10":"مالک آزمایشی","20":"خریدار آزمایشی"}, transfers:[], before:[{contact:1,name:"مالک آزمایشی",share_percent:"100"}], after:[], error:"درصدهای انتقال را ثبت کنید."};
it("saves an explicit percentage plan without applying ownership", async()=>{
 const save=vi.fn(async()=>true), dirty=vi.fn();
 render(<OwnershipTransferPanel ownershipPolicy={{from_roles:["SELLER"],to_roles:["BUYER"]}} ownership={initial} parties={parties} locked={false} busy={false} onSave={save} onDirtyChange={dirty}/>);
 fireEvent.change(screen.getByLabelText("درصد انتقال از کل ملک ۱"),{target:{value:"۵۰"}});
 fireEvent.click(screen.getByRole("button",{name:"ذخیره درصدهای انتقال"}));
 await waitFor(()=>expect(save).toHaveBeenCalledWith([{from_party:10,to_party:20,share_percent:"۵۰"}],0));
 expect(dirty).toHaveBeenCalledWith(true);
 expect(screen.getByText(/ذخیره این بخش مالکیت را تغییر نمی‌دهد/)).toBeTruthy();
});
it("keeps the failed plan and provides an inline retry error", async()=>{
 render(<OwnershipTransferPanel ownershipPolicy={{from_roles:["SELLER"],to_roles:["BUYER"]}} ownership={initial} parties={parties} locked={false} busy={false} onSave={async()=>false} onDirtyChange={()=>{}}/>);
 fireEvent.change(screen.getByLabelText("درصد انتقال از کل ملک ۱"),{target:{value:"25"}});
 fireEvent.click(screen.getByRole("button",{name:"ذخیره درصدهای انتقال"}));
 expect(await screen.findByRole("alert")).toBeTruthy();
 expect((screen.getByLabelText("درصد انتقال از کل ملک ۱") as HTMLInputElement).value).toBe("25");
});
it("shows the recorded before and after after finalization without editable controls",()=>{
 render(<OwnershipTransferPanel ownershipPolicy={{from_roles:["SELLER"],to_roles:["BUYER"]}} ownership={{...initial,ready:true,applied:true,error:"",after:[{contact:1,name:"مالک آزمایشی",share_percent:"50"},{contact:2,name:"خریدار آزمایشی",share_percent:"50"}],changed_at:"2026-11-10T03:00:00Z"}} parties={parties} locked busy={false} onSave={async()=>true} onDirtyChange={()=>{}}/>);
 expect(screen.queryByRole("button",{name:"ذخیره درصدهای انتقال"})).toBeNull();
 expect(screen.getByText("انتقال مالکیت ثبت‌شده")).toBeTruthy();
 expect(screen.getAllByText(/۵۰٪/).length).toBeGreaterThan(0);
});
it("renders property history with the original contract number",()=>{
 render(<OwnershipHistory events={[{...initial,applied:true,contract_number:"C-TEST",changed_at:"2026-11-10T03:00:00Z"}]}/>);
 expect(screen.getByText(/C-TEST/)).toBeTruthy();
 expect(screen.getByText("تاریخچه انتقال مالکیت")).toBeTruthy();
});

it("keeps separate allocations for several owners and several buyers",async()=>{
 const transfers=[{from_party:10,to_party:20,share_percent:"20"},{from_party:30,to_party:20,share_percent:"10"},{from_party:30,to_party:40,share_percent:"15.25"}];
 const save=vi.fn(async()=>true);
 render(<OwnershipTransferPanel ownershipPolicy={{from_roles:["SELLER"],to_roles:["BUYER"]}} ownership={{...initial,transfers}} parties={[...parties,{id:30,contact:3,contact_name:"مالک دوم آزمایشی",party_role:"SELLER"},{id:40,contact:4,contact_name:"خریدار دوم آزمایشی",party_role:"BUYER"}]} locked={false} busy={false} onSave={save} onDirtyChange={()=>{}}/>);
 expect(screen.getAllByRole("textbox")).toHaveLength(3);
 fireEvent.click(screen.getByRole("button",{name:"ذخیره درصدهای انتقال"}));
 await waitFor(()=>expect(save).toHaveBeenCalledWith(transfers,0));
});

it("does not allow saving while another contract operation is busy",()=>{
 const save=vi.fn(async()=>true);
 render(<OwnershipTransferPanel ownershipPolicy={{from_roles:["SELLER"],to_roles:["BUYER"]}} ownership={initial} parties={parties} locked={false} busy onSave={save} onDirtyChange={()=>{}}/>);
 expect((screen.getByRole("button",{name:"ذخیره درصدهای انتقال"}) as HTMLButtonElement).disabled).toBe(true);
 expect((screen.getByRole("textbox") as HTMLInputElement).readOnly).toBe(true);
 expect(save).not.toHaveBeenCalled();
});

it("shows each seller-to-buyer allocation while locked",()=>{
 const ownership={...initial,ready:true,transfers:[{from_party:10,to_party:20,share_percent:"50"}],after:[{contact:1,name:"مالک آزمایشی",share_percent:"50"},{contact:2,name:"خریدار آزمایشی",share_percent:"50"}]};
 render(<OwnershipTransferPanel ownershipPolicy={{from_roles:["SELLER"],to_roles:["BUYER"]}} ownership={ownership} parties={parties} locked busy={false} onSave={async()=>true} onDirtyChange={()=>{}}/>);
 expect(screen.getByText("از مالک آزمایشی به خریدار آزمایشی، ۵۰٪ از کل ملک")).toBeTruthy();
});

it("preserves a dirty draft and blocks overwriting a refreshed server plan",()=>{
 const props={ownershipPolicy:{from_roles:["SELLER"],to_roles:["BUYER"]},ownership:initial,parties,locked:false,busy:false,version:4,onSave:vi.fn(async()=>true),onDirtyChange:()=>{}};
 const view=render(<OwnershipTransferPanel {...props}/>);
 fireEvent.change(screen.getByLabelText("درصد انتقال از کل ملک ۱"),{target:{value:"25"}});
 view.rerender(<OwnershipTransferPanel {...props} version={5} ownershipPolicy={{from_roles:["SELLER"],to_roles:["BUYER"]}} ownership={{...initial,transfers:[{from_party:10,to_party:20,share_percent:"90"}]}}/>);
 expect((screen.getByLabelText("درصد انتقال از کل ملک ۱") as HTMLInputElement).value).toBe("25");
 expect((screen.getByRole("button",{name:"ذخیره درصدهای انتقال"}) as HTMLButtonElement).disabled).toBe(true);
 expect(screen.getByText(/درصدها یا مالکان روی سرور تغییر کرده‌اند/)).toBeTruthy();
});

it("refreshes pristine rows instead of retaining an obsolete server allocation",async()=>{
 const props={ownershipPolicy:{from_roles:["SELLER"],to_roles:["BUYER"]},ownership:initial,parties,locked:false,busy:false,version:4,onSave:vi.fn(async()=>true),onDirtyChange:()=>{}};
 const view=render(<OwnershipTransferPanel {...props}/>);
 view.rerender(<OwnershipTransferPanel {...props} version={5} ownershipPolicy={{from_roles:["SELLER"],to_roles:["BUYER"]}} ownership={{...initial,transfers:[{from_party:10,to_party:20,share_percent:"90"}]}}/>);
 await waitFor(()=>expect((screen.getByLabelText("درصد انتقال از کل ملک ۱") as HTMLInputElement).value).toBe("90"));
});

it("explains a finalized sale without transfer history without showing an error or a draft preview",()=>{
 const save=vi.fn(async()=>true);
 render(<OwnershipTransferPanel ownershipPolicy={{from_roles:["SELLER"],to_roles:["BUYER"]}} ownership={{ready:false,applied:false,transfers:[],before:[],after:[],error:"برای این قرارداد تاریخی انتقال خودکار مالکیت ثبت نشده است."}} contractStatus="FINALIZED" parties={parties} locked busy={false} onSave={save} onDirtyChange={()=>{}}/>);
 expect(screen.getByRole("status").textContent).toContain("این قرارداد قطعی است، اما سابقه‌ای از انتقال خودکار مالکیت برای آن ثبت نشده است.");
 expect(screen.queryByRole("table")).toBeNull();
 expect(screen.queryByText("پیش‌نمایش مالکیت پس از قطعی‌سازی")).toBeNull();
 expect(screen.queryByText("پس از اولین امضا، درصدهای انتقال قابل ویرایش نیستند.")).toBeNull();
 expect(screen.queryByText(/ذخیره این بخش مالکیت را تغییر نمی‌دهد/)).toBeNull();
 expect(screen.queryByText("برای این قرارداد تاریخی انتقال خودکار مالکیت ثبت نشده است.")).toBeNull();
 expect(screen.queryByRole("button")).toBeNull();
 expect(save).not.toHaveBeenCalled();
});
