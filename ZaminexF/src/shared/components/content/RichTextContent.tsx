import {Fragment,type ReactNode} from 'react';
import {richDocument,type RichDocument} from './richText';
/** Render a fixed set of text nodes; never render user HTML or resource attributes. */
export function RichTextContent({document,text}:{document?:RichDocument|Record<string,never>;text:string}){
 const render=(node:RichDocument,index:number):ReactNode=>{
  const children=(node.content||[]).map(render);
  const align=node.attrs?.textAlign;
  const style={whiteSpace:'pre-wrap' as const,overflowWrap:'anywhere' as const,...(['left','right','center','justify'].includes(align)?{textAlign:align}: {})};
  if(node.type==='text'){let result:ReactNode=node.text;for(const mark of node.marks||[]){if(mark.type==='textStyle'&&/^#[0-9a-fA-F]{6}$/.test(mark.attrs?.color||''))result=<span style={{color:mark.attrs!.color}}>{result}</span>;if(mark.type==='bold')result=<strong>{result}</strong>;if(mark.type==='italic')result=<em>{result}</em>;if(mark.type==='underline')result=<u>{result}</u>;}return <Fragment key={index}>{result}</Fragment>;}
  switch(node.type){case 'doc':return <Fragment key={index}>{children}</Fragment>;case 'paragraph':return <p key={index} style={style}>{children.length?children:<br/>}</p>;case 'heading':return node.attrs?.level===2?<h2 key={index} style={style}>{children}</h2>:<h3 key={index} style={style}>{children}</h3>;case 'hardBreak':return <br key={index}/>;case 'bulletList':return <ul key={index} style={{listStyleType:'disc',paddingInlineStart:"1.5rem"}}>{children}</ul>;case 'orderedList':return <ol key={index} start={Number.isInteger(node.attrs?.start)?node.attrs?.start:1} style={{listStyleType:'decimal',paddingInlineStart:"1.5rem"}}>{children}</ol>;case 'listItem':return <li key={index}>{children}</li>;case 'blockquote':return <blockquote key={index} style={{borderInlineStart:'0.125rem solid currentColor',paddingInlineStart:"1rem"}}>{children}</blockquote>;case 'codeBlock':return <pre key={index} style={style}><code>{children}</code></pre>;default:return null;}
 };
 return <div className="space-y-3 leading-8" dir="rtl">{render(richDocument(document,text),0)}</div>;
}
