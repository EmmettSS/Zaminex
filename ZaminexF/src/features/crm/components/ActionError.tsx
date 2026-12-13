import { useEffect } from 'react';
import { toast } from '../../../shared/lib/utils';
export function ActionError({message}: {message: string}) {
  useEffect(() => { if (message) toast({type: 'error', message}); }, [message]);
  return null;
}
