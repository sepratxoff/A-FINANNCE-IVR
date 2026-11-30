import {test} from 'node:test';
import assert from 'node:assert/strict';
import {safeHttps,safePhone,formatMoney} from '../src/live-utils.js';
test('only accepts HTTPS payment and portal URLs without credentials',()=>{assert.equal(safeHttps('javascript:alert(1)'),null);assert.equal(safeHttps('http://example.com'),null);assert.equal(safeHttps('https://user:pass@example.com'),null);assert.equal(safeHttps('https://example.com/pay'),'https://example.com/pay');assert.equal(safeHttps(null),null)});
test('validates US phone links',()=>{assert.equal(safePhone('(903) 555-1234'),'+19035551234');assert.equal(safePhone('911;evil'),null);assert.equal(safePhone('123'),null)});
test('handles missing and invalid balances without inventing zero',()=>{assert.equal(formatMoney(null),null);assert.equal(formatMoney(''),null);assert.equal(formatMoney('bad'),null);assert.equal(formatMoney(-1),null);assert.equal(formatMoney('1234.5'),'$1,234.50')});
