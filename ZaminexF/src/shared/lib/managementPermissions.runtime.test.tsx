// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ALL_PERMISSION_CODES, PermissionProvider, usePermissions } from './permissions';
afterEach(cleanup);
function Probe() {
  const { can } = usePermissions();
  return <div>{['role.manage','basics.manage','dealtype.manage','contract_template.manage','contract.manage','finance.view','finance.manage','finance.policy','workflow.manage','notification.manage','case.assign'].map(code=><span key={code}>{code}:{String(can(code as never))}</span>)}</div>;
}
it('honors explicit grants for internal managers',()=>{
 render(<PermissionProvider role="internal_manager" permissions={ALL_PERMISSION_CODES}><Probe/></PermissionProvider>);
 for(const code of ['role.manage','basics.manage','dealtype.manage','contract_template.manage','contract.manage','finance.view','finance.manage','finance.policy']) expect(screen.getByText(`${code}:true`)).toBeTruthy();
 for(const code of ['workflow.manage','notification.manage','case.assign']) expect(screen.getByText(`${code}:true`)).toBeTruthy();
});
it('general manager receives technical permissions only when granted',()=>{
 render(<PermissionProvider role="general_manager" permissions={ALL_PERMISSION_CODES}><Probe/></PermissionProvider>);
 expect(screen.getByText('contract.manage:true')).toBeTruthy();expect(screen.getByText('finance.view:true')).toBeTruthy();expect(screen.getByText('role.manage:true')).toBeTruthy();expect(screen.getByText('basics.manage:true')).toBeTruthy();
});

it.each(['internal_manager','general_manager','range_manager','consultant','finance'] as const)('%s loses every revoked permission', role=>{
 render(<PermissionProvider role={role} permissions={[]}><Probe/></PermissionProvider>);
 for(const code of ['role.manage','basics.manage','dealtype.manage','contract_template.manage','contract.manage','finance.view','finance.manage','finance.policy','workflow.manage','notification.manage','case.assign']) expect(screen.getByText(`${code}:false`)).toBeTruthy();
});
