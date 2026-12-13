import {AccessibleModal} from '../../../shared/components/ui/AccessibleModal';
import { useErrorState } from "../../../shared/lib/useErrorState";
import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ExternalLink, X } from 'lucide-react';
import { apiErrorMessage, apiFetch, readJson } from '../../../shared/lib/apiClient';
import { buildAppPath } from '../../../shared/lib/appRouting';
import type { Page, Property, Role } from '../../../shared/lib/types';

const PropertyDetail = lazy(() => import('../pages/PropertyDetail').then(module => ({ default: module.PropertyDetail })));

export function PropertyDetailModal({ propertyId, csrfToken, role, currentUserId, onClose, navigate, nested = false }: {
  nested?: boolean;
  propertyId: number | string | null | undefined;
  csrfToken: string;
  role: Role;
  currentUserId?: string | number | null;
  onClose: () => void;
  navigate: (page: Page, id?: string | number) => void;
}) {
  const resolvedPropertyId = Number.isSafeInteger(Number(propertyId)) && Number(propertyId) > 0 ? String(Number(propertyId)) : null;
  const [property, setProperty] = useState<Property | null>(null);
  const [error, setError] = useErrorState('');
  const [revision, setRevision] = useState(0);
  const trigger = useRef(document.activeElement as HTMLElement | null);
  useEffect(() => {
    const controller = new AbortController();
    setProperty(null);
    setError('');
    if (!resolvedPropertyId) return () => controller.abort();
    void apiFetch(`/properties/api/properties/${resolvedPropertyId}/`, { signal: controller.signal }, csrfToken)
      .then(async response => {
        const data = await readJson(response);
        if (!response.ok) throw new Error(apiErrorMessage(data, 'اطلاعات ملک در دسترس نیست یا اجازه مشاهده آن را ندارید.'));
        if (!controller.signal.aborted) setProperty(data);
      })
      .catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'دریافت اطلاعات ملک ناموفق بود.'); });
    return () => controller.abort();
  }, [resolvedPropertyId, csrfToken, revision]);
  const loading = <p role="status" className="p-8 text-center text-muted-foreground">در حال دریافت جزئیات ملک…</p>;
  const content = <>
{!resolvedPropertyId ? <p role="status" className="p-8 text-center text-muted-foreground">ملک هنوز ثبت نشده است؛ ابتدا اطلاعات کارشناسی را ذخیره کنید.</p> : error ? <div className="space-y-3 p-8"><p role="alert">{error}</p><button type="button" onClick={() => setRevision(value => value + 1)} className="rounded-xl border px-4 py-2">تلاش دوباره</button></div> : property && String(property.id) === resolvedPropertyId ? <Suspense fallback={loading}>
            <PropertyDetail key={String(property.id)} property={property} role={role} currentUserId={currentUserId} csrfToken={csrfToken} preview navigate={(page, id) => { onClose(); navigate(page, id); }} />
          </Suspense> : loading}
  </>;
  if(nested)return <AccessibleModal open title="جزئیات ملک" onClose={onClose} maxWidthClass="max-w-6xl">{content}</AccessibleModal>;
  return <Dialog.Root open onOpenChange={open => { if (!open) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm" />
      <Dialog.Content dir="rtl" aria-describedby={undefined} onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus(); }} className="fixed left-1/2 top-1/2 z-50 flex max-h-[90vh] w-[calc(100%-2rem)] max-w-6xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-xl">
        <header className="relative z-40 flex shrink-0 items-center justify-between gap-4 border-b border-border px-5 py-3">
          <Dialog.Title className="font-bold">جزئیات ملک</Dialog.Title>
          <div className="flex items-center gap-3">
            {resolvedPropertyId ? <a href={buildAppPath('property-detail', resolvedPropertyId)} target="_blank" rel="noopener noreferrer" onClick={onClose} className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm hover:bg-secondary focus-visible:outline-primary">مشاهده کامل <ExternalLink size="1rem" /></a> : null}
            <Dialog.Close aria-label="بستن جزئیات ملک" className="rounded-lg p-2 hover:bg-secondary focus-visible:outline-primary"><X size="1.125rem" /></Dialog.Close>
          </div>
        </header>
        <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {content}
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
