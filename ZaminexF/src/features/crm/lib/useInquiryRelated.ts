import {useLoad} from './useCrmLoad';
import type {Row} from '../types';

type Access = {introductions:boolean;viewings:boolean;deals:boolean;contracts:boolean};
// Each resource owns its loading/error boundary. A failed contract cannot erase
// successful introductions; the shared loader keeps its existing all-or-nothing contract.
export function useInquiryRelated(id:string|null,csrfToken:string,version:number|undefined,enabled:boolean,access:Access){
 const prefix=id ? `/crm/api/inquiries/${id}/` : '';
 const matchesUrl=enabled && id ? `${prefix}matches/` : '';
 const url=(kind:keyof Access)=>enabled && id && access[kind] ? `/crm/api/${kind}/?inquiry=${encodeURIComponent(id)}&page_size=100` : '';
 const introductionsUrl=url('introductions'),viewingsUrl=url('viewings'),dealsUrl=url('deals'),contractsUrl=url('contracts');
 const matches=useLoad(matchesUrl?[matchesUrl]:[],csrfToken,[version]);
 const introductions=useLoad(introductionsUrl?[introductionsUrl]:[],csrfToken,[version]);
 const viewings=useLoad(viewingsUrl?[viewingsUrl]:[],csrfToken,[version]);
 const deals=useLoad(dealsUrl?[dealsUrl]:[],csrfToken,[version]);
 const contracts=useLoad(contractsUrl?[contractsUrl]:[],csrfToken,[version]);
 function section(load:ReturnType<typeof useLoad>,path:string){return {rows:(load.data[path] || []) as Row[],loading:Boolean(path)&&load.loading,error:path?load.error:'',reload:load.reload};}
 return {matches:section(matches,matchesUrl),introductions:section(introductions,introductionsUrl),viewings:section(viewings,viewingsUrl),deals:section(deals,dealsUrl),contracts:section(contracts,contractsUrl),reload:async()=>{await Promise.all([matches.reload(),introductions.reload(),viewings.reload(),deals.reload(),contracts.reload()]);}};
}
