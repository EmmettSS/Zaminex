// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, expect, it } from "vitest";
import {render, cleanup, fireEvent, screen} from '@testing-library/react';
import { emptyNeedsRow, NeedsEditor, needsRowsPayload } from "./NeedsEditor";
afterEach(cleanup);
function Editor({rental = false}: {rental?: boolean}) {
  const [rows, setRows] = useState([{...emptyNeedsRow("1"), required_conditions:[{label:"بودجه",field:"sale_price",operator:"LTE",value:""}]}]);
  return <><NeedsEditor rows={rows} onChange={setRows} dealTypes={[{id:1,published_version:{behavior_snapshot:{financial_mapping:rental?{deposit:"a",monthly_rent:"b"}:{sale_price:"c"}}},display_name:"معامله"}]} districts={[]} propertyTypes={[]}/><output data-testid="payload">{JSON.stringify(needsRowsPayload(rows))}</output></>;
}
it.each([false,true])("groups Persian price input, spells toman and sends ungrouped digits (rent=%s)", rental => {
 render(<Editor rental={rental}/>);
 const labels = rental ? ["حداکثر ودیعه (تومان)","حداکثر اجارهٔ ماهانه (تومان)"] : ["حداقل مبلغ (تومان)","حداکثر مبلغ (تومان)"];
 for (const label of labels) {
  const input = screen.getByRole("textbox",{name:label}) as HTMLInputElement;
  fireEvent.change(input,{target:{value:"۱۲۳۴۵۶۷"}});
  expect(input.value).toBe("1,234,567");
 }
 expect(screen.getAllByText("یک میلیون و دویست و سی و چهار هزار و پانصد و شصت و هفت تومان")).toHaveLength(2);
 const payload=JSON.parse(screen.getByTestId("payload").textContent!)[0];
 expect(rental ? payload.max_deposit : payload.min_amount).toBe("1234567");
 fireEvent.change(screen.getByRole("textbox",{name:labels[0]}),{target:{value:""}});
 const cleared=JSON.parse(screen.getByTestId("payload").textContent!)[0];
 expect(rental ? cleared.max_deposit : cleared.min_amount).toBeNull();
});
it("formats monetary required conditions without changing their payload",()=>{
 render(<Editor/>);
 fireEvent.click(screen.getByText("جزئیات بیشتر (اختیاری)"));
 const input=screen.getByRole("textbox",{name:"مبلغ شرط (تومان)"}) as HTMLInputElement;
 fireEvent.change(input,{target:{value:"۲۵۰۰۰۰۰۰"}});
 expect(input.value).toBe("25,000,000");
 expect(screen.getByText("بیست و پنج میلیون تومان")).toBeTruthy();
 expect(JSON.parse(screen.getByTestId("payload").textContent!)[0].required_conditions[0].value).toBe("25000000");
});

it('shows independent budget fields for mixed, deposit-only and field-free behavior',()=>{
 const renderMapping=(mapping:Record<string,string>)=>render(<NeedsEditor rows={[emptyNeedsRow('1')]} onChange={()=>{}} dealTypes={[{id:1,published_version:{behavior_snapshot:{financial_mapping:mapping}},display_name:'آزمایشی نوع'}]} districts={[]} propertyTypes={[]}/>);
 renderMapping({sale_price:'custom_total',deposit:'custom_security'});
 screen.getByText('جزئیات بیشتر (اختیاری)').closest('details')!.open=true;
 expect(screen.getByRole('textbox',{name:'حداقل مبلغ (تومان)'})).toBeTruthy();
 expect(screen.getByRole('textbox',{name:'حداکثر ودیعه (تومان)'})).toBeTruthy();
 expect(screen.queryByRole('textbox',{name:'حداکثر اجارهٔ ماهانه (تومان)'})).toBeNull();
 cleanup();renderMapping({deposit:'custom_security'});
 expect(screen.queryByRole('textbox',{name:'حداقل مبلغ (تومان)'})).toBeNull();
 expect(screen.getByRole('textbox',{name:'حداکثر ودیعه (تومان)'})).toBeTruthy();
 cleanup();renderMapping({});
 expect(screen.queryByRole('textbox',{name:'حداقل مبلغ (تومان)'})).toBeNull();
 expect(screen.queryByRole('textbox',{name:'حداکثر ودیعه (تومان)'})).toBeNull();
});

it('keeps older published budget meanings visible after a new version changes mappings',()=>{
 const older={behavior_snapshot:{financial_mapping:{sale_price:'old_total'}}};
 const latest={behavior_snapshot:{financial_mapping:{deposit:'new_security'}}};
 render(<NeedsEditor rows={[{...emptyNeedsRow('1'),max_amount:'100'}]} onChange={()=>{}} dealTypes={[{id:1,published_version:latest,published_versions:[older,latest],display_name:'آزمایشی نوع'}]} districts={[]} propertyTypes={[]}/>);
 expect((screen.getByRole('textbox',{name:'حداکثر مبلغ (تومان)'}) as HTMLInputElement).value).toBe('100');
 expect(screen.getByRole('textbox',{name:'حداکثر ودیعه (تومان)'})).toBeTruthy();
});
