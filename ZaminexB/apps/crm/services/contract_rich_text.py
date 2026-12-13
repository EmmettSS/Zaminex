"""Bounded, text-only Tiptap document. No HTML, links or external resources."""
import re
from django.core.exceptions import ValidationError


def document_text(node):
    kind=node.get('type')
    if kind=='text': return node['text']
    if kind=='hardBreak': return '\n'
    return ('' if kind in {'paragraph','heading','codeBlock'} else '\n').join(document_text(child) for child in node.get('content',[]))


def validate_contract_document(document):
    if document=={}: return document
    children={'doc':{'paragraph','heading','blockquote','codeBlock','bulletList','orderedList'},'paragraph':{'text','hardBreak'},'heading':{'text','hardBreak'},'blockquote':{'paragraph','heading','blockquote','codeBlock','bulletList','orderedList'},'codeBlock':{'text'},'bulletList':{'listItem'},'orderedList':{'listItem'},'listItem':{'paragraph','heading','blockquote','codeBlock','bulletList','orderedList'},'text':set(),'hardBreak':set()}
    count=0
    def fail(): raise ValidationError({'body_document':'ساختار متن قالب‌بندی‌شده معتبر نیست؛ لینک و تصویر مجاز نیست.'})
    def visit(node,depth):
        nonlocal count
        count+=1
        if count>12000 or depth>20 or not isinstance(node,dict): fail()
        kind=node.get('type')
        if kind not in children or set(node)-{'type','content','text','marks','attrs'}: fail()
        attrs=node.get('attrs',{})
        if not isinstance(attrs,dict): fail()
        allowed={'paragraph':{'textAlign'},'heading':{'level','textAlign'},'orderedList':{'start','type'},'codeBlock':{'language'}}.get(kind,set())
        if set(attrs)-allowed: fail()
        if 'textAlign' in attrs and attrs['textAlign'] not in [None,'left','right','center','justify']: fail()
        if kind=='heading' and attrs.get('level') not in [2,3]: fail()
        if 'start' in attrs and (type(attrs['start']) is not int or not 1<=attrs['start']<=100000): fail()
        if attrs.get('type') not in [None,'1','a','A','i','I']: fail()
        if attrs.get('language') is not None: fail()
        marks=node.get('marks',[])
        if not isinstance(marks,list) or len(marks)>4 or (marks and kind!='text'): fail()
        for mark in marks:
            if not isinstance(mark,dict): fail()
            if mark.get('type') == 'textStyle':
                if set(mark) != {'type','attrs'} or not isinstance(mark['attrs'],dict) or set(mark['attrs']) != {'color'} or not isinstance(mark['attrs']['color'],str) or not re.fullmatch(r'#[0-9a-fA-F]{6}',mark['attrs']['color']): fail()
            elif set(mark)!={'type'} or mark.get('type') not in {'bold','italic','underline'}: fail()
        content=node.get('content',[])
        if not isinstance(content,list): fail()
        if kind=='text':
            if not isinstance(node.get('text'),str) or not node['text'] or content: fail()
        elif 'text' in node: fail()
        for child in content:
            if not isinstance(child,dict) or child.get('type') not in children[kind]: fail()
            visit(child,depth+1)
    if not isinstance(document,dict) or document.get('type')!='doc': fail()
    visit(document,0)
    if len(document_text(document))>50000: fail()
    return document


def contract_article_keys(schema):
    layout = schema.get('layout') or {}
    if not layout.get('shared_articles'):
        return set()
    return {('subject_article' if section.get('placement') == 'subject' else 'financial_article' if section.get('placement') == 'financial' else 'article_' + section['key']) for section in layout.get('sections', [])}


def contract_document_keys(schema):
    keys = {'specific_terms'} | {item['key'] for section in schema.get('sections', []) if section['key'] == 'transaction' for item in section['fields'] if item['type'] == 'textarea'}
    return keys | contract_article_keys(schema)
