// @vitest-environment jsdom
import {afterEach,expect,it,vi} from "vitest";
import {render, cleanup,screen} from '@testing-library/react';
import {ContractPartiesDetails} from "./components/ContractDetailsForm";
import type {ContractRecord} from "./lib/commercialDomain";
afterEach(cleanup);
it("shows the buyer share next to the buyer name",()=>{
 const contract={id:1,parties:[{id:2,contact_name:"خریدار آزمایشی",party_role:"BUYER",signature_status:"PENDING"}]} as ContractRecord;
 render(<ContractPartiesDetails contract={contract} schema={{version:1,family:"SALE",sections:[],party_fields:[],party_roles:{BUYER:"خریدار"},payment_methods:{}}} identities={[{id:2,identity:{full_name:"خریدار آزمایشی",share:"سه دانگ"}}]} locked={false} busy={false} onSave={vi.fn()} onRemove={vi.fn()}/>);
 expect(screen.getByText("سهم: سه دانگ")).toBeTruthy();
});
