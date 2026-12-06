import assert from 'node:assert/strict';
import {FORMS,validateResponses,scoreForm} from '../src/config/workshopAssessment.js';
assert.deepEqual(FORMS.map(f=>f.items.length),[12,35]);
assert.deepEqual(validateResponses(FORMS[0],{K01:'B'},false),{K01:'B'});
assert.throws(()=>validateResponses(FORMS[0],{K01:'D'},false));
assert.throws(()=>validateResponses(FORMS[0],{K01:'B'},true));
console.log('Historical pretest entry instrument checks passed');
