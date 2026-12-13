// @vitest-environment jsdom
import {afterEach,it,expect,vi} from 'vitest';
import {render,screen,cleanup} from '@testing-library/react';
import {Editor} from '@tiptap/react';
import {RichTextEditor} from './RichTextEditor';
import {RichTextContent} from './RichTextContent';
import {richExtensions} from './richTextExtensions';
import {richDocument,richText} from './richText';
afterEach(()=>{cleanup();vi.restoreAllMocks();});
it('formats selected Persian text and serializes marks without links',()=>{
 const editor=new Editor({extensions:richExtensions,content:richDocument(undefined,'بند قرارداد')});
 editor.commands.setTextSelection({from:1,to:4});editor.commands.toggleBold();
 expect(editor.getJSON().content?.[0].content?.[0].marks).toEqual([{type:'bold'}]);
 expect(richText(editor.getJSON())).toBe('بند قرارداد');
 expect(editor.schema.marks.link).toBeUndefined();
 editor.commands.setContent('<p><a href="https://example.com">متن</a></p>');
 expect(JSON.stringify(editor.getJSON())).not.toContain('href');editor.destroy();
});
it('provides a fixed toolbar with no floating toolbar or link control',async()=>{
 render(<RichTextEditor label="ویرایش متن آزمون" text="بند اول" onChange={vi.fn()}/>);
 expect(await screen.findByRole('textbox',{name:'ویرایش متن آزمون'},{timeout:5000})).toBeTruthy();
 expect(screen.getByRole('toolbar',{name:'ابزارهای ویرایش متن آزمون'})).toBeTruthy();
 expect(screen.queryByRole('toolbar',{name:'قالب‌بندی متن انتخاب‌شده',hidden:true})).toBeNull();
 expect(screen.queryByRole('button',{name:'لینک'})).toBeNull();
});
it('prints semantic formatting without rendering links or HTML',()=>{
 render(<RichTextContent text="" document={{type:'doc',content:[{type:'paragraph',attrs:{textAlign:'center'},content:[{type:'text',text:'متن <script>',marks:[{type:'bold'},{type:'underline'}]}]}]}}/>);
 expect(document.querySelector('strong u, u strong')).toBeTruthy();
 expect(document.querySelector('p')?.style.textAlign).toBe('center');
 expect(document.querySelector('script')).toBeNull();expect(document.querySelector('a')).toBeNull();
});
it('sets and clears text color and preserves it in rendered output',()=>{
 const editor=new Editor({extensions:richExtensions,content:richDocument(undefined,'تبصره')});
 editor.commands.setTextSelection({from:1,to:6});editor.commands.setColor('#b91c1c');
 const doc=editor.getJSON();
 expect(doc.content?.[0].content?.[0].marks).toContainEqual({type:'textStyle',attrs:{color:'#b91c1c'}});
 const {container}=render(<RichTextContent document={doc} text=""/>);
 expect(container.querySelector('span')?.style.color).toBe('rgb(185, 28, 28)');
 editor.commands.unsetColor();
 expect(JSON.stringify(editor.getJSON())).not.toContain('b91c1c');editor.destroy();
});
