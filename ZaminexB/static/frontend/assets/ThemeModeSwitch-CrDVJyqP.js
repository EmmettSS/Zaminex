import{c as r,x as E,r as y,y as f,A as _,B as w,D,j as d,F as g,G as t,H as k,a as S}from"./main-zKHnx4U0.js";/**
 * @license lucide-react v0.487.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const T=[["path",{d:"M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0",key:"1r0f0z"}],["circle",{cx:"12",cy:"10",r:"3",key:"ilqhr7"}]],H=r("map-pin",T);/**
 * @license lucide-react v0.487.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const N=[["rect",{width:"20",height:"14",x:"2",y:"3",rx:"2",key:"48i651"}],["line",{x1:"8",x2:"16",y1:"21",y2:"21",key:"1svkeh"}],["line",{x1:"12",x2:"12",y1:"17",y2:"21",key:"vw1qmm"}]],j=r("monitor",N);/**
 * @license lucide-react v0.487.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const I=[["path",{d:"M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z",key:"a7tn18"}]],O=r("moon",I);/**
 * @license lucide-react v0.487.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const b=[["circle",{cx:"12",cy:"12",r:"4",key:"4exip2"}],["path",{d:"M12 2v2",key:"tus03m"}],["path",{d:"M12 20v2",key:"1lh1kg"}],["path",{d:"m4.93 4.93 1.41 1.41",key:"149t6j"}],["path",{d:"m17.66 17.66 1.41 1.41",key:"ptbguv"}],["path",{d:"M2 12h2",key:"1t8f8n"}],["path",{d:"M20 12h2",key:"1q8mjw"}],["path",{d:"m6.34 17.66-1.41 1.41",key:"1m8zz5"}],["path",{d:"m19.07 4.93-1.41 1.41",key:"1shlcs"}]],A=r("sun",b),$={light:A,dark:O,system:j};function q({className:x}){const{theme:o,setTheme:M}=E(),[c,i]=y.useState(()=>f());y.useEffect(()=>{_(o)&&i(o)},[o]);const h=e=>{i(e),M(e)},u=(e,n)=>{var l,m;const a=t.indexOf(n);let s;if(e.key==="Home")s=t[0];else if(e.key==="End")s=t[t.length-1];else if(e.key==="ArrowLeft"||e.key==="ArrowDown")s=t[(a+1)%t.length];else if(e.key==="ArrowRight"||e.key==="ArrowUp")s=t[(a+t.length-1)%t.length];else return;e.preventDefault(),h(s),(m=(l=e.currentTarget.parentElement)==null?void 0:l.querySelector(`[data-theme-mode="${s}"]`))==null||m.focus()},p=w(c,D());return d.jsx("div",{role:"radiogroup",dir:"rtl","aria-label":"حالت رنگ",title:`حالت رنگ: ${g[c]} (${p?"تیره":"روشن"})`,className:S("theme-mode-switch",x),children:t.map(e=>{const n=$[e],a=e===c;return d.jsx("button",{type:"button",role:"radio","aria-checked":a,tabIndex:a?0:-1,"data-theme-mode":e,"aria-label":k[e],title:k[e],onClick:()=>h(e),onKeyDown:s=>u(s,e),className:"theme-mode-switch__option",children:d.jsx(n,{size:"1rem","aria-hidden":"true"})},e)})})}export{H as M,q as T};
