import type {ContractRecord} from '../lib/commercialDomain';
export function ContractDocumentHeading({contract,title}:{contract:ContractRecord;title:string}){
 const date=contract.contract_details?.sale_effective_date;
 const dateLabel=date&&/^\d{4}-\d{2}-\d{2}$/.test(date)?new Date(date+'T12:00:00').toLocaleDateString('fa-IR'):'ثبت نشده';
 return <header className="contract-title space-y-3"><h2 className="text-center text-xl font-bold">{title}</h2><div className="contract-meta grid gap-2 rounded-xl border p-3 text-xs sm:grid-cols-2 bg-card"><p><span>شماره قرارداد: </span><strong dir="ltr">{contract.contract_number}</strong></p><p><span>تاریخ تنظیم: </span><strong>{dateLabel}</strong></p></div>{contract.status==='CANCELLED'?<p className="contract-status">لغوشده — این پیش‌نویس اعتبار اجرایی ندارد.</p>:contract.status!=='FINALIZED'?<p className="contract-status">پیش‌نویس — این قرارداد هنوز قطعی نشده است.</p>:null}</header>;
}
