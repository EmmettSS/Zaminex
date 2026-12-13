import {useState} from 'react';
import {RichTextEditor} from '../../../shared/components/content/RichTextEditor';
import {RichTextContent} from '../../../shared/components/content/RichTextContent';
import type {RichDocument} from '../../../shared/components/content/richText';
import {AccessibleModal} from './AccessibleModal';
import {Btn} from './CrmUIKit';

export function ContractArticleEditor({label,generated,document,locked,busy,onChange,onSave}:{label:string;generated:RichDocument;document?:RichDocument;locked:boolean;busy:boolean;onChange:(document:RichDocument)=>void;onSave:(document:RichDocument)=>Promise<unknown>}){
 const [confirm,setConfirm]=useState(false);
 return <section className="space-y-3 rounded-xl border p-4 bg-card"><h3 className="font-bold">{label}</h3>
 {locked?<RichTextContent document={document||generated} text=""/>:<><RichTextEditor label={label} document={document||generated} text="" disabled={busy} onChange={onChange}/><p className="text-xs leading-7 text-muted-foreground">تا پیش از ویرایش یا ذخیرهٔ متن، اطلاعات همین ماده در متن قرار می‌گیرد. متن ویرایش‌شده حفظ می‌شود؛ برای جایگزینی با اطلاعات تازه، بازسازی را بزنید.</p><div className="flex flex-wrap gap-2"><Btn color="light" disabled={busy} onClick={()=>document?setConfirm(true):onChange(generated)}>بازسازی {label}</Btn><Btn disabled={busy} onClick={()=>{void onSave(document||generated);}}>ذخیره {label}</Btn></div></>}
 <AccessibleModal open={confirm} title="بازسازی متن ماده؟" onClose={()=>setConfirm(false)}><div className="space-y-4"><p>ویرایش دستی این ماده با متن ساخته‌شده از اطلاعات فعلی و قالب همین قرارداد جایگزین شود؟</p><div className="flex gap-2"><Btn onClick={()=>{onChange(generated);setConfirm(false);}}>بازسازی متن</Btn><Btn color="light" onClick={()=>setConfirm(false)}>انصراف</Btn></div></div></AccessibleModal>
 </section>;
}
