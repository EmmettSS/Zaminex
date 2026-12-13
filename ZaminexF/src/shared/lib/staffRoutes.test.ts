import { expect, it } from 'vitest';
import { buildAppPath, getPageTitle, parseAppLocation } from './appRouting';
it('uses canonical staff URLs and accepts bookmarked consultant URLs', () => {
  for (const prefix of ['staff', 'consultants']) {
    expect(parseAppLocation(`/app/${prefix}/`, '', 'admin-dashboard')).toEqual({page: 'consultants'});
    expect(parseAppLocation(`/app/${prefix}/new/`, '', 'admin-dashboard')).toEqual({page: 'add-consultant'});
    expect(parseAppLocation(`/app/${prefix}/17/`, '', 'admin-dashboard')).toEqual({page: 'consultants', consultantId: '17'});
    expect(parseAppLocation(`/app/${prefix}/17/edit/`, '', 'admin-dashboard')).toEqual({page: 'edit-consultant', consultantId: '17'});
  }
  expect(buildAppPath('consultants')).toBe('/app/staff/');
  expect(buildAppPath('consultants', 17)).toBe('/app/staff/17/');
  expect(buildAppPath('add-consultant')).toBe('/app/staff/new/');
  expect(buildAppPath('edit-consultant', 17)).toBe('/app/staff/17/edit/');
  expect(getPageTitle('consultants')).toBe('فضای کارمندان | زمینکس');
});
