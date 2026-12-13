import {getRoleNavPages} from '../../shared/lib/navPages';
import type {Page, Role} from '../../shared/lib/types';

export const frequentPageCatalog = [
  'document-search', 'my-tasks', 'crm-inbox', 'activity', 'crm-inquiries',
  'crm-property-cases', 'crm-contacts', 'properties', 'property-files',
  'property-files-explore', 'crm-introductions', 'crm-viewings', 'follow-ups',
  'crm-deals', 'crm-contracts', 'crm-finance', 'crm-reports', 'crm-pipelines',
  'consultants', 'tickets-received',
] as const;
export type FrequentPage = typeof frequentPageCatalog[number];
export const defaultFrequentPages:Record<Role, FrequentPage[]> = {
  admin:['crm-inbox','crm-pipelines','crm-reports','consultants','crm-inquiries','crm-property-cases'],
  general_manager:['crm-pipelines','crm-reports','crm-inbox','crm-deals','crm-contracts','consultants'],
  internal_manager:['crm-inbox','crm-property-cases','crm-inquiries','crm-pipelines','my-tasks','tickets-received'],
  range_manager:['crm-inbox','crm-pipelines','crm-inquiries','crm-property-cases','consultants','my-tasks'],
  consultant:['my-tasks','crm-inquiries','property-files-explore','crm-introductions','crm-viewings','crm-deals'],
  finance:['crm-finance','crm-contracts','crm-reports','my-tasks','tickets-received','activity'],
};
export function canonicalFrequentPage(page:Page):FrequentPage | null {
  const canonical = page==='my-properties' || page==='all-properties' ? 'properties'
    : page==='my-property-files' ? 'property-files' : page==='my-followups' ? 'follow-ups' : page;
  return frequentPageCatalog.includes(canonical as FrequentPage) ? canonical as FrequentPage : null;
}
export function resolveFrequentLinks(role:Role, permissions:string[] | null, ranked:unknown) {
  if (permissions===null) return [];
  const candidates=getRoleNavPages(role,permissions).flatMap(entry=>{
    const canonicalPage=canonicalFrequentPage(entry.page);
    return canonicalPage ? [{...entry,canonicalPage}] : [];
  });
  const byPage=new Map(candidates.map(entry=>[entry.canonicalPage,entry]));
  const order=[...(Array.isArray(ranked)?ranked:[]),...defaultFrequentPages[role],...frequentPageCatalog];
  const seen=new Set<string>();
  return order.flatMap(page=>{
    if(typeof page!=='string' || seen.has(page)) return [];
    seen.add(page);
    const entry=byPage.get(page as FrequentPage);
    return entry ? [entry] : [];
  }).slice(0,6);
}
