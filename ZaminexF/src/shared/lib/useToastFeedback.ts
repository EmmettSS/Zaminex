import { useCallback } from 'react';
import { toast } from './utils';

/** Transient action feedback belongs to the shared toast outlet. */
export function useToastFeedback(type: 'success' | 'info' = 'success') {
  const notify = useCallback((message: string) => {
    if (message) toast({type, message});
  }, [type]);
  return notify;
}
