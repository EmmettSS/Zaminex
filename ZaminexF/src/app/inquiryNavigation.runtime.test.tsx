import {ALL_PERMISSION_CODES} from "../shared/lib/permissions";
// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App";
vi.mock("../features/crm/CrmPages", () => ({default: ({recordId,navigate}:{recordId?:string;navigate:(page:string,id?:number)=>void}) => <div><output data-testid="record">{recordId || "new"}</output><button onClick={()=>navigate("crm-inquiry-register",512)}>ادامه درخواست ثبت‌شده</button><button onClick={()=>navigate("crm-inquiry-register")}>درخواست تازه</button></div>}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();window.history.replaceState({},"","/");});
it("keeps the created inquiry selected during same-page navigation and clears it for a new request",async()=>{
 window.history.replaceState({},"","/app/inquiry-register/");
 vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify({results:[]}))));
 render(<App initialData={{isAuthenticated:true,loginUrl:"/accounts/login/",logoutUrl:"/accounts/logout/",csrfToken:"",role:"admin",permissions:ALL_PERMISSION_CODES,userName:"آزمایشی",currentConsultantId:"1",initialPage:"crm-inquiry-register",next:""}}/>);
 fireEvent.click(await screen.findByRole("button",{name:"ادامه درخواست ثبت‌شده"}));
 await waitFor(()=>expect(screen.getByTestId("record").textContent).toBe("512"));
 expect(window.location.search).toBe("?id=512");
 fireEvent.click(screen.getByRole("button",{name:"درخواست تازه"}));
 await waitFor(()=>expect(screen.getByTestId("record").textContent).toBe("new"));
});
