// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TasksCalendar } from "./TasksCalendar";
import { todayJalali, jalaliToGregorianISO } from "../../../shared/lib/jdate";
afterEach(cleanup);
function task() {
 const {jy,jm,jd}=todayJalali();
 return {id:9,title:'کار آزمایشی تقویم',status:'PENDING',due:jalaliToGregorianISO(`${jy}-${String(jm).padStart(2,'0')}-${String(jd).padStart(2,'0')}`)};
}
it('opens the selected task directly from the calendar preview',()=>{
 const open=vi.fn();render(<TasksCalendar tasks={[task()]} onOpenTask={open}/>);
 fireEvent.click(screen.getByRole('button',{name:'مشاهده کار آزمایشی تقویم'}));
 expect(open).toHaveBeenCalledWith('9');
 expect(screen.queryByText('وظایف روز')).toBeNull();
});
it('closes the day summary when opening one of its tasks',()=>{
 const open=vi.fn();render(<TasksCalendar tasks={[task()]} onOpenTask={open}/>);
 fireEvent.click(screen.getByRole('button',{name:`کارهای روز ${todayJalali().jd.toLocaleString('fa-IR',{useGrouping:false})}`}));
 expect(screen.getByText('وظایف روز')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'کار آزمایشی تقویم'}));
 expect(open).toHaveBeenCalledWith('9');
 expect(screen.queryByText('وظایف روز')).toBeNull();
});
