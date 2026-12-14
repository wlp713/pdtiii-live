/* Meeting 4M. Work in tenths of a unit, matching DM hourLoss. */
(function () {
  const groups = [
    ['料 · 物料与工件','วัตถุดิบและชิ้นงาน','#40d7bf'],
    ['机 · 设备','เครื่องจักร','#76acff'],
    ['人 · 人员','บุคลากร','#ffad60'],
    ['法 · 作业方法','วิธีการทำงาน','#bc98ff']
  ];
  const rules = [
    [0,/air[ -]?gap|气隙/i,'气隙异常或检查困难','Air Gap ผิดปกติหรือตรวจยาก'],
    [0,/等待\s*case a|รอ\s*case a/i,'等待 Case A','รอ Case A'],
    [0,/thrust gap|止推间隙/i,'止推间隙','Thrust Gap'],
    [0,/待料|รอวัสดุ|缺料|物料不足|ขาดวัตถุดิบ|วัสดุขาด|ขาดชิ้นงาน|รอชิ้นงาน/,'缺料或等待工件','ขาดวัสดุหรือรอชิ้นงาน'],
    [1,/\btdc\b/i,'TDC 设备异常','เครื่อง TDC ขัดข้อง'],
    [1,/焊接机器人|机器人焊接|โรบอทเชื่อม|หุ่นยนต์เชื่อม/i,'焊接机器人','โรบอทเชื่อม'],
    [1,/拧紧机|拧紧头|เครื่องขัน|หัวขัน/,'拧紧机及拧紧头','เครื่องขันและหัวขัน'],
    [1,/设备故障|机器故障|เครื่องจักรเสีย|เครื่องเสีย|machine breakdown/i,'设备故障','เครื่องจักรขัดข้อง'],
    [2,/加班.*缺|OT.*(ไม่ครบ|ขาด)|ขาด.*OT\b/i,'加班岗位缺员','พนักงาน OT ไม่ครบจุด'],
    [2,/人员不足|缺勤|缺员|人手不足|缺人|ขาดงาน|คนไม่พอ|ขาดคน|พนักงานไม่พอ/,'缺勤或人手不足','ขาดงานหรือคนไม่พอ'],
    [2,/不熟练|培训中|ไม่ชำนาญ|อยู่ระหว่างฝึก/,'操作不熟练或培训中','ยังไม่ชำนาญหรืออยู่ระหว่างฝึก'],
    [2,/人员调配|จัดคนเข้าประจำจุด/,'岗位人员调配','การจัดคนเข้าประจำจุด'],
    [3,/换型|换模|切换机种|เปลี่ยนรุ่น|เปลี่ยนโมเดล|model change|changeover/i,'换型','เปลี่ยนรุ่น'],
    [3,/清线|5\s*[sส]\b|ทำ 5ส|ล้างไลน์/i,'清线及 5S','ล้างไลน์และทำ 5ส'],
    [3,/焊缝调整|แก้ไขรอยเชื่อม|ปรับแนวเชื่อม/,'焊缝调整及返修','ปรับแนวหรือแก้ไขรอยเชื่อม'],
    [3,/开线会议|ประชุมก่อนเริ่มงาน/,'开线会议','ประชุมก่อนเริ่มงาน']
  ];
  const pending = [4,null,'待确认','รอยืนยัน'];
  const missing = [5,null,'未说明','ยังไม่ระบุ'];
  const incomplete = [6,null,'明细不全','ข้อมูลไม่ครบ'];
  const conflict = [7,null,'数量待核对','ตรวจยอด'];
  const byType = [
    [/^(l_down|设备停机|เครื่องหยุด)$/i, [1,null,'设备停机','เครื่องหยุด']],
    [/^(l_material|待料|รอวัสดุ)$/i, [0,null,'待料','รอวัสดุ']],
    [/^(l_people|人员不足|คนไม่พอ)$/i, rules[9]],
    [/^(l_change|换型调整超时|เปลี่ยนรุ่นเกินเวลา)$/i, rules[12]],
    [/^(l_plan|计划变更\s*\/\s*插单|เปลี่ยนแผน\s*\/\s*งานแทรก)$/i,[3,null,'计划变更 / 插单','เปลี่ยนแผน / งานแทรก']]
  ];
  function decide(p) {
    const text = [p.text,p.zh].filter(Boolean).join(' ').normalize('NFC').replace(/\u0e4d\u0e32/g,'ำ');
    const type = byType.find(([re])=>re.test(String(p.type||'').trim()))?.[1];
    const unsure = note=>({rule:pending,note});
    if (/无缺|无异常|未换型|无需换型|不需要换型|非设备|非缺|不属于|并非|不是|没有|未发生|无故障|排除|不缺|未缺|疑似|可能|待查|待确认|ไม่ขาด|ไม่เสีย|ไม่ใช่|ไม่ได้|ไม่มี|อาจจะ|สงสัย|ยังไม่ทราบ|\b(?:not|no|suspect|maybe)\b|[?？]/i.test(text))
      return unsure(['存在否定或不确定描述','มีคำปฏิเสธหรือยังไม่แน่ชัด']);
    const fault = /故障|损坏|宕机|卡死|ขัดข้อง|เครื่องเสีย|เครื่องจักรเสีย|ชำรุด|เสียหาย|\b(?:fault|breakdown|broken)\b/i.test(text);
    const material = /来料不良|工件尺寸超差|物料不良|ชิ้นงานไม่ได้ขนาด|วัตถุดิบเสีย/.test(text);
    const signs = rules.filter((r,i)=>![0,2,4,5,6].includes(i) && r[1].test(text));
    const device = rules.slice(4,7).find(r=>r[1].test(text));
    const gap = [rules[0],rules[2]].find(r=>r[1].test(text));
    if (fault && (device || /设备|机器|检测机|测试机|เครื่อง|machine/i.test(text))) signs.unshift(device||rules[7]);
    if (material) signs.unshift(gap||badPart);
    if (/计划变更|插单|เปลี่ยนแผน|งานแทรก/.test(text)) signs.push(byType[4][1]);
    if (new Set(signs.map(r=>r[0])).size>1)
      return unsure(['同时涉及多个类别','พบหลายหมวดในรายการเดียว']);
    if (type && signs.some(r=>r[0]!==type[0]))
      return unsure(['填报类型与描述冲突','ประเภทที่กรอกขัดกับรายละเอียด']);
    if (fault && !signs.some(r=>r[0]===1)) return unsure(['故障对象不明确','ยังไม่ชัดเจนว่าสิ่งใดขัดข้อง']);
    if ((gap || device) && !signs.length && !(device && type?.[0]===1))
      return unsure(['只有现象或设备名','ระบุเพียงอาการหรือชื่อเครื่อง']);
    const rule = signs[0] || (device && type?.[0]===1 ? device : type);
    if (!rule) return unsure(['缺少明确原因','ยังไม่มีสาเหตุที่ชัดเจน']);
    return {rule,note:type ? (signs.length ? ['类型与描述一致','ประเภทตรงกับรายละเอียด'] : ['依据填报类型','ตามประเภทที่กรอก']) : ['依据描述初分','ตามรายละเอียดเบื้องต้น']};
  }
  const badPart = [0,null,'来料或工件不良','วัตถุดิบหรือชิ้นงานเสีย'];
  function aggregate(d, hours) {
    const bins = Array.from({length:8},()=>({q:0, items:new Map()}));
    const units = n => Math.round((Number(n)||0)*10);
    let total = 0;
    function add(rule,q,row) {
      const b = bins[rule[0]];
      if (!b.items.has(rule)) b.items.set(rule,{rule,q:0,rows:[]});
      const item = b.items.get(rule);
      b.q += q; item.q += q; item.rows.push({...row,q});
    }
    function record(p,row) {
      const {rule,note}=decide(p);
      add(rule,units(p.qty),{...row,p,note});
    }
    const archived=new Map();
    for(const p of d.ledger||[]) {
      total+=units(p.qty);
      const id=p.group+'|'+p.zh;
      if(!archived.has(id)) archived.set(id,[p.group,null,p.zh,p.th]);
      add(archived.get(id),units(p.qty),{line:p.line,hour:p.hour,date:p.date,shift:p.shift,label:p.label,p,note:p.note});
    }
    for (const line of d.lines) for (const h of line.h) {
      if (h.st !== 'done' || !hours.includes(h.hour)) continue;
      const loss = units(h.l), row = {line:line.name,hour:h.hour};
      total += loss;
      const ps = d.probs.filter(p=>p.line===line.key && p.hour===h.hour && p.qty>0);
      const sum = ps.reduce((n,p)=>n+units(p.qty),0);
      const reported = Math.max(sum,units(h.q));
      if (reported>loss) {
        add(conflict,loss,{...row,reported,ps});
        continue;
      }
      for (const p of ps) record(p,row);
      if (reported>sum) add(incomplete,reported-sum,row);
      if (loss>reported) add(missing,loss-reported,row);
    }
    return {bins,total};
  }
  const day = (date,n=0)=>new Date(Date.parse(date+'T00:00:00Z')+86400000*n).toISOString().slice(0,10);
  const valid = s=>/^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) && day(s)===s;
  const key = s=>String(s).trim().toLowerCase().replace(/\s+line$/,'').replace(/c-shft/g,'cshaft').replace(/[^a-z0-9\u0e00-\u0e7f]/g,'');
  function periods(mode,today,from,to) {
    const mon = day(today,-((new Date(today).getUTCDay()+6)%7));
    const first = today.slice(0,8)+'01', last = day(first,-1), prior = last.slice(0,8)+'01';
    if (mode==='week') return [mon,today,day(mon,-7),day(today,-7)];
    if (mode==='lastWeek') return [day(mon,-7),day(mon,-1),day(mon,-14),day(mon,-8)];
    if (mode==='month') return [first,today,prior,prior.slice(0,8)+(today.slice(8)>last.slice(8)?last:today).slice(8)];
    if (mode==='lastMonth') return [prior,last,day(prior,-1).slice(0,8)+'01',day(prior,-1)];
    if (mode==='yesterday') return [day(today,-1),day(today,-1),day(today,-2),day(today,-2)];
    if (mode==='custom' && valid(from) && valid(to) && from<=to && to<=today) {
      const size = 1+(Date.parse(to)-Date.parse(from))/86400000;
      return [from,to,day(from,-size),day(from,-1)];
    }
    return null;
  }
  // History contains classified counts only. A failed month never becomes a zero.
  const months = new Map();
  const startMonth = '2026-01';
  function monthKeys(from,to) {
    const keys=[];
    for(let m=from.slice(0,7);m<=to.slice(0,7);m=day(m+'-01',32).slice(0,7))
      if(m>=startMonth) keys.push(m);
    return keys;
  }
  async function getMonth(screen,month,today) {
    const id=screen+'|'+month, now=Date.now(), hit=months.get(id);
    if(hit && hit.today===today && hit.until>now) return hit.job;
    const job=(async()=>{
      const abort=new AbortController(), timer=setTimeout(()=>abort.abort(),30000);
      try {
        const res=await fetch('https://asia-southeast1-dm111-e8a7d.cloudfunctions.net/meetingHistory',{
          method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:{screen,month}}),
          signal:abort.signal,credentials:'omit',cache:'no-store'
        });
        if(!res.ok) throw Error('network');
        const d=(await res.json()).result;
        const last=day(day(month+'-01',32).slice(0,7)+'-01',-1);
        if(d?.v!==1 || d.screen!==screen || d.from!==month+'-01' || d.to!==(last<today?last:today) ||
           !Array.isArray(d.rows) || !Number.isFinite(d.at) || d.rows.some(r=>
             !valid(r.date) || r.date<d.from || r.date>d.to || !['DAY','NIGHT'].includes(r.shift) ||
             !Number.isInteger(r.hour) || !Number.isInteger(r.group) || r.group<0 || r.group>4 ||
             !Number.isFinite(r.qty) || r.qty<=0 || !Array.isArray(r.note))) throw Error('history');
        return d;
      } finally {clearTimeout(timer);}
    })();
    months.set(id,{job,today,until:now+(month>=day(today,-1).slice(0,7)?120000:900000)});
    for(const [k,v] of months) if(v.until<=now || months.size>18) months.delete(k);
    try{return await job;}catch(e){if(months.get(id)?.job===job) months.delete(id);throw e;}
  }
  function history(root,screen,today,range,redraw) {
    const current=monthKeys(range[0],range[1]), prior=monthKeys(range[2],range[3]);
    const keys=[...new Set([...current,...prior])], id=[screen,today,...keys].join('|');
    const old=root.history;
    if(old?.id===id && (old.pending || old.next>Date.now())) return old;
    const state=root.history={id,pending:true,ledger:old?.id===id?old.ledger:null};
    (async()=>{
      const loaded=[], failed=[];
      // Limit simultaneous reads even when selecting a long custom interval.
      for(let i=0;i<keys.length;i+=2) {
        if(root.history!==state) return;
        await Promise.all(keys.slice(i,i+2).map(async m=>{
          try{loaded.push(await getMonth(screen,m,today));}catch{failed.push(m);}
        }));
      }
      if(root.history!==state) return;
      state.pending=false;
      state.failed=failed;
      state.next=Date.now()+(failed.length?30000:120000);
      if(!failed.length || !state.ledger || state.ledger.failed.length) {
        const data=loaded.flatMap(d=>d.rows).sort((a,b)=>b.date.localeCompare(a.date)||a.line.localeCompare(b.line)||a.hour-b.hour);
        state.ledger={from:startMonth+'-01',to:today,data,failed,at:loaded.length?Math.min(...loaded.map(x=>x.at)):null};
      }
      redraw();
    })();
    return state;
  }
  function selectLedger(ledger,range,lines,shift,current) {
    if(!range || !ledger) return [];
    const [from,to,prev,end]=range;
    const done=new Set(current.lines.flatMap(l=>l.h.filter(h=>h.st==='done').map(h=>h.hour)));
    const active = to===current.source.date;
    function select(a,b) {
      if(monthKeys(a,b).some(m=>ledger.failed.includes(m))) return null;
      if(a<ledger.from || b>ledger.to) return null;
      const rows=ledger.data.filter(r=>r.qty>0 && r.date>=a && r.date<=b && lines.has(key(r.line)) && (!shift || r.shift===shift)
        && (!active || r.date!==b || (r.shift===current.source.shift ? done.has(r.hour) : current.source.shift==='NIGHT')));
      return rows.length ? aggregate({lines:[],ledger:rows},[]) : null;
    }
    // Avoid presenting a shorter prior month as the same elapsed interval.
    const short=active && (Date.parse(to)-Date.parse(from)>Date.parse(end)-Date.parse(prev));
    return [select(from,to),short?null:select(prev,end)];
  }
  function filters(root,d,hours,lang,esc,redraw) {
    const tr=(a,b)=>lang==='zh'?a:b;
    const today=d.source.date, names=d.lines.map(l=>l.name);
    const area=names.join('|');
    if(root.area!==area) {
      root.area=area;
      root.f={mode:'live',shift:'',lines:new Set(),from:day(today,-7),to:day(today,-1)};
    }
    const f=root.f, live=f.mode==='live';

    const range=f.mode==='custom' && f.from<'2026-01-01'?null:periods(f.mode,today,f.from,f.to);
    const state=range?history(root,d.screen,today,range,redraw):{};
    const ledger=state.ledger;
    const selected=names.filter(n=>!f.lines.size || f.lines.has(n));
    const [now,prev]=live?[aggregate({...d,lines:d.lines.filter(l=>selected.includes(l.name))},hours),null]:
      selectLedger(ledger,range,new Set(selected.map(key)),f.shift,d);
    const opts=(list,value)=>list.map(([v,a,b])=>'<option value="'+v+'" '+(value===v?'selected':'')+'>'+tr(a,b)+'</option>').join('');
    const modes=[['live','跟随会议','ตามรอบประชุม'],['yesterday','昨天','เมื่อวาน'],['week','本周','สัปดาห์นี้'],['lastWeek','上周','สัปดาห์ก่อน'],['month','本月','เดือนนี้'],['lastMonth','上月','เดือนก่อน'],['custom','自定义','กำหนดเอง']];
    const shifts=[['','全部班次','ทุกกะ'],['DAY','白班','กะเช้า'],['NIGHT','夜班','กะดึก']];
    const date=k=>'<input type="date" data-filter="'+k+'" min="2026-01-01" max="'+today+'" value="'+esc(f[k])+'">';
    const line=(v,name,on)=>'<button data-line="'+esc(v)+'" aria-pressed="'+on+'">'+esc(name)+'</button>';
    const status=state.failed?.length
      ? (ledger?.at && !ledger.failed.length ? tr('更新失败 · 保留上次结果','โหลดไม่สำเร็จ · ข้อมูลก่อนหน้า') : tr('读取失败 · ','โหลดไม่สำเร็จ · ')+state.failed.join(', '))
      : state.pending?tr('读取中…','กำลังโหลด…'):tr('DM 自动同步','ซิงก์ DM');
    const controls='<div class="fb-controls"><select data-filter="mode">'+opts(modes,f.mode)+'</select>'+
      (f.mode==='custom'?date('from')+' – '+date('to'):'')+
      (live?'':'<select data-filter="shift">'+opts(shifts,f.shift)+'</select>')+
      '<div>'+line('',tr('全部线','ทุกไลน์'),!f.lines.size)+names.map(n=>line(n,n.replace(/ line$/i,''),f.lines.has(n))).join('')+'</div>'+
      (live?'':'<span class="fb-sync'+(state.failed?.length?' warn':'')+'">'+esc(status)+'</span>')+
      (state.failed?.length?'<button data-retry>'+tr('立即重试','ลองอีกครั้ง')+'</button>':'')+'</div>';
    const span=(a,b)=>a===b?a:a+' – '+b;
    const caption=live?tr('按记录初分 · 点击查看依据','จัดกลุ่มเบื้องต้น · กดดูเหตุผล'):
      !range?tr('请检查起止日期','ตรวจสอบช่วงวันที่'):
      esc(d.screen)+' · '+tr('填报量 ','ยอดที่รายงาน ')+span(...range)+(range[1]===today?(tr(' · 已结束时段',' · รอบที่จบแล้ว')):'')+
      (now ? (prev?'  /  '+tr('对比 ','เทียบ ')+span(range[2],range[3]):tr(' · 无可比记录',' · ไม่มีข้อมูลเปรียบเทียบ')):'');
    root.onchange=e=>{
      const el=e.target;
      if(el.dataset.filter) {
        if(root.history?.failed?.length) root.history.next=0;
        f[el.dataset.filter]=el.value;
        redraw();
      }
    };
    const empty=!range?tr('请检查起止日期','ตรวจสอบช่วงวันที่'):
      state.pending&&!ledger?tr('正在读取 DM 台账…','กำลังโหลดข้อมูล DM…'):
      state.failed?.length?tr('读取失败，自动重试 · ','โหลดไม่สำเร็จ จะลองใหม่ · ')+state.failed.join(', '):
      tr('所选范围没有 LOSS 填报记录','ไม่มีรายการ LOSS ในช่วงที่เลือก');
    return {now,prev,controls,caption,empty,live,f};
  }
  if (typeof module !== 'undefined') { module.exports = Object.assign(aggregate,{decide,periods,monthKeys,selectLedger,key,history}); return; }
  window.drawMeetingFish = function(root,d,hours,lang,esc,redraw) {
    const zh = lang==='zh', tr=(a,b)=>zh?a:b;
    const fmt = q => (q/10).toLocaleString('en-US',{maximumFractionDigits:1});
    const {now,prev,controls,caption,empty,live,f}=filters(root,d,hours,lang,esc,redraw);
    const {bins,total}=now||{};
    const delta=(q,old)=>{
      if(old==null) return '';
      const diff=q-old, pct=old ? (Math.abs(diff)*100/old).toFixed(1)+'%' : tr('新增','ใหม่');
      return '<i class="fb-delta '+(diff>0?'more':diff<0?'less':'')+'" title="'+tr('上期 ','ก่อนหน้า ')+fmt(old)+'">'+(diff?(diff>0?'↑ ':'↓ ')+pct:'—')+'</i>';
    };
    const labels = (a,b)=>'<span><strong>'+esc(tr(a,b))+'</strong><small>'+esc(tr(b,a))+'</small></span>';
    const details = [];
    function button(items,name,style='') {
      const q = items.reduce((n,i)=>n+i.q,0);
      const id = details.push({items,name,q})-1;
      return '<button data-frow="'+id+'" style="'+style+'">'+name+'<b>'+fmt(q)+'</b></button>';
    }
    function branch([a,b,c],idx) {
      const bin = bins[idx], items = [...bin.items.values()].sort((x,y)=>y.q-x.q);
      const pct = total ? (bin.q*100/total).toFixed(1) : '0.0';
      const rows = items.slice(0,3).map(i=>[i]);
      if (items.length>3) rows.push(items.slice(3));
      const header = '<header>'+labels(a,b)+'<b>'+fmt(bin.q)+'</b><em>'+pct+'%</em>'+delta(bin.q,prev?.bins[idx].q)+'</header>';
      const list = rows.map((set,i)=>{
        const [, ,cn,th] = set[0].rule;
        const y = (idx<2?33:23)+i*18;
        const end = 19-(idx<2?y:100-y)*.16;
        return button(set,i===3?labels('其他','อื่น ๆ'):labels(cn,th),'top:'+(y-16)+'%;right:'+end+'%');
      }).join('');
      return '<section style="--fc:'+c+'"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M82.28 8 L97 100"/></svg>'+header+
        (list || '<p>'+tr('暂无归类记录','ยังไม่มีรายการ')+'</p>')+'</section>';
    }
    const flags = (bins||[]).slice(4).map(b=>{
      if (!b.items.size) return '';
      const i = [...b.items.values()][0];
      return button([i],tr(i.rule[2],i.rule[3]));
    }).join('');
    const html = controls+'<div class="fb-title"><h2>'+tr('LOSS 鱼骨图','ผังก้างปลา LOSS')+' <i>4M</i></h2><span>'+caption+'</span></div>'+
      (!now?'<div class="fb-empty">'+empty+'</div>':
      '<div class="fb-chart">'+groups.map(branch).join('')+'<div class="fb-axis"></div></div>'+
      '<div class="fb-total">'+(live?labels('损失总量','LOSS รวม'):labels('台账填报量','ยอดที่รายงาน'))+'<b>'+fmt(total)+'</b>'+tr('台','เครื่อง')+delta(total,prev?.total)+'</div>'+
      '<footer>'+ (flags || (total?tr('全部损失已初分','จัดกลุ่มเบื้องต้นครบแล้ว'):tr('当前范围暂无损失','ไม่มี LOSS ในช่วงนี้'))) +'</footer>');
    root.closest('#mtg').classList.toggle('fb-history',!live);
    if (root._last === html && root._data === d.source && root._ledger===root.history?.ledger) return;
    root._ledger=root.history?.ledger;
    root._last = html; root._data = d.source;
    root.innerHTML = html+'<dialog><header></header><div></div></dialog>';
    const dialog = root.querySelector('dialog');
    root.onclick = e=>{
      const btn = e.target.closest('button');
      if(btn?.hasAttribute('data-retry') && root.history) {
        root.history.next=0; redraw(); return;
      }
      if(btn?.hasAttribute('data-line')) {
        const v=btn.dataset.line;
        if(!v) f.lines.clear();
        else if(f.lines.has(v)) f.lines.delete(v);
        else f.lines.add(v);
        if(f.lines.size===d.lines.length) f.lines.clear();
        redraw(); return;
      }
      if (e.target===dialog || btn?.hasAttribute('data-close')) return dialog.close();
      if (!btn?.hasAttribute('data-frow')) return;
      const {items,name,q} = details[btn.dataset.frow];
      dialog.querySelector('header').innerHTML = name+'<b>'+fmt(q)+'</b><button data-close>'+tr('关闭','ปิด')+' ×</button>';
      const desc = p=>p.group!=null?esc(tr(p.zh,p.th)):[p.text,p.zh,p.t?.[lang]||p.type,p.equip,p.d?.[lang]||p.d?.zh].filter(Boolean).map(esc).join(' · ');
      dialog.querySelector('div').innerHTML = items.flatMap(i=>i.rows.map(r=>
        '<article><strong>'+(r.date?esc(r.date)+' '+(r.shift==='DAY'?tr('白班','กะเช้า'):tr('夜班','กะดึก'))+' · ':'')+esc(r.line)+' · '+esc(r.label||r.hour+(r.hour>=20||r.hour<8?':30':r.hour>=18?':20':':00'))+'</strong><b>'+fmt(r.q)+'</b><p>'+
        (r.p?desc(r.p)+'<br><span class="fb-note">'+esc(tr(...r.note))+'</span>':r.reported?tr('填报 ','รายงาน ')+fmt(r.reported)+'<br>'+r.ps.map(p=>desc(p)+' ('+esc(p.qty)+')').join('<br>'):tr(i.rule[2],i.rule[3]))+'</p></article>'
      )).join('');
      dialog.showModal();
      dialog.querySelector('div').scrollTop=0;
    };
  };
})();
