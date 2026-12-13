// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {render, cleanup, fireEvent, screen, within} from '@testing-library/react';
import { emptyNeedsRow, NeedsEditor, needsRowsPayload } from "./NeedsEditor";
import {apiFetch} from '../../../shared/lib/apiClient';
vi.mock('../../../shared/lib/apiClient',()=>({apiFetch:vi.fn()}));
beforeEach(()=>vi.mocked(apiFetch).mockResolvedValue({ok:true,json:async()=>[{id:1,displayName:'استان آزمایشی',cities:[{id:1,displayName:'شهر آزمایشی',districts:[{id:11,displayName:'منطقه آزمایشی اول'},{id:12,displayName:'منطقه آزمایشی دوم'}]}]}]} as Response));

afterEach(cleanup);

function Editor() {
  const [rows, setRows] = useState([emptyNeedsRow("1")]);
  return <>
    <NeedsEditor rows={rows} onChange={setRows}
      dealTypes={[{ id: 1, family: "SALE", display_name: "خرید" }]}
      districts={[{ id: 11, display_name: "منطقه آزمایشی اول" }, { id: 12, display_name: "منطقه آزمایشی دوم" }]}
      propertyTypes={[{ id: 21, display_name: "آپارتمان آزمایشی" }, { id: 22, display_name: "ویلای آزمایشی" }]} />
    <output data-testid="payload">{JSON.stringify(needsRowsPayload(rows))}</output>
  </>;
}

it.each(["مناطق مطلوب", "انواع ملک مطلوب"])("contains focus targets within their visible choices in %s", async groupName => {
  render(<Editor />);
  if(groupName==='مناطق مطلوب'){fireEvent.click(screen.getByRole('button',{name:'انتخاب مناطق مطلوب'}));await screen.findByLabelText('منطقه آزمایشی اول');}
  const group = groupName==='مناطق مطلوب'?screen.getByRole('dialog'):screen.getByRole("group", { name: groupName });
  for (const checkbox of within(group).getAllByRole("checkbox")) {
    // jsdom cannot measure scroll. Guard the positioning contract: an absolute sr-only
    // focus target must be contained by its visible label, not the outer fixed shell.
    const label = checkbox.closest("label")!;
    expect(label.classList.contains("relative")).toBe(true);
    expect(label.classList.contains("focus-within:ring-2")).toBe(true);
    expect(label.classList.contains("focus-within:ring-ring")).toBe(true);
  }
});

it("keeps independent selections when adding or removing a district or property type", async () => {
  render(<Editor />);
  fireEvent.click(screen.getByRole('button',{name:'انتخاب مناطق مطلوب'}));await screen.findByLabelText('منطقه آزمایشی اول');
  for (const name of ["منطقه آزمایشی اول", "منطقه آزمایشی دوم"]) {
    fireEvent.click(screen.getByLabelText(name));
  }
  const remainingDistrict = screen.getByLabelText("منطقه آزمایشی دوم") as HTMLInputElement;
  remainingDistrict.focus();
  fireEvent.click(screen.getByLabelText("منطقه آزمایشی اول"));
  expect(remainingDistrict.checked).toBe(true);
  expect(document.activeElement).toBe(remainingDistrict);
  fireEvent.click(screen.getByRole('button',{name:/تأیید انتخاب/}));
  fireEvent.click(screen.getByLabelText('آپارتمان آزمایشی'));fireEvent.click(screen.getByLabelText('ویلای آزمایشی'));
  fireEvent.click(screen.getByLabelText("آپارتمان آزمایشی"));
  const payload = JSON.parse(screen.getByTestId("payload").textContent!)[0];
  expect(payload.districts).toEqual([12]);
  expect(payload.property_types).toEqual([22]);
});
