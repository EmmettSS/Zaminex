import { describe, expect, it } from 'vitest';
import { behaviorSummary, emptyBehavior } from './dealBehavior';

describe('contract commission summary follows finance frozen at signature', () => {
  it('uses the newest frozen commission decision instead of the original behavior snapshot', () => {
    const policy = emptyBehavior();
    expect(behaviorSummary(policy, [
      { action: 'frozen_finance', enabled: false },
      { action: 'edit_content' },
      { action: 'frozen_finance', enabled: true },
    ])).toContain('بدهی کمیسیون طبق تقسیم انتخابی ایجاد می‌شود.');
    expect(policy.commission.enabled).toBe(false);
  });
  it('also respects a frozen decision disabling commission', () => {
    const policy = emptyBehavior();
    policy.commission.enabled = true;
    expect(behaviorSummary(policy, [{ action: 'frozen_finance', enabled: false }])).toContain('کمیسیون خودکار ایجاد نمی‌شود.');
  });
  it('uses neutral wording for contract previews before finance is frozen', () => {
    for (const enabled of [false, true]) {
      const policy = emptyBehavior();
      policy.commission.enabled = enabled;
      const summary = behaviorSummary(policy, [{ action: 'edit_content' }]);
      expect(summary).toContain('ایجاد بدهی کمیسیون تابع تنظیمات مستقل کمیسیون است.');
      expect(summary).not.toContain('کمیسیون خودکار ایجاد نمی‌شود.');
      expect(summary).not.toContain('بدهی کمیسیون طبق تقسیم انتخابی ایجاد می‌شود.');
    }
    expect(behaviorSummary(emptyBehavior(), [])).toContain('ایجاد بدهی کمیسیون تابع تنظیمات مستقل کمیسیون است.');
  });
  it('leaves ordinary behavior summaries unchanged', () => {
    const policy = emptyBehavior();
    expect(behaviorSummary(policy)).toContain('کمیسیون خودکار ایجاد نمی‌شود.');
    policy.commission.enabled = true;
    expect(behaviorSummary(policy)).toContain('بدهی کمیسیون طبق تقسیم انتخابی ایجاد می‌شود.');
  });
});
