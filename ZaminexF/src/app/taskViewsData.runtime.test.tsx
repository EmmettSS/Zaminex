import {ALL_PERMISSION_CODES} from "../shared/lib/permissions";
// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from './App';
const {filtered}=vi.hoisted(()=>({filtered:vi.fn()}));
vi.mock('../features/tasks/pages/TasksWorkspacePage',()=>({default:({board,list}:{board:{tasks:Array<{id:number}>};list:{onLoad:(filter:{status:string})=>Promise<unknown>}})=><><output data-testid="board">{board.tasks.map(task=>task.id).join(',')}</output><button onClick={()=>void list.onLoad({status:'IN_PROGRESS'}).then(filtered)}>فیلتر فهرست در حال انجام</button></>}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();filtered.mockReset();window.history.replaceState({},'','/');});
it('keeps every task for board/calendar after a filtered list request',async()=>{
 window.history.replaceState({},'','/app/my-tasks/');
 vi.stubGlobal('fetch',vi.fn(async(input)=>{
  const url=new URL(String(input),'http://localhost');
  return new Response(JSON.stringify(url.pathname==='/tasks/api/tasks/'?{results:url.searchParams.get('status')?[{id:1,status:'IN_PROGRESS'}]:[{id:1,status:'IN_PROGRESS'},{id:2,status:'COMPLETED'}],next:null}:{results:[]}));
 }));
 render(<App initialData={{isAuthenticated:true,loginUrl:'/accounts/login/',logoutUrl:'/accounts/logout/',csrfToken:'',role:'admin',permissions:ALL_PERMISSION_CODES,userName:'آزمایشی',currentConsultantId:'1',initialPage:'my-tasks',next:''}}/>);
 await waitFor(()=>expect(screen.getByTestId('board').textContent).toBe('1,2'));
 fireEvent.click(screen.getByRole('button',{name:'فیلتر فهرست در حال انجام'}));
 await waitFor(()=>expect(filtered).toHaveBeenCalledWith([{id:1,status:'IN_PROGRESS'}]));
 expect(screen.getByTestId('board').textContent).toBe('1,2');
});
