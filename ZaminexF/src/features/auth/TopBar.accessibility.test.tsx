import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { TopBar } from './TopBar';
it.each([0, 3])('names the notification button and exposes its open state (%s unread)', unreadCount => {
  const html = renderToStaticMarkup(<TopBar userName="کاربر" role="admin" onCmd={() => {}} onNotif={() => {}} onMenu={() => {}} collapsed={false} onToggleSidebar={() => {}} notifOpen unreadCount={unreadCount} />);
  expect(html).toContain(`aria-label="${unreadCount ? 'اعلان‌ها، 3 خوانده‌نشده' : 'اعلان‌ها'}" aria-expanded="true"`);
});
