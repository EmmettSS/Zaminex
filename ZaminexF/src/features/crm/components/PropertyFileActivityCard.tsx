import {PropertyFileDetailModal} from "../../propertyFiles/components/PropertyFileDetailModal";
import {Btn} from "./CrmUIKit";
import {useState, type ReactNode} from "react";
import {ImageOff, MapPin, Ruler, LockKeyhole, Handshake, FileSignature} from "lucide-react";
import {propertyFilePriceLabel} from "../../../shared/lib/propertyFileExplore";
import {formatFaNumber} from "../lib/commercialDomain";
import type {Row, CrmNavigate} from "../types";

export function PropertyFileActivityCard({file,title,children,className="",navigate,compact=false,introductionState,availabilityMessage,inquiryId}:{inquiryId?:string|number;availabilityMessage?:string;introductionState?:string;compact?:boolean;file?:Row|null;title?:string;children:ReactNode;className?:string;navigate?:CrmNavigate}) {
  const [failedImage,setFailedImage]=useState("");
  const [detailsOpen,setDetailsOpen]=useState(false);
  const name=title || file?.title || "فایل عرضه";
  const image=String(file?.imageUrl || "");
  const ownProgress = introductionState === "NEGOTIATION" || introductionState === "CONTRACT";
  const locked = Boolean(introductionState && introductionState !== "AVAILABLE" && !ownProgress);
  const lockLabel = introductionState === "SUPERSEDED" ? "این ملک دوباره معرفی شده است" : availabilityMessage || "خارج از محدوده معرفی";
  return <><article className={`relative flex min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-sm ${locked ? "min-h-[28rem]" : ""} ${className}`}>
    <div aria-hidden={locked || undefined} className={`flex min-w-0 flex-1 ${compact ? "flex-row items-start" : "flex-col"} ${locked ? "pointer-events-none select-none opacity-60" : ""}`}>
      <div className={compact?"relative m-4 ml-0 h-24 w-28 shrink-0 overflow-hidden rounded-xl bg-secondary":"relative h-44 w-full shrink-0 overflow-hidden bg-secondary"}>
        {image && image!==failedImage ? <img src={image} alt={name} loading="lazy" width={800} height={600} className="absolute inset-0 h-full w-full object-contain" onError={()=>setFailedImage(image)}/> : <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground"><ImageOff size="1.625rem"/><span className="text-sm">بدون تصویر</span></div>}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-4">
        <div className="space-y-2">
          <h4 className={compact?"text-base font-bold leading-7":"min-h-14 text-xl font-bold leading-7"}>{name}</h4>
          {file ? <><p className={compact?"text-sm text-muted-foreground":"text-base text-muted-foreground"}>{file.dealTypeDisplay} · {file.propertyType}</p>
          <div className="flex flex-wrap gap-3 text-base text-muted-foreground"><span className="inline-flex items-center gap-1"><MapPin size="1rem"/>{[file.city,file.district].filter(Boolean).join("، ") || "محدوده نامشخص"}</span>{file.area!=null ? <span className="inline-flex items-center gap-1"><Ruler size="1rem"/>{formatFaNumber(file.area)} متر</span> : null}</div>
          <p className="text-base font-semibold text-primary"><span className="text-sm font-normal text-muted-foreground">مبلغ فعلی فایل: </span>{propertyFilePriceLabel(file)}</p></> : null}
        </div>
        {!locked && file?.id && navigate ? <div className="self-start"><Btn color="light" size={compact?"compact":"comfortable"} onClick={()=>setDetailsOpen(true)}>جزئیات فایل</Btn></div> : null}
        <div className="flex flex-1 flex-col gap-3 border-t pt-3 text-base">{ownProgress ? <p className="flex items-start gap-2 text-sm leading-7 text-muted-foreground">{introductionState === "CONTRACT" ? <FileSignature size={22} aria-hidden="true" className="mt-0.5 shrink-0 text-primary"/> : <Handshake size={22} aria-hidden="true" className="mt-0.5 shrink-0 text-primary"/>}<span>این ملک در همین پرونده به مرحله {introductionState === "CONTRACT" ? "قرارداد" : "مذاکره"} رسیده است.</span></p> : locked ? null : children}</div>
      </div>
    </div>
    {locked ? <div className="absolute inset-0 z-10 flex items-center justify-center bg-card/15 p-4 backdrop-blur-[1px]"><div className="flex max-w-full flex-col items-center gap-4 rounded-2xl border border-border/60 bg-card/70 px-5 py-6 text-center shadow-lg backdrop-blur-md"><LockKeyhole size={44} aria-hidden="true"/><p className="font-semibold">{lockLabel}</p></div></div> : null}
  </article>
  {!locked && detailsOpen && file?.id && navigate ? <PropertyFileDetailModal inquiryId={ownProgress ? inquiryId : undefined} propertyFileId={file.id} navigate={navigate} onClose={()=>setDetailsOpen(false)} readOnly/> : null}
  </>;
}
