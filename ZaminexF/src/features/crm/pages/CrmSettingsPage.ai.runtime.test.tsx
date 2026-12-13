// @vitest-environment jsdom
import React from 'react';
import {afterEach, expect, it, vi} from 'vitest';
import {render, cleanup, fireEvent, screen, waitFor} from '@testing-library/react';
import {CrmSettings} from './CrmSettingsPage';
import {patch} from '../lib/crmApi';
vi.mock('../../../shared/lib/permissions', () => ({usePermissions: () => ({can: () => true})}));
vi.mock('../lib/useCrmLoad', () => ({useLoad: () => ({data: {'/crm/api/workflow-settings/current/': {staff_ai_refresh_hours: 2}}, error: null, loading: false, reload: vi.fn()})}));
vi.mock('../lib/workflowPolicy', () => ({refreshWorkflowPolicy: vi.fn()}));
vi.mock('../lib/crmApi', () => ({patch: vi.fn().mockResolvedValue({})}));
afterEach(() => {cleanup(); vi.clearAllMocks();});
it('keeps AI controls out of workflow settings and never submits their values', async () => {
 render(<CrmSettings csrfToken="test" navigate={vi.fn()}/>);
 expect(screen.queryByLabelText('فاصله تحلیل مجدد (ساعت)')).toBeNull();
 expect(screen.queryByText('تحلیل هوش مصنوعی کارمندان')).toBeNull();
 fireEvent.click(screen.getByRole('button', {name: 'ذخیره تنظیمات'}));
 await waitFor(() => expect(patch).toHaveBeenCalled());
 expect(vi.mocked(patch).mock.calls[0][2]).not.toHaveProperty('staff_ai_refresh_hours');
});
