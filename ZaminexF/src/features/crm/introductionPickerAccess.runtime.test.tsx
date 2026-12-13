// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {render, cleanup,fireEvent,screen} from '@testing-library/react';
import {IntroductionFilePicker} from './components/IntroductionFilePicker';
vi.mock('../propertyFiles/components/PropertyFileExplorer',()=>({PropertyFileExplorer:({onSelectForInquiry}:any)=><button onClick={()=>onSelectForInquiry(91)}>انتخاب فایل آزمایشی</button>}));
vi.mock('../propertyFiles/components/PropertyFileDetailModal',()=>({PropertyFileDetailModal:()=>null}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('preserves the actionable server reason when checking an explorer file fails',async()=>{
 const onIntroduce=vi.fn();
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({detail:'مجوز مشاهده این پرونده را ندارید.'}),{status:403,headers:{'Content-Type':'application/json'}})));
 render(<IntroductionFilePicker inquiryId={61} csrfToken="" matches={[]} offerable onIntroduce={onIntroduce}/>);
 fireEvent.click(screen.getByRole('tab',{name:'جست‌وجوی فایل‌های عرضه'}));
 fireEvent.click(screen.getByRole('button',{name:'انتخاب فایل آزمایشی'}));
 expect(await screen.findByRole('alert')).toHaveProperty('textContent','مجوز مشاهده این پرونده را ندارید.');
 expect(onIntroduce).not.toHaveBeenCalled();
});
