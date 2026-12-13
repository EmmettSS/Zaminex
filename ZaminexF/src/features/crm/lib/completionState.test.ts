import {expect, it} from 'vitest';
import {isPropertyCompletionReady} from './completionState';
it('keeps the completion dialog closed until the server confirms the property and completion', () => {
 expect(isPropertyCompletionReady(null)).toBe(false);
 expect(isPropertyCompletionReady({status:'ACTIVE',resulting_property:17})).toBe(false);
 expect(isPropertyCompletionReady({status:'COMPLETED',resulting_property:null})).toBe(false);
 expect(isPropertyCompletionReady({status:'COMPLETED',resulting_property:17})).toBe(true);
});
