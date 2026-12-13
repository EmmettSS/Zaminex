import {useEffect,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';

/** The app action slot stays outside the scrolling page; standalone forms use sticky. */
export function CaseActionBar({label,children}:{label:string;children:ReactNode}){
 const [host,setHost]=useState<HTMLElement|null>(null);
 useEffect(()=>{setHost(document.getElementById('page-actions'));},[]);
 const bar=<div role="region" aria-label={label} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">{children}</div>;
 return host?createPortal(<div className="mx-auto w-full max-w-7xl p-4">{bar}</div>,host):<div className="sticky bottom-0 z-30 pt-3">{bar}</div>;
}
