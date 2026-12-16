const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../line-leads.js'), 'utf8');
const origin = 'https://dm111-e8a7d.web.app';

function page(embedded = true) {
  const listeners = {}, ticks = {};
  const node = () => ({
    children: [], dataset: {}, append(...items) { this.children.push(...items); },
    remove() { this.removed = true; },
    querySelector() { return this.children.find(n => !n.removed); }
  });
  const shift = { dataset: { date: '2026-12-16', shift: 'DAY' } };
  const main = Object.assign(node(), { parentElement: { dataset: { line: 'finalaline' } }, closest: () => null });
  const meeting = Object.assign(node(), { dataset: { line: 'Final A line' }, closest: () => shift });
  const document = { addEventListener() {}, documentElement: { classList: { add() {} } },
    createElement: node, querySelectorAll: () => [main, meeting] };
  const window = { addEventListener: (event, fn) => { listeners[event] = fn; } };
  const parent = embedded ? { postMessage() {} } : window;
  const clock = { mins: 900, now: 0, day: 1 };
  vm.runInNewContext(source, { document, window, parent, Date: { now: () => clock.now },
    bkkMins: () => clock.mins, bkkDay0: () => clock.day * 86400000,
    bkkDateStr: t => t === 86400000 ? '2026-12-16' : '2026-12-17',
    NIGHT_START: 1230, NIGHT_END: 480, setInterval: (fn, ms) => { ticks[ms] = fn; },
    fitLineNames() {}, scheduleFitMainTable() {} });
  const send = (name, extra = {}, sender = {}) => listeners.message({ origin, source: parent, ...sender,
    data: { type: 'dm:leads', date: '2026-12-16', shift: 'DAY', ...extra,
      rows: name ? [{ name, key: 'finalaline', rank: { total: 4, place: 1 } }] : [] } });
  const names = () => [main, meeting].map(n => n.querySelector()?.children[1].textContent || '');
  return { send, names, listeners, clock, shift, tick: ticks[1000] };
}

test('公开页不接收人员，登录页拒绝外部来源及其他窗口', () => {
  assert.equal(page(false).listeners.message, undefined);
  const p = page();
  p.send('A', {}, { origin: 'https://example.com' });
  p.send('B', {}, { source: {} });
  assert.deepEqual(p.names(), ['', '']);
});

test('主表和检讨会按线同步换人，空记录、过期快照和交班不保留旧人', () => {
  const p = page();
  p.send('A'); p.send('B');
  assert.deepEqual(p.names(), ['B', 'B']);
  p.send('');
  assert.deepEqual(p.names(), ['', '']);
  p.send('C'); p.clock.now = 76000; p.tick();
  assert.deepEqual(p.names(), ['', '']);
  p.send('D'); p.clock.mins = 1230; p.tick();
  assert.deepEqual(p.names(), ['', '']);
  p.clock.day++; p.clock.mins = 120;
  p.send('E', { shift: 'NIGHT' });
  assert.deepEqual(p.names(), ['E', '']);
  p.shift.dataset.shift = 'NIGHT';
  p.send('F', { shift: 'NIGHT' });
  assert.deepEqual(p.names(), ['F', 'F']);
  p.clock.mins = 480; p.tick();
  assert.deepEqual(p.names(), ['', '']);
});
