import {lazy,Suspense} from 'react';
import type {RichTextEditorProps} from './TiptapEditor';
const Editor=lazy(()=>import('./TiptapEditor').then(module=>({default:module.RichTextEditor})));
export function RichTextEditor(props:RichTextEditorProps){return <Suspense fallback={<div role="status" className="min-h-64 rounded-xl border p-4 text-sm bg-card">در حال آماده‌سازی ویرایشگر…</div>}><Editor {...props}/></Suspense>;}
