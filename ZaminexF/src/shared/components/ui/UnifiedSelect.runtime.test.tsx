// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { UnifiedSelect } from "./UnifiedSelect";

afterEach(cleanup);
it("preserves form values, empty options, disabled options and uncontrolled reset", async () => {
  const change = vi.fn();
  const { container } = render(<form><UnifiedSelect name="status" aria-label="وضعیت" defaultValue="active" onChange={change}>
    <option value="">همه</option><option value="active">فعال</option><option value="closed" disabled>بسته</option>
  </UnifiedSelect></form>);
  const form = container.querySelector("form")!;
  const native = container.querySelector("select")!;
  expect(screen.getByRole("combobox").textContent).toContain("فعال");
  expect(new FormData(form).get("status")).toBe("active");
  fireEvent.change(native, { target: { value: "" } });
  expect(change).toHaveBeenCalledOnce();
  expect(screen.getByRole("combobox").textContent).toContain("همه");
  expect(new FormData(form).get("status")).toBe("");
  await act(async () => { form.reset(); await Promise.resolve(); });
  expect(screen.getByRole("combobox").textContent).toContain("فعال");
});
it("updates labels and selection when dependent options change", () => {
  const { rerender } = render(<UnifiedSelect aria-label="شهر" value="1" onChange={() => {}}><option value="1">اول</option></UnifiedSelect>);
  rerender(<UnifiedSelect aria-label="شهر" value="2" onChange={() => {}}><option value="2">دوم</option></UnifiedSelect>);
  expect(screen.getByRole("combobox").textContent).toContain("دوم");
});
it("keeps required validation and moves focus to the visible trigger", () => {
  const { container } = render(<form><UnifiedSelect name="city" aria-label="شهر" required><option value="">انتخاب کنید</option></UnifiedSelect></form>);
  let valid = true;
  act(() => { valid = container.querySelector("form")!.checkValidity(); });
  expect(valid).toBe(false);
  expect(document.activeElement).toBe(screen.getByRole("combobox"));
  expect(screen.getByRole("combobox").getAttribute("aria-invalid")).toBe("true");
});
it("opens the authored list and sends a real change event after choosing an option", async () => {
  Element.prototype.scrollIntoView = vi.fn();
  const change = vi.fn();
  const { container } = render(<form><UnifiedSelect name="choice" aria-label="انتخاب" defaultValue="a" onChange={change}><option value="a">اول</option><option value="b">دوم</option></UnifiedSelect></form>);
  fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });
  const option = await screen.findByRole("option", { name: "دوم" });
  fireEvent.pointerUp(option, { pointerType: "touch" });
  fireEvent.click(option);
  expect(new FormData(container.querySelector("form")!).get("choice")).toBe("b");
  expect(change).toHaveBeenCalledOnce();
});
it("preserves multiple selections and allows toggling without clearing other people", async () => {
  const change = vi.fn();
  const { container } = render(<form><UnifiedSelect name="members" multiple defaultValue={["a"]} aria-label="کارشناسان" onChange={change}><option value="a">اول</option><option value="b">دوم</option></UnifiedSelect></form>);
  expect(screen.getByRole("button", { name: "کارشناسان" }).textContent).toContain("اول");
  fireEvent.keyDown(screen.getByRole("button", { name: "کارشناسان" }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitemcheckbox", { name: "دوم" }));
  expect(new FormData(container.querySelector("form")!).getAll("members")).toEqual(["a", "b"]);
  expect(screen.getByRole("menuitemcheckbox", { name: "دوم" }).getAttribute("aria-checked")).toBe("true");
  fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "اول" }));
  expect(new FormData(container.querySelector("form")!).getAll("members")).toEqual(["b"]);
  expect(change).toHaveBeenCalledTimes(2);
});
it('opens more than four options in a searchable dialog and keeps native form values',async()=>{
 const {container}=render(<form><UnifiedSelect name="long" aria-label="انتخاب بلند">{['یک','دو','سه','چهار','پنج'].map((label,i)=><option key={i} value={String(i)}>{label}</option>)}</UnifiedSelect></form>);
 fireEvent.click(screen.getByRole('combobox'));
 expect(await screen.findByRole('dialog')).toBeTruthy();
 fireEvent.change(screen.getByRole('searchbox',{name:'جست‌وجوی گزینه‌ها'}),{target:{value:'پنج'}});
 fireEvent.click(screen.getByRole('option',{name:'پنج'}));
 expect(new FormData(container.querySelector('form')!).get('long')).toBe('4');
 expect(screen.queryByRole('dialog')).toBeNull();
});
it('keeps short lists as a dropdown',async()=>{
 render(<UnifiedSelect aria-label="کوتاه">{['یک','دو','سه','چهار'].map((label,i)=><option key={i} value={String(i)}>{label}</option>)}</UnifiedSelect>);
 fireEvent.keyDown(screen.getByRole('combobox'),{key:'Enter'});
 expect(await screen.findByRole('listbox')).toBeTruthy();expect(screen.queryByRole('dialog')).toBeNull();
});
it('keeps disabled options and multiple form values in the long-list dialog',async()=>{
 const {container}=render(<form><UnifiedSelect multiple name="people" aria-label="اشخاص" defaultValue={['0']}>{['یک','دو','سه','چهار','پنج'].map((label,i)=><option disabled={i===4} key={i} value={String(i)}>{label}</option>)}</UnifiedSelect></form>);
 fireEvent.click(screen.getByRole('button',{name:'اشخاص'}));
 fireEvent.click(await screen.findByRole('option',{name:'دو'}));
 expect(new FormData(container.querySelector('form')!).getAll('people')).toEqual(['0','1']);
 expect((screen.getByRole('option',{name:'پنج'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.click(screen.getByRole('button',{name:'تأیید انتخاب‌ها'}));expect(screen.queryByRole('dialog')).toBeNull();
});

it("distinguishes empty and selected text without fading disabled selected values", () => {
  const { rerender } = render(<UnifiedSelect aria-label="وضعیت انتخاب" value="" onChange={() => {}}><option value="">انتخاب کنید</option><option value="a">انتخاب واقعی</option></UnifiedSelect>);
  expect(screen.getByRole("combobox").querySelector("span")!.classList.contains("text-muted-foreground")).toBe(true);
  rerender(<UnifiedSelect aria-label="وضعیت انتخاب" value="a" disabled onChange={() => {}}><option value="">انتخاب کنید</option><option value="a">انتخاب واقعی</option></UnifiedSelect>);
  const control = screen.getByRole("combobox") as HTMLButtonElement;
  expect(control.disabled).toBe(true);
  expect(control.classList.contains("disabled:opacity-50")).toBe(false);
  expect(control.querySelector("span")!.classList.contains("text-foreground")).toBe(true);
});

it.each([{multiple:false, count:2}, {multiple:false, count:5}, {multiple:true, count:2}, {multiple:true, count:5}])("keeps selected values readable and locked for $count options, multiple=$multiple", ({multiple, count}) => {
  render(<fieldset disabled><UnifiedSelect aria-label="قفل" multiple={multiple} defaultValue={multiple ? ["0"] : "0"} className="disabled:opacity-50">{Array.from({length:count}, (_, i) => <option key={i} value={String(i)}>گزینه {i}</option>)}</UnifiedSelect></fieldset>);
  const control = screen.getByRole(multiple ? "button" : "combobox");
  expect(control.matches(":disabled")).toBe(true);
  expect(control.classList.contains("disabled:opacity-100")).toBe(true);
  expect(control.classList.contains("disabled:opacity-50")).toBe(false);
  expect(control.querySelector("span")!.classList.contains("text-foreground")).toBe(true);
});


it("uses only the field label for a long-list title and preserves selection", () => {
  const change = vi.fn();
  const {container} = render(<form><label><span>نوع مرجع ملک</span><UnifiedSelect name="propertyType" defaultValue="0" onChange={change}>
    <option value="">انتخاب نوع ملک</option>
    {['اقامتگاه بوم‌گردی', 'باغ', 'باغ‌ویلا', 'پارکینگ مستقل', 'خانه کلنگی'].map((label, i) => <option key={i} value={String(i)}>{label}</option>)}
  </UnifiedSelect></label></form>);
  fireEvent.click(screen.getByRole("combobox"));
  expect(screen.getByRole("heading").textContent).toBe("نوع مرجع ملک");
  expect(screen.getByRole("listbox", {name: "نوع مرجع ملک"})).toBeTruthy();
  fireEvent.click(screen.getByRole("option", {name: "باغ"}));
  expect(new FormData(container.querySelector("form")!).get("propertyType")).toBe("1");
  expect(change).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("combobox"));
  expect(screen.getByRole("heading").textContent).toBe("نوع مرجع ملک");
});

it.each([2,6])('selects and clears all enabled options in a %s-option multiple list',async count=>{
 const {container}=render(<form><UnifiedSelect multiple selectAll name="areas" aria-label="محله‌های آزمون">{Array.from({length:count},(_,i)=><option key={i} value={String(i)} disabled={i===count-1}>محله {i}</option>)}</UnifiedSelect></form>);
 const trigger=screen.getByRole('button',{name:'محله‌های آزمون'});
 if(count>4) fireEvent.click(trigger); else fireEvent.keyDown(trigger,{key:'Enter'});
 const all=await screen.findByRole(count>4?'button':'menuitem',{name:'انتخاب همه'});
 fireEvent.click(all);
 expect(new FormData(container.querySelector('form')!).getAll('areas')).toEqual(Array.from({length:count-1},(_,i)=>String(i)));
 fireEvent.click(screen.getByRole(count>4?'button':'menuitem',{name:'لغو انتخاب همه'}));
 expect(new FormData(container.querySelector('form')!).getAll('areas')).toEqual([]);
});
