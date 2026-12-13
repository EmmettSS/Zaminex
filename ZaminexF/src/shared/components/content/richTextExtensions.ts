import {TextStyle,Color} from '@tiptap/extension-text-style';
// Adapted from DiakoLight basic-content-editor-helpers; text only.
import Document from '@tiptap/extension-document';
import Text from '@tiptap/extension-text';
import Paragraph from '@tiptap/extension-paragraph';
import Bold from '@tiptap/extension-bold';
import Italic from '@tiptap/extension-italic';
import Underline from '@tiptap/extension-underline';
import Heading from '@tiptap/extension-heading';
import Blockquote from '@tiptap/extension-blockquote';
import CodeBlock from '@tiptap/extension-code-block';
import HardBreak from '@tiptap/extension-hard-break';
import TextAlign from '@tiptap/extension-text-align';
import {BulletList,OrderedList,ListItem,ListKeymap} from '@tiptap/extension-list';
import {UndoRedo} from '@tiptap/extensions/undo-redo';
export const richExtensions=[TextStyle,Color,Document,Text,Paragraph,Bold,Italic,Underline,Heading.configure({levels:[2,3]}),Blockquote,CodeBlock,HardBreak,TextAlign.configure({types:['heading','paragraph']}),BulletList,OrderedList,ListItem,ListKeymap,UndoRedo];
