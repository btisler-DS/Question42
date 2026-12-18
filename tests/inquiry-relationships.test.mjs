import test from 'node:test';
import assert from 'node:assert/strict';
import { INQUIRY_CONDITIONS, graphTarget } from '../lib/question42.ts';

for (const condition of INQUIRY_CONDITIONS) {
  test(condition + ': preserves proposed relationship but withholds the edge', () => {
    const question = { relatedTo: 'original-question', inquiryCondition: condition };
    assert.equal(graphTarget(question), null);
    assert.equal(question.relatedTo, 'original-question');
  });
}
test('unassessed explicit links remain visible', () => {
  assert.equal(graphTarget({relatedTo:'original-question',inquiryCondition:''}), 'original-question');
});
test('historical annotations outside the three specified conditions do not suppress an explicit link', () => {
  assert.equal(graphTarget({relatedTo:'original-question',inquiryCondition:'Historical note'}),'original-question');
});
test('questions without a relationship remain independent', () => {
  assert.equal(graphTarget({relatedTo:null,inquiryCondition:''}), null);
});
