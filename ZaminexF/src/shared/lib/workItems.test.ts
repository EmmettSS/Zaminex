import {describe, expect, it} from 'vitest';
import {notificationCategory, workCategory, WORK_CATEGORIES} from './workItems';

describe('work topics follow the actual subject', () => {
  it.each([
    ['PROPERTY_FILE', 'supply'], ['PROPERTY_CASE', 'property'], ['INQUIRY', 'inquiry'],
    ['VIEWING', 'viewing'], ['CONTRACT', 'contract'], ['FOLLOWUP', 'followup'], ['TASK', 'other'],
  ])('classifies a generic task alert for %s as %s', (subject_type, expected) => {
    expect(notificationCategory({type:'task_assigned', metadata:{subject_type}})).toBe(expected);
  });
  it('distinguishes supply preparation from appraisal and ordinary followups', () => {
    expect(workCategory({supplyFileId:43, propertyId:9, task_type:'FOLLOW_UP'})).toBe('supply');
    expect(workCategory({supplyFileId:43, propertyCaseId:2})).toBe('supply');
    expect(workCategory({task_type:'SITE_VISIT', propertyCaseId:2})).toBe('appraisal');
    expect(notificationCategory({type:'property_file_approved'})).toBe('supply');
    expect(WORK_CATEGORIES).toContainEqual(['supply', 'فایل عرضه']);
  });
});
