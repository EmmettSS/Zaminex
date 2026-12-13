import {expect,it} from 'vitest';
import {persianStatus} from './StatusBadge';
it.each([['completed','تکمیل‌شده'],['scheduled','برنامه‌ریزی‌شده'],['cancelled','لغوشده'],['UNRECOGNIZED','وضعیت نامشخص'],['تأییدشده','تأییدشده']])('never exposes raw system status %s',(raw,label)=>{expect(persianStatus(raw)).toBe(label);});
