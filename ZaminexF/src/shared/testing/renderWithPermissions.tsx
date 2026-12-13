import {renderWithToast as render} from './renderWithToast';
import React from "react";
import { type RenderOptions } from "@testing-library/react";
import { ALL_PERMISSION_CODES, PermissionProvider } from "../lib/permissions";

/** Fully granted fixture for behavior tests. Permission-denial tests supply their own inner provider. */
export function renderWithPermissions(ui: React.ReactNode, options?: RenderOptions) {
  const Wrapper = options?.wrapper;
  return render(ui, { ...options, wrapper: ({ children }) => (
    <PermissionProvider permissions={ALL_PERMISSION_CODES}>
      {Wrapper ? <Wrapper>{children}</Wrapper> : children}
    </PermissionProvider>
  ) });
}
