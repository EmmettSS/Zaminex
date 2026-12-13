// @vitest-environment jsdom
import {useState} from "react";
import {afterEach,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen} from "@testing-library/react";
import {PropertyOwnersEditor,propertyOwnerRows,ownersPayload} from "./PropertyOwnersEditor";
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const original=[{contact:1,fullName:"مالک اول",role:"OWNER",sharePercent:"40",isPrimary:true},{contact:2,fullName:"مالک دوم",role:"OWNER",sharePercent:"60",isPrimary:false}];
it("preserves the selected contacts while editing shares and primary contact",()=>{
 let payload:unknown;
 function Form(){const [rows,setRows]=useState(()=>propertyOwnerRows(original));return <><PropertyOwnersEditor rows={rows} onChange={setRows} csrfToken=""/><button onClick={()=>{payload=ownersPayload(rows);}}>ذخیره آزمون</button></>;}
 render(<Form/>);expect(screen.getByText("مالک اول")).toBeTruthy();expect(screen.getByText("مالک دوم")).toBeTruthy();
 fireEvent.change(screen.getByLabelText("سهم شخص 1"),{target:{value:"30"}});
 fireEvent.change(screen.getByLabelText("سهم شخص 2"),{target:{value:"70"}});
 fireEvent.click(screen.getAllByRole("radio")[1]);
 fireEvent.click(screen.getByRole("button",{name:"ذخیره آزمون"}));
 expect(payload).toEqual([{contact:1,role:"OWNER",share_percent:30,is_primary:false},{contact:2,role:"OWNER",share_percent:70,is_primary:true}]);
});
it("requires confirmation before removing an owner from the draft",()=>{
 const onChange=vi.fn();render(<PropertyOwnersEditor rows={propertyOwnerRows(original)} onChange={onChange} csrfToken=""/>);
 fireEvent.click(screen.getAllByRole("button",{name:"حذف ردیف"})[0]);expect(onChange).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole("button",{name:"انصراف"}));expect(onChange).not.toHaveBeenCalled();
});
