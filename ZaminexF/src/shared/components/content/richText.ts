// Text-only adaptation of DiakoLight basic-content-editor helpers.
export type RichDocument={type:string;text?:string;attrs?:Record<string,any>;marks?:Array<{type:string;attrs?:{color?:string}}>;content?:RichDocument[]};

export function richText(node:RichDocument):string {
 if(node.type==='text')return node.text||'';
 if(node.type==='hardBreak')return '\n';
 return (node.content||[]).map(richText).join(['paragraph','heading','codeBlock'].includes(node.type)?'':'\n');
}
export function richDocument(document:RichDocument|Record<string,never>|undefined,text=''):RichDocument{
 return document?.type==='doc'?document as RichDocument:{type:'doc',content:text.split('\n').map(line=>({type:'paragraph',...(line?{content:[{type:'text',text:line}]}:{})}))};
}
