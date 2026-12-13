import React from 'react';
import {render, type RenderOptions} from '@testing-library/react';
import {ToastContainer} from '../components/ui/ToastContainer';

/** Mount the same global feedback outlet used by the CRM shell. */
export function renderWithToast(ui: React.ReactNode, options?: RenderOptions) {
  const Wrapper = options?.wrapper;
  return render(ui, {...options, wrapper: ({children}) => <>
    <ToastContainer/>
    {Wrapper ? <Wrapper>{children}</Wrapper> : children}
  </>});
}
