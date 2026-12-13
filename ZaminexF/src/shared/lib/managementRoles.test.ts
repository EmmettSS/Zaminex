import { describe, expect, it } from 'vitest';
import { ALL_PERMISSION_CODES, isStaffRole, pageIsAllowed, roleLabel, userRoleLabel } from './permissions';
import { getNavigationGroups, getSettingsEntries } from './navigation';
import { readPropertyFileListState } from '../../features/propertyFiles/lib/propertyFileListState';
import { isBaseAssignableRole, roleSelectOptions } from './useRoles';

describe('independent management roles', () => {
  it('honors delegated grants and denies revoked permissions', () => {
    for (const role of ['general_manager', 'internal_manager'] as const) {
      for (const page of ['settings-permissions', 'manage-districts', 'manage-property-types', 'manage-attributes', 'crm-deal-types', 'settings-contract-templates'] as const) expect(pageIsAllowed(page, role, ALL_PERMISSION_CODES)).toBe(true);
      expect(isStaffRole(role)).toBe(true);
      for (const page of ['settings-permissions','manage-districts','crm-contracts','crm-finance'] as const) expect(pageIsAllowed(page,role,[])).toBe(false);
      expect(pageIsAllowed('crm-settings', role, ALL_PERMISSION_CODES)).toBe(true);
      expect(pageIsAllowed('settings-notifications', role, ALL_PERMISSION_CODES)).toBe(true);
      expect(getSettingsEntries(role, ALL_PERMISSION_CODES).some(e=>e.page==='settings-permissions')).toBe(true);
    }
    expect(pageIsAllowed('crm-contracts','internal_manager',ALL_PERMISSION_CODES)).toBe(true);
    expect(pageIsAllowed('crm-finance','internal_manager',ALL_PERMISSION_CODES)).toBe(true);
    expect(pageIsAllowed('crm-contracts','general_manager',ALL_PERMISSION_CODES)).toBe(true);
  });
  it('resolves navigation and labels', () => {
    for (const role of ['general_manager','internal_manager'] as const) {
      const pages=getNavigationGroups(role,ALL_PERMISSION_CODES).flatMap(g=>g.items.map(i=>i.page));
      expect(pages).toContain('consultants'); expect(pages).toContain('crm-pipelines');
      expect(pages).toContain('manage-districts');
    }
    expect(roleLabel('admin')).toBe('مدیر سیستم'); expect(roleLabel('general_manager')).toBe('مدیر کل'); expect(userRoleLabel('INTERNAL_MANAGER')).toBe('مدیر داخلی');
  });
  it('allows explicitly delegated contract templates outside the excluded management roles', () => {
    for (const role of ['consultant', 'range_manager', 'finance'] as const) {
      expect(pageIsAllowed('settings-contract-templates', role, ['contract_template.manage'])).toBe(true);
      expect(pageIsAllowed('settings-contract-templates', role, [])).toBe(false);
      expect(pageIsAllowed('settings-contract-templates', role, null)).toBe(false);
      expect(getSettingsEntries(role, ['contract_template.manage']).some(entry => entry.page === 'settings-contract-templates')).toBe(true);
    }
  });
  it('shows company-wide supply for both managers', () => {
    for (const role of ['general_manager', 'internal_manager'] as const) {
      const state = readPropertyFileListState(new URLSearchParams('consultant=7'), role, true);
      expect(state.responsibilityScope).toBe('all'); expect(state.filters.consultant).toBe('7');
    }
  });
  it('assigns management roles as base roles only by system admin', () => {
    expect(isBaseAssignableRole('GENERAL_MANAGER')).toBe(true);
    expect(isBaseAssignableRole('INTERNAL_MANAGER')).toBe(true);
    expect(roleSelectOptions([],true).map(r=>r.value)).toContain('GENERAL_MANAGER');
    expect(roleSelectOptions([],false)).toEqual([]);
  });
});

it('includes operational read and independent case action permissions in the frontend catalog', () => {
  for (const code of ['property.view','listing.view','contract.view','case.reopen','case.assign_owner','case.assign_appraiser','ticket.view','report.view']) {
    expect(ALL_PERMISSION_CODES).toContain(code);
  }
});
