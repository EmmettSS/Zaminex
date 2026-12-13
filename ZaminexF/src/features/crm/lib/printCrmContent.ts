import {completeContractPrintHeader} from "./contractPrintHeader";
import printRegular from "../../../assets/fonts/IRANYekanXFaNum-Regular.woff2";
import printBold from "../../../assets/fonts/IRANYekanXFaNum-Bold.woff2";
import {apiFetch,readJson} from "../../../shared/lib/apiClient";
/** Print an isolated copy of already authorized UI data; never interpolate user HTML. */
export async function printCrmContent(content:HTMLElement,title:string,landscape=false,paperSize:"A4"|"A5"="A4"){
 const isContract=content.matches('.contract-document')||Boolean(content.querySelector('.contract-document'));
 const response=await apiFetch("/common/api/company-settings/");
 if(!response.ok)throw new Error("اطلاعات سربرگ دریافت نشد؛ دوباره تلاش کنید.");
 const company=await readJson(response);
 document.querySelectorAll('iframe[data-crm-print]').forEach(node=>node.remove());
 const frame=document.createElement('iframe');frame.dataset.crmPrint='true';frame.title='برگه چاپ';
 frame.style.cssText='position:fixed;width:0;height:0;border:0';document.body.appendChild(frame);
 const doc=frame.contentDocument;const target=frame.contentWindow;
 if(!doc || !target){frame.remove();throw new Error('پنجره چاپ در دسترس نیست.');}
 doc.documentElement.lang='fa';doc.documentElement.dir='rtl';doc.title=title;
 const style=doc.createElement('style');style.textContent=`@page{size:${paperSize} ${landscape?'landscape':'portrait'};margin:${paperSize==='A5'?'10mm':'15mm 15mm 20mm'};@bottom-center{content:'صفحه ' counter(page) ' از ' counter(pages);font-family:Tahoma,sans-serif;font-size:9pt;color:#444}}body{font-family:Tahoma,sans-serif;color:#111;font-size:0.75rem}h1{font-size:1.25rem}article{border:0.0625rem solid #888;padding:0.75rem;margin:0.875rem 0;break-inside:avoid}h2{font-size:1rem}p{line-height:1.9;margin:0.3125rem 0}.notes{height:4.0625rem;border-bottom:0.0625rem dotted #888}table{border-collapse:collapse;width:100%;table-layout:fixed}thead{display:table-header-group}th,td{border:0.0625rem solid #999;padding:0.5rem;text-align:right;vertical-align:top;overflow-wrap:anywhere}tr{break-inside:avoid}img{width:7.5rem;height:5.625rem;object-fit:contain}caption{font-weight:bold;margin:0.625rem}.letterhead{display:flex;align-items:center;gap:1.25rem;border-bottom:0.125rem solid #333;padding-bottom:0.875rem;margin-bottom:1.25rem;break-inside:avoid}.letterhead img{width:5.625rem;height:4.6875rem}.letterhead strong{display:block;font-size:1.25rem}.letterhead p{white-space:pre-wrap}`;
 style.textContent+=`
.contract-document{font-size:11pt;line-height:1.9}.contract-title{text-align:center;border-bottom:1px solid #222;padding-bottom:8pt;margin-bottom:12pt}.contract-title h2{font-size:16pt;margin:0 0 6pt}.contract-document .contract-article{margin:10pt 0;break-inside:auto}.contract-article>h2{font-size:11pt;border-bottom:1px solid #aaa;padding:4pt 0;margin:0 0 5pt;break-after:avoid}.contract-document h3{font-size:10pt;margin:6pt 0;break-after:avoid}.contract-document p{white-space:pre-wrap;overflow-wrap:anywhere;orphans:3;widows:3}.contract-document table{font-size:9pt;margin:6pt 0}.contract-document td,.contract-document th{padding:4pt 6pt}.contract-party{margin:8pt 0;break-inside:auto}.contract-party th{width:18%;background:#f1f1f1}.contract-party td{width:32%}.contract-signatures{margin-top:14pt}.contract-signatures>h2{break-after:avoid}.contract-signatures>div{display:grid;grid-template-columns:1fr 1fr;gap:10pt}.contract-signature{border:1px solid #aaa;min-height:80pt;padding:7pt;break-inside:avoid}.contract-signature p{font-size:9pt}.contract-parties-title{background:#e0d52d;color:#000;print-color-adjust:exact;-webkit-print-color-adjust:exact}.contract-parties-role{background:#a2d775;color:#000;print-color-adjust:exact;-webkit-print-color-adjust:exact}.contract-parties-column{background:#8dd9e8;color:#000;print-color-adjust:exact;-webkit-print-color-adjust:exact}.contract-document .sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}
`;
 if(isContract){
  doc.body.className='crm-contract-print';
  style.textContent+=`
@font-face{font-family:ZaminexPrint;src:url('${new URL(printRegular,window.location.href).href}') format('woff2');font-weight:400;font-display:swap}
@font-face{font-family:ZaminexPrint;src:url('${new URL(printBold,window.location.href).href}') format('woff2');font-weight:700;font-display:swap}
.crm-contract-print{font-family:ZaminexPrint,Tahoma,sans-serif;margin:0}
.crm-contract-print .letterhead{display:block;border:1pt solid #333;padding:0;margin-bottom:12pt;text-align:center}
.crm-contract-print .letterhead strong{font-size:14pt}.crm-contract-print .letterhead p{font-size:9pt;line-height:1.6;margin:2pt 0}
.crm-contract-print .letterhead img{width:48pt;height:48pt}.crm-contract-print .letterhead>div{flex:1}
.crm-contract-print .contract-title{border:1pt solid #333;border-top:0;padding:9pt 10pt;margin-bottom:12pt;break-inside:avoid}
.crm-contract-print .contract-title h2{font-size:15pt;margin:0 0 8pt}
.contract-meta{display:grid;grid-template-columns:1fr 1fr;text-align:right;border-top:1px solid #aaa;padding-top:6pt;gap:3pt 12pt;font-size:9pt}
.contract-meta p{margin:0}.contract-status{font-size:9pt;border-top:1px dashed #aaa;padding-top:5pt;margin-top:6pt}
.crm-contract-print .contract-article>h2{border:1px solid #555;background:#f0f0f0;padding:5pt 7pt;print-color-adjust:exact;-webkit-print-color-adjust:exact}
.crm-contract-print .contract-article>h2.contract-parties-title{background:#e0d52d}
.crm-contract-print .contract-parties-table{border:1px solid #333;font-size:8.5pt;line-height:1.65}
.crm-contract-print .contract-parties-table td,.crm-contract-print .contract-parties-table th{border-color:#555;padding:5pt}
.crm-contract-print .contract-endnote{margin-top:12pt;border-top:1px dashed #999;padding-top:5pt;text-align:center;break-inside:avoid;font-size:8pt}
.crm-contract-print .contract-endnote p{font-size:8pt;line-height:1.6;margin:2pt 0}
.crm-contract-print .contract-endnote strong{font-size:9pt}
.crm-contract-print .contract-final-signatures{margin-top:8pt;break-inside:avoid;font-size:9pt}
.crm-contract-print .contract-final-signatures td{height:62pt;border:1px solid #333;padding:5pt;text-align:center}
.crm-contract-print .contract-final-signatures .contract-office-verification{width:48%;text-align:justify}
.crm-contract-print .contract-final-signatures p{font-size:8pt;line-height:1.6;margin:0}
.contract-party-address{text-align:right;white-space:pre-wrap;overflow-wrap:anywhere}
.crm-contract-print .contract-signature{border-color:#555;min-height:72pt;padding:8pt}
.crm-contract-print .contract-official-heading{display:grid;grid-template-columns:1fr 1.3fr 1fr;gap:8pt;padding:8pt;align-items:start}
.crm-contract-print .contract-header-logos{display:flex;justify-content:center;align-items:center;gap:8pt;margin:5pt 0;break-inside:avoid}
.crm-contract-print .contract-header-logos img{width:42pt;height:42pt;object-fit:contain}
.crm-contract-print .contract-official-heading p{font-size:8pt;line-height:1.45;margin:0}
.crm-contract-print .contract-register-note{margin-top:8pt!important}
.crm-contract-print .contract-form-heading{display:grid;grid-template-columns:1fr 1.1fr 1fr;border-top:1px solid #333}
.crm-contract-print .contract-form-heading>div{padding:5pt 7pt;min-width:0}
.crm-contract-print .contract-form-title{border-inline:1px solid #333}
.crm-contract-print .contract-form-title h2{font-size:12pt;margin:0}
.crm-contract-print .contract-meta{display:block;border:0;font-size:8pt}
.crm-contract-print .contract-meta p,.crm-contract-print .contract-office-identifiers p{font-size:8pt;line-height:1.5}
.crm-contract-print .contract-tracking{display:grid;grid-template-columns:1fr 1fr;border-top:1px solid #333;background:#e0d52d;print-color-adjust:exact;-webkit-print-color-adjust:exact;padding:2pt 7pt;text-align:right}
.crm-contract-print .contract-tracking p{font-size:8pt;margin:0}

`;
 }
 doc.head.appendChild(style);
 const header=doc.createElement('header');header.className='letterhead';
 let logo:HTMLImageElement|undefined;
 if(company.printLogo){
  const url=new URL(company.printLogo,window.location.origin);
  if(url.origin!==window.location.origin || !url.pathname.startsWith('/media/company/letterhead/')){frame.remove();throw new Error('آدرس لوگوی سربرگ معتبر نیست.');}
  logo=doc.createElement('img');logo.src=url.href;logo.alt='لوگوی مجموعه';logo.dataset.requiredPrintLogo='true';header.appendChild(logo);
 }
 const identity=doc.createElement('div');if(isContract)identity.className='contract-company-identity';
 const name=doc.createElement('strong');name.textContent=company.companyName || '';identity.appendChild(name);
 for(const value of [company.printDescription,isContract&&company.licenseNumber?`شماره پروانه کسب: ${company.licenseNumber}`:'',[company.phone,company.email].filter(Boolean).join(' · '),company.address])if(value){const line=doc.createElement('p');line.textContent=value;identity.appendChild(line);}
 if(!isContract)header.appendChild(identity);doc.body.appendChild(header);
 if(!isContract){const heading=doc.createElement('h1');heading.textContent=title;doc.body.appendChild(heading);}
 const clone=doc.createElement('main');
 clone.appendChild(content.cloneNode(true));
 if(content.tagName==='BODY'){const body=clone.firstElementChild!;body.replaceWith(...Array.from(body.childNodes));}
 if(isContract){completeContractPrintHeader(doc,header,clone,company);clone.querySelector('.contract-endnote')?.prepend(identity);}
 clone.querySelectorAll('img').forEach(img=>{img.loading='eager';});
 clone.querySelectorAll('button,input,[data-print-hidden]').forEach(node=>node.remove());doc.body.appendChild(clone);
 target.addEventListener('afterprint',()=>frame.remove(),{once:true});
 const print=()=>{if(!frame.isConnected)return;target.focus();target.print();};
 try{
  await Promise.all(Array.from(doc.images).map(img=>new Promise<void>((resolve,reject)=>{
   if(img.complete){if(img.dataset.requiredPrintLogo==='true' && !img.naturalWidth)reject(new Error('لوگوی سربرگ بارگیری نشد.'));else resolve();return;}
   const finish=(failed=false)=>{window.clearTimeout(timer);img.removeEventListener('load',loaded);img.removeEventListener('error',failedLoad);if(failed && img.dataset.requiredPrintLogo==='true')reject(new Error('لوگوی سربرگ بارگیری نشد؛ دوباره تلاش کنید.'));else resolve();};
   const loaded=()=>finish();const failedLoad=()=>finish(true);
   const timer=window.setTimeout(()=>finish(true),5000);
   img.addEventListener('load',loaded,{once:true});img.addEventListener('error',failedLoad,{once:true});
  })));
  if(isContract&&doc.fonts)await Promise.race([Promise.all([doc.fonts.load('400 11pt ZaminexPrint'),doc.fonts.load('700 11pt ZaminexPrint')]),new Promise(resolve=>window.setTimeout(resolve,5000))]);
  print();
 }catch(error){frame.remove();throw error;}

 return frame;
}
