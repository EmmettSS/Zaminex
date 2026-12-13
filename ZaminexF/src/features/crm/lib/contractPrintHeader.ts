/** Source-form masthead. Identifiers always come from company settings. */
export function completeContractPrintHeader(doc:Document,header:HTMLElement,clone:HTMLElement,company:{guildId?:string;licenseNumber?:string;realEstateId?:string;companyName?:string;officeManagerName?:string;city?:string}){
 const line=(parent:HTMLElement,text:string)=>{const p=doc.createElement('p');p.textContent=text;parent.appendChild(p);return p;};
 const documentTitle=clone.querySelector('.contract-title h2')?.textContent||'قرارداد';
 const fixed=doc.createElement('div');fixed.className='contract-official-heading';
 const institutions=doc.createElement('div');
 for(const text of ['سازمان ثبت اسناد و املاک کشور','اتاق اصناف ایران','کمیسیون تخصصی مشاوران املاک','کارگروه اجرایی املاک و مستغلات'])line(institutions,text);
 const motto=doc.createElement('div');
 const logos=doc.createElement('div');logos.className='contract-header-logos';
 const officeLogo=header.querySelector('img');if(officeLogo)logos.appendChild(officeLogo);
 line(motto,'به نام خدا');
 motto.appendChild(logos);
 line(motto,'(ای کسانیکه ایمان آورده اید به عهد و پیمانی که می بندید وفا کنید)');
 const ministry=doc.createElement('div');
 line(ministry,'وزارت صنعت معدن و تجارت');line(ministry,'هیات عالی نظارت');
 line(ministry,`خلاصه این ${documentTitle} در صفحه ۱ دفتر ثبت مشاور، جلد ۱ به شماره ........ در تاریخ ........................ ثبت شده است.`).className='contract-register-note';
 fixed.append(institutions,motto,ministry);
 const details=doc.createElement('div');details.className='contract-form-heading';
 const original=clone.querySelector('.contract-title');
 const metadata=original?.querySelector('.contract-meta');
 if(metadata)details.appendChild(metadata);
 const title=doc.createElement('div');title.className='contract-form-title';line(title,'سامانه ثبت معاملات املاک و مستغلات کشور');
 const heading=original?.querySelector('h2');if(heading)title.appendChild(heading);details.appendChild(title);
 const identifiers=doc.createElement('div');identifiers.className='contract-office-identifiers';
 for(const [label,value] of [['شناسه صنفی',company.guildId],['شماره پروانه کسب اتحادیه',company.licenseNumber || company.realEstateId]]){
  const p=line(identifiers,label+': ');const strong=doc.createElement('strong');strong.dir='ltr';strong.textContent=value||'ثبت نشده';p.appendChild(strong);
 }
 details.appendChild(identifiers);
 const tracking=doc.createElement('div');tracking.className='contract-tracking';line(tracking,'کد رهگیری: ................................');line(tracking,'تاریخ صدور کد رهگیری: ................................');
 const status=original?.querySelector('.contract-status');
 const endnote=doc.createElement('footer');endnote.className='contract-endnote';
 if(status)endnote.appendChild(status);
 clone.appendChild(endnote);
 const signatureTable=doc.createElement('table');signatureTable.className='contract-final-signatures';
 const row=signatureTable.createTBody().insertRow();
 const verification=row.insertCell();verification.className='contract-office-verification';
 const value=(text?:string)=>text||'ثبت نشده';
 line(verification,`با احراز هویت طرفین ${documentTitle} و مدارک و مستندات مورد معامله، تمام مراتب مندرج در این ${documentTitle} به تأیید و گواهی ${value(company.officeManagerName)}، مدیریت واحد صنفی ${value(company.companyName)}، کد صنفی ${value(company.guildId)}، ${value(company.city)} رسید.`);
 clone.querySelectorAll<HTMLElement>('.contract-signature[data-party-name]').forEach(party=>{
  const cell=row.insertCell();
  line(cell,`امضا و اثر انگشت ${party.dataset.partyRole}`);
  line(cell,party.dataset.partyName||'ثبت نشده');
  party.remove();
 });
 clone.appendChild(signatureTable);
 original?.remove();
 header.prepend(fixed,details,tracking);
}
