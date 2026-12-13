"""Reconcile observed UI slices; never infer passing workflows or API authorization."""
import csv
from pathlib import Path
from collections import Counter
ROOT = Path(__file__).resolve().parents[1]
ALIASES = {
 'admin/dashboard':'admin-dashboard','app/property-files':'property-files',
 'my-property-files':'my-property-files',
 'properties/24/edit':'edit-property','consultants/18':'consultant-detail',
 'tasks/calendar':'tasks-calendar',
 'tasks/new':'create-task',
 'crm/pipelines':'crm-pipelines',
 'my-properties':'my-properties','property-files/new':'create-property-file',
 'consultants/new':'add-consultant',
 'crm-property-cases':'crm-property-cases','crm/property-cases/12':'crm-property-cases',
 'crm-reviews':'crm-reviews','reviews':'crm-reviews',
 'property-register':'add-property','property-register?id=11':'add-property','property-register?id=12':'add-property',
 'crm/deals/1':'crm-deals',
 'crm-contacts':'crm-contacts','crm-contacts/12':'crm-contacts','crm-contacts/13':'crm-contacts',
 'inquiry-register':'crm-inquiry-register','inquiry-register?id=1':'crm-inquiry-register',
 'crm-inquiries':'crm-inquiries','crm/inquiries':'crm-inquiries','crm/inquiries/1':'crm-inquiries',
 'crm/inbox':'crm-inbox','consultant/dashboard':'consultant-dashboard',
 'my-tasks':'my-tasks','my-tasks?view=board':'tasks-kanban','my-tasks?view=calendar':'tasks-calendar',
 'activity':'activity','my-follow-ups':'my-followups','follow-ups/new':'create-followup',
 'follow-ups':'follow-ups','crm/viewings':'crm-viewings','crm/introductions':'crm-introductions',
 'tickets/received':'tickets-received','tickets/new':'create-ticket',
 'crm/deals':'crm-deals','crm/finance':'crm-finance','crm/reports':'crm-reports',
 'properties':'properties','properties/24':'property-detail',
 'property-files/27':'property-file-detail','property-files/27/edit':'edit-property-file',
 'property-files/explore':'property-files-explore','settings':'settings-workspace',
 'settings/ranges':'settings-ranges','crm/settings':'crm-settings',
 'crm/deal-types':'crm-deal-types','crm/deal-types?preview=2':'crm-deal-types',
 'settings/guide':'guide','permissions':'settings-permissions','consultants':'consultants',
 'locations':'manage-districts','districts':'manage-districts','features':'manage-attributes',
 'attributes':'manage-attributes','profile':'my-profile','profile/edit':'my-profile-edit',
 'profile/security':'my-profile-security','crm/contracts':'crm-contracts',
 'settings/login-options':'settings-login-options',
}
with (ROOT/'VISUAL-COVERAGE.csv').open(newline='') as f:
 observations=list(csv.DictReader(f))
with (ROOT/'COVERAGE.csv').open(newline='') as f:
 reader=csv.DictReader(f); fields=reader.fieldnames; coverage=list(reader)
indexed={}; unmatched=[]
for line, obs in enumerate(observations,2):
 role={'ZaminexAdmin':'admin','consultant':'sajjad'}.get(obs['role'],obs['role'])
 page=obs['page']; canonical=ALIASES.get(page)
 if page=='dashboard': canonical='consultant-dashboard' if role=='sajjad' else 'admin-dashboard'
 if page=='property-files': canonical='my-property-files' if role=='sajjad' else 'property-files'
 if canonical is None:
  unmatched.append((line,page,role)); continue
 evidence=ROOT/obs['evidence']
 if not evidence.is_file(): raise SystemExit(f'Missing evidence: {evidence}')
 indexed.setdefault((canonical,role),[]).append((line,obs))
changed=0
for row in coverage:
 found=indexed.get((row['page'],row['نقش']),[])
 if not found: continue
 changed+=1
 denied=all(('هدایت' in o['state'] or 'عدم مجوز' in o['state']) for _,o in found)
 row['ورود_و_خواندن']='محدودیت رابط مشاهده شد؛ مجوز API بررسی نشده' if denied else 'مشاهده محدود؛ سناریوهای ثبت‌شده در جدول بصری'
 mobile=[str(n) for n,o in found if o['viewport'].startswith('390x')]
 if mobile: row['موبایل']='مشاهده محدود؛ نه تأیید کامل واکنش‌گرایی'
 row['شاهد_و_یادداشت']='VISUAL-COVERAGE.csv ردیف‌های '+','.join(str(n) for n,_ in found)+'؛ موفقیت گردش/مجوز سرور/حالت‌های دیگر از مشاهده استنتاج نشده'
with (ROOT/'COVERAGE.csv').open('w',newline='') as f:
 w=csv.DictWriter(f,fieldnames=fields);w.writeheader();w.writerows(coverage)
missing=[r for r in coverage if (r['page'],r['نقش']) not in indexed]
lines=['# تطبیق پوشش بصری با ماتریس اصلی','','این تطبیق فقط مشاهدهٔ رابط را ثبت می‌کند؛ نتیجهٔ موفق گردش، آزمون کد یا مجوز API از تصویر استنتاج نمی‌شود. فهرست اولیه هنوز شامل نام‌های مستعار مسیر است و درصد اتمام از آن محاسبه نمی‌شود.','',f'- مشاهده‌های ثبت‌شده: {len(observations)}',f'- ترکیب صفحه/نقش دارای مشاهدهٔ نگاشت‌شده: {changed} از {len(coverage)} ردیف اولیه',f'- ردیف‌های بدون شاهد نگاشت‌شده: {len(missing)}','', '## ردیف‌های بدون شاهد نگاشت‌شده','','نبود نگاشت الزاماً به معنی نبود مشاهدهٔ قدیمی نیست؛ شاهد باید پیدا و صریح اضافه شود.','']
lines += [f"- {r['page']} / {r['نقش']} — {r['عنوان']}" for r in missing]
lines += ['','## مشاهده‌های خارج از نگاشت','','این موارد حفظ شده‌اند و به مسیر دیگر خودکار تعمیم داده نمی‌شوند.','']
lines += [f'- ردیف {n}: {page} / {role}' for n,page,role in unmatched]
(ROOT/'COVERAGE-RECONCILIATION.fa.md').write_text('\n'.join(lines)+'\n')
print({'observations':len(observations),'mapped_page_roles':changed,'initial_page_roles':len(coverage),'without_mapped_evidence':len(missing),'unmapped_observations':len(unmatched)})
