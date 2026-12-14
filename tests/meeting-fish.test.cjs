const test = require('node:test');
const assert = require('node:assert/strict');
const aggregate = require('../meeting-fish.js');

test('4M respects night shift order, merges aliases and reconciles fractional losses', () => {
  const h = [23,0,1,2,3].map(hour=>({hour,st:hour===2?'cur':'done',l:12.5,q:10}));
  const probs = ['Air Gap NG 来料不良','气隙异常 工件尺寸超差','未知','缺员','换型'].map((text,hour)=>({line:'A',hour:hour===4?23:hour,text,qty:8}));
  const data = {lines:[{key:'A',h}],probs};
  const {bins,total} = aggregate(data,[23,0,1,2]);
  assert.equal(total,375);
  assert.deepEqual(bins.map(b=>b.q),[160,0,0,80,0,75,60,0]);
  assert.equal(bins[0].items.size,1);
  assert.equal(aggregate(data,[23]).total,125);
});

test('ambiguous descriptions and over-reporting stay outside the four branches', () => {
  const h = [8,9].map(hour=>({hour,st:'done',l:8,q:hour}));
  const probs = ['换型 缺人','เครื่อง TDC ขัดข้อง'].map((text,i)=>({line:'A',hour:8+i,text,qty:8+i}));
  const {bins,total} = aggregate({lines:[{key:'A',h}],probs},[8,9]);
  assert.equal(total,160);
  assert.deepEqual(bins.map(b=>b.q),[0,0,0,0,80,0,0,80]);
});

const {decide,periods,parseLedger,selectLedger,key}=aggregate;
test('4M uses evidence, not a department, machine name, or ambiguous quality category',()=>{
  const cases=[
    ['Air Gap NG','l_quality',4],['气隙异常','',4],['TDC','',4],
    ['TDC 设备故障','l_material',4],['TDC 缺料','l_down',4],
    ['TDC 设备故障','l_down',1],['Air Gap 检测机故障','',1],
    ['Air Gap NG 来料不良','l_quality',0],['เครื่อง TDC ขัดข้อง','',1],
    ['TDC 工位缺人','',2],['换型过程缺人','',4],['无缺料','',4],
    ['ไม่ใช่เครื่องเสีย','',4],['ไม่ขาดคน','',4],['未发生设备故障','l_down',4],
    ['ยังไม่ชำนาญ','',2],['จัดคนเข้าประจำจุด','',2],['เปลี่ยนรุ่น','',3],
    ['รอ Case A','l_material',0],['','l_ip',4],['','l_people',2],
    ['','l_plan',3],['','l_quality',4],['','l_down',1],['','l_change',3],
    ['等待确认','l_ip',4],['เปลี่ยนรุ่น','人员不足',4]
  ];
  for(const [text,type,expected] of cases)
    assert.equal(decide({text,type,d:{zh:'QA'},equip:'TDC'}).rule[0],expected,text||type);
  assert.equal(decide({text:'ขาดคน',zh:'设备故障'}).rule[0],4);
});
test('Monday-based weeks, leap year, custom inclusive range and invalid dates',()=>{
  assert.deepEqual(periods('week','2026-12-14'),['2026-12-14','2026-12-14','2026-12-07','2026-12-07']);
  assert.deepEqual(periods('lastWeek','2026-01-01'),['2025-12-22','2025-12-28','2025-12-15','2025-12-21']);
  assert.deepEqual(periods('month','2024-03-31'),['2024-03-01','2024-03-31','2024-02-01','2024-02-29']);
  assert.deepEqual(periods('custom','2026-12-14','2026-12-07','2026-12-13'),['2026-12-07','2026-12-13','2026-11-30','2026-12-06']);
  for(const from of ['2026-12-15','2026-02-30','']) assert.equal(periods('custom','2026-12-14',from,'2026-12-14'),null);
});
test('CSV retains shift date, escaped fields and fractional quantities, excludes staff names',()=>{
  const csv='\uFEFFdate,shift,area,line,hour,type,equip,dept,qty,by,problem_name,problem,problem_zh\r\n'+
    '2026-12-07,NIGHT,PRO2,Final A line,02:30-03:30,设备停机,TDC,PE,12.5,staff,,"TDC, ""fault""\n故障",\r\n'+
    '2026-12-07,DAY,PRO2,Final A line,08:00-09:00,待料,,PC,20,,,,缺料';
  const ledger=parseLedger(csv,'test.csv');
  assert(!JSON.stringify(ledger).includes('staff'));
  assert.throws(()=>parseLedger(csv.replace('12.5','-1'),'bad.csv'));
  const [now,prev]=selectLedger(ledger,['2026-12-07','2026-12-07','2026-12-06','2026-12-06'],new Set([key('Final A line')]),'NIGHT',{source:{date:'2026-12-14'},lines:[]});
  assert.equal(now.total,125);
  assert.equal(now.bins[1].q,125);
  assert.equal(prev,null);
});
