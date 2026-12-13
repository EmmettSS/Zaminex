import {useEffect, useState} from 'react';
import {usePermissions} from '../../lib/permissions';
import {apiFetch, readJson} from '../../lib/apiClient';
import {AIDescription, makeAIDescriptionFetcher} from './AIDescription';
import {Btn} from './Btn';

export function AIAnalysis({entity, id, title, csrfToken}: {
  entity: 'property' | 'staff'; id: string | number; title: string; csrfToken?: string;
}) {
  const {can} = usePermissions();
  const allowed = entity === 'property' ? can('property.view') :
    can('consultant.analytics') && can('property.view') && can('listing.view') &&
    can('task.view') && can('followup.view') && can('deal.view');
  const identity = `${entity}:${id}`;
  const [availability, setAvailability] = useState({identity: "", enabled: false});
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active: AbortController | null = null;
    const load = () => {
      active?.abort();
      const controller = new AbortController();
      active = controller;
      setAvailability({identity, enabled: false}); setError(false);
      if (!allowed) return;
      apiFetch('/common/api/ai-availability/', {signal: controller.signal, notifyErrors: false}, csrfToken).then(async response => {
        const data = await readJson(response, {notifyErrors: false});
        if (!response.ok) throw new Error('unavailable');
        if (!controller.signal.aborted) setAvailability({identity, enabled: data?.[entity] === true});
      }).catch(() => {if (!controller.signal.aborted) setError(true);});
    };
    load();
    window.addEventListener('focus', load);
    window.addEventListener('zaminex:ai-settings-changed', load);
    return () => {
      active?.abort();
      window.removeEventListener('focus', load);
      window.removeEventListener('zaminex:ai-settings-changed', load);
    };
  }, [allowed, entity, id, identity, csrfToken, retry]);
  if (!allowed) return null;
  if (error) return <div role="alert" className="rounded-xl border border-border bg-card p-5 space-y-3">
    <p className="text-sm">وضعیت فعال‌بودن تحلیل دریافت نشد.</p>
    <Btn onClick={() => setRetry(n => n + 1)}>تلاش دوباره</Btn>
  </div>;
  if (availability.identity !== identity || !availability.enabled) return null;
  return <AIDescription key={`${entity}:${id}`} reloadKey={id} title={title} fetchFn={makeAIDescriptionFetcher(entity, id, csrfToken)}/>;
}
