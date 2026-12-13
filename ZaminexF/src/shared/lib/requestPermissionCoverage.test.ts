import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { expect, it } from 'vitest';
import { requestPermissionRequirement } from './requestPermissions';
const root = join(import.meta.dirname, '../..');
function sources(dir: string): string[] {
 return readdirSync(dir,{withFileTypes:true}).flatMap(item=>item.isDirectory()?sources(join(dir,item.name)): /\.tsx?$/.test(item.name)&&!item.name.includes('.test.')?[join(dir,item.name)]:[]);
}
it('classifies every statically named application API family, including form helpers and reports',()=>{
 const missing: string[]=[]; let checked=0;
 for(const file of sources(root)) {
  const source=ts.createSourceFile(file,readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true);
  function visit(node:ts.Node) {
   let url='';
   if(ts.isStringLiteralLike(node)) url=node.text;
   if(ts.isTemplateExpression(node)) url=node.head.text+node.templateSpans.map(span=>'1'+span.literal.text).join('');
   if(/^\/(?:[^/]+\/api\/|api\/reports\/|accounts\/)/.test(url)&&!url.includes('//')) {
    // A literal ending at the API prefix is a composition base, not an operation.
    if(!/\/api\/$/.test(url)&&url!='/accounts/') {
     const urls = url.startsWith('/crm/api/1/')
       ? ['property-cases','inquiries','deals','viewings','contracts','introductions'].map(resource=>url.replace('/crm/api/1/',`/crm/api/${resource}/`))
       : [url];
     for (const candidate of urls) { checked++; if(requestPermissionRequirement(candidate)===null) missing.push(relative(root,file)+': '+candidate); }
    }
   }
   ts.forEachChild(node,visit);
  }
  visit(source);
 }
 expect(checked).toBeGreaterThan(150); expect(missing).toEqual([]);
}, 20000);
it('prevents new direct private fetches bypassing the shared transport',()=>{
 const exemptions: Record<string, (argument: string) => boolean> = {
  'app/App.tsx': argument => argument === 'loginUrl', // CSRF/login refresh during logout only.
  'features/auth/LoginPage.tsx': argument => argument === '"/common/api/login-stats/"',
  'features/propertyFiles/pages/RequestOffersPage.tsx': argument => argument.startsWith('`${basePath()}/data/') || argument.startsWith('`${basePath()}/feedback/'),
 };
 const bypasses:string[]=[];
 for(const file of sources(root)) {
  const name=relative(root,file); if(name === 'shared/lib/apiClient.ts')continue;
  const source=ts.createSourceFile(file,readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true);
  function visit(node:ts.Node) {
   if(ts.isCallExpression(node)&&((ts.isIdentifier(node.expression)&&node.expression.text==='fetch')||(ts.isPropertyAccessExpression(node.expression)&&node.expression.name.text==='fetch'))) { const argument = node.arguments[0]?.getText(source) || ''; if (!exemptions[name]?.(argument)) bypasses.push(name+': '+argument); }
   ts.forEachChild(node,visit);
  }
  visit(source);
 }
 expect(bypasses).toEqual([]);
}, 20000);
