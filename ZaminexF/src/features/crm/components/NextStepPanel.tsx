import type {ReactNode} from "react";
import {openWorkPath,workTargetPath} from "../../../shared/lib/notificationTarget";
import type {Page} from '../../../shared/lib/types';
import {formatJalaliDateTime} from '../../../shared/lib/jdate';
import type {CrmNavigate} from '../types';
import {Btn} from './CrmUIKit';

export type NextStep = {
 key:string; headline:string; body:string; canAct:boolean;
 state:'action'|'waiting'|'done'|'unknown'; owner:string; dueAt:string|null;
 target:{page:Page;id:string|number;query?:string}|null;
};
export function NextStepPanel({guidance,navigate,currentPage,currentId,children}:{guidance:NextStep;navigate:CrmNavigate;currentPage?:Page;currentId?:string|number|null;children?:ReactNode}){
 const target=guidance.target;
 const same=target?.page===currentPage && String(target?.id)===String(currentId);
 const date=guidance.dueAt && Number.isFinite(Date.parse(guidance.dueAt)) ? formatJalaliDateTime(guidance.dueAt).full : null;
 return <section aria-label="قدم بعدی پرونده" className="mb-5 rounded-2xl border border-primary/30 bg-primary/5 p-4">
  <span className="text-xs font-bold text-primary">قدم بعدی</span>
  <h3 className="mt-1 text-sm font-bold">{guidance.headline}</h3>
  {guidance.body?<p className="mt-1 text-xs leading-relaxed text-muted-foreground">{guidance.body}</p>:null}
  {guidance.owner || date?<div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">{guidance.owner?<span>مسئول: {guidance.owner}</span>:null}{date?<span>موعد: {date}</span>:null}</div>:null}
  {guidance.canAct && target && !same?<div className="mt-3"><Btn color="light" onClick={()=>{if(target.query)openWorkPath(workTargetPath({...target,id:String(target.id)}));else navigate(target.page,target.id);}}>ادامه این کار</Btn></div>:null}
  {children}
 </section>;
}
