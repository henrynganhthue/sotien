/* SỔ TIỀN: phần giao diện, lưu dữ liệu, đồng bộ */
var GS_CODE='@@Code.gs@@'; /* ghep.js thay bằng nội dung Code.gs */

/* ---------- Tiện ích ---------- */
var $=function(s,r){return (r||document).querySelector(s);};
var $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));};
var uid=function(){return (window.crypto&&crypto.randomUUID)?crypto.randomUUID():'id-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);};

/* ---------- Logo ngân hàng, ví (2.26) ----------
   Hình lưu sẵn trong app nên không có mạng vẫn hiện. Logo thuộc về từng ngân hàng, chỉ dùng để nhận ra tài khoản. k: mã; n: tên; s: tên ngắn; q: chữ nhận ra trong tên tài khoản; d: hình webp 108 điểm */
/* 2.37: thỏi vàng tự vẽ, vì emoji không có và đồng xu 🪙 trên iPhone màu bạc */
var GOLD={k:'gold',n:'Thỏi vàng'},GOLD_SVG='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".55" stop-color="#ffd84d"/><stop offset="1" stop-color="#f6b81f"/></linearGradient><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7bd2b"/><stop offset="1" stop-color="#d98e0a"/></linearGradient></defs><path d="M14 13 35 9.5 44 27 13.5 32Z" fill="url(#a)"/><path d="M13.5 32 44 27l-3 9-29 4.7Z" fill="url(#b)"/><path d="M14 13 13.5 32 12 40.7 4 30.5Z" fill="#b87406"/><path d="M17.5 16.2 33.2 13.6 39.3 25 17.2 28.6Z" fill="none" stroke="#c98a10" stroke-width="1.3" stroke-linejoin="round"/><path d="M14 13 35 9.5" stroke="#fffbe0" stroke-width="1.2" stroke-linecap="round"/></svg>';
(function(){var c=document.createElement('style');c.textContent='.bk-gold{background:url("data:image/svg+xml,'+encodeURIComponent(GOLD_SVG)+'") center/92% no-repeat;border-radius:0;box-shadow:none}\n'+LOGOS.map(function(l){return '.bk-'+l.k+'{background-image:url(data:image/webp;base64,'+l.d+')}';}).join('\n');document.head.appendChild(c);LOGOS.forEach(function(l){delete l.d;});})();
/* Logo của một tài khoản: a.logo là mã chọn tay, 'none' là dùng emoji, để trống thì tự nhận theo tên. Tiền mặt, vàng, phải thu không tự nhận */
function accLogo(a){
 if(!a||a.logo==='none')return null;var i,n;if(a.logo==='gold'||(!a.logo&&a.type==='asset'&&(!a.icon||a.icon==='🪙'||a.icon==='💳')&&/(^|[^a-z])vang([^a-z]|$)/.test(stripVN(a.name))))return GOLD;if(a.logo)for(i=0;i<LOGOS.length;i++)if(LOGOS[i].k===a.logo)return LOGOS[i];
 if(!{bank:1,ewallet:1,savings:1,credit:1,loan:1}[a.type])return null;n=stripVN(a.name);for(i=0;i<LOGOS.length;i++)if(LOGOS[i].q.test(n))return LOGOS[i];return null;
}
/* Biểu tượng tài khoản dùng ở mọi nơi: logo kèm nhãn Thẻ, Vay, Sổ để phân biệt với tài khoản cùng ngân hàng; không có logo thì emoji */
function accIco(a,d){var l=accLogo(a),g=l?{credit:'Thẻ',loan:'Vay',savings:'Sổ'}[a.type]:'';return l?'<span class="bk bk-'+l.k+'">'+(g?'<u>'+g+'</u>':'')+'</span>':esc(a&&a.icon||d||'💳');}
function accShort(a){var l=accLogo(a);return l&&l.s?l.s:noParen(a.name).replace(/^(Thẻ|Ví|Ngân hàng) /,'');}
function logoField(a){return {key:'logo',label:'Logo',type:'select',value:a&&a.logo||'',options:[['','Tự nhận theo tên'],['none','Không dùng logo, dùng emoji'],['gold','Thỏi vàng']].concat(LOGOS.map(function(l){return [l.k,l.n];}))};}
var I={
 home:'<svg viewBox="0 0 24 24"><path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/></svg>',
 list:'<svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/></svg>',
 chart:'<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
 more:'<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>'
};
function inArt(){return !!(window.claude&&typeof window.claude.use==='function');}

/* ---------- Lưu trữ (IndexedDB) ---------- */
/* Safari trên iOS có thể tự đóng kết nối IndexedDB khi app xuống nền; mọi thao tác đều mở lại kết nối khi cần và thử lại một lần. */
var DBX={db:null,opening:null,
 open:function(){
  if(DBX.db)return Promise.resolve(DBX.db);
  if(DBX.opening)return DBX.opening;
  DBX.opening=new Promise(function(res,rej){
   var r=indexedDB.open('sotien',2);
   r.onupgradeneeded=function(e){var db=e.target.result;['accounts','categories','transactions','funds','fundmoves'].forEach(function(n){if(!db.objectStoreNames.contains(n))db.createObjectStore(n,{keyPath:'id'});});if(!db.objectStoreNames.contains('settings'))db.createObjectStore('settings',{keyPath:'key'});};
   r.onsuccess=function(e){var db=e.target.result;db.onclose=function(){if(DBX.db===db)DBX.db=null;};db.onversionchange=function(){try{db.close();}catch(x){}if(DBX.db===db)DBX.db=null;};DBX.db=db;DBX.opening=null;res(db);};
   r.onerror=function(){DBX.opening=null;rej(r.error||new Error('Không mở được bộ nhớ'));};
   r.onblocked=function(){DBX.opening=null;rej(new Error('Bộ nhớ đang bị một tab khác giữ. Hãy đóng các tab Sổ Tiền khác.'));};
  });
  return DBX.opening;
 },
 tx:function(st,mode,fn){
  var run=function(retry){return DBX.open().then(function(db){return new Promise(function(res,rej){
   var t;try{t=db.transaction(st,mode);}catch(e){DBX.db=null;if(retry)return run(false).then(res,rej);return rej(e);}
   var box={};try{fn(t.objectStore(st),box);}catch(e){try{t.abort();}catch(x){}return rej(e);}
   t.oncomplete=function(){res(box.result);};
   t.onerror=function(){rej(t.error||new Error('Lỗi ghi bộ nhớ'));};
   t.onabort=function(){rej(t.error||new Error('Thao tác bị hủy'));};
  });});};
  return run(true);
 },
 getAll:function(st){return DBX.tx(st,'readonly',function(s,box){var q=s.getAll();q.onsuccess=function(){box.result=q.result||[];};}).then(function(r){return r||[];});},
 put:function(st,obj){return DBX.bulkPut(st,[obj]);},
 bulkPut:function(st,arr){return DBX.tx(st,'readwrite',function(s){arr.forEach(function(o){s.put(o);});});},
 del:function(st,key){return DBX.tx(st,'readwrite',function(s){s.delete(key);});},
 clear:function(st){return DBX.tx(st,'readwrite',function(s){s.clear();});}
};
/* Cây hạng mục 2.0. Chi: [con, nhóm TY/LH/NO, thời điểm TX/KTX, thanh theo dõi, cho ai]; Thu: [con, vai trò] */
var DEFAULT_CATS={
 expense:[
  ['🍜','Ăn uống',[['Đi chợ, siêu thị','TY','TX'],['Ăn trưa, ăn tối ngày làm việc','TY','TX'],['Ăn ngoài (gồm cà phê, ăn vặt)','LH','TX','anngoai']]],
  ['🏠','Nhà ở',[['Điện, nước, internet, điện thoại','TY','TX'],['Sửa chữa hư hỏng','TY','KTX'],['Đồ gia dụng, nâng cấp nhà','LH','KTX'],['Dịch vụ dọn nhà','LH','TX']]],
  ['🚗','Đi lại',[['Xăng xe','TY','TX'],['Gửi xe, bảo dưỡng ô tô','LH','TX'],['Taxi, xe công nghệ','LH','TX']]],
  ['👶','Con cái',[['Học phí chính khóa','TY','TX'],['Sữa, ăn uống của con','TY','TX'],['Khám bệnh, thuốc cho con','TY','TX'],['Học thêm, năng khiếu','LH','TX'],['Đồ chơi, vui chơi','LH','TX']],'Con'],
  ['👩','Vợ',[['Tiêu vặt, đi chơi với bạn','LH','TX','vo'],['Mua sắm của vợ (Shopee, TikTok)','LH','TX','vo'],['Ứng dụng của vợ (Remini, Capcut)','LH','TX','vo'],['Đồ lớn cho vợ (điện thoại, quà)','LH','KTX']],'Vợ'],
  ['👨‍👩‍👧','Gia đình',[['Biếu bố mẹ hai bên','TY','TX','','Bố mẹ'],['Người giúp việc','TY','TX'],['Thú cưng','TY','TX']]],
  ['💊','Sức khỏe',[['Khám chữa bệnh, thuốc','TY','TX'],['Bảo hiểm','TY','KTX'],['Gym, thể thao','LH','TX']]],
  ['🛍️','Mua sắm',[['Quần áo, mỹ phẩm, đồ dùng cá nhân','LH','KTX'],['Cắt tóc, chăm sóc cá nhân','LH','TX'],['Đồ công nghệ (điện thoại, laptop)','LH','KTX']]],
  ['🎉','Giải trí',[['Nhậu, ăn chơi nhóm','LH','TX','nhau'],['Du lịch','LH','KTX'],['Game, ứng dụng, gói đăng ký giải trí','LH','TX']]],
  ['🎁','Quan hệ',[['Hiếu hỉ, lì xì Tết','TY','KTX'],['Quà tặng, sự kiện công ty, học bổng','LH','KTX']]],
  ['💼','Công việc',[['Phần mềm, gói AI (Claude, Gemini)','LH','TX'],['Tiếp khách, học tập','LH','TX']]],
  ['🏦','Chi phí tài chính',[['Lãi vay ngân hàng','NO','TX'],['Lãi, phí, phạt thẻ','LH','TX','phithe'],['Phí ngân hàng, chuyển tiền','LH','TX']]]
 ],
 income:[
  ['💼','Lương, thưởng',[['Lương','salary'],['Thưởng','bonus'],['Phụ cấp','']]],
  ['👪','Gia đình hỗ trợ',[['Gia đình hỗ trợ','']]],
  ['🎀','Thu khác',[['Hoàn tiền thẻ',''],['Lãi tiết kiệm',''],['Thu khác','']]]
 ]
};
var DEFAULT_ACCS=[['💵','Tiền mặt','cash'],['🏦','Ngân hàng','bank'],['📱','Ví điện tử','ewallet']];
function setSetting(k,v){var had=Object.prototype.hasOwnProperty.call(S.settings,k),old=S.settings[k];S.settings[k]=v;return DBX.put('settings',{key:k,value:v}).catch(function(e){if(S.settings[k]===v){if(had)S.settings[k]=old;else delete S.settings[k];}throw e;});} /* ghi hỏng thì trả lại giá trị cũ */
function load(){
 return Promise.all([DBX.getAll('accounts'),DBX.getAll('categories'),DBX.getAll('transactions'),DBX.getAll('settings'),DBX.getAll('funds'),DBX.getAll('fundmoves')]).then(function(r){S.funds=r[4];S.fundMoves=r[5];
  S.accounts=r[0].sort(function(a,b){return (a.sortOrder||0)-(b.sortOrder||0);});S.categories=r[1].sort(function(a,b){return (a.sortOrder||0)-(b.sortOrder||0);});S.transactions=r[2];S.settings={};r[3].forEach(function(x){S.settings[x.key]=x.value;});
  sortTx();
  var p=Promise.resolve();
  if(!S.categories.length) p=p.then(seedCats);
  if(!S.accounts.length) p=p.then(seedAccs);
  return p.then(migrate12).then(migrate20).then(migrate22);
 });
}
/* Bản 1.2: thêm hạng mục Thu "Hoàn tiền thẻ" cho dữ liệu cũ */
function migrate12(){
 if(cashbackCat())return;
 var par=S.categories.filter(function(c){return c.kind==='income'&&!c.parentId&&stripVN(c.name)==='thu khac';})[0];var now=nowIso();var w=[];
 if(!par){par={id:uid(),parentId:null,kind:'income',name:'Thu khác',icon:'🎀',archived:false,sortOrder:S.categories.length,createdAt:now};S.categories.push(par);w.push(par);}
 var c={id:uid(),parentId:par.id,kind:'income',name:'Hoàn tiền thẻ',icon:'',archived:false,sortOrder:S.categories.length,createdAt:now};S.categories.push(c);w.push(c);
 return DBX.bulkPut('categories',w);
}
function seedCats(){var arr=buildCatsV2(0,nowIso());S.categories=arr;return DBX.bulkPut('categories',arr);}
function seedAccs(){var now=nowIso();var arr=DEFAULT_ACCS.map(function(a,i){return {id:uid(),name:a[1],type:a[2],icon:a[0],openingBalance:0,inTotal:true,archived:false,sortOrder:i,createdAt:now};});S.accounts=arr;return DBX.bulkPut('accounts',arr);}

/* ---------- Kỳ xem (Lịch sử, Báo cáo) ---------- */
/* 2.8: thêm Kỳ lương (p.cf = một ngày trong kỳ). 2.10: Báo cáo và Lịch sử dùng chung hàng nút, bỏ Quý */
var PUNITS=[['cycle','Kỳ lương'],['month','Tháng'],['year','Năm'],['all','Tất cả'],['custom','Tùy chọn']];
/* Chuyển kỳ; kỳ lương không đi quá kỳ hiện tại */
function stepPeriod(p,dir){if(p.unit==='cycle'&&dir>0&&repCycle(p).from>=cycleAt().from){toast('Đây là kỳ lương hiện tại');return false;}shiftPeriod(p,dir);return true;}
function periodBar(ctx,p){
 var r=periodRange(p);var nav=p.unit!=='all';
 var sub='';if(r.cy){var cur=cycleAt().from===r.cy.from;sub='<small>'+(cur?(r.cy.late?'Chưa có lương kỳ mới':'Kỳ này · còn '+(r.cy.daysLeft+1)+' ngày tới ngày lương'):r.cy.days+' ngày')+'</small>';}
 if(!nav){var a0='',a1='';liveTx().forEach(function(t){if(!a0||t.date<a0)a0=t.date;if(t.date>a1)a1=t.date;});if(a0)sub='<small>'+fmtD(a0)+' – '+fmtD(a1)+'</small>';} /* Tất cả: ghi rõ từ ngày nào tới ngày nào */
 return '<div class="subseg per">'+PUNITS.map(function(u){return '<button class="'+(p.unit===u[0]?'on':'')+'" data-act="per-unit" data-ctx="'+ctx+'" data-v="'+u[0]+'">'+u[1]+'</button>';}).join('')+'</div>'+
  '<div class="monthnav">'+(nav?'<button data-act="per-step" data-ctx="'+ctx+'" data-v="-1" aria-label="Kỳ trước">‹</button>':'')+
  (p.unit==='custom'?'<button class="plabel" data-act="per-custom" data-ctx="'+ctx+'">'+esc(r.label)+' ✎</button>':'<span>'+esc(r.label)+sub+'</span>')+
  (nav?'<button data-act="per-step" data-ctx="'+ctx+'" data-v="1" aria-label="Kỳ sau">›</button>':'')+'</div>';
}
function periodOf(ctx){return ctx==='rep'?UI.rep.p:UI.hist.p;}
function openCustomPeriod(p,onDone){
 var r=periodRange(p);var from=p.from||r.from||todayStr(),to=p.to||(r.to<'9999'?r.to:todayStr());
 var el=document.createElement('div');el.className='modal';
 var t=todayStr(),d=new Date(),y=d.getFullYear(),m=d.getMonth()+1;
 var pm=m===1?{y:y-1,m:12}:{y:y,m:m-1};
 var quick=[['7 ngày qua',addDays(t,-6),t],['30 ngày qua',addDays(t,-29),t],['Tháng trước',pm.y+'-'+pad(pm.m)+'-01',pm.y+'-'+pad(pm.m)+'-'+pad(lastDay(pm.y,pm.m))],['Năm trước',(y-1)+'-01-01',(y-1)+'-12-31']];
 el.innerHTML='<div class="modal-box"><h3>Chọn khoảng ngày</h3><div class="chips" style="flex-wrap:wrap">'+quick.map(function(x){return '<button class="chip" data-q-from="'+x[1]+'" data-q-to="'+x[2]+'">'+x[0]+'</button>';}).join('')+'</div>'+
  '<label class="f">Từ ngày</label><input type="date" id="cp-from" value="'+from+'"><label class="f">Đến ngày</label><input type="date" id="cp-to" value="'+to+'">'+
  '<div class="modal-actions"><span class="sp"></span><button class="btn ghost" data-m="cancel">Hủy</button><button class="btn primary" data-m="ok">Xem</button></div></div>';
 $('#layers').appendChild(el);
 var apply=function(f,tt){if(!validYMD(f)||!validYMD(tt))return toast('Ngày không hợp lệ',true);if(f>tt){var x=f;f=tt;tt=x;}p.unit='custom';p.from=f;p.to=tt;el.remove();onDone();};
 el.addEventListener('click',function(e){var qb=e.target.closest('[data-q-from]');if(qb)return apply(qb.getAttribute('data-q-from'),qb.getAttribute('data-q-to'));var b=e.target.closest('[data-m]');if(!b){if(e.target===el)el.remove();return;}if(b.getAttribute('data-m')==='cancel'){el.remove();return;}apply($('#cp-from',el).value,$('#cp-to',el).value);});
}

/* ---------- Giao diện ---------- */
var now0=new Date();
var UI={tab:'home',sub:null,hist:{p:newPeriod(),q:'',type:'all',acc:'all'},rep:{p:newPeriod(),kind:'expense',open:{}},cattab:'expense'};
var BDC=null; /* bDater dùng chung trong một lần vẽ */
function render(){
 BDC=null;if(UI.tab!=='home'||UI.sub)UI.balAll=false; /* rời Tổng quan thì danh sách số dư thu gọn lại */
 var main;
 if(UI.sub) main=renderSub(UI.sub);
 else main=({home:viewHome,history:viewHistory,reports:viewReports,more:viewMore})[UI.tab]();
 $('#app').innerHTML='<div class="screen">'+main+'</div>'+(UI.sub?'':tabbar());
 foldHints($('#app'));
 if(typeof drillRefresh==='function')drillRefresh();
}
/* 2.45: chữ giải thích dài thì chỉ hiện một, hai câu đầu, phần sau nằm trong "Xem thêm". Chỉ cắt ở chỗ hết câu nằm ngoài các thẻ con. Lớp keep: luôn hiện đủ */
function foldHints(box){UI.hOpen=UI.hOpen||{};Array.prototype.forEach.call(box.querySelectorAll('p.hint:not(.keep)'),function(p){
 if(p.textContent.length<220||p.closest('details'))return;var n=0,at=null;
 Array.prototype.some.call(p.childNodes,function(c){if(c.nodeType===3){var re=/[.!?] (?=\S)/g,m;while((m=re.exec(c.data)))if(n+m.index>=70){at={c:c,i:m.index+1,n:n+m.index};return true;}}n+=c.textContent.length;return false;});
 if(!at||p.textContent.length-at.n<80)return;
 var key=p.textContent.slice(0,60),r=document.createRange(),d=document.createElement('details'),u=document.createElement('summary'),q=document.createElement('p');
 r.setStart(at.c,at.i);r.setEndAfter(p.lastChild);q.className='hint';q.appendChild(r.extractContents());d.className='hmore';d.open=!!UI.hOpen[key];var say=function(){u.textContent=d.open?'Thu gọn':'Xem thêm';};say();d.addEventListener('toggle',function(){UI.hOpen[key]=d.open;say();});
 d.appendChild(u);d.appendChild(q);p.parentNode.insertBefore(d,p.nextSibling);});}
function tabbar(){
 var t=function(id,label,icon){return '<button class="tab'+(UI.tab===id?' on':'')+'" data-act="tab" data-tab="'+id+'">'+icon+'<span>'+label+'</span></button>';};
 return '<nav class="tabbar">'+t('home','Tổng quan',I.home)+t('history','Lịch sử',I.list)+'<div class="fab-wrap"><button class="fab" data-act="add" aria-label="Thêm giao dịch">+</button></div>'+t('reports','Báo cáo',I.chart)+t('more','Khác',I.more)+'</nav>';
}
function txGrouped(txns,withPrin){
 if(!txns.length)return '<p class="empty">Chưa có giao dịch nào trong kỳ này.<br>Bấm nút + để ghi khoản đầu tiên.</p>';
 var groups=[],map={};
 txns.forEach(function(t){if(!map[t.date]){map[t.date]=[];groups.push(t.date);}map[t.date].push(t);});
 return groups.map(function(d){var arr=map[d];var inc=sumBy(arr,'income'),exp=sumBy(arr,'expense')+(withPrin?sumBy(arr.filter(isLoanPrin),'transfer'):0);return '<div class="day"><div class="day-h"><span>'+fmtDay(d)+'</span><span>'+(inc?'<i class="inc">+'+grp(inc)+'</i>':'')+(exp?'<i class="exp">−'+grp(exp)+'</i>':'')+'</span></div><div class="card">'+arr.map(function(t){return txRow(t,false);}).join('')+'</div></div>';}).join('');
}
function sortBar(ctx,n){if(n<2)return '';var a=SORT[ctx]==='amt';return '<div class="sortbar"><small>Sắp xếp</small><span class="seg mini"><button class="'+(a?'':'on')+'" data-act="tx-sort" data-ctx="'+ctx+'" data-v="date" aria-pressed="'+!a+'">Thời gian</button><button class="'+(a?'on':'')+'" data-act="tx-sort" data-ctx="'+ctx+'" data-v="amt" aria-pressed="'+a+'">Số tiền</button></span></div>';}
/* flat: xếp theo thời gian cũng để một khung, không chia theo ngày. Xếp theo số tiền thì luôn một khung, ngày ghi trên từng dòng */
function txList(l,ctx,withPrin,flat){if(!l.length)return txGrouped(l);
 return sortBar(ctx,l.length)+(flat||SORT[ctx]==='amt'?'<div class="card">'+sortAmt(l,ctx).map(function(t){return txRow(t,true);}).join('')+'</div>':txGrouped(l,withPrin));}
function histTxns(){
 var h=UI.hist,q=stripVN(h.q),rg=periodRange(h.p);
 return S.transactions.filter(function(t){
  if(t.deletedAt)return false;
  if(!inRange(t,rg))return false;
  if(h.type==='debt'){if(!DEBT[t.type])return false;}else if(h.type!=='all'&&t.type!==h.type)return false;
  if(h.acc!=='all'&&t.accountId!==h.acc&&t.toAccountId!==h.acc)return false;
  if(h.cat){var p=catParent(t.categoryId);if(h.cat==='none'?(!!p||(t.type!=='income'&&t.type!=='expense')):(!p||p.id!==h.cat))return false;}
  if(q){var hay=stripVN([t.note,t.person,t.event?'#'+t.event:'',catPath(t.categoryId),TYPE_LABEL[t.type],accName(t.accountId),t.toAccountId?accName(t.toAccountId):'',String(t.amount),grp(t.amount)].concat(t.type==='expense'&&(t.overFund||t.fundId)?(function(){var p=overParent(t)||t,k=overKid(p);return k?[String(p.amount+k.amount),grp(p.amount+k.amount)]:[];})():[]).join(' '));if(hay.indexOf(q)<0)return false;}
  return true;
 });
}
function histPeriodHasAny(){var h=UI.hist,sv={q:h.q,type:h.type,acc:h.acc,cat:h.cat};h.q='';h.type='all';h.acc='all';h.cat=null;var n;try{n=histTxns().length;}finally{h.q=sv.q;h.type=sv.type;h.acc=sv.acc;h.cat=sv.cat;}return n>0;}
/* 2.10: Lịch sử luôn lọc theo ngày ghi. Xem theo Kỳ lương mà có khoản Báo cáo tính vào kỳ khác thì nói rõ, để hai tổng lệch nhau không gây khó hiểu */
function histShiftNote(){
 var h=UI.hist;if(h.p.unit!=='cycle'||h.q||h.cat||(h.acc&&h.acc!=='all')||(h.type!=='all'&&h.type!=='expense'))return '';
 var rg=periodRange(h.p),bd=bDater();var o={n:0,s:0},i={n:0,s:0};
 liveTx().forEach(function(t){if(t.type!=='expense'||t.fundId)return;var d=bd(t),a=inRange(t,rg),b=d>=rg.from&&d<=rg.to;if(a===b)return;var x=a?o:i;x.n++;x.s+=t.amount;});
 if(!o.n&&!i.n)return '';
 return '<p class="hint" style="margin:0 4px 6px">Lịch sử tính theo ngày ghi. '+(o.n?'Có '+o.n+' khoản chi ('+grp(o.s)+') Báo cáo tính sang kỳ khác. ':'')+(i.n?'Có '+i.n+' khoản chi ('+grp(i.s)+') ghi ngoài kỳ này nhưng Báo cáo tính vào kỳ này. ':'')+'</p>';
}
function histList(){
 var txns=histTxns();var inc=sumBy(txns,'income'),exp=sumBy(txns,'expense'),net=inc-exp;
 return '<div class="sumrow"><span>Thu <b class="inc">'+grp(inc)+'</b></span><span>Chi'+(txns.some(isLoanInt)?' <small>(gồm lãi vay)</small>':'')+' <b class="exp">'+grp(exp)+'</b></span><span>Chênh lệch <b>'+(net<0?'−':'')+grp(net)+'</b></span></div>'+histShiftNote()+(!txns.length&&(UI.hist.q||UI.hist.type!=='all'||(UI.hist.acc&&UI.hist.acc!=='all')||UI.hist.cat)&&histPeriodHasAny()?'<p class="empty">Không có khoản nào khớp bộ lọc.</p><button class="btn ghost" data-act="hist-clear" style="display:block;margin:8px auto 0">Bỏ lọc</button>':txList(txns,'hist'));
}
function histFilterRow(){
 var h=UI.hist;var a=h.acc&&h.acc!=='all'?accById(h.acc):null;var pc=h.cat&&h.cat!=='none'?catById(h.cat):null;
 var accL=a?esc(a.name):(h.acc&&h.acc!=='all'?'(tài khoản đã xóa)':'Tất cả');
 var catL=h.cat?(pc?esc((pc.icon?pc.icon+' ':'')+pc.name):(h.cat==='none'?'Không có hạng mục':'(đã xóa)')):'Tất cả';
 var aOn=h.acc&&h.acc!=='all',cOn=!!h.cat;
 return '<div class="hfilt"><div class="fwrap'+(aOn?' on':'')+'"><button class="fbtn'+(aOn?' on':'')+'" data-act="hist-acc-pick">'+(aOn?'':'<small>Tài khoản</small>')+'<span>'+accL+'</span><i>▾</i></button>'+(aOn?'<button class="fx" data-act="hist-acc-clear" aria-label="Bỏ lọc tài khoản">✕</button>':'')+'</div><div class="fwrap'+(cOn?' on':'')+'"><button class="fbtn'+(cOn?' on':'')+'" data-act="hist-cat-pick">'+(cOn?'':'<small>Hạng mục</small>')+'<span>'+catL+'</span><i>▾</i></button>'+(cOn?'<button class="fx" data-act="hist-cat-clear" aria-label="Bỏ lọc hạng mục">✕</button>':'')+'</div></div>';
}
function pickList(title,items,onPick){
 var el=document.createElement('div');el.className='modal pull';
 el.innerHTML='<div class="modal-box"><h3>'+title+'</h3>'+items.map(function(g){return (g.h?'<h2 style="margin:14px 0 6px">'+g.h+'</h2>':'')+'<div class="card" style="margin-top:6px">'+g.items.map(function(x){return '<button class="row" data-pick="'+esc(x.v)+'"><span class="row-ic">'+(x.ico||esc(x.icon||'•'))+'</span><span class="row-main"><span>'+esc(x.label)+'</span>'+(x.sub?'<small>'+esc(x.sub)+'</small>':'')+'</span>'+(x.on?'<span class="chev" style="color:var(--accent)">✓</span>':'')+'</button>';}).join('')+'</div>';}).join('')+'<div class="modal-actions"><button class="btn ghost" data-m="cancel">Hủy</button></div></div>';
 $('#layers').appendChild(el);
 el.addEventListener('click',function(e){var b=e.target.closest('[data-pick]');if(b){el.remove();onPick(b.getAttribute('data-pick'));return;}if(e.target.closest('[data-m="cancel"]')||e.target===el)el.remove();});
}
function viewHistory(){
 if(!UI.histInit){UI.histInit=true;if(cycleStarts().sal.length&&UI.hist.p.unit==='month'){UI.hist.p.unit='cycle';UI.hist.p.cf='';}} /* mở lần đầu: theo kỳ lương, giống Báo cáo */
 var h=UI.hist;var types={all:'Tất cả',expense:'Chi',income:'Thu',transfer:'Chuyển',debt:'Vay nợ',adjust:'Điều chỉnh'};
 return '<header class="top"><h1>Lịch sử</h1></header>'+
  periodBar('hist',h.p)+
  '<input class="search" id="hist-q" type="search" placeholder="Tìm trong kỳ đang xem…" value="'+esc(h.q)+'">'+
  histFilterRow()+
  '<div class="chips">'+Object.keys(types).map(function(k){return '<button class="chip'+(h.type===k?' on':'')+'" data-act="hist-type" data-v="'+k+'">'+types[k]+'</button>';}).join('')+'</div>'+
  '<div id="hist-list">'+histList()+'</div>';
}
function donut(parts,centerLabel,centerValue){
 var center=centerLabel?'<text x="60" y="56" text-anchor="middle" font-size="8.5" fill="var(--ink2)">'+esc(centerLabel)+'</text><text x="60" y="70" text-anchor="middle" font-size="12" font-weight="700" fill="var(--ink)">'+esc(centerValue)+'</text>':'';
 var total=0;parts.forEach(function(p){total+=p.value;});if(!total)return '<svg class="donut" viewBox="0 0 120 120"><circle r="42" cx="60" cy="60" fill="none" stroke="var(--surface2)" stroke-width="16"/>'+center+'</svg>';
 var R=42,C=2*Math.PI*R,off=0,segs='';
 parts.forEach(function(p){var len=p.value/total*C;segs+='<circle r="'+R+'" cx="60" cy="60" fill="none" stroke="'+p.color+'" stroke-width="16" stroke-dasharray="'+Math.max(0,len-1.5)+' '+(C-Math.max(0,len-1.5))+'" stroke-dashoffset="'+(-off)+'" transform="rotate(-90 60 60)"><title>'+esc(p.label)+': '+fmtMoney(p.value)+'</title></circle>';off+=len;});
 return '<svg class="donut" viewBox="0 0 120 120" role="img" aria-label="Cơ cấu theo hạng mục">'+segs+center+'</svg>';
}
function barsChart(months){
 var max=1;months.forEach(function(m){max=Math.max(max,m.inc,m.exp);});
 var W=360,H=120,top=18,bw=9,gap=2,step=29,x0=12;
 var nice=function(v){var p=Math.pow(10,Math.floor(Math.log10(v)));var f=v/p;var n=f<=1?1:f<=2?2:f<=5?5:10;return n*p;};
 var ymax=nice(max);
 var y=function(v){return top+H-(v/ymax)*H;};
 var s='<svg class="bars" viewBox="0 0 '+W+' '+(H+top+20)+'" role="img" aria-label="Thu và chi tiêu theo tháng">';
 [0,0.5,1].forEach(function(f){var yy=y(ymax*f);s+='<line x1="'+x0+'" x2="'+(W-4)+'" y1="'+yy+'" y2="'+yy+'" stroke="var(--line)" stroke-width="1"/><text x="'+(W-4)+'" y="'+(yy-3)+'" text-anchor="end" font-size="9" fill="var(--ink3)">'+fmtCompact(ymax*f)+'</text>';});
 months.forEach(function(m,i){var x=x0+i*step;var hi=Math.max(0,top+H-y(m.inc)),he=Math.max(0,top+H-y(m.exp));
  s+='<rect x="'+x+'" y="'+(top+H-hi)+'" width="'+bw+'" height="'+hi+'" fill="var(--inc)" rx="2"><title>T'+(i+1)+' Thu: '+fmtMoney(m.inc)+'</title></rect>';
  s+='<rect x="'+(x+bw+gap)+'" y="'+(top+H-he)+'" width="'+bw+'" height="'+he+'" fill="var(--exp)" rx="2"><title>T'+(i+1)+' Chi tiêu: '+fmtMoney(m.exp)+'</title></rect>';
  s+='<text x="'+(x+bw+gap/2)+'" y="'+(top+H+14)+'" text-anchor="middle" font-size="9.5" fill="var(--ink2)">T'+(i+1)+'</text>';
  if(months.y)s+='<rect class="hit" x="'+(x-4)+'" y="0" width="'+step+'" height="'+(H+top+20)+'" fill="transparent" data-act="drill" data-k="month" data-y="'+months.y+'" data-v="'+(i+1)+'"></rect>';});
 return s+'</svg>';
}

/* ---------- 2.7: Báo cáo tách chi tiêu và trả nợ vay ----------
   Chi tiêu = khoản Chi không thuộc nhóm Trả nợ (lãi, phí phạt thẻ vẫn là chi tiêu). Trả nợ vay = gốc (Chuyển từ tài khoản khác vào tài khoản Khoản vay) + lãi (khoản Chi nhóm Trả nợ).
   Chênh lệch thu chi (trước 2.45 gọi là Còn lại) = Thu − Chi tiêu − Trả nợ vay. Vay mượn theo người không nằm ở đây (giống màn Ngân sách). */
/* Khung so với trần ngân sách. Trần là mức mỗi kỳ lương hiện nay; xem nhiều tháng thì nhân với số tháng có khoản chi. Khoảng ngày lẻ thì chỉ hiện số đã chi. */
function repCaps(txns,st,p,rg){
 if(!st.spend)return '';var b=budget();
 var whole=p.unit!=='custom'||(rg.from.slice(8)==='01'&&addDays(rg.to,1).slice(8)==='01');
 var ms={};txns.forEach(function(t){if(isSpend(t))ms[ymOf(t.date)]=1;});var n=Object.keys(ms).length;
 return capCard(st,{show:whole,TY:b.need*n,LH:b.flex*n,title:'Chi tiêu so với trần ngân sách',note:n===1?'':' ('+mil(b.need+b.flex)+' × '+n+' tháng)',
  u:p.unit==='month'?usualMonth(p.y+'-'+pad(p.m)):null,hint:'Trần là mức hiện nay cho mỗi kỳ lương (từ ngày '+b.payDay+'), còn đang xem theo tháng nên đây là so sánh gần đúng. Bấm Kỳ lương để so đúng kỳ.'});
}
/* Theo kỳ lương: dùng đúng số và trần của màn Ngân sách (kỳ đã chốt dùng trần lúc chốt) */
function repCapsCycle(st,cy){
 if(!st.spend)return '';var bs=budgetStatus(cy);var K=capsOf(bs,closingFor(cy));var ps=fullPrev(cy,12),u=null;
 if(ps.length>=3){var cs=cycleSums(ps);u={TY:quant(cs.map(function(x){return x.TY;}),0.5),LH:quant(cs.map(function(x){return x.LH;}),0.5)};}
 return capCard(st,{show:true,TY:K.need,LH:K.flex,title:'So với trần kỳ lương',note:'',u:u,
  hint:S.settings.v2start&&preV2(cy)?'Kỳ này trước khi đặt ngân sách: so với trần hiện nay để tham khảo.':cyMixed(cy)?'Kỳ này gồm cả khoản chi trước khi đặt ngân sách ('+fmtDM(S.settings.v2start)+').':''});
}
function capCard(st,o){
 var has=o.show&&o.TY>0&&o.LH>0,any=o.show&&(o.TY>0||o.LH>0);var u=o.u;
 var tot=st.TY+st.LH,cap=o.TY+o.LH;
 var diff=function(sp,c){var d=sp-c;if(mil(d)==='0 tr')d=0;return d>0?'<span class="exp">Vượt '+mil(d)+'</span>':d<0?'<span class="inc">Còn '+mil(-d)+'</span>':'<span>Vừa đủ</span>';};
 var row=function(k,label,sp,c){var on=any&&c>0;var hi=Math.max(sp,c);
  return '<button class="capc" data-act="drill" data-k="need" data-v="'+k+'||nf"><span class="cl"><span>'+label+' ›</span><b>'+grp(sp)+'</b></span>'+(on?'<span class="meter'+(sp>c?' over':'')+'" style="display:block"><i style="width:'+Math.min(100,Math.round(sp/hi*100))+'%"></i>'+(sp>c?'<span class="tm" style="left:'+Math.round(c/hi*100)+'%"></span>':'')+'</span>':'')+
   '<span class="cs"><span>'+(on?'Trần '+mil(c):any?'Chưa đặt trần':'')+(u?(any?' · ':'')+'thường chi '+mil(u[k]):'')+'</span>'+(on?diff(sp,c):'<span></span>')+'</span></button>';};
 return '<h2>'+(any?o.title:'Chi tiêu theo nhóm')+'</h2><div class="card">'+
  (has?'<div class="capc hd"><div class="cl"><span>'+(st.fund?'Tổng (trừ chi từ quỹ)':'Tổng')+'</span><span>'+diff(tot,cap)+'</span></div><div class="cs"><span>Đã chi '+mil(tot)+' / trần '+mil(cap)+o.note+'</span></div></div>':'')+
  row('TY','Thiết yếu',st.TY,o.TY)+row('LH','Linh hoạt',st.LH,o.LH)+
  (st.fund?'<button class="capc" data-act="drill" data-k="fund" data-v="all"><span class="cl"><span>Chi từ quỹ ›</span><b>'+grp(st.fund)+'</b></span><span class="cs"><span>Không tính vào trần</span></span></button>':'')+'</div>'+
  (any&&o.hint?'<p class="hint">'+o.hint+'</p>':'');
}
function repBoxes(st,up,fu){
 var parts=[];if(st.sal)parts.push('Lương '+mil(st.sal));if(st.bon)parts.push('Thưởng '+mil(st.bon));var oi=st.inc-st.sal-st.bon;if(oi>0&&parts.length)parts.push('Khác '+mil(oi));
 var num=function(n){var x=(n<0?'−':'')+grp(n);return '<b'+(x.length>13?' class="lg"':'')+'>'+x+'</b>';};
 return '<div class="kpi four"><div class="k-inc"><small>Thu</small>'+num(st.inc)+(parts.length?'<small class="s">'+parts.join(' · ')+'</small>':'')+'</div>'+
  '<div class="k-exp"><small>Chi tiêu</small>'+num(st.spend)+'<small class="s">Không gồm trả nợ vay</small></div>'+
  '<button class="k-loan" data-act="drill" data-k="loan" data-v="all"><small>Trả nợ vay ›</small>'+num(st.repay)+'<small class="s">'+(up?'Sắp trả '+mil(up.amt)+(up.list.length===1?' ('+fmtDM(up.list[0].date)+')':' ('+up.list.length+' kỳ)'):st.repay?'Gốc '+mil(st.prin)+' · Lãi '+mil(st.int):'Không có khoản trả')+'</small></button>'+
  '<button class="k-rem" data-act="drill" data-k="rem" data-v="all"><small>Chênh lệch thu chi ›</small>'+num(st.rem)+(up?'<small class="s'+(st.rem-up.amt<0?' exp':'')+'">Sau khi trả nợ: <span style="white-space:nowrap">'+mil(st.rem-up.amt)+'</span></small>':'<small class="s">Thu − chi tiêu − trả nợ</small>')+(fu&&Math.abs(fu.net)>=5e4?'<small class="s">'+repFree(st,fu)+'</small>':'')+'</button></div>';
}
function repFundCard(st,rg){
 var o=repFunds(rg);if(!o.l.length)return '';var kv=function(l,v,c){return '<div class="kv"><span>'+l+'</span><b'+(c?' class="'+c+'"':'')+'>'+v+'</b></div>';};var pm=function(n,x){return x?n+grp(x):'0';};
 var y=st.rem-o.net;
 return '<h2>Quỹ trong kỳ</h2><div class="card">'+kv('Đầu kỳ',sgrp(o.open))+kv('Nạp vào',pm('+',o.add),o.add?'inc':'')+(o.adj?kv('Đưa quỹ âm về 0',pm('+',o.adj)):'')+(o.out?kv('Rút ra',pm('−',o.out)):'')+kv('Chi từ quỹ',pm('−',o.spent),o.spent?'exp':'')+kv('Cuối kỳ',sgrp(o.close))+
  '<details class="kvd"><summary class="kv"><span><span class="ar"></span>Từng quỹ</span></summary>'+o.l.map(function(x){return '<div class="kv bsub"><span>'+esc(x.f.name)+'<small>'+[x.add?'nạp '+grp(x.add):'',x.out?'rút '+grp(x.out):'',x.spent?'chi '+grp(x.spent):''].filter(Boolean).join(' · ')+'</small></span><b>'+sgrp(x.open)+' → '+sgrp(x.close)+'</b></div>';}).join('')+'</details>'+
  kv('Chênh lệch thu chi',sgrp(st.rem))+kv(o.net<0?'Quỹ giảm':'Đưa vào quỹ',grp(Math.abs(o.net)))+kv(y<0?'= Tiền ngoài quỹ giảm':'= Tiền ngoài quỹ tăng',grp(Math.abs(y)),y<0?'exp':'inc')+'</div>'+
  '<p class="hint">Nạp quỹ là để dành nên không tính vào Chi tiêu. Chi từ quỹ đã nằm trong Chi tiêu ở trên'+(o.spent&&y>st.rem?', nhưng lấy từ tiền để dành trước đó nên tiền ngoài quỹ không giảm theo':'')+'.</p>';
}
function drillSpecial(d){
 var R=repTx(UI.rep.p),rg=R.rg,txns=R.bud,st=repStats(txns),up=repUpcoming(UI.rep.p);
 var sg=function(n){return (n<0?'−':'')+grp(n);};var kv=function(l,v,c){return '<div class="kv"><span>'+l+'</span><b'+(c?' class="'+c+'"':'')+'>'+v+'</b></div>';};
 var top=function(t){return '<div class="drill-top"><div class="drill-h"><div><h3>'+t+'</h3><small>'+esc(rg.label)+'</small></div><button class="drill-x" data-act="drill-close" aria-label="Đóng">✕</button></div>';};
 if(d.k==='loan'){
  var ls=repLoans(txns);var list=txns.filter(function(t){return isLoanPrin(t)||isLoanInt(t);});
  return top('Trả nợ vay')+'<div class="drill-tot"><span>Tổng <b class="c-loan">'+grp(st.repay)+'</b></span><span>Gốc '+grp(st.prin)+' · Lãi '+grp(st.int)+'</span></div></div>'+
   (list.length?ls.map(function(l){return '<div class="dsec"><span>'+esc(l.name)+'</span><span>'+grp(l.prin+l.int)+'</span></div><div class="card">'+kv('Gốc (làm nợ giảm)',grp(l.prin))+kv('Lãi',grp(l.int))+'</div>';}).join('')+
    '<div class="dsec"><span>Các khoản</span><span>'+list.length+' khoản</span></div>'+txList(list,'drill',false,true):'<p class="empty">Chưa có khoản trả nợ vay nào trong kỳ này.</p>')+
   (up?'<div class="dsec"><span>Sắp trả trong kỳ</span><span>'+grp(up.amt)+'</span></div><div class="card">'+up.list.map(function(x){return kv(esc(x.a.name)+' · '+(x.date<todayStr()?'quá hạn từ ':'')+fmtDM(x.date),grp(x.amt));}).join('')+'</div>':'');
 }
 var sr=repSources(R.act,R.shift);var neg=st.rem<0;
 var sec=function(t,sum,l){return l.length?'<div class="dsec"><span>'+t+'</span><span>'+grp(sum)+'</span></div><div class="card">'+l.map(function(x){return kv(x[0],grp(x[1]));}).join('')+'</div>':'';};
 var a=sec(neg?'Đã lấy từ':'Có thêm từ',sr.su,sr.up),b=sec(neg?'Trong đó để lại, trả bớt hoặc cho vay':'Tiền dư đã đưa vào',sr.sd,sr.dn);
 return top('Chênh lệch thu chi')+'<div class="drill-tot"><span><b class="c-rem">'+sg(st.rem)+'</b></span></div></div>'+
  '<div class="card">'+kv('Thu',grp(st.inc),'inc')+kv('Chi tiêu',sg(-st.spend),'exp')+kv('Trả nợ vay (gốc và lãi)',sg(-st.repay),'c-loan')+kv('Chênh lệch thu chi',sg(st.rem),'c-rem')+(st.prin?kv('Nếu không tính phần gốc (nợ đã giảm)',sg(st.rem+st.prin)):'')+'</div>'+
  (up?'<div class="dsec"><span>Nợ vay tới hạn trước ngày lương</span><span>'+grp(up.amt)+'</span></div><div class="card">'+up.list.map(function(x){return kv(esc(x.a.name)+' · '+(x.date<todayStr()?'quá hạn từ ':'')+fmtDM(x.date),grp(x.amt));}).join('')+kv('Chênh lệch sau khi trả',sg(st.rem-up.amt),st.rem-up.amt<0?'exp':'c-rem')+'</div>':'')+
  (neg?a+b:b+a)+((sr.up.length||sr.dn.length)?'<p class="hint">'+(neg?'Đã lấy từ '+grp(sr.su)+(sr.sd?' − để lại, trả bớt hoặc cho vay '+grp(sr.sd):'')+' = '+grp(sr.su-sr.sd)+'.':'Đã đưa vào '+grp(sr.sd)+(sr.su?' − có thêm '+grp(sr.su):'')+' = '+grp(sr.sd-sr.su)+'.')+' Tính theo thay đổi số dư các tài khoản trong kỳ.</p>':'');
}
function viewReports(){
 if(!UI.rep.init){UI.rep.init=true;if(cycleStarts().sal.length){UI.rep.p.unit='cycle';UI.rep.p.cf='';}} /* mở lần đầu: xem theo kỳ lương (chưa ghi lương lần nào thì theo tháng) */
 var r=UI.rep;var R=repTx(r.p),rg=R.rg,txns=R.bud;
 var cy=r.p.unit==='custom'&&r.p.to?parseYMD(r.p.to).getFullYear():r.p.unit==='all'?now0.getFullYear():r.p.unit==='cycle'?parseYMD(rg.cy.from===cycleAt().from?todayStr():addDays(rg.from,15)).getFullYear():r.p.y;
 var st=repStats(txns);
 var kindTx=txns.filter(function(t){return r.kind==='expense'?isSpend(t):t.type===r.kind;});var total=0;kindTx.forEach(function(t){total+=t.amount;});
 var parts=groupByParent(kindTx);var dparts=donutParts(parts);
 var months=[];for(var i=1;i<=12;i++){var p2=cy+'-'+pad(i);var mt=liveTx().filter(function(t){return t.date.indexOf(p2)===0;});months.push({inc:sumBy(mt,'income'),exp:sumBy(mt.filter(isSpend),'expense')});}months.y=cy;
 return '<header class="top"><h1>Báo cáo</h1></header>'+periodBar('rep',r.p)+
  repBoxes(st,repUpcoming(r.p),repFunds(rg))+(rg.cy?repCapsCycle(st,rg.cy):repCaps(txns,st,r.p,rg))+repFundCard(st,rg)+
  '<h2 style="display:flex;justify-content:space-between;align-items:center">Theo hạng mục <span class="seg"><button class="'+(r.kind==='expense'?'on':'')+'" data-act="rep-kind" data-v="expense">Chi tiêu</button><button class="'+(r.kind==='income'?'on':'')+'" data-act="rep-kind" data-v="income">Thu</button></span></h2>'+
  '<div class="card">'+(parts.length?'<div class="donut-wrap">'+donut(dparts)+'<div class="legend">'+dparts.map(function(p){return '<div class="li"><span class="sw" style="background:'+p.color+'"></span><span class="nm">'+esc(p.label)+'</span><span class="pc">'+Math.round(p.value/total*100)+'%</span></div>';}).join('')+'</div></div>'+
   parts.map(function(p){var open=!!r.open[p.id];return '<div class="cat-row d"><button class="crm" data-act="drill" data-k="cat" data-kind="'+r.kind+'" data-v="'+p.id+'"><span class="sw" style="background:'+p.color+'"></span><span class="nm">'+esc(p.icon)+' '+esc(p.name)+'</span><span class="bar"><i style="width:'+Math.round(p.total/(parts[0].total||1)*100)+'%;background:'+p.color+'"></i></span><span class="amt">'+grp(p.total)+'</span></button><button class="crt" data-act="rep-toggle" data-id="'+p.id+'" aria-label="Xem hạng mục con">'+(open?'▾':'▸')+'</button></div>'+(open?'<div class="cat-sub">'+p.children.map(function(c){return '<button data-act="drill" data-k="cat" data-kind="'+r.kind+'" data-v="'+p.id+'" data-c="'+c.key+'"><span>'+esc(c.name)+'</span><span>'+grp(c.total)+' ›</span></button>';}).join('')+'</div>':'');}).join('')+'<p class="hint" style="margin:8px 14px 10px">Bấm một dòng để xem các khoản; ▸ để xem hạng mục con.</p>'
   :'<p class="empty">Chưa có khoản '+(r.kind==='expense'?'chi tiêu':'thu')+' nào trong kỳ này.</p>')+'</div>'+
  repGroups(txns)+repEvents()+'<h2>Thu và chi tiêu năm '+cy+'</h2><div class="card" style="padding:12px 10px 6px">'+barsChart(months)+'<div class="lg"><span><i style="background:var(--inc)"></i>Thu</span><span><i style="background:var(--exp)"></i>Chi tiêu</span><span style="margin-left:auto">Bấm cột tháng để xem</span></div></div><p class="hint">Chi tiêu không gồm trả nợ vay. Vuốt sang phải để xem kỳ trước, sang trái để xem kỳ sau.</p>';
}
function subHeader(title,backLabel,backSub){return '<header class="top"><button class="back" data-act="back"'+(backSub?' data-sub="'+backSub+'"':'')+'>‹ '+(backLabel||({home:'Tổng quan',reports:'Báo cáo',history:'Lịch sử'}[UI.tab]||'Khác'))+'</button><span class="ov-top ttl" style="position:static;padding:0;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+title+'</span><span style="min-width:48px"></span></header>';}
function renderSub(sub){return ({daycal:subDayCal,plans:subPlans,accounts:subAccounts,categories:subCategories,needold:subNeedOld,sync:subSync,export:subExport,pin:subPin,guide:subGuide,debts:subDebts,'debt-person':subDebtPerson,cards:subCards,card:subCard,budget:subBudget,close:subClose,funds:subFunds,fund:subFund,net:subNet,netmonths:subNetMonths,forecast:subForecast,pension:subPension,penhist:subPenHist,penspend:subPenSpend,pengrp:subPenGrp,recurring:subRecurring,debtplan:subDebtPlan,loan:subLoan,recon:subRecon,quick:subQuick,events:subEvents,event:subEvent})[sub]();}
function personRow(p){
 var sub=[];if(p.recv>0)sub.push('Còn phải thu '+grp(p.recv));if(p.recv<0)sub.push('Thu dư '+grp(-p.recv));if(p.pay>0)sub.push('Còn phải trả '+grp(p.pay));if(p.pay<0)sub.push('Trả dư '+grp(-p.pay));if(!sub.length)sub.push('Đã tất toán');
 var amt=p.recv>0?'<span class="tx-amt inc">+'+grp(p.recv)+'</span>':p.pay>0?'<span class="tx-amt exp">−'+grp(p.pay)+'</span>':'';
 return '<button class="row" data-act="debt-person" data-name="'+esc(p.name)+'"><span class="row-ic">👤</span><span class="row-main"><span class="tx-title">'+esc(p.name)+'</span><small>'+sub.join(' · ')+' · '+fmtDay(p.last)+'</small></span>'+amt+'<span class="chev">›</span></button>';
}
function subDebts(){
 var list=debtsByPerson();var s=debtSummary();
 var active=list.filter(function(p){return Math.round(p.recv)!==0||Math.round(p.pay)!==0;});var settled=list.filter(function(p){return Math.round(p.recv)===0&&Math.round(p.pay)===0;});
 return subHeader('Vay nợ')+'<div class="kpi two"><div><small>Đang cho vay (phải thu)</small><b class="inc">'+grp(s.recv)+'</b></div><div><small>Đang đi vay (phải trả)</small><b class="exp">'+grp(s.pay)+'</b></div></div>'+
  '<div class="btnrow"><button class="btn sm" data-act="debt-new" data-v="lend">+ Cho vay</button><button class="btn sm" data-act="debt-new" data-v="borrow">+ Đi vay</button></div>'+
  '<h2>Đang theo dõi</h2>'+(active.length?'<div class="card">'+active.map(personRow).join('')+'</div>':'<p class="empty">Chưa có khoản vay nào đang mở.<br>Dùng hai nút trên, hoặc bấm + ở thanh dưới rồi chọn Vay nợ.</p>')+
  (settled.length?'<h2>Đã tất toán</h2><div class="card">'+settled.map(personRow).join('')+'</div>':'')+
  '<p class="hint">Khoản vay chỉ làm thay đổi số dư tài khoản, không tính vào thu chi trong báo cáo. Tiền lãi nhận hoặc trả thì ghi thành khoản Thu/Chi riêng.</p>';
}
function subDebtPerson(){
 var name=UI.person||'';var key=stripVN(name);
 var txns=liveTx().filter(function(t){return DEBT[t.type]&&stripVN(t.person||'')===key;});
 var p=personOutstanding(name)||{recv:0,pay:0};
 var n=esc(name);
 return subHeader(n,'Vay nợ','debts')+'<div class="kpi two"><div><small>Còn phải thu</small><b class="inc">'+grp(Math.max(0,p.recv))+'</b></div><div><small>Còn phải trả</small><b class="exp">'+grp(Math.max(0,p.pay))+'</b></div></div>'+
  '<div class="btnrow">'+(p.recv>0?'<button class="btn sm primary" data-act="debt-new" data-v="collect" data-name="'+n+'" data-amt="'+p.recv+'">Thu nợ</button>':'')+(p.pay>0?'<button class="btn sm primary" data-act="debt-new" data-v="repay" data-name="'+n+'" data-amt="'+p.pay+'">Trả nợ</button>':'')+'<button class="btn sm" data-act="debt-new" data-v="lend" data-name="'+n+'">Cho vay thêm</button><button class="btn sm" data-act="debt-new" data-v="borrow" data-name="'+n+'">Vay thêm</button></div>'+
  '<h2>Lịch sử với '+n+'</h2>'+txList(txns,'person');
}
function subAccounts(){
 var bal=balances();
 return subHeader('Tài khoản')+'<div class="card">'+S.accounts.map(function(a){var b=bal[a.id]||0;return '<button class="row" data-act="acc-edit" data-id="'+a.id+'"><span class="row-ic">'+accIco(a)+'</span><span class="row-main"><span>'+esc(a.name)+(a.archived?' <small>(đã ẩn)</small>':'')+'</span><small>'+(ACC_TYPES[a.type]||'')+'</small></span><span class="tx-amt'+(b<0?' exp':'')+'">'+fmtMoney(b)+'</span></button>';}).join('')+'</div>'+
  '<button class="btn" data-act="acc-add">+ Thêm tài khoản</button><p class="hint">Số dư = số dư đầu + thu − chi ± chuyển khoản. Với thẻ tín dụng, số dư âm là số đang nợ.</p>';
}
function subCategories(){
 var kind=UI.cattab;var parents=S.categories.filter(function(c){return c.kind===kind&&!c.parentId;});
 return subHeader('Hạng mục')+'<div class="seg" style="margin:4px 0 12px"><button class="'+(kind==='expense'?'on':'')+'" data-act="cat-tab" data-v="expense" style="flex:1">Chi</button><button class="'+(kind==='income'?'on':'')+'" data-act="cat-tab" data-v="income" style="flex:1">Thu</button></div>'+(kind==='expense'&&needOld().length?'<div class="card menu"><button class="row" data-act="more" data-sub="needold"><span class="row-ic">🔎</span><span class="row-main"><span>'+needOld().length+' khoản khác nhóm với hạng mục</span><small>Từng đổi Thiết yếu, Linh hoạt lúc ghi. Chạm để xem lại</small></span><span class="chev">›</span></button></div>':'')+
  parents.map(function(p){var kids=S.categories.filter(function(c){return c.parentId===p.id;});return '<div class="cat-sec"><h3><button class="row" style="padding:4px 2px;border:0;min-height:0;gap:8px" data-act="cat-edit" data-id="'+p.id+'"><span>'+esc(p.icon||'•')+' '+esc(p.name)+(p.archived?' <small>(đã ẩn)</small>':'')+'</span><span class="chev" style="margin-left:auto;color:var(--ink3)">›</span></button></h3><div class="cat-grid">'+kids.map(function(c){return '<button class="cat-chip'+(c.archived?' ph':'')+'" data-act="cat-edit" data-id="'+c.id+'">'+esc(c.icon?c.icon+' ':'')+esc(c.name)+(c.archived?' ·ẩn':'')+'</button>';}).join('')+'<button class="cat-chip" style="color:var(--accent)" data-act="cat-add" data-kind="'+kind+'" data-parent="'+p.id+'">+ thêm</button></div></div>';}).join('')+
  '<button class="btn" data-act="cat-add" data-kind="'+kind+'" data-parent="">+ Thêm hạng mục cha</button>';
}
/* 2.48: khoản cũ từng bị đổi nhóm bằng tay, khác với nhóm của hạng mục */
function subNeedOld(){
 var l=needOld().sort(function(a,b){return a.date<b.date?1:-1;});
 return subHeader('Khoản từng đổi nhóm','Hạng mục','categories')+(l.length?'<p class="hint keep">Các khoản này từng được đổi nhóm lúc ghi, nên đang tính khác với hạng mục. App không tự sửa. Chạm vào khoản để xem.</p>'+
  l.map(function(t){return '<div class="card" style="margin-top:10px">'+txRow(t,true)+'<div class="kv"><span>Đang tính vào '+NEED_LABEL[t.need]+'<small style="display:block">Hạng mục thuộc '+NEED_LABEL[catAttr(catById(t.categoryId)).need]+'</small></span><button class="btn sm" data-act="need-back" data-id="'+esc(t.id)+'">Theo hạng mục</button></div></div>';}).join('')+
  (l.length>1?'<button class="btn" data-act="need-all">Đưa cả '+l.length+' khoản về theo hạng mục</button>':'')+'<p class="hint keep">Nếu một hạng mục có lúc thiết yếu, có lúc không, nên tách thành hai hạng mục.</p>':'<p class="empty">Không còn khoản nào khác nhóm với hạng mục.</p>');
}
function needBack(ids){
 var l=needOld().filter(function(t){return ids.indexOf(t.id)>=0;}),old=l.map(function(t){return [t.need,t.updatedAt,t.synced];}),n=nowIso();if(!l.length)return Promise.resolve();
 l.forEach(function(t){t.need=null;t.updatedAt=n;t.synced=0;});
 return DBX.multiPut({transactions:l}).then(function(){toast(l.length>1?'Đã đưa '+l.length+' khoản về theo hạng mục':'Đã tính theo hạng mục');render();scheduleAutoSync();},function(e){l.forEach(function(t,i){t.need=old[i][0];t.updatedAt=old[i][1];t.synced=old[i][2];});toast('Không ghi được: '+e.message,true);render();});
}
function subSync(){
 var s=S.settings;var pend=pendingCount();
 if(inArt()) return subHeader('Đồng bộ Google Sheets')+'<div class="prose"><p>Bản chạy thử này nằm trong khung của Claude nên trình duyệt chặn kết nối ra Google Sheets. Đồng bộ sẽ hoạt động khi app được đưa lên địa chỉ web riêng và cài lên iPhone (xem Hướng dẫn).</p><p>Trong lúc đó, anh vẫn xuất được Excel/CSV ở mục <b>Xuất dữ liệu</b>.</p></div>';
 return subHeader('Đồng bộ Google Sheets')+
  '<label class="f" for="sync-url">URL ứng dụng web (Apps Script, kết thúc bằng /exec)</label><input id="sync-url" type="url" inputmode="url" autocapitalize="off" autocorrect="off" placeholder="https://script.google.com/macros/s/…/exec" value="'+esc(s.scriptUrl||'')+'">'+
  '<label class="f" for="sync-token">Mã bí mật (để trống: app tự tạo ở lần kết nối đầu)</label><input id="sync-token" type="password" autocapitalize="off" placeholder="'+(s.token?'đã có, giữ nguyên':'để trống')+'" value="">'+
  '<label class="check"><input type="checkbox" id="sync-auto"'+(s.autoSync?' checked':'')+'> Tự đồng bộ khi mở app và sau mỗi lần ghi</label>'+
  '<div class="btnrow"><button class="btn" data-act="sync-save">Lưu</button><button class="btn" data-act="sync-test">Kiểm tra kết nối</button></div>'+
  '<button class="btn primary" data-act="sync-now"'+(s.scriptUrl?'':' disabled')+'>Đồng bộ ngay'+(pend?' ('+pend+' chờ gửi)':'')+'</button>'+
  '<p class="status" id="sync-status">'+(s.lastSync?'Lần đồng bộ cuối: '+new Date(s.lastSync).toLocaleString('vi-VN'):'Chưa đồng bộ lần nào.')+'</p>'+
  (s.syncBlocked?'<div class="notice col"><b>Máy này chưa được gửi lên Sheet</b><span>'+(s.syncBlocked==='doi'?'Lần khôi phục trước chưa xong, hoặc Sheet vừa có thêm dữ liệu. Hãy xem lại bản sao lưu mới nhất rồi khôi phục.':'Sheet đang giữ dữ liệu của máy khác. Khôi phục từ Sheet để dùng tiếp trên máy này.')+'</span><div class="btnrow"><button class="btn primary sm" data-act="cloud-restore">Khôi phục từ Sheet</button><button class="btn sm" data-act="cloud-take">Dùng dữ liệu máy này</button></div></div>':'')+
  '<h2>Bản sao đầy đủ</h2><div class="card"><button class="row" data-act="cloud-save"><span class="row-ic">☁️</span><span class="row-main"><span>Lưu bản sao lên Sheet ngay</span><small>'+(s.lastCloud?'Lần gần nhất: '+cloudWhen(s.lastCloud):'Chưa có bản nào từ máy này')+'</small></span><span class="chev">›</span></button><button class="row" data-act="cloud-restore"><span class="row-ic">📥</span><span class="row-main"><span>Khôi phục từ Google Sheets</span><small>Dùng khi đổi máy hoặc cài lại app</small></span><span class="chev">›</span></button></div>'+
  '<p class="hint">Mỗi lần đồng bộ, app tự lưu một bản nếu có gì mới. Sheet giữ 5 bản, mỗi ngày một bản mới nhất. Bản này có cả lương và khoản vay, đừng chia sẻ Sheet cho người khác.</p>'+
  '<h2>Mã Apps Script</h2><p class="hint">'+(s.lastSync&&!(s.gsVer>=2)?'<b>Sheet đang dùng mã cũ, chưa lưu được bản sao đầy đủ.</b> Trên máy tính, mở Sheet → Tiện ích mở rộng → Apps Script, xóa mã cũ, dán mã này, bấm Lưu. Rồi Triển khai → Quản lý triển khai → biểu tượng bút → Phiên bản: Mới → Triển khai. URL giữ nguyên.':'Dán mã này vào Google Sheet của anh theo các bước trong Hướng dẫn.')+'</p><div class="btnrow"><button class="btn" data-act="copy-gs">Sao chép mã Apps Script</button></div><details style="margin-top:10px"><summary style="font-size:14px;color:var(--ink2)">Xem mã</summary><pre class="code">'+esc(GS_CODE)+'</pre></details>';
}
function subExport(){
 return subHeader('Xuất dữ liệu, sao lưu')+
  '<h2>Xuất để phân tích</h2><div class="card"><button class="row" data-act="export-xlsx"><span class="row-ic">📊</span><span class="row-main"><span>Excel (.xlsx)</span><small>Giao dịch, tài khoản, hạng mục, thẻ tín dụng</small></span><span class="chev">›</span></button><button class="row" data-act="export-csv"><span class="row-ic">📄</span><span class="row-main"><span>CSV</span><small>Chỉ giao dịch, mở được bằng mọi phần mềm</small></span><span class="chev">›</span></button></div>'+
  '<h2>Sao lưu toàn bộ</h2><div class="card"><button class="row" data-act="export-json"><span class="row-ic">💾</span><span class="row-main"><span>Tạo bản sao lưu (.json)</span><small>Lưu vào Files, iCloud hoặc Google Drive</small></span><span class="chev">›</span></button><label class="row" style="cursor:pointer"><span class="row-ic">📥</span><span class="row-main"><span>Khôi phục từ bản sao lưu</span><small>Thay toàn bộ dữ liệu hiện có</small></span><span class="chev">›</span><input type="file" id="import-json" accept=".json,application/json" hidden></label><button class="row" data-act="import-undo"><span class="row-ic">↩️</span><span class="row-main"><span>Hoàn tác lần khôi phục gần nhất</span><small>Quay lại dữ liệu ngay trước khi khôi phục</small></span><span class="chev">›</span></button></div>'+
  histBlock()+'<p class="hint">'+(S.settings.lastBackup?'Lần sao lưu gần nhất: '+fmtD(localDay(S.settings.lastBackup))+'. ':'')+'Dữ liệu chỉ nằm trên thiết bị này. Nên tạo bản sao lưu mỗi tuần và cất ngoài điện thoại. Nếu đã nối Google Sheets thì lấy lại được từ Khác → Đồng bộ Google Sheets.</p><p class="status" id="export-status"></p>';
}
function subPin(){
 var on=!!S.settings.pinHash;
 return subHeader('Mã khóa app')+'<div class="prose"><p>'+(on?'Mã khóa đang bật. App sẽ hỏi mã khi mở và sau khi rời app hơn 1 phút.':'Đặt mã 4–6 số để khóa app khi mở.')+'</p></div>'+
  (on?'<button class="btn" data-act="pin-set">Đổi mã</button><button class="btn danger" data-act="pin-remove">Tắt mã khóa</button>':'<button class="btn primary" data-act="pin-set">Đặt mã khóa</button>')+
  '<p class="hint">Mã này chỉ che màn hình, không mã hóa dữ liệu. Nhập sai 5 lần thì phải chờ.</p><h2>Nếu quên mã</h2><div class="prose"><ol><li>Phải xóa app rồi cài lại, dữ liệu trong máy mất theo. Vì vậy hãy có bản sao lưu trước khi đặt mã.</li><li>Có file sao lưu .json: vào Khác → Xuất dữ liệu, sao lưu → Khôi phục từ bản sao lưu.</li><li>Có Google Sheets: trên máy tính mở Apps Script, chạy hàm <code>resetToken</code>. Trong app vào Khác → Đồng bộ Google Sheets, dán URL, bấm Lưu rồi <b>Khôi phục từ Google Sheets</b>.</li></ol></div>';
}
function subGuide(){
 return subHeader('Hướng dẫn')+'<div class="prose">'+
  '<h3>1. Cài lên iPhone</h3><ol><li>Mở địa chỉ app bằng <b>Safari</b>.</li><li>Bấm nút Chia sẻ (ô vuông có mũi tên) → <b>Thêm vào MH chính</b>.</li><li>Từ nay mở app bằng biểu tượng trên màn hình chính. Dữ liệu nằm trong app này, không nằm trong Safari.</li></ol>'+
  '<h3>2. Ghi một khoản</h3><p>Bấm nút <b>+</b>, nhập số tiền, chọn hạng mục và tài khoản, bấm <b>Lưu</b>. Thiết yếu hay Linh hoạt luôn theo hạng mục. Cho ai tự điền theo hạng mục, bấm để đổi cho riêng khoản đó. Khoản không lặp lại mỗi kỳ thì bấm <b>Không thường xuyên</b>. Đi ăn chung thì bấm <b>Chia tiền</b>: phần của người khác ghi thành Cho vay theo tên. Chạm vào một giao dịch để sửa hoặc xóa.</p><h3>2b. Ngân sách theo kỳ lương</h3><p>Kỳ bắt đầu ngày có khoản Thu hạng mục <b>Lương</b>. Trang chủ hiện số còn được tiêu linh hoạt của kỳ và các thanh theo dõi. Ghi lương xong, app mở <b>Chia lương</b>; ghi thưởng xong, app mở <b>Chia thưởng</b> vào các quỹ. Sửa mức ở Khác → Ngân sách kỳ lương.</p><h3>2c. Quỹ, khoản vay, đối chiếu</h3><p>Khoản chi lớn không thường xuyên chọn <b>Chi từ quỹ</b> để không trừ vào ngân sách kỳ. Khoản vay: Khác → Tài sản và nợ → chọn khoản vay → <b>Ghi kỳ trả</b> (gốc và lãi theo tin nhắn ngân hàng). Đầu mỗi kỳ, vào <b>Đối chiếu số dư</b> nhập số dư thật; app ghi phần chênh thành Điều chỉnh (không tính thu chi).</p>'+
  '<h3>3. Vay nợ</h3><p>Bấm <b>+</b> → <b>Vay nợ</b>, chọn Cho vay, Thu nợ, Đi vay hoặc Trả nợ, bấm chọn người đã có hoặc gõ tên mới. Trả khoản vay ngân hàng: chọn Trả nợ rồi bấm tên khoản vay (🏦) để ghi gốc và lãi. Thu nợ hoặc trả nợ một phần thì nhập số tiền nhỏ hơn số còn lại. Xem từng người ở Khác → Vay nợ. Khoản vay chỉ làm đổi số dư tài khoản, không tính vào thu chi.</p>'+
  '<h3>3b. Thẻ tín dụng</h3><p>Vào Khác → <b>Thẻ tín dụng</b> → <b>+ Thêm thẻ</b>, khai hạn mức, ngày sao kê, ngày đến hạn (như trên sao kê), ngày phát hành, phí thường niên. Mở từng thẻ để thêm quy tắc hoàn tiền. Khi ghi chi, chọn tài khoản sẽ thấy số ngày miễn lãi và tiền hoàn ước tính của từng thẻ. Trả thẻ là ghi Chuyển từ ngân hàng sang thẻ (nút <b>Trả thẻ</b> điền sẵn số còn phải trả). Tiền hoàn thực nhận ghi là khoản Thu hạng mục <b>Hoàn tiền thẻ</b> vào thẻ. Nút 📅 đưa lịch nhắc hạn trả vào Lịch iPhone (nhắc trước 3 ngày, 1 ngày và đúng ngày).</p>'+
  '<h3>4. Kết nối Google Sheets</h3><ol><li>Trên máy tính, tạo một Google Sheet mới.</li><li>Tiện ích mở rộng → Apps Script → dán mã (lấy ở mục Đồng bộ Google Sheets → Sao chép mã).</li><li>Không cần sửa dòng <code>TOKEN</code>: app tự tạo mã bí mật ở lần kết nối đầu.</li><li>Chọn hàm <code>setup</code> → Chạy → cấp quyền. Các tab GiaoDich, TaiKhoan, HangMuc, ChoNhap, TongHop, TheTinDung, UuDai, Quy, QuyGiaoDich, NoVay, CaiDat, SaoLuu sẽ được tạo.</li><li>Triển khai → Tùy chọn triển khai mới → Ứng dụng web → Thực thi dưới dạng <b>Tôi</b>, quyền truy cập <b>Bất kỳ ai</b> → sao chép URL.</li><li>Trong app: Khác → Đồng bộ Google Sheets → dán URL → Kiểm tra kết nối. Đổi máy: chạy hàm <code>resetToken</code> trong Apps Script, dán URL vào app trên máy mới, bấm Lưu rồi <b>Khôi phục từ Google Sheets</b>.</li></ol>'+
  '<h3>5. Nhờ Claude bổ sung giao dịch</h3><p>Claude ghi vào tab <b>ChoNhap</b> của Sheet. Lần đồng bộ kế tiếp, app sẽ nhập các dòng có cột Trạng thái còn trống rồi đánh dấu <code>done</code>. Tên tài khoản và hạng mục trong dòng phải khớp với tab TaiKhoan, HangMuc.</p>'+
  '<div class="scroll-x"><table><tr><th>Cột</th><th>Ý nghĩa</th></tr><tr><td>Ngày</td><td>dd/mm/yyyy, trống = hôm nay</td></tr><tr><td>Loại</td><td>Chi, Thu, Chuyển, Cho vay, Thu nợ, Đi vay, Trả nợ</td></tr><tr><td>Số tiền</td><td>số nguyên, đồng</td></tr><tr><td>Tài khoản</td><td>tên tài khoản (với Chuyển: tài khoản đi)</td></tr><tr><td>Đến tài khoản</td><td>chỉ dùng khi Chuyển</td></tr><tr><td>Đối tượng</td><td>tên người, chỉ dùng cho vay nợ</td></tr><tr><td>Hạng mục</td><td>"Cha › Con" hoặc tên con</td></tr><tr><td>Ghi chú</td><td>tùy ý</td></tr><tr><td>Hành động</td><td>thêm (mặc định), sửa, xóa</td></tr><tr><td>Mã giao dịch</td><td>cột A tab GiaoDich, chỉ cho sửa/xóa</td></tr></table></div>'+
  '<h3>5b. Bản 2.1</h3><p><b>Khoản định kỳ</b> (Khác → Khoản định kỳ): khai học phí, gói đăng ký, điện nước…; tới hạn, trang chủ hiện mục Sắp đến hạn để bấm Ghi hoặc Bỏ qua. Khoản vay có lịch trả tự nhắc. <b>Cân đối theo tháng</b> (Tài sản và nợ): tiền, nợ thẻ, nợ vay, tài sản ròng cuối mỗi tháng. <b>Dự báo dòng tiền</b>: 12 kỳ lương tới nếu chi đúng ngân sách, mốc hết nợ thẻ và quỹ khẩn cấp đạt mục tiêu. <b>Kế hoạch trả nợ</b>: trả thẻ nào trước, nên trả trước khoản vay ngay hay chờ hết phí. <b>Lịch sử MISA</b>: Khác → Xuất dữ liệu, sao lưu → Nhập lịch sử.</p>'+
  '<h3>5c. Bản 2.3</h3><p><b>Ngân sách theo hạng mục</b>: ở Khác → Ngân sách kỳ lương, bấm Thiết yếu, từng nhóm linh hoạt, Trả nợ vay hoặc Chi từ quỹ để xem từng hạng mục: đã chi kỳ này / được chi, và mức thường chi mỗi kỳ (tự tính từ 12 kỳ lương trước). Bấm một hạng mục để xem các khoản và sửa mức được chi. <b>Hạng mục chi từ quỹ</b>: sửa hạng mục → Mặc định chi từ quỹ; khi ghi chi hạng mục đó, app tự chọn quỹ. <b>Quỹ gắn tài khoản</b>: Sửa quỹ → Tài khoản giữ tiền quỹ; nạp, rút quỹ ghi kèm khoản Chuyển, chi từ tài khoản đó tự tính là chi từ quỹ, số dư lệch thì app báo. Tab ChoNhap nhận thêm Hành động <code>ngân sách</code> (Ghi chú là JSON mức ngân sách, <code>items</code> là mức theo hạng mục) và <code>hạng mục</code> (cột Hạng mục là tên, Ghi chú là JSON need, freq, group, fund, forWho, archived); hai loại này cần điền cột Ngày.</p>'+
  '<h3>5d. Bản 2.4</h3><p><b>Khoản trả một lần cho nhiều tháng</b> (internet, gói 5G, gói năm, học phí 6 tháng): Khác → Khoản định kỳ → chọn Lặp lại "Mỗi N tháng, theo ngày hết hạn", nhập hạn tới và quỹ để chi. Trang chủ nhắc trước 30 ngày (đổi được), kèm quỹ có đủ tiền không; bấm Ghi thì app chọn sẵn Chi từ quỹ, ghi xong hỏi hạn tiếp theo. Nút 📅 đưa các khoản vào Lịch iPhone (nhắc trước 30, 7, 1 ngày và đúng ngày). <b>Quỹ nạp đều</b>: Sửa quỹ → Nạp mỗi kỳ lương (hiện ở màn Chia lương) và Nạp từ thưởng Tết (màn Chia thưởng tháng 12–2 nạp phần này trước khi trả thẻ). Khoản nạp mỗi kỳ nằm ngoài các mức ngân sách, nên giảm một mức khác tương ứng (màn Ngân sách báo nếu tổng lệch lương). Quỹ có khoản định kỳ không dùng mục tiêu cố định: app tính khoản tới gần nhất, mốc thiếu đầu tiên và số cần nạp thêm ngay, trang chủ cảnh báo khi sắp tới hạn hoặc sẽ thiếu. Các màn sửa (khung trượt từ dưới lên) vuốt xuống để đóng. Màn quỹ cho thấy các khoản định kỳ cần bao nhiêu mỗi năm so với kế hoạch nạp; Dự báo dòng tiền trừ các khoản này khi đến hạn. Tab ChoNhap nhận thêm Hành động <code>định kỳ</code> (Ngày = hạn tới; sửa mà giữ hạn cũ hoặc xóa thì để trống Ngày, ghi chữ bất kỳ ở cột Mã giao dịch) và <code>quỹ</code> (cần điền cột Ngày, app bỏ qua giá trị này).</p>'+
  '<h3>5e. Bản 2.6</h3><p><b>Dự báo dòng tiền</b>: bấm Đổi giả định để nhập riêng thưởng Tết (kỳ lương tháng 12, 1 hoặc 2) và một khoản thưởng khác trong năm (tháng 3–11). Lãi thẻ tính theo lãi suất của từng thẻ; thẻ chưa khai lãi suất thì tạm tính '+CARD_APR_DEFAULT+'%/năm (khai ở Khác → Thẻ tín dụng). <b>Thứ tự chia thưởng</b> sau khi trả thẻ: quỹ có khoản định kỳ (học phí, phí năm) → quỹ khẩn cấp tới mục tiêu → các quỹ khác.</p>'+
  '<h3>5f. Bản 2.7</h3><p><b>Báo cáo</b> tách bốn ô: Thu, Chi tiêu (không gồm trả nợ vay), Trả nợ vay (gốc và lãi), Còn lại. Bấm Trả nợ vay để xem từng khoản vay; bấm Còn lại để xem phần thiếu lấy từ đâu hoặc phần dư đi đâu. Trả gốc làm nợ giảm nên Còn lại âm chưa chắc là nghèo đi: xem dòng "Nếu không tính phần gốc". Khung so với trần dùng mức ngân sách hiện nay, không tính khoản chi từ quỹ. Vuốt sang phải để xem kỳ trước, sang trái để xem kỳ sau.</p>'+
  '<h3>5g. Bản 2.8</h3><p><b>Báo cáo theo kỳ lương</b>: mở Báo cáo là thấy kỳ từ ngày nhận lương tới trước ngày lương sau, kể cả các kỳ cũ; Tháng, Năm vẫn theo lịch. Ô Còn lại của kỳ hiện tại có thêm số sau khi trả các khoản vay tới hạn trước ngày lương. Màn Ngân sách và Báo cáo dùng chung cách chia kỳ. <b>Kế hoạch trả nợ, Dự báo</b>: khi Thiết yếu đã chi từ 90% trần trở lên, app vẫn giữ lại một mức Thiết yếu tối thiểu tới ngày lương, tính từ những ngày cuối kỳ của 12 kỳ trước.</p>'+
  '<h3>5h. Bản 2.9</h3><p><b>Khi quỹ không đủ tiền</b>: phần quỹ thiếu không trừ vào Còn được tiêu linh hoạt, mà hiện riêng ngay bên dưới ở mục <b>Quỹ thiếu cần bù</b>: thiếu bao nhiêu, nạp từ đâu, ngày nào dự kiến bù đủ. Chữ đỏ là chưa có khoản nạp, nạp không đủ bù, hoặc bù xong rồi lại thiếu. <b>Quỹ không cho âm</b> (Sửa quỹ → Khi quỹ không đủ tiền; quỹ Du lịch và mua sắm lớn mặc định chọn cách này): khoản chi vượt số quỹ đang có được tách làm hai lúc lưu, quỹ trả tới 0, phần còn lại tính vào ngân sách kỳ theo nhóm của hạng mục. Hai phần vẫn là một khoản: bấm vào phần nào cũng mở cả khoản với tổng số tiền, sửa hoặc xóa là cả hai. Nạp quỹ sau đó không đổi các khoản đã tách. Trên Google Sheets khoản này là hai dòng, ghi chú có dấu [2 phần của một khoản …]; sửa qua ChoNhap thì Số tiền là tổng hai phần. Tab ChoNhap, Hành động <code>quỹ</code>, nhận thêm khóa <code>strict</code> (true/false).</p>'+
  '<h3>5i. Bản 2.9.3</h3><p>Màn <b>Ngân sách kỳ lương</b> tách Linh hoạt, Thiết yếu, Trả nợ vay thành ba khung riêng, và thêm khung <b>Quỹ trong kỳ này</b>: đã nạp, đã rút, đã chi từ quỹ. Bấm vào từng dòng để xem từng khoản. Nạp quỹ không trừ vào Linh hoạt, chỉ trừ vào Tiền khả dụng thật.</p>'+
  '<h3>5k. Bản 2.10</h3><p><b>Tổng quan</b>: bấm một dòng ngân sách để xem đã chi vào hạng mục nào, khoản nào. Số dư chỉ hiện tiền mặt, ngân hàng, thẻ tín dụng từ 500.000 trở lên; còn lại bấm Xem thêm. Ghim tối đa 4 mục của trang Khác lên đây: Khác → Chọn mục ghim. <b>Màn ghi</b>: bàn phím số có phím 000, giữ phím xóa để xóa hết; các nút ghi nhanh đã ghim nằm ngay dưới số tiền. <b>Sự kiện</b> (mở từ Báo cáo hoặc Khác): tổng chi từng chuyến đi, dịp lễ; đổi tên, gộp, và tự gắn sự kiện cho khoản mới tới một ngày. <b>Lịch sử</b> xem được theo Kỳ lương, luôn tính theo ngày ghi nên có thể lệch Báo cáo khi có khoản tính sang kỳ khác. <b>Sắp xếp</b>: mọi danh sách giao dịch có nút xếp theo Thời gian (mới nhất trước) hoặc Số tiền (lớn tới nhỏ).</p>'+
  '<h3>5l. Bản 2.10.1</h3><p><b>Kế hoạch trả nợ</b>: khung vàng không còn nhắc trả hết thẻ khi nợ thẻ chưa quá hạn. App chia nợ thẻ theo ngày tới hạn: phần tới hạn trước ngày lương chừa đủ từ tiền đang có, phần sau ngày lương để lương các kỳ đó trả và chỉ chừa phần thiếu, rồi cho biết còn nạp quỹ khẩn cấp được bao nhiêu.</p>'+
  '<h3>5m. Bản 2.10.2</h3><p><b>Kế hoạch trả nợ</b> gộp hai bảng tính tiền thành một ở đầu trang: tiền đang có trừ chi tiêu, trả vay, thẻ tới ngày lương thì còn dư hay hụt bao nhiêu. <b>Thẻ có trả góp</b>: vào thẻ → Thông số thẻ, nhập gốc mỗi kỳ và số kỳ còn lại; app tự chia từng kỳ góp vào đúng sao kê, không bắt chừa tiền cho các kỳ sau quá sớm. Số kỳ tự giảm khi qua ngày sao kê.</p>'+
  '<h3>5n. Bản 2.10.3</h3><p><b>Kế hoạch trả nợ</b>: khi bị hụt, app tính thêm phần chi tiêu anh thường quẹt thẻ, vì phần đó tới kỳ lương sau mới phải trả. Bảng tách rõ tiền mặt tới ngày lương còn hay hụt, và tính cả phần thẻ phải trả ở các kỳ sau thì thiếu bao nhiêu. Bấm dòng <b>Dời sang kỳ sau nhờ quẹt thẻ</b> để xem chi tiết. Cần ít nhất 3 kỳ lương trước để ước tính. Không tính thẻ đang quá hạn, thẻ chưa khai ngày sao kê hoặc hạn mức, và phần vượt quá 85% hạn mức.</p>'+
  '<h3>5o. Bản 2.10.4</h3><p><b>Kế hoạch trả nợ</b>: số tiền dời sang kỳ sau nhờ quẹt thẻ nay tính theo từng hạng mục: tiền còn được chi nhân với tỷ lệ hay quẹt thẻ của hạng mục đó ở tối đa 6 kỳ lương trước. Bấm dòng <b>Dời sang kỳ sau nhờ quẹt thẻ</b> để xem từng hạng mục, mở thêm để xem từng thẻ trả ngày nào.</p>'+
  '<h3>5p. Bản 2.11</h3><p><b>Dự báo dòng tiền</b>: số tiền hiện ngay trên biểu đồ; chạm hoặc kéo trên biểu đồ để xem từng kỳ, tiền lương kỳ đó đi đâu. Xem được 5 năm, 10 năm hoặc tới năm nghỉ hưu. Phần Giả định thêm tăng lương định kỳ, giá cả tăng, và các khoản chi sẽ đổi mức từ một kỳ lương (ví dụ học phí từ năm học sau). Tới kỳ đó app nhắc và sửa mức ngân sách giúp. Xem từ 5 năm trở lên thì số quy về giá hôm nay, bấm Tiền năm đó để xem số chưa quy đổi.</p>'+
  '<h3>5q. Bản 2.12</h3><p><b>Khoản chi lớn trong Dự báo</b>: ở phần Giả định, thêm các khoản như du lịch mỗi năm, đổi điện thoại 3 năm một lần, sửa nhà 5 năm một lần. Nhập số tiền theo giá hôm nay, chọn kỳ lương sẽ chi và lấy tiền từ quỹ nào; quỹ thiếu thì phần còn lại trừ vào tiền dư. Tới kỳ app nhắc: đã chi, bỏ qua lần này, hoặc dời ngày. Chỉ nhập khoản chưa có trong ngân sách hằng tháng và chưa khai ở Khoản định kỳ.</p>'+
  '<h3>5r. Bản 2.13</h3><p><b>Tổng quan</b>: phần đầu trang là một thẻ màu có vòng tròn phần trăm đã chi và số tiền mỗi ngày còn được tiêu (tiền còn lại chia đều cho các ngày còn lại). Thẻ đổi sang nền xám đậm khi đã vượt mức linh hoạt. Vạch trên các thanh là hôm nay: phần tô màu dài quá vạch nghĩa là đang chi nhanh hơn số ngày đã qua. Thiết yếu và Trả nợ vay cũng có thanh tô màu theo phần đã chi, đã trả.</p>'+
  '<h3>5s. Bản 2.14</h3><p>Màn <b>Ngân sách kỳ lương</b> cùng kiểu với Tổng quan: thẻ màu ở đầu trang, mỗi dòng có thanh tô màu và số còn lại. Bấm một dòng để xem từng hạng mục; hạng mục có mức được chi cũng có thanh riêng. Dòng màu cam là nhóm đã vượt nhưng tổng linh hoạt vẫn còn trong mức.</p>'+
  '<h3>5t. Bản 2.15</h3><p><b>Dự báo dòng tiền</b>: kỳ nào nhận lương xong vẫn thiếu tiền thì dự báo rút quỹ khẩn cấp trước, quỹ hết mới tính thành nợ thẻ có lãi. Kỳ đó ghi rõ rút bao nhiêu, và có mốc trong danh sách mốc. Bảng của từng kỳ lương xếp theo thứ tự trừ tiền: trả nợ vay, thiết yếu, linh hoạt, khoản chi lớn, nạp quỹ; cột Còn lại cho biết sau mỗi khoản còn bao nhiêu.</p>'+
  '<h3>5u. Bản 2.16</h3><p><b>Quỹ</b>: màn Nạp quỹ, Chia lương, Chia thưởng cho biết hôm nay có thể nạp bao nhiêu (đúng số Còn dư ở Kế hoạch trả nợ). Nạp hơn mức đó thì app hỏi lại, nạp hơn số tiền thật đang có thì không cho. Quỹ có khoản cần chi (Khoản định kỳ, Khoản chi lớn) hiện mức cần nạp mỗi kỳ, không trông vào thưởng chưa nhận, và phần đang thừa. Quỹ khẩn cấp nạp được cả khi còn nợ thẻ chưa tới hạn; chỉ khi có nợ thẻ quá hạn mới phải trả thẻ trước. <b>Dự báo</b>: Kỳ thiếu tiền: thôi nạp quỹ, lấy phần thừa của các quỹ, rồi quỹ khẩn cấp, hết quỹ mới thành nợ thẻ. <b>Tổng quan</b>: cảnh báo khi không đủ tiền tới ngày lương, kèm số nên chi tối đa. <b>Báo cáo</b>: khung Quỹ trong kỳ cho biết đã nạp, đã chi bao nhiêu và phần còn lại nằm trong hay ngoài quỹ.</p>'+
  '<h3>5v. Bản 2.17</h3><p><b>Ba kiểu quỹ</b> (Sửa quỹ → Kiểu quỹ). 📅 <b>Có ngày cần</b>: Tết, học phí, chuyến đi. Bấm Thêm khoản cần chi, nhập số tiền và ngày; app tính mỗi kỳ nạp bao nhiêu, báo khi thiếu hoặc thừa. 🫙 <b>Để dành dần</b>: chưa rõ ngày, đặt mức nạp và mức tối đa, app không báo thiếu. 🛟 <b>Khẩn cấp</b>: tính theo số tháng thiết yếu và trả nợ. <b>Quỹ không còn âm</b>: chi quá số quỹ có thì phần vượt tính vào ngân sách kỳ, hoặc bấm Lấy phần thiếu từ quỹ khác ngay trong màn ghi. Quỹ đang âm từ trước thì bấm Đưa về 0, tiền khả dụng không đổi. <b>Tổng quan</b> chỉ hiện quỹ có việc phải làm. <b>Chia thưởng</b> theo thứ tự: '+ALLOC_TEXT+'. <b>Khoản hoãn được</b>: trong Dự báo, tới ngày mà thiếu tiền thì khoản này dời sang kỳ sau thay vì thành nợ thẻ. Phần này thay cho cách làm ở các bản 2.6 và 2.9.</p>'+
  '<h3>5x. Bản 2.18</h3><p>Số <b>Còn được tiêu linh hoạt</b> đi theo tiền thật. Khi tiền đang có không đủ tới ngày lương, hoặc lương kỳ sau không trả hết tiền thẻ, app bớt phần thiếu vào số này và ghi rõ ngân sách còn bao nhiêu, bớt bao nhiêu, vì sao. Bớt hết phần linh hoạt mà vẫn thiếu thì app báo Thiết yếu cũng cần bớt. Có tiền dư thì số này vẫn chỉ tới mức ngân sách. Mức ngân sách, vòng tròn phần trăm và từng nhóm chi giữ nguyên.</p>'+
  '<h3>5y. Bản 2.19</h3><p><b>Dự báo dòng tiền</b>: đường chính màu xanh là khi chi đúng ngân sách, đường phụ màu xám là khi chi như các kỳ gần đây. Các mốc và bảng từng kỳ theo đường xanh. App cũng tính lại <b>mức chi thật mỗi kỳ</b> sau mỗi kỳ lương. App lấy mức ở giữa của tổng chi từng kỳ. Khoản từ 3 triệu trở lên, gấp đôi mức hay chi của hạng mục đó và ít gặp được xếp vào <b>Lâu lâu mới có</b>, không lặp lại mỗi kỳ nữa. Khoản đã có trong khoản chi lớn, khoản trả từ quỹ hoặc đang tạm dừng không bị tính hai lần. Dưới biểu đồ có ghi phần chưa tính là bao nhiêu. Vào Mức chi thật mỗi kỳ để đổi cách tính từng khoản, hoặc bật cộng khoản lâu lâu mới có vào đường xám.</p>'+
  '<h3>5aa. Bản 2.20</h3><p><b>Trả trước khoản vay</b> (Kế hoạch trả nợ) tính theo Dự báo dòng tiền. App thử trả ở từng kỳ lương và chỉ khuyên khi 24 kỳ sau đó không thiếu tiền, không phải rút thêm quỹ hay bỏ nạp quỹ. Luôn giữ lại một kỳ chi Thiết yếu và phần quỹ khẩn cấp còn thiếu. App tính cả khi giữ đúng ngân sách và khi chi như các kỳ gần đây, rồi khuyên theo số nhỏ hơn. Có nhiều khoản vay thì app so các cách dùng tiền dư. Dự báo dòng tiền không tự trừ khoản trả trước. Phần so sánh với số tiền tự nhập nằm ở mục Tính thử với số tiền khác.</p>'+
  '<h3>5z. Bản 2.19.1</h3><p>Màn từng quỹ có mục <b>Cách tính</b>: các khoản phải chi, trừ số dư, chia cho số kỳ lương ra mức cần nạp mỗi kỳ. Mục Tình trạng tách riêng số phải chi trong 12 tháng tới và khoản xa hơn. <b>Dự báo dòng tiền</b>: khung từng kỳ có thêm số dư Quỹ khác và tổng Tiền dư và các quỹ. Tiền dư không gồm tiền nằm trong quỹ.</p>'+
  '<h3>5za. Bản 2.22</h3><p>Số <b>Còn được tiêu linh hoạt</b> tính cả thưởng Tết và thưởng khác đã khai ở Dự báo dòng tiền, từ kỳ lương nhận thưởng. Dòng nhỏ ngay dưới cho biết nếu không có thưởng thì nên tiêu bao nhiêu và thiếu bao nhiêu. Thưởng không giúp được nếu tiền hết trước ngày nhận. Khi thưởng đã về và được ghi, app dùng số tiền thật.</p>'+
  '<h3>5zb. Bản 2.23</h3><p><b>Kế hoạch trả nợ</b> hiện bằng ba biểu đồ. Biểu đồ đầu cho biết từng kỳ lương phải trả thẻ và vay bao nhiêu, kỳ thiếu tiền có viền đỏ, chạm cột để xem từng khoản và bấm Ghi trả. Biểu đồ thứ hai là nợ còn lại tới khi hết, đường nét đứt là nếu không trả trước. Biểu đồ thứ ba so tiền dư dùng được với số cần để tất toán khoản vay. Các bảng trước đây nằm ở mục Chi tiết cuối trang.</p>'+
  '<h3>5zc. Bản 2.24</h3><p><b>Kế hoạch trả nợ</b>: chạm ô <b>Có để trả nợ</b> để xem từng khoản cộng trừ ra số đó. Chạm dòng Tiền dư kỳ trước để xem tiếp kỳ trước đó.</p>'+
  '<h3>5zd. Bản 2.25</h3><p><b>Dự báo dòng tiền</b>: thẻ tín dụng nay trả theo hạn từng sao kê, cùng cách tính với Kế hoạch trả nợ. Đường xanh liền là tiền dư sau khi trừ hết nợ thẻ, đường xanh chấm là tiền còn nằm trong tài khoản, gồm cả phần đã quẹt mà chưa tới hạn trả. Phần đã quẹt chưa trả không phải tiền dư. Chạm một mốc ở Các mốc sắp tới thì biểu đồ và khung kỳ lương nhảy tới đúng kỳ đó.</p><p><b>Kế hoạch trả nợ</b>: chạm một mốc thì biểu đồ nhảy tới kỳ đó. Chạm ô <b>Có để trả nợ</b> thì mở đúng kỳ đó ở Dự báo dòng tiền để xem cách tính. Các cột có thêm phần ước tính sẽ quẹt thẻ.</p><p><b>Quỹ cần xử lý</b> ở Trang chủ: số cần nạp tính như cũ, còn mức cảnh báo theo dự báo. Đỏ: dự báo không đủ tiền trước ngày chi. Cam: chỉ đủ nhờ thưởng, chỉ đủ khi giữ đúng ngân sách, hoặc đủ tiền nhưng phải nạp ngay. Đủ chắc thì không hiện. Mở quỹ để xem nên giảm còn bao nhiêu hay lùi tới ngày nào.</p><p><b>Tài sản và nợ</b>: hình nửa vòng chia phần tài sản và phần nợ theo đúng số tiền. Biểu đồ tài sản ròng ngay bên dưới, nét liền là đã qua, nét đứt là dự báo. Chạm một thời điểm thì hình nửa vòng đổi theo.</p>'+
  '<h3>5ze. Bản 2.25.1</h3><p><b>Dự báo dòng tiền</b>: cuối khung kỳ lương nay tính ra đúng số Tiền dư ghi ở đầu khung: tiền thêm vào tài khoản kỳ này, cộng tiền có từ kỳ trước, trừ phần đã quẹt thẻ mà chưa trả.</p>'+
  '<h3>5zf. Bản 2.26</h3><p><b>Dự báo dòng tiền</b>: số chính là tiền trong tài khoản, ngay dưới ghi phần để dành trả thẻ và phần còn dư thật. Trên biểu đồ, đường liền là tiền trong tài khoản, đường chấm là còn dư thật. Lời khuyên nạp quỹ, trả trước khoản vay vẫn chỉ dùng phần còn dư thật. Khung kỳ lương ghi riêng phần thẻ đã quẹt và phần ước tính sẽ quẹt; chạm số ước tính để xem cách tính.</p><p><b>Tài sản và nợ</b>: biểu đồ tài sản ròng ghi số tiền ngay trên đường, chạm điểm nào thì hiện số của điểm đó.</p><p><b>Logo ngân hàng, ví</b>: app tự nhận theo tên tài khoản. Muốn đổi logo hoặc dùng emoji thì vào Khác → Tài khoản, chọn tài khoản rồi sửa mục Logo. Thẻ, khoản vay, sổ tiết kiệm có nhãn nhỏ để phân biệt với tài khoản cùng ngân hàng.</p><p><b>Màn ghi giao dịch</b>: gọn lại để vừa một trang. Có sẵn 5 tài khoản hay dùng nhất trong 90 ngày, tính riêng cho Chi, Thu, Chuyển, Vay nợ; tài khoản khác thì chạm Khác.</p>'+
  '<h3>5zg. Bản 2.27</h3><p><b>Ghi giao dịch</b>: nút Lưu to nằm ngang ở dưới, ngay trên bàn phím số. Phím số cao hơn để vừa hết màn hình. Nút hạng mục nhanh ghi đúng tên hạng mục, tên dài thì chữ nhỏ lại.</p><p><b>Lưu kế hoạch</b> (Dự báo dòng tiền): giữ lại số của các kỳ lương tới và các giả định như hôm nay. Bản đã lưu không đổi về sau. Lưu được nhiều bản và chọn một bản để so; trên biểu đồ có thêm đường mờ của bản đó, ẩn hiện được. Mỗi kỳ lương xong, mục So với kế hoạch cho biết để dư nhiều hơn hay ít hơn, do khoản nào. Khoản chi lớn trả bằng tiền tài khoản mà app chưa nhận ra thì chạm dòng Khoản chi lớn để chọn. Các bản đã lưu có trong file sao lưu và tab CaiDat trên Google Sheet.</p><p><b>Quỹ</b>: chạm dòng Nạp mỗi kỳ lương trong từng quỹ để sửa số tiền ngay tại đó. Chia lương, Ngân sách và Dự báo đổi theo.</p>'+
  '<h3>5zh. Bản 2.28</h3><p><b>Dự báo dòng tiền</b>: ở khung Kỳ lương, dòng Nạp các quỹ ghi rõ từng quỹ nạp bao nhiêu, phần nào trích từ thưởng, quỹ nào không đủ tiền nạp. Chạm một quỹ để mở quỹ đó, bấm ‹ Dự báo để về đúng kỳ đang xem.</p>'+
  '<h3>5zi. Bản 2.29</h3><p><b>Dự báo dòng tiền</b>: đường cam trên biểu đồ là tổng các quỹ, chạm chú thích để tách thành Quỹ khẩn cấp và Các quỹ khác cộng lại. Đường này là nhiều quỹ cộng lại nên vẫn có thể trên 0 dù một quỹ bị thiếu. Dấu đỏ là kỳ mà quỹ không đủ và tiền dư của kỳ đó cũng không bù nổi. Chạm dấu đỏ để xem quỹ nào thiếu bao nhiêu, rồi chạm Cách xử lý để xem gợi ý. App chỉ gợi ý, không tự chuyển tiền giữa các quỹ.</p><p><b>Quỹ cần xử lý</b> ở Trang chủ: chạm Đã xem để ẩn một quỹ, chạm Xem lại để mở ra. Quỹ tự hiện lại khi sang kỳ lương mới, khi từ cam thành đỏ, thiếu cho khoản khác, hoặc thiếu nhiều hơn rõ rệt.</p>'+
  '<h3>5zj. Bản 2.30</h3><p><b>Lưu kế hoạch</b> ở Dự báo giữ số của mọi kỳ lương tới hết năm nghỉ hưu. Chưa nhập năm sinh, tuổi nghỉ thì giữ 10 năm. Bản lưu từ trước vẫn chỉ có 5 năm, muốn đủ thì lưu bản mới. Mở một bản để xem bản đó có số tới tháng nào.</p>'+
  '<h3>5zk. Bản 2.31</h3><p><b>So với kế hoạch</b>: chọn Từng kỳ, 1 năm, 5 năm, 10 năm hoặc Toàn bộ. Kỳ đã xong thì cộng lại rồi so với thực tế. Kỳ chưa tới thì so kế hoạch đã lưu với dự báo hiện tại, nên thấy ngay thay đổi hôm nay làm lệch bao nhiêu về sau. Kỳ đang chạy không cộng vào hai bảng, phần lệch của kỳ này nằm trong dòng Còn dư lúc bắt đầu. Từ 5 năm trở lên thì cả hai bên quy về giá hôm nay bằng cùng một mức.</p>'+
  '<h3>5zl. Bản 2.32</h3><p><b>Lịch chi tiêu</b>: ở Trang chủ, chạm Ngày 6/34 để mở lịch của kỳ lương. Màu xanh là chi linh hoạt, màu cam là chi thiết yếu, càng đậm là chi càng nhiều. Chạm một ngày để xem các khoản đã chi. Có thể xem riêng từng mục, bấm mũi tên để xem kỳ trước.</p>'+
  '<h3>5zn. Bản 2.34</h3><p><b>Quỹ có ngày cần</b>: khi sắp tới đợt chi mà còn ít kỳ lương, màn quỹ tách hai số: phần cần gom cho đợt này và mức nạp đều sau đó. <b>Chưa biết trước</b>: đặt mức ước tính mỗi kỳ cho đám cưới, thăm hỏi, chạm để sửa bất cứ lúc nào. Khi ghi khoản chi mà quỹ không đủ, app cho biết ngân sách kỳ còn đủ không và nên lấy phần thiếu từ quỹ nào.</p>'+
  '<h3>5zo. Bản 2.35</h3><p><b>So với kế hoạch</b> tính theo tổng tiền còn lại, gồm cả tiền trong các quỹ. Trước đây chỉ tính phần ngoài quỹ, nên chi thêm một khoản mà app bù bằng cách nạp quỹ ít đi thì vẫn báo sát kế hoạch. Dưới số tổng có ghi tiền đang nằm ngoài quỹ, trong quỹ khẩn cấp hay các quỹ khác.</p>'+
  '<h3>5zp. Bản 2.36</h3><p><b>Chia lương, Chia thưởng</b> điền sẵn theo cách tính của Dự báo, dùng số tiền thật đang có. Khoản tới hạn trong kỳ mà quỹ chưa đủ thì điền cả phần Dự báo định lấy thẳng từ lương. Phần thưởng chưa nhận thì chưa tính, chờ tới khi ghi thưởng. Quỹ nào đã nạp trong kỳ thì chỉ điền phần còn thiếu.</p>'+
  '<h3>5zq. Bản 2.37</h3><p><b>Ghi giao dịch</b>: có thêm một hàng 3 hạng mục hay dùng nhất trong 3 tháng gần đây, ngoài các nút đã ghim. Bàn phím số thấp hơn, phím 0 ở góc trái, 000 ở giữa. <b>Vợ</b> gộp chung vào Còn lại, cả mức ngân sách lẫn số đã chi; chạm Còn lại ở Trang chủ rồi chạm Vợ để xem riêng. Tài khoản vàng có hình thỏi vàng.</p>'+
  '<h3>5zr. Bản 2.38</h3><p><b>Dự báo dòng tiền</b>: khung từ nay tới ngày lương có thêm chỗ bấm Xem cách tính dưới dòng Tiền các tài khoản, ngoài quỹ, ghi số dư từng tài khoản và tiền trong từng quỹ. Cách tính ước tính quẹt thẻ ghi rõ đang tính trên bao nhiêu tiền dự tính còn chi. <b>Trang chủ</b>: thanh Thiết yếu có vạch hôm nay; dòng Trả nợ vay đã ẩn, xem ở Khác → Ngân sách kỳ lương.</p>'+
  '<h3>5zs. Bản 2.39</h3><p><b>Lương hưu</b> (Khác → Lương hưu, hoặc Dự báo → Nghỉ hưu): nhập tháng sinh, tuổi định nghỉ làm và quá trình đóng bảo hiểm xã hội trong VssID (dán được cả quá trình một lần), app ước tính lương hưu theo giá hôm nay, kèm khoảng thấp đến cao, và số tiền cần để dành mỗi tháng. Thêm được vợ hoặc chồng. Lương nhập theo mức gross có đóng bảo hiểm, cao hơn mức tối đa thì app tự tính theo mức tối đa của từng năm. Chỉ tính cho lương doanh nghiệp. <b>Dự báo dòng tiền</b>: khai xong thì có nút Tới 85, tính tiếp sau khi nghỉ làm, gồm cả lương hưu.</p>'+
  '<h3>5zv. Bản 2.44</h3><p><b>Dự báo</b>: khoản đã trả sớm không bị trừ lần nữa khi có thưởng. Một người nghỉ hưu thì lương người còn đi làm vẫn tăng. Xem theo giá hôm nay thì khoản bị hoãn cũng tính theo giá hôm nay.</p><p><b>Chia thưởng</b>: trả hết thẻ quá hạn rồi, phần còn lại vẫn chia cho quỹ khẩn cấp. <b>Quỹ thừa tiền</b>: app chỉ báo phần rút ra mà không phải nạp bù. <b>Lương hưu</b>: tách riêng lúc mọi người đều nhận lương hưu và lúc lương hưu đủ chi.</p>'+
  '<h3>5zw. Bản 2.45</h3><p><b>Trang chủ</b> chỉ mở việc gấp nhất, các việc còn lại gom vào một dòng, chạm Xem để mở. App không bảo bớt nhiều hơn số Thiết yếu còn lại, và nói rõ từ nay không chi gì thì còn thiếu bao nhiêu. <b>Thẻ tín dụng</b>: có tổng nợ và số phải trả kỳ này; mọi nơi ghi cả ngày nên trả và hạn ngân hàng. <b>Dự báo</b>: phần trả nợ vay và thẻ nằm riêng, chạm mới mở. <b>Báo cáo</b>: Còn lại đổi tên thành Chênh lệch thu chi. Màn <b>Khác</b> xếp lại nhóm; chữ xám đậm hơn, nút nhỏ to hơn; chữ giải thích dài thì chạm Xem thêm để đọc hết.</p>'+
  '<h3>5zx. Bản 2.46</h3><p>Cách dùng và các con số không có gì thay đổi. Bên trong app, phần tính toán được để riêng khỏi phần màn hình, để các lần sửa sau ít lỗi hơn.</p>'+
  '<h3>5zy. Bản 2.47</h3><p>Màn <b>Chi khi nghỉ hưu</b> (mở từ Lương hưu hoặc Dự báo) cho chỉnh từng khoản từ lúc cả nhà đã nghỉ làm: bỏ hẳn, đổi số tiền, hoặc đổi mấy năm một lần. Ví dụ bỏ mua điện thoại, bớt du lịch. App tính lại số tiền chi mỗi tháng, tiền cần để dành và Dự báo. Các khoản đang khai không bị đổi, trước lúc nghỉ vẫn chi như cũ.</p>'+
  '<h3>5zz. Bản 2.48</h3><p>Trong màn <b>Chi khi nghỉ hưu</b>, chạm vào Thiết yếu hoặc Linh hoạt để chỉnh từng hạng mục bên trong, như ăn uống, xăng xe, cà phê: giữ, bỏ, hoặc nhập số khác. Mức ban đầu lấy ở Ngân sách, hạng mục chưa đặt mức thì lấy số thường chi. Vẫn nhập được một tổng cho cả nhóm.</p><p>Màn ghi giao dịch không còn nút Thiết yếu, Linh hoạt: nhóm luôn theo hạng mục nên thống kê không bị lệch. Thay vào đó là nút <b>Không thường xuyên</b>, tự sáng nếu hạng mục được đặt như vậy. Dự báo không coi khoản có dấu này là chi mỗi kỳ; muốn cộng số trung bình của chúng thì bật ở <b>Mức chi thật mỗi kỳ</b>. Khoản cũ từng đổi nhóm có danh sách để xem lại trong <b>Khác, Hạng mục</b>.</p>'+
  '<h3>5zz1. Bản 2.49</h3><p><b>Thu được nợ giữa kỳ</b>: ghi Thu nợ sau khi đã chia lương thì Trang chủ cho biết có thể nạp thêm bao nhiêu vào quỹ. Bấm Nạp quỹ để xem số chia sẵn cho từng quỹ, sửa được trước khi lưu. App tính như Chia lương: chừa đủ tiền chi tới ngày lương, trả vay, trả hết thẻ, rồi mới tới quỹ. Chưa đủ thì app ghi còn thiếu bao nhiêu và khuyên giữ lại. App không tự chuyển tiền. Khoản thu khác không phải thu nợ thì chưa được nhắc.</p>'+
  '<h3>5zz2. Bản 2.49.1</h3><p><b>Nút ghi nhanh</b>: ghim tối đa 6 hạng mục, xếp hai hàng nên thấy hết, không phải kéo ngang. Ghim chưa đủ 6 thì các ô còn lại là mục hay dùng.</p>'+
  '<h3>5zz3. Bản 2.50</h3><p><b>Biểu tượng</b>: khi sửa hạng mục hoặc nút ghi nhanh, app gợi ý sẵn 5 emoji hợp với tên, chạm là chọn. Bấm <b>Tất cả</b> để xem đủ danh sách theo nhóm. Vẫn gõ được emoji khác từ bàn phím.</p>'+
  '<h3>5zu. Bản 2.42</h3><p><b>Sao lưu và khôi phục an toàn hơn</b>: file được kiểm tra hết trước khi thay dữ liệu, hỏng chỗ nào thì dữ liệu cũ vẫn còn nguyên, và khôi phục nhầm thì bấm Hoàn tác ở màn Xuất dữ liệu. Quá 30 ngày chưa sao lưu thì Trang chủ nhắc.</p><p><b>Khoản ghi ngày sau</b> chưa tính vào số dư, quỹ và tài sản hôm nay, tới ngày mới tính. Dự báo và kế hoạch trả thẻ vẫn trừ trước.</p><p><b>Đối chiếu</b> có ô đánh dấu thẻ đang dư tiền hoặc tài khoản đang âm. <b>Mạng yếu</b>: app chờ tối đa 3 giây rồi mở bản đã lưu.</p>'+
  '<h3>5zt. Bản 2.40</h3><p><b>Lịch chi tiêu</b>: nửa trên mỗi ô luôn là Linh hoạt, nửa dưới luôn là Thiết yếu, không chi thì ghi dấu –. Mỗi mục có thanh tiến độ: vạch xanh là mức nếu chi đều, bên phải ghi đang nhanh hơn hay chậm hơn và mỗi ngày còn lại nên chi bao nhiêu. Với Thiết yếu, khoản từ 15% mức của kỳ trở lên (như học phí) để riêng khi so nhanh chậm. Cột Tuần ghi đã chi bao nhiêu phần trăm mức cả kỳ; tuần này ghi số còn lại nên chi từ giờ tới hết tuần, tuần chưa tới ghi số tiền nên chi. Chạm vào ô tuần để xem chi tiết.</p>'+
  '<h3>6. Sao lưu</h3><p>Dữ liệu chỉ nằm trên điện thoại. Mỗi tuần nên tạo bản sao lưu (.json) ở mục Xuất dữ liệu, hoặc bật tự đồng bộ Google Sheets.</p>'+
  '</div>';
}

/* ---------- Sự kiện (2.10) ----------
   Sự kiện là chữ ghi trên giao dịch (t.event); hai tên chỉ khác dấu hoặc chữ hoa tính là một. Tính trọn sự kiện, không cắt theo kỳ.
   Chi = phần của mình; phần trả hộ khi chia tiền nằm ở các khoản Cho vay đi kèm. */
function evAutoLine(){var a=E&&!E.id?evAuto():null;return a&&stripVN(E.event)===stripVN(a.name)?'<div class="bp-note" id="e-event-note">Đang tự gắn tới '+fmtDM(a.to)+'. Khoản này không liên quan thì bấm ✕.</div>':'';}
function homeEvAuto(){var a=evAuto();return a?'<button class="notice" data-act="more" data-sub="events">🏷️ Đang tự gắn sự kiện '+esc(a.name)+' tới hết '+fmtDM(a.to)+'</button>':'';}
function evRow(e){return '<button class="row" data-act="ev-open" data-name="'+esc(e.name)+'"><span class="row-ic">🏷️</span><span class="row-main"><span class="tx-title">'+esc(e.name)+'</span><small>'+evDates(e)+' · '+e.n+' khoản</small></span><span class="tx-amt">'+grp(e.spend)+'</span><span class="chev">›</span></button>';}
function repEvents(){var l=evList();if(!l.length)return '';return '<h2>Sự kiện</h2><div class="card">'+l.slice(0,3).map(evRow).join('')+'<button class="row more-row" data-act="more" data-sub="events">Xem tất cả '+l.length+' sự kiện</button></div><p class="hint">Số tiền tính trọn sự kiện, không theo kỳ đang xem.</p>';}
function subEvents(){
 var l=evList(),a=evAuto();
 return subHeader('Sự kiện')+(a?'<div class="card ev-on"><div><b>Đang tự gắn: '+esc(a.name)+'</b><small>Khoản chi, thu mới được điền sẵn sự kiện này tới hết '+fmtD(a.to)+'.</small></div><div class="btnrow"><button class="btn sm" data-act="ev-auto" data-name="'+esc(a.name)+'">Sửa</button><button class="btn sm" data-act="ev-auto-off">Tắt</button></div></div>'
   :'<div class="card ev-on"><div><b>Tự gắn sự kiện</b><small>Đi chơi, về quê, dịp Tết: bật lên thì khoản chi, thu mới được điền sẵn sự kiện, tới ngày kết thúc tự tắt.</small></div><div class="btnrow"><button class="btn sm primary" data-act="ev-auto">Bật tự gắn</button></div></div>')+
  '<h2>Danh sách'+(l.length?' ('+l.length+')':'')+'</h2>'+(l.length?'<div class="card">'+l.map(evRow).join('')+'</div>':'<p class="empty">Chưa có sự kiện nào.<br>Khi ghi giao dịch, điền ô Sự kiện (ví dụ Đà Lạt 2027) thì sự kiện hiện ở đây.</p>');
}
function subEvent(){
 var e=evGet(UI.evKey);var hd=function(t){return UI.evBack==='events'?subHeader(t,'Sự kiện','events'):UI.evBack?subHeader(t,'Quay lại',UI.evBack):subHeader(t);};
 if(!e)return hd('Sự kiện')+'<p class="empty">Sự kiện này không còn giao dịch nào.</p>';
 var tx=liveTx().filter(function(t){return stripVN(t.event)===e.key;});var ps=groupByParent(tx.filter(function(t){return t.type==='expense';}));var list;TXROW_NOEV=true;try{list=txList(tx,'event');}finally{TXROW_NOEV=false;}
 return hd(esc(e.name))+'<div class="hero"><div class="hero-label">Tổng chi'+(e.lend?' (phần của anh)':'')+'</div><div class="hero-amt">'+fmtMoney(e.spend)+'</div><div class="hero-sub"><span>'+evDates(e)+'</span><span>'+e.n+' khoản</span></div>'+
   (e.lend?'<div class="hero-sub"><span>Đã trả hộ người khác '+grp(e.lend)+'</span></div>':'')+(e.inc?'<div class="hero-sub"><span>Thu <b class="inc">'+grp(e.inc)+'</b></span><span>Chi trừ thu <b>'+sgrp(e.spend-e.inc)+'</b></span></div>':'')+'</div>'+
  '<div class="btnrow"><button class="btn sm" data-act="ev-rename">Đổi tên</button>'+(evList().length>1?'<button class="btn sm" data-act="ev-merge">Gộp</button>':'')+'<button class="btn sm" data-act="ev-auto" data-name="'+esc(e.name)+'">Tự gắn</button></div>'+
  (ps.length?'<h2>Theo hạng mục</h2><div class="card">'+ps.map(function(p){return '<div class="kv"><span>'+esc((p.icon?p.icon+' ':'')+p.name)+(p.children.length>1||p.children[0].key!=='self'?'<br><small>'+p.children.map(function(c){return esc(noParen(c.name))+(p.children.length>1?' '+grp(c.total):'');}).join(' · ')+'</small>':'')+'</span><b>'+grp(p.total)+' <small>('+Math.round(p.total/(e.spend||1)*100)+'%)</small></b></div>';}).join('')+'</div>':'')+
  '<h2>Từng khoản</h2>'+list;
}
/* Đổi tên sự kiện trên mọi giao dịch của nó; tên mới trùng sự kiện khác thì thành gộp */
function evRewrite(e,name){
 var now=nowIso(),l=liveTx().filter(function(t){return stripVN(t.event)===e.key;});var k2=stripVN(name);
 if(k2!==e.key)l=l.concat(liveTx().filter(function(t){return t.event&&stripVN(t.event)===k2&&t.event!==name;})); /* bên nhận cũng về đúng một cách viết */
 var undo=memSnap(l);l.forEach(function(t){t.event=name;t.updatedAt=now;t.synced=0;});
 var a=S.settings.evAuto,na=a&&stripVN(a.name)===e.key?{name:name,to:a.to}:null; /* đang tự gắn sự kiện này: đổi tên cùng một lần ghi, hỏng thì không phần nào đổi */
 var w={transactions:l};if(na)w.settings=[{key:'evAuto',value:na}];
 return DBX.multiPut(w).then(function(){if(na)S.settings.evAuto=na;UI.evKey=k2;scheduleAutoSync();},function(err){undo();throw err;});
}
function evDone(msg){return function(){toast(msg);render();window.scrollTo(0,0);};}
function evFail(err){toast('Không lưu được: '+(err&&err.message||err),true);}
function evMergeAsk(e,o){return confirmBox('Gộp vào "'+esc(o.name)+'"?',e.n+' khoản của "'+esc(e.name)+'" sẽ chuyển sang "'+esc(o.name)+'". Gộp rồi thì không tách lại tự động được.','Gộp').then(function(ok){if(!ok)return false;return evRewrite(e,o.name).then(evDone('Đã gộp vào '+o.name),evFail);});}
function evRenameForm(e){openForm({title:'Đổi tên sự kiện',text:'Tên mới áp dụng cho cả '+e.n+' khoản.',fields:[{key:'name',label:'Tên sự kiện',value:e.name,autofocus:true}],onSave:function(v){
 if(!v.name)return toast('Nhập tên sự kiện',true),false;if(v.name===e.name)return;var o=stripVN(v.name)!==e.key?evGet(stripVN(v.name)):null;if(o)return evMergeAsk(e,o);
 return evRewrite(e,v.name).then(evDone('Đã đổi tên'),function(err){evFail(err);return false;});}});}
function evMergePick(e){pickList('Gộp "'+esc(e.name)+'" vào',[{items:evList().filter(function(x){return x.key!==e.key;}).map(function(x){return {v:x.key,icon:'🏷️',label:x.name,sub:evDates(x)+' · '+x.n+' khoản'};})}],function(k){var o=evGet(k);if(o)evMergeAsk(e,o);});}
function evAutoForm(name){
 var a=evAuto(),l=evList();if(name&&!l.some(function(x){return x.name===name;}))l.unshift({name:name});
 openForm({title:'Tự gắn sự kiện',text:'Khoản chi, thu mới được điền sẵn sự kiện này. Khoản nào không liên quan thì bấm ✕ khi ghi.',saveLabel:'Bật',fields:(l.length?[{key:'pick',label:'Sự kiện',type:'select',value:name||'',options:[['','(sự kiện mới, gõ tên bên dưới)']].concat(l.map(function(x){return [x.name,x.name];}))}]:[]).concat([{key:'name',label:l.length?'Tên sự kiện mới':'Tên sự kiện',value:'',placeholder:'Ví dụ Đà Lạt 2027'},{key:'to',label:'Tự tắt sau ngày',type:'date',value:a&&a.name===name?a.to:addDays(todayStr(),3)}]),
  onSave:function(v){var n=v.name||v.pick;if(!n)return toast('Chọn hoặc nhập tên sự kiện',true),false;if(!validYMD(v.to)||v.to<todayStr())return toast('Ngày kết thúc phải từ hôm nay trở đi',true),false;
   var o=evGet(stripVN(n));return setSetting('evAuto',{name:o?o.name:n,to:v.to}).then(function(){toast('Đã bật, tự tắt sau ngày '+fmtDM(v.to));render();});}});
}

/* ---------- Thẻ tín dụng ---------- */
/* Hai dòng ngày trong màn một thẻ */
function dueRows(due,cls,note){var td=todayStr(),by=payByDate(due);return '<div class="kv"><span>'+(by===td?'Nên trả':'Nên trả chậm nhất')+'</span><b'+(cls||'')+'>'+(due<td?'Ngay hôm nay':by===td?'Hôm nay':fmtD(by))+'</b></div>'+'<div class="kv"><span>Hạn ngân hàng</span><b'+(cls||'')+'>'+fmtD(due)+(note?' · '+note:'')+'</b></div>';}
function openIcs(ics,name){
 var blob=new Blob([ics],{type:'text/calendar'});
 if(inArt())return deliver(blob,name);
 var a=document.createElement('a');a.href='data:text/calendar;charset=utf-8,'+encodeURIComponent(ics);a.target='_blank';a.rel='noopener';document.body.appendChild(a);a.click();setTimeout(function(){a.remove();},1000);
 toast('Chọn "Thêm tất cả" để đưa vào Lịch');
}

/* ---------- Màn hình Thẻ tín dụng ---------- */
function cardRow(a){
 if(!cardReady(a))return '<button class="row" data-act="card-form" data-id="'+a.id+'"><span class="row-ic">'+accIco(a)+'</span><span class="row-main"><span class="tx-title">'+esc(a.name)+'</span><small>Chưa khai ngày sao kê, ngày đến hạn. Chạm để khai.</small></span><span class="chev">›</span></button>';
 var st=cardStatus(a),f=freeDays(a.card,todayStr()),g=generalRate(a);
 var pay=st.none?'Kỳ sao kê đầu tiên: '+fmtDM(st.stmt):st.left>0?'Kỳ này phải trả '+grp(st.left)+', '+dueTxt(st.due):'Đã trả đủ kỳ sao kê '+fmtDM(st.stmt),debt=cardDebtNow(a);
 return '<button class="row" data-act="card-open" data-id="'+a.id+'"><span class="row-ic">'+accIco(a)+'</span><span class="row-main"><span class="tx-title">'+esc(a.name)+'</span><small'+(st.left>0&&st.daysLeft<5?' class="exp"':'')+'>'+pay+'</small><small>Quẹt hôm nay: miễn lãi '+f.days+' ngày'+(g.rate?' · hoàn '+pct(g.eff)+(g.eff<g.rate?' (đã hết trần)':''):'')+'</small></span><span class="tx-amt'+(debt>0?' exp':'')+'"><small>Đang nợ</small>'+grp(debt)+'</span><span class="chev">›</span></button>';
}
function subCards(){
 var all=cards(true);var act=all.filter(function(a){return !a.archived;}),hid=all.filter(function(a){return a.archived;});
 var b=bestCards();
 var best=b.list.length?'<h2>Nên dùng hôm nay</h2><div class="card">'+
  '<div class="kv"><span>Miễn lãi lâu nhất</span><b>'+(b.free?esc(b.free.a.name)+' · '+b.free.f.days+' ngày':'—')+'</b></div>'+
  '<div class="kv"><span>Hoàn cao nhất (mọi chi tiêu)</span><b>'+(b.cb?esc(b.cb.a.name)+' · '+pct(b.cb.g.eff):'—')+'</b></div></div>'+
  '<p class="hint">Hai số xem riêng. Khi ghi một khoản chi, chọn tài khoản sẽ thấy tiền hoàn ước tính theo đúng hạng mục và số tiền.</p>':'';
 var np=act.filter(function(a){return a.card&&(a.card.rules||[]).some(function(r){return r.needsPick;});});
 return subHeader('Thẻ tín dụng')+(np.length?'<div class="notice">Quy tắc hoàn tiền của '+np.map(function(a){return esc(a.name);}).join(', ')+' còn gắn hạng mục cũ: mở thẻ, sửa quy tắc để chọn hạng mục mới.</div>':'')+
  (all.length?(function(T){return '<div class="kpi two"><div><small>Tổng nợ thẻ</small><b class="'+(T.debt>0?'exp':'')+'">'+grp(T.debt)+'</b></div><div><small>Phải trả kỳ này</small><b class="'+(T.due>0?'exp':'')+'">'+grp(T.due)+'</b></div></div>'+(T.next?'<p class="hint cdue">'+(T.next.s.left<T.due?'Gần nhất là '+theNm(T.next.a)+': '+dueTxt(T.next.s.due):capS(dueTxt(T.next.s.due)))+(T.debt-T.due>=1e3?'. Còn '+grp(T.debt-T.due)+' chưa tới hạn':'')+'.</p>':'');})(cardTotals()):'')+best+
  '<h2>Thẻ đang dùng</h2>'+(act.length?'<div class="card">'+act.map(cardRow).join('')+'</div>':'<p class="empty">Chưa có thẻ tín dụng nào.</p>')+
  '<button class="btn" data-act="card-form" data-id="">+ Thêm thẻ</button>'+
  (b.list.length?'<button class="btn" data-act="cal-all">📅 Đưa lịch nhắc hạn trả của mọi thẻ vào Lịch</button>':'')+
  (hid.length?'<h2>Thẻ đã ẩn</h2><div class="card">'+hid.map(cardRow).join('')+'</div>':'')+
  '<p class="hint">Trả thẻ = ghi Chuyển từ tài khoản ngân hàng sang thẻ. Tiền hoàn thực nhận ghi là khoản Thu, hạng mục "Hoàn tiền thẻ", vào chính thẻ đó. Số ngày miễn lãi giả định khoản quẹt đúng ngày sao kê tính vào kỳ đó và mỗi kỳ trả hết dư nợ sao kê.</p>';
}
function subCard(){
 var a=accById(UI.cardId);if(!a)return subHeader('Thẻ','Thẻ tín dụng','cards')+'<p class="empty">Không tìm thấy thẻ.</p>';
 if(!cardReady(a))return subHeader(esc(a.name),'Thẻ tín dụng','cards')+'<p class="empty">Thẻ chưa khai thông số.</p><button class="btn primary" data-act="card-form" data-id="'+a.id+'">Khai thông số thẻ</button>';
 var c=a.card,t=todayStr(),st=cardStatus(a),f=freeDays(c,t),debt=cardDebtNow(a);
 var p=cbPeriod(c,t),sim=cashbackSim(a,p.from,p.to),fee=feeStatus(a),hist=cbHistory(a,6);
 var h='';
 h+='<div class="kpi two"><div><small>Dư nợ hiện tại</small><b class="exp">'+grp(debt)+'</b></div><div><small>Hạn mức còn lại</small><b>'+(c.limit>0?grp(Math.max(0,c.limit-debt)):'—')+'</b></div></div>';
 if(st.none)h+='<h2>Kỳ sao kê</h2><div class="card"><div class="kv"><span>Kỳ sao kê đầu tiên</span><b>'+fmtD(st.stmt)+'</b></div>'+dueRows(st.due)+'</div><p class="hint">App theo dõi hạn trả từ ngày '+fmtD(c.since)+' (sửa ở Thông số thẻ, hoặc nhập số sao kê của kỳ trước).</p><div class="btnrow"><button class="btn" data-act="card-pay" data-id="'+a.id+'" data-amt="0">Trả thẻ</button><button class="btn" data-act="card-stmt" data-id="'+a.id+'">Nhập số sao kê</button></div>';
 else h+='<h2>Kỳ sao kê '+fmtD(st.stmt)+'</h2><div class="card">'+
  (st.left>0?dueRows(st.due,st.daysLeft<5?' class="exp"':'',daysText(st.daysLeft)):'<div class="kv"><span>Hạn ngân hàng</span><b>'+fmtD(st.due)+' · xong</b></div>')+
  '<div class="kv"><span>Dư nợ sao kê'+(st.actual?' (theo sao kê ngân hàng)':' (app tự tính)')+'</span><b>'+grp(st.owed)+'</b></div>'+(st.min?'<div class="kv"><span>Thanh toán tối thiểu</span><b>'+grp(st.min)+'</b></div>':'')+'<div class="kv"><span>Đã trả, ghi có</span><b class="inc">'+grp(st.paid)+'</b></div>'+
  '<div class="kv"><span>Còn phải trả</span><b'+(st.left>0?' class="exp"':'')+'>'+grp(st.left)+'</b></div></div>'+
  (st.left>0&&st.daysLeft<0?'<div class="notice">Quá hạn: phần chưa trả đã bị tính lãi'+(st.minLeft>0?', còn thiếu tối thiểu '+grp(st.minLeft)+' (phí chậm trả, nợ xấu)':'')+'. Trả sớm để bớt lãi.</div>':'')+
  (st.actual?'':'<p class="hint">Số app tự tính '+(instStmts(c).length?'đã bỏ gốc trả góp chưa tới kỳ, nhưng còn':'gồm cả gốc trả góp chưa lên sao kê (khai ở Thông số thẻ để app tách ra) và')+' khoản quẹt sát ngày sao kê mà ngân hàng ghi sang kỳ sau, nên có thể khác sao kê thật. Bấm "Nhập số sao kê" để dùng số của ngân hàng.</p>')+
  '<div class="btnrow"><button class="btn'+(st.left>0?' primary':'')+'" data-act="card-pay" data-id="'+a.id+'" data-amt="'+st.left+'">Trả thẻ</button>'+(st.left>0&&st.daysLeft>=0?'<button class="btn" data-act="cal-period" data-id="'+a.id+'">📅 Nhắc kỳ này</button>':'')+'<button class="btn" data-act="card-stmt" data-id="'+a.id+'">Nhập số sao kê</button></div>';
 var ins=instLeft(a);if(ins.length)h+='<h2>Trả góp</h2><div class="card"><div class="kv"><span>Gốc mỗi kỳ</span><b>'+grp(c.instPer)+'</b></div><div class="kv"><span>Còn '+ins.length+' kỳ, từ sao kê '+fmtDM(ins[0])+' tới '+fmtD(ins[ins.length-1])+'</span><b>'+grp(c.instPer*ins.length)+'</b></div></div>';
 h+='<h2>Nếu quẹt hôm nay</h2><div class="card"><div class="kv"><span>Miễn lãi</span><b>'+f.days+' ngày</b></div><div class="kv"><span>Vào sao kê</span><b>'+fmtD(f.stmt)+'</b></div>'+dueRows(f.due)+'</div>';
 h+='<h2>Hoàn tiền '+esc(p.label.toLowerCase())+'</h2><div class="card"><div class="kv"><span>Đã chi bằng thẻ</span><b>'+grp(sim.spend)+'</b></div><div class="kv"><span>Hoàn ước tính</span><b class="inc">'+grp(sim.est)+'</b></div>'+
  (sim.capLeft!==null?'<div class="kv"><span>Trần cả thẻ còn lại</span><b>'+grp(sim.capLeft)+'</b></div>':'')+
  (c.cbMin>0?'<div class="kv"><span>Chi tối thiểu '+grp(c.cbMin)+'</span><b class="'+(sim.minOk?'inc':'exp')+'">'+(sim.minOk?'Đã đạt':'Cần thêm '+grp(sim.needMore))+'</b></div>':'')+'</div>';
 h+='<h2>Quy tắc hoàn tiền</h2><div class="card">'+((c.rules||[]).length?c.rules.map(function(r){var used=Math.round(sim.usedRule[r.id]||0);return '<button class="row" data-act="rule-edit" data-id="'+r.id+'"><span class="row-main"><span class="tx-title">'+esc(ruleScopeLabel(r))+'</span><small>Hoàn '+pct(r.rate)+(r.cap>0?' · trần '+grp(r.cap)+'/kỳ · đã dùng '+grp(used):' · không trần')+'</small></span><span class="chev">›</span></button>';}).join(''):'<p class="empty" style="padding:16px">Chưa có quy tắc nào.</p>')+'</div>'+
  '<button class="btn" data-act="rule-add" data-id="'+a.id+'">+ Thêm quy tắc</button><p class="hint">Mỗi quy tắc áp cho mọi chi tiêu, một hạng mục cha hoặc một hạng mục con. Khoản chi dùng quy tắc khớp sát nhất (con, rồi cha, rồi mọi chi tiêu). Thẻ thưởng điểm: quy điểm ra % tương đương. Điều kiện phức tạp hơn ghi ở ghi chú thẻ.</p>';
 if(fee){var pc2=Math.min(100,Math.round(fee.spent/fee.min*100));
  h+='<h2>Phí thường niên</h2><div class="card"><div class="kv"><span>Năm thẻ</span><b>'+fmtD(fee.from)+' – '+fmtD(fee.to)+'</b></div>'+(c.annualFee>0?'<div class="kv"><span>Phí</span><b>'+grp(c.annualFee)+'</b></div>':'')+
   '<div style="padding:10px 14px"><div style="display:flex;justify-content:space-between;font-size:14px"><span>Đã chi '+grp(fee.spent)+'</span><span style="color:var(--ink2)">/ '+grp(fee.min)+'</span></div><div class="meter"><i style="width:'+pc2+'%;'+(fee.warn?'background:var(--exp)':'')+'"></i></div>'+
   '<p class="hint" style="margin-top:8px'+(fee.warn?';color:var(--exp-text)':'')+'">'+(fee.need>0?'Cần chi thêm '+grp(fee.need)+' trong '+fee.daysLeft+' ngày còn lại để được miễn phí.':'Đã đủ mức chi để miễn phí năm thẻ này.')+'</p></div></div>';}
 else if(c.annualFee>0)h+='<h2>Phí thường niên</h2><p class="hint">Phí '+grp(c.annualFee)+'. Khai ngày phát hành và mức chi tối thiểu để theo dõi miễn phí.</p>';
 var te=0,tg=0;hist.forEach(function(x){te+=x.est;tg+=x.got;});
 h+='<h2>Hoàn ước tính và thực nhận</h2><div class="card scroll-x"><table class="tbl"><tr><th>Kỳ</th><th>Ước tính</th><th>Thực nhận</th></tr>'+hist.map(function(x){var note=x.cur?(x.minOk?'đang diễn ra':'nếu đạt mức chi'):(!x.minOk&&x.spend>0?'chưa đạt mức chi':'');return '<tr><td>'+esc(x.label)+'</td><td>'+(x.spend||x.est?grp(x.est):'—')+(note?'<small>'+note+'</small>':'')+'</td><td>'+(x.got?grp(x.got):'—')+'</td></tr>';}).join('')+'<tr><th>Cộng '+hist.length+' kỳ</th><th>'+grp(te)+'</th><th>'+grp(tg)+'</th></tr></table></div><p class="hint">Thực nhận là các khoản Thu hạng mục "Hoàn tiền thẻ" ghi vào thẻ này trong kỳ. Ngân hàng thường trả chậm một kỳ, nên so tổng nhiều kỳ.</p>';
 if(c.note)h+='<h2>Ghi chú</h2><div class="card"><p class="prose" style="padding:12px 14px;white-space:pre-wrap">'+esc(c.note)+'</p></div>';
 h+='<div class="btnrow"><button class="btn" data-act="card-form" data-id="'+a.id+'">Sửa thông số thẻ</button><button class="btn" data-act="acc-edit" data-id="'+a.id+'">Ẩn / xóa thẻ</button></div>';
 return subHeader(esc(a.name),'Thẻ tín dụng','cards')+h;
}
function homeCardBlock(){
 var rc=readyCards();if(!rc.length)return '';
 var al=dueAlerts()[0],b=bestCards();
 var T=cardTotals(),top='<button class="row" data-act="more" data-sub="cards"><span class="row-ic">💳</span><span class="row-main"><span>Tổng nợ thẻ</span>'+(al?'<small'+(al.s.daysLeft<5?' class="exp"':'')+'>Kỳ này phải trả '+grp(T.due)+'. '+esc(al.a.name)+': '+dueTxt(al.s.due)+'</small>':'<small>Không có kỳ sao kê nào cần trả</small>')+'</span><span class="tx-amt'+(T.debt>0?' exp':'')+'">'+grp(T.debt)+'</span><span class="chev">›</span></button>';
 var best='<button class="row" data-act="more" data-sub="cards"><span class="row-ic">⭐</span><span class="row-main"><span>Nên dùng hôm nay</span><small>Miễn lãi lâu nhất: '+(b.free?esc(b.free.a.name)+' '+b.free.f.days+' ngày':'—')+'</small><small>Hoàn cao nhất: '+(b.cb?esc(b.cb.a.name)+' '+pct(b.cb.g.eff):'—')+'</small></span><span class="chev">›</span></button>';
 return '<h2>Thẻ tín dụng</h2><div class="card">'+top+best+'</div>';
}
function dueNote(x){return '<button class="notice" data-act="card-open" data-id="'+x.a.id+'">⚠️ <span>'+capS(theNm(x.a))+' '+dueTxt(x.s.due)+': còn '+grp(x.s.left)+'</span></button>';}
function homeDueNotice(){return dueSoon().map(dueNote).join('');}
/* Gợi ý khi ghi chi */
function entryCbHtml(){ /* 2.26: một dòng nhỏ dưới hàng tài khoản khi đang chọn thẻ tín dụng */
 var a=E&&accById(E.accountId);if(!a||!cardReady(a)||E.type!=='expense')return '';var dt=validYMD(E.date)?E.date:todayStr(),h='miễn lãi '+freeDays(a.card,dt).days+' ngày';
 if(E.amount&&(a.card.rules||[]).length){var r=cbEstimate(a,E.amount,E.categoryId,dt,E.id);h+=', hoàn ~'+grp(r.extra)+(r.minOk?'':' (kỳ này cần chi thêm '+grp(r.needMore)+' mới được hoàn)');}
 return '<div class="bp-note">'+esc(a.name)+': '+h+'</div>';
}
function accTiles(k,lbl){
 var to=k==='to',cur=to?E.toAccountId:E.accountId,ids=topAccs(k).slice();if(cur&&accById(cur)&&ids.indexOf(cur)<0)ids.splice(Math.min(4,ids.length),1,cur); /* đang chọn tài khoản ít dùng: thay ô cuối */
 var more=S.accounts.some(function(a){return !a.archived&&ids.indexOf(a.id)<0;});
 return '<div class="eacc" role="group" aria-label="'+(lbl||'Tài khoản')+'">'+(lbl?'<span class="lbl">'+lbl+'</span>':'')+ids.map(function(id){var a=accById(id);return '<button class="'+(id===cur?'on':'')+'" data-act="e-accq" data-k="'+(to?'to':'')+'" data-id="'+esc(id)+'" aria-pressed="'+(id===cur)+'" aria-label="'+esc(a.name)+'"><i>'+accIco(a)+'</i><span>'+esc(accShort(a))+'</span></button>';}).join('')+
  (more?'<button data-act="'+(to?'e-to':'e-acc')+'" aria-label="Tài khoản khác"><i><b>⋯</b></i><span>Khác</span></button>':'')+'</div>';
}
function entryAcc(id){E.accountId=id;E.accPicked=1;if(E.id)entryEditAutoFund();else entryAutoFund();renderEntry();}
function pickerCardInfo(list){
 var info={},bestF=null,bestC=null;
 list.forEach(function(a){if(!cardReady(a))return;var d=validYMD(E&&E.date||'')?E.date:todayStr();var f=freeDays(a.card,d);var o={f:f.days};
  if((a.card.rules||[]).length){if(E&&E.amount){var r=cbEstimate(a,E.amount,E.categoryId,d,E.id);o.cb='hoàn ~'+grp(r.extra)+(r.minOk?'':' (chưa đủ chi tối thiểu)');o.cv=r.minOk?r.extra:0;}else{var g=generalRate(a);o.cb='hoàn '+pct(g.eff);o.cv=g.eff;}}
  info[a.id]=o;if(!bestF||o.f>info[bestF].f)bestF=a.id;if(o.cv>0&&(!bestC||o.cv>info[bestC].cv))bestC=a.id;});
 var n=Object.keys(info).length;
 return function(a){var o=info[a.id];if(!o)return '';return '<small>Miễn lãi '+o.f+' ngày'+(o.cb?' · '+o.cb:'')+'</small>'+(n>1&&(a.id===bestF||a.id===bestC)?'<span style="display:flex;gap:4px;margin-top:2px">'+(a.id===bestF?'<span class="tag">lâu nhất</span>':'')+(a.id===bestC?'<span class="tag">hoàn nhiều nhất</span>':'')+'</span>':'');};
}
/* Biểu mẫu thẻ và quy tắc */
function cardForm(a){
 var isNew=!a;var c=(a&&a.card)||{};var il=isNew?0:instLeft(a).length;
 var fields=[{key:'name',label:'Tên thẻ',value:a?a.name:'',placeholder:'Ví dụ: VCB Visa, TP Bank',autofocus:isNew},logoField(a),{key:'icon',label:'Biểu tượng (emoji, dùng khi không có logo)',value:a?a.icon:'💳'}];
 if(isNew)fields.push({key:'debt',label:'Dư nợ hiện tại trên thẻ (trước giao dịch đầu tiên ghi trong app)',type:'money',value:0});
 fields=fields.concat([
  {key:'limit',label:'Hạn mức',type:'money',value:c.limit||0},
  {key:'stmtDay',label:'Ngày sao kê (ngày trong tháng, 1–31)',type:'number',value:c.stmtDay||''},
  {key:'dueDay',label:'Ngày đến hạn thanh toán (1–31)',type:'number',value:c.dueDay||''},
  {key:'issueDate',label:'Ngày phát hành thẻ (để tính năm thẻ)',type:'date',value:c.issueDate||''},
  {key:'since',label:'Theo dõi hạn trả từ ngày (kỳ sao kê trước ngày này không nhắc)',type:'date',value:c.since||(a&&a.createdAt?a.createdAt.slice(0,10):todayStr())},
  {key:'annualFee',label:'Phí thường niên',type:'money',value:c.annualFee||0},
  {key:'feeWaiverMin',label:'Chi tối thiểu mỗi năm thẻ để miễn phí (0 = không có)',type:'money',value:c.feeWaiverMin||0},
  {key:'cbPeriod',label:'Hoàn tiền tính theo',type:'select',value:c.cbPeriod||'month',options:[['month','Tháng dương lịch'],['cycle','Kỳ sao kê']]},
  {key:'cbCap',label:'Trần hoàn cả thẻ mỗi kỳ (0 = không có trần)',type:'money',value:c.cbCap||0},
  {key:'cbMin',label:'Chi tối thiểu mỗi kỳ để được hoàn (0 = không yêu cầu)',type:'money',value:c.cbMin||0},
  {key:'apr',label:'Lãi suất thẻ (%/năm, để xếp thứ tự trả nợ)',type:'decimal',value:c.apr||0},
  {key:'instPer',label:'Trả góp: gốc phải trả mỗi kỳ (0 = không trả góp). Dư nợ thẻ phải gồm sẵn toàn bộ gốc còn lại',type:'money',value:il?c.instPer:0},
  {key:'instLeft',label:'Trả góp: còn mấy kỳ chưa lên sao kê',type:'number',value:il||''},
  {key:'note',label:'Ghi chú (điều kiện ưu đãi khác)',type:'textarea',value:c.note||''}
 ]);
 openForm({title:isNew?'Thêm thẻ tín dụng':'Thông số thẻ',fields:fields,onSave:function(v){
  if(!v.name)return toast('Nhập tên thẻ',true),false;
  if(!(v.stmtDay>=1&&v.stmtDay<=31))return toast('Ngày sao kê phải từ 1 đến 31',true),false;
  if(!(v.dueDay>=1&&v.dueDay<=31))return toast('Ngày đến hạn phải từ 1 đến 31',true),false;
  if(v.issueDate&&!validYMD(v.issueDate))return toast('Ngày phát hành không hợp lệ',true),false;
  if(v.since&&!validYMD(v.since))return toast('Ngày bắt đầu theo dõi không hợp lệ',true),false;
  var iN=Math.round(Number(v.instLeft)||0),iP=Math.round(Number(v.instPer)||0);
  if(iP<0||iN<0||iN>60)return toast('Số kỳ trả góp phải từ 0 đến 60',true),false;
  if((iP>0)!==(iN>0))return toast('Trả góp: nhập cả số tiền mỗi kỳ và số kỳ còn lại',true),false;
  var now=nowIso();var obj=isNew?{id:uid(),type:'credit',openingBalance:-(v.debt||0),inTotal:true,archived:false,createdAt:now,sortOrder:S.accounts.length}:a;
  var old={name:obj.name,icon:obj.icon,logo:obj.logo,updatedAt:obj.updatedAt,card:obj.card};
  obj.name=v.name;obj.icon=v.icon||'💳';obj.logo=v.logo;obj.updatedAt=now;
  obj.card=Object.assign({},c,{since:v.since||todayStr(),limit:v.limit,stmtDay:Math.round(v.stmtDay),dueDay:Math.round(v.dueDay),issueDate:v.issueDate||'',annualFee:v.annualFee,feeWaiverMin:v.feeWaiverMin,cbPeriod:v.cbPeriod,cbCap:v.cbCap,cbMin:v.cbMin,apr:v.apr,note:v.note,rules:(c.rules||[])});
  setInst(obj,iP,iN);
  if(isNew)S.accounts.push(obj);
  return DBX.put('accounts',obj).then(function(){toast('Đã lưu thẻ');UI.cardId=obj.id;UI.sub='card';render();scheduleAutoSync();},function(e){if(isNew)S.accounts=S.accounts.filter(function(x){return x!==obj;});else Object.assign(obj,old);throw e;}); /* ghi hỏng: trả lại như cũ */
 }});
}
/* Nhập số sao kê thật của một kỳ (dư nợ, hạn, tối thiểu) từ bảng sao kê ngân hàng */
function stmtForm(a){
 var c=a.card;var t=todayStr();var s=prevStmt(c,t);var cur=stmtLatest(c,s,t)||{};
 openForm({title:'Số sao kê '+esc(a.name),text:'Lấy từ bảng sao kê ngân hàng. App dùng số này thay cho số tự tính để biết còn phải trả bao nhiêu và lập kế hoạch trả nợ.',onDelete:cur.date?function(){var ss=(c.stmts||[]).filter(function(o){return o.date!==cur.date;});var old=a.card,oldU=a.updatedAt;a.card=Object.assign({},c,{stmts:ss});a.updatedAt=nowIso();return DBX.put('accounts',a).then(function(){toast('Đã xóa số sao kê');render();scheduleAutoSync();},function(e){a.card=old;a.updatedAt=oldU;throw e;});}:null,deleteLabel:'Xóa số này',fields:[
  {key:'date',label:'Ngày sao kê (ngày lập bảng)',type:'date',value:cur.date||s},
  {key:'bal',label:'Dư nợ cuối kỳ (dư nợ sao kê)',type:'money',value:cur.bal||0},
  {key:'due',label:'Hạn thanh toán',type:'date',value:cur.due||dueOf(c,s)},
  {key:'min',label:'Thanh toán tối thiểu',type:'money',value:cur.min||0}],onSave:function(v){
  if(!validYMD(v.date||''))return toast('Ngày sao kê không hợp lệ',true),false;
  if(v.date>t)return toast('Ngày sao kê chưa tới',true),false;
  if(v.due&&!validYMD(v.due))return toast('Hạn thanh toán không hợp lệ',true),false;
  if(v.due&&v.due<v.date)return toast('Hạn thanh toán phải sau ngày sao kê',true),false;
  if(!(v.bal>0))return toast('Nhập dư nợ sao kê (muốn bỏ số đã nhập thì bấm Xóa số này)',true),false;
  if(v.min>v.bal)return toast('Thanh toán tối thiểu không lớn hơn dư nợ sao kê',true),false;
  var ss=(c.stmts||[]).filter(function(o){return o.date!==v.date&&!(cur.date&&o.date===cur.date)&&Math.abs(dayDiff(o.date,v.date))>5;}); /* thay số cũ cùng kỳ (lệch ngày không quá 5) */
  ss.push({date:v.date,bal:Math.round(v.bal||0),due:v.due||'',min:Math.round(v.min||0)});
  ss.sort(function(x,y){return x.date<y.date?-1:x.date>y.date?1:0;});
  var old=a.card,oldU=a.updatedAt;a.card=Object.assign({},c,{stmts:ss.slice(-24)});a.updatedAt=nowIso();
  return DBX.put('accounts',a).then(function(){toast('Đã lưu số sao kê');render();scheduleAutoSync();},function(e){a.card=old;a.updatedAt=oldU;throw e;});
 }});
}
function ruleForm(a,r){
 var isNew=!r;r=r||{scope:'all',rate:0,cap:0};
 var opts=[['all','Mọi chi tiêu']];
 if(r.scope!=='all'&&catById(r.scope)&&catById(r.scope).archived)opts.push([r.scope,'(hạng mục cũ) '+catPath(r.scope)]);
 S.categories.filter(function(c){return c.kind==='expense'&&!c.parentId&&!c.archived;}).forEach(function(p){opts.push([p.id,(p.icon?p.icon+' ':'')+p.name]);S.categories.filter(function(c){return c.parentId===p.id&&!c.archived;}).forEach(function(k){opts.push([k.id,'   — '+k.name]);});});
 openForm({title:(isNew?'Thêm':'Sửa')+' quy tắc · '+esc(a.name),text:'Thẻ thưởng điểm: quy điểm ra % tương đương (ví dụ 1.000 đ được 1 điểm, 1 điểm = 10 đ → 1%).',fields:[
  {key:'scope',label:'Áp dụng cho',type:'select',value:r.scope,options:opts},
  {key:'rate',label:'Tỷ lệ hoàn (%)',type:'decimal',value:r.rate||''},
  {key:'cap',label:'Trần hoàn của quy tắc này mỗi kỳ (0 = không có trần)',type:'money',value:r.cap||0}
 ],onSave:function(v){
  if(!(v.rate>0&&v.rate<=100))return toast('Tỷ lệ hoàn phải lớn hơn 0 và không quá 100',true),false;
  var rules=a.card.rules=(a.card.rules||[]);
  if(rules.some(function(x){return x.scope===v.scope&&x!==r;}))return toast('Thẻ đã có quy tắc cho phạm vi này',true),false;
  if(isNew){r={id:uid()};rules.push(r);}
  r.scope=v.scope;r.rate=v.rate;r.cap=v.cap;delete r.needsPick;a.updatedAt=nowIso();
  return DBX.put('accounts',a).then(function(){toast('Đã lưu quy tắc');render();scheduleAutoSync();});
 },onDelete:isNew?null:function(){a.card.rules=a.card.rules.filter(function(x){return x!==r;});a.updatedAt=nowIso();return DBX.put('accounts',a).then(function(){toast('Đã xóa quy tắc');render();scheduleAutoSync();});}});
}

/* ---------- Màn hình nhập giao dịch ---------- */
function debtHint(){
 var o=personOutstanding(E.person,E.id);if(!o)return '';
 var d=DEBT[E.type];var left=d.side==='r'?o.recv:o.pay;
 if((E.type==='collect'||E.type==='repay')&&left>0)return '<div class="frow"><span class="lbl">Còn lại</span><span class="val">'+fmtMoney(left)+'</span><button class="btn sm" data-act="e-fill" data-v="'+left+'">'+(E.type==='collect'?'Thu':'Trả')+' toàn bộ</button></div>';
 if(left>0)return '<div class="frow"><span class="lbl">Đang có</span><span class="val">'+(d.side==='r'?'phải thu ':'phải trả ')+fmtMoney(left)+'</span></div>';
 return '';
}
/* Người đã có để bấm chọn lại (2.9.1). Thu nợ, Trả nợ: ai còn nợ đứng trước, kèm số còn lại; còn lại xếp theo lần ghi gần nhất. Đang gõ (typing) thì lọc theo chữ đã gõ; bấm chọn xong thì hiện lại đủ. */
function peopleHtml(typing){
 var d=DEBT[E.type],settle=E.type==='collect'||E.type==='repay',q=stripVN(E.person);
 var left=function(p){return settle?Math.max(0,Math.round(d.side==='r'?p.recv:p.pay)):0;};
 var all=debtsByPerson(E.id).filter(function(p){return p.key!=='(khong ten)';});
 var l=all.filter(function(p){return left(p)>0;}).concat(all.filter(function(p){return !left(p);}));
 if(q&&(typing||!all.some(function(p){return p.key===q;})))l=l.filter(function(p){return p.key.indexOf(q)>=0;});
 var cut=l.slice(0,20);l.slice(20).forEach(function(p){if(p.key===q)cut.push(p);});
 var lo=E.type==='repay'&&!E.id?loans().filter(function(a){return loanInfo(a).bal>0&&(!q||stripVN(a.name).indexOf(q)>=0);}):[]; /* 2.9.2: khoản vay ngân hàng trả qua màn Ghi kỳ trả */
 var lh=lo.map(function(a){return '<button class="chip" data-act="e-loan-pick" data-id="'+esc(a.id)+'">'+accIco(a,'🏦')+' '+esc(a.name)+'<small>'+grp(loanInfo(a).bal)+'</small></button>';}).join('');
 if(!cut.length&&!lh)return '';
 return '<div class="chips">'+lh+cut.map(function(p){return '<button class="chip'+(p.key===q?' on':'')+'" data-act="e-person-pick" data-name="'+esc(p.name)+'">'+esc(p.name)+(left(p)?'<small>'+grp(left(p))+'</small>':'')+'</button>';}).join('')+'</div>';
}
/* Vẽ lại hàng tên mà không mất chỗ đang cuộn; tên đang chọn luôn nằm trong tầm nhìn */
function peopleRefresh(typing){
 var b=$('#e-people');if(!b)return;var c=b.querySelector('.chips'),x=c?c.scrollLeft:0;b.innerHTML=peopleHtml(typing);c=b.querySelector('.chips');if(!c)return;c.scrollLeft=typing?0:x;
 var on=c.querySelector('.chip.on');if(!on)return;var cr=c.getBoundingClientRect(),r=on.getBoundingClientRect();if(r.left<cr.left+14)c.scrollLeft-=cr.left+14-r.left;else if(r.right>cr.right-14)c.scrollLeft+=r.right-cr.right+14;
}
function closeEntry(){var el=$('#entry');if(el)el.remove();E=null;}
function fallbackCategory(kind){
 var c=S.categories.filter(function(x){return x.kind===kind&&!x.parentId&&!x.archived&&stripVN(x.name)==='chua phan loai';})[0];
 if(c)return Promise.resolve(c);
 c={id:uid(),parentId:null,kind:kind,name:'Chưa phân loại',icon:'❓',archived:false,sortOrder:9999,createdAt:nowIso()};
 S.categories.push(c);return DBX.put('categories',c).then(function(){return c;},function(e){var i=S.categories.indexOf(c);if(i>=0)S.categories.splice(i,1);throw e;});
}

/* ---------- Bộ chọn hạng mục, tài khoản ---------- */
function openCatPicker(kind,onPick){
 var el=document.createElement('div');el.className='overlay';el.id='picker';
 var recent=recentCats(kind);
 var parents=S.categories.filter(function(c){return c.kind===kind&&!c.parentId&&!c.archived;});
 var body=function(q){q=stripVN(q);var html='';
  if(!q&&recent.length)html+='<div class="cat-sec"><h3>Gần đây</h3><div class="cat-recent">'+recent.map(function(c){return '<button class="cat-chip'+(E&&E.categoryId===c.id?' on':'')+'" data-pick="'+c.id+'"><i>'+esc(catIcon(c.id))+'</i><span>'+esc(noParen(c.name))+'</span></button>';}).join('')+'</div></div>';
  parents.forEach(function(p){var kids=S.categories.filter(function(c){return c.parentId===p.id&&!c.archived&&(!q||stripVN(c.name).indexOf(q)>=0||stripVN(p.name).indexOf(q)>=0);});if(q&&!kids.length&&stripVN(p.name).indexOf(q)<0)return;html+='<div class="cat-sec"><h3>'+esc(p.icon||'•')+' '+esc(p.name)+'</h3><div class="cat-grid">'+kids.map(function(c){return '<button class="cat-chip'+(E&&E.categoryId===c.id?' on':'')+'" data-pick="'+c.id+'">'+esc(c.icon?c.icon+' ':'')+esc(c.name)+'</button>';}).join('')+(S.categories.some(function(c){return c.parentId===p.id&&!c.archived;})?'':'<button class="cat-chip" data-pick="'+p.id+'" style="color:var(--ink2)">'+esc(p.name)+' (chung)</button>')+'</div></div>';});
  return html||'<p class="empty">Không có hạng mục khớp.</p>';};
 el.innerHTML='<div class="ov-in"><div class="ov-top"><button data-act="close-layer">‹ Quay lại</button><span class="ttl">Hạng mục '+(kind==='expense'?'chi':'thu')+'</span><span style="width:70px"></span></div><input class="search" id="cat-q" type="search" placeholder="Tìm hạng mục…"><div id="cat-body">'+body('')+'</div></div>';
 $('#layers').appendChild(el);
 el.addEventListener('input',function(e){if(e.target.id==='cat-q')$('#cat-body',el).innerHTML=body(e.target.value);});
 el.addEventListener('click',function(e){var b=e.target.closest('[data-pick]');if(b){onPick(b.getAttribute('data-pick'));el.remove();}});
}
function openAccPicker(title,onPick,mode){
 var bal=balances();var el=document.createElement('div');el.className='modal pull';var list=S.accounts.filter(function(a){return !a.archived&&(!E||E.type==='transfer'||!(a.type==='loan'||a.type==='asset'||a.type==='receivable'));});
 var info=mode==='expense'?pickerCardInfo(list):null;
 var extra=function(a){if(info&&cardReady(a))return info(a);if(mode==='to'&&cardReady(a)){var st=cardStatus(a);return st.left>0?'<small class="exp">Còn phải trả '+grp(st.left)+', '+dueTxt(st.due)+'</small>':'';}return '';};
 el.innerHTML='<div class="modal-box"><h3>'+title+'</h3><div class="card" style="margin-top:10px">'+list.map(function(a){return '<button class="row" data-pick="'+a.id+'"><span class="row-ic">'+accIco(a)+'</span><span class="row-main"><span>'+esc(a.name)+'</span><small>'+(ACC_TYPES[a.type]||'')+'</small>'+extra(a)+'</span><span class="tx-amt'+((bal[a.id]||0)<0?' exp':'')+'">'+fmtMoney(bal[a.id]||0)+'</span></button>';}).join('')+'</div><div class="modal-actions"><button class="btn ghost" data-m="cancel">Hủy</button></div></div>';
 $('#layers').appendChild(el);
 el.addEventListener('click',function(e){var b=e.target.closest('[data-pick]');if(b){onPick(b.getAttribute('data-pick'));el.remove();return;}if(e.target.closest('[data-m="cancel"]')||e.target===el)el.remove();});
}

/* ---------- Form chung, hộp xác nhận, toast ---------- */
function openForm(cfg){
 var el=document.createElement('div');el.className='modal pull'; /* 2.4.1: vuốt xuống để đóng (như bấm Hủy) */
 var fields=cfg.fields.map(function(f){
  if(f.type==='check')return '<label class="check"><input type="checkbox" name="'+f.key+'"'+(f.value?' checked':'')+'> '+f.label+'</label>';
  if(f.type==='select')return '<label class="f">'+f.label+'</label><select name="'+f.key+'">'+f.options.map(function(o){return '<option value="'+esc(o[0])+'"'+(o[0]===f.value?' selected':'')+'>'+esc(o[1])+'</option>';}).join('')+'</select>';
  if(f.type==='money')return '<label class="f">'+f.label+'</label><input name="'+f.key+'" class="money" inputmode="numeric" value="'+(f.value?grp(f.value):'')+'" placeholder="0">';
  if(f.type==='number')return '<label class="f">'+f.label+'</label><input name="'+f.key+'" type="number" inputmode="numeric" value="'+esc(f.value)+'">';
  if(f.type==='decimal')return '<label class="f">'+f.label+'</label><input name="'+f.key+'" type="text" inputmode="decimal" value="'+esc(String(f.value||'').replace('.',','))+'" placeholder="0">';
  if(f.type==='date')return '<label class="f">'+f.label+'</label><input name="'+f.key+'" type="date" value="'+esc(f.value||'')+'">';
  if(f.type==='textarea')return '<label class="f">'+f.label+'</label><textarea name="'+f.key+'" rows="3">'+esc(f.value||'')+'</textarea>';
  if(f.type==='pin')return '<label class="f">'+f.label+'</label><input name="'+f.key+'" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off">';
  return '<label class="f">'+f.label+'</label><input name="'+f.key+'" type="text" value="'+esc(f.value||'')+'" placeholder="'+esc(f.placeholder||'')+'"'+(f.autofocus?' autofocus':'')+'>'+(f.type==='emoji'?'<div class="emr" data-emo="'+f.key+'"></div>':'');
 }).join('');
 el.innerHTML='<div class="modal-box"><h3>'+cfg.title+'</h3>'+(cfg.text?'<p>'+cfg.text+'</p>':'')+fields+'<div class="modal-actions">'+(cfg.onDelete?'<button class="btn danger" data-m="del">'+(cfg.deleteLabel||'Xóa')+'</button>':'')+'<span class="sp"></span><button class="btn ghost" data-m="cancel">Hủy</button><button class="btn primary" data-m="save">'+(cfg.saveLabel||'Lưu')+'</button></div></div>';
 $('#layers').appendChild(el);
 cfg.fields.forEach(function(f){if(f.type==='emoji')emojiRow(el,f);});
 var first=el.querySelector('input[autofocus],input[type=password]');if(first&&cfg.focus!==false)setTimeout(function(){first.focus();},50);
 el.addEventListener('click',function(e){
  var b=e.target.closest('[data-m]');
  if(!b){if(e.target===el)el.remove();return;}
  var m=b.getAttribute('data-m');
  if(m==='cancel'){el.remove();return;}
  if(el._busy)return; /* chống bấm hai lần */
  if(m==='del'){el._busy=true;Promise.resolve(cfg.onDelete()).then(function(r){el._busy=false;if(r!==false)el.remove();},function(err){el._busy=false;toast(err&&err.message||String(err),true);});return;}
  var vals={};cfg.fields.forEach(function(f){var i=el.querySelector('[name="'+f.key+'"]');vals[f.key]=f.type==='check'?i.checked:f.type==='money'?digits(i.value):f.type==='number'?(Number(i.value)||0):f.type==='decimal'?(parseFloat(String(i.value).replace(',','.'))||0):i.value.trim();});
  el._busy=true;Promise.resolve(cfg.onSave(vals)).then(function(r){el._busy=false;if(r!==false)el.remove();}).catch(function(err){el._busy=false;toast(err.message||String(err),true);});
 });
}
/* 2.50: hàng emoji gợi ý dưới ô Biểu tượng, đổi theo tên hạng mục đang nhập; f.names(el) trả về các tên để gợi ý */
function emojiBtn(x,cur){return '<button type="button" data-em="'+x+'" class="'+(x===cur?'on':'')+'"'+(x===cur?' aria-pressed="true"':'')+'>'+x+'</button>';}
function emojiRow(el,f){
 var inp=el.querySelector('[name="'+f.key+'"]'),box=el.querySelector('[data-emo="'+f.key+'"]');
 var old='',draw=function(){var cur=inp.value.trim(),h=emojiFor(f.names(el),5).map(function(x){return emojiBtn(x,cur);}).join('')+'<button type="button" class="all" data-em="">Tất cả</button>';if(h!==old)box.innerHTML=old=h;}; /* không vẽ lại khi không đổi: ô tên mất con trỏ đúng lúc chạm emoji thì nút bị thay, mất lần chạm */
 var set=function(v){inp.value=v;draw();};
 box.addEventListener('click',function(e){var b=e.target.closest('[data-em]');if(!b)return;var v=b.getAttribute('data-em');if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();if(v)set(v);else emojiPick(inp.value.trim(),set);});
 el.addEventListener('input',draw);el.addEventListener('change',draw);draw();
}
function emojiPick(cur,onPick){
 var el=document.createElement('div');el.className='modal pull';
 el.innerHTML='<div class="modal-box"><h3>Chọn biểu tượng</h3>'+EMOJIS.map(function(g){return '<h2 class="emh">'+g[0]+'</h2><div class="emg">'+g[1].map(function(e){return emojiBtn(e[0],cur);}).join('')+'</div>';}).join('')+'<div class="modal-actions emx"><button class="btn ghost" data-m="cancel">Hủy</button></div></div>';
 $('#layers').appendChild(el);
 el.addEventListener('click',function(e){var b=e.target.closest('[data-em]');if(b){el.remove();onPick(b.getAttribute('data-em'));return;}if(e.target.closest('[data-m="cancel"]')||e.target===el)el.remove();});
}
function confirmBox(title,text,okLabel){
 return new Promise(function(res){var el=document.createElement('div');el.className='modal';el.innerHTML='<div class="modal-box"><h3>'+title+'</h3>'+(text?'<p>'+text+'</p>':'')+'<div class="modal-actions"><button class="btn ghost" data-m="cancel">Hủy</button><button class="btn primary" data-m="ok" style="background:var(--exp);color:#fff">'+(okLabel||'Đồng ý')+'</button></div></div>';$('#layers').appendChild(el);el.addEventListener('click',function(e){var b=e.target.closest('[data-m]');if(b){el.remove();res(b.getAttribute('data-m')==='ok');}else if(e.target===el){el.remove();res(false);}});});
}
var toastT;
function toast(msg,err){var t=$('#toast');t.textContent=msg;t.className='toast show'+(err?' err':'');clearTimeout(toastT);toastT=setTimeout(function(){t.className='toast';},err?3500:1800);}

/* ---------- Tài khoản, hạng mục ---------- */
function accForm(a){
 var isNew=!a;a=a||{name:'',type:'bank',icon:'🏦',openingBalance:0,inTotal:true,archived:false};
 openForm({title:isNew?'Thêm tài khoản':'Sửa tài khoản',fields:[
  {key:'name',label:'Tên',value:a.name,placeholder:'Ví dụ: VCB, MoMo, Tiền mặt',autofocus:true},
  logoField(a),
  {key:'icon',label:'Biểu tượng (emoji, dùng khi không có logo)',value:a.icon},
  {key:'type',label:'Loại',type:'select',value:a.type,options:Object.keys(ACC_TYPES).map(function(k){return [k,ACC_TYPES[k]];})},
  {key:'openingBalance',label:'Số dư đầu (trước khi ghi giao dịch đầu tiên)',type:'money',value:Math.abs(a.openingBalance||0)},
  {key:'negative',label:'Số dư đầu là số âm (đang nợ, ví dụ thẻ tín dụng)',type:'check',value:(a.openingBalance||0)<0},
  {key:'archived',label:'Ẩn tài khoản (không dùng nữa)',type:'check',value:!!a.archived}
 ],text:a.type==='credit'?'Ngày sao kê, hạn trả, hạn mức và ưu đãi của thẻ khai ở Khác → Thẻ tín dụng.':'',onSave:function(v){
  if(!v.name)return toast('Nhập tên tài khoản',true),false;
  var now=nowIso();var keepOB=!isNew&&v.type===a.type&&v.openingBalance===Math.abs(a.openingBalance||0)&&!!v.negative===((a.openingBalance||0)<0);var obOld=a.openingBalance||0,tOld=a.type;var obj=isNew?{id:uid(),createdAt:now,sortOrder:S.accounts.length}:a;
  obj.name=v.name;obj.icon=v.icon||'💳';obj.logo=v.logo;obj.type=v.type;obj.openingBalance=keepOB?obOld:(v.negative||(v.type==='loan'&&!(!isNew&&tOld==='loan'&&obOld>0))?-1:1)*v.openingBalance;obj.inTotal=a.inTotal!==false;obj.archived=v.archived;obj.updatedAt=now;
  if(isNew)S.accounts.push(obj);
  return DBX.put('accounts',obj).then(function(){toast(isNew?'Đã thêm tài khoản':'Đã lưu');render();scheduleAutoSync();});
 },onDelete:isNew?null:function(){
  var used=S.transactions.some(function(t){return t.accountId===a.id||t.toAccountId===a.id;});
  if(used){toast('Tài khoản đã có giao dịch. Hãy ẩn thay vì xóa.',true);return false;}
  return confirmBox('Xóa tài khoản "'+esc(a.name)+'"?','',"Xóa").then(function(ok){if(!ok)return false;S.accounts=S.accounts.filter(function(x){return x.id!==a.id;});return DBX.del('accounts',a.id).then(function(){toast('Đã xóa');render();});});
 }});
}

/* ---------- Đồng bộ Google Sheets ---------- */
function api(payload){
 var url=(S.settings.scriptUrl||'').trim();
 if(!url)return Promise.reject(new Error('Chưa nhập URL Apps Script'));
 if(!navigator.onLine)return Promise.reject(new Error('Không có mạng'));
 var tk=S.settings.token||'';if(!tk){var a=new Uint8Array(16);(window.crypto||window.msCrypto).getRandomValues(a);tk=Array.prototype.map.call(a,function(x){return ('0'+x.toString(16)).slice(-2);}).join('');S.settings.token=tk;DBX.put('settings',{key:'token',value:tk});} /* app tự tạo mã bí mật ở lần kết nối đầu */
 var body=JSON.stringify(Object.assign({token:tk,dev:devId(),known:!!S.settings.lastSync&&!sheetMoved()},payload));
 /* iPhone đôi khi báo "Load failed" dù máy chủ đã xử lý xong; các lệnh đều ghi đè theo mã nên gửi lại an toàn: thử lại tối đa 2 lần */
 var go=function(n){return fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:body,redirect:'follow',cache:'no-store'}).then(function(res){return res.text();},function(err){if(n<2)return new Promise(function(r){setTimeout(r,1500*(n+1));}).then(function(){return go(n+1);});throw new Error('Không nhận được phản hồi từ Google Sheets ('+(err&&err.message||err)+'). Thử lại sau ít phút.');});};
 return go(0).then(function(txt){var j;try{j=JSON.parse(txt);}catch(e){throw new Error('Phản hồi không phải JSON. Kiểm tra URL (phải kết thúc bằng /exec) và quyền truy cập "Bất kỳ ai".');}if(!j.ok){var er=new Error(j.error||'Lỗi không rõ');er.code=j.code||'';throw er;}return j;});
}
/* Mã của máy này, để Sheet chỉ nhận dữ liệu từ một máy. Không đi theo bản sao lưu */
function devId(){if(!S.settings.syncDev){S.settings.syncDev=uid();DBX.put('settings',{key:'syncDev',value:S.settings.syncDev});}return S.settings.syncDev;}
function applyCardRow(it){
 var nm=stripVN(String(it.account||'').trim());var cr=S.accounts.filter(function(x){return x.type==='credit'&&stripVN(x.name)===nm;});var a=cr.filter(function(x){return !x.archived;})[0]||cr[0]||resolveAccount(it.account);if(!a)return Promise.resolve({ok:false,error:'Không tìm thấy thẻ: '+it.account});
 if(a.type!=='credit')return Promise.resolve({ok:false,error:'Tài khoản '+a.name+' không phải thẻ tín dụng'});
 if(/"(?:limit|annualFee|feeWaiverMin|cbCap|cbMin|cap|bal|min|instPer|instLeft)"\s*:\s*"?\s*\d+([.,]\d+)+/.test(String(it.note||'').replace(/[\u201c\u201d\u201e\u201f\u2033]/g,'"')))return Promise.resolve({ok:false,error:'Số tiền ghi nguyên và liền, không dấu chấm/phẩy (ví dụ 50000000)'});
 var j;try{j=JSON.parse(String(it.note||'{}').replace(/[“”„‟″]/g,'"'));}catch(e){return Promise.resolve({ok:false,error:'Ghi chú phải là JSON thông số thẻ'});}
 if(!j||typeof j!=='object'||Array.isArray(j))return Promise.resolve({ok:false,error:'Ghi chú phải là JSON thông số thẻ'});
 var c=JSON.parse(JSON.stringify(a.card||{}));var bad=function(m){return Promise.resolve({ok:false,error:m});};
 if(!Object.keys(j).length)return bad('Ghi chú chưa có thông số nào của thẻ');
 var KEYS=['limit','stmtDay','dueDay','issueDate','annualFee','feeWaiverMin','cbPeriod','cbCap','cbMin','apr','note','rules','since','stmts','instPer','instLeft'];
 for(var k0 in j){if(Object.prototype.hasOwnProperty.call(j,k0)&&KEYS.indexOf(k0)<0)return bad('Trường không hợp lệ: '+k0);}
 var numOk=function(v){return (typeof v==='number'&&isFinite(v))||(typeof v==='string'&&v.trim()!==''&&isFinite(Number(v)));};
 var num=function(k,lo,hi,int){if(!(k in j))return true;if(!numOk(j[k])||(int&&typeof j[k]==='string'&&!/^\s*\d+\s*$/.test(j[k])))return false;var v=Number(j[k]);if(v<lo||v>hi||(int&&Math.round(v)!==v))return false;c[k]=v;return true;};
 if(!num('limit',0,1e12,true))return bad('Hạn mức không hợp lệ');
 if(!num('stmtDay',1,31,true))return bad('Ngày sao kê phải từ 1 đến 31');
 if(!num('dueDay',1,31,true))return bad('Ngày đến hạn phải từ 1 đến 31');
 if(!num('annualFee',0,1e10,true))return bad('Phí thường niên không hợp lệ');
 if(!num('feeWaiverMin',0,1e12,true))return bad('Mức chi miễn phí không hợp lệ');
 if(!num('cbCap',0,1e10,true))return bad('Trần hoàn không hợp lệ');
 if(!num('cbMin',0,1e12,true))return bad('Chi tối thiểu để được hoàn không hợp lệ');
 if(!num('apr',0,100,false))return bad('Lãi suất không hợp lệ');
 if('issueDate' in j){if(j.issueDate){var isd=String(j.issueDate),pd=validYMD(isd)?parseYMD(isd):null;if(!pd||pd.getFullYear()+'-'+pad(pd.getMonth()+1)+'-'+pad(pd.getDate())!==isd)return bad('Ngày phát hành không hợp lệ (dạng YYYY-MM-DD)');}c.issueDate=j.issueDate?String(j.issueDate):'';}
 if('cbPeriod' in j){var cp=stripVN(String(j.cbPeriod||''));cp=(cp==='month'||cp==='thang duong lich'||cp==='thang')?'month':(cp==='cycle'||cp==='ky sao ke')?'cycle':'';if(!cp)return bad('cbPeriod phải là month hoặc cycle');c.cbPeriod=cp;}
 var ymdOk=function(x){if(typeof x!=='string'||!validYMD(x))return false;var d=parseYMD(x);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())===x;};
 if('since' in j){if(!ymdOk(j.since))return bad('since phải là ngày dạng YYYY-MM-DD');c.since=j.since;}
 if('stmts' in j){if(!Array.isArray(j.stmts))return bad('stmts phải là danh sách');var ss=(c.stmts||[]).slice();
  for(var q=0;q<j.stmts.length;q++){var x=j.stmts[q];if(!x||typeof x!=='object'||Array.isArray(x))return bad('Sao kê không hợp lệ');for(var kx in x){if(Object.prototype.hasOwnProperty.call(x,kx)&&['date','bal','due','min'].indexOf(kx)<0)return bad('Trường không hợp lệ trong sao kê: '+kx);}
   if(!ymdOk(x.date))return bad('Ngày sao kê phải dạng YYYY-MM-DD');if(x.date>todayStr())return bad('Ngày sao kê chưa tới: '+x.date);if(x.due!=null&&x.due!==''&&!ymdOk(x.due))return bad('Hạn trả phải dạng YYYY-MM-DD');if(x.due&&x.due<x.date)return bad('Hạn trả không được trước ngày sao kê');
   var intOk=function(v){return ((typeof v==='number'&&isFinite(v)&&v>=0&&Math.round(v)===v)||(typeof v==='string'&&/^\s*\d+\s*$/.test(v)))&&Number(v)<=1e12;};
   if(x.bal===null){ss=ss.filter(function(o){return o.date!==x.date;});continue;} /* bal null: xóa số sao kê của ngày đó */
   if(!intOk(x.bal))return bad('Dư nợ sao kê ghi số nguyên, liền, không dấu chấm');if(x.min!=null&&x.min!==''&&!intOk(x.min))return bad('Thanh toán tối thiểu ghi số nguyên, liền');if(!(Number(x.bal)>0))return bad('Dư nợ sao kê phải lớn hơn 0 (muốn xóa thì ghi "bal": null)');if(x.min!=null&&x.min!==''&&Number(x.min)>Number(x.bal))return bad('Thanh toán tối thiểu không lớn hơn dư nợ sao kê');
   ss=ss.filter(function(o){return Math.abs(dayDiff(o.date,x.date))>5;}); /* thay số cũ cùng kỳ */ss.push({date:x.date,bal:Number(x.bal),due:x.due||'',min:x.min!=null&&x.min!==''?Number(x.min):0});}
  ss.sort(function(a1,b1){return a1.date<b1.date?-1:a1.date>b1.date?1:0;});c.stmts=ss.slice(-24);}
 if('note' in j){if(j.note!=null&&typeof j.note!=='string')return bad('note phải là chữ');c.note=String(j.note||'').slice(0,2000);}
 if('rules' in j){if(!Array.isArray(j.rules))return bad('rules phải là danh sách');var rs=[],seen={};
  for(var i=0;i<j.rules.length;i++){var r=j.rules[i];if(!r||typeof r!=='object'||Array.isArray(r))return bad('Quy tắc hoàn tiền không hợp lệ');for(var k1 in r){if(Object.prototype.hasOwnProperty.call(r,k1)&&['scope','rate','cap'].indexOf(k1)<0)return bad('Trường không hợp lệ trong quy tắc: '+k1);}if(typeof r.scope!=='string'||!r.scope.trim())return bad('Mỗi quy tắc cần scope ("all" hoặc "Cha > Con")');var sc='all';if(['all','moi chi tieu','tat ca'].indexOf(stripVN(r.scope.trim()))<0){var parts=r.scope.split(/[>›\/]/);var cat=null,pp=parts.map(function(x){return x.trim();}).filter(Boolean);if(pp.length===1){var k1=stripVN(pp[0]);var same=S.categories.filter(function(x){return x.kind==='expense'&&!x.archived&&stripVN(x.name)===k1;});var par1=same.filter(function(x){return !x.parentId;});if(/[>›\/]\s*$/.test(r.scope)){if(!par1.length)return bad('Không tìm thấy nhóm cha: '+pp[0]);cat=par1[0];}else if(same.length>1)return bad('Có nhiều hạng mục tên '+pp[0]+', hãy ghi rõ "Cha > Con" (hoặc "'+pp[0]+' >" để chọn cả nhóm)');}if(!cat)cat=resolveCategory(r.scope,'expense');if(cat&&pp.length>1){var pc=cat.parentId?S.categories.filter(function(x){return x.id===cat.parentId;})[0]:null;if(!pc||stripVN(pc.name)!==stripVN(parts[0].trim()))cat=null;}if(!cat)return bad('Không tìm thấy hạng mục: '+r.scope);sc=cat.id;}
   if(!numOk(r.rate)||('cap' in r&&r.cap!==null&&r.cap!==''&&!numOk(r.cap)))return bad('Tỷ lệ hoặc trần hoàn phải là số');if('cap' in r&&typeof r.cap==='string'&&r.cap.trim()&&!/^\s*\d+\s*$/.test(r.cap))return bad('Trần hoàn ghi liền, không dấu chấm');var rate=Number(r.rate),cap=Number(r.cap||0);if(!(rate>0&&rate<=100))return bad('Tỷ lệ hoàn phải lớn hơn 0 và không quá 100');if(!(cap>=0)||!isFinite(cap))return bad('Trần hoàn không hợp lệ');
   if(seen[sc])return bad('Trùng phạm vi quy tắc');seen[sc]=1;var old=(c.rules||[]).filter(function(x){return x.scope===sc;})[0];rs.push({id:old?old.id:uid(),scope:sc,rate:rate,cap:Math.round(cap)});}
  c.rules=rs;}
 if(!(c.stmtDay>=1&&c.dueDay>=1))return bad('Cần có ngày sao kê và ngày đến hạn');
 if(!c.since)c.since=a.createdAt?a.createdAt.slice(0,10):todayStr();if(!c.cbPeriod)c.cbPeriod='month';if(!c.rules)c.rules=[];
 ['limit','annualFee','feeWaiverMin','cbCap','cbMin','apr'].forEach(function(k){if(c[k]==null)c[k]=0;});if(c.issueDate==null)c.issueDate='';if(c.note==null)c.note='';
 var hasI='instPer' in j||'instLeft' in j,iP=0,iN=0;if(hasI){iP=Number(j.instPer);iN=Number(j.instLeft);if(!numOk(j.instPer)||!numOk(j.instLeft)||iP<0||iP>1e11||Math.round(iP)!==iP||iN<0||iN>60||Math.round(iN)!==iN||(iP>0)!==(iN>0))return bad('Trả góp cần cả instPer (gốc mỗi kỳ) và instLeft (số kỳ còn lại, 0 đến 60), cùng bằng 0 nếu hết góp');}
 var oldCard=a.card,oldU=a.updatedAt;a.card=c;a.updatedAt=nowIso();if(hasI)setInst(a,iP,iN);
 return DBX.put('accounts',a).then(function(){return {ok:true};},function(e){a.card=oldCard;a.updatedAt=oldU;throw e;});
}
function applyBudgetRow(it){
 var bad=function(m){return Promise.resolve({ok:false,error:m});};var r=inboxJSON(it);if(r.err)return bad(r.err);var j=r.j;
 var KEYS=['salary','debt','need','flex','emergency','payDay','groups','items'];for(var k0 in j){if(Object.prototype.hasOwnProperty.call(j,k0)&&KEYS.indexOf(k0)<0)return bad('Trường không hợp lệ: '+k0);}
 var intOk=function(v){return ((typeof v==='number'&&isFinite(v)&&v>=0&&Math.round(v)===v)||(typeof v==='string'&&/^\s*\d+\s*$/.test(v)))&&Number(v)<=1e12;};
 var nb=JSON.parse(JSON.stringify(S.settings.budget||DEFAULT_BUDGET));nb.groups=Object.assign({},DEFAULT_BUDGET.groups,gFold(nb.groups));
 var LBL={salary:'Lương',debt:'Trả nợ vay',need:'Thiết yếu',flex:'Linh hoạt',emergency:'Quỹ khẩn cấp'};
 for(var k in LBL){if(k in j){if(!intOk(j[k]))return bad(LBL[k]+' ghi số nguyên, liền');nb[k]=Number(j[k]);}}
 if('payDay' in j){if(!intOk(j.payDay)||Number(j.payDay)<1||Number(j.payDay)>31)return bad('Ngày lương phải từ 1 đến 31');nb.payDay=Number(j.payDay);}
 if('groups' in j){if(!j.groups||typeof j.groups!=='object'||Array.isArray(j.groups))return bad('groups phải là JSON {nhau, anngoai, khac, phithe}');if(j.groups.vo!=null){if(j.groups.khac==null)return bad('Nhóm Vợ đã gộp vào khac, hãy ghi mức chung ở khac');if(!intOk(j.groups.vo)||!intOk(j.groups.khac))return bad('Trần nhóm ghi số nguyên, liền');j.groups=gFold(j.groups);}for(var g in j.groups){if(!Object.prototype.hasOwnProperty.call(j.groups,g))continue;if(!GROUP_LABEL[g])return bad('Nhóm linh hoạt không hợp lệ: '+g+' (dùng nhau, anngoai, khac, phithe)');if(!intOk(j.groups[g]))return bad('Trần nhóm '+g+' ghi số nguyên, liền');nb.groups[g]=Number(j.groups[g]);}}
 if('items' in j){if(!j.items||typeof j.items!=='object'||Array.isArray(j.items))return bad('items phải là JSON {"Cha > Con": số tiền}');var its={};
  for(var nm in j.items){if(!Object.prototype.hasOwnProperty.call(j.items,nm))continue;var v=j.items[nm];if(v!==null&&!intOk(v))return bad('Mức của '+nm+' ghi số nguyên, liền');var rc=strictCat(nm);if(rc.err)return bad(rc.err);
   if(!rc.c.parentId&&S.categories.some(function(x){return x.parentId===rc.c.id&&!x.archived;}))return bad(nm+' là hạng mục cha, hãy đặt mức cho hạng mục con');if(its[rc.c.id])return bad('Trùng hạng mục: '+nm);if(v!==null&&Number(v)>0)its[rc.c.id]=Number(v);}
  nb.items=its;}
 return setSetting('budget',nb).then(function(){return {ok:true};});
}
/* Tab ChoNhap, Hành động "hạng mục": cột Hạng mục = "Cha > Con", cột Ghi chú = JSON {need, freq, group, fund, forWho, archived} */
/* ChoNhap "định kỳ" (dòng sửa giữ hạn cũ hoặc xóa: để trống Ngày, ghi chữ bất kỳ ở cột Mã để Apps Script không bỏ qua): cột Ngày = hạn tới (ngày đến hạn), Loại Chi/Chuyển, Số tiền (0 = mỗi kỳ một khác), Tài khoản, Đến tài khoản, Hạng mục; Ghi chú JSON {name (bắt buộc), every: month/year/cycle, n, lead, fund, paused, delete} */
function applyRecRow(it){
 var bad=function(m){return Promise.resolve({ok:false,error:m});};var r0=inboxJSON(it);if(r0.err)return bad(r0.err);var j=r0.j;
 var KEYS=['name','every','n','lead','fund','paused','delete','amount'];for(var k0 in j){if(Object.prototype.hasOwnProperty.call(j,k0)&&KEYS.indexOf(k0)<0)return bad('Trường không hợp lệ: '+k0);}
 var name=String(j.name==null?'':j.name).trim();if(!name)return bad('Ghi chú cần "name" (tên khoản định kỳ)');
 var l=recList().slice();var i=-1;l.forEach(function(x,k){if(i<0&&stripVN(x.name)===stripVN(name))i=k;});var cur=i>=0?l[i]:null;
 if(j['delete']===true){if(!cur)return bad('Không tìm thấy khoản định kỳ: '+name);l.splice(i,1);return setSetting('recurring',l).then(function(){return {ok:true};});}
 if('delete' in j&&j['delete']!==false)return bad('delete phải là true hoặc false');
 var o=cur?JSON.parse(JSON.stringify(cur)):{id:it.id||uid(),name:name,kind:'expense',amount:0,every:'month',day:1,month:1,start:todayStr(),done:{}}; /* tìm theo tên (không phân biệt dấu), giữ tên cũ */
 if(it.type){var tk={chi:'expense',chuyen:'transfer'}[stripVN(it.type)];if(!tk)return bad('Loại phải là Chi hoặc Chuyển');if(cur&&tk!==cur.kind){o.categoryId=null;o.toAccountId=null;o.fundId=null;}o.kind=tk;}
 if(it.amount<0)return bad('Số tiền không được âm');if(it.amount>0||(!cur&&it.amount===0))o.amount=Math.round(it.amount||0);
 if('amount' in j){var am=Number(j.amount);if(!(am>=0&&am<=1e12&&Math.round(am)===am))return bad('amount ghi số nguyên, liền (0 = mỗi kỳ một khác)');o.amount=am;}
 if(it.account){var a=resolveAccount(it.account);if(!a||a.archived||a.type==='loan'||a.type==='asset'||a.type==='receivable')return bad('Không tìm thấy tài khoản trả (đang dùng): '+it.account);o.accountId=a.id;}
 if(!o.accountId)return bad('Thiếu cột Tài khoản');
 if(o.kind==='transfer'){if(it.toAccount){var b=resolveAccount(it.toAccount);if(!b||b.archived||b.type==='asset'||b.type==='receivable')return bad('Không tìm thấy tài khoản đến (đang dùng): '+it.toAccount);o.toAccountId=b.id;}if(!o.toAccountId||o.toAccountId===o.accountId)return bad('Chuyển tiền cần cột Đến tài khoản khác tài khoản trả');o.categoryId=null;o.fundId=null;}
 else{if(it.category){var rc=strictCat(it.category);if(rc.err)return bad(rc.err);if(!rc.c.parentId)return bad('Chọn hạng mục con: '+it.category);o.categoryId=rc.c.id;}if(!o.categoryId)return bad('Thiếu cột Hạng mục');o.toAccountId=null;}
 if('every' in j){var ev={month:'month','hang thang':'month',thang:'month',year:'year','hang nam':'year',nam:'year',cycle:'cycle','chu ky':'cycle','moi n thang':'cycle'}[stripVN(String(j.every))];if(!ev)return bad('every phải là month, year hoặc cycle');o.every=ev;}
 if('n' in j){var n=Number(j.n);if(!(n>=1&&n<=36&&Math.round(n)===n))return bad('n (số tháng) từ 1 đến 36');o.n=n;}
 if(o.every==='cycle'&&!(o.n>=1))o.n=12;
 if('lead' in j){if(j.lead===null||j.lead===''||j.lead===0)o.lead=null;else{var ld=Number(j.lead);if(!(ld>=1&&ld<=90&&Math.round(ld)===ld))return bad('lead (nhắc trước) từ 1 đến 90 ngày');o.lead=ld;}}
 if('fund' in j){if(j.fund!==null&&typeof j.fund!=='string')return bad('fund phải là tên quỹ (chữ) hoặc null');if(j.fund===null||String(j.fund).trim()===''||stripVN(String(j.fund))==='khong')o.fundId=null;else{var fk=stripVN(String(j.fund));var fd=S.funds.filter(function(f){return !f.archived&&stripVN(f.name)===fk;})[0];if(!fd)return bad('Không tìm thấy quỹ: '+j.fund);if(fd.kind!=='sinking')return bad('Chỉ chọn quỹ chi không thường xuyên');if(o.kind!=='expense')return bad('Chỉ khoản Chi mới chi từ quỹ');o.fundId=fd.id;}}
 if('paused' in j){if(typeof j.paused!=='boolean')return bad('paused phải là true hoặc false');o.paused=j.paused;}
 if(it.date){if(!validYMD(it.date))return bad('Ngày không hợp lệ: '+it.date);var d=parseYMD(it.date);o.day=d.getDate();o.month=d.getMonth()+1;if(o.every==='cycle')o.due=it.date;else o.start=it.date;} /* Ngày = hạn tới: không nhắc kỳ trước ngày này */
 else if(!cur)return bad('Cần cột Ngày (hạn tới)');
 else if(cur.every==='cycle'&&o.every!=='cycle'&&validYMD(cur.due||'')){var cd=parseYMD(cur.due);o.day=cd.getDate();o.month=cd.getMonth()+1;o.start=cur.due;} /* bỏ chu kỳ N tháng mà không ghi Ngày: giữ hạn cũ làm mốc */
 if(o.every==='cycle'){if(!validYMD(o.due||'')){if(it.date)o.due=it.date;else return bad('Khoản mỗi N tháng cần cột Ngày (hạn tới)');}var dd=parseYMD(o.due);o.day=dd.getDate();o.month=dd.getMonth()+1;}else o.due=null;
 if(o.every!=='cycle')o.n=null;
 if(o.kind!=='expense')o.fundId=null;
 if(i>=0)l[i]=o;else l.push(o);
 return setSetting('recurring',l).then(function(){return {ok:true};});
}
/* ChoNhap "quỹ": cột Hạng mục = tên quỹ hiện tại; Ghi chú JSON {name, target, perCycle, mode (date: có ngày cần, slow: để dành dần)}. tetBonus, strict của bản cũ được bỏ qua */
function applyFundRow(it){
 var bad=function(m){return Promise.resolve({ok:false,error:m});};var r0=inboxJSON(it);if(r0.err)return bad(r0.err);var j=r0.j;
 var KEYS=['name','target','perCycle','mode','tetBonus','strict'];for(var k0 in j){if(Object.prototype.hasOwnProperty.call(j,k0)&&KEYS.indexOf(k0)<0)return bad('Trường không hợp lệ: '+k0);}
 var fk=stripVN(String(it.category||''));if(!fk)return bad('Cột Hạng mục ghi tên quỹ');var f=S.funds.filter(function(x){return !x.archived&&stripVN(x.name)===fk;})[0];if(!f)return bad('Không tìm thấy quỹ: '+it.category);
 var intOk=function(v){return ((typeof v==='number'&&isFinite(v)&&v>=0&&Math.round(v)===v)||(typeof v==='string'&&/^\s*\d+\s*$/.test(v)))&&Number(v)<=1e12;};
 var o=JSON.parse(JSON.stringify(f));
 if('mode' in j){if(j.mode!=='date'&&j.mode!=='slow')return bad('mode ghi date hoặc slow');if(o.kind!=='sinking')return bad('Quỹ khẩn cấp không đổi kiểu ở đây');if(j.mode==='slow'&&fundLinked(f))return bad('Quỹ đang gắn khoản cần chi nên là quỹ có ngày cần');o.mode=j.mode;}
 if('name' in j){var nm=String(j.name||'').trim();if(!nm)return bad('Tên quỹ không được trống');if(S.funds.some(function(x){return x!==f&&!x.archived&&stripVN(x.name)===stripVN(nm);}))return bad('Đã có quỹ tên '+nm);o.name=nm;}
 var LBL={target:'Mục tiêu',perCycle:'Nạp mỗi kỳ'};
 for(var k in LBL){if(k in j){if(!intOk(j[k]))return bad(LBL[k]+' ghi số nguyên, liền');o[k]=Number(j[k]);}}
 if(o.kind!=='sinking'&&(o.perCycle||0)>0)return bad('Mức nạp quỹ khẩn cấp đặt ở Ngân sách');
 var renamed=o.name!==f.name;o.updatedAt=nowIso();o.synced=0;var bak=Object.assign({},f);Object.keys(f).forEach(function(k2){delete f[k2];});Object.assign(f,o);
 var rs=renamed?S.transactions.filter(function(t){return t.fundId===f.id||t.overFund===f.id;}):[];var rsb=rs.map(function(t){return t.synced;});rs.forEach(function(t){t.synced=0;});
 return DBX.multiPut({funds:[f],transactions:rs}).then(function(){return {ok:true};},function(e){Object.keys(f).forEach(function(k2){delete f[k2];});Object.assign(f,bak);rs.forEach(function(t,x){t.synced=rsb[x];});throw e;});
}
function applyCatRow(it){
 var bad=function(m){return Promise.resolve({ok:false,error:m});};var r=inboxJSON(it);if(r.err)return bad(r.err);var j=r.j;
 var KEYS=['need','freq','group','fund','forWho','archived','shift'];for(var k0 in j){if(Object.prototype.hasOwnProperty.call(j,k0)&&KEYS.indexOf(k0)<0)return bad('Trường không hợp lệ: '+k0);}
 var rc=strictCat(it.category,true);if(rc.err)return bad(rc.err);var c=rc.c;var o=JSON.parse(JSON.stringify(c));
 var pick=function(v,map){var x=stripVN(String(v==null?'':v));return Object.prototype.hasOwnProperty.call(map,x)?map[x]:undefined;};
 if('need' in j){var n=pick(j.need,{ty:'TY','thiet yeu':'TY',lh:'LH','linh hoat':'LH',no:'NO','tra no':'NO','tra no vay':'NO'});if(!n)return bad('need phải là TY (Thiết yếu), LH (Linh hoạt) hoặc NO (Trả nợ)');o.need=n;}
 if('freq' in j){var fq=pick(j.freq,{tx:'TX','thuong xuyen':'TX',ktx:'KTX','khong thuong xuyen':'KTX'});if(!fq)return bad('freq phải là TX hoặc KTX');o.freq=fq;}
 if('group' in j){var gm={'':'',khac:'','con lai':'',vo:''};GROUPS.forEach(function(g){if(g[0]!=='khac'){gm[g[0]]=g[0];gm[stripVN(g[1])]=g[0];}});var gv=pick(j.group,gm);if(gv===undefined)return bad('group phải là nhau, anngoai, phithe hoặc khac');o.group=gv||null;}
 if('fund' in j){if(j.fund===null||String(j.fund).trim()===''||stripVN(String(j.fund))==='khong')o.fundId=null;else{var fk=stripVN(String(j.fund));var fd=S.funds.filter(function(f){return !f.archived&&stripVN(f.name)===fk;})[0];if(!fd)return bad('Không tìm thấy quỹ: '+j.fund);o.fundId=fd.id;}}
 if('forWho' in j){var w=FOR_WHO.filter(function(x){return stripVN(x)===stripVN(String(j.forWho||''));})[0];if(!w)return bad('forWho phải là: '+FOR_WHO.join(', '));o.forWho=(o.parentId||w!=='Cả nhà')?w:null;}
 if('shift' in j){if(typeof j.shift!=='boolean')return bad('shift phải là true hoặc false');o.shift=j.shift?true:null;}
 if('archived' in j){if(typeof j.archived!=='boolean')return bad('archived phải là true hoặc false');if(j.archived&&!c.parentId&&S.categories.some(function(x){return x.parentId===c.id&&!x.archived;}))return bad('Hạng mục cha còn hạng mục con đang dùng, ẩn từng hạng mục con trước');if(!j.archived&&c.parentId){var pc0=catById(c.parentId);if(pc0&&pc0.archived)return bad('Hạng mục cha đang ẩn, bỏ ẩn hạng mục cha trước');}o.archived=j.archived;}
 var chg=o.need!==c.need||o.freq!==c.freq||o.group!==c.group;o.updatedAt=nowIso();
 var ids={};ids[c.id]=1;S.categories.forEach(function(k){if(k.parentId===c.id)ids[k.id]=1;});var rs=chg?S.transactions.filter(function(t){return ids[t.categoryId]||ids[t.splitCatId];}):[];
 var bak=Object.assign({},c);Object.keys(c).forEach(function(k){delete c[k];});Object.assign(c,o);var rsb=rs.map(function(t){return t.synced;});rs.forEach(function(t){t.synced=0;});
 return DBX.multiPut({categories:[c],transactions:rs}).then(function(){return {ok:true};},function(e){Object.keys(c).forEach(function(k){delete c[k];});Object.assign(c,bak);rs.forEach(function(t,i){t.synced=rsb[i];});throw e;});
}
function applyInbox(it){
 if(it&&it.note&&OVER_TAG.test(it.note)){var nt0=it.note;while(OVER_TAG.test(nt0))nt0=nt0.replace(OVER_TAG,' ');it=Object.assign({},it,{note:nt0.trim()});}
 var act=stripVN(it.action||'them');
 if(act==='the')return applyCardRow(it);if(act==='ngan sach')return applyBudgetRow(it);if(act==='hang muc')return applyCatRow(it);if(act==='dinh ky')return applyRecRow(it);if(act==='quy')return applyFundRow(it);var tmap={chi:'expense',thu:'income',chuyen:'transfer','cho vay':'lend','thu no':'collect','di vay':'borrow','tra no':'repay',expense:'expense',income:'income',transfer:'transfer',lend:'lend',collect:'collect',borrow:'borrow',repay:'repay'};var type=tmap[stripVN(it.type)];
 var find=function(id){return S.transactions.filter(function(x){return x.id===id;})[0];};
 /* 2.9: khoản đã tách theo quỹ là một khoản: sửa, xóa phần nào cũng là cả khoản; Số tiền là tổng hai phần */
 var findG=function(id){var x=find(id);return overParent(x)||x;};
 try{
  if(act==='xoa'){var t=findG(it.targetId);if(!t)return Promise.resolve({ok:false,error:'Không tìm thấy mã giao dịch '+it.targetId});if(!t.deletedAt){var c7=cascadeOf(t);var g7=cascadeNeg(t,c7);if(g7)return Promise.resolve({ok:false,error:g7});var u7=memSnap([t].concat(c7.lk,c7.fm));var aw7=[];[t].concat(c7.lk).filter(function(x){return x.hist;}).forEach(function(x){histOffsetW(Object.assign({},x),null).forEach(function(a){if(aw7.indexOf(a)<0)aw7.push(a);});});var n7=nowIso();var all7=[t].concat(c7.lk);all7.forEach(function(x){x.deletedAt=n7;x.updatedAt=n7;x.synced=0;});c7.fm.forEach(function(m){m.deletedAt=n7;m.updatedAt=n7;m.synced=0;});return DBX.multiPut({transactions:all7,fundmoves:c7.fm,accounts:aw7}).then(function(){return {ok:true};},function(e){u7();throw e;});}return Promise.resolve({ok:true});}
  if(act==='sua'){var t2=findG(it.targetId);if(!t2)return Promise.resolve({ok:false,error:'Không tìm thấy mã giao dịch '+it.targetId});if(t2.type==='adjust')return Promise.resolve({ok:false,error:'Giao dịch Điều chỉnh chỉ sửa trong app'});if(t2.deletedAt)return Promise.resolve({ok:true}); /* đã xóa (ví dụ đọc lại lô cũ sau khi đồng bộ lỗi): không đổi gì */
   var bak=JSON.parse(JSON.stringify(t2));var u2=memSnap([t2].concat(kidsDeep(t2.id),S.fundMoves.filter(function(m){return m.xferId===t2.id&&!m.deletedAt;})));var oTo=t2.toAccountId;var tc2=[];var oA=t2.accountId,oD=t2.date,oC=t2.categoryId;var err=function(m){Object.keys(t2).forEach(function(k){delete t2[k];});Object.assign(t2,bak);return Promise.resolve({ok:false,error:m});}; /* lỗi thì trả giao dịch về như cũ */
   var kd2=t2.type==='expense'&&t2.fundId?overKid(t2):null;var old2=t2.type==='expense'&&t2.fundId?{id:t2.id,fundId:t2.fundId,a:t2.amount,b:kd2?kd2.amount:0}:null;var hk=t2.hist?kidsDeep(t2.id).filter(function(x){return x.hist;}):[];var hB=t2.hist?histFlows([bak].concat(hk.map(function(x){return Object.assign({},x);}))):null;if(kd2)t2.amount+=kd2.amount;
   if(it.date){if(!validYMD(it.date))return err('Ngày không hợp lệ: '+it.date);t2.date=it.date;}
   if(it.amount>0)t2.amount=Math.round(it.amount);
   var oldType=t2.type;if(type)t2.type=type;
   if(it.account){var a=resolveAccount(it.account);if(!a)return err('Không tìm thấy tài khoản: '+it.account);t2.accountId=a.id;}
   if(it.toAccount&&t2.type==='transfer'){var b=resolveAccount(it.toAccount);if(!b)return err('Không tìm thấy tài khoản: '+it.toAccount);t2.toAccountId=b.id;}
   if(t2.type!=='transfer')t2.toAccountId=null;
   if(it.person)t2.person=it.person;
   if(it.note)t2.note=it.note;
   if(t2.type==='transfer'){t2.categoryId=null;if(!t2.toAccountId)return err('Chuyển khoản cần cột Đến tài khoản');}
   if((t2.type==='income'||t2.type==='expense')&&!it.category){var cc0=t2.categoryId?catById(t2.categoryId):null;if(!cc0||cc0.kind!==t2.type)return err('Đổi loại cần cột Hạng mục');}
   if(t2.type!=='expense'){t2.need=null;t2.freq=null;t2.fundId=null;t2.forWho=null;}else{if(!t2.forWho&&t2.categoryId){t2.forWho=catAttr(catById(t2.categoryId)).forWho;}if(!t2.fundId&&it.account&&t2.accountId!==bak.accountId){var fa2=fundOfAccount(t2.accountId);if(fa2&&fa2!==t2.overFund)t2.fundId=fa2;}}
   if(DEBT[t2.type]){t2.categoryId=null;t2.toAccountId=null;if(!t2.person)return err('Khoản vay cần cột Đối tượng');}
   if(t2.inst&&((kd2?t2.amount!==old2.a+old2.b:t2.amount!==bak.amount)||t2.toAccountId!==bak.toAccountId||t2.type!==bak.type))delete t2.inst;t2.updatedAt=nowIso();t2.synced=0;
   if(t2.type!==oldType){t2.linkedId=null;linkedOf(t2.id).forEach(function(x){x.linkedId=null;x.splitCatId=null;x.updatedAt=nowIso();x.synced=0;tc2.push(x);});}
   var pc=Promise.resolve();
   if(it.category&&t2.type!=='transfer'&&!DEBT[t2.type]){var c=resolveCategory(it.category,t2.type);if(c&&c.id!==t2.categoryId){t2.categoryId=c.id;t2.need=null;t2.freq=null;t2.forWho=t2.type==='expense'?catAttr(c).forWho:null;}else if(c){}else pc=fallbackCategory(t2.type).then(function(fc){t2.categoryId=fc.id;t2.note=(t2.note?t2.note+' ':'')+'[Hạng mục: '+it.category+']';});}
   return pc.then(function(){var we=xferBlock(t2.id,oA,oTo,t2);if(we){u2();return Promise.reject({inboxErr:we});}var kids=t2.type===oldType?carryChildren(t2,oA,oD,oC,nowIso()):[];var fmx=syncXferMoves(t2,oA,oTo,nowIso());if(fmx.some(function(m){return !m.xferId;})){u2();return Promise.reject({inboxErr:'Khoản chuyển này đi kèm nạp/rút quỹ: không đổi loại hoặc tài khoản phía quỹ qua ChoNhap; xóa khoản này rồi ghi lại'});}
    t2.overFund=t2.type==='expense'&&!t2.fundId?keepOver(t2.overFund,t2.categoryId,oC):null;var k2=regroup(t2,kd2,old2,nowIso());var kn=k2&&S.transactions.indexOf(k2)<0;if(kn)S.transactions.push(k2);
    var aw2=[];if(hB){if(kn)hk.push(k2);var hA=histFlows([t2].concat(hk));Object.keys(Object.assign({},hB,hA)).forEach(function(id){var d=(hA[id]||0)-(hB[id]||0);var a=accById(id);if(d&&a){a.openingBalance=(a.openingBalance||0)-d;a.updatedAt=nowIso();aw2.push(a);}});} /* khoản lịch sử: số dư hiện tại giữ nguyên, kể cả khoản đi kèm */
    var tw2=[t2];tc2.concat(kids,k2?[k2]:[]).forEach(function(x){if(tw2.indexOf(x)<0)tw2.push(x);});
    return DBX.multiPut({transactions:tw2,accounts:aw2,fundmoves:fmx}).catch(function(e){u2();if(kn){var i=S.transactions.indexOf(k2);if(i>=0)S.transactions.splice(i,1);}throw e;});}).then(function(){sortTx();return {ok:true};},function(e){if(e&&e.inboxErr)return {ok:false,error:e.inboxErr};u2();throw e;});
  }
  if(find(it.id))return Promise.resolve({ok:true});
  if(!type)return Promise.resolve({ok:false,error:'Loại phải là Chi, Thu, Chuyển, Cho vay, Thu nợ, Đi vay hoặc Trả nợ'});
  if(!(it.amount>0))return Promise.resolve({ok:false,error:'Số tiền phải lớn hơn 0'});
  var date=it.date?it.date:todayStr();if(!validYMD(date))return Promise.resolve({ok:false,error:'Ngày không hợp lệ: '+it.date});
  var acc=resolveAccount(it.account);if(!acc)return Promise.resolve({ok:false,error:'Không tìm thấy tài khoản: '+(it.account||'(trống)')});
  var now=nowIso();var nt={id:it.id,type:type,date:date,amount:Math.round(it.amount),accountId:acc.id,toAccountId:null,categoryId:null,person:null,note:it.note||'',source:'claude',createdAt:now,updatedAt:now,deletedAt:null,synced:0};
  var pn=Promise.resolve();
  if(type==='transfer'){var to=resolveAccount(it.toAccount);if(!to)return Promise.resolve({ok:false,error:'Không tìm thấy tài khoản đến: '+(it.toAccount||'(trống)')});nt.toAccountId=to.id;}
  else if(DEBT[type]){if(!String(it.person||'').trim())return Promise.resolve({ok:false,error:'Khoản vay cần cột Đối tượng (tên người)'});nt.person=String(it.person).trim();}
  else{var cc=resolveCategory(it.category,type);if(cc){nt.categoryId=cc.id;if(type==='expense'){nt.forWho=catAttr(cc).forWho;nt.fundId=catFund(cc)||fundOfAccount(acc.id);}}else pn=fallbackCategory(type).then(function(fc){nt.categoryId=fc.id;if(type==='expense')nt.fundId=fundOfAccount(acc.id);if(it.category)nt.note=(nt.note?nt.note+' ':'')+'[Hạng mục: '+it.category+']';});}
  return pn.then(function(){var kn=nt.fundId?regroup(nt,null,null,now):null;var w=kn?[nt,kn]:[nt];w.forEach(function(x){S.transactions.push(x);});sortTx();return DBX.bulkPut('transactions',w).catch(function(e){w.forEach(function(x){var i=S.transactions.indexOf(x);if(i>=0)S.transactions.splice(i,1);});throw e;});}).then(function(){return {ok:true};});
 }catch(e){return Promise.resolve({ok:false,error:e.message});}
}
var syncing=false,autoT;
function setSyncStatus(msg){var el=$('#sync-status');if(el)el.textContent=msg;}

/* ---------- Bản sao đầy đủ trên Google Sheets (2.42) ---------- */
function syncReady(){
 var c=S.settings.claimNext;
 /* đổi sang URL khác có thể là một Sheet khác còn trống: gửi lại tất cả */
 if(sheetMoved()&&!c){var al=S.transactions.filter(function(t){return t.synced;});al.forEach(function(t){t.synced=0;});return DBX.bulkPut('transactions',al).then(function(){return Promise.all([setSetting('cloudSig',''),setSetting('lastCloud','')]);}).then(function(){return syncReady2(null);});}
 return syncReady2(c);
}
function syncReady2(c){
 if(c&&c.lech){var le=new Error(c.lech);le.code='doi';return Promise.reject(le);} /* Sheet đổi giữa chừng: đứng yên tới khi anh xem lại bản sao hoặc chọn dùng dữ liệu máy này */
 var p=S.settings.lastSync&&!sheetMoved()&&!c?Promise.resolve():api({action:'ping'}).then(function(j){if(!j.gs)throw new Error('Sheet đang dùng mã Apps Script cũ. Hãy dán mã mới rồi triển khai lại (xem phần Mã Apps Script)');});
 if(!c)return p;
 return p.then(function(){return api({action:'claim',id:c.id,ver:c.ver,moc:c.moc==null?'':c.moc});}).then(function(j){
  var h={},co={};(j.newer||[]).forEach(function(x){h[x.id]=1;});S.transactions.forEach(function(t){co[t.id]=1;});
  var l=S.transactions.filter(function(t){return t.synced&&(c.all||h[t.id]);});l.forEach(function(t){t.synced=0;}); /* chọn quay về đúng bản cũ: gửi lại các dòng mới hơn trên Sheet cho khớp với app */
  (j.newer||[]).forEach(function(x){if(x.deleted||co[x.id])return;var t=cloudTx(x,S.accounts);if(!t)return;t.deletedAt=t.updatedAt=nowIso();t.synced=0;S.transactions.push(t);l.push(t);}); /* khoản ghi sau bản đó: đánh dấu đã xóa để Sheet cũng bỏ ra */
  return DBX.bulkPut('transactions',l);
 }).then(function(){return setSetting('claimNext','');},function(e){if(e.code==='doi')return setSetting('claimNext',Object.assign({},c,{lech:e.message})).then(function(){throw e;});throw e;});
}
function cloudPut(force){
 var ver=0;
 /* hỏi số lần ghi trước, rồi mới đọc dữ liệu từ bộ nhớ máy (cửa sổ khác của app có thể vừa ghi thêm) */
 return api({action:'bkList'}).then(function(j){ver=j.ver;return DBX.readAll();}).then(function(r){
 var cd={};r.settings.forEach(function(x){cd[x.key]=x.value;});var d=backupData(cd);d.accounts=r.accounts;d.categories=r.categories;d.transactions=r.transactions;d.funds=r.funds;d.fundMoves=r.fundmoves;var at=d.exportedAt;d.settings.scriptUrl='';d.settings.autoSync=false;d.exportedAt='';
 return sha(JSON.stringify(d)).then(function(sig){
  if(!force&&sig===S.settings.cloudSig)return setSetting('cloudCfg',cfgKey()).then(function(){return false;}); /* không có gì mới */
  d.exportedAt=at;var data=JSON.stringify(d),cfg=cfgKey();
  return sha(data).then(function(sum){return api({action:'bkPut',id:uid(),ver:ver,at:at,day:localDay(at),n:d.transactions.filter(function(t){return !t.deletedAt;}).length,sum:sum,data:data});}).then(function(){return Promise.all([setSetting('lastCloud',at),setSetting('cloudSig',sig),setSetting('cloudCfg',cfg)]);}).then(function(){return true;});
 });});
}
/* Che màn hình trong lúc chờ mạng, để không ghi thêm khoản nào giữa lúc xem và lúc khôi phục */
function busy(tit,p){var m=document.createElement('div');m.className='modal';m.innerHTML='<div class="modal-box"><h3>'+tit+'</h3><p>Chờ một chút, đừng tắt app.</p></div>';$('#layers').appendChild(m);var x=function(){m.remove();};p.then(x,x);return p;}
function cloudReady(){if(restoreBlocked())return false;if(!S.settings.scriptUrl){toast('Hãy nhập URL ứng dụng web và bấm Lưu trước',true);return false;}return true;}
function cloudErr(e){toast(/Hành động không hợp lệ/.test(e.message)?'Sheet đang dùng mã Apps Script cũ. Hãy dán mã mới rồi triển khai lại':e.message,true);}
function cloudSave(){if(!cloudReady())return;
 syncing=true;return busy('Đang lưu bản sao…',cloudPut(true)).then(function(){toast('Đã lưu bản sao đầy đủ lên Google Sheets');},cloudErr).then(function(){syncing=false;if(UI.sub==='sync')render();});}
function cloudRestore(){if(!cloudReady())return;
 return busy('Đang tìm bản sao lưu…',api({action:'bkList'})).then(function(j){
  if(!j.list.length)return toast('Trên Sheet chưa có bản sao đầy đủ nào',true);
  openForm({title:'Khôi phục từ Google Sheets',text:'Chọn bản muốn lấy lại. App cho xem trước rồi mới thay dữ liệu.',saveLabel:'Xem trước',fields:[{key:'i',label:'Bản sao lưu',type:'select',value:'0',options:j.list.map(function(b,i){return [String(i),cloudWhen(b.at)+', '+grp(b.n)+' giao dịch'];})},{key:'gop',label:'Lấy thêm các giao dịch ghi hoặc sửa sau bản này',type:'check',value:true}],onSave:function(v){cloudLoad(j.list[Number(v.i)],v.gop);}});
 }).catch(cloudErr);}
function cloudLoad(b,gop){var xem='';
 return busy('Đang tải bản sao lưu…',DBX.readAll().then(function(r){xem=dataKey(r);return api({action:'bkGet',id:b.id});}).then(function(j){return sha(j.data).then(function(h){if(h!==j.sum)throw new Error('Bản này đã bị sửa hoặc hỏng, hãy chọn bản khác');return j;});})).then(function(j){
  var ck=backupCheck(JSON.parse(j.data));if(ck.err)return toast(ck.err,true);
  var g=gop?cloudMerge(ck.data,j.newer):null,n=j.newer.length;
  var live=ck.data.transactions.filter(function(t){return !t.deletedAt;}),last=live.reduce(function(m,t){return t.date>m?t.date:m;},'');
  var them=!n?'':g?(g.ok?'Đã gồm '+g.ok+' giao dịch ghi, sửa hoặc xóa sau bản này. ':'')+(g.bad?'<b>Có '+g.bad+' giao dịch sau bản này không lấy được</b>, hãy xem tab GiaoDich và ghi lại. ':'')+(g.thieu?'<b>Có '+g.thieu+' giao dịch thuộc hạng mục hoặc quỹ tạo sau bản này</b>, khôi phục xong hãy chọn lại hạng mục, quỹ cho các khoản đó. ':''):'<b>Có '+n+' giao dịch ghi, sửa hoặc xóa sau bản này sẽ không được lấy</b>, app quay về đúng lúc lưu bản. ';
  return confirmBox('Khôi phục '+grp(live.length)+' giao dịch?','Bản lưu lúc '+cloudWhen(j.at)+'. Có '+ck.data.accounts.length+' tài khoản, '+ck.data.funds.length+' quỹ'+(last?', giao dịch mới nhất ngày '+fmtD(last):'')+'. '+them+'Trong máy đang có '+grp(liveTx().length)+' giao dịch, tất cả sẽ được thay. App giữ lại một bản dự phòng để hoàn tác. Mã khóa và kết nối Sheet của máy này giữ nguyên.','Khôi phục').then(function(ok){
   if(!ok)return;var c={id:uid(),ver:j.ver,moc:g?'':j.moc};
   /* Nhận làm máy chính trước, Sheet từ chối nếu vừa có gì mới, lúc đó dữ liệu trong máy chưa bị đụng tới. Sau đó mới thay dữ liệu.
      Máy chưa phải máy chính thì ghi trước dấu chặn: lỡ tắt app giữa chừng cũng không gửi dữ liệu cũ của máy này lên. Khôi phục xong dấu này mới được bỏ */
   return busy('Đang kiểm tra Sheet…',(j.mine?Promise.resolve():setSetting('claimNext',Object.assign({lech:'Lần khôi phục trước chưa xong. Hãy khôi phục lại từ Google Sheets'},c))).then(function(){return api({action:'claim',id:c.id,ver:c.ver,moc:''});}).catch(function(e){if(e.code==='doi'&&!j.mine)return setSetting('claimNext','').then(function(){throw e;});throw e;})).then(function(){
    ck.claim=c;ck.xem=xem;return restoreRun(ck,'Đã khôi phục '+grp(live.length)+' giao dịch');}).then(function(r){if(r)return syncNow(false);});});
 }).catch(cloudErr);}
/* Máy này đã có dữ liệu (ví dụ vừa khôi phục từ file): cho làm máy chính mà không lấy bản trên Sheet */
function cloudTake(){if(!cloudReady())return;var n=liveTx().length;
 if(!n)return toast('Máy này chưa có giao dịch nào. Hãy khôi phục trước',true);
 return busy('Đang xem Sheet…',api({action:'bkList'})).then(function(j){
  return confirmBox('Dùng dữ liệu của máy này?','Máy này có '+grp(n)+' giao dịch, tab GiaoDich trên Sheet đang có '+grp(j.rows)+' dòng. Từ nay Sheet chỉ nhận dữ liệu từ máy này, các tab tài khoản, hạng mục, quỹ sẽ theo máy này. Máy cũ không gửi lên được nữa. Các bản sao đầy đủ đã lưu vẫn còn.','Dùng máy này').then(function(ok){if(ok)return setSetting('claimNext',{id:uid(),ver:j.ver,moc:'',all:1}).then(function(){return syncNow(false);});});
 }).catch(cloudErr);}
function syncNow(silent){
 if(syncing||restoring||inArt())return Promise.resolve();
 if(!S.settings.scriptUrl){if(!silent)toast('Chưa cấu hình Google Sheets',true);return Promise.resolve();}
 syncing=true;setSyncStatus('Đang đồng bộ…');
 var acks=[],added=0,edited=0,removed=0,errors=0,sent=0,ok=true,cardsUp=0,gs=0,sig='',warn='';
 return syncReady().then(function(){return api({action:'pull'});}).then(function(j){gs=j.gs||0;
  var items=j.items||[];
  return items.reduce(function(p,it){return p.then(function(){return applyInbox(it);}).then(function(r){acks.push({id:it.id,status:r.ok?'done':'error: '+r.error});var a=stripVN(it.action||'them');if(r.ok){if(a==='xoa')removed++;else if(a==='sua')edited++;else if(a==='the')cardsUp++;else added++;}else errors++;});},Promise.resolve());
 }).then(function(){
  sig=cfgSig();var pend=S.transactions.filter(function(t){return !t.synced;});sent=pend.length;var stampU={};pend.forEach(function(t){stampU[t.id]=t.updatedAt||'';});
  var accsOf=function(){return S.accounts.map(function(a){return {id:a.id,name:a.name,typeLabel:ACC_TYPES[a.type]||a.type,openingBalance:a.openingBalance||0,archived:!!a.archived};});};
  var catsOf=function(){return S.categories.map(function(c){var p=c.parentId?catById(c.parentId):null;return {id:c.id,name:c.name,kindLabel:c.kind==='expense'?'Chi':'Thu',parentName:p?p.name:'',archived:!!c.archived};});};
  var chunks=[];for(var ci=0;ci<pend.length;ci+=SYNC_CHUNK)chunks.push(pend.slice(ci,ci+SYNC_CHUNK));if(!chunks.length)chunks.push([]);
  return chunks.reduce(function(pp,ch,k){return pp.then(function(){
   if(chunks.length>1)setSyncStatus('Đang gửi '+grp(Math.min(pend.length,(k+1)*SYNC_CHUNK))+'/'+grp(pend.length)+' giao dịch…');
   var last=k===chunks.length-1;var body={action:'push',transactions:ch.map(function(t){var o=txPayload(t),r=Object.assign({},t);delete r.synced;o.raw=JSON.stringify(r);return o;}),accounts:accsOf(),categories:catsOf()};if(last){var cp=cardsPayload();body.cards=cp.cards;body.rules=cp.rules;body.v2=v2Payload();} /* bảng phụ nặng chỉ gửi ở phần cuối, lấy số mới nhất */
   return api(body).then(function(){if(ch.length){var done=ch.filter(function(t){return (t.updatedAt||'')===stampU[t.id]&&!t.synced;});done.forEach(function(t){t.synced=1;});return DBX.bulkPut('transactions',done);}}); /* giao dịch bị sửa trong lúc đồng bộ giữ trạng thái chờ */
  });},Promise.resolve());
 }).then(function(){if(acks.length)return api({action:'ack',items:acks});}).then(function(){return Promise.all([setSetting('lastSync',nowIso()),setSetting('gsVer',gs),setSetting('syncUrl',S.settings.scriptUrl),S.settings.syncBlocked?setSetting('syncBlocked',''):0]);}).then(function(){
  if(gs<2){warn='. Sheet đang dùng mã cũ nên chưa lưu được bản sao đầy đủ, xem phần Mã Apps Script';return;}
  if(cloudDue()){setSyncStatus('Đang lưu bản sao đầy đủ…');return cloudPut().catch(function(e){warn='. Chưa lưu được bản sao đầy đủ: '+e.message;});}
 }).then(function(){
  var msg='Đã đồng bộ: gửi '+sent+(added?', nhận '+added:'')+(edited?', sửa '+edited:'')+(removed?', xóa '+removed:'')+(cardsUp?', cập nhật '+cardsUp+' thẻ':'')+(errors?', '+errors+' dòng lỗi (xem cột Trạng thái tab ChoNhap)':'')+warn;
  if(!silent||added||edited||removed||errors||cardsUp)toast(msg,errors>0);render();setSyncStatus(msg);
 }).catch(function(e){ok=false;if(!silent)toast('Lỗi đồng bộ: '+e.message,true);var bao=function(){setSyncStatus('Lỗi: '+e.message);};if(e.code!=='may-khac'&&e.code!=='doi')return bao();
  return setSetting('syncBlocked',e.code).then(function(){if(!silent&&!E)UI.sub='sync';if(!E)render();bao();});}).then(function(){syncing=false;if(ok&&cfgSig()!==sig)scheduleAutoSync(true);else if(ok&&S.transactions.some(function(t){return !t.synced;}))scheduleAutoSync();}); /* đổi thẻ, ngân sách, quỹ trong lúc gửi: gửi thêm một lượt dù tắt tự đồng bộ, vì app không đánh dấu các phần này là chưa gửi */
}
function scheduleAutoSync(bu){if((bu||S.settings.autoSync)&&S.settings.scriptUrl&&!inArt()){clearTimeout(autoT);autoT=setTimeout(function(){syncNow(true);},1500);}}

/* ---------- Xuất, sao lưu ---------- */
function deliver(blob,name){
 var done=function(){var el=$('#export-status');if(el)el.textContent='Đã tạo '+name;return true;}; /* trả về true khi đã chia sẻ xong, 'tai' khi mới bắt đầu tải (không biết đã lưu chưa), không có gì khi người dùng hủy */
 if(inArt()){return window.claude.use('downloads').then(function(d){if(!d)throw new Error('Không tải xuống được trong khung này');return d.save({filename:name,data:blob});}).then(done).catch(function(e){if(e&&e.code==='declined')return;toast('Không tải được: '+(e&&e.message||e),true);});}
 try{
  var file=new File([blob],name,{type:blob.type});
  if(navigator.canShare&&navigator.canShare({files:[file]})&&navigator.share){return navigator.share({files:[file],title:name}).then(done).catch(function(e){if(e&&e.name==='AbortError')return;fallbackDownload(blob,name);done();return 'tai';});}
 }catch(e){}
 fallbackDownload(blob,name);done();return Promise.resolve('tai');
}
function fallbackDownload(blob,name){var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},2000);}
function exportCSV(){var csv=csvOf(exportRows());if(!csv)return toast('Chưa có giao dịch để xuất',true);deliver(new Blob([csv],{type:'text/csv'}),'sotien-giaodich-'+stamp()+'.csv');}
var xlsxLoading=null;
function loadXLSX(){if(window.XLSX)return Promise.resolve();if(xlsxLoading)return xlsxLoading;xlsxLoading=new Promise(function(res,rej){var s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';s.onload=function(){res();};s.onerror=function(){xlsxLoading=null;rej(new Error('Không tải được thư viện Excel (cần mạng)'));};document.head.appendChild(s);});return xlsxLoading;}
function exportXLSX(){
 var rows=exportRows();if(!rows.length)return toast('Chưa có giao dịch để xuất',true);
 loadXLSX().then(function(){
  var wb=XLSX.utils.book_new();
  var ws=XLSX.utils.json_to_sheet(rows);ws['!cols']=[{wch:36},{wch:11},{wch:8},{wch:14},{wch:16},{wch:16},{wch:16},{wch:18},{wch:20},{wch:30},{wch:10},{wch:14},{wch:10},{wch:16},{wch:16},{wch:8},{wch:22}];
  XLSX.utils.book_append_sheet(wb,ws,'GiaoDich');
  var bal=balances();
  XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(S.accounts.map(function(a){return {'Mã':a.id,'Tên':a.name,'Loại':ACC_TYPES[a.type]||a.type,'Số dư đầu':a.openingBalance||0,'Số dư hiện tại':bal[a.id]||0,'Đã ẩn':!!a.archived};})),'TaiKhoan');
  XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(S.categories.map(function(c){var p=c.parentId?catById(c.parentId):null;return {'Mã':c.id,'Tên':c.name,'Loại':c.kind==='expense'?'Chi':'Thu','Hạng mục cha':p?p.name:'','Đã ẩn':!!c.archived};})),'HangMuc');
  var v2=v2Payload();
  var bg=budget();var bRows=[['Lương thực nhận',bg.salary],['Trả nợ vay',bg.debt],['Thiết yếu',bg.need],['Linh hoạt (trần)',bg.flex],['Quỹ khẩn cấp',bg.emergency]].concat(GROUPS.map(function(g){return ['Trần: '+g[1],bg.groups[g[0]]||0];})).concat([['Ngày lương dự kiến',bg.payDay],['Giai đoạn',payPhase()==='payoff'?'Đang trả nợ thẻ quá hạn':'Tích quỹ']]).map(function(r){return {'Mục':r[0],'Giá trị':r[1]};});
  (S.settings.quick||[]).forEach(function(q){bRows.push({'Mục':'Nút ghi nhanh: '+pinName(q),'Giá trị':catPath(q.categoryId)+(q.amount?' · '+q.amount:'')});});
  XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(bRows),'NganSach');
  XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(v2.funds.map(function(f){return {'Mã':f.id,'Quỹ':f.name,'Loại':f.kindLabel,'Mục tiêu':f.target,'Số dư':f.balance,'Đã ẩn':f.archived};})),'Quy');
  if(v2.fundMoves.length)XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(v2.fundMoves.filter(function(m){return !m.deleted;}).map(function(m){return {'Mã':m.id,'Ngày':m.date,'Quỹ':m.fund,'Số tiền':m.amount,'Nguồn':m.source,'Ghi chú':m.note};})),'QuyGiaoDich');
  if(v2.loans.length)XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(v2.loans.map(function(l){return {'Mã':l.id,'Khoản vay':l.name,'Bên cho vay':l.lender,'Số tiền vay':l.principal,'Lãi suất %/năm':l.rate,'Kỳ hạn tháng':l.termMonths,'Giải ngân':l.startDate,'Ngày trả':l.payDay,'Trả mỗi tháng':l.monthly,'Dư nợ':l.balance,'Trả trước hạn':l.prepay};})),'NoVay');
  var cp=cardsPayload();
  if(cp.cards.length){
   XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(cp.cards.map(function(c){return {'Mã':c.id,'Tên thẻ':c.name,'Hạn mức':c.limit,'Ngày sao kê':c.stmtDay,'Ngày đến hạn':c.dueDay,'Ngày phát hành':c.issueDate,'Phí thường niên':c.annualFee,'Chi tối thiểu/năm thẻ để miễn phí':c.feeWaiverMin,'Hoàn tiền tính theo':c.cbPeriodLabel,'Trần hoàn cả thẻ/kỳ':c.cbCap,'Chi tối thiểu/kỳ để được hoàn':c.cbMin,'Ghi chú':c.note,'Đã ẩn':c.archived};})),'TheTinDung');
   if(cp.rules.length)XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(cp.rules.map(function(r){return {'Tên thẻ':r.cardName,'Áp dụng cho':r.scope,'Tỷ lệ hoàn (%)':r.rate,'Trần hoàn/kỳ':r.cap};})),'UuDai');
  }
  var out=XLSX.write(wb,{type:'array',bookType:'xlsx'});
  deliver(new Blob([out],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),'sotien-'+stamp()+'.xlsx');
 }).catch(function(e){toast(e.message,true);});
}

/* ---------- Mã khóa ---------- */
function sha(s){var b=new TextEncoder().encode('sotien|'+s);return crypto.subtle.digest('SHA-256',b).then(function(h){return Array.prototype.map.call(new Uint8Array(h),function(x){return x.toString(16).padStart(2,'0');}).join('');});}
/* Nhập sai 5 lần thì chờ 1 phút, sai tiếp thì 5, 15 rồi 60 phút. Ghi xuống máy nên tắt app mở lại vẫn phải chờ */
var PIN_WAIT=[1,5,15,60];
function pinCheck(p){if(pinLeft())return Promise.resolve(false).then(function(){toast(pinWaitText(),true);return false;});
 return sha(p).then(function(h){if(h===S.settings.pinHash)return (S.settings.pinFail?setSetting('pinFail',''):Promise.resolve()).then(function(){return true;});
  var n=((S.settings.pinFail||{}).n||0)+1,w=n>=5?PIN_WAIT[Math.min(n-5,3)]*6e4:0;return setSetting('pinFail',{n:n,until:w?Date.now()+w:0}).then(function(){toast(w?pinWaitText():'Mã không đúng',true);return false;});});}
function pinSetForm(){
 var on=!!S.settings.pinHash;
 openForm({title:on?'Đổi mã khóa':'Đặt mã khóa',text:'Mã gồm 4 đến 6 chữ số.',fields:(on?[{key:'p0',label:'Mã hiện tại',type:'pin'}]:[]).concat([{key:'p1',label:'Mã mới',type:'pin'},{key:'p2',label:'Nhập lại',type:'pin'}]),onSave:function(v){
  if(!/^\d{4,6}$/.test(v.p1))return toast('Mã phải có 4–6 chữ số',true),false;
  if(v.p1!==v.p2)return toast('Hai lần nhập không khớp',true),false;
  return (on?pinCheck(v.p0):Promise.resolve(true)).then(function(ok){if(!ok)return false;return sha(v.p1).then(function(h){return Promise.all([setSetting('pinHash',h),setSetting('pinLen',v.p1.length),setSetting('pinFail','')]);}).then(function(){toast('Đã đặt mã khóa');render();});});
 }});
}
function pinRemoveForm(){
 openForm({title:'Tắt mã khóa',fields:[{key:'p',label:'Nhập mã hiện tại',type:'pin'}],saveLabel:'Tắt',onSave:function(v){return pinCheck(v.p).then(function(ok){if(!ok)return false;return Promise.all([setSetting('pinHash',''),setSetting('pinLen',0)]).then(function(){toast('Đã tắt mã khóa');render();});});}});
}
var lockBuf='',busyPin=false;
function showLock(){
 if($('#lock'))return;lockBuf='';
 var el=document.createElement('div');el.id='lock';el.className='lock';
 el.innerHTML='<h1>Sổ Tiền</h1><p style="color:var(--ink2)">Nhập mã khóa</p><div class="dots" id="lock-dots"></div><div class="pad">'+[1,2,3,4,5,6,7,8,9].map(function(n){return '<button data-k="'+n+'">'+n+'</button>';}).join('')+'<button class="txt" data-k="clr">Xóa hết</button><button data-k="0">0</button><button class="txt" data-k="del">⌫</button></div>';
 $('#layers').appendChild(el);
 var dots=function(){$('#lock-dots').innerHTML=Array.apply(null,{length:S.settings.pinLen||4}).map(function(_,i){return '<i class="'+(i<lockBuf.length?'f':'')+'"></i>';}).join('');};
 dots();
 el.addEventListener('click',function(e){var b=e.target.closest('[data-k]');if(!b||busyPin)return;var k=b.getAttribute('data-k');if(k==='clr')lockBuf='';else if(k==='del')lockBuf=lockBuf.slice(0,-1);else if(lockBuf.length<(S.settings.pinLen||6))lockBuf+=k;dots();
  if(lockBuf.length===(S.settings.pinLen||4)){var bam=lockBuf;busyPin=true;pinCheck(bam).then(function(ok){busyPin=false;if(ok)el.remove();else{lockBuf='';dots();}},function(){busyPin=false;lockBuf='';dots();});}});
}
var hiddenAt=0;
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='hidden')hiddenAt=Date.now();else if(S.settings.pinHash&&hiddenAt&&Date.now()-hiddenAt>60000)showLock();});
/* 2.41: sang ngày mới thì vẽ lại, vì khoản đã ghi trước ngày tới hạn sẽ vào số dư. Đang mở cửa sổ nhập thì đợi đóng lại */
var DAY='';
function dayTick(){var d=todayStr();if(!DAY){DAY=d;return;}if(d===DAY||document.visibilityState==='hidden'||!S.accounts.length||E||restoring)return;if($$('#layers > :not(#lock)').length)return;DAY=d;CLOTS=null;render();}
document.addEventListener('visibilitychange',dayTick);window.addEventListener('pageshow',dayTick);setInterval(dayTick,60000);

/* ================= Sổ Tiền 2.0 ================= */
var FOR_WHO=['Cả nhà','Bản thân','Vợ','Con','Bố mẹ'];
var RECON_SMALL=300000;   /* chênh lệch đối chiếu dưới mức này tự ghi chú */
var DEFAULT_FUNDS=[['emergency','Quỹ khẩn cấp',0],['sinking','Tết và hiếu hỉ',0],['sinking','Học phí đóng kỳ và bảo hiểm',0],['sinking','Du lịch và mua sắm lớn',0]];

/* ================= Sổ Tiền 2.5: kỳ áp dụng, bù chéo linh hoạt, cảnh báo giữa kỳ, chốt kỳ ================= */
/* Màn ghi: chọn kỳ tính ngân sách khi khoản chi rơi vào vài ngày quanh ngày lương */
function bpRow(){
 var own=function(x){return !!(E.id&&x.overFund&&x.linkedId===E.id);}; /* phần vượt quỹ của chính khoản đang sửa */
 if(!E||E.type!=='expense'||E.fundId||!validYMD(E.date))return '';var c=catById(E.categoryId);if(!catShift(c)&&!E.bshift)return '';
 var nr=bpNear(E.date);var nearS=nr.s,nearE=nr.e;
 if(!nearS&&!nearE&&!E.bshift)return '';
 var opts=[];if(nearS||E.bshift<0)opts.push([-1,'Kỳ trước']);opts.push([0,'Kỳ này']);if(nearE||E.bshift>0)opts.push([1,'Kỳ sau']);
 var bd=bDater();var eff=bd({type:'expense',date:E.date,bshift:(Number(E.bshift)||((E.bshiftPicked||E.bshift0===0)?0:null)),categoryId:E.categoryId,fundId:E.fundId});var info,dup='';
 var shown=Number(E.bshift)||0;if(!shown&&eff!==E.date)shown=eff>E.date?1:-1; /* dữ liệu cũ dời ngầm: hiện đúng lựa chọn đang áp dụng */
 if(shown>0&&!opts.some(function(o){return o[0]===1;}))opts.push([1,'Kỳ sau']);
 if(eff===PENDING){info='Tính vào kỳ lương kế tiếp (khi ghi khoản lương của kỳ đó).';if(c){var sp=liveTx().filter(function(x){return x.type==='expense'&&!x.fundId&&x.id!==E.id&&!own(x)&&x.categoryId===E.categoryId&&bd(x)===PENDING;});if(sp.length)dup=' <span class="exp">Kỳ kế tiếp đã có '+esc(c.name)+' '+sp.map(function(x){return fmtDM(x.date)+' ('+grp(x.amount)+')';}).join(', ')+' đang chờ. Nếu khoản này cho kỳ khác, chọn lại.</span>';}}
 else{var tc=cycleAt(eff);info='Tính vào ngân sách kỳ '+fmtDM(tc.from)+' – '+fmtDM(tc.to)+(closingFor(tc)?' (kỳ đã chốt: màn Chốt kỳ sẽ báo phần chênh)':'')+'.'+((tc.late&&!(Number(E.bshift)<0))?' Lương kỳ mới chưa ghi: nếu ghi lương với ngày trước hoặc đúng ngày này thì khoản sẽ sang kỳ mới; muốn giữ ở kỳ đang kết thúc thì chọn Kỳ trước.':'');
  if(c){var same=liveTx().filter(function(x){if(x.type!=='expense'||x.fundId||x.id===E.id||own(x)||x.categoryId!==E.categoryId)return false;var xd=bd(x);return xd>=tc.from&&xd<=tc.to;});
   var typ=1;prevCycles(tc,3).forEach(function(pc){var k=0;liveTx().forEach(function(x){if(x.type==='expense'&&!x.fundId&&x.categoryId===E.categoryId&&x.id!==E.id&&!own(x)){var xd=bd(x);if(xd>=pc.from&&xd<=pc.to)k++;}});if(k>typ)typ=k;}); /* hạng mục thường có nhiều khoản mỗi kỳ (biếu hai bên) thì chỉ báo khi đã đủ số khoản đó */
   if(same.length>=typ)dup=' <span class="exp">Kỳ đó đã có '+esc(c.name)+' '+same.map(function(x){return fmtDM(x.date)+' ('+grp(x.amount)+')';}).join(', ')+'. Nếu khoản này cho kỳ khác, chọn lại.</span>';}}
 return '<div class="frow"><span class="lbl">Tính vào</span><span class="seg mini">'+opts.map(function(o){return '<button class="'+(shown===o[0]?'on':'')+'" data-act="e-bshift" data-v="'+o[0]+'">'+o[1]+'</button>';}).join('')+'</span></div><div class="bp-note">'+info+dup+'</div>';
}
/* Mức cảnh báo: 0 bình thường, 1 chú ý, 2 vượt, 3 nhóm vượt nhưng tổng linh hoạt còn trong trần (đang bù từ nhóm khác).
   Thiết yếu: 95% chú ý. Linh hoạt: 7 ngày đầu chú ý khi ≥ 50% trần; sau đó khi ≥ 80% hoặc % đã chi vượt % ngày đã qua hơn 15 điểm và chênh từ 1 tr (nhóm nhỏ: 1/6 trần). */
var ALERT_SEV={1:1,3:2,2:3};
function alertText(a,pi,st){
 if(a.level===2)return '<b class="exp">'+esc(a.label)+'</b> '+(a.cap>0?'vượt '+grp(a.spent-a.cap)+' ('+grp(a.spent)+' / '+grp(a.cap)+')':'phát sinh '+grp(a.spent));
 if(a.level===3)return '<b class="cam">'+esc(a.label)+'</b> '+(a.cap>0?'vượt '+grp(a.spent-a.cap):'phát sinh '+grp(a.spent))+', đang bù từ nhóm khác (tổng linh hoạt còn '+grp(st.cap.flex-st.flex)+')';
 return '<b>'+esc(a.label)+'</b> đã chi '+Math.round(a.spent/a.cap*100)+'% trần ('+grp(a.spent)+' / '+grp(a.cap)+')'+(a.key!=='TY'?' sau '+pi.day+'/'+pi.total+' ngày ('+Math.round(pi.p*100)+'%)':'');
}
function homeAlerts(st){
 var A=budgetAlerts(st);if(!A.list.length)return '';var seen=((S.settings.alertSeen||{})[st.cy.from])||{};
 var fresh=A.list.filter(function(a){return ALERT_SEV[a.level]>(ALERT_SEV[seen[a.key]]||0);});if(!fresh.length)return '';
 var top=A.list.some(function(a){return a.level===2;});var cam=A.list.some(function(a){return a.level===3;});
 return '<div class="notice col"><b>'+(top?'Chi vượt trần':cam?'Có nhóm vượt trần, đang bù từ nhóm khác':'Chú ý tốc độ chi')+'</b><ul class="al-list">'+A.list.map(function(a){return '<li>'+alertText(a,A.pi,st)+'</li>';}).join('')+'</ul><button class="btn sm" data-act="alert-seen">Đã xem</button></div>';
}
function meterMark(spent,cap,pi,lv){var pctv=cap>0?Math.min(100,Math.round(spent/cap*100)):(spent>0?100:0);var cls=lv===2?' over':lv===3?' cam':lv===1?' warn':(spent>cap?' over':'');return '<div class="meter'+cls+'"><i style="width:'+pctv+'%"></i>'+(pi&&pi.p<1?'<b class="tm" style="left:'+Math.round(pi.p*100)+'%" title="hôm nay"></b>':'')+'</div>';}

/* ---------- Chốt kỳ ---------- */
function closeNotice(){var p=closeDue();if(!p)return '';return '<button class="notice" data-act="close-open" data-from="'+p.from+'">📒 Kỳ lương '+fmtDM(p.from)+' – '+fmtDM(p.to)+' đã xong. Chạm để chốt kỳ: xem dư, vượt và số nên chuyển trả thẻ.</button>';}
function closeRow(label,spent,cap,cls){var d=cap-spent;return '<div class="kv"><span>'+label+'</span><b class="'+(cls||(d<0?'exp':''))+'" style="white-space:nowrap">'+grp(spent)+' / '+grp(cap)+'<small style="display:block;font-weight:400;font-size:13px">'+(d<0?'vượt '+grp(-d):'dư '+grp(d))+'</small></b></div>';}
function subClose(){
 var from=UI.closeFrom;var back=UI.closeBack||null;var hd=subHeader('Chốt kỳ lương',back==='budget'?'Ngân sách':null,back);
 if(!from)return hd+'<p class="empty">Không có kỳ cần chốt.</p>';
 var cy=cycleAt(from);var st=budgetStatus(cy);var b=budget();var snap=closingFor(cy);var cur=cycleAt();var isCur=cy.from===cur.from;
 var K=capsOf(st,snap);var res=cyResult(st,snap);var flexOk=st.flex<=K.flex;var payoff=hotCard()>0;var pre=preV2(cy);var room=res>0&&!pre&&!payoff?fundRoom().soft:null,can=room==null?res:Math.min(res,room);
 var h=hd+'<div class="prose"><p>Kỳ <b>'+fmtD(cy.from)+' – '+fmtD(cy.to)+'</b>'+(isCur?' (đang diễn ra, số còn thay đổi)':'')+(snap?'. Đã chốt ngày '+fmtD(snap.closedDay||snap.closedAt.slice(0,10))+'.':'')+'</p></div>';
 if(snap&&(snap.from!==cy.from||snap.to!==cy.to))h+='<div class="notice col"><b>Kỳ đã đổi ngày sau khi chốt</b><span>Lúc chốt: '+fmtD(snap.from)+' – '+fmtD(snap.to)+'. Nay: '+fmtD(cy.from)+' – '+fmtD(cy.to)+' (do sửa ngày lương). Bấm Chốt lại để cập nhật.</span>'+(dN0(st,snap)?'':'<button class="btn sm" data-act="close-save" data-from="'+cy.from+'">Chốt lại theo số hiện tại</button>')+'</div>';
 if(snap){var dN=Math.round(st.need)-snap.need,dF=Math.round(st.flex)-snap.flex;if(dN||dF)h+='<div class="notice col"><b>Đã sửa giao dịch sau khi chốt</b><span>So với lúc chốt: Thiết yếu '+(dN>=0?'+':'−')+grp(Math.abs(dN))+', Linh hoạt '+(dF>=0?'+':'−')+grp(Math.abs(dF))+'. Kết quả lúc chốt là '+(snap.result>=0?'dư ':'vượt ')+grp(Math.abs(snap.result))+'; việc đã làm theo kết quả đó giữ nguyên. Phần chênh nếu cần thì cân đối ở kỳ hiện tại.</span><button class="btn sm" data-act="close-save" data-from="'+cy.from+'">Chốt lại theo số hiện tại</button></div>';}
 h+='<div class="card" style="padding:12px 14px"><div class="hero-label">'+(res>=0?'Thiết yếu và Linh hoạt còn dư':'Thiết yếu và Linh hoạt chi vượt')+'</div><div class="close-res '+(res<0?'exp':'inc')+'">'+fmtMoney(Math.abs(res))+'</div>'+
  (res>0&&!pre?'<p class="hint" style="margin:4px 0 0">'+(payoff?'Nên dùng '+grp(res)+' trả phần nợ thẻ đã quá hạn.':can>=1e5?allocText(can)+(can<res?' Chỉ tính '+grp(can)+' vì phải chừa đủ tiền chi và trả nợ tới ngày lương.':''):'Tiền đang có vừa đủ hoặc còn thiếu để chi và trả nợ tới ngày lương, nên chưa cần nạp phần dư này vào quỹ.')+' Kỳ mới mỗi nhóm bắt đầu lại đúng trần, không cộng dồn.</p>':'')+
  (res<0?'<p class="hint" style="margin:4px 0 0">Phần vượt không trừ vào kỳ sau. Trong kỳ, các khoản Thiết yếu và Linh hoạt chi bằng thẻ tín dụng là '+grp(st.card)+(st.card>0?': phần vượt nhiều khả năng đã làm nợ thẻ tăng tới '+grp(Math.min(-res,st.card))+'.':'.')+'</p>':'')+
  (res>0&&!pre&&payoff?'<div class="btnrow" style="margin:8px 0 0"><button class="btn sm" data-act="more" data-sub="debtplan">Mở kế hoạch trả thẻ</button></div>':'')+(res>0&&!pre&&!payoff?'<div class="btnrow" style="margin:8px 0 0"><button class="btn sm" data-act="more" data-sub="funds">Mở Quỹ</button></div>':'')+'</div>';
 var an=avgNeed(cy,3);
 h+='<h2>Từng mục</h2><div class="card">'+closeRow('Thiết yếu',st.need,K.need)+(an?'<div class="kv bsub"><span>Trung bình '+an.n+' kỳ đủ tháng trước</span><b>'+grp(an.avg)+'</b></div>':'')+closeRow('Linh hoạt (tổng)',st.flex,K.flex)+
  GROUPS.map(function(g){var sp=st.groups[g[0]]||0,cp=(K.groups||{})[g[0]]||0;if(!sp&&!cp)return '';return closeRow('· '+g[1],sp,cp,sp>cp?(flexOk?'cam':'exp'):'');}).join('')+
  '<div class="kv"><span>Trả nợ vay</span><b>'+grp(st.debt)+' / '+grp(K.debt)+' theo lịch</b></div>'+(st.fund?'<div class="kv"><span>Chi từ quỹ (ngoài ngân sách)</span><b>'+grp(st.fund)+'</b></div>':'')+
  ((st.shiftIn||st.shiftOut||st.pending)?'<div class="kv"><span>Khoản tính theo kỳ áp dụng</span><b><small>'+(st.shiftIn?'từ kỳ khác +'+grp(st.shiftIn)+' ':'')+(st.shiftOut?'sang kỳ khác −'+grp(st.shiftOut)+' ':'')+(st.pending?'chờ kỳ sau −'+grp(st.pending):'')+'</small></b></div>':'')+'</div>';
 var sg=trendSuggest(cy);
 if(sg.length)h+='<h2>Gợi ý chỉnh trần</h2><div class="card">'+sg.map(function(x){return '<div class="kv"><span>'+(x.up?'⬆️ ':'⬇️ ')+x.txt+'</span>'+(x.act==='bud-plan'?'<button class="btn sm" data-act="bud-plan" data-id="'+esc(x.id)+'">Sửa</button>':'<button class="btn sm" data-act="budget-edit">Sửa</button>')+'</div>';}).join('')+'</div><p class="hint">Tính 6 kỳ đủ tháng gần nhất (bỏ kỳ quá ngắn), kể cả các kỳ trước khi đặt ngân sách, so với trần hiện tại. Khoản đóng sát ngày lương đã tính theo kỳ áp dụng.</p>';
 if(pre)h+='<p class="hint">Kỳ này trước khi đặt ngân sách: chỉ để tham khảo, so với trần hiện tại, không cần chốt.</p>';
 if(!isCur&&!pre&&!snap)h+='<div class="btnrow"><button class="btn primary" data-act="close-save" data-from="'+cy.from+'">Chốt kỳ</button></div>';
 h+='<p class="hint">Chốt kỳ lưu lại kết quả kỳ này để xem về sau. Sửa giao dịch của kỳ đã chốt thì app báo phần chênh, không tự tính lại việc đã làm.</p>';
 return h;
}
/* Danh sách các kỳ trước trên màn Ngân sách */
function closeList(cy){var ps=prevCycles(cy,6);var first=liveTx().reduce(function(m,t){return t.type==='expense'&&(!m||t.date<m)?t.date:m;},null);ps=ps.filter(function(p){return first&&p.to>=first;});if(!ps.length)return '';var cl=closings();
 return '<h2>Các kỳ trước</h2><div class="card">'+ps.map(function(p){var st=budgetStatus(p);var sn=closingFor(p);var res=cyResult(st,sn);var amended=sn&&(Math.round(st.need)!==sn.need||Math.round(st.flex)!==sn.flex);
  return '<button class="kv" data-act="close-open" data-from="'+p.from+'" data-back="budget"><span>'+fmtDM(p.from)+' – '+fmtDM(p.to)+'<small style="display:block;color:var(--ink3);font-size:12px">'+(sn?(amended?'đã chốt, sửa sau khi chốt':'đã chốt'):(!preV2(p)?'chưa chốt':'trước khi đặt ngân sách'))+'</small></span><b class="'+(res<0?'exp':'inc')+'">'+(res<0?'vượt ':'dư ')+grp(Math.abs(res))+'</b></button>';}).join('')+'</div>';}

/* ---------- 2.17: ba kiểu quỹ, quỹ không âm ----------
   em: khẩn cấp. date: có ngày cần, gắn với Khoản định kỳ hoặc Khoản chi lớn. slow: để dành dần, chưa rõ ngày.
   Quỹ có gắn khoản thì luôn là "có ngày cần". Chưa chọn kiểu: quỹ Tết là có ngày cần, còn lại là để dành dần. */
/* Áp dụng vào khoản t (t.amount đang là tổng số tiền, t.fundId đã gán) và khoản phần vượt kid đang có. Trả về khoản phần vượt phải ghi (mới, sửa hoặc xóa) hoặc null. */
function regroup(t,kid,old,now){
 var f=t.type==='expense'&&t.fundId?fundById(t.fundId):null;var p=f?splitPlan(f,t.amount,old,t.id):{a:t.amount,b:0};
 if(f&&p.a<=0){t.fundId=null;t.overFund=f.id;p={a:t.amount,b:0};} /* quỹ không còn tiền: cả khoản tính vào ngân sách kỳ */
 if(t.deletedAt)p={a:t.amount,b:0};
 t.amount=p.a;
 if(!p.b){if(kid){kid.deletedAt=now;kid.updatedAt=now;kid.synced=0;}return kid||null;}
 var c=kid||{id:uid(),createdAt:now,source:t.source||'app',deletedAt:null};
 Object.assign(c,{type:'expense',amount:p.b,date:t.date,accountId:t.accountId,toAccountId:null,categoryId:t.categoryId,person:null,note:t.note||'',forWho:t.forWho||null,need:t.need||null,freq:t.freq||null,fundId:null,overFund:f.id,bshift:null,event:t.event||'',linkedId:t.id,updatedAt:now,synced:0});
 if(t.hist)c.hist=t.hist;return c;}
function fundSeenSet(id,on){var m=Object.assign({},fundSeenMap()),x=fundGapList().filter(function(y){return y.f.id===id;})[0];if(on&&x)m[id]=fundGapMark(x);else delete m[id];return setSetting('fundSeen',{cy:cycleAt().from,m:m}).then(render,function(){toast('Không lưu được',true);});}
function homeFundGap(){var l=fundGapList(),m=fundSeenMap(),hid=l.filter(function(x){return fundGapSeen(x,m);}),op=!!UI.fgapAll,vis=l.filter(function(x){return hid.indexOf(x)<0;});if(!l.length)return '';
 var row=function(x,h){return '<div class="fgap-r'+(h?' off':'')+'"><button data-act="fund-open" data-id="'+x.f.id+'"><span>'+esc(x.f.name)+'</span>'+(x.a?'<small class="'+x.c+'">'+x.a.t+'</small><small class="muted">'+x.a.s+'</small>':'<small class="'+x.c+'">'+x.s.t+'</small>')+'</button><button class="fgap-x" data-act="'+(h?'fgap-back':'fgap-seen')+'" data-id="'+x.f.id+'" aria-label="'+(h?'Hiện lại ':'Đã xem, ẩn ')+esc(x.f.name)+'">'+(h?'Hiện lại':'Đã xem')+'</button></div>';};
 return '<div class="card fgap">'+(vis.length||op?'<div class="fgap-h"><span>Quỹ cần xử lý</span></div>':'')+vis.map(function(x){return row(x);}).join('')+(op?hid.map(function(x){return row(x,1);}).join(''):'')+(hid.length?'<button class="fgap-m" data-act="fgap-all" aria-expanded="'+op+'"><span>Đã ẩn '+hid.length+' quỹ'+(vis.length||op?'':' cần xử lý')+'</span><b>'+(op?'Thu gọn':'Xem lại')+'</b></button>':'')+'</div>';}
function roomText(r){return r.soft==null?'':r.soft>=1e5?'Có thể nạp hôm nay: <b>'+grp(Math.floor(r.soft/1e4)*1e4)+'</b>, sau khi chừa đủ tiền chi tới ngày lương '+fmtDM(r.payday)+', trả vay và trả thẻ.':r.raw<=-1e5?'<b>Hôm nay chưa nên nạp</b>: tiền đang có còn thiếu khoảng '+upTr(-r.raw)+' để chi tới ngày lương '+fmtDM(r.payday)+', trả vay và trả thẻ.':'<b>Hôm nay chưa nên nạp</b>: tiền đang có vừa đủ chi tới ngày lương '+fmtDM(r.payday)+', trả vay và trả thẻ.';}
/* Kiểm tra trước khi nạp d vào quỹ: quá tiền thật thì chặn, quá mức nên nạp thì hỏi lại rồi gọi go(v). null: nạp được */
function roomCheck(d,v,go,free){if(!(d>0))return null;var r=fundRoom();if(d>r.hard)return toast('Tiền đang có chưa nằm trong quỹ chỉ còn '+grp(r.hard)+', không nạp hơn được',true),false;
 if(v._room||r.soft==null||d-(free||0)-r.soft<1e5)return null; /* free: phần nạp cho khoản tới hạn trước ngày lương, số nên nạp đã trừ sẵn rồi */
 return confirmBox('Nạp nhiều hơn mức nên nạp?',roomText(r)+' Nạp '+grp(d)+' thì từ nay tới ngày lương sẽ thiếu tiền hoặc phải rút quỹ ra lại.','Vẫn nạp').then(function(ok){if(!ok)return false;v._room=1;return go(v);});}
/* Ghi nạp/rút quỹ. Mục có x.from (mã tài khoản) và quỹ gắn tài khoản thật: ghi kèm khoản Chuyển giữa x.from và tài khoản quỹ (m.xferId trỏ tới khoản chuyển đó). */
function fundXferTx(f,amount,other,date,note,now){return {id:uid(),type:'transfer',amount:Math.abs(Math.round(amount)),date:date,accountId:amount>0?other:f.accountId,toAccountId:amount>0?f.accountId:other,categoryId:null,person:null,note:note,source:'app',createdAt:now,updatedAt:now,deletedAt:null,synced:0};}
/* st: mục cài đặt ghi cùng lúc với khoản nạp, hỏng thì hỏng cả hai */
function addFundMoves(list,tx,st){var now=nowIso();var xts=[];var arr=list.filter(function(x){return x.amount;}).map(function(x){var m={id:uid(),fundId:x.fundId,date:x.date||todayStr(),amount:Math.round(x.amount),source:x.source||'manual',note:x.note||'',txId:x.txId||null,pairId:x.pairId||null,createdAt:now,updatedAt:now,deletedAt:null,synced:0};
  var f=fundById(x.fundId);if(f&&f.accountId&&x.from&&x.from!==f.accountId&&accById(f.accountId)&&accById(x.from)){var xt=fundXferTx(f,m.amount,x.from,m.date,(m.amount>0?'Nạp ':'Rút từ ')+f.name+(m.note?' · '+m.note:''),now);xts.push(xt);m.xferId=xt.id;}return m;});
 if(!arr.length)return tx?markSplit(tx):Promise.resolve();arr.forEach(function(m){S.fundMoves.push(m);});xts.forEach(function(x){S.transactions.push(x);});if(xts.length)sortTx();var sd=tx?tx.splitDone:0;if(tx)tx.splitDone=true;
 var tw=xts.slice();if(tx)tw.push(tx);
 return (tw.length||st?DBX.multiPut(Object.assign({fundmoves:arr},tw.length?{transactions:tw}:{},st?{settings:[st]}:{})):DBX.bulkPut('fundmoves',arr)).then(function(){if(st)S.settings[st.key]=st.value;if(tx)return collectMark().catch(function(){}).then(render);},function(e){arr.forEach(function(m){var i=S.fundMoves.indexOf(m);if(i>=0)S.fundMoves.splice(i,1);});xts.forEach(function(x){var i=S.transactions.indexOf(x);if(i>=0)S.transactions.splice(i,1);});if(tx)tx.splitDone=sd;throw e;});}

/* ---------- Khoản vay ---------- */
function interestCat(){var c=catByName('expense','lai vay ngan hang');return c?Promise.resolve(c):fallbackCategory('expense');}

/* ---------- Giao dịch điều chỉnh ---------- */
function mkAdjust(accId,diff,note,date){
 if(!diff)return Promise.resolve(null);var now=nowIso();
 var t={id:uid(),type:'adjust',adj:diff<0?-1:1,amount:Math.abs(Math.round(diff)),date:date||todayStr(),accountId:accId,toAccountId:null,categoryId:null,person:null,note:note||'',source:'app',createdAt:now,updatedAt:now,deletedAt:null,synced:0};
 S.transactions.push(t);sortTx();return DBX.put('transactions',t).then(function(){return t;},function(e){var i=S.transactions.indexOf(t);if(i>=0)S.transactions.splice(i,1);throw e;});
}

/* ---------- Nâng cấp lên 2.0 ---------- */
function buildCatsV2(startOrder,now){
 var arr=[];var order=startOrder||0;
 ['expense','income'].forEach(function(kind){DEFAULT_CATS[kind].forEach(function(p){
  var pid=uid();arr.push({id:pid,parentId:null,kind:kind,name:p[1],icon:p[0],forWho:p[3]||null,archived:false,sortOrder:order++,createdAt:now,v2:true});
  p[2].forEach(function(c){var o={id:uid(),parentId:pid,kind:kind,name:c[0],icon:'',archived:false,sortOrder:order++,createdAt:now,v2:true};
   if(kind==='expense'){o.need=c[1];o.freq=c[2];o.group=c[3]||null;o.forWho=c[4]||p[3]||null;}else if(c[1])o.role=c[1];arr.push(o);});
 });});
 return arr;
}
function migrate22(){
 if(S.settings.quick22)return Promise.resolve();
 var q=S.settings.quick||[];
 var keep=q.filter(function(x){return !DEFAULT_QUICK.some(function(d){var c=catByName('expense',d[2]);return c&&c.id===x.categoryId&&d[0]===x.icon&&d[1]===x.label&&(Number(x.amount)||0)===d[3]&&!x.accountId;});});
 return (keep.length!==q.length?setSetting('quick',keep):Promise.resolve()).then(function(){return setSetting('quick22',true);}).catch(function(){});
}
function migrate20(){
 if(S.settings.v20)return Promise.resolve();
 var now=nowIso();var w=[],ps=[];
 if(!S.categories.some(function(c){return c.v2;})){
  S.categories.forEach(function(c){if(!c.archived){c.archived=true;c.updatedAt=now;w.push(c);}});
  var add=buildCatsV2(S.categories.length,now);add.forEach(function(c){S.categories.push(c);w.push(c);});
 }
 if(w.length)ps.push(DBX.bulkPut('categories',w));
 /* Quy tắc hoàn tiền thẻ gắn hạng mục cũ: chuyển sang hạng mục mới cùng tên (nếu có); hạng mục cũ ghi mapTo để giao dịch cũ vẫn khớp quy tắc */
 var newByName={};S.categories.forEach(function(c){if(c.v2&&!c.archived&&c.kind==='expense'){var k=stripVN(c.name);if(!newByName[k])newByName[k]=c;}});
 var mw=[];S.categories.forEach(function(c){if(!c.v2&&c.kind==='expense'&&!c.mapTo){var nc=newByName[stripVN(c.name)];if(nc){c.mapTo=nc.id;mw.push(c);}}});if(mw.length)ps.push(DBX.bulkPut('categories',mw));
 var aw=[];S.accounts.forEach(function(a){if(a.type!=='credit'||!a.card||!a.card.rules)return;var ch=false;a.card.rules.forEach(function(r){if(r.scope==='all')return;var oc=catById(r.scope);if(oc&&!oc.v2){var nc=newByName[stripVN(oc.name)];if(nc){r.scope=nc.id;ch=true;}else{r.needsPick=true;ch=true;}}});if(ch){a.updatedAt=now;aw.push(a);}});
 if(aw.length)ps.push(DBX.bulkPut('accounts',aw));
 if(!S.funds.length){var fs=DEFAULT_FUNDS.map(function(x,i){return {id:uid(),kind:x[0],name:x[1],target:x[2],sortOrder:i,archived:false,createdAt:now,updatedAt:now};});S.funds=fs;ps.push(DBX.bulkPut('funds',fs));}
 return Promise.all(ps).then(function(){
  var q=[];
  if(!S.settings.budget)q.push(setSetting('budget',JSON.parse(JSON.stringify(DEFAULT_BUDGET))));
  if(!S.settings.quick){var qs=DEFAULT_QUICK.map(function(x){var c=catByName('expense',x[2]);return {id:uid(),icon:x[0],label:x[1],categoryId:c?c.id:null,amount:x[3]};}).filter(function(x){return x.categoryId;});q.push(setSetting('quick',qs));}
  q.push(setSetting('v20',true));
  return Promise.all(q);
 });
}
/* Nạp tài khoản đầu kỳ từ seed.js (dữ liệu riêng, không nằm trong mã app) */
function seedReady(){return !!(window.SOTIEN_SEED&&Array.isArray(window.SOTIEN_SEED.accounts));}
function applySeed(){
 var sd=window.SOTIEN_SEED;var now=nowIso();var used={};S.transactions.forEach(function(t){if(!t.deletedAt){used[t.accountId]=1;if(t.toAccountId)used[t.toAccountId]=1;}});
 var byName={};S.accounts.forEach(function(a){if(!a.archived)byName[stripVN(a.name)]=a;});
 var w=[],added=0,updated=0,skip=[];
 sd.accounts.forEach(function(x,i){if(!x||!x.name||!ACC_TYPES[x.type]){skip.push((x&&x.name||'?')+' (loại tài khoản không hợp lệ)');return;}var ex=byName[stripVN(x.name)];
  if(ex&&(used[ex.id]||(ex.openingBalance||0)||ex.type!==x.type)){skip.push(x.name);return;}
  var a=ex||{id:uid(),createdAt:now,inTotal:true,sortOrder:S.accounts.length+i};
  var bal0=typeof x.balance==='number'?Math.round(x.balance):(String(x.balance||'').trim().charAt(0)==='-'?-1:1)*digits(String(x.balance||''));if(!isFinite(bal0))bal0=0;if(x.type==='credit'||x.type==='loan')bal0=-Math.abs(bal0);
  a.name=x.name;a.type=x.type;a.icon=x.icon||a.icon||({cash:'💵',bank:'🏦',ewallet:'📱',savings:'🐷',credit:'💳',loan:'🏦',asset:'🪙',receivable:'🧾'}[x.type]||'💼');a.openingBalance=bal0;a.archived=false;a.note=x.note||'';a.updatedAt=now;
  if(x.loan)a.loan=Object.assign({},x.loan);if(x.card){a.card=JSON.parse(JSON.stringify(x.card));if(!a.card.since)a.card.since=todayStr();}
  if(ex)updated++;else{S.accounts.push(a);added++;}byName[stripVN(a.name)]=a;used[a.id]=1;w.push(a);});
 /* Ẩn tài khoản mặc định trống (chưa có giao dịch, số dư 0) không có trong danh sách đầu kỳ */
 var seedNames={};sd.accounts.forEach(function(x){seedNames[stripVN(x.name)]=1;});
 S.accounts.forEach(function(a){if(!a.archived&&!seedNames[stripVN(a.name)]&&!used[a.id]&&!(a.openingBalance||0)&&DEFAULT_ACCS.some(function(d){return d[1]===a.name;})){a.archived=true;a.updatedAt=now;w.push(a);}});
 var ps=[DBX.bulkPut('accounts',w)];
 if(sd.budget&&typeof sd.budget==='object'){var nb=Object.assign({},budget(),sd.budget);nb.groups=Object.assign({},budget().groups,gFold(sd.budget.groups));nb.items=Object.assign({},(S.settings.budget||{}).items||{});ps.push(setSetting('budget',nb));}
 if(Array.isArray(sd.funds)){var fw=[];sd.funds.forEach(function(x,i){if(!x||!x.name)return;var f=S.funds.filter(function(y){return stripVN(y.name)===stripVN(x.name);})[0];if(!f){f={id:uid(),kind:x.kind==='emergency'?'emergency':'sinking',name:x.name,sortOrder:S.funds.length,archived:false,createdAt:now};S.funds.push(f);}if(x.target!=null&&isFinite(Number(x.target)))f.target=Math.round(Number(x.target));f.updatedAt=now;fw.push(f);});ps.push(DBX.bulkPut('funds',fw));}
 return Promise.all(ps).then(function(){return setSetting('v2start',todayStr());}).then(function(){return {added:added,updated:updated,skipped:skip};});
}

/* ---------- Trang chủ ---------- */
function meterBar(spent,cap){var pctv=cap>0?Math.min(100,Math.round(spent/cap*100)):(spent>0?100:0);var over=spent>cap;return '<div class="meter'+(over?' over':'')+'"><i style="width:'+pctv+'%"></i></div>';}
function groupLine(key,st,pi){var spent=st.groups[key]||0,cap=st.cap.groups[key]||0;if(key==='phithe'&&!spent)return '';var left=cap-spent;var flexOk=st.flex<=st.cap.flex;var lv=pi?alertLevel('grp',spent,cap,pi,flexOk):0;var cls=left<0?(flexOk?'cam':'exp'):'';
 return '<button class="gl" data-act="drill" data-k="hb" data-v="'+key+'"><div class="gl-h"><span>'+GROUP_LABEL[key]+' <i class="go">›</i></span><span class="'+cls+'">'+(left<0?(cap?'vượt ':'phát sinh ')+grp(-left):'còn '+grp(left))+'</span></div>'+(pi?meterMark(spent,cap,pi,lv):meterBar(spent,cap))+'<small>đã chi '+grp(spent)+' / '+grp(cap)+(left<0&&flexOk?' · đang bù từ nhóm khác':'')+'</small></button>';}
/* 2.13: thẻ đầu Trang chủ: số còn được tiêu linh hoạt, vòng tròn % đã chi, thanh có vạch hôm nay. Bấm vào mở màn Ngân sách */
function homeCard(st,pi,lv,still){ /* still: chỉ để xem, dùng ở màn Ngân sách */
 var cy=st.cy,cap=st.cap.flex,q=flexReal(st),left=q.left,over=left<0;
 var pc=cap>0?Math.round(st.flex/cap*100):(st.flex>0?100:0);if(over&&pc<=100)pc=101;if(q.bud>0&&pc>=100)pc=99; /* làm tròn không được nói sai đã vượt hay chưa */
 var day=perDay(left,pi);
 var say=!(cap>0)?'Chưa đặt mức linh hoạt':over?'Đã vượt mức của kỳ này':q.bud===0?'Đã dùng hết mức của kỳ này':left===0?'Tạm dừng các khoản linh hoạt':cy.late?'Chưa có lương kỳ mới':pi.left===1?'Hôm nay là ngày cuối kỳ':day<1000?'Còn chưa tới 1.000 đ/ngày':
  lv===1?(st.flex/cap>pi.p?'Chi nhanh':'Sắp hết')+' · còn '+grp(day)+' đ/ngày':'Mỗi ngày còn khoảng '+grp(day)+' đ';
 var num=(over?'−':'')+grp(left),size=num.length>11?' s':num.length>10?' m':'';
 return (still?'<div class="hcard still':'<button data-act="more" data-sub="budget" class="hcard')+(over?' over':lv===1||q.cut?' warn':'')+'">'+
  '<span class="hc-top"><span>'+(cy.startNoSalary?'Kỳ đầu ':'Kỳ lương ')+fmtDM(cy.from)+' – '+fmtDM(cy.to)+'</span><em>'+(cy.late?'Chờ lương':'Còn '+(cy.daysLeft+1)+' ngày')+(still?'':' ›')+'</em></span>'+
  '<span class="hc-mid"><span><span class="hc-l">Còn được tiêu linh hoạt</span><span class="hc-a'+size+'">'+num+'<small>đ</small></span><span class="hc-say">'+say+'</span></span>'+
  '<svg class="hc-ring" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="35"/>'+(pc>0?'<circle class="p" cx="40" cy="40" r="35" pathLength="100" stroke-dasharray="'+Math.min(100,pc)+' 100" transform="rotate(-90 40 40)"/>':'')+'<text x="40" y="43">'+(cap>0?(pc>999?'>999':pc)+'%':'–')+'</text><text class="t" x="40" y="57">đã chi</text></svg></span>'+
  (q.cut?'<span class="hc-cut">'+(q.bud>0?'Ngân sách còn '+mil(q.bud)+', bớt '+mil(Math.min(q.cut,q.bud))+' vì '+q.why+'.':q.why.charAt(0).toUpperCase()+q.why.slice(1)+'.')+(q.all?' Thiết yếu còn '+dnTr(q.needLeft)+', chỉ chi khoản thật cần.':q.more?' Thiết yếu cũng cần bớt '+mil(q.more)+'.':'')+'</span>':'')+
  (q.no?'<span class="hc-cut hc-no">'+q.no+'</span>':'')+
  meterMark(st.flex,cap,pi,0)+
  '<span class="hc-foot"><span>Đã chi '+grp(st.flex)+' / '+grp(cap)+'</span>'+(cy.late?'':still?'<span class="hc-day">Ngày '+pi.day+'/'+pi.total+'</span>':'<span class="hc-day tap" role="button" data-act="day-cal" aria-label="Ngày '+pi.day+' trên '+pi.total+', xem lịch chi tiêu">Ngày '+pi.day+'/'+pi.total+' ›</span>')+(cy.first?'<span>Kỳ đầu: tính theo '+cy.planDays+' ngày</span>':'')+'</span>'+(still?'</div>':'</button>');
}
function subDayCal(){var td=todayStr(),cy=cycleAt(UI.dcAt||td),k=UI.dcK||'both',st=cycleStarts().starts,h=subHeader('Lịch chi tiêu'),d,i,sel=UI.dcDay,W=['T2','T3','T4','T5','T6','T7','CN'],WD=['Chủ nhật','Thứ hai','Thứ ba','Thứ tư','Thứ năm','Thứ sáu','Thứ bảy'],wd=function(x){return parseYMD(x).getDay();};
 var G=[{k:'flex',c:'dc-f',n:'Linh hoạt'},{k:'need',c:'dc-n',n:'Thiết yếu'}].filter(function(g){return k==='both'||k===g.k;});var bst=budgetStatus(cy),cur=td>=cy.from&&td<=cy.to&&!cy.late,pi=cur?paceInfo(cy):null,q=cur?flexReal(bst):null;G.forEach(function(g){g.o=dayCal(cy,g.k);g.p=cur?dayPace(g.k,g.o,bst,pi,q):null;});
 var prev=st.some(function(x){return x<cy.from;}),next=cy.to<td,outs=G.reduce(function(s,g){return s+g.o.outSum;},0);if(sel!=='out'&&!(/^w/.test(sel)&&sel.slice(1)>=cy.from&&sel.slice(1)<=cy.to)&&!(sel>=cy.from&&sel<=cy.to))sel=td>=cy.from&&td<=cy.to?td:'';if(sel==='out'&&!outs)sel='';
 h+='<div class="seg fcspan">'+[['both','Cả hai'],['flex','Linh hoạt'],['need','Thiết yếu']].map(function(x){return '<button data-act="dc-k" data-v="'+x[0]+'" class="'+(k===x[0]?'on':'')+'" aria-pressed="'+(k===x[0])+'">'+x[1]+'</button>';}).join('')+'</div>';
 var end=cy.to<td?cy.to:td,n=dayDiff(cy.from,end)+1,idle=0;for(d=cy.from;d<=end;d=addDays(d,1))if(!G.some(function(g){return g.o.sum[d];}))idle++;
 h+='<div class="card fcbox"><div class="fcnav"><button data-act="dc-go" data-v="'+addDays(cy.from,-1)+'" aria-label="Kỳ trước"'+(prev?'':' disabled')+'>‹</button><span><b>Kỳ '+fmtDM(cy.from)+' – '+fmtDM(cy.to)+'</b><small>'+(cy.to<td?'Đã xong, '+n+' ngày':'Ngày '+n+'/'+(dayDiff(cy.from,cy.to)+1))+'</small></span><button data-act="dc-go" data-v="'+addDays(cy.to,1)+'" aria-label="Kỳ sau"'+(next?'':' disabled')+'>›</button></div>'+
  G.map(function(g){var P=g.p,say,cl='';if(!P){var c=bst.cap[g.k],l=c-g.o.tot;say=!c?'':l<0?'Vượt '+dcTr(-l):'Dư '+dcTr(l);cl=l<0?'exp':'';}
   else if(!(P.cap>0))say='Chưa đặt mức';else if(P.tot>P.cap){say='Vượt mức '+dcTr(P.tot-P.cap);cl='exp';}else if(P.left<=0&&P.tot<P.cap){say='Đang thiếu tiền';cl='dcw';}else{say=P.near?'Đúng nhịp':(P.diff>0?'Nhanh hơn ':'Chậm hơn ')+dcTr(Math.abs(P.diff));cl=P.diff>0&&!P.near?(P.lv?'dcw':''):'';}
   return '<div class="dcp '+g.c+'"><div><span><i class="dcdot"></i>'+g.n+'</span><b class="'+cl+'">'+say+'</b></div>'+meterMark(g.o.tot,bst.cap[g.k],P&&P.cap>0?{p:P.at}:null,0)+
    '<div><small>Đã chi '+grp(g.o.tot)+(bst.cap[g.k]?' / '+grp(bst.cap[g.k]):'')+'</small>'+(P&&P.cap>0?'<small class="dcpd">'+(P.day>=1000&&pi.left===1?'Hôm nay còn <b>'+grp(P.day)+'</b>':P.day>=1000?'Nên chi <b>'+grp(P.day)+'</b>/ngày':P.left<=0?'Nên tạm dừng':'Còn chưa tới 1.000 đ/ngày')+'</small>':'')+'</div>'+
    (P&&P.big?'<small class="dcb">Có '+P.bigN+' khoản lớn, '+dcTr(P.big)+', để riêng khi so nhanh chậm</small>':'')+(P&&P.cut>=1e3?'<small class="dcb">Đã bớt '+dcTr(P.cut)+' vì '+P.why+'</small>':'')+'</div>';}).join('')+'<p class="dcn">'+(cur?'Vạch xanh là mức nếu chi đều. Còn '+pi.left+' ngày.':idle?idle+' ngày không chi':'Ngày nào cũng có chi')+'</p>';
 h+='<div class="dcal dc8">'+W.concat('Tuần').map(function(x){return '<small>'+x+'</small>';}).join('');var w0=cy.from;
 /* cột tuần: % so với cả mức của kỳ. Tuần đã qua: đã chi. Tuần này (2.40.1): số còn lại nên chi từ giờ tới hết tuần; tuần chưa tới: nên chi */
 var wk=function(a,b){var ds=[],x,past=0,fut=0;for(x=a;x<=b;x=addDays(x,1)){ds.push(x);if(x<=td)past++;if(x>=td)fut++;}
  return {a:a,b:b,n:ds.length,past:past,fut:fut,g:G.map(function(g){var c=bst.cap[g.k],v=ds.reduce(function(t,x){return t+(g.o.sum[x]||0);},0),pl=g.p?g.p.day*fut:0;return {g:g,cap:c,v:v,pl:pl};})};};
 var pct=function(v,c){var q=v/c*100;return q>0&&q<1?'<1%':Math.round(q)+'%';};
 var wcell=function(a,b){var w=wk(a,b),ft=!w.past,now=cur&&w.past>0&&w.fut>0,m=ft||now;return '<button data-act="dc-day" data-v="w'+a+'" class="wk'+(ft?' ft':'')+(sel==='w'+a?' on':'')+'" aria-pressed="'+(sel==='w'+a)+'" aria-label="Tuần '+fmtDM(a)+' đến '+fmtDM(b)+', '+w.g.map(function(z){return z.g.n.toLowerCase()+(now?' còn lại nên chi '+grp(z.pl):ft?' nên chi '+grp(z.pl):' đã chi '+grp(z.v))+' đồng';}).join(', ')+'"><b>'+(now?'Còn lại':w.n+' ngày')+'</b>'+w.g.map(function(z){var u=m?z.pl:z.v;return '<i class="'+z.g.c+(ft?' pl':' wp')+'">'+(!(z.cap>0)||(!m&&!(u>0))?'–':!(u>0)?'0đ':m?dayShort(u):pct(u,z.cap))+'</i>';}).join('')+'</button>';};for(i=(wd(cy.from)+6)%7;i>0;i--)h+='<span></span>';
 for(d=cy.from;d<=cy.to;d=addDays(d,1)){var on=G.filter(function(g){return g.o.sum[d];}),ft=d>td&&!on.length;
  h+='<button data-act="dc-day" data-v="'+d+'" class="'+(ft?'ft':'')+(d===td?' td':'')+(d===sel?' on':'')+'" aria-pressed="'+(d===sel)+'" aria-label="'+fmtD(d)+', '+(on.length?on.map(function(g){return g.n.toLowerCase()+' '+grp(g.o.sum[d])+' đồng';}).join(', '):ft?'chưa tới':'không chi')+'"><b>'+(d===cy.from||d.slice(8)==='01'?fmtDM(d):Number(d.slice(8)))+'</b>'+G.map(function(g){var v=g.o.sum[d];return ft?'<i></i>':v?'<i class="'+g.c+' d'+dayLv(v,g.o.max)+'">'+dayShort(v)+'</i>':'<i class="no">–</i>';}).join('')+'</button>';if(wd(d)===0||d===cy.to){if(wd(d)!==0)for(i=wd(d);i<7;i++)h+='<span></span>';h+=wcell(w0,d);w0=addDays(d,1);}}
 h+='</div><p class="hint">'+'Cột Tuần: đã chi bao nhiêu phần trăm mức cả kỳ'+(cur?'; tuần này là số còn lại nên chi, tuần chưa tới là số nên chi':'')+'. Không gồm trả nợ vay và chi từ quỹ.</p></div>';
 if(outs)h+='<button class="notice" data-act="dc-day" data-v="out">Có '+grp(outs)+' đ chi ngoài các ngày này nhưng tính vào kỳ này. Chạm để xem.</button>';
 if(/^w/.test(sel)){var wa=sel.slice(1),wb=wa;while(wd(wb)!==0&&wb<cy.to)wb=addDays(wb,1);var ww=wk(wa,wb);
  h+='<h2 id="dc-l">Tuần '+fmtDM(wa)+' – '+fmtDM(wb)+'</h2><div class="card">'+ww.g.map(function(z){var pc=function(v){return z.cap>0&&v>0?' ('+pct(v,z.cap)+')':'';},pl=(z.pl>0?dcTr(z.pl):'0 đ')+pc(z.pl);return '<div class="kv dcwk '+z.g.c+'"><span><i class="dcdot"></i>'+z.g.n+(ww.past&&ww.fut&&z.g.p?'<small>'+(ww.fut>1?'Từ giờ tới hết '+fmtDM(wb):'Hôm nay')+' nên chi '+pl+'</small>':'')+'</span><b>'+(ww.past?grp(z.v)+' đ'+pc(z.v):'Nên chi '+pl)+'</b></div>';}).join('')+'</div>';}
 else if(sel){var L=G.map(function(g){var l=(sel==='out'?g.o.out:g.o.by[sel]||[]).slice().sort(function(a,b){return b.amount-a.amount;});return {g:g,l:l,t:l.reduce(function(s,x){return s+x.amount;},0)};}).filter(function(x){return x.l.length;});
  h+='<h2 id="dc-l">'+(sel==='out'?'Chi ngoài các ngày của kỳ':WD[wd(sel)]+', '+fmtDM(sel)+(sel===td?' (hôm nay)':''))+'</h2>';
  L.forEach(function(x){h+='<div class="card dcg"><div class="kv '+x.g.c+'"><span><i class="dcdot"></i>'+x.g.n+'</span><b>'+grp(x.t)+' đ</b></div>'+x.l.map(function(t){return txRow(t,sel==='out');}).join('')+'</div>';});
  if(!L.length)h+='<p class="hint">'+(sel>td?'Ngày này chưa tới.':'Không có khoản '+(k==='both'?'linh hoạt hay thiết yếu':G[0].n.toLowerCase())+' nào.')+'</p>';}
 else h+='<p class="hint">Chạm một ngày để xem các khoản đã chi.</p>';
 return h;}
/* Thưởng đang trông vào và số thiếu nếu không có thưởng thì ghi ở khung xanh ngay dưới (flexReal.no), ở đây không nhắc lại */
function homePayGap(){
 var g=payGap();if(!g||!g.lv)return '';var d=fmtDM(g.pay),seen=S.settings.payGapSeen||{},go='<button class="btn sm" data-act="more" data-sub="debtplan">Xem cách tính</button>';
 if(g.lv===1&&seen.from===cycleAt().from&&g.short-(seen.short||0)<2e5)return '<button class="notice" data-act="more" data-sub="debtplan">⚠️ <span>Tiền thẻ kỳ sau còn thiếu '+upTr(g.short)+(g.max>=1e5?'. Tới '+d+' nên chi tối đa '+dnTr(g.max):'')+'</span></button>';
 var lim=g.max>=1e5?'Muốn khỏi thiếu, từ nay tới '+d+' chi tối đa <b>'+dnTr(g.max)+'</b> thay vì '+mil(g.plan)+' còn lại trong ngân sách, kể cả quẹt thẻ.':g.rest>=1e5?'Từ nay không chi gì thì vẫn thiếu '+upTr(g.rest)+'.':g.rest>=1?'Từ nay không chi gì thì vẫn thiếu một ít, dưới 100.000 đ.':'Từ nay gần như không chi gì thì mới vừa đủ.';
 if(g.lv===1)return '<div class="notice col"><b>Đủ tiền tới ngày lương nhờ quẹt thẻ, nhưng kỳ sau thiếu '+upTr(g.short)+'</b><span>Nếu chi hết ngân sách, lương các kỳ sau không trả hết tiền thẻ. '+lim+'</span><div class="btnrow" style="margin:0">'+go+'<button class="btn sm" data-act="paygap-seen">Thu gọn</button></div></div>';
 var e=emergencyFund(),E=e?fundBalance(e):0,l=liveFunds().filter(function(f){return !e||f.id!==e.id;}).map(function(f){var n=fundNeeds(f);return {f:f,x:n?n.extra:0};}).filter(function(q){return q.x>=1e5;}).sort(function(a,b){return b.x-a.x;});
 /* 2.45: nói rõ lấy tiền ở quỹ nào, lấy hết quỹ đó thì còn thiếu bao nhiêu */
 var hot=dueAlerts().filter(function(x){return x.s.daysLeft<0;}),need=g.max<1e5?Math.max(0,g.rest):0,left=need,use=[];
 l.forEach(function(q){if(!use.length||left>=1e5){use.push(q);left=Math.max(0,left-q.x);}});
 var tip=use.length?' '+use.map(function(q){return esc(q.f.name)+' đang thừa '+dnTr(q.x);}).join(', ')+(need>=1e5?', có thể rút phần này trước.':', cũng có thể rút phần này để bù.'):'';
 if(left>=1e5)tip+=E>=1e5?(use.length?' Vẫn':' Giảm chi rồi vẫn')+' thiếu thì dùng quỹ khẩn cấp (đang có '+mil(E)+(left-E>=1?', lấy hết vẫn thiếu '+(left-E>=1e5?upTr(left-E):'một ít'):'')+'), và nạp bù ở kỳ lương sau.':use.length?' Vẫn còn thiếu '+upTr(left)+'.':' Hiện không quỹ nào có phần thừa để rút.';else if(need>=1e5&&left>=1)tip+=' Rút hết vẫn thiếu một ít, dưới 100.000 đ.';
 return '<div class="notice col red"><b>'+(g.cash?'Không đủ tiền tới ngày lương '+d:'Không đủ tiền trả nợ')+', thiếu '+upTr(g.short)+'</b><span>'+(g.cash?(g.fl?'Tính cả phần thường quẹt thẻ, chi':'Chi')+' hết ngân sách thì hết tiền trước ngày lương. '+(g.later>=1e5?'Kỳ sau còn thiếu thêm '+upTr(g.later)+' tiền thẻ. ':''):'')+lim+tip+(hot.length?' Có tiền thì trả đủ mức tối thiểu của các thẻ, rồi ưu tiên '+hot.map(function(x){return theNm(x.a)+' đang quá hạn '+mil(x.s.left);}).join(', ')+'.':'')+'</span>'+go+'</div>';
}
/* 2.45: Trang chủ chỉ mở một cảnh báo chính, các việc còn lại gom vào một dòng. Mỗi việc: p thứ tự (nhỏ là gấp hơn), n tên ngắn, h khung đầy đủ */
function homeNotes(st){
 var l=[],add=function(p,n,h){if(h)l.push({p:p,n:n,h:h,i:l.length});},g=st&&payGap(),td=todayStr(),pend=pendingCount();
 if(g&&g.lv)add(g.lv===2?0:3,g.cash?'thiếu tiền tới ngày lương':g.lv===2?'thiếu tiền trả nợ':'kỳ sau thiếu tiền thẻ',homePayGap());
 dueSoon().forEach(function(x){add(x.s.due<td?.5:1,theNm(x.a)+(x.s.due<td?' quá hạn '+dayDiff(x.s.due,td)+' ngày, ':' hạn '+fmtDM(x.s.due)+', ')+mil(x.s.left),dueNote(x));});
 if(st){add(2,'chi vượt hoặc chi nhanh',homeAlerts(st));add(5,'chốt kỳ lương',closeNotice());add(7,'kế hoạch kỳ mới',planNotice());}
 add(4,'chia lương, thưởng',homeSplitNotice());
 if(st)add(4.5,'tiền thu nợ',homeCollect(collectTop()));
 var n=fundGapVis().length;if(st&&n)add(6,n+' quỹ cần xử lý',homeFundGap());
 add(8,'sao lưu',homeBackup());
 add(9,'đồng bộ',pend&&S.settings.scriptUrl&&!inArt()?'<button class="notice" data-act="sync-now">⟳ '+pend+' giao dịch chưa đồng bộ lên Google Sheets. Chạm để đồng bộ.</button>':'');
 add(10,'sự kiện đang tự gắn',homeEvAuto());
 return l.sort(function(a,b){return a.p-b.p||a.i-b.i;});
}
function homeNoteBox(l){if(!l.length)return '';var r=l.slice(1),op=!!UI.noteAll;
 return l[0].h+(r.length?'<button class="nmore" data-act="note-all" aria-expanded="'+op+'"><span><b>'+(op?'Các việc khác':'Còn '+r.length+' việc')+'</b>'+(op?'':': '+r.map(function(x){return x.n;}).join(', '))+'</span><em>'+(op?'Thu gọn':'Xem')+'</em></button>'+(op?r.map(function(x){return x.h;}).join(''):''):'');}
function homeBudget(){
 var bb=budget();if(!bb.flex&&!bb.need&&!bb.salary)return homeNoteBox(homeNotes(null))+homeRecurring()+'<div class="notice col"><b>Chưa có mức ngân sách</b><span>Đặt mức chi mỗi kỳ lương để app theo dõi số còn được tiêu.</span><button class="btn primary sm" data-act="budget-edit">Đặt mức ngân sách</button></div>';
 var st=budgetStatus();var cy=st.cy;var pi=paceInfo(cy);var flv=alertLevel('flex',st.flex,st.cap.flex,pi,true);
 return homeNoteBox(homeNotes(st))+homeRecurring()+homeCard(st,pi,flv)+
  '<div class="card groups">'+['nhau','anngoai','khac','phithe'].map(function(k){return groupLine(k,st,pi);}).join('')+
  '</div><div class="card tmk" style="margin-top:10px">'+homeBudRow('TY','Thiết yếu',grp(st.need)+' / '+grp(st.cap.need),st.need>st.cap.need,meterMark(st.need,st.cap.need,pi,alertLevel('TY',st.need,st.cap.need,pi)))+
  (st.fund?homeBudRow('fund','Chi từ quỹ',grp(st.fund)):'')+
  (st.pending?'<div class="kv"><span>Đã ghi, chờ tính vào kỳ sau</span><b>'+grp(st.pending)+'</b></div>':'')+'</div>';
}
/* bar: thanh tỷ lệ đã chi. 2.38: Thiết yếu có vạch hôm nay; dòng Trả nợ vay không hiện ở Trang chủ nữa, xem ở màn Ngân sách */
function homeBudRow(k,label,val,bad,bar){return '<button class="kv'+(bar?' kvb':'')+'" data-act="drill" data-k="hb" data-v="'+k+'"><span>'+label+' <i class="go">›</i></span><b class="'+(bad?'exp':'')+'">'+val+'</b>'+(bar||'')+'</button>';
}
/* 2.49.1: 6 ô, mỗi hàng 3 ô, thấy hết không phải kéo ngang: mục đã ghim trước, còn trống thì điền mục hay dùng */
function entryQuick(){var l=livePins().slice(0,QUICK_MAX);return l.concat(entryTop(QUICK_MAX-l.length));}
function entryPins(){if(E.type!=='expense'||E.id)return '';var l=entryQuick();return l.length?'<div class="epins">'+l.map(function(x){return '<button class="'+(E.categoryId===x.categoryId?'on':'')+'" data-act="e-pin" data-id="'+esc(x.id)+'"><i>'+esc(x.icon||'•')+'</i><span>'+esc(pinName(x))+'</span></button>';}).join('')+'</div>':'';}
/* Chữ dài thì giảm cỡ cho vừa một dòng, tới cỡ nhỏ nhất vẫn dài thì xuống hai dòng, không cắt bằng dấu ba chấm */
function fitText(el,min){if(!el)return;el.style.fontSize='';el.classList.remove('two');var z=parseFloat(getComputedStyle(el).fontSize);while(el.scrollWidth>el.clientWidth&&z>min){z=Math.max(min,z-.5);el.style.fontSize=z+'px';}if(el.scrollWidth>el.clientWidth)el.classList.add('two');}
/* Tên dài: giảm cỡ chữ tới khi gọn trong hai dòng */
function fitPins(row){if(!row)return;$$('button',row).forEach(function(b){var t=$('span',b),z=14;while(z>11&&(t.offsetHeight>z*1.15*2+2||t.scrollWidth>t.clientWidth)){z-=.5;b.style.fontSize=z+'px';}});}
function homePinRow(){var l=homePins();if(!l.length)return '';return '<div class="hpins">'+l.map(function(x){return '<button data-act="more" data-sub="'+x[0]+'"><span>'+x[1]+'</span><small>'+x[3]+'</small></button>';}).join('')+'</div>';}
function openPinPicker(){
 var sel=homePins().map(function(x){return x[0];});var el=document.createElement('div');el.className='modal pull';
 var body=function(){return PINNABLE.map(function(x){var i=sel.indexOf(x[0]);return '<button class="row" data-pick="'+x[0]+'" aria-pressed="'+(i>=0)+'"><span class="row-ic">'+x[1]+'</span><span class="row-main"><span>'+x[2]+'</span></span><span class="pin-n'+(i>=0?' on':'')+'">'+(i>=0?i+1:'')+'</span></button>';}).join('');};
 el.innerHTML='<div class="modal-box"><h3>Ghim lên Tổng quan</h3><p>Chọn tối đa '+PIN_MAX+' mục. Số bên phải là thứ tự hiện.</p><div class="card" id="pin-list" style="margin-top:10px">'+body()+'</div><div class="modal-actions pin-act"><span class="sp"></span><button class="btn ghost" data-m="cancel">Hủy</button><button class="btn primary" data-m="ok">Lưu</button></div></div>';
 $('#layers').appendChild(el);
 el.addEventListener('click',function(e){
  var b=e.target.closest('[data-pick]');
  if(b){var k=b.getAttribute('data-pick'),i=sel.indexOf(k);if(i>=0)sel.splice(i,1);else if(sel.length>=PIN_MAX)return toast('Đã đủ '+PIN_MAX+' mục, bỏ bớt một mục trước',true);else sel.push(k);$('#pin-list',el).innerHTML=body();return;}
  if(e.target.closest('[data-m="cancel"]')||e.target===el)return el.remove();
  if(e.target.closest('[data-m="ok"]'))setSetting('homePins',sel).then(function(){el.remove();toast(sel.length?'Đã ghim '+sel.length+' mục lên Tổng quan':'Đã bỏ hết mục ghim');render();},function(){toast('Không lưu được',true);});});
}
function homeOnboard(){
 if(S.settings.v2start)return '';
 if(seedReady())return '<div class="notice col"><b>Bắt đầu Sổ Tiền 2.0</b><span>Nạp '+window.SOTIEN_SEED.accounts.length+' tài khoản và số dư đầu kỳ '+(validYMD(window.SOTIEN_SEED.asOf||'')?'(từ MISA ngày '+fmtD(window.SOTIEN_SEED.asOf)+')':'')+', rồi đối chiếu với số dư thật. Kỳ ngân sách đầu tiên bắt đầu từ hôm nay.</span><button class="btn primary sm" data-act="seed-apply">Nạp tài khoản đầu kỳ</button></div>';
 return '<div class="notice col"><b>Bắt đầu Sổ Tiền 2.0</b><span>Nếu có file số dư đầu kỳ (.json), chọn file để nạp tài khoản, khoản vay, mức ngân sách và mục tiêu quỹ. Kỳ ngân sách đầu tiên tính từ hôm nay tới trước ngày lương kế tiếp.</span><div class="btnrow"><button class="btn primary sm" data-act="seed-file">Chọn file số dư đầu kỳ</button><button class="btn sm" data-act="v2-start">Bắt đầu không cần file</button></div><input type="file" id="seed-input" accept=".json,application/json" hidden></div>';
}
function viewHome(){
 var m=metrics(),fs=liveFunds(),gv=fundGapVis().map(function(x){return x.f.id;});
 return homeOnboard()+homeBudget()+homePinRow()+
  '<div class="kpi two" style="margin-top:12px"><button data-act="more" data-sub="net"><small>Tiền khả dụng thật</small><b class="'+(m.available<0?'exp':'')+'">'+fmtMoney(m.available)+'</b></button><button data-act="more" data-sub="net"><small>Tài sản ròng</small><b class="'+(m.net<0?'exp':'')+'">'+fmtMoney(m.net)+'</b></button></div>'+
  homeBalances()+
  homeDebts()+
  (fs.length?'<h2>Quỹ</h2>'+(gv.length?'':homeFundGap())+'<div class="card">'+fs.map(function(f){return fundRow(f,gv.indexOf(f.id)>=0);}).join('')+'</div>':'')+
  homeCardBlock();
}
function homeBalances(){
 var bal=balances();var l=S.accounts.filter(function(a){return !a.archived;});if(!l.length)return '';
 var row=function(a){var b=bal[a.id]||0;return '<button class="row" data-act="home-acc" data-id="'+a.id+'"><span class="row-ic">'+accIco(a)+'</span><span class="row-main"><span>'+esc(a.name)+'</span><small>'+(ACC_TYPES[a.type]||'')+'</small></span><span class="tx-amt'+(b<0?' exp':'')+'">'+fmtMoney(b)+'</span><span class="chev">›</span></button>';};
 var main=l.filter(function(a){return balMain(a,bal[a.id]||0);}),rest=l.filter(function(a){return main.indexOf(a)<0;});
 return '<h2>Số dư tài khoản</h2><div class="card">'+main.map(row).join('')+(UI.balAll?rest.map(row).join(''):'')+(rest.length?'<button class="row more-row" data-act="bal-all" aria-expanded="'+!!UI.balAll+'">'+(UI.balAll?'Thu gọn':'Xem thêm '+rest.length+' tài khoản')+'</button>':'')+'</div>';
}
/* Vay nợ trên trang chủ: vay nợ theo người làm nổi bật, rồi tới các khoản vay ngân hàng (2.2) */
function homeDebts(){
 var ds=debtSummary();var over=debtsByPerson().some(function(p){return Math.round(p.recv)<0||Math.round(p.pay)<0;});var act=debtsByPerson().filter(function(p){return Math.round(p.recv)!==0||Math.round(p.pay)!==0;});
 var people=act.length?'<div class="card debt-hl"><button class="debt-top" data-act="more" data-sub="debts"><span><small>Người khác nợ anh</small><b class="inc">'+grp(ds.recv)+'</b></span><span><small>Anh đang nợ</small><b class="'+(ds.pay?'exp':'')+'">'+grp(ds.pay)+'</b></span><span class="chev">›</span></button>'+(over?'<p class="hint" style="margin:0;padding:6px 14px;border-bottom:1px solid var(--line)">Tổng ở trên chưa tính phần trả dư.</p>':'')+
   act.map(function(p){var parts=[];if(Math.round(p.recv)!==0)parts.push(p.recv>0?'<span class="dp"><small>nợ anh</small><b class="inc">+'+grp(p.recv)+'</b></span>':'<span class="dp"><small>trả dư cho anh</small><b class="exp">−'+grp(-p.recv)+'</b></span>');if(Math.round(p.pay)!==0)parts.push(p.pay>0?'<span class="dp"><small>anh nợ</small><b class="exp">−'+grp(p.pay)+'</b></span>':'<span class="dp"><small>anh trả dư</small><b class="inc">+'+grp(-p.pay)+'</b></span>');return '<button class="debt-p" data-act="debt-person" data-name="'+esc(p.name)+'"><span class="debt-n">'+esc(p.name)+'</span><span class="dps">'+parts.join('')+'</span></button>';}).join('')+'</div>'
  :'<div class="card"><button class="row" data-act="more" data-sub="debts"><span class="row-ic">🤝</span><span class="row-main"><span>Vay nợ theo người</span><small>'+(debtsByPerson().length?'Không còn ai nợ':'Chưa có khoản nào')+'</small></span><span class="chev">›</span></button></div>';
 var lo=loans();
 return '<h2>Vay nợ</h2>'+people+(lo.length?'<div class="card" style="margin-top:10px">'+lo.map(function(a){var li=loanInfo(a);return '<button class="row" data-act="loan-open" data-id="'+a.id+'"><span class="row-ic">'+accIco(a,'🏦')+'</span><span class="row-main"><span>'+esc(a.name)+'</span><small>'+(li.monthly?'Trả '+grp(li.monthly)+(li.next?(li.next<todayStr()?' · quá hạn từ '+fmtDM(li.next)+(function(){var n=loanInstallments(a).filter(function(o){return !o.paid&&o.date<todayStr();}).length;return n>1?' ('+n+' kỳ, ≈ '+grp(n*li.monthly)+')':'';})():' ngày '+fmtDM(li.next)):''):'Không có lịch trả')+'</small></span><span class="tx-amt '+(li.bal>0?'exp':'')+'">'+(li.bal>0?'−':'')+grp(li.bal)+'</span><span class="chev">›</span></button>';}).join('')+'</div>':'');
}
function homeSplitNotice(){return splitPending().map(function(t){var c=catById(t.categoryId);return '<button class="notice" data-act="split-open" data-id="'+t.id+'">💡 '+(c.role==='salary'?'Lương':'Thưởng')+' '+grp(t.amount)+' ngày '+fmtDM(t.date)+' chưa chia. Chạm để chia.</button>';}).join('');}
/* 2.49: tiền thu nợ về giữa kỳ thì nạp thêm quỹ hay giữ lại */
function homeCollect(c){
 if(!c)return '';var d=fmtDM(c.payday),b=function(a,t,p){return '<button class="btn sm'+(p?' primary':'')+'" style="white-space:nowrap" data-act="'+a+'">'+t+'</button>';},h,s,go='';
 if(c.k==='hot'){h='trả thẻ quá hạn trước';s='Đang có '+grp(c.hot)+' nợ thẻ quá hạn, bị tính lãi. Trả phần này xong rồi mới nạp quỹ.';go='<button class="btn primary sm" data-act="more" data-sub="debtplan">Mở kế hoạch trả nợ</button>';}
 else if(c.k==='can'){h='có thể nạp thêm '+grp(c.sum)+' vào quỹ';s='Đã chừa đủ tiền chi tới ngày lương '+d+', trả vay và trả hết thẻ.'+(c.p.card>=5e4?' Riêng khoản tới hạn trong kỳ phải dùng tạm '+upTr(c.p.card)+' tiền để dành trả thẻ.':'');go=b('collect-open','Nạp quỹ',1);}
 else{h='nên giữ lại, chưa nạp quỹ';s=c.lack<1e5?'Tiền đang có vừa đủ chi tới ngày lương '+d+', trả vay và trả hết thẻ.':c.cash?'Còn thiếu '+upTr(c.lack)+' để chi và trả nợ tới ngày lương '+d+'.':'Đủ tiền tới ngày lương '+d+', nhưng còn thiếu '+upTr(c.lack)+' để trả hết thẻ.';}
 return '<div class="notice col"><b>Đã thu nợ '+grp(c.amt)+', '+h+'</b><span>'+s+'</span><div class="btnrow" style="margin:0">'+go+b('collect-seen','Đã xem')+'</div></div>';
}
/* Ghi nhớ các khoản thu nợ trong kỳ. k trống: đã nạp hoặc đã tính lúc chia lương; có k: trạng thái lúc bấm Đã xem */
function collectMark(k){var m=Object.assign({},collectSeenMap()),l=collectList();if(!l.length)return Promise.resolve();l.forEach(function(t){var o=m[t.id];m[t.id]=k?{d:o&&o.d||0,a:t.amount,k:k}:{d:t.amount};});return setSetting('collectSeen',{cy:cycleAt().from,m:m});}
/* Lúc nạp quỹ từ tiền thu nợ: chỉ khép lại đúng các khoản và số tiền đã hiện trên màn nạp (got), khoản thu ghi thêm sau đó vẫn được nhắc */
function collectDone(cy,got){var o=S.settings.collectSeen,m=Object.assign({},o&&o.cy===cy&&o.m?o.m:{});Object.keys(got).forEach(function(id){m[id]={d:got[id]};});return {cy:cy,m:m};}
function openCollect(){
 var c=collectTop();if(!c||c.k!=='can')return render();
 var p=c.p,ef=emergencyFund(),fs=liveFunds().filter(function(f){return (ef&&f.id===ef.id)||f.perCycle>0||p.soon.all[f.id]>0;}),cy=cycleAt().from,sig=function(t){return [t.type,t.amount,t.date,t.accountId,t.toAccountId].join('|');},sg={},got={},by={},last=c.list[0].t;
 c.list.forEach(function(q){var t=q.t,id=t.type==='transfer'?t.toAccountId:t.accountId;got[t.id]=t.amount;sg[t.id]=sig(t);by[id]=(by[id]||0)+q.x;if(t.date>last.date)last=t;});var from=Object.keys(by).sort(function(a,b){return by[b]-by[a];})[0]; /* tài khoản nhận nhiều nhất; quỹ gắn tài khoản thì cho chọn lại */
 var mv=fs.filter(function(f){return f.accountId&&f.accountId!==from&&accById(f.accountId);});
 openForm({title:'Nạp thêm từ tiền thu nợ',text:'Đã thu nợ '+fmtMoney(c.amt)+'. Số điền sẵn tính như Chia lương, theo tiền thật đang có, chỉ điền phần kỳ này chưa nạp đủ.<br>'+roomText(p.room)+(p.lack>=5e4?'<br><b>Còn thiếu '+upTr(p.lack)+'</b> cho khoản tới hạn trong kỳ.':'')+(p.card>=5e4?'<br><b>Đang dùng tạm '+upTr(p.card)+' tiền để dành trả thẻ</b> cho khoản tới hạn, kỳ sau phải bù lại.':'')+
   (mv.length?'<br>Quỹ gắn tài khoản ('+mv.map(function(f){return esc(f.name)+' → '+esc(accName(f.accountId));}).join(', ')+'): app ghi kèm khoản Chuyển, nhớ chuyển tiền thật.':''),
  fields:fs.map(function(f){return {key:'c_'+f.id,label:'Nạp '+esc(f.name)+splitWhy(p,f),type:'money',value:p.out[f.id]||0};}).concat(mv.length?[{key:'from',label:'Chuyển tiền từ',type:'select',value:from,options:S.accounts.filter(function(a){return LIQUID[a.type]&&(!a.archived||a.id===from);}).map(function(a){return [a.id,a.name];})}]:[]),saveLabel:'Nạp quỹ',
  onSave:function save(v){var up=0,tot=0;fs.forEach(function(f){var x=v['c_'+f.id]||0;tot+=x;up+=fundUp(f,x);});if(!tot)return toast('Nhập số tiền, hoặc bấm Hủy rồi chọn Đã xem',true),false;
   var nowL=collectList();if(cycleAt().from!==cy||Object.keys(got).some(function(id){return !nowL.some(function(t){return t.id===id&&sig(t)===sg[id];});}))return toast('Khoản thu nợ vừa bị sửa hoặc xóa. Bấm Hủy rồi mở lại màn này',true),false;
   if(tot>c.amt)return toast('Tổng '+grp(tot)+' vượt số nợ vừa thu '+grp(c.amt)+'. Muốn nạp hơn thì vào màn Quỹ',true),false;
   var src=v.from||from,out=fs.reduce(function(n,f){return n+(f.accountId&&f.accountId!==src&&accById(f.accountId)?v['c_'+f.id]||0:0);},0),has=balances()[src]||0;if(out>has)return toast(accName(src)+' chỉ còn '+sgrp(has)+', không đủ chuyển '+grp(out)+'. Chọn tài khoản khác',true),false;
   var rc=roomCheck(up,v,save,splitFree(p,v,'c_'));if(rc!==null)return rc;
   return addFundMoves(fs.map(function(f){return {fundId:f.id,amount:v['c_'+f.id]||0,date:todayStr(),source:'manual',note:'Từ thu nợ '+fmtDM(last.date),from:v.from||from};}),null,{key:'collectSeen',value:collectDone(cy,got)}).then(function(){toast('Đã nạp '+fmtMoney(tot)+' vào quỹ');render();scheduleAutoSync();});}});
}
/* brief: quỹ đã có trong khung Quỹ cần xử lý ở trên thì không nhắc lại lý do */
function fundRow(f,brief){var b=fundBalance(f),z=f.archived&&b>=0?null:fundState(f),m=fundMode(f),av=z&&fundAdvice(f,z);if(av){z.cls=av.cls;if(av.h&&av.s!==z.t)z.t=av.t;}return '<button class="row" data-act="fund-open" data-id="'+f.id+'"><span class="row-ic">'+FUND_IC[m]+'</span><span class="row-main"><span>'+esc(f.name)+(f.archived?' <small>(đã ẩn, '+(b<0?'còn âm':'còn tiền')+')</small>':'')+'</span>'+(brief===true?'<small class="'+(z&&z.cls||'')+'">Cần xử lý</small>':z&&z.t?'<small'+(z.cls?' class="'+z.cls+'"':'')+'>'+z.t+'</small>':'')+'</span><span class="tx-amt'+(b<0?' exp':'')+'">'+fmtMoney(b)+'</span><span class="chev">›</span></button>';}

/* ---------- Màn hình: ngân sách ---------- */
function subBudget(){
 var b=budget();var st=budgetStatus();var cy=st.cy;var sp0=sinkPerCycle();var tot=b.debt+b.need+b.flex+b.emergency+sp0;var U=usualSpend(cy);var pi=paceInfo(cy),an=avgNeed(cy,3),notes=[];
 if(cy.first)notes.push('Kỳ đầu: mức ngân sách nhân '+Math.round(cy.factor*100)+'% theo '+cy.planDays+' ngày.');
 if(cy.late)notes.push('Đã qua ngày lương dự kiến nhưng chưa ghi lương, kỳ tạm kéo dài tới hôm nay.');
 if(cyMixed(cy))notes.push('Kỳ này gồm cả khoản chi trước khi đặt ngân sách ('+fmtDM(S.settings.v2start)+').');
 if(st.shiftIn||st.shiftOut||st.pending)notes.push('Khoản đóng sát ngày lương tính theo kỳ áp dụng:'+(st.shiftIn?' từ kỳ khác +'+grp(st.shiftIn)+';':'')+(st.shiftOut?' sang kỳ khác −'+grp(st.shiftOut)+';':'')+(st.pending?' chờ kỳ sau −'+grp(st.pending)+';':''));
 return subHeader('Ngân sách kỳ lương')+(b.salary?'':'<div class="notice">Chưa đặt mức ngân sách. Bấm Sửa mức ngân sách để nhập.</div>')+
  homeCard(st,pi,alertLevel('flex',st.flex,st.cap.flex,pi,true),true)+(notes.length?'<p class="bnote">'+notes.join('<br>')+'</p>':'')+
  '<h2>Linh hoạt</h2><p class="hint" style="margin-top:-4px">Bấm một dòng để xem từng hạng mục.</p><div class="card groups">'+GROUPS.map(function(g){var sp=st.groups[g[0]]||0,cp=st.cap.groups[g[0]]||0;if(g[0]==='phithe'&&!sp)return '';return budTop(g[0],g[1],sp,cp,U,st,pi);}).join('')+'</div>'+
  '<h2>Thiết yếu và trả nợ</h2><div class="card groups">'+budTop('TY','Thiết yếu',st.need,st.cap.need,U,st,pi,an?'trung bình '+an.n+' kỳ trước '+grp(an.avg):'')+
  budTop('debt','Trả nợ vay theo lịch',st.debt,st.cap.debt,U,st,pi)+'</div>'+
  budFunds(cy,st,U)+
  closeList(cy)+'<h2>Mức mỗi kỳ</h2><div class="card">'+
  '<div class="kv"><span>Lương thực nhận</span><b>'+grp(b.salary)+'</b></div>'+
  '<div class="kv"><span>Trả nợ vay (dự kiến)</span><b>'+grp(b.debt)+'</b></div>'+
  '<div class="kv"><span>Thiết yếu</span><b>'+grp(b.need)+'</b></div>'+
  '<div class="kv"><span>Linh hoạt (trần)</span><b>'+grp(b.flex)+'</b></div>'+
  '<div class="kv"><span>Quỹ khẩn cấp'+(hotCard()>0?'<br><small>Đang có nợ thẻ quá hạn: dùng khoản này trả thẻ trước</small>':'')+'</span><b>'+grp(b.emergency)+'</b></div>'+
  (sp0?'<div class="kv"><span>Nạp các quỹ<br><small>'+sinkPlans().map(function(f){return esc(f.name)+' '+grp(f.perCycle);}).join(' · ')+'</small></span><b>'+grp(sp0)+'</b></div>':'')+
  '<div class="kv"><span>Cộng</span><b class="'+(tot!==b.salary?'exp':'')+'">'+grp(tot)+(tot!==b.salary?' ('+(tot>b.salary?'vượt lương ':'còn ')+grp(Math.abs(tot-b.salary))+(tot>b.salary?'':' chưa phân bổ')+')':'')+'</b></div></div>'+
  '<h2>Trần nhóm linh hoạt</h2><div class="card">'+GROUPS.map(function(g){return '<div class="kv"><span>'+g[1]+'</span><b>'+grp(b.groups[g[0]]||0)+'</b></div>';}).join('')+
  (function(){var s=0;GROUPS.forEach(function(g){s+=b.groups[g[0]]||0;});return s!==b.flex?'<div class="kv"><span>Cộng các nhóm</span><b class="exp">'+grp(s)+' (khác trần '+grp(b.flex)+')</b></div>':'';})()+'</div>'+
  '<div class="btnrow"><button class="btn" data-act="budget-edit">Sửa mức ngân sách</button></div>'+
  '<p class="hint">Ngày lương dự kiến: '+b.payDay+' hằng tháng. Kỳ bắt đầu ở ngày có khoản Thu hạng mục Lương. Khoản chi từ quỹ không tính vào ngân sách kỳ.'+(U.n?' Mức thường chi tính từ '+U.n+' kỳ lương '+fmtD(U.from)+' – '+fmtD(U.to)+' (mốc ngày '+b.payDay+'), không tính khoản chi từ quỹ: trung vị nếu gần như kỳ nào cũng chi, ngược lại lấy trung bình bỏ kỳ cao nhất.':'')+' Sửa mức được chi của một hạng mục: bấm vào hạng mục → Sửa mức được chi.</p>';
}
/* Khung Quỹ ở màn Ngân sách: nạp, rút, chi từ quỹ trong kỳ. Các khoản này không đổi số đã chi, chỉ đổi Tiền khả dụng thật. */
function budFunds(cy,st,U){
 var sum=function(sign){return cyFundMoves(cy,sign).reduce(function(s,m){return s+Math.abs(m.amount);},0);};var add=sum(1),out=sum(-1);
 if(!add&&!out&&!st.fund&&!st.over)return '';
 return '<h2>Quỹ trong kỳ này</h2><p class="hint" style="margin-top:-4px">Nạp quỹ hay chi từ quỹ đều không tính vào các mức ở trên. Tiền đã nạp chỉ trừ vào Tiền khả dụng thật.</p><div class="card">'+
  (add?budTop('fundin','Đã nạp vào quỹ',add,null,U,st):'')+(out?budTop('fundout','Đã rút từ quỹ',out,null,U,st):'')+(st.fund?budTop('fund','Chi từ quỹ (ngoài ngân sách)',st.fund,null,U,st):'')+
  (st.over?'<div class="kv"><span>Phần chi vượt quỹ, đã tính trong các mục ngân sách ở trên</span><b>'+grp(st.over)+'</b></div>':'')+
  '<div class="kv"><span>Tiền khả dụng thật (đã trừ tiền trong quỹ)</span><b>'+sgrp(metrics().available)+'</b></div></div>';
}
/* Một dòng mục ngân sách (bấm để mở danh sách hạng mục) */
function budTop(key,label,spent,cap,U,st,pi,note){
 var open=!!(UI.budOpen&&UI.budOpen[key]);var body=open?budRows(key,U,st):'';
 var at=' data-act="bud-tog" data-k="'+key+'" aria-expanded="'+open+'"><';
 if(cap==null)return '<button class="kv bx"'+at+'span><i class="bx-ic">'+(open?'▾':'▸')+'</i>'+label+'</span><b>'+grp(spent)+'</b></button>'+body;
 var left=cap-spent,flexOk=st.flex<=st.cap.flex,debt=key==='debt',ty=key==='TY';
 var lv=debt?0:ty?alertLevel('TY',spent,cap,pi):alertLevel('grp',spent,cap,pi,flexOk);
 var cam=left<0&&!debt&&!ty&&flexOk;
 var right=debt?(left>0?'còn phải trả '+grp(left):cap>0?'đã trả đủ'+(left<0?', thêm '+grp(-left):''):spent>0?'ngoài lịch':'không có lịch'):left<0?(cap?'vượt ':'phát sinh ')+grp(-left):cap?'còn '+grp(left):'chưa đặt mức';
 return '<button class="gl"'+at+'div class="gl-h"><span>'+label+' <i class="bx-go">›</i></span><span class="'+(left<0&&!debt?(cam?'cam':'exp'):'')+'">'+right+'</span></div>'+
  (debt?meterBar(Math.min(spent,cap),cap):meterMark(spent,cap,ty?null:pi,lv))+
  '<small>'+(debt?'đã trả ':'đã chi ')+grp(spent)+' / '+grp(cap)+(cam?' · đang bù từ nhóm khác':'')+'</small>'+(note?'<small class="gl-n">'+note+'</small>':'')+'</button>'+body;
}
/* Danh sách hạng mục trong một mục: đã chi kỳ này / được chi, mức thường chi */
function budRows(key,U,st){
 var rows=[];var sub=function(h){return '<div class="bsub-wrap">'+h+'</div>';};
 if(key==='debt'){
  var lids={};loans().forEach(function(a){lids[a.id]=1;});Object.keys(st.loanBy).forEach(function(id){lids[id]=1;});Object.keys(lids).map(accById).filter(Boolean).forEach(function(a){var sp=st.loanBy[a.id]||0,cp=st.cap.debtBy[a.id]||0;if(!sp&&!cp)return;rows.push('<button class="kv bsub'+(cp?' kvb':'')+'" data-act="loan-open" data-id="'+a.id+'"><span>'+esc(a.name)+'</span><b>'+grp(sp)+' / '+grp(cp)+'</b>'+(cp?meterBar(Math.min(sp,cp),cp):'')+'</button>');});
  var nc=st.cats.NO||{};Object.keys(nc).forEach(function(k){rows.push('<button class="kv bsub" data-act="bud-cat" data-sec="NO" data-id="'+esc(k)+'"><span>'+esc(k==='none'?'Chưa phân loại':catPath(k))+'</span><b>'+grp(nc[k])+'</b></button>');});
  return sub(rows.join('')||'<p class="empty sm">Chưa có khoản trả nợ nào trong kỳ.</p>');
 }
 if(key==='fundin'||key==='fundout'){
  var SRC={salary:'Chia lương',bonus:'Chia thưởng',manual:key==='fundin'?'Tự nạp':'Tự rút'};
  return sub(cyFundMoves(st.cy,key==='fundin'?1:-1).map(function(m){return '<button class="kv bsub" data-act="fund-open" data-id="'+esc(m.fundId)+'"><span>'+esc(fundName(m.fundId))+'<small>'+fmtDM(m.date)+' · '+(SRC[m.source]||SRC.manual)+(m.note?' · '+esc(m.note):'')+'</small></span><b>'+grp(Math.abs(m.amount))+'</b></button>';}).join(''));
 }
 if(key==='fund'){
  Object.keys(st.fundBy).forEach(function(id){rows.push('<button class="kv bsub" data-act="fund-open" data-id="'+esc(id)+'"><span>'+esc(fundName(id))+'</span><b>'+grp(st.fundBy[id])+'</b></button>');});
  return sub(rows.join(''));
 }
 var spentM=st.cats[key]||{};var plan=st.cap.items||{};var u=U.v||{};var ids={};
 Object.keys(spentM).forEach(function(k){ids[k]=1;});
 S.categories.forEach(function(c){if(c.kind!=='expense'||catSec(c)!==key)return;if(plan[c.id])ids[c.id]=1;else if(u[c.id]&&!c.archived&&!catFund(c))ids[c.id]=1;});
 var list=Object.keys(ids).map(function(k){var c=k==='none'?null:catById(k);var own=c&&catSec(c)===key;return {id:k,name:c?(c.parentId?c.name:catPath(k)):'Chưa phân loại',spent:spentM[k]||0,plan:own?plan[k]:undefined,usual:(own&&!c.archived&&!catFund(c))?(u[k]||0):0};}); /* hạng mục ẩn hoặc chi từ quỹ không còn thường chi trong ngân sách; khoản ghi đè nhóm: hiện ở mục khác nhưng mức, thường chi thuộc mục của hạng mục */
 list.sort(function(a,b){return (b.plan||0)-(a.plan||0)||b.usual-a.usual||b.spent-a.spent||(a.name<b.name?-1:1);});
 var cap=key==='TY'?st.cap.need:(st.cap.groups[key]||0);var sumP=0,sumU=0;list.forEach(function(x){sumP+=x.plan||0;sumU+=x.usual;});
 var hd='<div class="kv bsub bhd"><span>Thường chi cả mục</span><b>'+grp(sumU)+' / kỳ</b></div>';
 list.forEach(function(x){rows.push('<button class="kv bsub'+(x.plan?' kvb':'')+'" data-act="bud-cat" data-sec="'+key+'" data-id="'+esc(x.id)+'"><span>'+esc(x.name)+'<small>'+(x.usual?'thường '+grp(x.usual):'thường 0')+'</small></span><b class="'+(x.plan!=null&&x.spent>x.plan?'exp':'')+'">'+grp(x.spent)+' / '+(x.plan!=null?grp(x.plan):'–')+'</b>'+(x.plan?meterBar(x.spent,x.plan):'')+'</button>');});
 var hasPlan=list.some(function(x){return x.plan!=null;});
 if(hasPlan){var left=cap-sumP;rows.push('<div class="kv bsub bft"><span>'+(left>=0?(key==='TY'?'Dự phòng (chưa chia cho hạng mục)':'Chưa chia cho hạng mục'):'Các mức cộng lại vượt mức của mục')+'</span><b class="'+(left<0?'exp':'')+'">'+grp(Math.abs(left))+'</b></div>');}
 return sub(hd+(rows.join('')||'<p class="empty sm">Chưa có khoản chi nào.</p>'));
}
function budgetForm(){
 var b=budget();
 var fields=[{key:'salary',label:'Lương thực nhận mỗi kỳ',type:'money',value:b.salary},{key:'debt',label:'Trả nợ vay',type:'money',value:b.debt},{key:'need',label:'Thiết yếu',type:'money',value:b.need},{key:'flex',label:'Linh hoạt (trần)',type:'money',value:b.flex},{key:'emergency',label:'Quỹ khẩn cấp',type:'money',value:b.emergency}]
  .concat(GROUPS.map(function(g){return {key:'g_'+g[0],label:'Trần: '+g[1],type:'money',value:b.groups[g[0]]||0};}))
  .concat([{key:'payDay',label:'Ngày lương dự kiến (1–31)',type:'number',value:b.payDay}]);
 openForm({title:'Mức ngân sách mỗi kỳ',fields:fields,onSave:function(v){
  if(!(v.payDay>=1&&v.payDay<=31))return toast('Ngày lương phải từ 1 đến 31',true),false;
  var nb=Object.assign({},S.settings.budget||{},{salary:v.salary,debt:v.debt,need:v.need,flex:v.flex,emergency:v.emergency,payDay:v.payDay,phase:b.phase,groups:{}});
  GROUPS.forEach(function(g){nb.groups[g[0]]=v['g_'+g[0]];});
  return setSetting('budget',nb).then(function(){toast('Đã lưu');render();});
 }});
}
/* Sửa mức được chi mỗi kỳ của một hạng mục (0 = bỏ mức riêng) */
function budPlanForm(id){
 var c=catById(id);if(!c)return;var b=budget();var u=usualSpend().v[id]||0;
 openForm({title:'Được chi mỗi kỳ',text:esc(catPath(id))+'<br>Mức thường chi: '+grp(u)+' mỗi kỳ. Để 0 để bỏ mức riêng của hạng mục này.',fields:[{key:'v',label:'Được chi mỗi kỳ lương',type:'money',value:b.items[id]||0}],onSave:function(v){
  var nb=JSON.parse(JSON.stringify(S.settings.budget||DEFAULT_BUDGET));var it=Object.assign({},nb.items||{});if(v.v>0)it[id]=v.v;else delete it[id];nb.items=it;
  return setSetting('budget',nb).then(function(){toast('Đã lưu');render();});}});
}

/* ---------- Màn hình: quỹ ---------- */
function subFunds(){
 var fs=S.funds.filter(function(f){return !f.archived||fundBalance(f)!==0;}).sort(function(a,b){return (a.sortOrder||0)-(b.sortOrder||0);});var tot=0;fs.forEach(function(f){tot+=Math.max(0,fundBalance(f));});
 return subHeader('Quỹ')+'<div class="kpi two"><div><small>Tổng số dư các quỹ</small><b>'+grp(tot)+'</b></div><div><small>Tiền khả dụng thật</small><b>'+sgrp(metrics().available)+'</b></div></div>'+
  '<div class="card" style="margin-top:12px">'+(fs.length?fs.map(function(f){return fundRow(f);}).join(''):'<p class="empty">Chưa có quỹ.</p>')+'</div>'+
  '<button class="btn" data-act="fund-add">+ Thêm quỹ</button><p class="hint">Số dư quỹ = tiền đã nạp − tiền đã rút − khoản chi ghi "Chi từ quỹ". Quỹ không gắn tài khoản là ngăn để riêng trên các tài khoản: nạp không trừ tài khoản nào, chỉ trừ Tiền khả dụng thật. Quỹ gắn tài khoản (Sửa quỹ → Tài khoản giữ tiền quỹ): nạp, rút là chuyển tiền thật sang, ra tài khoản đó. Mở từng quỹ để xem cách dùng và tình trạng.</p><p class="hint">📅 Có ngày cần: khai từng khoản, app tính mức nạp. 🫙 Để dành dần: chưa rõ ngày, có bao nhiêu dùng bấy nhiêu. 🛟 Khẩn cấp: mất thu nhập, ốm đau, sửa chữa gấp.</p>';
}
/* 2.34: cách tính mức nạp đều sau đợt đang gom */
function fundCalcNext(o){
 var x=o&&o.two&&o.next;if(!x||!x.at)return '';var H=[],g=[],by={},sum=0,kv=function(k,v,b){H.push('<div class="kv bsub'+(b?' fsum':'')+'"><span>'+k+'</span><b>'+v+'</b></div>');};
 x.ev.forEach(function(e){if(e.d>x.at.d)return;sum+=e.a;var k=e.n+'|'+e.a;if(!by[k])g.push(by[k]={n:e.n,a:e.a,l:[]});by[k].l.push(e.d);});
 g.forEach(function(y){var n=y.l.length;kv(esc(y.n)+'<small>'+(n>1?n+' lần × '+grp(y.a)+': ':'')+(n>4?y.l.slice(0,3).map(fmtD).join(', ')+' … '+fmtD(y.l[n-1]):y.l.map(fmtD).join(', '))+'</small>',grp(y.a*n));});
 if(o.u)kv('Chưa biết trước<small>'+x.k+' kỳ × '+grp(o.u)+'</small>',grp(o.u*x.k));
 kv('Cộng lại<small>Quỹ coi như dùng hết ở đợt '+fmtD(o.at.d)+'</small>',grp(x.x),1);kv('Chia cho số kỳ lương<small>'+(x.ps.length&&x.k>1?'Từ '+fmtD(x.ps[0])+' tới '+fmtD(x.ps[x.k-1]):'')+'</small>',x.k+' kỳ');kv('Mỗi kỳ<small>Làm tròn lên hàng nghìn</small>',grp(x.per),1);
 return '<h2>Cách tính nạp đều '+grp(x.per)+' mỗi kỳ</h2><div class="card">'+H.join('')+'</div>';
}
/* 2.19.1: ghi rõ cách tính mức cần nạp: các khoản phải chi, số dư đang có, số kỳ lương, và các mốc khác để thấy vì sao lấy mốc này */
function fundCalc(o){
 if(!o||!o.at||!(o.per>0))return '';var L=o.at,z=o.steps.filter(function(x){return x.v===o.per;})[0],td=todayStr(),H=[],g=[],by={},sum=0,day=function(d){return d<=td?'hôm nay':fmtD(d);};if(!z)return '';
 o.ev.forEach(function(e){if(e.d>L.d)return;sum+=e.a;var k=e.n+'|'+e.a;if(!by[k])g.push(by[k]={n:e.n,a:e.a,l:[]});by[k].l.push(e.d);});
 var kv=function(k,v,b){H.push('<div class="kv bsub'+(b?' fsum':'')+'"><span>'+k+'</span><b>'+v+'</b></div>');};
 g.forEach(function(x){var n=x.l.length;kv(esc(x.n)+'<small>'+(n>1?n+' lần × '+grp(x.a)+': ':'')+(n>4?x.l.slice(0,3).map(day).join(', ')+' … '+day(x.l[n-1]):x.l.map(day).join(', '))+'</small>',grp(x.a*n));});
 if(o.u)kv('Chưa biết trước<small>'+z.k+' kỳ × '+grp(o.u)+'</small>',grp(o.u*z.k));sum+=o.u*z.k;kv('Tổng phải chi tới '+fmtD(L.d),grp(sum),1);if(o.bal>0)kv('Trừ số dư đang có','−'+grp(o.bal));if(o.now>0)kv('Trừ phần nạp ngay','−'+grp(o.now));if(o.bal>0||o.now>0)kv(o.two?'Còn phải gom':'Còn phải nạp dần',grp(z.x),1);
 if(o.two&&z.k===1)kv('Gom một lần<small>Kỳ lương '+fmtD(o.ps[0])+' là kỳ duy nhất trước đợt này</small>',grp(z.v),1);else{kv('Chia cho số kỳ lương<small>'+(z.k>1?'Từ '+fmtD(o.ps[0])+' tới '+fmtD(o.ps[z.k-1]):'Ngày '+fmtD(o.ps[0]))+'</small>',z.k+' kỳ');kv('Mỗi kỳ<small>'+grp(z.x)+' ÷ '+z.k+', làm tròn lên hàng nghìn</small>',grp(z.v),1);}
 var q=o.steps.filter(function(x){return x!==z&&x.e.d!==z.e.d;}).sort(function(a,b){return b.v-a.v;}).slice(0,3).sort(function(a,b){return a.e.d<b.e.d?-1:1;});
 return '<h2>'+(o.two?'Cách tính '+grp(z.x)+' cần gom':'Cách tính '+grp(o.per)+' mỗi kỳ')+'</h2><div class="card">'+H.join('')+'</div>'+(q.length&&!(o.two&&z.k===1)?'<p class="hint">App tính riêng cho từng ngày cần tiền rồi lấy mức cao nhất, vì nạp theo mức đó thì mốc nào cũng kịp. '+(q.length>1?'Các mốc khác':'Mốc khác')+': '+q.map(function(x){return 'tới '+fmtD(x.e.d)+' là '+grp(x.x)+' ÷ '+x.k+' kỳ = '+grp(x.v);}).join('; ')+'.</p>':'');
}
/* Giải thích cách dùng quỹ (theo kiểu quỹ và tài khoản gắn) */
function fundUsage(f){
 var b=budget(),acc=f.accountId?accById(f.accountId):null,L=[],m=fundMode(f);
 if(m==='em'){
  L.push('<b>Khi nào rút:</b> việc gấp không lường trước: mất hoặc giảm thu nhập, ốm đau, sửa chữa gấp. Không dùng cho mua sắm, du lịch.');
  L.push('<b>Nhận tiền từ lương:</b> '+(hotCard()>0?'đang có '+grp(hotCard())+' nợ thẻ quá hạn, bị tính lãi: trả phần này trước, xong rồi mới nạp quỹ.':'mỗi kỳ lương nạp '+grp(b.emergency)+' (màn Chia lương), sau quỹ có ngày cần.')+' Nợ thẻ chưa tới hạn không cản việc nạp quỹ.');
 }else{
  var cs=fundCats(f);
  if(m==='date')L.push('<b>Quỹ có ngày cần:</b> khai từng khoản sẽ chi (số tiền, ngày). App tính mỗi kỳ cần nạp bao nhiêu cho kịp và báo khi thiếu hoặc thừa.');
  else L.push('<b>Quỹ để dành dần:</b> dùng cho việc chưa rõ ngày. Quỹ có bao nhiêu dùng bấy nhiêu, app không báo thiếu. Biết ngày rồi thì bấm Thêm khoản cần chi, quỹ tự đổi sang có ngày cần.');
  if(cs.length)L.push('<b>Hạng mục tự chọn quỹ này khi ghi:</b> '+cs.map(function(c){return esc(c.name);}).join(', ')+'. Đổi ở Khác → Hạng mục.');
  if(f.perCycle>0)L.push('<b>Nhận tiền từ lương:</b> mỗi kỳ lương nạp '+grp(f.perCycle)+' (màn Chia lương). Khoản này nằm ngoài các mức ngân sách.');
  L.push('<b>Chi:</b> khoản chi từ quỹ không tính vào ngân sách kỳ. Quỹ có bao nhiêu chi bấy nhiêu, phần vượt tính vào ngân sách kỳ. Muốn lấy từ quỹ khác thì bấm Lấy phần thiếu từ quỹ khác ngay trong màn ghi.');
 }
 L.push('<b>Khi có thưởng:</b> app chia theo thứ tự: '+ALLOC_TEXT+'.');
 L.push(acc?'<b>Tiền nằm ở '+esc(acc.name)+':</b> nạp quỹ là chuyển tiền sang '+esc(acc.name)+', rút là chuyển ra (app ghi kèm khoản Chuyển). Khoản chi ghi từ '+esc(acc.name)+' tự chọn "Chi từ quỹ" này.':'<b>Tiền nằm ở đâu:</b> quỹ là ngăn để riêng trên các tài khoản. Nạp quỹ không trừ tài khoản nào, chỉ trừ Tiền khả dụng thật. Muốn tách tiền thật, chọn tài khoản giữ tiền ở Sửa quỹ.');
 return '<div class="card prose fund-use">'+L.map(function(x){return '<p>'+x+'</p>';}).join('')+'</div>';
}
function fundStatus(f,bal){
 var b=budget(),rows=[],m=fundMode(f),o=fundNeeds(f),kv=function(k,v,c){rows.push('<div class="kv"><span>'+k+'</span><b'+(c?' class="'+c+'"':'')+'>'+v+'</b></div>');},
  per=function(k,v){if(f.archived)return kv(k,v);rows.push('<button class="kv fper" data-act="fund-per"><span>'+k+'</span><b>'+v+' <em>Sửa ›</em></b></button>');}; /* 2.27: chạm để sửa mức nạp ngay tại đây */
 if(m==='em'){
  var M=emMonth(),Et=emTarget(f);per('Nạp mỗi kỳ lương'+(hotCard()>0?'<br><small>Đang tạm dừng, trả nợ thẻ quá hạn trước</small>':''),grp(b.emergency));
  if(M>0){kv('Chi một tháng<br><small>Thiết yếu '+grp(b.need||0)+' + trả nợ '+grp(b.debt||0)+' (theo ngân sách)</small>',grp(M));kv('Đủ trang trải'+(bal>0?'<br><small>'+grp(bal)+' ÷ '+grp(M)+'</small>':''),bal>0?'khoảng '+monthsText(bal/M):'chưa có tiền');[[.5,'nửa tháng'],[1,'1 tháng'],[3,'3 tháng']].forEach(function(q){var x=M*q[0];kv('Mốc '+q[1]+' thiết yếu và trả nợ ('+mil(x)+')',bal>=x?'đã đạt':'còn thiếu '+grp(x-Math.max(0,bal)));});}
  if(f.target)kv('Mục tiêu tự đặt '+grp(f.target),bal>=f.target?'đã đạt':'còn thiếu '+grp(f.target-Math.max(0,bal)));
  if(bal<Et&&b.salary>0){var F=forecast();kv('Dự kiến đạt '+(f.target?'mục tiêu':'3 tháng'),F.ms.em?'kỳ lương '+fmtD(F.ms.em):'sau '+F.n+' kỳ lương tới');}
 }else{
  if(o){if(o.now>0)kv('Cần nạp ngay cho '+esc(o.nowAt.n)+' '+fmtD(o.nowAt.d)+'<br><small>Các khoản tới ngày đó '+grp(o.now+o.bal)+' − số dư '+grp(o.bal)+', vì trước đó không có kỳ lương nào</small>',grp(o.now),'exp');
   if(o.two){var z2=o.steps.filter(function(x){return x.v===o.per;})[0],gx=z2?z2.x:o.per*o.atK,ev=fundEven(o);kv('Cần gom cho đợt '+fmtDM(o.at.d)+'<br><small>'+(o.atK>1?'Trong '+o.atK+' kỳ lương tới, mỗi kỳ '+grp(o.per):'Gom một lần từ lương, thưởng ngày '+fmtD(o.ps[0]))+'. Không tính thưởng chưa nhận</small>',grp(gx),o.per-(f.perCycle||0)>=5e4?'exp':'');
    kv('Nạp đều sau đợt này<br><small>'+(ev>0?'Góp dần cho năm sau'+(o.u?', gồm '+grp(o.u)+' chưa biết trước':'')+'. Cách tính ở dưới':'Chưa có khoản nào sau đó')+'</small>',ev>0?grp(ev)+' mỗi kỳ':'không cần');}
   else kv('Cần nạp mỗi kỳ lương'+(o.at?'<br><small>Đủ cho mọi khoản tới '+fmtD(o.at.d)+', không tính thưởng chưa nhận. Cách tính ở ngay dưới</small>':'<br><small>Số dư đã đủ cho các khoản sắp tới</small>'),o.per>0?grp(o.per):'không cần',o.per-(f.perCycle||0)>=5e4?'exp':'');}
  per(o&&o.two?'Mức nạp mỗi kỳ đang đặt':'Nạp mỗi kỳ lương',grp(f.perCycle||0));
  if(f.kind==='sinking'){var uu=fundUnk(f);rows.push(f.archived?'':'<button class="kv fper" data-act="fund-unk"><span>Chưa biết trước, ước tính mỗi kỳ<br><small>Đám cưới, thăm hỏi…'+(uu?' Khoảng '+grp(uu*12)+' một năm':'')+'</small></span><b>'+(uu?grp(uu):'chưa đặt')+' <em>Sửa ›</em></b></button>');}
  if(o){var fa=o.tot-o.near,un=o.u*o.uk;kv('Phải chi trong 12 tháng tới'+(un?'<br><small>Đã khai '+grp(o.near)+' + chưa biết trước '+o.uk+' kỳ × '+grp(o.u)+'</small>':''),grp(o.near+un));if(fa>0)kv('Khoản xa hơn, tính một lần kế tiếp<br><small>'+o.far.map(function(x){return esc(x.n)+' '+fmtD(x.d)+(o.far.length>1?' '+grp(x.a):'');}).join(', ')+'</small>',grp(fa));if(o.keepAt)kv('Phải giữ lại để đủ mọi khoản tới '+fmtD(o.keepAt.d)+'<br><small>Nhiều hơn '+(fa>0?'hai mục trên':'mục trên')+' vì tính cả '+[o.ev.reduce(function(t,e){return t+(e.d<=o.keepAt.d?e.a:0);},0)>o.tot?'các lần sau của khoản gần':'',o.u?'phần chưa biết trước tới ngày đó':''].filter(Boolean).join(' và ')+'</small>',grp(o.keep));kv('Phần thừa<br><small>'+(o.keepAt?bal>o.keep?'Số dư '+grp(bal)+' − mục trên '+grp(o.keep):'Số dư '+grp(Math.max(0,bal))+' chưa nhiều hơn mục trên':o.extra>0?'Số dư '+grp(bal)+' − '+(fa>0?'hai mục trên':'mục trên')+' '+grp(o.tot+un):bal<o.tot+un?'Số dư '+grp(Math.max(0,bal))+' chưa bằng '+(fa>0?'hai mục trên cộng lại, ':'mục trên, ')+grp(o.tot+un):o.per>0||o.now>0?'Chưa có vì vẫn cần nạp thêm':'Số dư vừa đủ '+grp(o.tot+un))+'</small>',o.extra>0?grp(o.extra):'không&nbsp;có',o.extra>0?'inc':'');}
  if(m==='slow'&&f.target)kv('Mức tối đa',grp(f.target));
  var y1=addDays(todayStr(),-365),sp=0,ov=0;liveTx().forEach(function(t){if(t.type!=='expense'||t.date<=y1)return;if(t.fundId===f.id)sp+=t.amount;else if(!t.fundId&&t.overFund===f.id)ov+=t.amount;});kv('Đã chi từ quỹ 12 tháng qua<br><small>Các khoản ghi "Chi từ quỹ" này từ '+fmtD(addDays(y1,1))+'</small>',grp(sp));
  if(ov)kv('Chi vượt quỹ 12 tháng qua (đã tính vào ngân sách kỳ)',grp(ov));
 }
 return '<div class="card">'+rows.join('')+'</div>'+(m==='em'?'':fundCalc(o)+fundCalcNext(o));
}
/* 2.34: sửa mức ước tính cho khoản chưa biết trước của một quỹ */
function fundUnkForm(f){
 var old=fundUnk(f);
 openForm({title:'Khoản chưa biết trước',text:esc(f.name)+'. Dành cho khoản không đoán được ngày như đám cưới, thăm hỏi. Khoản biết ngày như sinh nhật, đám giỗ thì khai ở Thêm khoản cần chi. App cộng số này vào mức cần nạp và trừ dần trong Dự báo; kỳ nào không dùng thì tiền vẫn nằm trong quỹ. Để 0 nếu không cần.',fields:[{key:'v',label:'Ước tính mỗi kỳ lương',type:'money',value:old}],
  onSave:function(v){var x=v.v||0;if(x===old)return;var u0=f.updatedAt,s0=f.synced,k0=f.unk;f.unk=x;f.updatedAt=nowIso();f.synced=0;
   return DBX.put('funds',f).then(function(){toast(x?'Ước tính '+grp(x)+' mỗi kỳ, khoảng '+grp(x*12)+' một năm':'Đã bỏ phần chưa biết trước');render();scheduleAutoSync();},function(e){f.unk=k0;f.updatedAt=u0;f.synced=s0;throw e;});}});
}
/* Sửa mức nạp mỗi kỳ lương của một quỹ. Quỹ khẩn cấp: số này nằm ở Ngân sách (budget.emergency); quỹ khác: ở chính quỹ (perCycle) */
function fundPerForm(f,v0){
 var em=fundMode(f)==='em',b=budget(),old=em?b.emergency||0:f.perCycle||0,o=em?null:fundNeeds(f),rest=b.salary-(b.debt+b.need+b.flex+b.emergency+sinkPerCycle())+old;
 openForm({title:'Nạp mỗi kỳ lương',text:esc(f.name)+(o&&o.per>0?(o.two?'. Nạp đều nên đặt '+grp(fundEven(o))+' mỗi kỳ, phần gom thêm cho đợt '+fmtDM(o.at.d)+' nạp riêng':'. Cần khoảng '+grp(o.per)+' mỗi kỳ để đủ cho các khoản sắp tới'):'')+(b.salary>0?'. Sau các mức khác ở Ngân sách, lương còn '+(rest<0?'thiếu '+grp(-rest):grp(rest)):'')+'. Để 0 nếu không nạp.',fields:[{key:'v',label:'Số tiền mỗi kỳ',type:'money',value:v0==null?old:v0}],
  onSave:function(v){var x=v.v||0,save;if(x===old)return;
   if(em)save=setSetting('budget',Object.assign({},S.settings.budget||{},{emergency:x}));
   else{var u0=f.updatedAt,s0=f.synced,p0=f.perCycle;f.perCycle=x;f.updatedAt=nowIso();f.synced=0;save=DBX.put('funds',f).catch(function(e){f.perCycle=p0;f.updatedAt=u0;f.synced=s0;throw e;});}
   return save.then(function(){toast(!x?'Đã ngừng nạp mỗi kỳ':b.salary>0&&x>rest&&x>old?'Đã lưu. Các mức cộng lại vượt lương '+grp(x-rest):'Mỗi kỳ lương nạp '+grp(x));render();scheduleAutoSync();});}});
}
/* Khung việc cần làm ở đầu màn một quỹ */
function fundTodo(f){
 var z=fundState(f),av=fundAdvice(f,z),b=function(act,t,v,p){return '<button class="btn sm'+(p?' primary':'')+'" data-act="'+act+'"'+(v!=null?' data-v="'+v+'"':'')+'>'+t+'</button>';},B={
  neg:function(){return b('fund-zero','Đưa về 0',null,1);},
  soon:function(){var ev=fundEven(z.o);return (ev-(f.perCycle||0)>=5e4?b('fund-setper','Đặt nạp đều '+grp(ev),ev,1):'')+b('fund-move','Nạp ngay '+grp(z.x),1,ev-(f.perCycle||0)>=5e4?0:1).replace('data-act','data-x="'+z.x+'" data-act')+b('fund-items','Giảm số tiền, dời ngày');},
  per:function(){return b('fund-setper','Đặt mức nạp '+grp(z.x),z.x,1);},
  noplan:function(){return b('fund-item','Thêm khoản cần chi',null,1)+b('fund-slow','Đổi sang để dành dần');},
  extra:function(){return b('fund-xfer','Chuyển sang quỹ khác',z.x)+(f.perCycle>0?b('fund-setper','Ngừng nạp mỗi kỳ',0):'');},
  over:function(){return b('fund-setper',z.x>0?'Đặt mức nạp '+grp(z.x):'Ngừng nạp mỗi kỳ',z.x);}}[z.k];
 if(f.archived&&z.k!=='neg')return '';if(!B&&av)B=function(){return b('fund-items','Giảm số tiền, dời ngày');};if(!B)return '<p class="hint">'+z.t+'.</p>';
 return '<div class="notice col" style="margin-top:12px"><span>'+(av?av.s:z.t)+'.'+(z.k==='neg'?' Đưa về 0 không làm giảm Tiền khả dụng thật.':'')+'</span>'+(av?'<span><b class="'+av.cls+'">'+av.t+'.</b>'+(av.h?' '+fundFix(f,av):'')+'</span>':'')+'<div class="btnrow" style="margin:0">'+B()+(av&&av.lv==='do'&&av.h.k<=forecastSpan()?b('fund-fc','Xem ở Dự báo',av.h.k):'')+'</div></div>';
}
/* Các khoản cần chi từ quỹ: khoản định kỳ và khoản chi lớn gắn quỹ */
function fundItems(f){
 var l=fundRecs(f).map(function(r){var nx=r.paused?'':recNext(r);return {d:nx||'9',h:'<button class="row" data-act="rec-edit" data-id="'+r.id+'"><span class="row-ic">🗓️</span><span class="row-main"><span>'+esc(r.name)+(r.paused?' · tạm dừng':'')+'</span><small>'+esc(recEveryText(r))+(nx?' · lần tới '+fmtD(nx):'')+'</small></span><span class="tx-amt">'+(r.amount?grp(r.amount):'tùy kỳ')+'</span><span class="chev">›</span></button>'};});
 var pay=addDays(cycleAt().to,1);fcSettings().bigs.forEach(function(c){if(c.fundId!==f.id)return;var now=c.date?c.date<pay:c.ym<fcNextYm();l.push({d:c.date||c.ym,h:'<button class="row" data-act="'+(now?'fc-bigdue':'fc-big')+'" data-id="'+esc(c.id)+'"><span class="row-ic">'+fcBigIc(c.name)+'</span><span class="row-main"><span>'+esc(c.name)+'</span><small>'+(c.date?fmtD(c.date):'kỳ lương '+ymText(c.ym))+' · '+fcBigEvery(c.every).toLowerCase()+(c.flex?' · hoãn được':'')+(now&&(!c.date||c.date<=todayStr())?' · chạm để xác nhận đã chi':'')+'</small></span><span class="tx-amt">'+grp(c.amount)+'</span><span class="chev">›</span></button>'});});
 return '<h2 id="fund-items">Khoản cần chi từ quỹ</h2>'+(l.length?'<div class="card">'+l.sort(function(a,b){return a.d<b.d?-1:a.d>b.d?1:0;}).map(function(x){return x.h;}).join('')+'</div>':'')+'<button class="btn" data-act="fund-item">+ Thêm khoản cần chi</button>';
}
function subFund(){
 var f=fundById(UI.fundId);if(!f)return subHeader('Quỹ','Quỹ','funds')+'<p class="empty">Không tìm thấy quỹ.</p>';
 var b=fundBalance(f);var acc=f.accountId?accById(f.accountId):null;var ab=acc?(balances()[acc.id]||0):0;
 var moves=S.fundMoves.filter(function(m){return m.fundId===f.id&&!m.deletedAt;}).sort(function(a,b){return a.date<b.date?1:a.date>b.date?-1:(a.createdAt<b.createdAt?1:-1);});
 var spent=liveTx().filter(function(t){return t.type==='expense'&&t.fundId===f.id;});
 var SRC={salary:'Chia lương',bonus:'Chia thưởng',manual:'Tự nạp/rút',zero:'Đưa về 0',pair:'Chuyển quỹ'};
 var xOf=function(m){if(!m.xferId)return null;return S.transactions.filter(function(t){return t.id===m.xferId&&!t.deletedAt;})[0]||null;};
 return (UI.fundFrom!=null?subHeader(esc(f.name),'Dự báo','forecast'):subHeader(esc(f.name),'Quỹ','funds'))+'<div class="kpi two"><div><small>Số dư</small><b class="'+(b<0?'exp':'')+'">'+sgrp(b)+'</b></div><div><small>Kiểu quỹ</small><b>'+FUND_KIND[fundMode(f)]+'</b></div></div>'+fundTodo(f)+
  (acc&&ab!==b?'<div class="notice col"><b>Số dư '+esc(acc.name)+' '+sgrp(ab)+' khác số dư quỹ '+sgrp(b)+'</b><span>Lệch '+sgrp(ab-b)+'. Có thể do chuyển tiền, chi tiêu hoặc tiền lãi ở '+esc(acc.name)+' chưa ghi qua quỹ. Nếu đúng là tiền của quỹ, ghi chênh lệch vào quỹ (không tạo khoản chuyển).</span><button class="btn sm primary" data-act="fund-match">Ghi chênh lệch '+sgrp(ab-b)+' vào quỹ</button></div>':'')+
  '<div class="btnrow"><button class="btn sm primary" data-act="fund-move" data-v="1">Nạp</button><button class="btn sm" data-act="fund-move" data-v="-1">Rút</button><button class="btn sm" data-act="fund-xfer">Chuyển quỹ</button><button class="btn sm" data-act="fund-edit">Sửa quỹ</button></div>'+
  (f.kind==='emergency'?'':fundItems(f))+'<h2>Tình trạng</h2>'+fundStatus(f,b)+
  '<h2>Cách dùng</h2>'+fundUsage(f)+
  '<h2>Lịch sử nạp, rút</h2>'+(moves.length?sortBar('moves',moves.length)+'<div class="card">'+sortAmt(moves,'moves').map(function(m){var x=xOf(m);var other=x?(m.amount>0?x.accountId:x.toAccountId):null;return '<button class="row" data-act="fund-move-edit" data-id="'+m.id+'"><span class="row-ic">'+(m.amount>0?'➕':'➖')+'</span><span class="row-main"><span>'+(SRC[m.source]||'Tự nạp/rút')+(x?' · '+(m.amount>0?'chuyển từ ':'chuyển về ')+esc(accName(other)):'')+'</span><small>'+fmtDay(m.date)+(m.note?' · '+esc(m.note):'')+'</small></span><span class="tx-amt '+(m.amount>0?'inc':'exp')+'">'+(m.amount>0?'+':'−')+grp(Math.abs(m.amount))+'</span></button>';}).join('')+'</div>':'<p class="empty">Chưa nạp lần nào.</p>')+
  '<h2>Đã chi từ quỹ</h2>'+(spent.length?txList(spent,'fund',false,true):'<p class="empty">Chưa có khoản chi nào từ quỹ này.</p>');
}
function fundForm(f){
 var isNew=!f;f=f||{name:'',kind:'sinking',target:0};var oldAcc=f.accountId||'';
 openForm({title:isNew?'Thêm quỹ':'Sửa quỹ',fields:[{key:'name',label:'Tên quỹ',value:f.name,autofocus:true},{key:'kind',label:'Kiểu quỹ',type:'select',value:isNew?'date':fundMode(f),options:[['date','Có ngày cần (Tết, học phí, chuyến đi)'],['slow','Để dành dần (chưa rõ ngày)'],['em','Khẩn cấp']]},{key:'target',label:'Mức tối đa (để dành dần) hoặc mục tiêu riêng (khẩn cấp, để 0 thì tính 3 tháng)',type:'money',value:f.target||0},{key:'perCycle',label:'Nạp mỗi kỳ lương (ngoài các mức ngân sách: giảm một mức khác tương ứng)',type:'money',value:f.perCycle||0},{key:'accountId',label:'Tài khoản giữ tiền quỹ',type:'select',value:oldAcc,options:[['','Không (quỹ là ngăn để riêng)']].concat(fundAccOptions(isNew?null:f))}],
  onSave:function(v){if(!v.name)return toast('Nhập tên quỹ',true),false;if(!isNew&&v.kind!=='date'&&fundLinked(f))return toast('Quỹ đang gắn khoản cần chi nên là quỹ có ngày cần. Gỡ hoặc chuyển các khoản đó trước',true),false;if(v.accountId&&S.funds.some(function(x){return x!==f&&!x.archived&&x.accountId===v.accountId;}))return toast('Tài khoản này đã gắn với quỹ khác',true),false;var now=nowIso();var o=isNew?{id:uid(),createdAt:now,sortOrder:S.funds.length,archived:false}:f;var renamed=!isNew&&o.name!==v.name;o.name=v.name;o.kind=v.kind==='em'?'emergency':'sinking';o.mode=v.kind;o.target=v.kind==='date'?0:v.target;o.perCycle=v.kind==='em'?0:v.perCycle;o.accountId=v.accountId||null;o.updatedAt=now;o.synced=0;if(isNew)S.funds.push(o);var rs=renamed?S.transactions.filter(function(t){return t.fundId===o.id||t.overFund===o.id;}):[];rs.forEach(function(t){t.synced=0;});return Promise.all([DBX.put('funds',o),DBX.bulkPut('transactions',rs)]).then(function(){toast('Đã lưu');render();scheduleAutoSync();
   if(o.accountId&&o.accountId!==oldAcc){var ab=balances()[o.accountId]||0;var fb=fundBalance(o);if(ab!==fb)setTimeout(function(){confirmBox('Khớp quỹ với số dư '+esc(accName(o.accountId))+'?',esc(accName(o.accountId))+' đang có '+sgrp(ab)+', quỹ đang có '+sgrp(fb)+'. Ghi chênh lệch '+sgrp(ab-fb)+' vào quỹ để hai số bằng nhau (không tạo khoản chuyển). Chỉ đồng ý nếu toàn bộ tiền trong tài khoản này là tiền của quỹ.','Ghi chênh lệch').then(function(ok){if(!ok)return;fundMatch(o);});},300);}});},
  onDelete:isNew?null:function(){var used=S.fundMoves.some(function(m){return m.fundId===f.id&&!m.deletedAt;})||liveTx().some(function(t){return t.fundId===f.id||t.overFund===f.id;});
   return confirmBox(used?'Ẩn quỹ "'+esc(f.name)+'"?':'Xóa quỹ "'+esc(f.name)+'"?',used?'Quỹ đã có giao dịch nên sẽ được ẩn, lịch sử giữ nguyên.':'',used?'Ẩn':'Xóa').then(function(ok){if(!ok)return false;if(used){f.archived=true;f.updatedAt=nowIso();return DBX.put('funds',f).then(function(){UI.sub='funds';render();});}S.funds=S.funds.filter(function(x){return x.id!==f.id;});return DBX.del('funds',f.id).then(function(){UI.sub='funds';render();});});},deleteLabel:'Xóa/ẩn'});
 formToggle('kind',{target:function(v){return v!=='date';},perCycle:function(v){return v!=='em';}});
}
function fundMatch(f){var ab=balances()[f.accountId]||0;var d=ab-fundBalance(f);if(!d)return Promise.resolve();if(ab<0){toast(accName(f.accountId)+' đang âm. Kiểm tra lại giao dịch hoặc chuyển tiền bù vào trước',true);return Promise.resolve();}return addFundMoves([{fundId:f.id,amount:d,date:todayStr(),source:'manual',note:'Khớp số dư '+accName(f.accountId)}]).then(function(){toast('Đã ghi chênh lệch '+sgrp(d)+' vào quỹ');render();scheduleAutoSync();},function(e){toast('Không ghi được: '+e.message,true);});}
/* Chuyển tiền giữa hai quỹ: hai khoản nạp, rút có chung pairId; quỹ gắn tài khoản khác nhau thì ghi kèm một khoản Chuyển */
function fundPair(a,b,amt,other){
 var p=uid(),A=a.accountId&&accById(a.accountId)?a.accountId:'',B=b.accountId&&accById(b.accountId)?b.accountId:'',one=A!==B;
 return addFundMoves([{fundId:a.id,amount:-amt,source:'pair',pairId:p,note:'Chuyển sang '+b.name,from:one&&A?(B||other):null},{fundId:b.id,amount:amt,source:'pair',pairId:p,note:'Từ '+a.name,from:one&&B&&!A?other:null}]);
}
function fundXferForm(f,x,to){
 var bal=fundFree(f),l=liveFunds().filter(function(q){return q.id!==f.id;});if(!(bal>0))return toast('Quỹ này không có tiền để chuyển',true);if(!l.length)return toast('Chưa có quỹ nào khác',true);
 var acc=S.accounts.filter(function(a){return !a.archived&&LIQUID[a.type]&&a.id!==f.accountId;}).map(function(a){return [a.id,a.name];}),any=f.accountId||l.some(function(q){return q.accountId;});
 openForm({title:'Chuyển từ '+esc(f.name),text:'Đang có '+grp(bal)+'. Tiền khả dụng thật không đổi.',fields:[{key:'to',label:'Sang quỹ',type:'select',value:l.some(function(q){return q.id===to;})?to:l[0].id,options:l.map(function(q){return [q.id,q.name+' ('+sgrp(fundBalance(q))+')'];})},{key:'amount',label:'Số tiền',type:'money',value:Math.min(bal,x||0)}].concat(any?[{key:'other',label:'Nếu chỉ một quỹ có tài khoản giữ tiền: tài khoản bên kia',type:'select',value:acc[0]?acc[0][0]:'',options:acc}]:[]),
  onSave:function(v){if(!(v.amount>0))return toast('Nhập số tiền',true),false;if(v.amount>bal)return toast('Quỹ chỉ có '+grp(bal),true),false;var g=fundById(v.to),A=f.accountId||'',B=g.accountId||'';if((!A)!==(!B)&&(!v.other||v.other===(A||B)))return toast('Chọn tài khoản bên kia khác '+accName(A||B),true),false;
   return fundPair(f,g,v.amount,v.other).then(function(){toast('Đã chuyển '+grp(v.amount)+' sang '+g.name);render();scheduleAutoSync();});}});
}
function fundPairAsk(m){
 var l=S.fundMoves.filter(function(x){return x.pairId===m.pairId&&!x.deletedAt;}),q=l.filter(function(x){return x.amount>0;})[0],o=l.filter(function(x){return x.amount<0;})[0],bad=q&&fundFree(fundById(q.fundId),q.date)<q.amount;
 return confirmBox('Chuyển quỹ '+grp(Math.abs(m.amount)),(o?esc(fundName(o.fundId)):'')+' sang '+(q?esc(fundName(q.fundId)):'')+', '+fmtD(m.date)+'. '+(bad?'Không xóa được vì tiền đã được chi khỏi '+esc(fundName(q.fundId))+'.':'Sai thì xóa rồi chuyển lại. Xóa thì tiền về quỹ cũ.'),bad?'Đóng':'Xóa').then(function(ok){if(!ok||bad)return;
  var now=nowIso(),xs=S.transactions.filter(function(t){return !t.deletedAt&&l.some(function(x){return x.xferId===t.id;});}),all=l.concat(xs),bk=all.map(function(x){return [x.deletedAt,x.updatedAt,x.synced];});all.forEach(function(x){x.deletedAt=now;x.updatedAt=now;x.synced=0;});
  return DBX.multiPut({fundmoves:l,transactions:xs}).then(function(){toast('Đã xóa');render();scheduleAutoSync();},function(e){all.forEach(function(x,i){x.deletedAt=bk[i][0];x.updatedAt=bk[i][1];x.synced=bk[i][2];});toast('Không ghi được: '+e.message,true);});});
}
function fundMoveForm(f,sign,m,x0){
 if(m&&m.pairId)return fundPairAsk(m);
 var isNew=!m;m=m||{amount:x0||0,date:todayStr(),note:''};
 var linked=!!(f.accountId&&accById(f.accountId));var x=(!isNew&&m.xferId)?S.transactions.filter(function(t){return t.id===m.xferId&&!t.deletedAt;})[0]:null;
 var opts=S.accounts.filter(function(a){return !a.archived&&LIQUID[a.type]&&a.id!==f.accountId;}).map(function(a){return [a.id,a.name];});
 var last=accById(S.settings.lastAccount);var defAcc=(last&&!last.archived&&LIQUID[last.type]&&last.id!==f.accountId)?last.id:(opts[0]?opts[0][0]:'');
 var fields=[{key:'amount',label:'Số tiền',type:'money',value:Math.abs(m.amount)},{key:'date',label:'Ngày',type:'date',value:m.date},{key:'note',label:'Ghi chú',value:m.note}];
 if(x){var oth0=m.amount>0?x.accountId:x.toAccountId;var fs0=m.amount>0?x.toAccountId:x.accountId;var o2=opts.filter(function(o){return o[0]!==fs0;});if(!o2.some(function(o){return o[0]===oth0;})&&accById(oth0))o2.push([oth0,accName(oth0)]);fields.push({key:'other',label:'Tài khoản bên kia của khoản chuyển',type:'select',value:oth0,options:o2});}
 if(isNew&&linked)fields.push({key:'from',label:sign>0?'Chuyển tiền từ (sang '+esc(accName(f.accountId))+')':'Chuyển tiền về (từ '+esc(accName(f.accountId))+')',type:'select',value:defAcc,options:opts.concat([['','Không chuyển tiền, chỉ ghi vào quỹ']])});
 if(!isNew)fields.push({key:'neg',label:'Đây là khoản rút',type:'check',value:m.amount<0});
 openForm({title:isNew?(sign>0?'Nạp vào ':'Rút từ ')+esc(f.name):'Sửa khoản nạp/rút',text:(!isNew&&!x&&linked)?'Khoản này không đi kèm khoản Chuyển nào: sửa số tiền ở đây làm quỹ lệch số dư '+esc(accName(f.accountId))+'.':x?'Khoản này đi kèm khoản Chuyển '+esc(accName(x.accountId))+' → '+esc(accName(x.toAccountId))+'. Sửa ở đây thì khoản chuyển đổi theo; xóa thì xóa cả khoản chuyển.':isNew&&sign>0?roomText(fundRoom()):'',fields:fields,
  onSave:function cfgSave(v){if(!v.amount)return toast('Nhập số tiền',true),false;if(!validYMD(v.date))return toast('Ngày không hợp lệ',true),false;var s=isNew?sign:(v.neg?-1:1);
   var rc=s>0?roomCheck(Math.max(0,fundBalance(f)-(isNew?0:m.amount)+v.amount)-Math.max(0,fundBalance(f)),v,cfgSave,budget().salary>0?Math.min(v.amount,fundSoon(forecast({n:1})).set[f.id]||0):0):null;if(rc!==null)return rc;
   var add=function(){return addFundMoves([{fundId:f.id,amount:s*v.amount,date:v.date,note:v.note,source:'manual',from:v.from||null}]).then(function(){toast('Đã ghi');render();scheduleAutoSync();});};
   var lw=fundLow(f,m,{amount:s*v.amount,date:v.date});if(lw)return toast(isNew?'Quỹ không đủ: chỉ rút được tối đa '+grp(Math.max(0,v.amount+lw)):'Sửa như vậy quỹ sẽ âm '+grp(-lw)+' vì tiền đã được chi hoặc rút',true),false;
   if(isNew)return add();
   var mb=Object.assign({},m);var xb=x?Object.assign({},x):null;var now=nowIso();m.amount=s*v.amount;m.date=v.date;m.note=v.note;m.updatedAt=now;m.synced=0;
   if(x){var fside=mb.amount>0?x.toAccountId:x.accountId;var other=v.other||(mb.amount>0?x.accountId:x.toAccountId);if(!fside||!other||other===fside){Object.assign(m,mb);return toast('Tài khoản bên kia phải khác '+accName(fside),true),false;}x.amount=Math.abs(v.amount);x.date=v.date;x.accountId=s>0?other:fside;x.toAccountId=s>0?fside:other;x.updatedAt=now;x.synced=0;} /* phía quỹ giữ theo khoản chuyển ban đầu, kể cả khi quỹ đã đổi tài khoản */
   return (x?DBX.multiPut({fundmoves:[m],transactions:[x]}):DBX.put('fundmoves',m)).catch(function(e){Object.keys(m).forEach(function(k){delete m[k];});Object.assign(m,mb);if(x){Object.keys(x).forEach(function(k){delete x[k];});Object.assign(x,xb);}throw e;}).then(function(){if(x)sortTx();toast('Đã lưu');render();scheduleAutoSync();});},
  onDelete:isNew?null:function(){var lx=fundLow(f,m);if(lx)return toast('Không xóa được: tiền này đã được chi hoặc rút, xóa thì quỹ âm '+grp(-lx),true),false;return confirmBox('Xóa khoản này?',x?'Xóa cả khoản Chuyển '+grp(x.amount)+' đi kèm.':'','Xóa').then(function(ok){if(!ok)return false;var mb=Object.assign({},m);var xb=x?Object.assign({},x):null;var now=nowIso();m.deletedAt=now;m.updatedAt=now;m.synced=0;if(x){x.deletedAt=now;x.updatedAt=now;x.synced=0;}
   return (x?DBX.multiPut({fundmoves:[m],transactions:[x]}):DBX.put('fundmoves',m)).catch(function(e){Object.keys(m).forEach(function(k){delete m[k];});Object.assign(m,mb);if(x){Object.keys(x).forEach(function(k){delete x[k];});Object.assign(x,xb);}throw e;}).then(function(){toast('Đã xóa');render();scheduleAutoSync();});});}});
}

/* ---------- Chia lương, chia thưởng ---------- */
function splitNote(p,bonus){
 var cy=cycleAt(),bd=bonus?[]:bonusDue(cy.from,cy.to),L=[p.room.soft==null?'Số điền sẵn là mức nạp mỗi kỳ đã đặt, trừ phần đã nạp trong kỳ.':'Số điền sẵn tính như Dự báo, theo tiền thật đang có'+(': chừa đủ chi tiêu tới ngày lương '+fmtDM(p.room.payday)+', trả vay và trả thẻ rồi mới nạp quỹ')+'.'];
 if(p.lack>=5e4)L.push('<b>Còn thiếu '+upTr(p.lack)+'</b> cho khoản tới hạn trong kỳ'+(bd.length?', chờ thưởng về.':'.'));
 if(p.card>=5e4)L.push('<b>Đang dùng tạm '+upTr(p.card)+' tiền để dành trả thẻ</b> cho khoản tới hạn, kỳ sau phải bù lại.');
 if(bd.length)L.push('Chưa tính '+bonusText(bd)+'. Khi ghi thưởng, màn Chia thưởng điền tiếp phần còn lại.');return '<br>'+L.join(' ');
}
function openSalarySplit(t){
 if(t.date>todayStr())return toast('Lương ghi ngày '+fmtD(t.date)+' chưa tới, hôm đó hãy chia',true); /* số gợi ý tính theo kỳ đang chạy */
 var b=budget();var ef=emergencyFund();
 var prev=liveTx().filter(function(x){if(x.id===t.id||x.type!=='income'||!x.splitDone)return false;var c=catById(x.categoryId);if(!c||c.role!=='salary')return false;var dd=dayDiff(x.date,t.date);return dd>=0&&dd<10;})[0]; /* lương trả làm hai lần trong cùng kỳ: phần đã nạp lần trước được trừ ra */
 var hot=hotCard(),p=splitFill(Math.max(0,t.amount-Math.min(hot,t.amount)),false),fill=p.out;
 var sk=liveFunds().filter(function(f){return f.kind==='sinking'&&(f.perCycle>0||p.soon.all[f.id]>0);});
 var rmNote=splitNote(p,false);
 var upOf=function(v,em){var u=em?fundUp(ef,v.em||0):0;sk.forEach(function(f){u+=fundUp(f,v['s_'+f.id]||0);});return u;};
 var skFields=sk.map(function(f){return {key:'s_'+f.id,label:'Nạp '+esc(f.name)+splitWhy(p,f),type:'money',value:fill[f.id]||0};});
 var skMoves=function(v){return sk.map(function(f){return {fundId:f.id,amount:v['s_'+f.id]||0,date:t.date,source:'salary',txId:t.id,note:'Từ lương '+fmtDM(t.date),from:t.accountId};});};
 var skAcc=sk.filter(function(f){return f.accountId&&f.accountId!==t.accountId&&accById(f.accountId);});
 var skNote=skAcc.length?'<br>Quỹ gắn tài khoản ('+skAcc.map(function(f){return esc(f.name)+' → '+esc(accName(f.accountId));}).join(', ')+'): app ghi kèm khoản Chuyển, nhớ chuyển tiền thật.':'';var prevNote=prev?'<br><b>Kỳ này đã chia lương ngày '+fmtDM(prev.date)+'</b>, app chỉ điền phần còn thiếu.':'';
 if(hot>0){var tc=targetCard();
  openForm({title:'Chia lương '+fmtMoney(t.amount),text:'Kỳ này: Trả nợ vay '+grp(b.debt)+' · Thiết yếu '+grp(b.need)+' · Linh hoạt tối đa '+grp(b.flex)+'.<br>Đang có '+grp(hot)+' nợ thẻ quá hạn, bị tính lãi: trả '+(tc?'<b>'+esc(tc.name)+'</b>':'phần này')+' trước, chưa nạp quỹ khẩn cấp.'+rmNote+skNote+prevNote,fields:[{key:'pay',label:'Trả nợ thẻ quá hạn',type:'money',value:Math.min(hot,t.amount)}].concat(skFields),saveLabel:'Ghi',onSave:function save(v){
   var tot0=(v.pay||0);sk.forEach(function(f){tot0+=v['s_'+f.id]||0;});if(tot0>t.amount)return toast('Tổng '+grp(tot0)+' vượt số lương '+grp(t.amount),true),false;
   var rc=roomCheck(upOf(v),v,save,splitFree(p,v,'s_'));if(rc!==null)return rc;
   return addFundMoves(skMoves(v),t).then(function(){var sn=0;sk.forEach(function(f){sn+=v['s_'+f.id]||0;});if(sn)toast('Đã nạp '+fmtMoney(sn)+' vào quỹ');render();scheduleAutoSync();if(!v.pay)return;var tcd=tc?Math.max(0,-(balances()[tc.id]||0)):v.pay;var payNow=Math.min(v.pay,tcd);if(v.pay>payNow)setTimeout(function(){toast('Còn '+grp(v.pay-payNow)+' để trả thẻ khác',true);},2200);setTimeout(function(){openEntry(null,{type:'transfer',amount:payNow,note:'Trả nợ thẻ từ lương '+fmtDM(t.date)+(v.pay>payNow?' · còn '+grp(v.pay-payNow)+' trả thẻ khác':''),accountId:t.accountId,toAccountId:tc?tc.id:null,toCard:!tc});},sn?900:60);});}});
  return;
 }
 if(!ef&&!sk.length){markSplit(t);toast('Chưa có Quỹ khẩn cấp để nạp. Tạo quỹ ở Khác → Quỹ.',true);return;}
 var efAcc=ef&&ef.accountId&&accById(ef.accountId)&&ef.accountId!==t.accountId?accById(ef.accountId):null;
 openForm({title:'Chia lương '+fmtMoney(t.amount),text:'Kỳ này: Trả nợ vay '+grp(b.debt)+' · Thiết yếu '+grp(b.need)+' · Linh hoạt tối đa '+grp(b.flex)+'.'+(efAcc?'<br>App ghi kèm khoản Chuyển từ '+esc(accName(t.accountId))+' sang <b>'+esc(efAcc.name)+'</b> (tài khoản giữ tiền quỹ). Nhớ chuyển tiền thật trong app ngân hàng.':'')+(ef?'':'<br>Chưa có Quỹ khẩn cấp (tạo ở Khác → Quỹ).')+rmNote+skNote+prevNote,fields:(ef?[{key:'em',label:'Nạp '+esc(ef.name)+splitWhy(p,ef),type:'money',value:fill[ef.id]||0}]:[]).concat(skFields),saveLabel:'Nạp quỹ',onSave:function save(v){
  var mv=(ef?[{fundId:ef.id,amount:v.em||0,date:t.date,source:'salary',txId:t.id,note:'Từ lương '+fmtDM(t.date),from:t.accountId}]:[]).concat(skMoves(v));var sn=0;mv.forEach(function(m){sn+=m.amount;});if(sn>t.amount)return toast('Tổng '+grp(sn)+' vượt số lương '+grp(t.amount),true),false;
  var rc=roomCheck(upOf(v,ef),v,save,splitFree(p,v,'s_'));if(rc!==null)return rc;
  return addFundMoves(mv,t).then(function(){if(sn)toast('Đã nạp '+fmtMoney(sn)+' vào quỹ');render();scheduleAutoSync();});}});
}
function markSplit(t){t.splitDone=true;return DBX.put('transactions',t).then(function(){return collectMark().catch(function(){});}).then(function(){render();});}
/* 2.17: thứ tự chia thưởng và tiền dư, sau khi trả nợ thẻ quá hạn. Khoản có ngày cần chỉ bù phần mà mức nạp mỗi kỳ không kịp */
var ALLOC_TEXT='nợ thẻ quá hạn, khoản không hoãn được trong 3 tháng tới, quỹ khẩn cấp tới nửa tháng, các khoản không hoãn được còn lại trong 12 tháng, quỹ khẩn cấp tới 1 tháng, trả trước khoản vay lãi trên 12% một năm, quỹ khẩn cấp tới 3 tháng, khoản hoãn được, quỹ để dành dần';
function openBonusSplit(t){
 if(t.date>todayStr())return toast('Thưởng ghi ngày '+fmtD(t.date)+' chưa tới, hôm đó hãy chia',true);
 var fs=liveFunds();if(!fs.length){markSplit(t);toast('Chưa có quỹ nào để chia thưởng. Tạo quỹ ở Khác → Quỹ.',true);return;}var cdebt=hotCard(),rm=fundRoom();var tc=cdebt>0?targetCard():null;
 var cardPay=Math.min(t.amount,cdebt),al=splitFill(t.amount-cardPay,true),sug=al.out;
 var fields=(cdebt>0?[{key:'card',label:'Trả nợ thẻ quá hạn ('+grp(cdebt)+(tc?', trả '+esc(tc.name)+' trước':'')+')',type:'money',value:cardPay}]:[]).concat(fs.map(function(f){return {key:'f_'+f.id,label:esc(f.name)+' (đang có '+sgrp(fundBalance(f))+(fundMode(f)==='date'?', có ngày cần':f.target?' / '+grp(f.target):'')+')'+splitWhy(al,f).replace(' (',' · ').replace(/\)$/,''),type:'money',value:sug[f.id]||0};}));
 openForm({title:'Chia thưởng '+fmtMoney(t.amount),text:'App điền sẵn theo thứ tự: nợ thẻ quá hạn, khoản không hoãn được mà mức nạp mỗi kỳ không kịp, quỹ khẩn cấp, rồi các khoản còn lại.'+splitNote(al,true)+(fs.some(function(f){return f.accountId&&f.accountId!==t.accountId&&accById(f.accountId);})?'<br>Quỹ gắn tài khoản ('+fs.filter(function(f){return f.accountId&&f.accountId!==t.accountId&&accById(f.accountId);}).map(function(f){return esc(f.name)+' → '+esc(accName(f.accountId));}).join(', ')+'): app ghi kèm khoản Chuyển từ '+esc(accName(t.accountId))+', nhớ chuyển tiền thật.':'')+(al.loan?'<br><b>'+allocLoan(al)+'</b>':'')+(rm.soft==null?'':' Phần chưa chia để lại trong tài khoản.')+'<br>Chưa chia: <b id="bonus-left" data-amt="'+t.amount+'"></b>',
  fields:fields,saveLabel:'Ghi',
  onSave:function save(v){var tot=v.card||0;fs.forEach(function(f){tot+=v['f_'+f.id]||0;});if(tot>t.amount)return toast('Tổng '+grp(tot)+' vượt số thưởng '+grp(t.amount),true),false;
   var up=0;fs.forEach(function(f){up+=fundUp(f,v['f_'+f.id]||0);});var rc=roomCheck(up,v,save,splitFree(al,v,'f_'));if(rc!==null)return rc;
   return addFundMoves(fs.map(function(f){return {fundId:f.id,amount:v['f_'+f.id]||0,date:t.date,source:'bonus',txId:t.id,note:'Từ thưởng '+fmtDM(t.date),from:t.accountId};}),t).then(function(){var sf=tot-(v.card||0);if(sf||!v.card)toast(sf?'Đã chia '+fmtMoney(sf)+' vào quỹ':'Chưa nạp quỹ nào, tiền thưởng để lại trong tài khoản');render();scheduleAutoSync();
    var tcd=tc?Math.max(0,-(balances()[tc.id]||0)):v.card;var payNow=Math.min(v.card||0,tcd);if((v.card||0)>payNow)setTimeout(function(){toast('Còn '+grp(v.card-payNow)+' để trả thẻ khác',true);},2600);
    if(payNow>0)setTimeout(function(){openEntry(null,{type:'transfer',amount:payNow,note:'Trả nợ thẻ từ thưởng '+fmtDM(t.date)+((v.card||0)>payNow?' · còn '+grp(v.card-payNow)+' trả thẻ khác':''),accountId:t.accountId,toAccountId:tc?tc.id:null,toCard:!tc});},300);});}});
 bonusLeft();
}
function bonusLeft(){var el=$('#bonus-left');if(!el)return;var amt=Number(el.getAttribute('data-amt'))||0;var sum=0;$$('.modal input.money').forEach(function(i){sum+=digits(i.value);});var left=amt-sum;el.textContent=(left<0?'vượt ':'')+grp(left);el.className=left<0?'exp':'';}
document.addEventListener('input',function(e){if(e.target&&e.target.closest&&e.target.closest('.modal')&&$('#bonus-left'))setTimeout(bonusLeft,0);});

/* ---------- Màn hình: tài sản và nợ, khoản vay, đối chiếu ---------- */
function accLine(a,bal,act){var b=bal[a.id]||0;return '<button class="row" data-act="'+(act||'acc-edit')+'" data-id="'+a.id+'"><span class="row-ic">'+accIco(a)+'</span><span class="row-main"><span>'+esc(a.name)+(a.archived?' <small>(đã ẩn)</small>':'')+'</span><small>'+(ACC_TYPES[a.type]||'')+(a.note?' · '+esc(a.note):'')+'</small></span><span class="tx-amt'+(b<0?' exp':'')+'">'+fmtMoney(b)+'</span><span class="chev">›</span></button>';}
/* 2.25: đồng hồ tài sản và nợ, biểu đồ tài sản ròng từ quá khứ tới dự báo.
   Mỗi điểm: tiền (các tài khoản, kể cả trong quỹ), vàng và tài sản, nợ thẻ, khoản vay (gồm đi vay theo người), khác (phần còn lại để cộng ra đúng tài sản ròng; không gồm phải thu) */
var NTV=null;
function ntData(span){
 var m=metrics(),td=todayStr(),cur=td.slice(0,7),has=budget().salary>0,F=has?forecast({span:span}):null,n=F?F.n:Number(span)||36,pt=[];
 netByMonth(0).filter(function(r){return r.m<cur;}).slice(-Math.min(36,n)).forEach(function(r){pt.push(ntPoint(r.end,'Cuối tháng '+r.m.slice(5)+'/'+r.m.slice(0,4),r.net,r.liquid,r.assets,r.card,r.loans));});
 var now=pt.length;pt.push(ntPoint(td,'Hôm nay',m.net,m.liquid,m.assets,m.card,m.loans+m.personPay));
 var infl=F?F.fs.inflPct:0,long=F&&F.n>=60,real=!!(long&&infl>0&&!UI.fcNom);
 if(F)F.pts.forEach(function(r,i){if(i===0&&r.end<=td)return;var g=real?r.gr:1,P=function(v){return Math.max(0,v);},liq=P(r.cash)+P(r.E)+r.sinks.reduce(function(s,x){return s+P(x.bal);},0);
  /* xem theo giá hôm nay: vàng, tài sản giữ nguyên giá hôm nay, các số khác quy về giá hôm nay */
  pt.push(ntPoint(r.end,i?'Cuối kỳ lương '+fmtMY(r.date):'Tới ngày lương '+fmtDM(addDays(r.end,1)),(r.net-m.assets)/g+m.assets,liq/g,m.assets,(r.U+r.sh)/g,(r.loans+m.personPay)/g,1));});
 return {pt:pt,now:now,F:F,real:real,long:long,infl:infl,i:now};
}
/* Đồng hồ nửa vòng: cả vòng là tài sản cộng nợ, chia đúng theo số tiền (phần quá nhỏ vẫn chừa một vạch mỏng để thấy). Kim chỉ ranh giới tài sản và nợ, vạch xám ở đỉnh là mức hai bên bằng nhau */
function ntGauge(p){
 var W=340,H=176,cx=170,cy=152,R=128,T=26,gap=.014,s='',t0=0,tot=p.a+p.b,seg=p.A.concat(p.D.slice().reverse()),pt=function(r,t){var a=Math.PI*(1-t);return (cx+r*Math.cos(a)).toFixed(1)+' '+(cy-r*Math.sin(a)).toFixed(1);},
  arc=function(a,z,c){s+='<path d="M'+pt(R,a)+'A'+R+' '+R+' 0 0 1 '+pt(R,z)+'L'+pt(R-T,z)+'A'+(R-T)+' '+(R-T)+' 0 0 0 '+pt(R-T,a)+'Z" fill="'+c+'"/>';};
 if(!seg.length)arc(0,1,'var(--surface2)');
 var vs=seg.map(function(b){return Math.max(.008,b.v/tot);}),k=(1-gap*(seg.length-1))/vs.reduce(function(a,b){return a+b;},0);
 seg.forEach(function(b,i){var t1=t0+vs[i]*k;arc(t0,t1,b.c);t0=t1+gap;});
 s+='<path d="M'+pt(R+5,.5)+'L'+pt(R+13,.5)+'" stroke="var(--ink3)" stroke-width="2" stroke-linecap="round"/>'+(tot>0?'<text x="'+(cx-R+T/2)+'" y="'+(cy+18)+'" class="ngs">Tài sản '+Math.round(p.a/tot*100)+'%</text><text x="'+(cx+R-T/2)+'" y="'+(cy+18)+'" class="ngs">Nợ '+(100-Math.round(p.a/tot*100))+'%</text>':'');
 return '<svg viewBox="0 0 '+W+' '+H+'" class="lchart ntg" role="img" aria-label="Tài sản '+milT(p.a)+', nợ '+milT(p.b)+', tài sản ròng '+milT(p.net)+'">'+s+'<text x="'+cx+'" y="'+(cy-49)+'" class="ngs">Tài sản ròng</text><text x="'+cx+'" y="'+(cy-19)+'" class="ngn">'+milT(p.net)+'</text><text x="'+cx+'" y="'+(cy+7)+'" class="ngs">'+ntSay(p)+'</text></svg>';
}
function ntTop(D){var p=D.pt[D.i],n=D.pt[D.now],d=p.net-n.net,rows=D.pt.reduce(function(m,x){return Math.max(m,x.A.length,x.D.length);},1),
  col=function(t,l,tot){return '<div><div class="ngt"><span>'+t+'</span><b>'+milT(tot)+'</b></div>'+l.map(function(b){return '<div class="ngi"><i style="background:'+b.c+'"></i><span>'+b.n+'</span><b>'+milT(b.v)+'</b></div>';}).join('')+'</div>';};
 return '<div class="nthd"><b>'+p.t+(p.f?' (dự báo)':'')+'</b><small>'+(D.i!==D.now&&Math.abs(d)>=5e4?(p.f?(d>0?'Hơn':'Kém')+' hôm nay '+milT(Math.abs(d)):'Hôm nay '+(d<0?'hơn':'kém')+' lúc đó '+milT(Math.abs(d))):D.i!==D.now?'Bằng hôm nay':'')+'</small></div>'+ntGauge(p)+
  '<div class="ngl" style="min-height:'+(31+rows*25)+'px">'+col('Tài sản',p.A,p.a)+col('Nợ',p.D,p.b)+'</div>';}
function ntChart(D){
 var g=ntGeo(D),s='',ln=function(a,z,d){if(z<=a)return '';var o=[];for(var i=a;i<=z;i++)o.push(g.X(i).toFixed(1)+','+g.Y(g.v[i]).toFixed(1));return '<polyline points="'+o.join(' ')+'" fill="none" stroke="var(--c1)" stroke-width="2" stroke-linejoin="round"'+(d?' stroke-dasharray="5 4"':'')+'/>';};
 if(g.mn<=0&&g.mx>=0){var y0=g.Y(0);s+='<line x1="4" x2="'+(g.W-4)+'" y1="'+y0.toFixed(1)+'" y2="'+y0.toFixed(1)+'" stroke="var(--ink3)" stroke-dasharray="3 3"/>';}
 var xn=g.X(D.now),lg=g.n>60,lab=function(d){return lg?d.slice(0,4):d.slice(5,7)+'/'+d.slice(2,4);},lw=lg?24:28,bx=[],tk=[];s+='<line x1="'+xn.toFixed(1)+'" x2="'+xn.toFixed(1)+'" y1="'+(g.pt-12)+'" y2="'+(g.H-24)+'" stroke="var(--line)"/>';
 var tx=function(x,t,b){s+='<text x="'+x.toFixed(1)+'" y="'+(g.H-7)+'" font-size="10" text-anchor="middle" fill="var(--ink'+(b?'':'2')+')"'+(b?' font-weight="600"':'')+'>'+t+'</text>';},xc=Math.max(16,Math.min(g.W-16,xn));bx[0]=[xc-14,xc+14];tx(xc,'Nay',1);
 [g.n-1,0].concat(D.pt.map(function(p,i){return i;}).filter(function(i){return lg?i&&D.pt[i].d.slice(0,4)!==D.pt[i-1].d.slice(0,4):i%Math.max(1,Math.ceil(g.n/6))===0;})).forEach(function(i){if(i===D.now)return;var x=Math.max(lw/2+1,Math.min(g.W-lw/2-1,g.X(i)));if(bx.some(function(b){return x-lw/2<b[1]+6&&x+lw/2>b[0]-6;}))return;bx.push([x-lw/2,x+lw/2]);tk.push(i);tx(x,lab(D.pt[i].d));});
 /* 2.26: số tiền ngay trên đường. Xếp theo mức cần thiết: hôm nay, cuối, lúc hết âm, đầu, thấp nhất, cao nhất, rồi các mốc thời gian bên dưới; chỗ nào đè số khác hoặc đè đường thì bỏ */
 var num='',z=ntZero(D),seen={},put=function(i,t,must){if(seen[i])return;t=t||milT(g.v[i]);if(!must&&seen['t'+t])return;var w=t.length*5.8,x=g.X(i),y=g.Y(g.v[i]),try_=[[x-w/2,y-8],[x-w-2,y-6],[x+3,y-6],[x-w/2,y+16],[x+3,y+14],[x-w-2,y+14],[x-w/2,y-20],[x-w/2,y+27]];
  for(var p=0;p<(must?2:1);p++)for(var k=0;k<try_.length;k++){var x0=Math.max(2,Math.min(g.W-2-w,try_[k][0])),ty=try_[k][1],b=[x0,x0+w,ty-9,ty+2];if(b[2]<4||b[3]>g.H-20||D.lb.some(function(o){return b[0]<o[1]+4&&b[1]>o[0]-4&&b[2]<o[3]+1&&b[3]>o[2]-1;}))continue;
   var cr=false;if(!p&&g.n>1)for(var q=b[0];q<=b[1]&&!cr;q+=3){var f=(q-g.X(0))/(g.X(g.n-1)-g.X(0))*(g.n-1);if(f<0||f>g.n-1)continue;var a=Math.min(g.n-1,Math.floor(f)),c=Math.min(g.n-1,a+1),yy=g.Y(g.v[a]+(g.v[c]-g.v[a])*(f-a));cr=yy>b[2]&&yy<b[3];}if(cr)continue;
   seen[i]=seen['t'+t]=1;D.lb.push(b);num+='<g class="ntn"><circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="3" fill="var(--c1)" stroke="var(--surface)" stroke-width="1.5"/><text class="fcn" x="'+x0.toFixed(1)+'" y="'+ty.toFixed(1)+'">'+t+'</text></g>';return;}};
 D.lb=[];put(D.now,'',1);put(g.n-1,'',1);if(z>0)put(z,'Hết âm '+fmtMY(D.pt[z].d),1);put(0,'',1);put(g.v.indexOf(Math.min.apply(null,g.v)),'',1);put(g.v.indexOf(Math.max.apply(null,g.v)),'',1);
 tk.filter(function(x,k){return k%2;}).concat(tk).forEach(function(i){put(i);});
 if(y0!=null&&!D.lb.some(function(o){return o[0]<14&&o[2]<y0+1&&o[3]>y0-14;}))s+='<text x="4" y="'+(y0-3).toFixed(1)+'" font-size="10" fill="var(--ink2)">0</text>';
 return '<svg viewBox="0 0 '+g.W+' '+g.H+'" class="lchart fcsvg ntsvg" role="img" aria-label="Tài sản ròng đã qua và dự báo">'+s+ln(0,D.now)+ln(D.now,g.n-1,1)+num+'<g id="nt-cur">'+ntCur(D,g)+'</g><rect width="'+g.W+'" height="'+g.H+'" fill="transparent"/></svg>';
}
function ntCur(D,g){var x=g.X(D.i).toFixed(1),o='<circle cx="'+x+'" cy="'+g.Y(g.v[D.i]).toFixed(1)+'" r="4.5" fill="var(--c1)" stroke="var(--surface)" stroke-width="2"/>';if(D.i===D.now)return o;var b=ntTag(D,g);
 return '<line x1="'+x+'" x2="'+x+'" y1="'+(g.pt-12)+'" y2="'+(g.H-24)+'" stroke="var(--accent)" stroke-width="1.5"/>'+o+'<rect x="'+b.x.toFixed(1)+'" y="'+b.y.toFixed(1)+'" width="'+b.w.toFixed(1)+'" height="18" rx="6" fill="var(--accent)"/><text x="'+(b.x+b.w/2).toFixed(1)+'" y="'+(b.y+12.8).toFixed(1)+'" font-size="11" font-weight="600" text-anchor="middle" fill="var(--accent-ink)">'+b.t+'</text>';}
function ntHide(D,g){var b=ntTag(D,g),l=$$('.ntn');D.lb.forEach(function(o,k){if(l[k])l[k].style.visibility=D.i!==D.now&&b.x<o[1]+2&&b.x+b.w>o[0]-2&&b.y<o[3]+2&&b.y+18>o[2]-2?'hidden':'';});}
function ntPick(i){var D=NTV;if(!D||!$('#nt-top'))return;i=Math.max(0,Math.min(D.pt.length-1,i));if(i===D.i)return;D.i=i;$('#nt-top').innerHTML=ntTop(D);var g=ntGeo(D);$('#nt-cur').innerHTML=ntCur(D,g);ntHide(D,g);$('#nt-now').style.visibility=i===D.now?'hidden':'';}
/* Chạm, kéo trên biểu đồ tài sản ròng */
(function(){var on=null,go=function(e){var D=NTV;if(!on||!D||!on.isConnected)return;var r=on.getBoundingClientRect(),g=ntGeo(D);ntPick(g.n<2?0:Math.round(((e.clientX-r.left)/r.width*g.W-g.pl)/(g.W-g.pl-g.pr)*(g.n-1)));};
 document.addEventListener('pointerdown',function(e){on=e.target.closest?e.target.closest('.ntsvg'):null;go(e);});document.addEventListener('pointermove',go);['pointerup','pointercancel'].forEach(function(k){document.addEventListener(k,function(){on=null;});});})();
function ntHtml(){
 var fs=fcSettings(),sp=UI.netSpan||'12';if(sp==='retire'&&!fs.ry)sp='12';var D=NTV=ntData(sp),F=D.F,b=function(v,l){return '<button data-act="nt-span" data-v="'+v+'" class="'+(sp===v?'on':'')+'" aria-pressed="'+(sp===v)+'">'+l+'</button>';},n0=D.pt[D.now].net,z='';
 if(F&&n0<0){var zi=ntZero(D);z=zi>0?'Dự báo tài sản ròng hết âm từ '+fmtMY(D.pt[zi].d)+'. ':'Tới cuối thời gian đang xem tài sản ròng vẫn còn âm. ';}
 return '<div class="card fcbox" id="nt-top">'+ntTop(D)+'</div>'+
  '<h2>Tài sản ròng qua thời gian</h2>'+(F?'<div class="seg fcspan">'+b('6','6 kỳ')+b('12','1 năm')+b('24','2 năm')+b('60','5 năm')+b('120','10 năm')+b('retire','Tới hưu')+'</div>':'')+
  (D.long?(D.infl>0?'<div class="seg mini fcunit"><button data-act="fc-unit" data-v="0" class="'+(D.real?'on':'')+'" aria-pressed="'+D.real+'">Giá hôm nay</button><button data-act="fc-unit" data-v="1" class="'+(D.real?'':'on')+'" aria-pressed="'+!D.real+'">Tiền năm đó</button></div>':'<button class="notice" data-act="fc-infl">⚠️ <span>Chưa tính giá cả tăng nên số ở xa cao hơn thực tế. Chạm để đặt mức tăng.</span></button>'):'')+
  '<div class="card fcbox">'+ntChart(D)+'<div class="ntlg"><div class="lg fclg"><span><i style="height:0;width:16px;border-radius:0;border-top:2px solid var(--c1)"></i>Đã qua</span>'+(F?'<span><i style="height:0;width:16px;border-radius:0;border-top:2px dashed var(--c1)"></i>Dự báo</span>':'')+'</div><button class="btn sm" id="nt-now" data-act="nt-now" style="visibility:hidden">Về hôm nay</button></div><p class="hint dph">'+z+'Chạm một thời điểm, hình nửa vòng ở trên đổi theo.'+(F?' Phần nét đứt lấy từ Dự báo dòng tiền: giữ đúng ngân sách'+(F.rows.some(function(r){return r.bonus>0;})?', có thưởng dự kiến':'')+', vàng và tài sản giữ giá hôm nay.':' Đặt lương và ngân sách ở Khác → Ngân sách kỳ lương để xem tiếp phần dự báo.')+'</p></div>';
}
function subNet(){
 var m=metrics();var bal=balances();var acc=S.accounts.filter(function(a){return !a.archived||(bal[a.id]||0);});
 var sec=function(title,types,act){var l=acc.filter(function(a){return types.indexOf(a.type)>=0;});if(!l.length)return '';return '<h2>'+title+'</h2><div class="card">'+l.map(function(a){return accLine(a,bal,act&&act(a));}).join('')+'</div>';};
 return subHeader('Tài sản và nợ')+ntHtml()+'<h2>Hôm nay gồm những gì</h2>'+
  '<div class="kpi two"><div><small>Tiền khả dụng thật</small><b class="'+(m.available<0?'exp':'')+'">'+sgrp(m.available)+'</b></div><div><small>Tài sản ròng</small><b class="'+(m.net<0?'exp':'')+'">'+sgrp(m.net)+'</b></div></div>'+
  '<div class="card" style="margin-top:12px"><div class="kv"><span>Tiền các tài khoản</span><b>'+sgrp(m.liquid)+'</b></div><div class="kv"><span>Nợ thẻ tín dụng</span><b class="'+(m.card?'exp':'')+'">'+(m.card?'−':'')+grp(m.card)+'</b></div><div class="kv"><span>Đã để riêng trong quỹ</span><b>'+(m.funds?'−':'')+grp(m.funds)+'</b></div><div class="kv"><span>= Tiền khả dụng thật</span><b class="'+(m.available<0?'exp':'')+'">'+sgrp(m.available)+'</b></div><div class="kv"><span>Tài sản (vàng…)</span><b>'+grp(m.assets)+'</b></div><div class="kv"><span>Khoản vay</span><b class="'+(m.loans>0?'exp':m.loans<0?'inc':'')+'">'+(m.loans>0?'−':m.loans<0?'+':'')+grp(m.loans)+'</b></div>'+(m.personPay?'<div class="kv"><span>Đi vay theo người</span><b class="exp">−'+grp(m.personPay)+'</b></div>':'')+'<div class="kv"><span>Phải thu (ngoài tài sản ròng)</span><b>'+grp(m.recv)+'</b></div></div>'+
  '<div class="btnrow"><button class="btn primary" data-act="more" data-sub="recon">Đối chiếu số dư</button><button class="btn" data-act="more" data-sub="netmonths">Cân đối theo tháng</button></div>'+
  sec('Tiền',['cash','bank','ewallet','savings'])+sec('Khác (không tính vào tiền)',['other'])+sec('Thẻ tín dụng',['credit'])+sec('Khoản vay',['loan'],function(){return 'loan-open';})+sec('Tài sản',['asset'],function(){return 'asset-value';})+sec('Phải thu',['receivable'])+
  '<p class="hint">Tài sản ròng = tất cả tài khoản (thẻ, khoản vay mang số âm) trừ khoản đi vay theo người; không tính khoản cho vay và phải thu. Tiền khả dụng thật = tiền − nợ thẻ − tiền đã để trong quỹ. Hình nửa vòng: bên trái là tài sản, bên phải là nợ, vạch nhỏ trên đỉnh là chính giữa. Phần tài sản dài qua vạch giữa nghĩa là tài sản nhiều hơn nợ.</p>';
}
function subLoan(){
 var a=accById(UI.loanId);if(!a)return subHeader('Khoản vay','Tài sản và nợ','net')+'<p class="empty">Không tìm thấy.</p>';
 var L=a.loan||{};var li=loanInfo(a);
 var txns=liveTx().filter(function(t){return t.accountId===a.id||t.toAccountId===a.id;});
 return subHeader(esc(a.name),'Tài sản và nợ','net')+'<div class="kpi two"><div><small>Dư nợ</small><b class="exp">'+grp(li.bal)+'</b></div><div><small>Lãi suất</small><b>'+pct(li.rate)+'/năm</b></div></div>'+
  '<div class="card" style="margin-top:12px">'+(L.lender?'<div class="kv"><span>Bên cho vay</span><b>'+esc(L.lender)+'</b></div>':'')+
  (L.principal?'<div class="kv"><span>Số tiền vay</span><b>'+grp(L.principal)+'</b></div>':'')+
  (L.startDate?'<div class="kv"><span>Giải ngân</span><b>'+fmtD(L.startDate)+(L.termMonths?' · '+L.termMonths+' tháng':'')+'</b></div>':'')+
  (li.monthly?'<div class="kv"><span>Trả mỗi tháng</span><b>'+grp(li.monthly)+(L.payDay?' · ngày '+L.payDay:'')+'</b></div>':'')+
  (li.monthly?'<div class="kv"><span>'+(li.next&&li.next<todayStr()?'Quá hạn từ':'Kỳ tới (ước tính)')+'</span><b>'+(li.next?fmtD(li.next)+': ':'')+'gốc '+grp(li.principal)+' · lãi '+grp(li.interest)+'</b></div>':'')+
  ((L.feePct!=null||L.feeAfter>0||L.fullOnly)?'<div class="kv"><span>Phí trả trước</span><b>'+(L.feePct==null&&!(L.feeUntil&&L.feeUntil<todayStr())?(L.feeAfter>0?'chưa nhập mức hiện tại':'chưa nhập'):String(feeAt(L,todayStr())).replace('.',',')+'%')+(L.feeUntil&&L.feeUntil>=todayStr()&&Number(L.feeAfter||0)!==feeAt(L,todayStr())?' · từ '+fmtD(addDays(L.feeUntil,1))+': '+String(L.feeAfter||0).replace('.',',')+'%':'')+(L.fullOnly?' · chỉ tất toán':'')+'</b></div>':'')+(li.payoff?'<div class="kv"><span>Hết nợ nếu trả đều</span><b>'+(li.months>LOAN_MAX?'quá '+LOAN_MAX/12+' năm, lúc đó còn nợ '+grp(loanSim(li.bal,li.rate/1200,li.monthly,li.next,'',0,a.loan.payDay||0).left):fmtD(li.payoff)+' ('+li.months+' kỳ)')+'</b></div>':'')+
  (li.maturity?'<div class="kv"><span>Ngày đáo hạn hợp đồng</span><b>'+fmtD(li.maturity)+'</b></div>':'')+
  (L.prepay?'<div class="kv"><span>Trả trước hạn</span><b style="white-space:normal">'+esc(L.prepay)+'</b></div>':'')+'</div>'+
  '<div class="btnrow"><button class="btn primary" data-act="loan-pay" data-id="'+a.id+'">'+(li.rate>0?'Ghi kỳ trả':'Ghi trả')+'</button><button class="btn" data-act="loan-edit" data-id="'+a.id+'">Sửa thông tin</button><button class="btn" data-act="recon-one" data-id="'+a.id+'">Đối chiếu dư nợ</button></div>'+
  '<h2>Lịch sử</h2>'+txList(txns,'loan')+'<p class="hint">Gốc ghi là Chuyển từ tài khoản trả sang khoản vay (giảm dư nợ, không tính vào chi). Lãi ghi là khoản Chi hạng mục Lãi vay ngân hàng, tính vào phần Trả nợ của ngân sách.</p>';
}
function loanForm(a){
 var L=a.loan||{};
 openForm({title:'Thông tin khoản vay',fields:[{key:'lender',label:'Bên cho vay',value:L.lender||''},{key:'principal',label:'Số tiền vay ban đầu',type:'money',value:L.principal||0},{key:'rate',label:'Lãi suất (%/năm, 0 nếu không lãi)',type:'decimal',value:L.rate||0},{key:'termMonths',label:'Kỳ hạn (tháng)',type:'number',value:L.termMonths||0},{key:'startDate',label:'Ngày giải ngân',type:'date',value:L.startDate||''},{key:'payDay',label:'Ngày trả hằng tháng (0 nếu không có lịch)',type:'number',value:L.payDay||0},{key:'monthly',label:'Số trả mỗi tháng (gốc + lãi)',type:'money',value:L.monthly||0},{key:'feePct',label:'Phí trả trước hạn (% số trả trước)',type:'text',value:L.feePct==null?'':String(L.feePct).replace('.',','),placeholder:'Trống = chưa nhập'},{key:'feeUntil',label:'Phí trên áp dụng tới hết ngày (trống nếu không đổi)',type:'date',value:L.feeUntil||''},{key:'feeAfter',label:'Phí sau ngày đó (%)',type:'decimal',value:L.feeAfter||0},{key:'fullOnly',label:'Chỉ cho tất toán một lần, không trả bớt',type:'check',value:!!L.fullOnly},{key:'prepay',label:'Điều kiện trả trước hạn (ghi chú)',type:'textarea',value:L.prepay||''}],
  onSave:function(v){if(v.payDay<0||v.payDay>31)return toast('Ngày trả từ 0 đến 31',true),false;if(v.startDate&&!validYMD(v.startDate))return toast('Ngày không hợp lệ',true),false;if(v.feeUntil&&!validYMD(v.feeUntil))return toast('Ngày hết phí không hợp lệ',true),false;var fpRaw=String(v.feePct==null?'':v.feePct).trim();if(fpRaw!==''&&!isFinite(parseFloat(fpRaw.replace(',','.'))))return toast('Phí trả trước phải là số, ví dụ 3 hoặc 1,5',true),false;v.feePct=parseFloat(fpRaw.replace(',','.'))||0;if(v.feePct<0||v.feePct>20||v.feeAfter<0||v.feeAfter>20)return toast('Phí trả trước từ 0 đến 20%',true),false;a.loan={lender:v.lender,principal:v.principal,rate:v.rate,termMonths:v.termMonths,startDate:v.startDate,payDay:v.payDay,monthly:v.monthly,prepay:v.prepay,feePct:fpRaw===''?null:v.feePct,feeUntil:v.feeUntil||'',feeAfter:v.feeAfter,fullOnly:v.fullOnly,schedFrom:(v.payDay&&v.monthly&&(L.payDay!==v.payDay||L.monthly!==v.monthly))?todayStr():(L.schedFrom||'')};a.updatedAt=nowIso();return DBX.put('accounts',a).then(function(){toast('Đã lưu');render();scheduleAutoSync();});}});
}
function loanPayForm(a,pre){
 pre=pre||{};var li=loanInfo(a);var opts=payAccounts();if(!opts.length)return toast('Chưa có tài khoản ngân hàng, tiền mặt hoặc ví để trả',true);
 var lastPay=S.settings.loanPayAcc&&S.settings.loanPayAcc[a.id];var def=opts.filter(function(x){return x.id===pre.acc;})[0]||opts.filter(function(x){return x.id===lastPay;})[0]||opts.filter(function(x){return x.type==='bank';})[0]||opts[0];
 var dDate=pre.date&&validYMD(pre.date)?pre.date:(li.next&&dayDiff(todayStr(),li.next)>=0&&dayDiff(todayStr(),li.next)<=5)?li.next:todayStr();
 var hasInt=li.rate>0;
 /* 2.9.2: đã nhập tổng tiền ở màn Vay nợ thì chia sẵn: lãi theo ước tính, phần còn lại là gốc */
 var pP=li.principal,pI=li.interest,amt=Math.round(Number(pre.amount)||0);if(amt>0){pI=hasInt?Math.min(li.interest,amt):0;pP=Math.min(li.bal,amt-pI);}
 openForm({title:(hasInt?'Ghi kỳ trả ':'Ghi trả ')+esc(a.name),text:(function(){var u=loanInstallments(a).filter(function(o){return !o.paid&&o.date<=todayStr();});return (u.length>=2?'Còn '+u.length+' kỳ chưa ghi (từ '+fmtDM(u[0].date)+'). Trả gộp thì nhập tổng gốc và số kỳ trả. ':'')+(hasInt?'Gốc và lãi điền sẵn theo ước tính; sửa theo tin nhắn của ngân hàng.':'')+(amt>0&&pP+pI!==amt?' Số anh nhập '+grp(amt)+' lớn hơn '+(hasInt?'dư nợ cộng lãi':'dư nợ')+', đã giảm gốc về '+grp(pP)+'.':'');})(),fields:[{key:'date',label:'Ngày trả',type:'date',value:dDate},{key:'acc',label:'Trả từ tài khoản',type:'select',value:def.id,options:opts.map(function(x){return [x.id,x.name];})},{key:'principal',label:'Tiền gốc',type:'money',value:pP}].concat(hasInt?[{key:'interest',label:'Tiền lãi',type:'money',value:pI}]:[]).concat(loanInstallments(a).some(function(o){return !o.paid&&o.date<=todayStr();})?[{key:'inst',label:'Số kỳ trả lần này (để trống: app tự tính)',type:'number',value:''}]:[]),saveLabel:'Ghi',
  onSave:function(v){if(!validYMD(v.date))return toast('Ngày không hợp lệ',true),false;if(!v.principal&&!v.interest)return toast('Nhập số tiền gốc hoặc lãi',true),false;if(v.principal>li.bal)return toast('Tiền gốc lớn hơn dư nợ '+grp(li.bal),true),false;var inst=Number(v.inst)||0;if(inst&&!(inst>=1&&inst<=60&&Math.round(inst)===inst))return toast('Số kỳ trả là số nguyên từ 1 đến 60, hoặc để trống',true),false;
   if(inst>0){var capD=addMonths(v.date>todayStr()?v.date:todayStr(),1);var capL=loanInstallments(a).filter(function(o){return !o.paid&&(o.date<=capD||addMonths(o.date,-1)<=v.date);});var cap=capL.length;if(cap&&capL[cap-1].date>capD)capD=capL[cap-1].date;if(inst>cap)return toast('Tối đa '+cap+' kỳ chưa ghi (tính tới '+fmtDM(capD)+')',true),false;}var now=nowIso();var pid=uid(),iid=uid();var w=[];
   if(v.principal)w.push({id:pid,type:'transfer',amount:v.principal,date:v.date,accountId:v.acc,toAccountId:a.id,categoryId:null,person:null,note:'Trả gốc '+a.name,source:'app',createdAt:now,updatedAt:now,deletedAt:null,synced:0,linkedId:v.interest?iid:null,inst:inst||undefined});
   var p=Promise.resolve();
   if(v.interest)p=interestCat().then(function(c){w.push({id:iid,type:'expense',amount:v.interest,date:v.date,accountId:v.acc,toAccountId:null,categoryId:c.id,person:null,note:'Lãi '+a.name,forWho:'Cả nhà',source:'app',createdAt:now,updatedAt:now,deletedAt:null,synced:0,linkedId:v.principal?pid:null});});
   return p.then(function(){w.forEach(function(t){S.transactions.push(t);});sortTx();var m=Object.assign({},S.settings.loanPayAcc||{});m[a.id]=v.acc;return DBX.bulkPut('transactions',w).catch(function(e){w.forEach(function(t){var i=S.transactions.indexOf(t);if(i>=0)S.transactions.splice(i,1);});throw e;}).then(function(){return setSetting('loanPayAcc',m).catch(function(){});});}).then(function(){toast('Đã ghi '+fmtMoney((v.principal||0)+(v.interest||0)));if(pre.done)pre.done();render();scheduleAutoSync();});}});
}
function assetValueForm(a){
 var cur=balances()[a.id]||0;
 openForm({title:'Cập nhật giá trị '+esc(a.name),text:'Giá trị hiện ghi: '+fmtMoney(cur)+'. Nhập giá trị theo giá thị trường hôm nay; app ghi phần chênh lệch thành Điều chỉnh (không tính vào thu chi).',fields:[{key:'v',label:'Giá trị mới',type:'money',value:cur},{key:'note',label:'Ghi chú',value:'Cập nhật giá '+fmtD(todayStr())}],
  onSave:function(v){var diff=v.v-cur;if(!diff){toast('Không thay đổi');return true;}var big=!v.v||(cur&&Math.abs(diff)>Math.abs(cur)*0.2);return (big?confirmBox('Đổi giá trị '+esc(a.name)+'?',(v.v?'Thay đổi '+(diff>0?'+':'−')+grp(Math.abs(diff))+' ('+Math.round(Math.abs(diff)/Math.abs(cur||1)*100)+'%).':'Giá trị mới là 0 đ.')+' Kiểm tra lại số vừa nhập.','Đúng, cập nhật'):Promise.resolve(true)).then(function(ok){if(!ok)return false;return mkAdjust(a.id,diff,v.note||'Cập nhật giá').then(function(){toast('Đã cập nhật');render();scheduleAutoSync();});});}});
}
function subRecon(){
 var bal=balances();var acc=S.accounts.filter(function(a){return !a.archived;});
 return subHeader('Đối chiếu số dư','Tài sản và nợ','net')+'<div class="prose"><p>Nhập số dư thật theo app ngân hàng (thẻ tín dụng, khoản vay: nhập số đang nợ, không cần dấu trừ). Để trống tài khoản không cần đối chiếu. Chênh dưới '+grp(RECON_SMALL)+' đ app tự ghi chú, chênh lớn hơn cần ghi lý do.</p></div>'+
  '<div class="card">'+acc.map(function(a){var b=bal[a.id]||0;var neg=a.type==='credit'||a.type==='loan';return '<div class="recon" data-id="'+a.id+'"><div class="rc-h"><span>'+accIco(a)+' '+esc(a.name)+'</span><small>App: '+(neg?(b>0?'dư '+grp(b):'nợ '+grp(-b)):fmtMoney(b))+'</small></div><div class="rc-in"><input class="money rc-v" inputmode="numeric" placeholder="'+(neg?'Số đang nợ':'Số dư thật')+'"><input class="rc-r" type="text" placeholder="Lý do (nếu chênh lớn)"></div>'+(a.type==='credit'||a.type==='bank'||a.type==='ewallet'||reconOpp(a,b)?'<label class="check rc-ck"><input type="checkbox" class="rc-o"'+(reconOpp(a,b)?' checked':'')+'> '+reconOppText(a)+'</label>':'')+'<small class="rc-d"></small></div>';}).join('')+'</div>'+
  '<button class="btn primary" data-act="recon-save">Lưu đối chiếu</button>';
}
var reconBusy=false;
function reconSave(){
 if(reconBusy)return;
 var rows=$$('.recon');var jobs=[];var bad=null;
 rows.forEach(function(r){var a=accById(r.getAttribute('data-id'));var vi=r.querySelector('.rc-v');if(!a||!vi.value.trim())return;var oc=r.querySelector('.rc-o'),op=!!(oc&&oc.checked);var d=reconDiff(a,digits(vi.value),op);if(!d)return;var reason=r.querySelector('.rc-r').value.trim();
  if(Math.abs(d)>=RECON_SMALL&&!reason){bad=bad||a;return;}jobs.push({a:a,opp:op,raw:digits(vi.value),note:reason||'Chênh lệch đối chiếu'});});
 if(bad)return toast('Ghi lý do cho chênh lệch của '+bad.name,true);
 if(!jobs.length)return toast('Không có chênh lệch nào cần ghi');
 reconBusy=true;var n=0;
 jobs.reduce(function(p,j){return p.then(function(){var d=reconDiff(j.a,j.raw,j.opp);if(!d)return;n++;return mkAdjust(j.a.id,d,j.note==='Chênh lệch đối chiếu'?j.note:'Đối chiếu: '+j.note);});},Promise.resolve()).then(function(){reconBusy=false;toast('Đã ghi '+n+' điều chỉnh');UI.sub='net';render();scheduleAutoSync();},function(e){reconBusy=false;toast('Không lưu được: '+e.message,true);}); /* tính lại chênh lệch lúc ghi: bấm lại không ghi trùng */
}
function reconOneForm(a){
 var b=balances()[a.id]||0;var neg=a.type==='credit'||a.type==='loan';
 openForm({title:'Đối chiếu '+esc(a.name),text:'App đang ghi: '+(neg?(b>0?'dư ':'nợ ')+fmtMoney(Math.abs(b)):fmtMoney(b))+'.',fields:[{key:'v',label:neg?'Số đang nợ theo ngân hàng':'Số dư thật',type:'money',value:Math.abs(b)},{key:'opp',label:reconOppText(a),type:'check',value:reconOpp(a,b)},{key:'r',label:'Lý do (bắt buộc nếu chênh từ '+grp(RECON_SMALL)+')',value:''}],
  onSave:function(v){var d=reconDiff(a,v.v,v.opp);if(!d){toast('Khớp, không cần điều chỉnh');return true;}if(Math.abs(d)>=RECON_SMALL&&!v.r)return toast('Ghi lý do chênh lệch',true),false;return mkAdjust(a.id,d,v.r?'Đối chiếu: '+v.r:'Chênh lệch đối chiếu').then(function(){toast('Đã điều chỉnh '+(d>0?'+':'−')+grp(Math.abs(d)));render();scheduleAutoSync();});}});
}
function adjustForm(t){
 openForm({title:'Điều chỉnh số dư',text:esc(accName(t.accountId))+' · '+fmtD(t.date)+'<br>Khoản điều chỉnh chỉ đổi số dư, không tính vào thu chi.',fields:[{key:'amount',label:'Số tiền',type:'money',value:t.amount},{key:'neg',label:'Giảm số dư (bỏ chọn = tăng)',type:'check',value:t.adj<0},{key:'date',label:'Ngày',type:'date',value:t.date},{key:'note',label:'Lý do',value:t.note||''}],
  onSave:function(v){if(!v.amount)return toast('Nhập số tiền',true),false;if(!validYMD(v.date))return toast('Ngày không hợp lệ',true),false;var hb=Object.assign({},t);var undo=memSnap([t]);t.date=v.date;t.amount=v.amount;t.adj=v.neg?-1:1;t.note=v.note;t.updatedAt=nowIso();t.synced=0;return DBX.multiPut({transactions:[t],accounts:histOffsetW(hb,t)}).catch(function(e){undo();throw e;}).then(function(){toast('Đã lưu');render();scheduleAutoSync();});},
  onDelete:function(){return confirmBox('Xóa điều chỉnh này?','','Xóa').then(function(ok){if(!ok)return false;var hb=Object.assign({},t);var undo=memSnap([t]);t.deletedAt=nowIso();t.updatedAt=t.deletedAt;t.synced=0;return DBX.multiPut({transactions:[t],accounts:histOffsetW(hb,null)}).catch(function(e){undo();throw e;}).then(function(){toast('Đã xóa');render();scheduleAutoSync();});});}});
}

/* ---------- Nút ghi nhanh ---------- */
function subQuick(){
 var q=S.settings.quick||[];var nLive=livePins().length,over={};livePins().slice(QUICK_MAX).forEach(function(x){over[x.id]=1;});var used={};q.forEach(function(x){used[x.categoryId]=1;});var sug=quickSuggest().filter(function(x){return !used[x.categoryId];});
 return subHeader('Nút ghi nhanh')+'<p class="hint" style="margin-top:0">Các nút ghim hiện dưới ô số tiền khi ghi một khoản chi mới, tối đa '+QUICK_MAX+' nút. Ghim chưa đủ thì app điền thêm mục hay dùng. Bấm nút là điền sẵn hạng mục (và số tiền, tài khoản nếu có đặt).</p><h2>Đã ghim ('+nLive+'/'+QUICK_MAX+')</h2><div class="card">'+(q.length?q.map(function(x){return '<button class="row" data-act="quick-edit" data-id="'+x.id+'"><span class="row-ic">'+esc(x.icon||'•')+'</span><span class="row-main"><span>'+esc(pinName(x))+'</span><small>'+esc(catPath(x.categoryId)||'(hạng mục đã xóa)')+(catById(x.categoryId)&&!catLive(x.categoryId)?' · hạng mục đã ẩn, không hiện khi ghi':'')+(over[x.id]?' · không hiện khi ghi vì quá '+QUICK_MAX+' nút':'')+(x.amount?' · '+grp(x.amount):'')+(x.accountId?' · '+esc(accName(x.accountId)):'')+'</small></span><span class="chev">›</span></button>';}).join(''):'<p class="empty">Chưa có nút nào.</p>')+'</div>'+(nLive>QUICK_MAX?'<p class="hint">Chỉ '+QUICK_MAX+' nút đầu hiện khi ghi. Muốn nút phía sau hiện lên thì xóa bớt nút phía trước.</p>':'')+
  '<button class="btn" data-act="quick-edit"'+(nLive>=QUICK_MAX?' disabled':'')+'>+ Thêm nút ghim</button>'+(sug.length?'<h2>Gợi ý ghim</h2><div class="card">'+sug.slice(0,15).map(function(x){return '<div class="row"><span class="row-ic">'+esc(x.icon)+'</span><span class="row-main"><span>'+esc(catPath(x.categoryId))+'</span><small>'+(x.n?x.n+' lần trong 60 ngày':'hay dùng')+(x.accountId?' · '+esc(accName(x.accountId)):'')+(x.amount?' · '+grp(x.amount):'')+'</small></span><button class="btn sm" data-act="quick-pin" data-id="'+x.categoryId+'"'+(nLive>=QUICK_MAX?' disabled':'')+'>Ghim</button></div>';}).join('')+'</div>':'');
}
function quickForm(x){
 var isNew=!x;x=x||{icon:'',label:'',categoryId:'',amount:0,accountId:''};
 var cats=S.categories.filter(function(c){return c.kind==='expense'&&c.parentId&&catLive(c.id);});
 var opts=cats.map(function(c){return [c.id,catPath(c.id)];});if(!isNew&&x.categoryId&&catById(x.categoryId)&&!opts.some(function(o){return o[0]===x.categoryId;}))opts.unshift([x.categoryId,catPath(x.categoryId)+(catLive(x.categoryId)?'':' (đã ẩn)')]);
 openForm({title:isNew?'Thêm nút ghi nhanh':'Sửa nút',text:'Tên trên nút lấy theo tên hạng mục.',fields:[{key:'icon',label:'Biểu tượng: chạm để chọn, hoặc gõ emoji khác',type:'emoji',value:x.icon,names:function(el){var c=catById(el.querySelector('[name=categoryId]').value),p=c&&c.parentId?catById(c.parentId):null;return [c?c.name:'',p?p.name:''];}},{key:'categoryId',label:'Hạng mục',type:'select',value:x.categoryId,options:opts},{key:'amount',label:'Số tiền mặc định (0 = để trống)',type:'money',value:x.amount},{key:'accountId',label:'Tài khoản mặc định',type:'select',value:x.accountId||'',options:[['','(tài khoản dùng gần nhất)']].concat(S.accounts.filter(function(a){return !a.archived&&a.type!=='loan'&&a.type!=='asset'&&a.type!=='receivable';}).map(function(a){return [a.id,a.name];}))}],
  onSave:function(v){if(!v.categoryId)return toast('Chọn hạng mục',true),false;if((S.settings.quick||[]).some(function(y){return y.id!==x.id&&y.categoryId===v.categoryId;}))return toast('Hạng mục này đã có nút ghim',true),false;if((isNew||!catLive(x.categoryId))&&catLive(v.categoryId)&&livePins().length>=QUICK_MAX)return toast('Đã đủ '+QUICK_MAX+' nút ghim',true),false;var q=(S.settings.quick||[]).slice();var o={id:isNew?uid():x.id,label:quickShort((catById(v.categoryId)||{}).name),icon:v.icon,categoryId:v.categoryId,amount:v.amount,accountId:v.accountId||null};if(isNew)q.push(o);else q=q.map(function(y){return y.id===o.id?o:y;});return setSetting('quick',q).then(function(){toast('Đã lưu');render();});},
  onDelete:isNew?null:function(){var q=(S.settings.quick||[]).filter(function(y){return y.id!==x.id;});return setSetting('quick',q).then(function(){toast('Đã xóa');render();});}});
}

/* ---------- Màn hình ghi giao dịch (2.0) ---------- */
function openEntry(t,preset){
 if(t){var pp=overParent(t);if(pp)t=pp;} /* bấm vào phần vượt: mở cả khoản */
 var firstAcc=S.accounts.filter(function(a){return !a.archived&&a.type!=='loan'&&a.type!=='asset'&&a.type!=='receivable';})[0];
 if(t){E={id:t.id,type:t.type,amount:t.amount,categoryId:t.categoryId,accountId:t.accountId,toAccountId:t.toAccountId,person:t.person||'',date:t.date,note:t.note||'',fee:0,forWho:t.forWho||(t.type==='expense'?catAttr(catById(t.categoryId)).forWho:'Cả nhà'),need:t.need||null,freq:t.freq||null,fundId:t.fundId||null,event:t.event||'',split:[],linkedId:t.linkedId||null,acc0:t.accountId,cat0:t.categoryId,fund0:t.type==='expense'?(t.fundId||null):null,overFund:t.type==='expense'&&!t.fundId?(t.overFund||null):null,bshift:t.type==='expense'?(Number(t.bshift)||0):0,bshift0:t.bshift,date0:t.date};var kd=t.type==='expense'&&t.fundId?overKid(t):null;if(kd){E.kid={a:t.amount,b:kd.amount};E.amount=t.amount+kd.amount;}}
 else{var lastAcc=accById(S.settings.lastAccount);var def=(lastAcc&&!lastAcc.archived)?lastAcc:firstAcc;E={id:null,type:'expense',amount:0,categoryId:null,accountId:def?def.id:null,toAccountId:null,person:'',date:todayStr(),note:'',fee:0,forWho:'Cả nhà',need:null,freq:null,fundId:null,event:'',split:[],bshift:0};
  var ea=evAuto();if(ea)E.event=ea.name; /* đang bật tự gắn sự kiện */
  if(preset){E.type=preset.type||E.type;E.person=preset.person||'';E.amount=preset.amount||0;E.note=preset.note||'';
   if(preset.categoryId){E.categoryId=preset.categoryId;E.forWho=catAttr(catById(preset.categoryId)).forWho;}
   if(preset.accountId&&accById(preset.accountId)&&!accById(preset.accountId).archived){E.accountId=preset.accountId;E.accPicked=1;}
   if(preset.fundId&&E.type==='expense'){var pf=fundById(preset.fundId);if(pf&&!pf.archived){E.fundId=pf.id;E.fundAuto=0;}} /* khoản định kỳ gắn quỹ */
   if(preset.toAccountId){E.toAccountId=preset.toAccountId;var cur=accById(E.accountId);if(!cur||cur.id===E.toAccountId||cur.type==='credit'){var src=S.accounts.filter(function(a){return !a.archived&&a.type!=='credit'&&a.id!==E.toAccountId;})[0];E.accountId=src?src.id:null;}}
   if(preset.toCard){var dc=dueAlerts()[0];var cd=dc?dc.a:cards().filter(function(a){return (balances()[a.id]||0)<0;})[0];if(cd)E.toAccountId=cd.id;var cur2=accById(E.accountId);if(!cur2||cur2.type==='credit'){var src2=payAccounts()[0];E.accountId=src2?src2.id:null;}}}}
 if(!t){E.accDef=E.accountId;entryAutoFund();}
 KP=t?'':'#e-amt';
 renderEntry();
}
function syncEntryFromDOM(){var a=$('#e-amt');if(a)E.amount=digits(a.value);var n=$('#e-note');if(n)E.note=n.value;var d=$('#e-date');if(d)E.date=d.value;var f=$('#e-fee');if(f)E.fee=digits(f.value);var p=$('#e-person');if(p)E.person=p.value;var ev=$('#e-event');if(ev)E.event=ev.value;
 if(E.split)$$('.sp-row').forEach(function(r){var i=Number(r.getAttribute('data-i'));if(!E.split[i])return;E.split[i].person=r.querySelector('.sp-name').value;E.split[i].amount=digits(r.querySelector('.sp-amt').value);});}

/* ---------- Bàn phím số trong màn ghi (2.10) ----------
   Ô tiền để readonly nên bàn phím iPhone không bật; KP = ô đang nhập ('' là bàn phím đang ẩn) */
var KP='';
/* 2.27: nút Lưu to nằm ngang ở dưới, bàn phím số nằm ngay dưới nút Lưu; ẩn bàn phím thì nút Lưu vẫn ở sát đáy */
function kpHtml(){return '<div class="kpad" id="kpad"><div class="kp-s"><button class="btn primary" data-act="e-save">Lưu</button><button class="kp-hide" data-act="kp-hide" aria-label="Ẩn bàn phím số"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="11" rx="2"/><path d="M7 7h.01M12 7h.01M17 7h.01M8.5 10.5h7M9 18l3 3 3-3"/></svg></button></div><div class="kp-g">'+['1','2','3','4','5','6','7','8','9','0','000','del'].map(function(k){return '<button data-kp="'+k+'"'+(k==='del'?' aria-label="Xóa một số" class="fn"':k==='000'?' class="fn"':'')+'>'+(k==='del'?'⌫':k)+'</button>';}).join('')+'</div></div>';}
function kpShow(sel){KP=sel||'';var el=$('#entry');if(!el)return;el.classList.toggle('padon',!!KP);$$('#entry input.money').forEach(function(i){i.classList.remove('kp-on');});var i=KP?$(KP,el):null;if(i)i.classList.add('kp-on');kpFit();}
/* Phím cao lên cho vừa hết chỗ trống giữa nội dung và đáy màn hình (46 tới 54 điểm mỗi phím; 2.37: thấp lại cho dễ bấm) */
function kpFit(){var el=$('#entry'),k=$('#kpad');if(!el||!k)return;el.style.setProperty('--kh','46px');var room=el.clientHeight-$('.ov-in',el).offsetTop-$('.ov-in',el).offsetHeight-10-k.offsetHeight;
 if(KP&&room>0)el.style.setProperty('--kh',Math.min(54,46+Math.floor(room/4))+'px');el.style.paddingBottom=(k.offsetHeight+10)+'px';}
/* Bàn phím chữ của iPhone đang mở: đẩy nút Lưu lên ngay trên bàn phím */
function kbLift(){var k=$('#kpad'),v=window.visualViewport;if(!k||!v)return;var d=v.scale>1.05?0:Math.round(window.innerHeight-v.height-v.offsetTop);k.style.transform=d>80?'translateY(-'+(d-(parseFloat(getComputedStyle(k).paddingBottom)||8)+8)+'px)':'';}
if(window.visualViewport){visualViewport.addEventListener('resize',kbLift);visualViewport.addEventListener('scroll',kbLift);}
window.addEventListener('resize',function(){if($('#entry'))kpFit();});
function kpPress(k){
 var i=KP?$(KP):null;if(!i||!E)return;var v=digits(i.value);
 var n=k==='del'?Math.floor(v/10):k==='clr'?0:k==='000'?v*1000:v*10+Number(k);
 if(n>=1e12)return toast('Số tiền quá lớn',true);
 if(i.id==='e-amt')E.pinAmt=0;
 i.value=n?grp(n):'';i.dispatchEvent(new Event('input',{bubbles:true}));
}
(function(){
 var hold=null;
 document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-kp]');if(b){e.preventDefault();kpPress(b.getAttribute('data-kp'));}});
 document.addEventListener('pointerdown',function(e){clearTimeout(hold);var b=e.target.closest&&e.target.closest('[data-kp="del"]');if(b)hold=setTimeout(function(){kpPress('clr');},550);}); /* giữ phím xóa: xóa hết */
 ['pointerup','pointercancel'].forEach(function(n){document.addEventListener(n,function(){clearTimeout(hold);});});
 var at=function(e){var t=e.target;if(!t||!t.closest||!t.closest('#entry'))return;
  if(t.classList.contains('money')){var r=t.closest('.sp-row');var s=r?'.sp-row[data-i="'+r.getAttribute('data-i')+'"] .sp-amt':'#'+t.id;if(KP!==s||!t.classList.contains('kp-on')){kpShow(s);if(t.id!=='e-amt')t.scrollIntoView({block:'center'});}}
  else if(t.matches('input,textarea,select')&&KP)kpShow('');}; /* ô chữ, ô ngày: nhường chỗ cho bàn phím iPhone */
 document.addEventListener('focusin',at);document.addEventListener('click',at);
 /* Gõ bằng bàn phím rời */
 document.addEventListener('keydown',function(e){if(!KP||!E||e.metaKey||e.ctrlKey||e.altKey)return;var L=$('#layers');if(!L||!L.lastElementChild||L.lastElementChild.id!=='entry')return;var t=e.target;if(t.matches&&t.matches('input,textarea,select')&&!t.readOnly)return;
  if(/^[0-9]$/.test(e.key))kpPress(e.key);else if(e.key==='Backspace')kpPress('del');else return;e.preventDefault();});
})();
/* Dòng ghi chú dưới ô Chi từ quỹ (2.9): số còn lại sau khoản này, quỹ sẽ âm, hoặc phần vượt sẽ tính vào ngân sách */
function entryFundNote(){var fb=E&&E.fundId?fundById(E.fundId):null;if(!fb){var ko=E&&E.type==='expense'&&!E.fundPicked?keepOver(E.overFund,E.categoryId,E.cat0):null;return ko?'Khoản vượt quỹ '+esc(fundName(ko))+', tính vào ngân sách kỳ.':'';}
 var q=entryFundPlan(fb),p=q.p,lb=NEED_LABEL[E.need||catAttr(catById(E.categoryId)).need]||'ngân sách kỳ',top=p.b&&fundTopFrom(fb).length?' <button class="btn sm" data-act="e-fundtop">Lấy phần thiếu từ quỹ khác</button>':'';
 if(p.a<=0&&(q.amt||q.bal<=0))return '<span class="exp">'+(q.bal<0?'Quỹ đang âm '+grp(-q.bal):'Quỹ đang trống')+': '+(q.amt?'cả '+grp(q.amt):'khoản này')+' tính vào '+lb+'.'+entryOverNote(fb,p.b||q.amt)+'</span>'+top;
 if(p.b)return '<span class="exp">Quỹ trả '+grp(p.a)+', phần vượt '+grp(p.b)+' tính vào '+lb+'.'+entryOverNote(fb,p.b)+'</span>'+top;
 return 'Quỹ còn '+grp(q.bal-p.a)+' sau khoản này.'+entryEatNote(fb,q.bal,p.a);}
/* Quỹ đủ trả nhưng lấn vào tiền để dành cho khoản đã khai: lấn bao nhiêu so với trước khi ghi khoản này */
function entryEatNote(fb,bal,a){
 var o=fundNeeds(fb);if(!o||!(a>0))return '';var td=todayStr(),per=fb.perCycle||0,c0=fundCatch(o,Math.max(0,bal),per,'9999',true),c1=fundCatch(o,Math.max(0,bal-a),per,'9999',true),x=Math.round(c1-c0);if(x<5e4)return '';
 var near=o.ev[0].d<=addDays(td,35);return ' <span class="cam">'+(near?'Nếu đây không phải khoản đã khai thì lấn ':'Lấn ')+grp(x)+' vào tiền để dành cho '+esc(o.ev[0].n)+' '+fmtDM(o.ev[0].d)+', các kỳ sau phải nạp bù.</span>';}
function entryFundTop(){var fb=E&&E.fundId?fundById(E.fundId):null;if(!fb)return;var b=entryFundPlan(fb).p.b;if(!b)return;
 openFundPicker(function(id){var g=id&&fundById(id);if(!g)return;var x=Math.min(b,fundFree(g)),o=fundNeeds(g),miss=o?x-o.extra:0;
  confirmBox('Chuyển '+grp(x)+' từ '+esc(g.name)+'?','Chuyển ngay sang '+esc(fb.name)+' để trả khoản này'+(x<b?', vẫn còn thiếu '+grp(b-x):'')+'.'+(miss>=5e4?' '+esc(g.name)+' đang cần số tiền này cho '+esc(o.first.n)+' '+fmtD(o.first.d)+', sau này phải nạp bù.':g.kind==='emergency'?' Quỹ khẩn cấp chỉ nên dùng cho việc gấp.':''),'Chuyển').then(function(ok){if(!ok)return;fundPair(g,fb,x).then(function(){toast('Đã chuyển '+grp(x)+' sang '+fb.name);renderEntry();scheduleAutoSync();},function(e){toast('Không ghi được: '+e.message,true);});});},fundTopFrom(fb));}
function fundNoteRefresh(){var n=$('#e-fundnote');if(n){var h=entryFundNote();n.innerHTML=h;n.hidden=!h;}}
function splitHtml(){
 if(E.type!=='expense'||E.id)return '';
 if(!E.split.length)return '<button class="btn sm ghost" data-act="e-split-add" style="margin-top:10px">+ Chia tiền với người khác</button>';
 var own=splitOwn();
 return '<h2>Chia tiền</h2><div class="card">'+E.split.map(function(x,i){return '<div class="frow sp-row" data-i="'+i+'"><input class="sp-name" type="text" list="people-list" placeholder="Tên người" autocapitalize="words" value="'+esc(x.person)+'"><input class="money sp-amt" readonly inputmode="none" placeholder="Phần của họ" value="'+(x.amount?grp(x.amount):'')+'"><button data-act="e-split-del" data-i="'+i+'" aria-label="Bỏ">✕</button></div>';}).join('')+
  '<div class="kv"><span>Phần của anh (ghi là chi)</span><b id="e-own" class="'+(own<0?'exp':'')+'">'+fmtMoney(own)+'</b></div></div><datalist id="people-list">'+people().map(function(p){return '<option value="'+esc(p)+'">';}).join('')+'</datalist>'+
  '<div class="btnrow"><button class="btn sm" data-act="e-split-add">+ Thêm người</button><button class="btn sm" data-act="e-split-even">Chia đều '+(E.split.length+1)+' người</button></div><p class="hint">Phần của từng người ghi thành khoản Cho vay theo tên, theo dõi ở Vay nợ theo người.</p>';
}
function renderEntry(){
 
 var el=$('#entry');if(!el){el=document.createElement('div');el.id='entry';el.className='overlay';$('#layers').appendChild(el);}
 var isDebt=!!DEBT[E.type];
 if(E.type==='adjust'){closeEntry();return;}
 var seg=['expense','income','transfer','debt'].map(function(k){var on=k==='debt'?isDebt:E.type===k;return '<button class="'+(on?'on':'')+'" data-act="e-type" data-v="'+k+'">'+(k==='debt'?'Vay nợ':TYPE_LABEL[k])+'</button>';}).join('');
 var rows='',sub='';
 if(isDebt){
  sub='<div class="subseg">'+Object.keys(DEBT).map(function(k){return '<button class="'+(E.type===k?'on':'')+'" data-act="e-dtype" data-v="'+k+'">'+DEBT[k].label+'</button>';}).join('')+'</div>';
  rows+='<div class="frow np"><span class="lbl">'+(DEBT[E.type].side==='r'?'Người vay':'Chủ nợ')+'</span><input id="e-person" type="text" autocomplete="off" placeholder="Tên người" autocapitalize="words" value="'+esc(E.person)+'"></div><div id="e-people">'+peopleHtml()+'</div>';
  rows+='<div id="e-debt-hint">'+debtHint()+'</div>';
  rows+=accTiles('',DEBT[E.type].dir>0?'Nhận vào':'Chi từ');
 }else if(E.type==='transfer'){
  rows+=accTiles('','Từ')+accTiles('to','Đến');
  if(!E.id)rows+='<div class="frow"><span class="lbl">Phí</span><input id="e-fee" class="money" readonly inputmode="none" placeholder="0 (ghi thành khoản chi riêng)" value="'+(E.fee?grp(E.fee):'')+'"></div>';
 }else{
  /* 2.26: gọn trong một trang iPhone kể cả khi bàn phím số đang mở: hạng mục chung hàng với Thiết yếu/Linh hoạt, tài khoản chọn bằng ô, các mục ngắn xếp đôi */
  var ex=E.type==='expense',ct=catById(E.categoryId),cp=ct&&ct.parentId?catById(ct.parentId):null,need=ex?E.need||catAttr(ct).need:'NO',kx=ex&&(E.freq||catAttr(ct).freq)==='KTX';
  rows+='<div class="ecat"><button data-act="e-cat"><i>'+(ct?esc(catIcon(ct.id)):'🗂️')+'</i><span'+(ct?'':' class="ph"')+'>'+(ct?(cp?'<small>'+esc(cp.name)+'</small>':'')+'<span class="nm">'+esc(noParen(ct.name))+'</span>':'Chọn hạng mục')+'</span><em>›</em></button>'+(need!=='NO'?'<span class="ektx"><button class="chip'+(kx?' on':'')+'" data-act="e-freq" aria-pressed="'+kx+'">'+(kx?'✓ ':'')+'Không thường xuyên</button></span>':'')+'</div>';
  if(ex&&E.need&&ct&&E.need!==catAttr(ct).need)rows+='<div class="bp-note eneed">Khoản này từng được đổi sang '+NEED_LABEL[E.need]+', còn hạng mục thuộc '+NEED_LABEL[catAttr(ct).need]+'. <button class="btn sm" data-act="e-need0">Tính theo hạng mục</button></div>';
  rows+=accTiles('')+'<div id="e-cb">'+entryCbHtml()+'</div>';
  if(ex)rows+='<div class="ewho" role="group" aria-label="Cho ai"><span class="lbl">Cho</span>'+FOR_WHO.map(function(w){return '<button class="chip'+(E.forWho===w?' on':'')+'" data-act="e-who" data-v="'+w+'" aria-pressed="'+(E.forWho===w)+'">'+w+'</button>';}).join('')+'</div>';
 }
 var dateC='<label class="ec"><small>Ngày</small><input id="e-date" type="date" value="'+esc(E.date)+'"></label>',futL='<div class="bp-note" id="e-fut"'+(futHint()?'':' hidden')+'>'+futHint()+'</div>',noteC='<label class="ec"><small>Ghi chú</small><input id="e-note" type="text" placeholder="Tùy chọn" value="'+esc(E.note)+'"></label>';
 if(E.type==='expense'){
  var fnt=entryFundNote();rows+='<div class="e2">'+dateC+'<button class="ec" data-act="e-fund"><small>Chi từ quỹ</small><span class="'+(E.fundId?'':'ph')+'" id="e-fundval">'+entryFundVal()+'</span><em>›</em></button></div>'+futL+'<div class="bp-note" id="e-fundnote"'+(fnt?'':' hidden')+'>'+fnt+'</div><div id="e-bp">'+bpRow()+'</div>';
 }
 if(!isDebt&&E.type!=='transfer'){var evC='<div class="ec"><small>Sự kiện</small><input id="e-event" type="text" list="event-list" aria-label="Sự kiện" placeholder="Ví dụ Tết 2027" value="'+esc(E.event)+'">'+(E.event?'<button class="ev-x" data-act="e-ev-clear" aria-label="Bỏ sự kiện">✕</button>':'')+'</div>';
  rows+=(E.type==='expense'?'<div class="e2">'+noteC+evC+'</div>':'<div class="e2">'+dateC+evC+'</div>'+futL+'<div class="e2">'+noteC+'</div>')+evAutoLine()+'<datalist id="event-list">'+events().map(function(x){return '<option value="'+esc(x)+'">';}).join('')+'</datalist>';}
 else rows+='<div class="e2">'+dateC+noteC+'</div>'+futL;
 var linked='';if(E.id){var fmL=S.fundMoves.filter(function(m){return !m.deletedAt&&m.xferId===E.id;});if(fmL.length)linked+='<p class="hint">Khoản chuyển này đi kèm khoản '+(fmL[0].amount>0?'nạp vào ':'rút từ ')+esc(fundName(fmL[0].fundId))+'. Sửa số tiền, ngày thì khoản nạp/rút đổi theo; đổi loại hoặc đổi tài khoản phía quỹ thì khoản nạp/rút tách ra và quỹ sẽ lệch tài khoản (nên xóa khoản này rồi ghi lại ở màn Quỹ).</p>';var me=S.transactions.filter(function(x){return x.id===E.id;})[0];var par=me&&me.linkedId?S.transactions.filter(function(x){return x.id===me.linkedId&&!x.deletedAt;})[0]:null;if(par&&par.linkedId!==me.id)linked+='<p class="hint">Giao dịch này đi kèm khoản '+(TYPE_LABEL[par.type]||'')+' '+grp(par.amount)+' ngày '+fmtDM(par.date)+'. Xóa ở đây chỉ xóa giao dịch này.</p>';var kdE=me?overKid(me):null;if(kdE&&me.fundId)linked+='<p class="hint">Khoản này đang chia hai phần: '+grp(me.amount)+' trả từ '+esc(fundName(me.fundId))+' và '+grp(kdE.amount)+' vượt quỹ, tính vào ngân sách kỳ. Sửa, xóa ở đây là sửa, xóa cả hai.</p>';var lk=linkedOf(E.id).filter(function(x){return x!==kdE;});if(lk.length)linked+='<p class="hint">Giao dịch này đi kèm '+lk.length+' giao dịch khác ('+lk.map(function(x){return (TYPE_LABEL[x.type]||'')+' '+grp(x.amount);}).join(', ')+'). Xóa sẽ hỏi xóa cả nhóm; sửa số tiền chỉ sửa giao dịch này.</p>';}
 el.innerHTML='<div class="ov-in"><div class="ov-top"><button data-act="e-cancel">Hủy</button><div class="seg">'+seg+'</div></div>'+
  '<div class="amt-wrap"><input id="e-amt" class="money" readonly inputmode="none" placeholder="0" aria-label="Số tiền" value="'+(E.amount?grp(E.amount):'')+'"><span class="amt-unit">đ</span></div>'+entryPins()+sub+
  '<div class="card">'+rows+'</div>'+'<div id="e-split">'+splitHtml()+'</div>'+linked+
  (E.id?'<button class="btn danger" data-act="e-delete">Xóa giao dịch</button>':'')+'</div>'+kpHtml();
 fitPins($('.epins',el));fitText($('.ecat .nm',el),13);
 kpShow(KP&&$(KP,el)?KP:'');
 if(isDebt)peopleRefresh();
}
function saveEntry(){
 if(!E||E._saving)return; /* chống bấm Lưu hai lần */
 syncEntryFromDOM();
 var amt=E.amount;if(!amt)return toast('Nhập số tiền trước đã',true);
 if(!validYMD(E.date))return toast('Ngày không hợp lệ',true);
 var isDebt=!!DEBT[E.type];
 if(E.type==='transfer'){if(!E.accountId||!E.toAccountId)return toast('Chọn cả hai tài khoản',true);if(E.accountId===E.toAccountId)return toast('Hai tài khoản phải khác nhau',true);
  var wt=E.id?S.transactions.filter(function(x){return x.id===E.id;})[0]:null;var wm=wt?xferBlock(wt.id,wt.accountId,wt.toAccountId,{type:'transfer',accountId:E.accountId,toAccountId:E.toAccountId,amount:amt,date:E.date}):'';if(wm)return toast(wm,true);}
 else if(isDebt){if(!E.person.trim())return toast('Nhập tên người',true);if(!E.accountId)return toast('Chọn tài khoản',true);}
 else{if(!E.categoryId)return toast('Chọn hạng mục',true);if(!E.accountId)return toast('Chọn tài khoản',true);}
 var split=(E.type==='expense'&&!E.id)?(E.split||[]).filter(function(x){return x.person.trim()||x.amount;}):[];
 for(var i=0;i<split.length;i++){if(!split[i].person.trim())return toast('Nhập tên người cho phần chia '+grp(split[i].amount),true);if(!split[i].amount)return toast('Nhập số tiền phần của '+split[i].person,true);}
 var own=amt;split.forEach(function(x){own-=x.amount;});if(own<0)return toast('Tổng phần của người khác lớn hơn số tiền',true);
 var hasCat=!isDebt&&E.type!=='transfer';var isExp=E.type==='expense';
 var at=isExp?catAttr(catById(E.categoryId)):null;
 var now=nowIso(),t,writes=[];
 var fields=function(x){x.forWho=isExp?(E.forWho||at.forWho):null;x.need=isExp&&E.need&&E.need!==at.need?E.need:null;x.freq=isExp?(E.freq||null):null;x.fundId=isExp?(E.fundId||null):null;x.overFund=(isExp&&!x.fundId&&!E.fundPicked)?keepOver(x.overFund,E.categoryId,E.cat0):null;x.bshift=(isExp&&!x.fundId)?(Number(E.bshift)?Number(E.bshift):((E.bshiftPicked||E.bshift0===0)?0:null)):null;if(x.bshift&&(!E.id||E.date!==E.date0)){var nr0=bpNear(E.date);if(x.bshift<0?!nr0.s:!nr0.e)x.bshift=null;} /* đổi ngày xa ngày lương thì bỏ chọn kỳ */x.event=hasCat?(E.event||'').trim():(x.splitCatId?(x.event||''):'');};
 var wasNew=!E.id;var oldT=null,kid0=null,ovW=[],ovNew=[],ovMsg='';
 /* 2.9: quỹ không cho âm: phần vượt số quỹ đang có thành khoản chi tính vào ngân sách kỳ (regroup) */
 var doSplit=function(x){if(x.type!=='expense'&&!kid0)return;var f0=x.fundId?fundById(x.fundId):null;var neg=f0?fundFree(f0,x.date)+(S.transactions.indexOf(x)>=0?x.amount:0)<0:false;var k=regroup(x,kid0,oldT,now);if(k){ovW=[k];if(S.transactions.indexOf(k)<0)ovNew=[k];}
  var ov=k&&!k.deletedAt?k.amount:(f0&&!x.fundId?x.amount:0);if(ov&&!(oldT&&oldT.b===ov)){var cyN=cycleAt();ovMsg=f0.name+(k?' không đủ':neg?' đang âm':' đang trống')+': '+grp(ov)+' tính vào '+(NEED_LABEL[txNeed(x)]||'ngân sách')+(x.date>=cyN.from&&x.date<=cyN.to?' kỳ này':' của kỳ có ngày '+fmtDM(x.date));}};
 if(E.id){t=S.transactions.filter(function(x){return x.id===E.id;})[0];if(!t)return toast('Không tìm thấy giao dịch',true);kid0=t.type==='expense'&&t.fundId?overKid(t):null;oldT=t.type==='expense'&&t.fundId?{id:t.id,fundId:t.fundId,a:t.amount,b:kid0?kid0.amount:0}:null;var undo=memSnap([t].concat(kidsDeep(t.id),S.fundMoves.filter(function(m){return m.xferId===t.id&&!m.deletedAt;})));var hKid=t.hist?kidsDeep(t.id).filter(function(x){return x.hist;}).map(function(x){return x.id;}):[];var histBefore=t.hist?histFlows([Object.assign({},t)].concat(S.transactions.filter(function(x){return hKid.indexOf(x.id)>=0;}).map(function(x){return Object.assign({},x);}))):null;
  var oldAcc=t.accountId,oldDate=t.date,oldCat=t.categoryId,oldType0=t.type;var oldAmt=t.amount,oldTo=t.toAccountId;
  if(t.type!==E.type){t.linkedId=null;linkedOf(t.id).forEach(function(x){x.linkedId=null;x.splitCatId=null;x.updatedAt=now;x.synced=0;writes.push(x);});}
  t.type=E.type;t.amount=amt;t.date=E.date;t.accountId=E.accountId;t.toAccountId=E.type==='transfer'?E.toAccountId:null;t.categoryId=hasCat?E.categoryId:null;t.person=isDebt?E.person.trim():null;t.note=E.note.trim();fields(t);if(t.inst&&(amt!==oldAmt||t.toAccountId!==oldTo||t.type!==oldType0))delete t.inst;t.updatedAt=now;t.synced=0;if(oldType0===t.type)carryChildren(t,oldAcc,oldDate,oldCat,now).forEach(function(x){if(writes.indexOf(x)<0)writes.push(x);});doSplit(t);if(t.hist)ovNew.forEach(function(c){hKid.push(c.id);});}
 else{t={id:uid(),type:E.type,amount:split.length?own:amt,date:E.date,accountId:E.accountId,toAccountId:E.type==='transfer'?E.toAccountId:null,categoryId:hasCat?E.categoryId:null,person:isDebt?E.person.trim():null,note:E.note.trim(),source:'app',createdAt:now,updatedAt:now,deletedAt:null,synced:0};fields(t);if(t.amount>0)doSplit(t);}
 if(wasNew&&split.length&&own===0){t=null;}
 if(t){if(wasNew)S.transactions.push(t);writes.push(t);ovNew.forEach(function(c){S.transactions.push(c);});ovW.forEach(function(c){if(writes.indexOf(c)<0)writes.push(c);});}
 var accW=[];if(!wasNew&&typeof histBefore!=='undefined'&&histBefore&&t){var fa=histFlows([t].concat(S.transactions.filter(function(x){return hKid.indexOf(x.id)>=0&&!x.deletedAt;})));var ks={};Object.keys(histBefore).concat(Object.keys(fa)).forEach(function(k){ks[k]=1;});Object.keys(ks).forEach(function(id){var d=(fa[id]||0)-(histBefore[id]||0);var a=accById(id);if(d&&a){a.openingBalance=(a.openingBalance||0)-d;a.updatedAt=now;accW.push(a);}});}
 var fmW=(!wasNew&&t)?syncXferMoves(t,oldAcc,oldTo,now):[]; /* sửa khoản chuyển nạp/rút quỹ: khoản nạp/rút theo cùng */
 var base=t?t.id:null;
 split.forEach(function(x){var lid=uid();var lt={id:lid,type:'lend',amount:x.amount,date:E.date,accountId:E.accountId,toAccountId:null,categoryId:null,person:x.person.trim(),note:'Phần chia: '+(E.note.trim()||catPath(E.categoryId)),splitCatId:E.categoryId,event:(E.event||'').trim(),source:'app',createdAt:now,updatedAt:now,deletedAt:null,synced:0,linkedId:base};S.transactions.push(lt);writes.push(lt);});
 var p=Promise.resolve();
 if(E.type==='transfer'&&!E.id&&E.fee>0){
  p=p.then(function(){var fc=catByName('expense','phi ngan hang, chuyen tien')||S.categories.filter(function(c){return c.kind==='expense'&&!c.archived&&stripVN(c.name)==='phi ngan hang';})[0];return fc?fc:fallbackCategory('expense');}).then(function(fc){var ft={id:uid(),type:'expense',amount:E.fee,date:E.date,accountId:E.accountId,toAccountId:null,categoryId:fc.id,forWho:'Cả nhà',note:'Phí chuyển khoản'+(E.note.trim()?' · '+E.note.trim():''),source:'app',createdAt:now,updatedAt:now,deletedAt:null,synced:0,linkedId:t.id};S.transactions.push(ft);writes.push(ft);});
 }
 E._saving=true;var stored=false;var saved=t;var cat=t&&t.categoryId?catById(t.categoryId):null;var recRef=E.recRef||null;
 p.then(function(){return ((accW.length||fmW.length)?DBX.multiPut({transactions:writes,accounts:accW,fundmoves:fmW}):DBX.bulkPut('transactions',writes)).catch(function(e){if(undo){undo();ovNew.forEach(function(x){var i=S.transactions.indexOf(x);if(i>=0)S.transactions.splice(i,1);});}else writes.forEach(function(x){var i=S.transactions.indexOf(x);if(i>=0)S.transactions.splice(i,1);});throw e;});}).then(function(){stored=true;sortTx();return setSetting('lastAccount',E.accountId).catch(function(){});}).then(function(){
  closeEntry();if(recRef&&wasNew&&saved)recMark(recRef.id,recRef.occ,saved.id).then(function(){setTimeout(function(){recAfterPay(recRef.id,recRef.occ);},400);},function(){toast('Đã ghi giao dịch nhưng chưa đánh dấu được khoản định kỳ',true);});var fmN=(!wasNew&&saved)?S.fundMoves.filter(function(m){return !m.deletedAt&&m.txId===saved.id;}).length:0;var fneg=saved&&saved.fundId&&fundById(saved.fundId)?fundBalance(fundById(saved.fundId)):0;if(fneg<0)setTimeout(function(){toast('Lưu ý: '+fundName(saved.fundId)+' đang âm '+grp(fneg)+', cần nạp bù',true);},1900);if(ovMsg)setTimeout(function(){toast(ovMsg,true);},1900);
  if(fmW.some(function(m){return !m.xferId;}))setTimeout(function(){toast('Khoản nạp/rút quỹ đã tách khỏi khoản chuyển này, quỹ sẽ lệch số dư tài khoản. Xem ở màn Quỹ.',true);},2000);
  toast(wasNew?(saved?'Đã ghi '+fmtMoney(amt):'Đã ghi phần cho vay '+fmtMoney(amt)):(fmN?'Đã cập nhật. Phần đã chia vào quỹ giữ nguyên, sửa ở màn Quỹ nếu cần':'Đã cập nhật'));render();scheduleAutoSync();
  if(wasNew&&saved&&saved.type==='income'&&cat){if(cat.role==='salary')setTimeout(function(){openSalarySplit(saved);},300);else if(cat.role==='bonus')setTimeout(function(){openBonusSplit(saved);},300);}
 }).catch(function(e){if(wasNew&&!stored)writes.forEach(function(x){var i=S.transactions.indexOf(x);if(i>=0)S.transactions.splice(i,1);});if(E)E._saving=false;toast('Không lưu được: '+e.message,true);});
}
function cascadeDelete(t,c){var now=nowIso();var all=[t].concat(c.lk);all.forEach(function(x){x.deletedAt=now;x.updatedAt=now;x.synced=0;});c.fm.forEach(function(m){m.deletedAt=now;m.updatedAt=now;m.synced=0;});return Promise.all([DBX.bulkPut('transactions',all),DBX.bulkPut('fundmoves',c.fm)]);}
function deleteEntry(){
 var t=S.transactions.filter(function(x){return x.id===E.id;})[0];if(!t)return;var cc=cascadeOf(t);var lk=cc.lk;var ng=cascadeNeg(t,cc);if(ng)return toast(ng,true);
 var fm=cc.fm;var fmSum=0;fm.forEach(function(m){fmSum+=m.amount;});
 confirmBox('Xóa giao dịch này?',(lk.length?'Kèm '+lk.length+' giao dịch đi cùng ('+lk.map(function(x){return (TYPE_LABEL[x.type]||'')+' '+grp(x.amount);}).join(', ')+'). ':'')+(fm.length?'Kèm '+fm.length+' khoản đã chia vào quỹ từ giao dịch này ('+grp(fmSum)+'). ':'')+'Giao dịch sẽ bị xóa khỏi app và được đánh dấu đã xóa trên Google Sheets.','Xóa').then(function(ok){if(!ok)return;var hf=t.hist?histFlows([t].concat(cc.lk.filter(function(x){return x.hist;}))):null;var undo=memSnap([t].concat(cc.lk,cc.fm));(function(){var aw=[];if(hf)Object.keys(hf).forEach(function(id){var a=accById(id);if(a&&hf[id]){a.openingBalance=(a.openingBalance||0)+hf[id];a.updatedAt=nowIso();aw.push(a);}});var now=nowIso();var all=[t].concat(cc.lk);all.forEach(function(x){x.deletedAt=now;x.updatedAt=now;x.synced=0;});cc.fm.forEach(function(m){m.deletedAt=now;m.updatedAt=now;m.synced=0;});return DBX.multiPut({transactions:all,fundmoves:cc.fm,accounts:aw});})().then(function(){closeEntry();toast('Đã xóa');render();scheduleAutoSync();},function(e){undo();toast('Không xóa được: '+(e&&e.message||e),true);});});
}
function openFundPicker(onPick,only){
 var el=document.createElement('div');el.className='modal pull';var fs=only||liveFunds();
 el.innerHTML='<div class="modal-box"><h3>'+(only?'Lấy phần thiếu từ quỹ nào?':'Chi từ quỹ')+'</h3><div class="card" style="margin-top:10px">'+(only?'':'<button class="row" data-pick=""><span class="row-ic">—</span><span class="row-main"><span>Không (tính vào ngân sách kỳ)</span></span></button>')+fs.map(function(f){return '<button class="row" data-pick="'+f.id+'"><span class="row-ic">'+FUND_IC[fundMode(f)]+'</span><span class="row-main"><span>'+esc(f.name)+'</span>'+(only?'<small>'+fundSpare(f).t+'</small>':fundBalance(f)<=0?'<small>Quỹ trống: tính vào ngân sách kỳ</small>':'')+'</span><span class="tx-amt'+(fundBalance(f)<0?' exp':'')+'">'+sgrp(fundBalance(f))+'</span></button>';}).join('')+'</div><div class="modal-actions"><button class="btn ghost" data-m="cancel">Hủy</button></div></div>';
 $('#layers').appendChild(el);
 el.addEventListener('click',function(e){var b=e.target.closest('[data-pick]');if(b){onPick(b.getAttribute('data-pick')||null);el.remove();return;}if(e.target.closest('[data-m="cancel"]')||e.target===el)el.remove();});
}

/* ---------- Danh sách, báo cáo ---------- */
function txRow(t,showDate){
 var cls=t.type==='income'?'inc':t.type==='expense'?'exp':'trf';
 var dir=flowDir(t);var sign=t.type==='transfer'?'':(dir>0?'+':dir<0?'−':'');
 var icon,title;
 if(t.type==='transfer'){var to=accById(t.toAccountId);icon=to&&to.type==='loan'?'🏦':'⇄';title=esc(accName(t.accountId))+' → '+esc(accName(t.toAccountId));}
 else if(t.type==='adjust'){icon='⚖️';title='Điều chỉnh · '+esc(accName(t.accountId));}
 else if(DEBT[t.type]){icon=DEBT[t.type].icon;title=DEBT[t.type].label+' · '+esc(t.person||'(không tên)');}
 else{icon=catIcon(t.categoryId);var tc=catById(t.categoryId);title=esc((TXROW_PARENT&&tc&&tc.parentId===TXROW_PARENT)?tc.name:(catPath(t.categoryId)||'Chưa phân loại'));}
 var sub=[];if(showDate)sub.push(fmtDay(t.date));if(t.date>todayStr())sub.push('chưa tới ngày');if(t.type!=='transfer'&&t.type!=='adjust')sub.push(esc(accName(t.accountId)));
 if(t.type==='expense'){if(t.forWho&&t.forWho!=='Cả nhà')sub.push(esc(t.forWho));if(t.fundId)sub.push('từ '+esc(fundName(t.fundId)));if(!t.fundId&&t.overFund)sub.push('vượt '+esc(fundName(t.overFund)));if(t.freq==='KTX')sub.push('không thường xuyên');if(!t.fundId&&(t.bshift||t.bshift==null)){var bdx=(BDC||(BDC=bDater()))(t);if(bdx!==t.date)sub.push(bdx<t.date?'tính kỳ trước':'tính kỳ sau');}}
 if(t.event&&!TXROW_NOEV)sub.push('<span class="ev-tag" data-act="ev-open" data-name="'+esc(t.event)+'">#'+esc(t.event)+'</span>');if(t.note)sub.push(esc(t.note));if(t.source==='claude')sub.push('<em>từ Claude</em>');
 return '<button class="tx" data-act="edit" data-id="'+t.id+'"><span class="tx-ic">'+esc(icon)+'</span><span class="tx-main"><span class="tx-title">'+title+'</span><span class="tx-sub">'+sub.join(' · ')+'</span></span><span class="tx-amt '+cls+'">'+sign+grp(t.amount)+'</span></button>';
}
var DRILL=null,TXROW_PARENT=null,TXROW_NOEV=false;
function drillTx(d){var l=drillTx0(d);if(d.k==='hb')return d.c?l.filter(function(t){return hbKey(t)===d.c;}):l;if(d.pc&&d.k!=='cat')l=l.filter(function(t){if(d.k==='month'){if(d.pc==='inc')return t.type==='income';if(d.pc==='loan')return isLoanPrin(t)||isLoanInt(t);if(!isSpend(t))return false;}var p=catParent(t.categoryId);return (p?p.id:'none')===d.pc;});return l;}
function drillTx0(d){
 if(d.k==='hb'){var hc=cycleAt(),hd=bDater();return liveTx().filter(function(t){var real=t.date>=hc.from&&t.date<=hc.to;if(isLoanPrin(t))return d.v==='debt'&&real;if(t.type!=='expense')return false;if(t.fundId)return d.v==='fund'&&real;var x=hd(t);if(d.v==='fund'||x<hc.from||x>hc.to)return false;var n=txNeed(t);return d.v==='TY'?n==='TY':d.v==='debt'?n==='NO':n!=='TY'&&n!=='NO'&&txGroup(t)===d.v;});} /* cùng cách tính với budgetStatus */
 if(d.k==='bud'){var bd=bDater();return liveTx().filter(function(t){if(t.type!=='expense'||t.fundId)return false;var x=bd(t);return x>=d.from&&x<=d.to&&(t.categoryId||'none')===d.v&&txSec(t)===d.sec;});}
 
 if(d.k==='month'){var p2=d.y+'-'+pad(Number(d.v));return liveTx().filter(function(t){return t.date.indexOf(p2)===0&&(t.type==='income'||t.type==='expense'||isLoanPrin(t));});}
 var base=repTx(UI.rep.p).bud;
 if(d.k==='cat')return base.filter(function(t){if(t.type!==d.kind||(d.kind==='expense'&&!isSpend(t)))return false;var p=catParent(t.categoryId);if((p?p.id:'none')!==d.v)return false;if(!d.c)return true;var c=catById(t.categoryId);return ((c&&c.parentId)?c.id:'self')===d.c;});
 if(d.k==='need'){var a=d.v.split('|');return base.filter(function(t){if(t.type!=='expense'||txNeed(t)!==a[0]||(a[2]&&t.fundId))return false;var f=txFreq(t);return a[1]?f===a[1]:(f==='TX'||f==='KTX');});}
 if(d.k==='who')return base.filter(function(t){return isSpend(t)&&(t.forWho||catAttr(catById(t.categoryId)).forWho)===d.v;});
 if(d.k==='fund')return base.filter(function(t){return isSpend(t)&&!!t.fundId;});
 return [];
}
function drillPcGroups(d){var base=drillTx0(d);var incT=0,loanT=0;if(d.k==='month'){base.forEach(function(t){if(t.type==='income')incT+=t.amount;else if(!isSpend(t))loanT+=t.amount;});base=base.filter(isSpend);}return {incT:incT,loanT:loanT,ps:groupByParent(base)};}
function drillHome(d){
 var st=budgetStatus(),all=drillTx0(d);var title={TY:'Thiết yếu',debt:'Trả nợ vay',fund:'Chi từ quỹ'}[d.v]||GROUP_LABEL[d.v];
 var cap=d.v==='TY'?st.cap.need:d.v==='debt'?st.cap.debt:d.v==='fund'?0:(st.cap.groups[d.v]||0);var sum=0,m={},ks=[];
 all.forEach(function(t){sum+=t.amount;var k=hbKey(t);if(!m[k]){m[k]={k:k,n:0,s:0};ks.push(m[k]);}m[k].n++;m[k].s+=t.amount;});ks.sort(function(a,b){return b.s-a.s;});
 if(d.c&&(!m[d.c]||ks.length<2))d.c=null;var left=cap-sum;
 var name=function(k){return k==='none'?'Chưa phân loại':k.indexOf('acc:')===0?accName(k.slice(4)):k.indexOf('par:')===0?(catById(k.slice(4))||{name:'Vợ'}).name:noParen((catById(k)||{name:'(đã xóa)'}).name);};
 var icon=function(k){return k==='none'?'•':k.indexOf('acc:')===0?'🏦':catIcon(k.replace('par:',''));};
 var row=function(x){var on=d.c===x.k;return '<button class="row" data-act="drill-sub" data-c="'+(on?'':esc(x.k))+'"><span class="row-ic">'+esc(icon(x.k))+'</span><span class="row-main"><span>'+esc(name(x.k))+'</span><small>'+x.n+' khoản'+(on?' · bấm để bỏ lọc':'')+'</small></span><span class="tx-amt">'+grp(x.s)+'</span><span class="chev">'+(on?'✕':'›')+'</span></button>';};
 var list=d.c?all.filter(function(t){return hbKey(t)===d.c;}):all;
 return '<div class="drill-top"><div class="drill-h"><div><h3>'+esc(title)+'</h3><small>Kỳ lương '+fmtDM(st.cy.from)+' – '+fmtDM(st.cy.to)+'</small></div><button class="drill-x" data-act="drill-close" aria-label="Đóng">✕</button></div>'+
  '<div class="drill-3"><span><small>Đã chi</small><b>'+grp(sum)+'</b></span>'+(cap?'<span><small>'+(d.v==='debt'?'Theo lịch':'Tối đa')+'</small><b>'+grp(cap)+'</b></span><span><small>'+(left<0?'Vượt':'Còn lại')+'</small><b class="'+(left<0?'exp':'')+'">'+grp(Math.abs(left))+'</b></span>':'')+'</div></div>'+
  (ks.length>1?'<div class="dsec"><span>Hạng mục</span>'+(d.c?'':'<span>'+ks.length+' mục</span>')+'</div><div class="card">'+(d.c?[m[d.c]]:ks).map(row).join('')+'</div>':'')+
  '<div class="dsec"><span>Các khoản</span><span>'+list.length+' khoản</span></div><div class="drill-list">'+(list.length?txList(list,'drill',true):'<p class="empty">Chưa có khoản nào trong kỳ này.</p>')+'</div>';
}
function drillHtml(){
 var d=DRILL;if(d.k==='hb')return drillHome(d);if(d.k==='loan'||d.k==='rem')return drillSpecial(d);var pcG=(d.k!=='cat'&&d.k!=='bud')?drillPcGroups(d):null;if(pcG&&d.pc&&pcG.ps.length+(pcG.incT?1:0)+(pcG.loanT?1:0)<=1)d.pc=null;
 var pcLabel='';if(pcG&&d.pc){if(d.pc==='inc'){if(pcG.incT)pcLabel='Thu';else d.pc=null;}else if(d.pc==='loan'){if(pcG.loanT)pcLabel='Trả nợ vay';else d.pc=null;}else{var pp=pcG.ps.filter(function(p){return p.id===d.pc;})[0];if(pp)pcLabel=(pp.icon?pp.icon+' ':'')+pp.name;else d.pc=null;}}
 var list=drillTx(d);var head;
 if(d.k==='month'&&!d.pc){var ms=repStats(list);head='<div class="drill-tot"><span>Thu <b class="inc">'+grp(ms.inc)+'</b></span><span>Chi tiêu <b class="exp">'+grp(ms.spend)+'</b></span>'+(ms.repay?'<span>Trả nợ vay <b class="c-loan">'+grp(ms.repay)+'</b></span>':'')+'<span>Còn lại <b class="c-rem">'+(ms.rem<0?'−':'')+grp(ms.rem)+'</b></span></div>';}
 else{var tt=0;list.forEach(function(t){tt+=t.amount;});head='<div class="drill-tot"><span>Tổng <b class="'+((d.k==='cat'&&d.kind==='income')||(d.k==='month'&&d.pc==='inc')?'inc':d.pc==='loan'?'c-loan':'exp')+'">'+grp(tt)+'</b></span><span>'+list.length+' khoản</span></div>';}
 var chips='';
 if(d.k==='cat'){var all=drillTx({k:'cat',kind:d.kind,v:d.v});var kids=groupByParent(all);var ch=kids.length?kids[0].children:[];if(ch.length>1)chips='<div class="chips wrap">'+'<button class="chip'+(!d.c?' on':'')+'" data-act="drill-sub" data-c="">Tất cả</button>'+ch.map(function(c){return '<button class="chip'+(d.c===c.key?' on':'')+'" data-act="drill-sub" data-c="'+c.key+'">'+esc(c.name)+' · '+fmtCompact(c.total)+'</button>';}).join('')+'</div>';}
 else if(pcG){var incT=pcG.incT,loanT=pcG.loanT;var ps=pcG.ps;if(ps.length+(incT?1:0)+(loanT?1:0)>1)chips='<div class="chips wrap">'+'<button class="chip'+(!d.pc?' on':'')+'" data-act="drill-pc" data-c="">Tất cả</button>'+(incT?'<button class="chip'+(d.pc==='inc'?' on':'')+'" data-act="drill-pc" data-c="inc">Thu · '+fmtCompact(incT)+'</button>':'')+(loanT?'<button class="chip'+(d.pc==='loan'?' on':'')+'" data-act="drill-pc" data-c="loan">Trả nợ vay · '+fmtCompact(loanT)+'</button>':'')+ps.map(function(p){return '<button class="chip'+(d.pc===p.id?' on':'')+'" data-act="drill-pc" data-c="'+p.id+'">'+esc((p.icon?p.icon+' ':'')+p.name)+' · '+fmtCompact(p.total)+'</button>';}).join('')+'</div>';}
 TXROW_PARENT=d.k==='cat'?(d.v!=='none'?d.v:null):(d.pc&&d.pc!=='none'&&d.pc!=='inc'&&d.pc!=='loan'?d.pc:null);var body;try{body=list.length?txList(list,'drill',d.k==='month'):'<p class="empty">Không có khoản nào.</p>';}finally{TXROW_PARENT=null;}
 return '<div class="drill-top"><div class="drill-h"><div><h3>'+esc(drillTitle(d))+'</h3><small>'+(d.k==='bud'?'Kỳ lương '+fmtDM(d.from)+' – '+fmtDM(d.to)+budDrillSub(d):d.k==='month'?(pcLabel?'Trong tháng':'Thu, chi tiêu và trả nợ vay trong tháng'):esc(periodRange(UI.rep.p).label))+(pcLabel?' · lọc: '+esc(pcLabel):'')+'</small></div><button class="drill-x" data-act="drill-close" aria-label="Đóng">✕</button></div>'+head+(d.k==='bud'&&d.v!=='none'&&d.sec!=='NO'?'<div class="btnrow" style="margin:8px 0 0"><button class="btn sm" data-act="bud-plan" data-id="'+esc(d.v)+'">Sửa mức được chi</button></div>':'')+'</div>'+chips+
  '<div class="drill-list">'+body+'</div>';
}
function drillOpen(d){DRILL=d;BDC=null;var el=$('#drill');if(!el){el=document.createElement('div');el.id='drill';el.className='modal drill pull';el.innerHTML='<div class="modal-box"></div>';$('#layers').appendChild(el);el.addEventListener('click',function(e){if(e.target===el)drillClose();});}
 $('.modal-box',el).innerHTML=drillHtml();$('.modal-box',el).scrollTop=0;}
function drillClose(){DRILL=null;var el=$('#drill');if(el)el.remove();}
function drillRefresh(){var el=$('#drill');if(!el)return;if(!DRILL)return drillClose();if(DRILL.k==='hb'?(UI.tab!=='home'||UI.sub):DRILL.k==='bud'?UI.sub!=='budget':(UI.tab!=='reports'||UI.sub))return drillClose();if((DRILL.c||DRILL.pc)&&!drillTx(DRILL).length){DRILL.c=null;DRILL.pc=null;}var b=$('.modal-box',el);var y=b.scrollTop;b.innerHTML=drillHtml();b.scrollTop=y;}
function repGroups(txns){
 var exp=txns.filter(isSpend);if(!exp.length)return '';
 var m={},who={},tot=0;exp.forEach(function(t){var k=txNeed(t)+'|'+txFreq(t);m[k]=(m[k]||0)+t.amount;var w=t.forWho||catAttr(catById(t.categoryId)).forWho;who[w]=(who[w]||0)+t.amount;tot+=t.amount;});
 var cell=function(n,f){return grp(m[n+'|'+f]||0);};
 var sumN=function(n){return (m[n+'|TX']||0)+(m[n+'|KTX']||0);};
 return '<h2>Theo nhóm chi</h2><div class="card"><div class="scroll-x"><table class="tbl tight"><tr><th></th><th>Thường xuyên</th><th>Không TX</th><th>Cộng</th></tr>'+['TY','LH'].map(function(n){return '<tr><th data-act="drill" data-k="need" data-v="'+n+'">'+NEED_LABEL[n]+' ›</th><td data-act="drill" data-k="need" data-v="'+n+'|TX">'+cell(n,'TX')+'</td><td data-act="drill" data-k="need" data-v="'+n+'|KTX">'+cell(n,'KTX')+'</td><td data-act="drill" data-k="need" data-v="'+n+'"><b>'+grp(sumN(n))+'</b></td></tr>';}).join('')+'</table></div></div>'+
  '<h2>Chi cho ai</h2><div class="card">'+Object.keys(who).sort(function(a,b){return who[b]-who[a];}).map(function(w){return '<button class="kv" data-act="drill" data-k="who" data-v="'+esc(w)+'"><span>'+esc(w)+'</span><b>'+grp(who[w])+' <small>('+Math.round(who[w]/tot*100)+'%)</small> ›</b></button>';}).join('')+'</div>';
}

/* ---------- Đồng bộ, sao lưu ---------- */
/* Ghi chú gửi lên Sheet: thêm dấu để người đọc Sheet biết hai dòng là một khoản đã tách (ChoNhap sửa, xóa tính cho cả khoản). Dấu này bị bỏ khi đọc lại từ ChoNhap. */
var OVER_TAG=/\s*\[(?:2 phần của một khoản \d+:|vượt quỹ )[^\]]*\]\s*/;
function exportJSON(){return Promise.resolve(deliver(new Blob([JSON.stringify(backupData())],{type:'application/json'}),'sotien-saoluu-'+stamp()+'.json')).then(function(r){return r==='tai'?confirmBox('Đã lưu được file sao lưu chưa?','App không tự biết file đã tải xong hay chưa. Hãy mở mục Tải về xem file sotien-saoluu mới nhất.','Đã lưu'):r;}).then(function(ok){if(ok)return setSetting('lastBackup',nowIso()).then(function(){if(UI.sub==='export')render();});}).catch(function(e){toast('Không ghi được ngày sao lưu: '+(e&&e.message||e),true);});}
/* Thay toàn bộ dữ liệu trong một lần ghi: hỏng ở đâu thì bộ nhớ vẫn như cũ. set: cài đặt cần ghi, del: cài đặt cần xóa.
   cu: dữ liệu đã cất vào bản dự phòng. Đọc lại ngay trong lần ghi này, khác đi (một tab khác vừa ghi thêm) thì hủy để không mất khoản nào */
DBX.replaceAll=function(data,set,del,cu){var run=function(retry){return DBX.open().then(function(db){return new Promise(function(res,rej){var t;try{t=db.transaction(BK_ALL,'readwrite');}catch(e){DBX.db=null;if(retry)return run(false).then(res,rej);return rej(e);}
 var lyDo=null; /* chỉ báo lỗi ở onabort, lúc dữ liệu cũ đã chắc chắn được trả lại */t.oncomplete=function(){res();};t.onerror=function(ev){lyDo=lyDo||ev.target&&ev.target.error;};t.onabort=function(){rej(lyDo||t.error||new Error('Thao tác bị hủy'));};
 var ghi=function(){try{BK_STORES.forEach(function(n){var s=t.objectStore(n);s.clear();data[n].forEach(function(o){s.put(o);});});var c=t.objectStore('settings');del.forEach(function(k){c.delete(k);});set.forEach(function(o){c.put(o);});}catch(e){huy(e);}};
 var huy=function(e){lyDo=lyDo||e;try{t.abort();}catch(x){rej(lyDo);}};
 if(!cu)return ghi();var con=BK_ALL.length;BK_ALL.forEach(function(n){var q=t.objectStore(n).getAll();q.onsuccess=function(){if(con<0)return;if(JSON.stringify(q.result)!==JSON.stringify(cu[n])){con=-1;return huy(new Error('có tab Sổ Tiền khác vừa ghi thêm. Hãy đóng tab đó rồi làm lại'));}if(!--con)ghi();};});});});};return run(true);};
/* Bản dự phòng ngay trước lần khôi phục gần nhất, để ở bộ nhớ riêng nên không phải nâng cấp bộ nhớ chính */
var BKDB={tx:function(mode,fn){return new Promise(function(res,rej){setTimeout(function(){rej(new Error('Bộ nhớ dự phòng không trả lời, hãy tắt app rồi thử lại'));},15000); /* Safari có lúc mở bộ nhớ mà không trả lời gì */var r=indexedDB.open('sotien-duphong',1);r.onblocked=function(){rej(new Error('Hãy đóng các tab Sổ Tiền khác'));};r.onupgradeneeded=function(){r.result.createObjectStore('ban');};r.onerror=function(){rej(r.error||new Error('Không mở được bộ nhớ dự phòng'));};
  r.onsuccess=function(){var db=r.result,q,t;try{t=db.transaction('ban',mode);q=fn(t.objectStore('ban'));}catch(e){db.close();return rej(e);}t.oncomplete=function(){db.close();res(q&&q.result);};t.onerror=t.onabort=function(){db.close();rej(t.error||new Error('Lỗi ghi bộ nhớ dự phòng'));};};});},
 /* giữ 3 bản gần nhất: khôi phục nhầm vài lần liền vẫn còn bản gốc. Khóa là lúc cất */
 add:function(v){var k;return BKDB.tx('readwrite',function(s){var q=s.getAllKeys();q.onsuccess=function(){var l=q.result;k=Math.max(Date.now(),(l[l.length-1]||0)+1);s.put(v,k);};}).then(function(){return k;});},
 trim:function(){return BKDB.tx('readwrite',function(s){var q=s.getAllKeys();q.onsuccess=function(){q.result.slice(0,-3).forEach(function(x){s.delete(x);});};});}, /* chỉ dọn sau khi thay xong, để lần hỏng không đẩy mất bản cũ */
 del:function(k){return BKDB.tx('readwrite',function(s){s.delete(k);});},all:function(){return BKDB.tx('readonly',function(s){return s.getAll();});}};
/* Đọc mọi kho trong cùng một lần để bản dự phòng không bị lệch */
DBX.readAll=function(){return DBX.open().then(function(db){return new Promise(function(res,rej){var t=db.transaction(BK_ALL,'readonly'),o={};BK_ALL.forEach(function(n){var q=t.objectStore(n).getAll();q.onsuccess=function(){o[n]=q.result;};});t.oncomplete=function(){res(o);};t.onerror=t.onabort=function(){rej(t.error||new Error('Không đọc được bộ nhớ'));};});});};
var restoring=false;
function restoreBlocked(){if(restoring){toast('Đang khôi phục, chờ một chút',true);return true;}if(syncing){toast('Đang đồng bộ, chờ xong rồi khôi phục',true);return true;}return false;}
/* Ghi bản đã kiểm tra: lưu bản dự phòng xong mới thay dữ liệu */
function restoreRun(ck,msg){
 if(restoreBlocked())return Promise.resolve(false);restoring=true;clearTimeout(autoT);
 var man=document.createElement('div');man.className='modal';man.innerHTML='<div class="modal-box"><h3>Đang khôi phục…</h3><p>Chờ một chút, đừng tắt app.</p></div>';$('#layers').appendChild(man); /* che màn hình để không ghi thêm khoản nào lúc đang thay dữ liệu */
 var lau=setTimeout(function(){var q=man.querySelector('p');if(q)q.textContent='Lâu hơn bình thường. Nếu vẫn đứng yên thì tắt app rồi mở lại, dữ liệu cũ hoặc mới đều còn đủ.';},20000);
 var bk=null,cu=null,xong=function(){restoring=false;clearTimeout(lau);man.remove();};
 var st=ck.settings,set=[],del=(ck.claim?[]:['claimNext']).concat('cloudSig','cloudCfg'),val=function(k){return st[k]!=null&&st[k]!==''&&st[k]!==false;};
 if(ck.claim)set.push({key:'claimNext',value:ck.claim});BK_SET.forEach(function(k){if(val(k))set.push({key:k,value:st[k]});else del.push(k);});if(val('lastAccount'))set.push({key:'lastAccount',value:st.lastAccount});
 var laUrl=false,noi=function(cd){laUrl=val('scriptUrl')&&!cd.scriptUrl;if(laUrl){set.push({key:'scriptUrl',value:st.scriptUrl});if(st.autoSync)set.push({key:'autoSync',value:true});}
  if(ck.boUrl&&cd.scriptUrl===ck.boUrl)del.push('scriptUrl','autoSync'); /* URL do file mang vào thì hoàn tác cũng bỏ ra; URL anh tự nhập sau đó thì giữ */
  if(ck.at&&!(cd.lastBackup>=ck.at))set.push({key:'lastBackup',value:ck.at});}; /* vừa khôi phục từ file thì coi như file đó là lần sao lưu gần nhất */
 var done=false;return DBX.readAll().then(function(r){if(ck.xem&&ck.xem!==dataKey(r))throw new Error('Vừa có thay đổi ở cửa sổ khác của app. Hãy xem lại bản sao lưu rồi làm lại');cu=r;var cd={};r.settings.forEach(function(x){cd[x.key]=x.value;});noi(cd);var b=backupData(cd); /* lấy cài đặt từ bộ nhớ máy, vì tab khác có thể vừa đổi */b.accounts=r.accounts;b.categories=r.categories;b.transactions=r.transactions;b.funds=r.funds;b.fundMoves=r.fundmoves;if(laUrl)b.urlTuFile=st.scriptUrl;return BKDB.add(b);}).then(function(k){bk=k;return DBX.replaceAll(ck.data,set,del,cu);}).then(function(){done=true;BKDB.trim().catch(function(){});return load();}).then(function(){xong();CLOTS=null;toast(msg);render();return true;})
  .catch(function(e){xong();if(!done&&bk)BKDB.del(bk).catch(function(){});toast(done?'Đã khôi phục nhưng chưa mở lại được dữ liệu, hãy tắt app rồi mở lại: '+(e&&e.message||e):'Chưa khôi phục được, dữ liệu cũ vẫn còn nguyên: '+(e&&e.message||e),true);return false;});
}
function importJSON(file){
 if(restoreBlocked())return;var rd=new FileReader();
 rd.onerror=function(){toast('Không đọc được file',true);};
 rd.onload=function(){
  var data;try{data=JSON.parse(rd.result);}catch(e){return toast('File không đúng định dạng',true);}
  var ck=backupCheck(data);if(ck.err)return toast(ck.err,true);
  var live=ck.data.transactions.filter(function(t){return !t.deletedAt;}),last=live.reduce(function(m,t){return t.date>m?t.date:m;},''),at=String(data.exportedAt||'').slice(0,10),has={};if(!isNaN(new Date(data.exportedAt||'')))ck.at=data.exportedAt;ck.data.accounts.forEach(function(a){has[a.id]=1;});
  var lost=live.filter(function(t){return !has[t.accountId]||(t.type==='transfer'&&!has[t.toAccountId]);}).length;
  confirmBox('Khôi phục '+live.length+' giao dịch?',(validYMD(at)?'File tạo ngày '+fmtD(at)+'. ':'')+(last?'Giao dịch mới nhất ngày '+fmtD(last)+'. ':'')+(lost?'Có '+lost+' giao dịch thuộc tài khoản không còn trong file. ':'')+'Trong máy đang có '+liveTx().length+' giao dịch, tất cả sẽ được thay bằng file này. App giữ lại một bản dự phòng để hoàn tác.','Khôi phục').then(function(ok){if(ok)restoreRun(ck,'Đã khôi phục '+live.length+' giao dịch');});
 };
 rd.readAsText(file);
}
/* Quay lại dữ liệu trước một lần khôi phục. Dữ liệu đang dùng cũng được cất lại nên đổi qua đổi lại được */
function undoImport(){
 if(restoreBlocked())return;
 var tit='Quay lại dữ liệu trước khi khôi phục?',ten=function(b){return new Date(b.exportedAt).toLocaleString('vi-VN')+', '+b.transactions.filter(function(t){return !t.deletedAt;}).length+' giao dịch';};
 var lam=function(b){var ck=backupCheck(b);if(ck.err)ck={data:{accounts:b.accounts,categories:b.categories,transactions:b.transactions,funds:b.funds,fundmoves:b.fundMoves},settings:b.settings}; /* bản do chính app cất, có dòng lạ cũng phải trả lại được nguyên trạng */ck.boUrl=b.urlTuFile;return restoreRun(ck,'Đã quay lại dữ liệu trước đó');};
 return BKDB.all().then(function(l){l.reverse();if(!l.length)return toast('Chưa có bản dự phòng nào',true);
  if(l.length===1)return confirmBox(tit,'Bản dự phòng: '+ten(l[0])+'. Dữ liệu đang dùng cũng được cất lại.','Khôi phục').then(function(ok){if(ok)return lam(l[0]);});
  openForm({title:tit,text:'Dữ liệu đang dùng cũng được cất lại. App giữ 3 bản gần nhất.',saveLabel:'Khôi phục',fields:[{key:'i',label:'Bản dự phòng',type:'select',value:'0',options:l.map(function(b,i){return [String(i),ten(b)];})}],onSave:function(v){lam(l[Number(v.i)]);}});
 }).catch(function(e){toast('Không đọc được bản dự phòng: '+(e&&e.message||e),true);});
}
/* Nhắc sao lưu: có từ 20 giao dịch và quá 30 ngày chưa tạo file (chưa tạo lần nào thì tính từ khoản ghi đầu tiên) */
var BK_DAYS=30;
function homeBackup(){if(inArt()||(!backupLast()&&S.transactions.length<20))return '';var n=backupAge(),z=S.settings.backupSnooze||'';if(n<=BK_DAYS||z>todayStr())return '';
 return '<div class="notice col"><b>Nên tạo bản sao lưu</b><span>'+(backupLast()?'Lần sao lưu gần nhất cách đây '+n+' ngày.':'Chưa có bản sao lưu nào.')+' Mất điện thoại hoặc xóa app thì chỉ lấy lại được dữ liệu từ bản sao lưu.</span><div class="btnrow"><button class="btn primary sm" data-act="export-json">Tạo bản sao lưu</button><button class="btn sm" data-act="backup-later">Để sau 7 ngày</button></div></div>';}

/* ================= Sổ Tiền 2.1 ================= */
var SYNC_CHUNK=400;       /* số giao dịch gửi lên Sheets mỗi lần */
/* Ghi nhiều kho trong một lần (hỏng thì không ghi gì) */
DBX.multiPut=function(map){var run=function(retry){return DBX.open().then(function(db){return new Promise(function(res,rej){var names=Object.keys(map);var t;try{t=db.transaction(names,'readwrite');}catch(e){DBX.db=null;if(retry)return run(false).then(res,rej);return rej(e);}
 try{names.forEach(function(n){var s=t.objectStore(n);map[n].forEach(function(o){s.put(o);});});}catch(e){try{t.abort();}catch(x){}return rej(e);}
 t.oncomplete=function(){res();};t.onerror=function(){rej(t.error||new Error('Lỗi ghi bộ nhớ'));};t.onabort=function(){rej(t.error||new Error('Thao tác bị hủy'));};});});};return run(true);};

/* ---------- Nhập lịch sử (MISA) ---------- */
var HIST_TYPES={expense:1,income:1,transfer:1,adjust:1,lend:1,collect:1,borrow:1,repay:1};
function histPlan(doc){
 if(!doc||doc.kind!=='sotien-history'||!doc.id||!Array.isArray(doc.transactions)||!doc.transactions.length)throw new Error('Đây không phải file lịch sử của Sổ Tiền');
 var done=(S.settings.histImports||[]).filter(function(h){return h.id===doc.id;})[0];
 if(done)throw new Error('File lịch sử này đã nhập lúc '+fmtD(done.at.slice(0,10))+'. Muốn nhập lại thì gỡ bản cũ trước (Khác → Xuất dữ liệu, sao lưu).');
 var dmin='',dmax='';doc.transactions.forEach(function(x){var d=String(x&&x.date||'');if(!validYMD(d))return;if(!dmin||d<dmin)dmin=d;if(d>dmax)dmax=d;});
 var same=(S.settings.histImports||[]).filter(function(h){return stripVN(h.source||'')===stripVN(doc.source||'')&&!(h.to<dmin||h.from>dmax);})[0];
 if(same)throw new Error('Đã có lịch sử từ '+(same.source||'nguồn này')+' ('+fmtD(same.from)+' – '+fmtD(same.to)+') trùng khoảng ngày. Gỡ bản cũ trước rồi mới nhập bản mới.');
 var now=nowIso();
 var byName={};S.accounts.forEach(function(a){var k=stripVN(a.name);var o=byName[k];if(!o||(o.archived&&!a.archived))byName[k]=a;});
 var newAccs=[];
 (doc.accounts||[]).forEach(function(x){if(!x||!x.name||!ACC_TYPES[x.type])throw new Error('Tài khoản trong file không hợp lệ: '+(x&&x.name||'?'));
  if(!byName[stripVN(x.name)]){var a={id:uid(),name:String(x.name),type:x.type,icon:x.icon||'🗄️',openingBalance:0,inTotal:true,archived:true,hist:doc.id,note:String(x.note||''),sortOrder:S.accounts.length+newAccs.length,createdAt:now,updatedAt:now};newAccs.push(a);byName[stripVN(a.name)]=a;}});
 var spec={};(doc.categories||[]).forEach(function(c){if(c&&c.parent&&c.name)spec[stripVN(c.parent)+'/'+stripVN(c.name)]=c;});
 var newCats=[],cache={};var allCats=function(){return S.categories.concat(newCats);};
 var arch=function(a,b){return (a.archived?1:0)-(b.archived?1:0);};
 var resolveCat=function(path,kind){var key=kind+'|'+path;if(cache[key])return cache[key];var s=String(path||'');var i=s.indexOf('/');if(i<1)throw new Error('hạng mục "'+s+'" phải có dạng Cha/Con');
  var pn=s.slice(0,i).trim(),cn=s.slice(i+1).trim();var sp=spec[stripVN(pn)+'/'+stripVN(cn)]||{};
  var p=allCats().filter(function(c){return c.kind===kind&&!c.parentId&&stripVN(c.name)===stripVN(pn);}).sort(arch)[0];
  if(!p){p={id:uid(),parentId:null,kind:kind,name:pn,icon:sp.icon||'🗂️',archived:false,sortOrder:S.categories.length+newCats.length,createdAt:now,v2:true};newCats.push(p);}
  var c=allCats().filter(function(x){return x.parentId===p.id&&stripVN(x.name)===stripVN(cn);}).sort(arch)[0];
  if(!c){c={id:uid(),parentId:p.id,kind:kind,name:cn,icon:'',archived:false,sortOrder:S.categories.length+newCats.length,createdAt:now,v2:true};if(kind==='expense'){c.need=sp.need==='TY'||sp.need==='NO'?sp.need:'LH';c.freq=sp.freq==='KTX'?'KTX':'TX';}newCats.push(c);}
  cache[key]=c;return c;};
 /* giao dịch đã ghi tay trong app trùng ngày, tài khoản, loại, số tiền thì bỏ qua dòng lịch sử */
 var dkey=function(t){return t.accountId+'|'+t.type+'|'+t.amount+'|'+t.date+(t.type==='transfer'?'|'+t.toAccountId:'')+(DEBT[t.type]?'|'+stripVN(t.person||''):'');};
 var exist={};grpTx(liveTx()).forEach(function(t){if(t.type==='adjust'||t.hist)return;var k=dkey(t);exist[k]=(exist[k]||0)+1;});
 var txs=[],errs=[],dups=0;
 doc.transactions.forEach(function(x,i){try{
  if(!x||!HIST_TYPES[x.type])throw new Error('Loại "'+(x&&x.type)+'" không hợp lệ');
  if(!validYMD(String(x.date||'')))throw new Error('Ngày không hợp lệ');
  var amt=Math.round(Number(x.amount));if(!(amt>0)||!isFinite(amt))throw new Error('Số tiền không hợp lệ');
  var a=byName[stripVN(x.account)];if(!a)throw new Error('Không có tài khoản "'+x.account+'" trong app');
  var t={id:uid(),type:x.type,amount:amt,date:x.date,accountId:a.id,toAccountId:null,categoryId:null,person:null,note:String(x.note||'').slice(0,500),source:'misa',hist:doc.id,createdAt:histStamp(x.date,x.time,i),updatedAt:now,deletedAt:null,synced:0};
  if(x.type==='transfer'){var b=byName[stripVN(x.toAccount)];if(!b)throw new Error('Không có tài khoản "'+x.toAccount+'" trong app');if(b.id===a.id)throw new Error('chuyển vào chính tài khoản đó');t.toAccountId=b.id;}
  else if(x.type==='adjust'){if(Number(x.adj)!==1&&Number(x.adj)!==-1)throw new Error('điều chỉnh thiếu dấu tăng/giảm');t.adj=Number(x.adj);}
  else if(DEBT[x.type])t.person=String(x.person||'').trim()||'Chưa rõ';
  else t.categoryId=resolveCat(x.category,x.type).id;
  if(x.event)t.event=String(x.event);
  var k=dkey(t);if(t.type!=='adjust'&&exist[k]){exist[k]--;dups++;return;}
  txs.push(t);
 }catch(e){errs.push('dòng '+(i+1)+': '+e.message);}});
 if(errs.length)throw new Error('File có '+errs.length+' dòng lỗi, chưa nhập gì. '+errs.slice(0,3).join('; '));
 var from=txs.reduce(function(m,t){return !m||t.date<m?t.date:m;},''),to=txs.reduce(function(m,t){return t.date>m?t.date:m;},'');
 var cyF=cycleAt().from;var inCy=txs.filter(function(t){return t.date>=cyF;});
 var per={},pk={};txs.forEach(function(t){if(!DEBT[t.type])return;var nk=stripVN(t.person||'');var k=pk[nk]||(pk[nk]=t.person); /* tên khác dấu, hoa thường tính chung một người */per[k]=(per[k]||0)+(t.type==='lend'?t.amount:t.type==='collect'?-t.amount:t.type==='borrow'?-t.amount:t.amount);});
 var warn=[];(doc.accounts||[]).forEach(function(x){var a=byName[stripVN(x.name)];if(a&&a.type!==x.type)warn.push(a.name);});
 return {doc:doc,newAccs:newAccs,newCats:newCats,txs:txs,dups:dups,flows:histFlows(txs),from:from,to:to,inCycle:{n:inCy.length,exp:inCy.reduce(function(s,t){return s+(t.type==='expense'?t.amount:0);},0),from:cyF},persons:per,typeWarn:warn};
}
function histCommit(P){
 var now=nowIso();var accW=[],delta={};
 var byId={};S.accounts.forEach(function(a){byId[a.id]=a;});P.newAccs.forEach(function(a){byId[a.id]=a;});
 Object.keys(P.flows).forEach(function(id){var d=P.flows[id];if(!d)return;var a=byId[id];var c=Object.assign({},a,{openingBalance:(a.openingBalance||0)-d,updatedAt:now});accW.push(c);delta[id]=d;});
 P.newAccs.forEach(function(a){if(!accW.some(function(x){return x.id===a.id;}))accW.push(a);});
 /* điều kiện trả trước khoản vay (nếu file có và app chưa có) */
 (P.doc.loanTerms||[]).forEach(function(x){var a=S.accounts.filter(function(y){return y.type==='loan'&&stripVN(y.name)===stripVN(x.name);})[0];if(!a)return;var w=accW.filter(function(y){return y.id===a.id;})[0];if(!w){w=Object.assign({},a,{updatedAt:now});accW.push(w);}var L=Object.assign({},w.loan||{});
  if(!(L.feePct>0)&&!(L.feeAfter>0)&&!L.feeUntil&&!L.fullOnly&&x.feePct!=null&&x.feePct!==''&&isFinite(Number(x.feePct))){L.feePct=Number(x.feePct);if(validYMD(String(x.feeUntil||'')))L.feeUntil=x.feeUntil;L.feeAfter=Number(x.feeAfter)||0;L.fullOnly=!!x.fullOnly;}w.loan=L;});
 var catsByIdNew={};P.newCats.forEach(function(c){catsByIdNew[c.id]=c;});
 var attrOf=function(id){var c=catById(id)||catsByIdNew[id];if(!c)return 'Cả nhà';var p=c.parentId?(catById(c.parentId)||catsByIdNew[c.parentId]):null;return c.forWho||(p&&p.forWho)||'Cả nhà';};
 P.txs.forEach(function(t){if(t.type==='expense')t.forWho=attrOf(t.categoryId);});
 var rec={id:P.doc.id,source:String(P.doc.source||''),at:now,count:P.txs.length,dups:P.dups,from:P.from,to:P.to,accs:P.newAccs.map(function(a){return a.id;}),cats:P.newCats.map(function(c){return c.id;})};
 var list=(S.settings.histImports||[]).concat([rec]);
 return DBX.multiPut({accounts:accW,categories:P.newCats,transactions:P.txs,settings:[{key:'histImports',value:list}]}).then(function(){
  accW.forEach(function(c){var a=S.accounts.filter(function(y){return y.id===c.id;})[0];if(a)Object.assign(a,c);else S.accounts.push(c);});
  P.newCats.forEach(function(c){S.categories.push(c);});
  P.txs.forEach(function(t){S.transactions.push(t);});sortTx();S.settings.histImports=list;
  return rec;});
}
function histRemove(id){
 var now=nowIso();var mine=S.transactions.filter(function(t){return t.hist===id&&!t.deletedAt;});
 var f=histFlows(mine);var accW=[];
 Object.keys(f).forEach(function(aid){if(!f[aid])return;var a=accById(aid);if(!a)return;accW.push(Object.assign({},a,{openingBalance:(a.openingBalance||0)+f[aid],updatedAt:now}));});
 var txW=mine.map(function(t){return Object.assign({},t,{deletedAt:now,updatedAt:now,synced:0});});
 var list=(S.settings.histImports||[]).filter(function(h){return h.id!==id;});
 return DBX.multiPut({accounts:accW,transactions:txW,settings:[{key:'histImports',value:list}]}).then(function(){
  accW.forEach(function(c){var x=accById(c.id);if(x)Object.assign(x,c);});
  var m={};txW.forEach(function(t){m[t.id]=t;});S.transactions.forEach(function(t){if(m[t.id])Object.assign(t,m[t.id]);});
  S.settings.histImports=list;return mine.length;});
}
function histOffset(before,after){var w=histOffsetW(before,after);return w.length?DBX.bulkPut('accounts',w):Promise.resolve();}
function histOpenFile(file){
 var rd=new FileReader();rd.onload=function(){var doc;try{doc=JSON.parse(rd.result);}catch(x){return toast('File không đúng định dạng',true);}histAsk(doc);};rd.readAsText(file);
}
function histAsk(doc){
 var P;try{P=histPlan(doc);}catch(e){return toast(e.message,true);}
 var accNames=Object.keys(P.flows).filter(function(id){return P.flows[id];}).length;
 confirmBox('Nhập '+grp(P.txs.length)+' giao dịch lịch sử?',
  'Từ '+fmtD(P.from)+' tới '+fmtD(P.to)+' ('+esc(doc.source||'')+'). Số dư hiện tại của mọi tài khoản giữ nguyên: app tự điều chỉnh số dư đầu của '+accNames+' tài khoản cho khớp.'+
  (P.newAccs.length?' Thêm '+P.newAccs.length+' tài khoản cũ (ẩn, số dư 0): '+P.newAccs.map(function(a){return esc(a.name);}).join(', ')+'.':'')+
  (P.newCats.length?' Thêm '+P.newCats.length+' hạng mục (kể cả hạng mục cha): '+P.newCats.map(function(c){return esc(c.name);}).join(', ')+'.':'')+
  (P.dups?' Bỏ qua '+P.dups+' dòng trùng với giao dịch anh đã ghi trong app.':'')+
  (Object.keys(P.persons).filter(function(k){return P.persons[k];}).length?' Vay nợ theo người sẽ thêm: '+Object.keys(P.persons).filter(function(k){return P.persons[k];}).map(function(k){return esc(k)+' '+(P.persons[k]>0?'nợ anh ':'anh nợ ')+grp(Math.abs(P.persons[k]));}).join(', ')+' (khoản nào không phải nợ thì sau đó ghi Thu nợ hoặc Trả nợ để tất toán).':'')+
  (P.typeWarn.length?' Lưu ý: tài khoản '+P.typeWarn.map(esc).join(', ')+' trong app khác loại với file.':'')+
  (P.inCycle.n?' '+P.inCycle.n+' giao dịch từ '+fmtD(P.inCycle.from)+' tính vào kỳ ngân sách hiện tại (chi '+grp(P.inCycle.exp)+').':' Kỳ ngân sách hiện tại không đổi.')+
  ' Có thể gỡ lại ở Khác → Xuất dữ liệu, sao lưu.','Nhập').then(function(ok){
  if(!ok)return;toast('Đang nhập…');
  histCommit(P).then(function(r){toast('Đã nhập '+grp(r.count)+' giao dịch lịch sử'+(S.settings.scriptUrl?'. Đang đồng bộ lên Google Sheets…':''));render();if(S.settings.scriptUrl&&!inArt())setTimeout(function(){syncNow(false);},800);})
   .catch(function(e){toast('Không nhập được: '+e.message,true);});});
}
function histBlock(){
 var l=S.settings.histImports||[];
 return '<h2>Lịch sử từ app khác</h2><div class="card">'+l.map(function(h){return '<div class="row"><span class="row-ic">🗂️</span><span class="row-main"><span>'+esc(h.source||h.id)+'</span><small>'+grp(h.count)+' giao dịch · '+fmtD(h.from)+' – '+fmtD(h.to)+' · nhập '+fmtD(h.at.slice(0,10))+'</small></span><button class="btn sm ghost" data-act="hist-remove" data-id="'+esc(h.id)+'">Gỡ</button></div>';}).join('')+
  '<label class="row" style="cursor:pointer"><span class="row-ic">📜</span><span class="row-main"><span>Nhập lịch sử (file .json, ví dụ lich-su-misa.json)</span><small>Thêm giao dịch cũ vào Lịch sử, Báo cáo; số dư hiện tại giữ nguyên</small></span><span class="chev">›</span><input type="file" id="hist-input" accept=".json,application/json" hidden></label></div>';
}

/* ---------- Khoản định kỳ ---------- */
function formToggle(ctrl,rules){var md=[].slice.call(document.querySelectorAll('#layers .modal')).pop();if(!md)return;var sel=md.querySelector('[name='+ctrl+']');if(!sel)return;
 var upd=function(){Object.keys(rules).forEach(function(k){var inp=md.querySelector('[name='+k+']');if(!inp)return;var on=rules[k](sel.value);inp.style.display=on?'':'none';var lb=inp.previousElementSibling;if(lb&&lb.tagName==='LABEL')lb.style.display=on?'':'none';});};
 sel.addEventListener('change',upd);upd();}
function homeRecurring(){
 var l=recDue();if(!l.length)return '';var FR=recFundRun(l);
 return '<h2>Sắp đến hạn</h2><div class="card">'+l.map(function(x,ix){
  if(x.loan)return '<div class="row"><span class="row-ic">'+accIco(x.loan,'🏦')+'</span><span class="row-main"><span>Trả '+esc(x.loan.name)+'</span><small'+(x.occ<todayStr()?' class="exp"':'')+'>'+(x.occ<todayStr()?'quá hạn từ '+fmtDM(x.occ):fmtDM(x.occ)+' · '+recWhen(x.occ))+' · '+grp(x.amount)+'</small></span><span class="rec-act"><button class="btn sm primary" data-act="loan-pay" data-id="'+x.loan.id+'">Ghi</button><button class="btn sm ghost" data-act="loan-skip" data-id="'+x.loan.id+'" data-occ="'+x.occ+'">Bỏ qua</button></span></div>';
  var r=x.r;var od=x.occ<todayStr();var fi=FR[ix];
  return '<div class="row"><span class="row-ic">'+(r.kind==='transfer'?'🔁':'🗓️')+'</span><span class="row-main"><span>'+esc(r.name)+'</span><small'+(od?' class="exp"':'')+'>'+fmtDM(x.occ)+' · '+recWhen(x.occ)+' · '+(r.amount?grp(r.amount):'tùy kỳ')+'</small>'+(fi?'<small'+(fi.short?' class="exp"':'')+'>Chi từ '+esc(fi.f.name)+': quỹ '+(ix&&FR.slice(0,ix).some(function(y){return y&&y.f.id===fi.f.id;})?'còn ':'có ')+sgrp(fi.bal)+(fi.short?', thiếu '+grp(fi.short):'')+'</small>':'')+'</span><span class="rec-act"><button class="btn sm primary" data-act="rec-do" data-id="'+r.id+'" data-occ="'+x.occ+'">Ghi</button><button class="btn sm ghost" data-act="rec-skip" data-id="'+r.id+'" data-occ="'+x.occ+'">Bỏ qua</button></span></div>';
 }).join('')+'</div>';
}
function recMark(id,occ,val){
 var l=recList().map(function(r){if(r.id!==id)return r;var d=Object.assign({},r.done||{});d[occ]=val;var lim=addDays(todayStr(),-400);Object.keys(d).forEach(function(k){if(k<lim)delete d[k];});return Object.assign({},r,{done:d});});
 return setSetting('recurring',l);
}
/* Khoản mỗi N tháng: ghi xong hỏi hạn tiếp theo (nhà mạng tặng thêm tháng thì hạn lệch) */
function recAfterPay(id,occ){var r=recList().filter(function(x){return x.id===id;})[0];if(!r||r.every!=='cycle'||!validYMD(r.due||'')||r.due>occ)return;
 if(recDue().some(function(x){return x.r&&x.r.id===id&&x.occ!==occ;}))return toast('Còn kỳ khác của '+r.name+' chưa ghi: ghi hoặc bỏ qua kỳ đó, rồi sửa hạn tới trong Khoản định kỳ',true); /* không dời hạn khi còn kỳ cũ chưa xử lý */
 var nx=recOccs(r,addDays(occ,1),addDays(occ,31*recMonths(r)+31))[0]||addMonths(occ,recMonths(r)); /* kỳ kế tiếp trong chuỗi (không lệch ngày cuối tháng) */
 openForm({title:'Hạn tiếp theo: '+esc(r.name),text:'Đã ghi kỳ hạn '+fmtD(occ)+'. Nhập ngày hết hạn (hoặc ngày phải đóng) lần tới. Được tặng thêm tháng thì sửa theo ngày thật. Bấm Hủy thì app tính '+fmtD(nx)+'.',fields:[{key:'due',label:'Hạn tiếp theo',type:'date',value:nx}],
  onSave:function(v){if(!validYMD(v.due)||v.due<=occ)return toast('Hạn tiếp theo phải sau '+fmtD(occ),true),false;var nd=parseYMD(v.due);var l=recList().map(function(x){return x.id===id?Object.assign({},x,{due:v.due,day:nd.getDate(),month:nd.getMonth()+1}):x;});return setSetting('recurring',l).then(function(){toast('Hạn tới: '+fmtD(v.due));render();scheduleAutoSync();});}});}
function recForm(r){
 var isNew=!r;r=r||{kind:'expense',amount:0,day:parseYMD(todayStr()).getDate(),every:'month',month:parseYMD(todayStr()).getMonth()+1,start:todayStr()};
 var fopts=[['','Không (tính vào ngân sách kỳ)']].concat(liveFunds().filter(function(f){return f.kind==='sinking';}).map(function(f){return [f.id,f.name];}));if(r.fundId&&!recFund(r))fopts.push([r.fundId,fundName(r.fundId)+' (không dùng được)']);
 var accs=recSpendAccounts().map(function(a){return [a.id,a.name];});
 var cats=[['','—']];S.categories.filter(function(c){return c.kind==='expense'&&c.parentId&&!c.archived;}).forEach(function(c){cats.push([c.id,catPath(c.id)]);});
 var tos=[['','—']].concat(S.accounts.filter(function(a){return !a.archived&&a.type!=='asset'&&a.type!=='receivable';}).map(function(a){return [a.id,a.name];}));
 var months=[];for(var i=1;i<=12;i++)months.push([String(i),'Tháng '+i]);
 openForm({title:isNew?'Thêm khoản định kỳ':'Sửa khoản định kỳ',text:'Đến hạn, trang chủ hiện khoản này để anh bấm Ghi. Khoản vay có lịch trả tự nhắc, không cần thêm ở đây. Khoản trả một lần cho nhiều tháng (internet, gói năm, học phí 6 tháng): chọn "Mỗi N tháng" và quỹ để chi.',fields:[
  {key:'name',label:'Tên',value:r.name||'',placeholder:'Ví dụ: Học phí, Remini, Điện nước',autofocus:isNew},
  {key:'kind',label:'Loại',type:'select',value:r.kind,options:[['expense','Khoản chi'],['transfer','Chuyển tiền (gửi tiết kiệm, nạp ví…)']]},
  {key:'amount',label:'Số tiền (để 0 nếu mỗi kỳ một khác)',type:'money',value:r.amount||0},
  {key:'accountId',label:'Trả từ tài khoản',type:'select',value:r.accountId||(accs[0]&&accs[0][0]),options:accs},
  {key:'categoryId',label:'Hạng mục',type:'select',value:r.categoryId||'',options:cats},
  {key:'toAccountId',label:'Đến tài khoản',type:'select',value:r.toAccountId||'',options:tos},
  {key:'fundId',label:'Chi từ quỹ',type:'select',value:r.fundId||'',options:fopts},
  {key:'every',label:'Lặp lại',type:'select',value:r.every||'month',options:[['month','Hằng tháng'],['year','Hằng năm (ngày cố định)'],['cycle','Mỗi N tháng, theo ngày hết hạn']]},
  {key:'day',label:'Ngày trong tháng (1–31)',type:'number',value:r.day||1},
  {key:'month',label:'Tháng',type:'select',value:String(r.month||1),options:months},
  {key:'n',label:'Số tháng mỗi lần trả (12 = gói năm, 6 = nửa năm)',type:'number',value:r.every==='cycle'?recMonths(r):12},
  {key:'due',label:'Hạn tới (ngày hết hạn hoặc ngày phải đóng)',type:'date',value:r.due||''},
  {key:'lead',label:'Nhắc trước bao nhiêu ngày (để trống: trả hằng tháng 3, khoản từ 2 tháng trở lên 30)',type:'number',value:r.lead||''},
  {key:'start',label:'Bắt đầu nhắc từ ngày',type:'date',value:r.start||todayStr()},
  {key:'paused',label:'Tạm dừng nhắc',type:'check',value:!!r.paused}],
  onDelete:isNew?null:function(){return confirmBox('Xóa khoản định kỳ này?','Các giao dịch đã ghi vẫn giữ nguyên.','Xóa').then(function(ok){if(!ok)return false;return setSetting('recurring',recList().filter(function(x){return x.id!==r.id;})).then(function(){toast('Đã xóa');render();});});},
  onSave:function(v){
   if(!v.name)return toast('Nhập tên',true),false;
   var cyc=v.every==='cycle';
   if(cyc){if(!validYMD(v.due))return toast('Nhập hạn tới (ngày hết hạn)',true),false;if(!(v.n>=1&&v.n<=36))return toast('Số tháng mỗi lần trả từ 1 đến 36',true),false;}
   else if(!(v.day>=1&&v.day<=31))return toast('Ngày trong tháng từ 1 đến 31',true),false;
   if(v.lead&&!(v.lead>=1&&v.lead<=90))return toast('Nhắc trước từ 1 đến 90 ngày',true),false;
   if(!v.accountId)return toast('Chọn tài khoản',true),false;
   if(v.kind==='expense'&&!v.categoryId)return toast('Chọn hạng mục',true),false;
   if(v.kind==='transfer'&&(!v.toAccountId||v.toAccountId===v.accountId))return toast('Chọn tài khoản đến khác tài khoản trả',true),false;
   if(v.start&&!validYMD(v.start))return toast('Ngày bắt đầu không hợp lệ',true),false;
   var dd=cyc?parseYMD(v.due):null;
   var o=Object.assign({},r,{id:r.id||uid(),name:v.name,kind:v.kind,amount:v.amount,accountId:v.accountId,categoryId:v.kind==='expense'?v.categoryId:null,toAccountId:v.kind==='transfer'?v.toAccountId:null,fundId:v.kind==='expense'&&v.fundId?v.fundId:null,every:v.every,day:cyc?dd.getDate():Math.round(v.day),month:cyc?dd.getMonth()+1:(Number(v.month)||1),n:cyc?Math.round(v.n):null,due:cyc?v.due:null,lead:v.lead?Math.round(v.lead):null,start:v.start||todayStr(),paused:v.paused,done:r.done||{}});
   var l=recList().slice();var i=l.map(function(x){return x.id;}).indexOf(o.id);if(i>=0)l[i]=o;else l.push(o);
   return setSetting('recurring',l).then(function(){toast('Đã lưu');render();scheduleAutoSync();});}});
 formToggle('kind',{categoryId:function(v){return v==='expense';},toAccountId:function(v){return v==='transfer';},fundId:function(v){return v==='expense';}});formToggle('every',{month:function(v){return v==='year';},day:function(v){return v!=='cycle';},n:function(v){return v==='cycle';},due:function(v){return v==='cycle';},start:function(v){return v!=='cycle';}});
}
function subRecurring(){
 var l=recList().slice().sort(function(a,b){var x=(a.paused?'9':'')+(recNext(a)||'9'),y=(b.paused?'9':'')+(recNext(b)||'9');return x<y?-1:x>y?1:0;});
 var ls=loans().filter(function(a){return (a.loan||{}).monthly>0;});
 return subHeader('Khoản định kỳ')+
  (l.length?'<div class="card">'+l.map(function(r){var nx=recNext(r);return '<button class="row" data-act="rec-edit" data-id="'+r.id+'"><span class="row-ic">'+(r.kind==='transfer'?'🔁':'🗓️')+'</span><span class="row-main"><span>'+esc(r.name)+(r.paused?' · tạm dừng':'')+'</span><small>'+esc(recEveryText(r))+' · '+esc(accName(r.accountId))+(recFund(r)&&r.kind==='expense'?' · quỹ '+esc(recFund(r).name):'')+(nx&&!r.paused?' · lần tới '+fmtD(nx):'')+'</small></span><span class="tx-amt">'+(r.amount?grp(r.amount):'tùy kỳ')+'</span><span class="chev">›</span></button>';}).join('')+'</div>':'<p class="empty">Chưa có khoản định kỳ nào.<br>Thêm học phí, gói đăng ký, điện nước… để app nhắc khi tới hạn.</p>')+
  (function(){var ml=l.filter(function(r){return !r.paused&&r.kind==='expense'&&recMonths(r)>=2&&r.amount>0;});if(!ml.length)return '';var y=0;ml.forEach(function(r){y+=recYearAmt(r);});return '<div class="card"><div class="kv"><span>Khoản trả nhiều tháng ('+ml.length+')<br><small>Chia đều mỗi kỳ lương</small></span><b>'+grp(y)+'/năm<br><small>'+grp(Math.round(y/12))+'/kỳ</small></b></div></div>';})()+
  '<div class="btnrow"><button class="btn" data-act="rec-edit" data-id="">+ Thêm khoản định kỳ</button>'+(l.some(function(r){return !r.paused&&recNext(r);})?'<button class="btn" data-act="rec-ics">📅 Đưa vào Lịch iPhone</button>':'')+'</div>'+
  (ls.length?'<h2>Khoản vay (tự nhắc theo lịch trả)</h2><div class="card">'+ls.map(function(a){var li=loanInfo(a);return '<button class="row" data-act="loan-open" data-id="'+a.id+'"><span class="row-ic">'+accIco(a,'🏦')+'</span><span class="row-main"><span>'+esc(a.name)+'</span><small>Ngày '+a.loan.payDay+' hằng tháng'+(li.next?(li.next<todayStr()?' · quá hạn từ '+fmtD(li.next):' · lần tới '+fmtD(li.next)):'')+'</small></span><span class="tx-amt">'+grp(li.monthly)+'</span><span class="chev">›</span></button>';}).join('')+'</div>':'')+
  '<p class="hint">Trang chủ hiện khoản sắp đến hạn (khoản trả hằng tháng trước 3 ngày, khoản hằng năm hoặc mỗi N tháng từ 2 tháng trở lên trước 30 ngày; đổi ở mục Nhắc trước) và khoản quá hạn chưa ghi. Khoản gắn quỹ: bấm Ghi thì app chọn sẵn Chi từ quỹ đó; lời nhắc báo quỹ có đủ tiền không. Khoản mỗi N tháng: ghi xong app hỏi hạn tiếp theo. Lịch iPhone: khoản từ 2 tháng trở lên nhắc trước 30 ngày (hoặc số ngày đã đặt), 7 ngày, 1 ngày và đúng ngày; khoản trả hằng tháng nhắc trước 3 ngày, 1 ngày và đúng ngày; đổi hạn thì xóa sự kiện cũ trong Lịch rồi thêm lại. Khoản vay: nhắc kỳ tới hạn trong 3 ngày tới và kỳ quá hạn chưa có lần chuyển trả gốc. Trả gộp nhiều kỳ một lần thì nhập tổng gốc và số kỳ trả (để trống thì app tự chia theo số gốc mỗi kỳ); kỳ đã trả ngoài app thì bấm Bỏ qua. App tự coi khoản định kỳ là đã ghi nếu có giao dịch cùng hạng mục (hoặc cùng tài khoản đến), số tiền lệch không quá 10%, trong khoảng 6 ngày quanh ngày đến hạn (khoản hằng năm hoặc mỗi N tháng có số tiền cố định: từ lúc bắt đầu nhắc, tối đa nửa chu kỳ, tới 6 ngày sau hạn); mỗi giao dịch chỉ khớp một kỳ.</p>';
}

/* ---------- Cân đối theo tháng ---------- */
function lineChart(series,labels,noZero){
 var W=340,H=150,pl=6,pr=6,pt=10,pb=22;var all=[];series.forEach(function(s){all=all.concat(s.v);});if(!all.length)return '';
 var base=noZero?all:all.concat([0]);var mn=Math.min.apply(null,base),mx=Math.max.apply(null,base);var pad0=(mx-mn)*0.08;if(noZero){mn-=pad0;mx+=pad0;}if(mx===mn)mx=mn+1;var n=labels.length;
 var lo=Math.min.apply(null,all),hi=Math.max.apply(null,all); /* số bên trái: mốc 0, cao nhất, thấp nhất; mốc sát nhau thì bỏ bớt */
 var yOf=function(v){return pt+(mx-v)*(H-pt-pb)/(mx-mn);};var ticks=[];(mn<=0&&mx>=0?[0,lo,hi]:[lo,hi]).forEach(function(v){if(!ticks.some(function(t){return Math.abs(yOf(t)-yOf(v))<13||mil(t)===mil(v);}))ticks.push(v);});
 var tl=ticks.map(function(v){return mil(v);});pl=10+Math.ceil(5.6*Math.max.apply(null,tl.map(function(t){return t.length;})));
 var X=function(i){return pl+(n<2?0:i*(W-pl-pr)/(n-1));},Y=yOf;
 var svg='<svg viewBox="0 0 '+W+' '+H+'" class="lchart" role="img">'+(mn<=0&&mx>=0?'<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+Y(0).toFixed(1)+'" y2="'+Y(0).toFixed(1)+'" stroke="var(--line)" stroke-dasharray="3 3"/>':'');
 ticks.forEach(function(v,i){svg+='<text x="'+(pl-6)+'" y="'+(Y(v)+3.5).toFixed(1)+'" font-size="10" text-anchor="end" fill="var(--ink2)">'+tl[i]+'</text>';});
 series.forEach(function(s){svg+='<polyline fill="none" stroke="'+s.color+'" stroke-width="2" points="'+s.v.map(function(v,i){return X(i).toFixed(1)+','+Y(v).toFixed(1);}).join(' ')+'"/>';});
 var step=Math.max(1,Math.ceil(n/6)),lw=30,endX=-99; /* nhãn ngày rộng khoảng 30, không để chạm nhau */
 labels.forEach(function(l,i){var last=i===n-1;if(!last&&i%step)return;var x=X(i),x0=i===0?x:last?x-lw:x-lw/2;if(!last&&i>0&&(x0<endX+3||x+lw/2+3>X(n-1)-lw))return;endX=x0+lw;
  svg+='<text x="'+x.toFixed(1)+'" y="'+(H-6)+'" font-size="10" text-anchor="'+(i===0?'start':last?'end':'middle')+'" fill="var(--ink2)">'+esc(l)+'</text>';});
 return svg+'</svg>';
}
function subNetMonths(){
 var rows=netByMonth(36);var st=S.settings.v2start||'';
 var lab=function(k){return k.slice(5,7)+'/'+k.slice(2,4);};
 var labs=rows.map(function(r){return lab(r.m);});
 var chart=rows.length>1?'<h2>Tiền trừ nợ thẻ</h2><div class="card" style="padding:12px 10px 6px">'+lineChart([{v:rows.map(function(r){return r.liquid-r.card;}),color:'var(--inc)'}],labs)+'</div>':'';
 var list=rows.slice().reverse().map(function(r,i,arr){var prev=arr[i+1];var d=prev?r.net-prev.net:null;
  return '<div class="row"><span class="row-main"><span>'+lab(r.m)+(r.end<todayStr()?'':' (tới hôm nay)')+(st&&r.end<st?' · <span class="muted">từ lịch sử</span>':'')+'</span><small>Tiền '+mil(r.liquid)+' · Thẻ −'+mil(r.card).replace('−','')+' · Vay '+(r.loans<0?'+':r.loans>0?'−':'')+mil(Math.abs(r.loans)).replace('−','')+(r.assets?' · Vàng, tài sản '+mil(r.assets):'')+'</small></span><span class="tx-amt'+(r.net<0?' exp':'')+'">'+mil(r.net)+(d!==null?'<small class="'+(d<0?'exp':'inc')+'" style="display:block;font-size:11px">'+(d<0?'':'+')+mil(d)+'</small>':'')+'</span></div>';}).join('');
 return subHeader('Cân đối theo tháng','Tài sản và nợ','net')+chart+'<h2>Cuối mỗi tháng</h2><div class="card">'+list+'</div>'+
  '<p class="hint">Số dư cuối tháng tính từ giao dịch đã ghi. Tài sản ròng = tiền + tài sản − nợ thẻ − khoản vay − đi vay theo người; không tính phải thu, cho vay. Tháng trước khi dùng Sổ Tiền tính lùi từ số dư đầu và lịch sử đã nhập.</p>';
}

/* ---------- Màn Lương hưu ---------- */
function penRow(act,ic,t,s,v,x){return '<button class="row" data-act="'+act+'"'+(x||'')+'><span class="row-ic">'+ic+'</span><span class="row-main"><span>'+t+'</span>'+(s?'<small>'+s+'</small>':'')+'</span>'+(v?'<b class="fcv">'+v+'</b>':'')+'<span class="chev">›</span></button>';}
/* Thanh các chặng: đi làm, tự lo, có lương hưu */
function penBar(P,c,C){
 var now=ymNow(),end=ymAdd(P.birth,C.end*12),st=P.stop<now?now:P.stop,t=Math.max(1,ymDiff(now,end)),a=Math.max(0,ymDiff(now,st)),s=c.amt>0?c.start:end,g=Math.max(0,ymDiff(st,s)-(c.amt>0?1:0)),r=Math.max(0,t-a-g),ag=function(ym){return Math.floor(ymDiff(P.birth,ym)/12);};
 var seg=function(n,cl){return n>0?'<i class="'+cl+'" style="flex:'+n+' 1 0"></i>':'';};
 return '<div class="penb">'+seg(a,'w')+seg(g,'g')+(c.amt>0?seg(r,'p'):'')+'</div><div class="penl">'+(a>0?'<span><i class="w"></i>Đi làm tới '+ag(P.stop)+' tuổi</span>':'')+(g>0?'<span><i class="g"></i>Tự lo '+penYm(g)+'</span>':'')+(c.amt>0?'<span><i class="p"></i>Lương hưu từ '+ymT(c.start)+'</span>':'')+'</div>';
}
/* Thu và chi mỗi tháng theo từng năm sau khi nghỉ: cột là tiền vào, đường là tiền chi */
function penChart(H){
 var Y=H.ys,n=Y.length;if(n<2)return '';var W=340,ht=190,pl=30,pr=6,pt=12,pb=20,mx=Y.reduce(function(m,z){return Math.max(m,z.out,z.w+z.pa+z.pb);},1)*1.06,bw=(W-pl-pr)/n,y=function(v){return pt+(mx-v)*(ht-pt-pb)/mx;},s='',st=mx/1e6,q=[1,2,5,10,20,50,100,200,500,1000].filter(function(x){return st/x<=5;})[0]||Math.ceil(st/5);
 for(var v=0;v<=st;v+=q)s+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+y(v*1e6).toFixed(1)+'" y2="'+y(v*1e6).toFixed(1)+'" stroke="var(--line)"/><text x="'+(pl-4)+'" y="'+(y(v*1e6)+3.5).toFixed(1)+'" font-size="10" text-anchor="end" fill="var(--ink2)">'+v+'</text>';
 Y.forEach(function(z,i){var b=0,x=pl+i*bw;[[z.w,'var(--c1)'],[z.pa,'var(--c3)'],[z.pb,'var(--c7)']].forEach(function(k){if(k[0]>0){s+='<rect x="'+(x+bw*0.1).toFixed(1)+'" width="'+(bw*0.8).toFixed(1)+'" y="'+y(b+k[0]).toFixed(1)+'" height="'+Math.max(0.5,y(b)-y(b+k[0])).toFixed(1)+'" fill="'+k[1]+'"/>';b+=k[0];}});});
 var p='';Y.forEach(function(z,i){p+=(i?' L':'M')+(pl+i*bw).toFixed(1)+' '+y(z.out).toFixed(1)+' L'+(pl+(i+1)*bw).toFixed(1)+' '+y(z.out).toFixed(1);});s+='<path d="'+p+'" fill="none" stroke="var(--surface)" stroke-width="4"/><path d="'+p+'" fill="none" stroke="var(--exp)" stroke-width="2"/>';
 [0,Math.floor((n-1)/2),n-1].forEach(function(i,k){s+='<text x="'+(k===0?pl:k===2?W-pr:pl+(i+.5)*bw).toFixed(1)+'" y="'+(ht-5)+'" font-size="11" text-anchor="'+['start','middle','end'][k]+'" fill="var(--ink2)">'+Y[i].y+'</text>';});
 var h=function(c,l){return '<span><i style="background:'+c+'"></i>'+l+'</span>';},N=H.N;
 return '<div class="card fcbox"><svg viewBox="0 0 '+W+' '+ht+'" class="lchart" role="img" aria-label="Tiền vào và tiền chi mỗi tháng sau khi nghỉ làm">'+s+'</svg><div class="lg fclg">'+(Y.some(function(z){return z.w>0;})?h('var(--c1)','Lương người còn đi làm'):'')+(N.cA.amt>0?h('var(--c3)','Lương hưu của anh'):'')+(N.cB&&N.cB.amt>0?h('var(--c7)','Lương hưu của '+penNm(N.B)):'')+h('var(--exp)','Tiền chi')+'</div><p class="hint dph">Triệu đồng mỗi tháng, giá hôm nay. Chỗ đường đỏ cao hơn cột là phần phải lấy từ tiền để dành.</p></div>';
}
function subPension(){
 var C=penSet(),hd=UI.penFrom?subHeader('Lương hưu','Dự báo','forecast'):subHeader('Lương hưu'),who=penWhoRows(C);
 if(!(budget().salary>0))return hd+'<p class="empty">Chưa đặt lương và ngân sách.<br>Vào Khác → Ngân sách kỳ lương để đặt trước.</p>';
 if(!C.ok)return hd+'<div class="notice col"><b>Nhập vài thông tin để tính lương hưu</b><span>Cần tháng sinh, tuổi định nghỉ làm và quá trình đóng bảo hiểm xã hội. Lương đóng là lương gross có đóng bảo hiểm, không phải lương thực nhận. Quá trình đóng xem trong ứng dụng VssID.</span></div>'+who+penNotes(C,null);
 var H=penHouse(0,C),L=penHouse(-1,C),U=penHouse(1,C),N=H.N,cs=[N.cA].concat(N.cB?[N.cB]:[]),sum=function(X){return X.N.cA.real+(X.N.cB?X.N.cB.real:0);},tot=sum(H),two=cs.length>1&&N.cA.amt>0&&N.cB.amt>0;
 var one=function(c,cl,ch,b){var P=c.P,q=' data-k="'+(b?'b':'a')+'"',nm=b?esc(P.name):'Anh';
  if(!(c.amt>0))return '<button class="kv" data-act="pen-how"'+q+'><span><b>'+nm+'</b><small>Tới lúc nghỉ đóng được '+penYm(c.n)+', còn thiếu '+penYm(c.miss)+' mới đủ 15 năm</small></span><b class="exp">Chưa có</b></button>'+penBar(P,c,C);
  return '<button class="kv" data-act="pen-how"'+q+'><span><b>'+nm+'</b><small>Nhận từ '+ymT(c.start)+' · đóng '+penYm(c.n)+' · hưởng '+fcPct(c.rate)+'</small><small>Khoảng '+penRange(cl.real,ch.real)+'</small></span><b>'+milT(c.real)+' <i class="go">›</i></b></button>'+penBar(P,c,C);};
 var have=penHave(C),lack=H.need-have.v,mo=H.mon,per=mo>0?Math.max(0,lack)/mo:0,gap=H.out-H.pen,rg=[Math.max(0,U.need-have.v),Math.max(0,L.need-have.v)];
 return hd+'<div class="card penh"><small>Lương hưu mỗi tháng'+(two?', cả hai người':'')+' (giá hôm nay)</small><b>'+(tot>0?milT(tot):'Chưa có')+'</b><p>'+(tot>0?'Khoảng '+penRange(sum(L),sum(U))+' · Ước tính':'Chưa đủ 15 năm đóng tới lúc nghỉ')+'</p>'+(C.i>0&&!two&&tot>0?'<p>Tính theo tiền năm '+N.cA.start.slice(0,4)+': '+milT(N.cA.amt)+'</p>':'')+'</div>'+
  (C.i>0?'':'<button class="notice" data-act="fc-infl">⚠️ <span>Chưa đặt mức giá cả tăng nên số tính ra chưa sát. Chạm để đặt.</span></button>')+
  '<div class="card penk penw">'+one(N.cA,L.N.cA,U.N.cA)+(N.cB?one(N.cB,L.N.cB,U.N.cB,1):'')+'</div>'+
  '<h2>Có đủ tiêu không</h2><div class="card penk">'+penKv(two?'Cả hai đều nhận lương hưu':tot>0?(cs.length>1?'Mọi người đã nghỉ, ':'Đã nghỉ và ')+(N.cA.amt>0?'anh':penNm(N.cB.P))+' nhận lương hưu':'Mọi người đã nghỉ làm','từ '+ymT(H.full))+penKv('Lương hưu đủ chi',H.okFrom?'từ '+ymT(H.okFrom):'Chưa lúc nào',H.okFrom?H.okTo?'Tới '+ymT(H.okTo)+' lại thiếu, vì lương hưu tăng chậm hơn giá cả hoặc có khoản chi thay đổi':'Đủ tới '+C.end+' tuổi':tot>0?'Phần thiếu lấy từ tiền để dành':'')+'<button class="kv" data-act="pen-spend"><span>Cả nhà chi mỗi tháng<small>Tính ở tháng '+ymT(H.full)+', giá hôm nay</small></span><b>'+milT(H.out)+' <i class="go">›</i></b></button><div class="kv"><span>Lương hưu lúc đó</span><b>'+milT(H.pen)+'</b></div><div class="kv fsum"><span>'+(gap>=5e4?'Mỗi tháng còn thiếu':'Mỗi tháng còn dư')+'</span><b class="'+(gap>=5e4?'exp':'inc')+'">'+milT(Math.abs(gap))+'</b></div></div>'+penChart(H)+
  '<h2>Tiền cần để dành</h2><div class="card penk"><button class="kv" data-act="pen-need"><span>Cần có khi '+(N.B&&N.first===N.B.stop&&N.first!==N.A.stop?penNm(N.B)+' nghỉ làm':'anh nghỉ làm')+'<small>Tháng '+ymT(N.first)+', đủ tiêu tới '+C.end+' tuổi. Khoảng '+penRange(U.need,L.need)+'</small></span><b>'+milT(H.need)+' <i class="go">›</i></b></button>'+
  '<button class="kv" data-act="pen-have"><span>Đã để dành<small>'+(C.acc.length+C.fund.length?'Chạm để đổi quỹ, tài khoản được tính'+(have.cut>=5e4?'. Đã bớt '+milT(have.cut)+' đang giữ cho quỹ khác':''):'Chưa chọn quỹ, tài khoản nào. Chạm để chọn')+'</small></span><b>'+milT(have.v)+' <i class="go">›</i></b></button>'+
  (lack<=1e5?'<div class="kv fsum"><span>Đã đủ</span><b class="inc">dư '+milT(Math.max(0,-lack))+'</b></div>':mo>0?'<div class="kv fsum"><span>Mỗi tháng cần để dành thêm<small>Trong '+penYm(mo)+' nữa. Khoảng '+penRange(rg[0]/mo,rg[1]/mo)+'</small></span><b>'+milT(per)+'</b></div>':'<div class="kv fsum"><span>Còn thiếu ngay lúc này</span><b class="exp">'+milT(lack)+'</b></div>')+'</div>'+
  '<div class="btnrow"><button class="btn primary" data-act="pen-fc">Xem Dự báo tới '+C.end+' tuổi</button></div>'+
  '<h2>Thông tin đã nhập <small class="muted">(chạm để sửa)</small></h2>'+who+
  '<h2>Mức giả định <small class="muted">(chạm để đổi)</small></h2><div class="card menu">'+penRow('pen-as','📈','Lương đóng từ nay tới lúc nghỉ','Mỗi năm tăng '+penRel(C.dw))+penRow('pen-as','💵','Lương hưu sau khi nhận','Mỗi năm tăng '+penRel(C.dp))+penRow('pen-sp','🛒','Chi khi nghỉ hưu',penAdjN(C,N)?'Đã chỉnh '+penAdjN(C,N)+' khoản. Chạm để xem hoặc chỉnh tiếp':C.spend>0?'Thiết yếu và Linh hoạt tự nhập '+mil(C.spend)+(C.med?', y tế '+mil(C.med):''):'Trọn Thiết yếu, nửa Linh hoạt'+(C.med?', y tế '+mil(C.med):', chưa có y tế tuổi già')+'. Chạm để bỏ hoặc bớt từng khoản')+penRow('fc-infl','🏷️','Giá cả tăng mỗi năm','Dùng chung với Dự báo',C.i>0?'+'+fcPct(Math.round(C.i*1e4)/100):'Chưa đặt')+penRow('pen-as','🎂','Tính tới tuổi',N.B?'Tới khi người nhỏ tuổi hơn được '+C.end+' tuổi':'',String(C.end))+'</div>'+penNotes(C,N);
}
function penWhoRows(C){
 var hist=function(P){return P.mode==='s'?(P.segs.length?P.segs.length+' giai đoạn, từ '+ymT(P.segs[0].f):'Chưa nhập'):P.hist?'Nhập nhanh: từ '+ymT(P.st)+', lúc đầu '+mil(P.w0)+(P.gap?', ngắt '+P.gap+' tháng':''):'Chưa nhập';},ic=function(P){return P.sex==='nu'?'👩':'👨';};
 var info=function(P){return P.info?(P.sex==='nu'?'Nữ':'Nam')+', sinh '+ymT(P.birth)+', nghỉ làm lúc '+P.age+' tuổi ('+ymT(P.stop)+')'+(P.w?'<br>Lương đóng hiện nay '+mil(P.w)+(P.w>PEN_CAP?', tính theo mức tối đa '+mil(PEN_CAP):''):''):'Chưa nhập đủ';};
 return '<div class="card menu">'+penRow('pen-info',ic(C.a),'Thông tin của anh',info(C.a),'',' data-k="a"')+penRow('pen-hist','📋','Quá trình đóng của anh',hist(C.a),'',' data-k="a"')+
  (C.b?penRow('pen-info',ic(C.b),'Thông tin của '+penNm(C.b),info(C.b)+(C.b.net?'<br>Lương thực nhận '+mil(C.b.net)+(C.b.inB?', đã nằm trong Ngân sách':', chưa nằm trong Ngân sách'):''),'',' data-k="b"')+penRow('pen-hist','📋','Quá trình đóng của '+penNm(C.b),hist(C.b),'',' data-k="b"'):penRow('pen-info','➕','Thêm vợ hoặc chồng','Chi tiêu là của cả nhà nên tính cả hai người mới sát','',' data-k="b"'))+'</div>';
}
function penNotes(C,N){
 var l=['Đây là số ước tính. Số chính thức do cơ quan bảo hiểm xã hội tính khi làm hồ sơ. Các mức giả định không phải quy định của Nhà nước.','Lương hưu bằng tỷ lệ hưởng nhân với bình quân lương đóng của cả quá trình, lương các năm trước được nhân hệ số trượt giá. Cần đóng ít nhất 15 năm. Hưởng tối đa 75% khi nam đóng 35 năm, nữ đóng 30 năm.','Người làm việc bình thường nghỉ sớm vẫn phải chờ đủ tuổi: nam 62 tuổi từ năm 2028, nữ 60 tuổi từ năm 2035, trước đó thấp hơn theo lộ trình.','Bảng hệ số trượt giá là của năm '+PEN_HSY+' (Công văn 340/BHXH-CSXH). Các năm sau app ước tính theo mức giá cả tăng.','Lương đóng tối đa hiện là '+mil(PEN_CAP)+' mỗi tháng (20 lần lương cơ sở), các năm trước thấp hơn. Có tính mức tối đa từng thời kỳ từ năm 2007; từ nay về sau coi như tăng theo giá cả.','Chỉ tính cho người hưởng lương doanh nghiệp. Chưa tính lương theo hệ số nhà nước, bảo hiểm xã hội tự nguyện, nghỉ sớm do suy giảm sức khỏe hay rút một lần.'];
 return '<details class="fold"><summary>Cách tính và những gì chưa tính</summary><div class="card prose">'+l.map(function(x){return '<p>'+x+'</p>';}).join('')+'</div></details>';
}
function penModal(h){var el=document.createElement('div');el.className='modal pull est';el.innerHTML='<div class="modal-box">'+h+'<div class="modal-actions pin-act"><span class="sp"></span><button class="btn primary" data-m="cancel">Đóng</button></div></div>';$('#layers').appendChild(el);el.addEventListener('click',function(e){if(e.target===el||e.target.closest('[data-m="cancel"]'))el.remove();});return el;}
function penKv(l,v,sm,c){return '<div class="kv'+(c||'')+'"><span>'+l+(sm?'<small>'+sm+'</small>':'')+'</span><b>'+v+'</b></div>';}
function penHow(k){
 var C=penSet(),N=penPlan(0,C),c=N&&(k==='b'?N.cB:N.cA);if(!c)return;var P=c.P,Y=Number(c.start.slice(0,4)),h=c.h,g=function(v){return grp(Math.round(v));},cf=function(x){return x.toFixed(2).replace('.',',');},of=k==='b'?'của '+penNm(P):'của anh',sum=0;
 var tb=Object.keys(h.Y).map(function(y){var z=h.Y[y],q=penCoef(Number(y),Y,C.i),n=Math.round(z.n*10)/10;sum+=z.s*q;return '<tr><td>'+y+(Number(y)>PEN_HSY?'*':'')+'</td><td>'+String(n).replace('.',',')+'</td><td>'+g(z.n?z.s/z.n:0)+'</td><td>'+cf(q)+'</td></tr>';}).join('');
 var ho=c.n>=180?'<h2>Bước 1: số năm đóng</h2><div class="card">'+penKv('Đã đóng tới nay',penYm(h.past))+penKv('Đóng tiếp tới '+ymT(P.stop),penYm(h.n-h.past))+penKv('= Tổng',penYm(h.n),h.n%12?'Tháng lẻ được tính thành '+String(penYears(h.n)).replace('.',',')+' năm':'',' fsum')+'</div>'+
  '<h2>Bước 2: tỷ lệ hưởng</h2><div class="card">'+penKv('= Tỷ lệ',fcPct(c.rate),P.sex==='nu'?'Nữ: 15 năm được 45%, mỗi năm thêm 2%, tối đa 75%':'Nam: 15 năm được 40%, mỗi năm thêm 1%; từ 20 năm được 45%, mỗi năm thêm 2%, tối đa 75%',' fsum')+'</div>'+
  '<h2>Bước 3: bình quân lương đóng</h2><div class="card">'+penKv('Tổng lương đóng đã nhân hệ số',milT(sum))+penKv('Chia cho số tháng',h.n)+penKv('= Bình quân',g(c.avg),'Tiền năm '+Y,' fsum')+'<details class="kvd"><summary class="kv"><span><span class="ar"></span>Xem từng năm</span></summary><table class="pent"><tr><th>Năm</th><th>Tháng</th><th>Lương đóng</th><th>Hệ số</th></tr>'+tb+'</table>'+(h.cut?'<p class="hint">Lương cao hơn mức tối đa thì đã tính bằng mức tối đa của từng thời kỳ: 20 lần lương cơ sở lúc đó.</p>':'')+'<p class="hint">* Năm chưa tới: lương đóng và hệ số là ước tính.'+(Y>PEN_HSY?' Hệ số các năm trước cũng được đưa lên theo giá cả tới năm '+(Y-1)+'.':'')+'</p></details></div>'+
  '<h2>Bước 4: lương hưu</h2><div class="card">'+penKv('Bình quân × '+fcPct(c.rate),g(c.calc),'Tiền năm '+Y)+(c.min?penKv('Nâng lên mức thấp nhất',g(c.amt),'Đã đóng trước 7/2025 và đủ 20 năm'):'')+(c.gr>1.0005?penKv('Chia cho mức giá cả đã tăng',cf(c.gr)+' lần','Từ nay tới '+ymT(c.start)):'')+penKv('= Theo giá hôm nay',g(c.real),'',' fsum')+'</div>'+
  (c.lump>0?'<h2>Nhận thêm một lần khi nghỉ</h2><div class="card">'+penKv('Vì đóng hơn '+(P.sex==='nu'?30:35)+' năm',milT(c.lump/c.gr),String(c.ext).replace('.',',')+' lần mức bình quân, theo giá hôm nay')+'</div>':''):
  '<div class="card">'+penKv('Đã đóng tới nay',penYm(h.past))+penKv('Đóng tiếp tới '+ymT(P.stop),penYm(h.n-h.past))+penKv('= Tổng',penYm(h.n),'Cần đủ 15 năm mới có lương hưu',' fsum')+penKv('Còn thiếu',penYm(c.miss))+'</div><p class="hint">Có thể làm thêm cho đủ, hoặc đóng tiếp bảo hiểm xã hội tự nguyện. App chưa tính phần tự nguyện.</p>';
 penModal('<h3>Lương hưu '+of+'</h3><p>Đủ tuổi vào '+ymT(P.reach)+', '+(P.stop>P.reach?'làm tới '+ymT(P.stop)+' nên ':'')+'nhận từ '+ymT(c.start)+'.</p>'+ho);
}
function penSpendHow(){
 var C=penSet(),H=penHouse(0,C);if(!H)return;var b=budget(),k=function(l,v,s,c){return penKv(l,grp(Math.round(v)),s,c);},cut=b.need+b.flex-H.cap.need-H.cap.flex;
 penModal('<h3>Cả nhà chi mỗi tháng</h3><p>Khi mọi người đã nghỉ làm, theo giá hôm nay.</p><div class="card">'+(C.spend>0?k('Thiết yếu và Linh hoạt',C.spend,'Mức anh tự nhập'):k('Thiết yếu',H.sp.need-C.med,penGrpOn(C,H.cap,'need')?'Mức anh đã chỉnh':'Trọn mức ngân sách')+k('Linh hoạt',H.sp.flex,penGrpOn(C,H.cap,'flex')?'Mức anh đã chỉnh':'Một nửa của '+mil(H.cap.flex)))+k('Y tế tuổi già',C.med,C.med?'':'Chưa nhập')+k('Khoản lặp lại, tính đều mỗi tháng',H.rep,'Khoản chi lớn, khoản định kỳ trả từ quỹ, phần chưa biết trước của quỹ')+k('= Cộng',H.out,'',' fsum')+'</div>'+(!C.spend&&Math.abs(cut)>=1e3?'<p class="hint">Đã tính '+mil(Math.abs(cut))+(cut>0?' giảm đi':' tăng thêm')+' theo các khoản chi sẽ thay đổi đã khai ở Dự báo.</p>':'')+(C.spend>0?'':'<p class="hint">Các khoản sẽ hết trước lúc nghỉ, như học phí của con, cần khai ở Dự báo, mục Khoản chi sẽ thay đổi, thì app mới bỏ ra.</p>')+'<button class="btn" data-act="pen-sp">Chỉnh từng khoản</button>'+(H.loan>0?'<p class="hint">Lúc bắt đầu nghỉ vẫn còn khoản vay chưa trả xong, phải trả thêm '+milT(H.loan)+'. Phần này đã tính vào Tiền cần để dành.</p>':''));
}
function penNeedHow(){
 var C=penSet(),H=penHouse(0,C);if(!H)return;var s={w:0,pa:0,pb:0,out:0},N=H.N;H.ys.forEach(function(z){['w','pa','pb','out'].forEach(function(q){s[q]+=z[q]*z.n;});});var n=H.ys.reduce(function(t,z){return t+z.n;},0),lp=(N.cA.lump/N.cA.gr||0)+(N.cB?N.cB.lump/N.cB.gr||0:0),k=function(l,v,m,c){return Math.abs(v)<5e4&&!c?'':penKv(l,(v<0?'−':'')+milT(Math.abs(v)),m,c);};
 var one=s.w+s.pa+s.pb+lp-s.out-H.left;
 penModal('<h3>Tiền cần có lúc nghỉ</h3><p>Cộng từng tháng của cả nhà từ '+ymT(H.from)+' tới '+ymT(N.end)+', theo giá hôm nay.</p><div class="card">'+k('Tiền chi '+penYm(n),-s.out,'Gồm cả khoản vay còn phải trả')+k('Khoản chi lớn một lần',-one)+k('Lương người còn đi làm',s.w)+k('Lương hưu của anh',s.pa)+(N.cB?k('Lương hưu của '+penNm(N.B),s.pb):'')+k('Nhận một lần khi nghỉ hưu',lp)+k(H.left<0?'= Thiếu':'= Dư',Math.abs(H.left),'',' fsum')+(H.need+H.left>1e5?k('Cần có lúc nghỉ',H.need,'Có đoạn thiếu nhiều hơn mức cuối cùng, nên phải có đủ cho đoạn đó',' fsum'):'')+'</div><p class="hint">Coi như tiền để dành chỉ tăng kịp giá cả, không tính lời thêm. Trước khi cả hai cùng nghỉ thì vẫn chi như ngân sách hiện nay.</p>');
}

/* ---- Nhập liệu ---- */
function penSave(p){var f=S.settings.forecast||{};return fcSave({pen:Object.assign({},f.pen||{},p)});}
function penInfoForm(k){
 var C=penSet(),P=k==='b'?C.b:C.a,b=k==='b',nw=b&&!P;P=P||{name:'Vợ',sex:'nu',by:'',bm:0,age:'',w:0,net:0,inB:true};
 var fl=[{key:'sex',label:'Nam hay nữ',type:'select',value:P.sex,options:[['','Chọn'],['nam','Nam'],['nu','Nữ']]},{key:'bm',label:'Tháng sinh',type:'select',value:String(P.bm||''),options:[['','Chọn']].concat(FCM.map(function(i){return [String(i),'Tháng '+i];}))},{key:'by',label:'Năm sinh',type:'number',value:P.by||''},{key:'age',label:'Tuổi dự định nghỉ làm',type:'number',value:P.age||''},{key:'w',label:'Lương đóng bảo hiểm hiện nay (gross), mỗi tháng',type:'money',value:P.w}];
 if(b){fl.unshift({key:'name',label:'Tên gọi',value:P.name});fl.push({key:'net',label:'Lương thực nhận mỗi tháng (để 0 nếu không đi làm)',type:'money',value:P.net},{key:'inB',label:'Lương này đã nằm trong lương ở Ngân sách',type:'check',value:P.inB});}
 openForm({title:b?nw?'Thêm vợ hoặc chồng':'Thông tin của '+penNm(P):'Thông tin của anh',text:'Làm tới hết tháng sinh nhật của tuổi đã nhập. Lương đóng: lương gross trong hợp đồng, chỉ tính lương và các khoản phụ cấp có đóng bảo hiểm, không tính thưởng, tiền ăn, xăng xe, điện thoại. Cao hơn mức tối đa '+mil(PEN_CAP)+' thì cứ nhập đủ, app tự tính theo mức tối đa của từng năm. Không còn đóng thì để 0.'+(b?' Lương thực nhận chưa nằm trong Ngân sách thì app chỉ cộng từ lúc người đầu tiên nghỉ làm.':''),focus:false,fields:fl,
  onDelete:b&&!nw?function(){return confirmBox('Bỏ '+penNm(P)+' khỏi phần lương hưu?','Quá trình đóng đã nhập cũng bị xóa.','Bỏ').then(function(y){if(!y)return false;return penSave({b:null});});}:null,deleteLabel:'Bỏ',
  onSave:function(v){var y=parseYMD(todayStr()).getFullYear();if(!v.sex)return toast('Chọn nam hay nữ',true),false;if(!v.bm)return toast('Chọn tháng sinh',true),false;if(!(v.by>=1930&&v.by<=y-15&&v.by%1===0))return toast('Nhập năm sinh đủ 4 số',true),false;if(!(v.age>=30&&v.age<=80&&v.age%1===0))return toast('Nhập tuổi nghỉ làm từ 30 đến 80',true),false;if(!b&&ymAdd(v.by+'-'+pad(Number(v.bm)),v.age*12)<ymNow())return toast('Tháng nghỉ làm đã qua, cần từ tháng này trở đi',true),false;
   var q=Object.assign(penRaw(k),{sex:v.sex,bm:Number(v.bm),w:v.w});if(b){Object.assign(q,{name:v.name||'Vợ',by:v.by,age:v.age,net:v.net,inB:v.inB});return penSave({b:q});}
   return fcSave({birthY:v.by,retireAge:v.age,pen:Object.assign({},(S.settings.forecast||{}).pen||{},{a:q})});}});
}
function penP(){var C=penSet();return UI.penWho==='b'?C.b:C.a;}
function subPenHist(){
 var P=penP(),k=UI.penWho==='b'?'b':'a',hd=subHeader('Quá trình đóng','Lương hưu','pension');if(!P)return hd+'<p class="empty">Chưa nhập thông tin.</p>';
 var m=function(v,l){return '<button data-act="pen-mode" data-v="'+v+'" class="'+(P.mode===v?'on':'')+'" aria-pressed="'+(P.mode===v)+'">'+l+'</button>';},body;
 if(P.mode==='q')body='<p class="hint">Chưa có đủ số liệu thì nhập nhanh, app coi như lương đóng tăng đều từ lúc đầu tới nay, tháng nào cao hơn mức tối đa thì tính bằng mức tối đa. Kết quả sẽ kém sát hơn.</p><div class="card menu">'+penRow('pen-quick','📅','Bắt đầu đóng',P.st?'':'Chưa nhập',P.st?ymT(P.st):'')+penRow('pen-quick','💵','Lương đóng lúc đầu',P.w0?'':'Chưa nhập',P.w0?mil(P.w0):'')+penRow('pen-quick','⏸️','Số tháng bị ngắt, không đóng','',String(P.gap))+penRow('pen-info','💼','Lương đóng hiện nay',P.w?'':'Chưa nhập',P.w?mil(P.w):'',' data-k="'+k+'"')+'</div><div class="card menu">'+penRow('pen-paste','📋','Dán nhiều giai đoạn','Có đủ số liệu trong VssID thì dán cả quá trình đóng một lần')+'</div>';
 else{var g=[],n=0;P.segs.forEach(function(s,i){var e=s.t||ymNow();n+=Math.max(0,ymDiff(s.f,e)+1);g.push(penRow('pen-seg','',ymT(s.f)+' – '+(s.t?ymT(s.t):'nay'),penYm(Math.max(0,ymDiff(s.f,e)+1))+(s.w>=penCapAt(e)&&s.w>penCapAt(s.f)?', mức tối đa từng thời kỳ':s.w>penCapAt(s.f)?', có tháng tính theo mức tối đa':''),s.w>=penCapAt(e)&&s.w>penCapAt(s.f)?'Tối đa':mil(s.w),' data-n="'+i+'"'));});
  body='<p class="hint">Nhập theo mục quá trình tham gia trong VssID. Mỗi lần đổi lương đóng là một dòng. Tháng không đóng thì bỏ trống giữa hai dòng.</p><div class="card menu pens">'+g.join('')+penRow('pen-seg','➕','Thêm giai đoạn',P.segs.length?'Tổng đã nhập '+penYm(n):'Bắt đầu từ lần đóng đầu tiên','',' data-n="-1"')+penRow('pen-paste','📋','Dán nhiều giai đoạn','Dán cả quá trình đóng một lần')+'</div>'+(P.w>0?'':'<p class="hint">Lương đóng hiện nay đang để 0, nên app coi như từ nay không đóng tiếp.</p>');}
 return hd+'<h2>'+(k==='b'?esc(P.name):'Của anh')+'</h2><div class="seg fcspan">'+m('q','Nhập nhanh')+m('s','Từng giai đoạn')+'</div>'+body;
}
function penQuickForm(){
 var P=penP(),k=UI.penWho==='b'?'b':'a';if(!P)return;
 openForm({title:'Nhập nhanh',text:'Nhập lương gross có đóng bảo hiểm lúc mới đi làm. App tự tính theo mức tối đa của từng năm.',focus:false,fields:penYmF('s','Bắt đầu đóng',P.st).concat([{key:'w0',label:'Lương đóng lúc đầu, mỗi tháng',type:'money',value:P.w0},{key:'gap',label:'Số tháng bị ngắt, không đóng',type:'number',value:P.gap||0}]),
  onSave:function(v){var st=v.sm&&v.sy?v.sy+'-'+pad(Number(v.sm)):'';if(!ymOk(st)||st>ymNow()||v.sy<1960||(P.info&&ymDiff(P.birth,st)<180))return toast('Tháng bắt đầu chưa đúng',true),false;if(!(v.w0>0))return toast('Nhập lương đóng lúc đầu',true),false;if(!(v.gap>=0&&v.gap<=ymDiff(st,ymNow())))return toast('Số tháng ngắt nhiều hơn cả quá trình đóng',true),false;
   var q=Object.assign(penRaw(k),{mode:'q',st:st,w0:v.w0,gap:Math.round(v.gap)}),p={};p[k]=q;return penSave(p);}});
}
function penSegForm(i){
 var P=penP(),k=UI.penWho==='b'?'b':'a';if(!P)return;var s=P.segs[i]||null,z=P.segs[P.segs.length-1],f0=s?s.f:z&&z.t?ymAdd(z.t,1):'';
 openForm({title:s?'Sửa giai đoạn':'Thêm giai đoạn',text:'Đang đóng thì để trống tháng kết thúc. Lương cao hơn mức tối đa lúc đó thì app tự tính theo mức tối đa.',focus:false,fields:penYmF('f','Từ',f0).concat(penYmF('t','Đến',s?s.t:'','Tới nay'),[{key:'w',label:'Lương đóng mỗi tháng',type:'money',value:s?s.w:0}]),
  onDelete:s?function(){var l=P.segs.slice(),p={};l.splice(i,1);p[k]=Object.assign(penRaw(k),{mode:'s',segs:l});return penSave(p);}:null,
  onSave:function(v){var f=v.fm&&v.fy?v.fy+'-'+pad(Number(v.fm)):'',t=v.tm&&v.ty?v.ty+'-'+pad(Number(v.tm)):'',now=ymNow();if(!ymOk(f)||f>now||v.fy<1960)return toast('Tháng bắt đầu chưa đúng',true),false;if(!!v.tm!==!!v.ty||(t&&(!ymOk(t)||t<f||t>now)))return toast('Tháng kết thúc chưa đúng',true),false;if(!(v.w>0))return toast('Nhập lương đóng',true),false;
   var l=P.segs.filter(function(x,j){return j!==i;}),e=t||now;if(l.some(function(x){return x.f<=e&&(x.t||now)>=f;}))return toast('Trùng tháng với một giai đoạn khác',true),false;l.push({f:f,t:t,w:v.w});l.sort(function(a,b){return a.f<b.f?-1:1;});var p={};p[k]=Object.assign(penRaw(k),{mode:'s',segs:l});return penSave(p);}});
}
function penPasteForm(){
 var P=penP(),k=UI.penWho==='b'?'b':'a';if(!P)return;var has=P.segs.length>0;
 openForm({title:'Dán nhiều giai đoạn',text:'Mỗi giai đoạn một dòng, ví dụ:<br>01/2015 - 06/2016: 8.000.000<br>07/2016 - 12/2020: tối đa<br>01/2021 - nay: 12.000.000<br>Ghi "tối đa" khi lương cao hơn mức tối đa lúc đó.',focus:false,fields:[{key:'x',label:'Quá trình đóng',type:'textarea',value:''}].concat(has?[{key:'del',label:'Thay cho '+P.segs.length+' giai đoạn đang có',type:'check',value:true}]:[]),
  onSave:function(v){var q=penParse(v.x);if(q.bad)return toast(q.bad,true),false;var l=has&&!v.del?P.segs.concat(q.l):q.l;l.sort(function(a,b){return a.f<b.f?-1:a.f>b.f?1:0;});var o=penOver(l);if(o)return toast(o,true),false;
   var p={};p[k]=Object.assign(penRaw(k),{mode:'s',segs:l});return penSave(p).then(function(){toast('Đã thêm '+q.l.length+' giai đoạn');});}});
}
function penAsForm(){
 var C=penSet(),o=function(a,b){var l=[];for(var i=b;i>=a;i--)l.push([String(i),i?(i>0?'Nhanh hơn':'Chậm hơn')+' giá cả '+Math.abs(i)+' điểm %':'Bằng giá cả']);return l;};
 openForm({title:'Mức giả định',text:'Số ở giữa dùng các mức này. Khoảng thấp và cao là bớt hoặc thêm 1 điểm % ở cả hai mức.',focus:false,fields:[{key:'dw',label:'Lương đóng từ nay tới lúc nghỉ, mỗi năm tăng',type:'select',value:String(C.dw),options:o(-3,5)},{key:'dp',label:'Lương hưu sau khi nhận, mỗi năm tăng',type:'select',value:String(C.dp),options:o(-3,1)},{key:'end',label:'Tính tới tuổi',type:'number',value:C.end}],
  onSave:function(v){if(!(v.end>=65&&v.end<=110&&v.end%1===0))return toast('Nhập tuổi từ 65 đến 110',true),false;return penSave({dw:Number(v.dw),dp:Number(v.dp),end:v.end});}});
}
/* ---- 2.47: Chi khi nghỉ hưu ---- */
/* Các dòng chỉnh được. k: khóa trong pen.adj; v: mức gốc; o: ghi chú mức gốc; e: mấy năm một lần (khoản chi lớn); u: tên ô số tiền */
function penAdjRows(C,N){
 var B=[],Q=[],M=[],full=ymAdd(N.last,1),cap,evT=function(r){var m=recMonths(r);return m===1?'mỗi tháng':m===12?'mỗi năm':m%12?m+' tháng một lần':m/12+' năm một lần';};
 fcSettings().bigs.forEach(function(c){if(!c.every&&penBigMon(c,0)<=N.last)return;B.push({k:'b:'+c.id,ic:fcBigIc(c.name),t:c.name,v:c.amount,e:c.every,c:c,o:mil(c.amount)+', '+(c.every?fcBigEvery(c.every).toLowerCase():'một lần vào '+ymT(penBigMon(c,0))),u:c.every?'Số tiền mỗi lần, giá hôm nay':'Số tiền, giá hôm nay'});});
 liveFunds().forEach(function(f){if(f.kind==='emergency')return;
  recList().forEach(function(r){if(r.fundId===f.id&&!r.paused&&r.kind==='expense'&&r.amount>0&&recFund(r))Q.push({k:'r:'+r.id,ic:'🔁',t:r.name,v:r.amount,f:f.name,o:mil(r.amount)+' '+evT(r),u:'Số tiền mỗi lần, giá hôm nay'});});
  var u=fundUnk(f);if(u)Q.push({k:'u:'+f.id,ic:'🎁',t:'Chưa biết trước',v:u,f:f.name,o:mil(u)+' mỗi tháng',u:'Số tiền mỗi tháng, giá hôm nay'});
  if(f.perCycle>0&&!(penFundBase(f,null).o>0))Q.push({k:'p:'+f.id,ic:'🫙',t:'Tiền nạp mỗi tháng',v:f.perCycle,f:f.name,o:mil(f.perCycle)+', quỹ chưa khai khoản lặp lại nào',u:'Số tiền nạp mỗi tháng',per:1});});
 cap=penCap(full);var I=[],mo='Số tiền mỗi tháng, giá hôm nay';
 if(!(C.spend>0))[['need','🛒','Thiết yếu',cap.need,'trọn mức ngân sách'],['flex','🎈','Linh hoạt',cap.flex*0.5,'một nửa của '+mil(cap.flex)]].forEach(function(z){
  var g=z[0],P=penGrp(C,g,cap),x={k:g,ic:z[1],t:z[2],v:z[3],o:z[4],u:mo,P:P,L:[]};M.push(x);
  P.l.forEach(function(y){if(!(y.v>=500)&&!C.adj[y.k])return;var c=y.id?catById(y.id):null;x.L.push({k:y.k,ic:c?catIcon(y.id):'🧺',t:c?(c.parentId?c.name:catPath(y.id)):'Phần chưa chia',v:y.v,b:y.b,o:mil(y.v)+(g==='flex'?', một nửa của '+mil(y.b):''),u:mo,sh:1,w:!c?'phần của nhóm chưa chia cho hạng mục nào':y.plan?'mức ở Ngân sách':'mức thường chi'});});
  x.L.sort(function(p,q){return (p.k.charAt(0)==='l')-(q.k.charAt(0)==='l')||q.v-p.v;});if(!C.adj[g])I=I.concat(x.L);});
 return {B:B,Q:Q,M:M,all:B.concat(Q,M,I)};
}
function penGrpOn(C,cap,g){return !!C.adj[g]||penGrp(C,g,cap).n>0;}
function penAdjN(C,N){return penAdjRows(C,N).all.filter(function(x){return C.adj[x.k];}).length;}
function penWho0(N){return N.B&&N.netB>0?'cả nhà':'anh';}
function subPenSpend(){
 var C=penSet(),from=UI.penSpFrom==='forecast',hd=from?subHeader('Chi khi nghỉ hưu','Dự báo','forecast'):subHeader('Chi khi nghỉ hưu','Lương hưu','pension'),H=C.ok&&budget().salary>0?penHouse(0,C):null;
 if(!H)return hd+'<p class="empty">Cần khai phần Lương hưu trước.</p><div class="btnrow"><button class="btn primary" data-act="fc-retire">Mở Lương hưu</button></div>';
 var N=H.N,R=penAdjRows(C,N),n=penAdjN(C,N),O=penHouse(0,Object.assign({},C,{adj:{}})),S0=ymAdd(N.last,1),df=O.need-H.need,ch=function(a,b){a=milT(a);b=milT(b);return a===b?b:a+' → '+b;};
 var row=function(x){var a=C.adj[x.k],off=a&&a.m==='off',num=a&&!off,e=num&&x.e&&a.e&&a.e!==x.e?a.e:0,old=(x.f?esc(x.f)+', ':'')+(a?'đang là ':'')+x.o;
  return penRow('pen-adj',x.ic,off?'<s class="muted">'+esc(x.t)+'</s>':esc(x.t),old.replace(/^./,function(q){return q.toUpperCase();}),off?'Bỏ':num?mil(a.a)+(e?'<small class="penev">'+fcBigEvery(e).toLowerCase()+'</small>':''):x.sh?mil(x.v):'Giữ',' data-k="'+esc(x.k)+'"');};
 var box=function(t,l){return l?'<h2>'+t+'</h2><div class="card menu">'+l+'</div>':'';};
 return hd+'<p class="hint keep pensp">'+(S0<=ymNow()?'Đang áp dụng, từ tháng ':'Áp dụng từ tháng ')+ymT(S0)+', khi '+penWho0(N)+' đã nghỉ làm. Trước đó vẫn chi như cũ. Tiền theo giá hôm nay.</p>'+
  '<div class="card penk">'+penKv('Chi mỗi tháng',ch(O.out,H.out),'Khoản lâu lâu mới chi được chia đều ra từng tháng')+penKv('Tiền cần để dành',ch(O.need,H.need))+(n?Math.abs(df)>=5e4?'<div class="kv fsum"><span>'+(df>0?'Giảm được':'Tăng thêm')+'</span><b class="'+(df>0?'inc':'exp')+'">'+milT(Math.abs(df))+'</b></div>':'':'')+'</div>'+
  (n?'':'<p class="hint">Chưa chỉnh khoản nào. Chạm vào một khoản để bỏ hoặc đổi số tiền.</p>')+
  box('Khoản chi lớn',R.B.map(row).join(''))+box('Các quỹ',R.Q.map(row).join(''))+
  box('Chi hằng tháng',(C.spend>0?penRow('pen-spend-f','🛒','Thiết yếu và Linh hoạt','Tổng anh tự nhập',mil(C.spend))+penRow('pen-split','✂️','Chia thành hai dòng để chỉnh riêng','Tổng vẫn giữ nguyên'):R.M.map(function(x){var a=C.adj[x.k],n=x.P.n;return penRow('pen-grp',x.ic,x.t,a?(a.m==='off'?'Bỏ cả nhóm, mức gốc ':'Một tổng anh tự nhập, mức gốc ')+mil(x.v):n?'Đã chỉnh '+n+' hạng mục, mức gốc '+mil(x.v):x.o.replace(/^./,function(q){return q.toUpperCase();}),a&&a.m==='off'?'Bỏ':mil(x.P.t),' data-k="'+x.k+'"');}).join(''))+penRow('pen-med','💊','Y tế tuổi già','Cộng thêm khi đã nghỉ',C.med?mil(C.med):'Chưa có'))+
  (n?'<div class="btnrow"><button class="btn" data-act="pen-reset">Trả tất cả về như cũ</button></div>':'')+
  (R.Q.length?'<p class="hint keep">Bỏ hoặc bớt khoản của một quỹ thì từ lúc đó tiền nạp vào quỹ cũng bớt theo. Tiền còn dư trong quỹ để yên.</p>':'');
}
/* Từng hạng mục trong Thiết yếu hoặc Linh hoạt */
function subPenGrp(){
 var C=penSet(),g=UI.penG==='flex'?'flex':'need',nm=g==='flex'?'Linh hoạt':'Thiết yếu',hd=subHeader(nm+' khi nghỉ hưu','Quay lại','penspend'),H=C.ok&&budget().salary>0&&!(C.spend>0)?penHouse(0,C):null;
 if(!H)return hd+'<p class="empty">'+(C.spend>0?'Anh đang nhập một tổng cho cả Thiết yếu và Linh hoạt. Chia thành hai dòng ở màn trước rồi mới chỉnh từng hạng mục được.':'Cần khai phần Lương hưu trước.')+'</p>';
 var N=H.N,x=penAdjRows(C,N).M.filter(function(q){return q.k===g;})[0],tot=C.adj[g],S0=ymAdd(N.last,1),A0=Object.assign({},C.adj),P=x.P;delete A0[g];Object.keys(A0).forEach(function(k){if(k==='l:'+g||P.l.some(function(y){return y.k===k;}))delete A0[k];});
 var z=penCap(''),tr=[];if(!tot)fcSettings().changes.forEach(function(c){if(c.ym>S0)return;var v0=z[g];fcCut(z,c);var d=v0-z[g];if(d>=1&&!(c.cat&&P.l.some(function(y){return y.id===c.cat&&y.v>0;})))tr.push(esc(c.name)+' '+mil(d));}); /* gồm cả phần tràn từ nhóm kia sang */
 var O=penHouse(0,Object.assign({},C,{adj:A0})),ch=function(a,b,f){a=f(a);b=f(b);return a===b?b:a+' → '+b;};
 var row=function(y){var a=C.adj[y.k],off=a&&a.m==='off';return penRow('pen-adj',y.ic,off?'<s class="muted">'+esc(y.t)+'</s>':esc(y.t),(a?'Mức gốc '+y.o:(g==='flex'?'Một nửa của '+mil(y.b)+', ':'')+y.w).replace(/^./,function(q){return q.toUpperCase();}),off?'Bỏ':mil(a?a.a:y.v),' data-k="'+esc(y.k)+'"');};
 return hd+'<p class="hint keep pensp">'+(S0<=ymNow()?'Đang áp dụng, từ tháng ':'Áp dụng từ tháng ')+ymT(S0)+'. Tiền mỗi tháng, theo giá hôm nay.'+(g==='flex'?' App tự lấy một nửa mức hiện nay; nhập số khác thì dùng đúng số đó.':'')+'</p>'+
  '<div class="card penk">'+penKv(nm+' mỗi tháng',ch(x.v,P.t,milT))+penKv('Tiền cần để dành',ch(O.need,H.need,milT))+'</div>'+
  (tot?'<div class="card menu">'+penRow('pen-adj',x.ic,'Tổng cho cả nhóm','Mức gốc '+mil(x.v),tot.m==='off'?'Bỏ':mil(tot.a),' data-k="'+g+'"')+'</div><p class="hint keep">Đang dùng một tổng cho cả nhóm nên các hạng mục không tính riêng.'+(P.n?' Mức anh đã chỉnh cho '+P.n+' hạng mục vẫn còn, khi chuyển lại sẽ dùng tiếp.':'')+'</p><div class="btnrow"><button class="btn" data-act="pen-grp-it" data-k="'+g+'">Chỉnh từng hạng mục</button></div>'
  :(x.L.length?'<h2>Hạng mục</h2><div class="card menu">'+x.L.map(row).join('')+'</div>':'<p class="empty">Nhóm này chưa có mức nào ở Ngân sách.</p>')+(P.q<1?'<p class="hint keep">Các hạng mục cộng lại nhiều hơn mức của nhóm, nên app bớt đều từng hạng mục cho vừa.</p>':'')+
   '<h2>Cách khác</h2><div class="card menu">'+penRow('pen-adj','✏️','Nhập một tổng cho cả nhóm','Khi không cần chỉnh từng hạng mục','',' data-k="'+g+'"')+'</div>')+(tr.length?'<p class="hint keep">Mức của nhóm đã bớt sẵn các khoản khai ở Dự báo: '+tr.join(', ')+'. Hạng mục có khoản này thì đừng bớt thêm lần nữa.</p>':'')+((tot&&tot.m==='num'||!tot&&P.l.some(function(y){var a=C.adj[y.k];return a&&a.m==='num';}))&&fcSettings().changes.length?'<p class="hint keep">Số anh tự nhập được dùng nguyên. App không trừ thêm các khoản chi sẽ thay đổi đã khai ở Dự báo.</p>':'');
}
function penAdjSet(k,x){var C=penSet(),o=Object.assign({},C.adj);if(x)o[k]=x;else delete o[k];return penSave({adj:o});}
function penAdjForm(k){
 var C=penSet(),N=penPlan(0,C);if(!N)return;var x=penAdjRows(C,N).all.filter(function(q){return q.k===k;})[0];if(!x)return toast('Khoản này không còn nữa',true);
 var a=C.adj[k],S0=ymAdd(N.last,1),m0=a?a.m:'',ev=[1,2,3,4,5,7,10],e0=a&&a.e||x.e;[x.e,e0].forEach(function(e){if(e&&ev.indexOf(e)<0)ev.push(e);});ev.sort(function(p,q){return p-q;});
 openForm({title:esc(x.t)+' khi nghỉ hưu',text:(x.u.indexOf('mỗi tháng, giá')>0&&x.sh?'Mức gốc ':'Đang là ')+esc(x.o)+(x.f?', '+esc(x.f):'')+'. Chỉ đổi từ tháng '+ymT(S0)+'.'+(x.per?' Đây là tiền để vào quỹ, không tính là tiền chi.':''),focus:false,
  fields:[{key:'m',label:'Cách chỉnh',type:'select',value:m0,options:[['','Giữ'],['off','Bỏ'],['num','Số khác']]},{key:'a',label:x.u,type:'money',value:Math.round(a&&a.m==='num'?a.a:x.v)}].concat(x.e?[{key:'e',label:'Bao lâu một lần',type:'select',value:String(e0),options:ev.map(function(n){return [String(n),fcBigEvery(n)];})}]:[]),
  onSave:function(v){if(!v.m)return penAdjSet(k,null);if(v.m==='off')return penAdjSet(k,{m:'off'});if(!(v.a>0))return toast('Nhập số tiền, hoặc chọn Bỏ',true),false;var e=x.e?Number(v.e)||x.e:0;if(v.a===Math.round(x.v)&&e===(x.e||0))return penAdjSet(k,null);return penAdjSet(k,e&&e!==x.e?{m:'num',a:v.a,e:e}:{m:'num',a:v.a});}});
 /* Đổi ô chọn thành ba nút, chỉ hiện ô số tiền khi chọn Số khác, và báo lần tới là khi nào */
 var el=$('#layers').lastElementChild,sel=el.querySelector('[name="m"]'),seg=document.createElement('div'),h=document.createElement('p'),pr=['a','e'].map(function(n){return el.querySelector('[name="'+n+'"]');}).filter(Boolean);
 seg.className='seg penadj';seg.innerHTML=[['','Giữ'],['off','Bỏ'],['num','Số khác']].map(function(o){return '<button type="button" data-v="'+o[0]+'">'+o[1]+'</button>';}).join('');sel.previousElementSibling.hidden=true;sel.hidden=true;sel.before(seg);h.className='hint';pr[pr.length-1].after(h);
 var draw=function(){var m=sel.value,on=m==='num';$$('button',seg).forEach(function(b){var y=b.getAttribute('data-v')===m;b.className=y?'on':'';b.setAttribute('aria-pressed',y);});pr.forEach(function(i){i.hidden=i.previousElementSibling.hidden=!on;});h.textContent=m!=='off'&&x.e?penAdjNext(x.c,on?{m:'num',a:1,e:Number(pr[1].value)}:null,C):'';h.hidden=!h.textContent;};
 seg.addEventListener('click',function(e){var b=e.target.closest('button');if(b){sel.value=b.getAttribute('data-v');draw();}});if(pr[1])pr[1].addEventListener('change',draw);draw();
}
function penAdjNext(c,a,C){
 var A=Object.assign({},C.adj);if(a)A['b:'+c.id]=a;else delete A['b:'+c.id];var N=penPlan(0,Object.assign({},C,{adj:A})),p='',q='',n=0;
 for(;n<200&&!q;n++){var m=penBigMon(c,n);if(!penBigOn(c,n,N))continue;if(m<=N.last)p=m;else q=m;}
 return q?(p?'Lần cuối trước khi nghỉ là '+ymT(p)+', lần tới là '+ymT(q)+'.':'Lần đầu là '+ymT(q)+'.'):'';
}
function penMedForm(){var C=penSet();openForm({title:'Y tế tuổi già',text:'Cộng thêm mỗi tháng khi đã nghỉ, theo giá hôm nay. Để 0 là không tính.',focus:false,fields:[{key:'m',label:'Số tiền mỗi tháng',type:'money',value:C.med}],onSave:function(v){return penSave({med:v.m});}});}
/* Từ một tổng tự nhập sang hai dòng: chia theo tỷ trọng Thiết yếu, Linh hoạt đang dùng, tổng không đổi */
function penSplit(){var C=penSet(),H=C.spend>0?penHouse(0,C):null;if(!H)return;var f=Math.round(H.sp.flex/1e3)*1e3,o=Object.assign({},C.adj);f=Math.min(f,C.spend);o.need={m:'num',a:C.spend-f};o.flex={m:'num',a:f};return penSave({spend:0,adj:o}).then(function(){toast('Đã chia thành hai dòng');});}
function penSpendForm(){
 var C=penSet(),H=penHouse(0,Object.assign({},C,{spend:0,med:0})),a=H?H.sp.need+H.sp.flex:0;
 openForm({title:'Chi tiêu sau khi nghỉ',text:'Theo giá hôm nay, mỗi tháng của cả nhà.',focus:false,fields:[{key:'s',label:'Thiết yếu và Linh hoạt (để 0 thì app tính '+mil(a)+')',type:'money',value:C.spend},{key:'m',label:'Thêm cho y tế tuổi già',type:'money',value:C.med}],onSave:function(v){return penSave({spend:v.s,med:v.m});}});
}
function penHavePick(){
 var C=penSet(),bal=balances(),on={},el=document.createElement('div');el.className='modal pull';C.acc.forEach(function(i){on['a:'+i]=1;});C.fund.forEach(function(i){on['f:'+i]=1;});
 var row=function(id,t,v,s){return '<button class="row" data-p="'+esc(id)+'" aria-pressed="false"><span class="row-ic"></span><span class="row-main"><span>'+t+'</span>'+(s?'<small>'+s+'</small>':'')+'</span><b class="fcv">'+milT(Math.max(0,v))+'</b></button>';};
 el.innerHTML='<div class="modal-box"><h3>Tiền để dành cho tuổi già</h3><p>Chọn phần anh định giữ tới lúc nghỉ. Tiền trong quỹ nằm sẵn trong tài khoản, nên app không cộng hai lần, và bớt phần đang giữ cho quỹ không chọn.</p><h2>Quỹ</h2><div class="card">'+liveFunds().map(function(f){return row('f:'+f.id,esc(f.name),fundBalance(f),f.kind==='emergency'?'Thường nên giữ riêng':'');}).join('')+'</div><h2>Tài khoản, tài sản</h2><div class="card">'+S.accounts.filter(function(a){return !a.archived&&(LIQUID[a.type]||a.type==='asset');}).map(function(a){return row('a:'+a.id,esc(a.name),bal[a.id]||0);}).join('')+'</div><div class="modal-actions pin-act"><span class="sp"></span><button class="btn ghost" data-m="cancel">Hủy</button><button class="btn primary" data-m="ok">Lưu</button></div></div>';
 var draw=function(){$$('[data-p]',el).forEach(function(x){var y=!!on[x.getAttribute('data-p')];x.setAttribute('aria-pressed',y);x.firstChild.textContent=y?'☑':'☐';});};draw();$('#layers').appendChild(el);
 el.addEventListener('click',function(e){var b=e.target.closest('[data-p]');if(b){var i=b.getAttribute('data-p');if(on[i])delete on[i];else on[i]=1;return draw();}if(e.target===el||e.target.closest('[data-m="cancel"]'))return el.remove();
  if(e.target.closest('[data-m="ok"]')){var g=function(p){return Object.keys(on).filter(function(x){return x.indexOf(p)===0;}).map(function(x){return x.slice(2);});};penSave({acc:g('a:'),fund:g('f:')}).then(function(){el.remove();toast('Đã lưu');},function(){toast('Không lưu được',true);});}});
}

/* ---------- Dự báo dòng tiền ---------- */
/* Khoảng xem đang dùng: khi mở từ Kế hoạch trả nợ thì tạm xem ít nhất 12 kỳ, tính cả khoản trả trước dự kiến của màn đó, để hai màn ra cùng số. Đổi nút khoảng xem là bỏ tạm */
function fcOpt(o){var v=UI.fcVia;return v?Object.assign({span:v.span,pre:v.pre},o):o;}
function subForecast(){
 var b=budget();if(!(b.salary>0))return subHeader('Dự báo dòng tiền')+'<p class="empty">Chưa đặt lương và ngân sách.<br>Vào Khác → Ngân sách kỳ lương để đặt trước.</p>';
 var F0=forecast(fcOpt()),fs=F0.fs,long=F0.n>=60,real=long&&fs.inflPct>0&&!UI.fcNom&&!UI.fcVia;var F=real?fcReal(F0):F0;var R0=forecast(fcOpt({real:1}));F.hist=R0.act;F.alt=R0.act?R0.pts.map(function(r){return r.cash/(real?r.gr:1);}):null;F.long=long;F.raw=F0.pts;F.gp=F.raw.map(function(q,i){return fcGaps(F.raw,i);});F.plV=planLine(F,F0,real);F.plan=plansOf().hide?null:F.plV;FCV={F:F,ev:fcEvents(F)};var via=UI.fcVia,say=fcSay(F0,F,real);
 if(!(UI.fcI>=0))UI.fcI=0;if(UI.fcI>F.n)UI.fcI=F.n;
 var sp=function(v,l){return '<button data-act="fc-span" data-v="'+v+'" class="'+(fs.span===v?'on':'')+'" aria-pressed="'+(fs.span===v)+'">'+l+'</button>';};
 return (via?subHeader('Dự báo dòng tiền','Trả nợ','debtplan'):UI.fcPen?subHeader('Dự báo dòng tiền','Lương hưu','pension'):subHeader('Dự báo dòng tiền'))+
  '<div class="seg fcspan">'+sp('6','6 kỳ')+sp('12','1 năm')+sp('24','2 năm')+sp('60','5 năm')+sp('120','10 năm')+sp('retire','Tới hưu')+(F0.PN?sp('life','Tới '+F0.PN.C.end):'')+'</div>'+
  fcDue(F0)+
  (long?(fs.inflPct>0?'<div class="seg mini fcunit"><button data-act="fc-unit" data-v="0" class="'+(real?'on':'')+'" aria-pressed="'+real+'">Giá hôm nay</button><button data-act="fc-unit" data-v="1" class="'+(real?'':'on')+'" aria-pressed="'+!real+'">Tiền năm đó</button></div>':'<button class="notice" data-act="fc-infl">⚠️ <span>Chưa tính giá cả tăng nên số ở xa cao hơn thực tế. Chạm để đặt mức tăng.</span></button>'):'')+
  (via&&via.pre.length?'<div class="notice"><span>Đang tính cả khoản trả trước dự kiến ở Kế hoạch trả nợ: '+via.pre.slice(0,2).map(function(q){return mil(q.amt)+' cho '+esc(accName(q.id));}).join(', ')+(via.pre.length>2?' và '+(via.pre.length-2)+' lần sau':'')+'.</span></div>':'')+
  '<div class="card fcbox" id="fc-top">'+fcChart(F,FCV.ev)+'<div class="lg fclg"><span><i style="background:var(--inc)"></i>Tiền trong tài khoản</span>'+(fcHasU(F)?'<span><i style="height:0;width:16px;border-radius:0;background:none;border-top:2px dotted var(--inc)"></i>Còn dư thật, đã trừ hết nợ thẻ</span>':'')+(fcHasO(F)?'<button class="pltg on fcsp" data-act="fc-split" aria-pressed="'+!!UI.fcSplit+'">'+(UI.fcSplit?'<i style="background:var(--c2)"></i>Quỹ khẩn cấp <i style="background:var(--c5)"></i>Các quỹ khác cộng lại<b>Gộp</b>':'<i style="background:var(--c2)"></i>Tổng các quỹ<b>Tách ra</b>')+'</button>':'<span><i style="background:var(--c2)"></i>Quỹ khẩn cấp</span>')+(F.alt?'<span><i style="background:var(--ink3)"></i>Tiền trong tài khoản nếu chi như các kỳ gần đây</span>':'')+(F.plV?'<button class="pltg'+(F.plan?' on':'')+'" data-act="pl-line" aria-pressed="'+!!F.plan+'"><i></i>'+esc(planTitle(planBase()))+'<b>'+(F.plan?'Ẩn':'Hiện')+'</b></button>':'')+'</div>'+(function(t){return t?'<div class="fcsay">'+t+'</div>':'';})(fcHut(F0,real,F))+fcGapSay(F)+'</div>'+planBar()+
  '<div id="fc-read">'+fcRead(F,UI.fcI)+'</div>'+
  '<h2 id="fc-road">Các mốc sắp tới</h2><p class="hint dpt">Chạm một mốc để xem kỳ lương đó ở trên.</p>'+fcRoad(FCV.ev)+(say?'<h2>Nhận xét</h2><div class="card fcbox">'+say+'</div>':'')+
  '<h2>Tiền dư đi theo thứ tự</h2>'+fcSteps(F)+
  '<h2>Giả định <small class="muted">(chạm để đổi)</small></h2>'+fcAssume(F)+
  '<h2>Từng kỳ lương <small class="muted">(số bên phải: tài sản ròng'+(real?', giá hôm nay':'')+')</small></h2>'+fcRows(F)+
  '<details class="fold"><summary>Cách tính chi tiết</summary>'+fcNotes(F)+'</details>';
}
var FCV=null;
/* Câu tóm tắt dưới biểu đồ: kỳ nào có quỹ không đủ tiền */
function fcGapSay(F){
 var l=[];F.gp.forEach(function(g,i){if(g.length)l.push(i);});
 if(!l.length)return !F.raw.some(function(q){return q.ret&&q.sh>=1e5;})&&F.raw.some(function(q){return (q.dues||[]).length||(q.bigs||[]).some(function(x){return x.fn;});})?'<div class="fcsay"><p>Các quỹ và tiền dư đủ cho mọi khoản đã khai trong thời gian đang xem.</p></div>':'';
 return '<div class="fcsay fcgs"><p><i>!</i><b class="exp">Có '+l.length+' kỳ quỹ không đủ tiền</b>, chạm để xem:</p><div>'+l.slice(0,6).map(function(i){return '<button data-act="fc-gapgo" data-v="'+i+'">'+(i?fmtMY(F.pts[i].date):'Kỳ này')+'</button>';}).join('')+(l.length>6?'<span>và '+(l.length-6)+' kỳ sau đó</span>':'')+'</div><p class="muted">Đường quỹ trên biểu đồ là các quỹ cộng lại, nên vẫn có thể trên 0 dù một quỹ bị thiếu.</p></div>';
}
/* Khung đỏ trong kỳ đang xem */
function fcGapBox(F,i){
 var q=F.raw[i],g=F.real&&i?q.gr:1,l=F.gp[i];if(!l.length)return '';var tight=fcTight(q);
 return '<div class="fcgap">'+l.map(function(x,j){return '<button data-act="fc-gap" data-n="'+j+'"><i>!</i><span><b>'+esc(x.fn)+' thiếu '+mil(x.v/g)+'</b><small>'+gapNeed(x,g)+'</small><small>'+gapThen(x,tight)+'</small></span><em>Cách xử lý ›</em></button>';}).join('')+'</div>';
}
/* Các cách xử lý một quỹ thiếu. Kỳ lương tới ngay thì không gợi ý tăng mức nạp, vì phải tăng cả cục cho một lần chi. Tăng mức nạp và lùi ngày đều chạy thử lại dự báo, đủ tiền thật mới gợi ý. App không tự chuyển tiền giữa các quỹ */
function gapWays(i,x){
 var R0=FCV.F.raw,f=fundById(x.fid),em=emergencyFund(),out=[],n=Math.max(12,i+1),run=function(o,m){return forecast(fcOpt(Object.assign({n:m||n},o))).pts;},all=function(R,m,own){var t=0;for(var k=0;k<R.length&&k<=m;k++)fcGaps(R,k).forEach(function(y){if((y.fid===x.fid)===own)t+=y.v;});return t;},sh=function(R,m){var t=0;R.slice(0,m+1).forEach(function(q){t+=(q.nd||0)+(q.fromE||0);});return t;},gap=function(R,k){return fcGaps(R,k).filter(function(y){return y.fid===x.fid;})[0];};
 if(!f)return out;var bg={};fcSettings().bigs.forEach(function(c){bg[c.id]=c;});
 if(i>1){var B=run({}),y0=f.perCycle||0,y=y0,v=x.v,ok=false;for(var t=0;t<6;t++){y+=Math.ceil(v/i/5e4)*5e4;var pr={};pr[f.id]=y;var R=run({per:pr}),z=gap(R,i);if(!z){ok=sh(R,i)<=sh(B,i)+5e4&&all(R,i,false)<=all(B,i,false)+5e4;break;}v=Math.max(5e4,z.v);}
  if(ok)out.push({k:'per',t:'Tăng mức nạp lên '+grp(y)+' mỗi kỳ',s:'Đang đặt '+grp(y0)+'. Nạp từ kỳ lương tới thì vừa đủ, các khoản khác vẫn đủ tiền.',b:[{b:'Sửa mức nạp',v:y}]});}
 var N=i+14,b2=null,own=0,oth=0,tips=[],bs=[];
 x.l.forEach(function(o){
  var N7=penPlan(0),ak=o.rid?'r:'+o.rid:'b:'+o.id;if(i&&N7&&N7.C.adj[ak]&&R0[i].date.slice(0,7)>N7.last){bs.push({b:'Sửa '+esc(o.n)+' khi nghỉ hưu',adj:ak});return;}
  if(o.rid){bs.push({b:'Sửa '+esc(o.n),rid:o.rid});return;}var c=bg[o.id];if(!c)return;bs.push({b:'Sửa '+esc(o.n),id:c.id,past:!i});
  var p=[],cut=Math.floor((o.a-x.v)/(i?R0[i].gr:1)/1e5)*1e5,d0=c.date||clampDay(Number(c.ym.slice(0,4)),Number(c.ym.slice(5,7)),budget().payDay),first=!R0.slice(0,i).some(function(q){return q.bigs.some(function(y){return y.id===c.id;});});
  if(cut>=c.amount*0.2)p.push('giảm còn '+mil(cut));
  if(first&&i>0){if(!b2){b2=run({},N);own=all(b2,N,true);oth=all(b2,N,false);}
   for(var m=1;m<=12&&!(c.every===1&&m>=12);m++){var d=addMonths(d0,m),st={ym:c.date?bigYm(d):d.slice(0,7)};if(c.date)st.date=d;var Q=run({big:{id:c.id,set:st}},N),k=0;while(k<Q.length&&!Q[k].bigs.concat(Q[k].wait).some(function(y){return y.id===c.id;}))k++;if(k>=Q.length)break;
    if(!gap(Q,i)&&!gap(Q,k)&&all(Q,N,true)<=own-x.v*0.9&&all(Q,N,false)<=oth+5e4){p.push('lùi tới '+(c.date?fmtD(d):'kỳ lương '+fmtMY(d)));break;}}}
  if(p.length)tips.push(esc(o.n)+': '+p.join(' hoặc '));});
 if(bs.length)out.push({k:'item',t:'Giảm tổng cộng '+mil(x.v/(FCV.F.real&&i?R0[i].gr:1))+' hoặc lùi ngày',s:tips.length?(tips.length>1?'Chỉ cần làm một trong các cách này là quỹ đủ:':'Làm cách này là quỹ đủ:')+'<br>'+tips.join('<br>'):x.l.length>1?'Phải sửa nhiều khoản mới đủ, sửa một khoản chưa đủ.':x.l[0].rid?'Lúc đó quỹ chỉ có '+mil(x.have)+'.':'Lùi trong 12 tháng tới vẫn chưa đủ.',b:bs});
 var mu=x.l.filter(function(o){return o.z>=5e4&&(o.must||bg[o.id]&&!bg[o.id].flex);}),a=Math.ceil(Math.min(x.v,mu.reduce(function(s,o){return s+o.z;},0))/1e3)*1e3;
 if(em&&a>=5e4){var now=i<=1,E=now?fundBalance(em):R0[i].E;if(E>=a)out.push({k:'em',t:'Chuyển '+mil(a)+' từ '+esc(em.name),s:(now?'Quỹ này đang có '+mil(E):'Lúc đó quỹ này có khoảng '+mil(E))+', chuyển xong còn '+mil(E-a)+'. Chỉ nên dùng cho khoản bắt buộc như học phí.'+(now?'':' Gần tới ngày mà vẫn thiếu thì hãy chuyển.'),v:a,b:now?[{b:'Chuyển quỹ',v:a}]:[]});}
 return out;
}
function gapOpen(j){
 if(!FCV)return;var F=FCV.F,i=UI.fcI||0,x=F.gp[i]&&F.gp[i][j];if(!x)return;var g=F.real&&i?F.raw[i].gr:1,tight=fcTight(F.raw[i]),W=gapWays(i,x),el=document.createElement('div');el.className='modal pull est gapm';
 el.innerHTML='<div class="modal-box"><h3>'+esc(x.fn)+' thiếu '+mil(x.v/g)+'</h3><p>'+(i?'Kỳ lương '+fmtD(F.pts[i].date):'Từ nay tới ngày lương')+'. '+gapNeed(x,g)+' Nếu để vậy: '+gapThen(x,tight).replace(/^./,function(q){return q.toLowerCase();})+'</p>'+(W.length?'':'<p>Chưa có cách nào đủ bù phần thiếu này.</p>')+'<div class="card"'+(W.length?'':' hidden')+'>'+W.map(function(w,n){return '<div class="gapw"><b>'+w.t+'</b><small>'+w.s+'</small>'+(w.b.length?'<div class="gapb">'+w.b.map(function(q,m){return '<button class="btn sm" data-g="'+n+'.'+m+'">'+q.b+'</button>';}).join('')+'</div>':'')+'</div>';}).join('')+'</div><div class="modal-actions pin-act"><button class="btn" data-g="fund">Mở quỹ</button><span class="sp"></span><button class="btn primary" data-m="cancel">Đóng</button></div></div>';
 $('#layers').appendChild(el);
 el.addEventListener('click',function(e){var b=e.target.closest('[data-g]');if(!b){if(e.target===el||e.target.closest('[data-m="cancel"]'))el.remove();return;}
  el.remove();var f=fundById(x.fid),v=b.getAttribute('data-g');if(v==='fund')return fundFromFc(x.fid);var p=v.split('.'),w=W[Number(p[0])],o=w&&w.b[Number(p[1])];if(!f||!o)return;
  if(w.k==='per')fundPerForm(f,o.v);else if(w.k==='em')fundXferForm(emergencyFund(),o.v,f.id);else if(o.adj)penAdjForm(o.adj);else if(o.rid)recForm(recList().filter(function(y){return y.id===o.rid;})[0]);else{var c=fcSettings().bigs.filter(function(y){return y.id===o.id;})[0];if(c&&o.past&&(c.date?c.date<=todayStr():true))fcBigAsk(o.id);else fcBigForm(o.id);}});
}
function fundFromFc(id){UI.fundFrom=window.scrollY;UI.fundId=id;UI.sub='fund';render();window.scrollTo(0,0);} /* từ khung Kỳ lương ở Dự báo: nút quay lại về đúng kỳ, đúng chỗ đang xem */
/* Lương hụt đều nhiều kỳ: câu cảnh báo ngay dưới biểu đồ */
function fcHut(F0,real,F){return fcHut0(F0,real,F)+penFcSay(F0);}
/* 2.39: xem quá tháng nghỉ làm: tiền đang có và các quỹ đủ tới khi nào */
function penFcSay(F0){
 var N=F0.PN,n=F0.ms.neg;if(!N||F0.end.slice(0,7)<=N.first||(n&&!n.ret))return '';var go=UI.fcPen?'':'<br><button class="btn sm" data-act="fc-retire" style="margin-top:6px">Xem cần để dành bao nhiêu</button>';
 return '<p>'+(n?'<b class="exp">Sau khi nghỉ làm, tiền và các quỹ dùng được tới '+fmtMY(n.date)+'</b>, lúc anh '+Math.floor(ymDiff(N.A.birth,n.date.slice(0,7))/12)+' tuổi. Từ đó tiền vào không đủ chi.'+go:'Sau khi nghỉ làm, tiền và các quỹ vẫn đủ chi trong thời gian đang xem.')+'</p>';
}
function fcHut0(F0,real,F){if(F0.hut){var h=F0.hut;return '<p>'+('<b class="exp">Từ kỳ lương '+fmtMY(h.date)+', '+(h.i+h.n>=F0.n?'kỳ nào cũng':h.n+' kỳ liền')+' hụt khoảng '+milT(h.amt)+'</b>'+(real?' (giá hôm nay)':'')+': lương không đủ ngân sách và trả nợ vay. '+(h.outD?(h.out>0?'Tiền dư và quỹ bù được '+h.out+' kỳ, tới '+fmtMY(h.outD)+' thì phần thiếu thành nợ thẻ.':'Không còn tiền dư hay quỹ để bù, phần thiếu thành nợ thẻ ngay.'):'Tiền dư và quỹ đủ bù trong thời gian đang xem.')+' Cần giảm chi hoặc tăng thu, quỹ không bù mãi được.')+'</p>';}
 var l=fcLow(F);return l.length?'<p>'+l.slice(0,3).map(function(y){return '<b class="cam">'+esc(y.fn)+' sẽ thiếu '+milT(y.v)+' '+(y.i?'ở kỳ '+fmtMY(F.pts[y.i].date):'trước ngày lương tới')+(y.u>=y.v-1e5?' vì':', một phần vì')+' nạp không đủ</b>: từ nay tới đó chỉ nạp được '+milT(y.w-y.u)+' trong '+milT(y.w)+' đang đặt.';}).join('<br>')+' Cần giảm chi, hoặc giảm bớt hay lùi khoản phải trả.</p>':'';}
/* Câu ngắn dưới biểu đồ: nếu lương không tăng, và những gì chưa tính */
function fcSay(F0,F,real){var L=[],i=F.n-1;
 var u=F.hist,bz=F0.b.need+F0.b.flex;
 if(u){var al=F.alt.slice(1),za=F.rows[i].cash,zb=al[i],sm=u.TY+u.LH-bz,ng=-1;al.some(function(v,k){if(v<=-1e5){ng=k;return true;}return false;});L.push('Đường xanh tính theo ngân sách <b>'+milT(bz)+'</b> mỗi kỳ. Thực tế '+u.n+' kỳ gần nhất thường chi khoảng <b>'+milT(u.TY+u.LH)+'</b> (mức ở giữa)'+(u.rareOn&&u.rare>0?' (gồm '+milT(u.rare)+' khoản không thường xuyên)':'')+', '+(Math.abs(sm)<1e5?'bằng ngân sách.':(sm>0?'cao hơn':'thấp hơn')+' '+milT(Math.abs(sm))+'. Nếu vẫn chi như vậy (đường xám) thì '+(ng>=0&&ng<i?'thiếu tiền từ kỳ lương '+fmtMY(F.rows[ng].date)+(zb<0?', ':', về sau hồi lại, '):'')+'tới kỳ lương '+fmtMY(F.rows[i].date)+' '+(zb<0?'<b class="exp">thiếu '+milT(-zb)+'</b>':'còn <b>'+milT(zb)+'</b>')+(Math.abs(za)<1e5||Math.abs(zb-za)<1e5?'.':', '+(zb>za?'hơn':'kém')+' đường xanh '+milT(Math.abs(zb-za))+'.')));}
 if(u&&u.rare>0&&!u.rareOn)L.push('Đường xám <b>chưa gồm khoản không thường xuyên</b>, trung bình <b>'+milT(u.rare)+'</b> mỗi kỳ. Bật ở mục Mức chi thật mỗi kỳ để tính vào.');
 if(!u)L.push('Đang tính theo ngân sách. Đủ 3 kỳ lương đã xong thì có thêm đường xám theo mức chi thật.');
var val=function(G){var z=G.rows[i];return z.cash/(real?z.gr:1);};
 if(F0.raises.length){var a=val(F0),z=val(forecast(fcOpt({noRaise:1})));L.push('Nếu từ nay lương không tăng, cuối kỳ '+(z<0?'<b class="exp">thiếu '+milT(-z)+'</b>':'trong tài khoản còn <b>'+milT(z)+'</b>')+', ít hơn '+milT(a-z)+' (các giả định khác giữ nguyên).');}
 var bt=F.big0.tot+F.rows.reduce(function(s,r){return s+r.bigs.reduce(function(q,x){return q+(x.unk?0:x.amt);},0);},0);if(bt>0)L.push('Đã trừ các khoản chi lớn đã khai, tổng <b>'+milT(bt)+'</b> trong thời gian đang xem.');
 if(F.long)L.push('Đây là số ước tính nếu giữ mức sống như hiện nay, chưa tính các khoản phát sinh chưa khai, chưa tính lãi tiết kiệm.'+(F.PN?F.end.slice(0,7)>F.PN.first?' Sau khi nghỉ làm, app coi phần thiếu là phải có tiền để dành bù vào, không tính lãi thẻ. Tiền trong tài khoản ở đây để yên không sinh lời nên mất giá dần, còn màn Lương hưu coi tiền để dành tăng kịp giá cả. Vàng và tài sản khác không nằm trong đường này.':'':F.fs.span==='retire'?' Chưa tính lương hưu và chi tiêu sau khi nghỉ. Muốn tính thì khai ở mục Nghỉ hưu, lương hưu bên dưới.':''));
 return L.length?'<div class="fcsay">'+L.map(function(x){return '<p>'+x+'</p>';}).join('')+'</div>':'';}
/* Khoản đã tới ngày: vẫn tính trong dự báo cho tới khi ngân sách được sửa */
function fcDue(F){return F.due.map(function(x){if(x.k==='big')return '<button class="notice" data-act="fc-bigdue" data-id="'+esc(x.c.id)+'">🔔 <span><b>'+esc(x.c.name)+': tới kỳ chi '+mil(x.c.amount)+'</b><br>'+(x.c.date?'Ngày '+fmtD(x.c.date):'Từ kỳ lương '+ymText(x.c.ym))+', chưa xác nhận nên dự báo vẫn đang trừ khoản này. Chạm để trả lời.</span></button>';return '<button class="notice" data-act="fc-due" data-id="'+(x.k==='raise'?'raise':esc(x.c.id))+'">🔔 <span><b>'+(x.k==='raise'?'Tới ngày tăng lương':esc(x.c.name)+': tới ngày đổi mức')+'</b><br>'+(x.k==='raise'?mil(x.from)+' → '+mil(x.to):mil(x.c.before)+' → '+mil(x.c.after)+' mỗi kỳ')+', từ '+fmtMY(x.date)+'. Chạm để cập nhật ngân sách.</span></button>';}).join('');}
function fcDueAsk(id){
 var F=forecast(),x=F.due.filter(function(d){return d.k==='raise'?id==='raise':d.k==='chg'&&d.c.id===id;})[0];if(!x)return render();
 var b=budget(),R=x.k==='raise',o=R?null:fcCut({need:b.need,flex:b.flex},x.c),ln=[];
 if(R)ln.push(['Lương mỗi kỳ',b.salary,x.to]);else{if(o.need!==b.need)ln.push(['Thiết yếu',b.need,o.need]);if(o.flex!==b.flex)ln.push(['Linh hoạt',b.flex,o.flex]);}
 var c=R?null:x.c,cat=c&&c.cat?catById(c.cat):null,gk=cat&&catAttr(cat).need==='LH'?(catAttr(cat).group||'khac'):'',g1=gk?Math.max(0,(b.groups[gk]||0)-(c.before-c.after)):0;
 if(gk&&g1!==(b.groups[gk]||0))ln.push(['Trần: '+(GROUP_LABEL[gk]||'Còn lại'),b.groups[gk]||0,g1]);if(cat&&b.items[c.cat]!==c.after&&(b.items[c.cat]||c.after))ln.push(['Mức riêng: '+catPath(c.cat),b.items[c.cat]||0,c.after]);
 var el=document.createElement('div');el.className='modal pull';
 el.innerHTML='<div class="modal-box"><h3>'+(R?'Tới ngày tăng lương':esc(c.name)+': tới ngày đổi mức')+'</h3><p>Ngân sách sẽ đổi thành:</p><div class="card">'+ln.map(function(l){return '<div class="kv"><span>'+esc(l[0])+'</span><b>'+grp(l[1])+' → '+grp(l[2])+'</b></div>';}).join('')+'</div><button class="btn primary fcwide" data-m="fix">Sửa ngân sách như trên</button><button class="btn fcwide" data-m="done">Ngân sách đã sửa rồi</button><button class="btn fcwide" data-m="move">Chưa đổi, dời ngày hoặc sửa số</button><div class="modal-actions"><span class="sp"></span><button class="btn ghost" data-m="cancel">Để sau</button></div></div>';
 $('#layers').appendChild(el);
 el.addEventListener('click',function(e){var bt=e.target.closest('[data-m]');if(!bt){if(e.target===el)el.remove();return;}var m=bt.getAttribute('data-m');
  if(m==='cancel')return el.remove();if(m==='move'){el.remove();return R?fcRaiseForm():fcChgForm(c.id);}if(el._busy)return;el._busy=true;
  var old=S.settings.forecast,pw=old&&old.pen,wb=R&&m==='fix'&&b.salary>0&&pw&&pw.b&&pw.b.net>0&&pw.b.inB!==false,nf=Object.assign({},old,R?Object.assign({raiseYm:x.next},wb?{pen:Object.assign({},pw,{b:Object.assign({},pw.b,{net:Math.round(pw.b.net*x.to/b.salary)})})}:{}) /* 2.44: phần lương người kia nằm trong ngân sách tăng cùng tỷ lệ */:{changes:fcSettings().changes.filter(function(q){return q.id!==c.id;}),shifts:(old&&Array.isArray(old.shifts)?old.shifts:[]).concat([{ym:c.ym,before:c.before,after:c.after,cat:c.cat||''}]).slice(-20)});
  setSetting('forecast',nf).then(function(){if(m!=='fix')return;
   var nb=JSON.parse(JSON.stringify(S.settings.budget||DEFAULT_BUDGET));if(R)nb.salary=x.to;else{nb.need=o.need;nb.flex=o.flex;if(gk){nb.groups=gFold(nb.groups);nb.groups[gk]=g1;}if(cat){nb.items=Object.assign({},nb.items||{});if(c.after>0)nb.items[c.cat]=c.after;else delete nb.items[c.cat];}}
   return setSetting('budget',nb).catch(function(er){return setSetting('forecast',old).then(function(){throw er;});}); /* ghi ngân sách hỏng: mở lại khoản này để khỏi mất */
  }).then(function(){el.remove();toast(m==='fix'?'Đã sửa ngân sách':'Đã khép lại');render();},function(er){el._busy=false;toast(er&&er.message||String(er),true);});});
}
/* Khoản chi lớn đã tới kỳ: xác nhận xong thì chuyển sang lần sau */
function fcBigAsk(id){
 var c=fcSettings().bigs.filter(function(q){return q.id===id;})[0];if(!c)return render();var nx0=bigNext(c),f=c.fundId?recFund(c):null;
 var nx=nx0?'Lần sau: '+(nx0.date?fmtD(nx0.date):'kỳ lương '+ymText(nx0.ym))+'.':'Khoản này chỉ chi một lần nên sẽ được gỡ khỏi dự báo.';
 var el=document.createElement('div');el.className='modal pull';
 el.innerHTML='<div class="modal-box"><h3>'+esc(c.name)+': tới kỳ chi</h3><p>Dự kiến '+grp(c.amount)+', '+(c.date?'ngày '+fmtD(c.date):'kỳ lương '+ymText(c.ym))+'. '+nx+'</p><p><b>Chỉ bấm "Đã chi" khi đã ghi giao dịch</b>'+(f?' và chọn trả từ '+esc(f.name):'')+'. Nút này không tự ghi giao dịch.</p><button class="btn primary fcwide" data-m="done">Đã chi, đã ghi giao dịch</button><button class="btn fcwide" data-m="skip">Bỏ qua lần này</button><button class="btn fcwide" data-m="move">Chưa chi, dời ngày hoặc sửa số</button><div class="modal-actions"><span class="sp"></span><button class="btn ghost" data-m="cancel">Để sau</button></div></div>';
 $('#layers').appendChild(el);
 el.addEventListener('click',function(e){var bt=e.target.closest('[data-m]');if(!bt){if(e.target===el)el.remove();return;}var m=bt.getAttribute('data-m');
  if(m==='cancel')return el.remove();if(m==='move'){el.remove();return fcBigForm(c.id);}if(el._busy)return;el._busy=true;
  var l=fcSettings().bigs;l=nx0?l.map(function(q){return q.id===c.id?Object.assign({},q,nx0):q;}):l.filter(function(q){return q.id!==c.id;});
  fcSave({bigs:l}).then(function(){el.remove();toast(nx0?'Đã chuyển sang '+(nx0.date?fmtD(nx0.date):ymText(nx0.ym)):'Đã gỡ khỏi dự báo');},function(er){el._busy=false;toast(er&&er.message||String(er),true);});});
}
function fcRoad(ev){return '<div class="card fcroad">'+ev.map(function(e,j){var tg=e.d?'button':'div';return '<'+tg+(e.d?' data-act="fc-ev" data-n="'+j+'"':'')+' class="fcm'+(e.d?'':' off')+(e.end?' end':'')+(e.d&&e.i===UI.fcI?' on':'')+'"><span class="fcm-d">'+(!e.d?'Chưa tới':e.d<=todayStr()?'Hôm nay':fmtMY(e.d))+'</span><span class="fcm-i">'+e.ic+'</span><span class="fcm-t"><span>'+e.t+'</span>'+(e.s?'<small>'+e.s+'</small>':'')+'</span>'+(e.v?'<b class="'+e.c+'">'+e.v+'</b>':'')+'</'+tg+'>';}).join('')+'</div>';}
function fcGeo(F){
 var W=340,H=224,pl=12,pr=12,pt=40,pb=22,n=F.pts.length,A=F.pts.map(function(r){return r.cash;}),hasO=fcHasO(F),B=F.pts.map(function(r){return r.E+(UI.fcSplit?0:fcOther(r));}),O=hasO&&UI.fcSplit?F.pts.map(fcOther):null,C=fcHasU(F)?F.pts.map(function(r){return r.free-r.card;}):null;
 var all=A.concat(B,O||[],C||[],F.alt||[],(F.plan||[]).filter(function(x){return x!=null;}),[0]);var mn=Math.min.apply(null,all),mx=Math.max.apply(null,all);if(mx===mn)mx=mn+1;var pd=mn<0?20:0; /* chừa chỗ dưới điểm thấp nhất cho nhãn số, để đường không đè lên */
 return {W:W,H:H,pt:pt,pb:pb,n:n,A:A,B:B,O:O,C:C,X:function(i){return n<2?W/2:pl+i*(W-pl-pr)/(n-1);},Y:function(v){return pt+(mx-v)*(H-pt-pb-pd)/(mx-mn);}};
}
function fcChart(F,ev){
 var g=fcGeo(F),W=g.W,H=g.H,n=g.n,X=g.X,Y=g.Y;var boxes=[],txt='';
 var line=function(v,c,d){return n<2?'':'<polyline fill="none" stroke="'+c+'" stroke-width="2" stroke-linejoin="round"'+(d?' stroke-dasharray="5 4"':'')+' points="'+v.map(function(x,i){return X(i).toFixed(1)+','+Y(x).toFixed(1);}).join(' ')+'"/>';};
 var hit=function(b,strict){if(b.x0<1||b.x1>W-1||b.y0<g.pt-15||b.y1>H-g.pb+1)return true;
  if(boxes.some(function(o){return b.x0<o.x1+3&&b.x1>o.x0-3&&b.y0<o.y1+1&&b.y1>o.y0-1;}))return true;
  return strict&&[g.A,g.B].concat(F.alt?[F.alt]:[],g.C?[g.C]:[],g.O?[g.O]:[]).some(function(v){for(var x=b.x0;x<=b.x1;x+=3){var f=n<2?0:(x-X(0))/(X(n-1)-X(0))*(n-1);if(f<0||f>n-1)continue;var i=Math.min(n-1,Math.floor(f)),j=Math.min(n-1,i+1),y=Y(v[i]+(v[j]-v[i])*(f-i));if(y>b.y0&&y<b.y1)return true;}return false;});};
 var seen={};var put=function(v,i,c,must){var t=milT(v[i]);if(seen[c+i]||(!must&&seen[c+t]))return;seen[c+i]=seen[c+t]=1;var w=t.length*5.7,x=X(i),y=Y(v[i]);
  var cx=x-w/2,tries=[[cx,y-7],[x-w-3,y-6],[x+3,y-6],[cx,y+16],[x+3,y+14],[x-w-3,y+14],[cx,y-19],[cx,y+28]];var ot=v===g.A?g.B:v===g.O?g.B:g.A,oy=v!==g.A||hasB?Y(ot[i]):-999; /* 2.26: không đặt số ở chỗ gần đường khác hơn đường của nó */
  for(var p=0;p<(must?3:1);p++)for(var k=0;k<(must?8:6);k++){var x0=Math.max(2,Math.min(W-2-w,tries[k][0])),ty=tries[k][1],b={x0:x0,x1:x0+w,y0:ty-9,y1:ty+2};if(hit(b,!p)||(p<2&&Math.abs(ty-3.5-oy)<Math.abs(ty-3.5-y)))continue;boxes.push(b);
   txt+='<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="3" fill="'+c+'" stroke="var(--surface)" stroke-width="1.5"/><text class="fcn" x="'+x0.toFixed(1)+'" y="'+ty.toFixed(1)+'">'+t+'</text>';return true;}return false;};
 var ext=function(v,f){return v.indexOf(f.apply(null,v));};var A=g.A,B=g.B,hasB=B.some(function(x){return x>0;});
 /* dấu đỏ nằm trên đường quỹ, giữ chỗ trước để số không đè lên */
 var gm='',gv=g.O||B;(F.gp||[]).forEach(function(l,i){if(!l.length)return;var x=Math.max(8,Math.min(W-8,X(i))),y=Y(gv[i]);boxes.push({x0:x-7,x1:x+7,y0:y-7,y1:y+7});gm+='<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="6.5" fill="var(--exp)" stroke="var(--surface)" stroke-width="1.5"/><text x="'+x.toFixed(1)+'" y="'+(y+3.6).toFixed(1)+'" font-size="10" font-weight="700" text-anchor="middle" fill="#fff">!</text>';});
 put(A,n-1,'var(--inc)',1);if(n>1)put(A,0,'var(--inc)',1);if(hasB&&B[n-1]!==A[n-1])put(B,n-1,'var(--c2)',1);if(g.O)put(g.O,n-1,'var(--c5)',1);if(!(F.PN&&n-1-ext(A,Math.min)<12&&milT(A[ext(A,Math.min)])===milT(A[n-1])))put(A,ext(A,Math.min),'var(--inc)',1);put(A,ext(A,Math.max),'var(--inc)',1);if(F.alt&&Math.abs(F.alt[n-1]-A[n-1])>=1e5)put(F.alt,n-1,'var(--ink3)',1);
 [1/2,1/4,3/4,1/8,3/8,5/8,7/8].forEach(function(q){var i=Math.round((n-1)*q);put(A,i,'var(--inc)');});if(hasB)[1/2,1/4,3/4].forEach(function(q){put(B,Math.round((n-1)*q),'var(--c2)');});
 var mk='',used=[];ev.forEach(function(e){if(!e.d||e.end||e.i>=n)return;var x=X(e.i),cx=Math.max(8,Math.min(W-8,x));if(used.some(function(u){return Math.abs(u-cx)<17;}))return;used.push(cx);
  mk+='<line x1="'+x.toFixed(1)+'" x2="'+x.toFixed(1)+'" y1="19" y2="'+(H-g.pb)+'" stroke="var(--line)" stroke-width="1"/><text x="'+cx.toFixed(1)+'" y="14" font-size="12" text-anchor="middle">'+e.ic+'</text>';});
 var lab=function(d){return n>60?d.slice(0,4):n>12?d.slice(5,7)+'/'+d.slice(2,4):fmtDM(d);},ax='',endX=-99,step=Math.max(1,Math.ceil(n/6)),lw=n>60?24:30;
 var ys=n>60?Number(F.pts[n-1].date.slice(0,4))-Number(F.pts[0].date.slice(0,4)):0,yst=Math.max(1,Math.ceil(ys/6)); /* xem dài: mỗi nhãn năm đặt ở kỳ đầu của năm đó */
 F.pts.forEach(function(r,i){var last=n<=60&&i===n-1;if(n>60){var yy=Number(r.date.slice(0,4));if(i===0||yy===Number(F.pts[i-1].date.slice(0,4))||(yy-Number(F.pts[n-1].date.slice(0,4)))%yst)return;}else if(!last&&i%step)return;var x=X(i),x0=i===0?x-8:last?x+8-lw:x-lw/2;if(n>60)x0=Math.min(x0,W-2-lw);else if(!last&&i>0&&(x0<endX+5||x0+lw+5>X(n-1)+8-lw))return;endX=x0+lw;ax+='<text x="'+(x0+lw/2).toFixed(1)+'" y="'+(H-5)+'" font-size="10" text-anchor="middle" fill="var(--ink2)">'+(i?lab(r.date):'Nay')+'</text>';});
 return '<svg viewBox="0 0 '+W+' '+H+'" class="lchart fcsvg" role="img" aria-label="Tiền trong tài khoản và các quỹ qua từng kỳ lương">'+mk+'<line x1="4" x2="'+(W-4)+'" y1="'+Y(0).toFixed(1)+'" y2="'+Y(0).toFixed(1)+'" stroke="var(--ink3)" stroke-dasharray="3 3"/>'+(F.plan?planPoly(F.plan,X,Y):'')+(F.alt?line(F.alt,'var(--ink3)',1).replace('stroke-width="2"','stroke-width="1.5"'):'')+(g.C?line(g.C,'var(--inc)',1).replace('5 4','1.5 3'):'')+(hasB?line(B,'var(--c2)',F.long):'')+(g.O?line(g.O,'var(--c5)',F.long):'')+line(A,'var(--inc)')+ax+'<g id="fc-cur">'+fcCur(g,UI.fcI)+'</g>'+gm+txt+'<rect class="fchit" x="0" y="0" width="'+W+'" height="'+H+'" fill="transparent"/></svg>';
}
function fcCur(g,i){var x=g.X(i).toFixed(1);return '<line x1="'+x+'" x2="'+x+'" y1="20" y2="'+(g.H-g.pb)+'" stroke="var(--accent)" stroke-width="1.5"/>'+[[g.B,'var(--c2)']].concat(g.O?[[g.O,'var(--c5)']]:[],[[g.A,'var(--inc)']]).map(function(s){return '<circle cx="'+x+'" cy="'+g.Y(s[0][i]).toFixed(1)+'" r="4.5" fill="'+s[1]+'" stroke="var(--surface)" stroke-width="2"/>';}).join('');}
/* hl: dòng cần tô nổi (khi chạm một mốc); không truyền thì bỏ tô */
function fcPick(i,hl){if(!FCV||!$('#fc-read'))return;i=Math.max(0,Math.min(FCV.F.n,i));if(i===UI.fcI&&!hl&&!UI.fcHl)return;UI.fcI=i;UI.fcHl=hl||'';if(!hl)UI.fcEv=null;$('#fc-cur').innerHTML=fcCur(fcGeo(FCV.F),i);$('#fc-read').innerHTML=fcRead(FCV.F,i);$$('.fcm[data-n]').forEach(function(x){x.classList.toggle('on',FCV.ev[Number(x.getAttribute('data-n'))].i===i);});}
/* Tổng số dư các quỹ ngoài quỹ khẩn cấp. Tiền dư không gồm tiền trong quỹ nên cộng vào không bị trùng */
/* Cuộn tới một phần tử, chừa thanh trạng thái iPhone. mid: để ở giữa màn hình */
function jumpTo(x,mid){var el=typeof x==='string'?$(x):x;if(!el)return;var q=el.getBoundingClientRect(),y=window.scrollY+q.top-(mid?(window.innerHeight-q.height)/2:60),sm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;window.scrollTo({top:Math.max(0,y),behavior:sm?'auto':'smooth'});}
function fcRead(F,i){
 var r=F.pts[i],v=r.free-r.card,q=F.raw[i],now=!i,H=UI.fcHl;var nm=function(x){return F.real&&!now&&x>0?'<small class="fcnm">năm đó: '+milT(x)+'</small>':'';};
 /* Thứ tự tiền đi: các khoản chi trước, phần còn lại (hoặc còn thiếu) sau. Thanh màu xếp cùng thứ tự với bảng */
 var ok=function(x){return Math.abs(x[1])>=1;},on=function(k){return H&&(H===k||H==='due'&&k==='new')?' hl':'';};
 var C=[['Trả nợ vay',r.loanPay,'var(--c9)','loan'],['Trả thẻ tới hạn',r.cardPay,'var(--c2)','card'],['Thiết yếu',r.need,'var(--c1)','spend'],['Linh hoạt',r.flex,'var(--c4)','spend'],['Ước tính quẹt thẻ, kỳ sau mới trả',-r.newU,'','new'],['Khoản chi lớn',r.bigFree,'var(--c8)','big'],['Khoản đã ghi trước ngày',r.fut||0,'var(--c7)','fut'],['Nạp các quỹ',r.outF,'var(--c5)','outF'],['Bù quỹ thiếu',r.short,'var(--c-other)','short'],['Lãi thẻ',r.int,'var(--exp)','']].filter(ok);
 var opt=(r.paid||[]).reduce(function(s,x){return s+paySum(x);},0),draw=r.fromS+r.fromL+r.fromE,dl=r.cash-r.prev-(now?r.start:0),old=Math.max(0,Math.min(dl,-r.prev));
 if(now){dl=r.cash;old=0;}
 /* 2.25.1: dl là tiền trong tài khoản tăng thêm, chưa phải tiền dư (còn phần đã quẹt thẻ chưa trả). Cộng tiền kỳ trước, trừ phần đã quẹt thì ra đúng Tiền dư ở đầu khung */
 var hasP=!now&&Math.abs(r.prev)>=5e4&&(r.prev>0||r.cash<=-5e4),hasU=r.U>=5e4,left=hasP||hasU?(now?'Còn trong tài khoản':'Thêm vào tài khoản'):'Để dư';
 var D=now?[[left,Math.max(0,r.cash),'var(--inc)','cash']].filter(ok):[['Nạp quỹ khẩn cấp',r.outE,'var(--c5)','E'],['Trả trước khoản vay',opt,'var(--c9)','loan'],['Trả phần thiếu kỳ trước',old,'var(--c-other)','cash'],[left,Math.max(0,dl-old),'var(--inc)','cash']].filter(ok);
 var inc=now?r.start:r.salary+r.bonus,cut=r.newU,bar=C.filter(function(x){return x[1]>0;}).map(function(x){return x.slice();});
 ['Linh hoạt','Thiết yếu'].forEach(function(n){bar.forEach(function(x){if(x[0]===n){var u=Math.min(cut,x[1]);x[1]-=u;cut-=u;}});});
 var P=bar.concat(D).filter(ok),tot=P.reduce(function(s,x){return s+x[1];},0),w=Math.max(tot,inc)||1;
 var run=inc,sg=function(x){return (x<=-5e4?'−':'')+mil(Math.abs(x));};
 /* quỹ không đủ nhưng tiền dư của kỳ bù được hết: chỉ ghi một dòng, không báo đỏ */
 var g0=F.real&&!now?q.gr:1,cv=fcShort(F.raw,i).filter(function(y){return y.v<1e5;}),cvF={},src=now||r.cash<r.prev-5e4?'tiền trong tài khoản':r.bonus?'lương và thưởng kỳ này':'lương kỳ này',cvS=function(k){return cv.filter(function(y){return y.l.some(function(o){return !!o[k]&&o.z>=5e4;});}).map(function(y){return '<small>'+esc(y.fn)+' có '+mil(y.have/g0)+', '+mil((y.need-y.have)/g0)+' còn lại lấy từ '+src+'</small>';}).join('');};cv.forEach(function(y){cvF[y.fid]=1;});
 var bigs=r.bigs.map(function(x){return '<small>'+fcBigIc(x.name)+' '+esc(x.name)+' '+mil(x.amt)+(cvF[x.fid]&&x.fn?'':x.fund>0?', '+(x.free>0?'trong đó ':'')+esc(x.fn)+' trả '+mil(x.fund):x.fn?', '+esc(x.fn)+' đã hết tiền':'')+'</small>';}).join('')+cvS('id');
 /* 2.26: phần đã quẹt thật và phần ước tính ghi riêng; chạm phần ước tính thì mở cách tính */
 var estB=function(v,k,l){return '<button class="fcest" data-act="fc-est" data-k="'+k+'"><span>'+l+(v==null?' ›':'')+'</span>'+(v==null?'':'<b>'+mil(v)+' ›</b>')+'</button>';};
 var cardS=(function(){var by={},l=[],e=0;r.cardL.forEach(function(x){if(!x.ex){e+=x.amt;return;}var k=[x.a.id,x.hot?1:0,x.due||x.by].join('|');if(!by[k])l.push(by[k]={n:x.a.name,amt:0,by:x.by,due:x.due,hot:x.hot});by[k].amt+=x.amt;});return l.map(function(x){return '<small>'+esc(x.n)+(x.hot?', đã quá hạn':'')+' '+mil(x.amt)+(x.hot?(x.due?', nên trả ngay, hạn ngân hàng '+fmtDM(x.due):''):!x.by?'':x.due?', '+dueTxt(x.due):', nên trả chậm nhất '+fmtDM(x.by))+'</small>';}).join('')+(e>=5e4?estB(e,'pay','Ước tính sẽ quẹt'):'');})();
 var tr=function(x,sub,last,pre){return '<div class="fct'+on(x[3])+'"><i'+(x[2]?' style="background:'+x[2]+'"':' class="no"')+'></i><span>'+x[0]+(sub||'')+'</span><b>'+(x[1]<0?'+':pre||'')+mil(Math.abs(x[1]))+'</b><em'+(last<=-5e4?' class="exp"':'')+'>'+(last==null?'':sg(last))+'</em></div>';};
 /* 2.28: nạp các quỹ tách ra từng quỹ, chạm thì mở quỹ đó. Ghi rõ phần trích từ thưởng, phần bù quỹ đang âm, và mức đặt mà không đủ tiền nạp */
 var fundB=function(id,n,v,w){return '<button class="fcest" data-act="fc-fund" data-id="'+id+'"><span>'+n+(v==null?' ›':'')+(w||'')+'</span>'+(v==null?'':'<b>'+mil(v)+' ›</b>')+'</button>';},lack=function(w,g){return w-g>=5e4?(g>=5e4?'Mức đặt '+mil(w)+', thiếu '+mil(w-g):'Mức đặt '+mil(w)+', không đủ tiền nạp'):'';},
  why=function(bo,neg,l,all){var a=[];if(bo>=5e4)a.push(all-bo<5e4?'Trích từ thưởng':'Trong đó '+mil(bo)+' trích từ thưởng');if(neg>=5e4)a.push('Thêm '+mil(neg)+' bù phần quỹ đang âm');if(l)a.push(l);return a.map(function(t){return '<small>'+t+'</small>';}).join('');};
 var fl=(r.sinks||[]).filter(function(x){return x.of>=1||x.got>=5e4||x.want-x.got>=5e4;}),fundS=fl.map(function(x){return fundB(x.id,esc(x.name),x.of,why(x.got-x.gave,x.got-x.of,lack(x.want,x.got),x.got));}).join('');
 var emF=emergencyFund(),emS=emF?why(r.eB||0,0,lack(r.eW||0,r.outE),r.outE)+fundB(emF.id,'Mở quỹ'):'';
 var body=C.map(function(x){run-=x[1];return tr(x,x[3]==='big'?bigs:x[3]==='outF'?'<small>Ngoài quỹ khẩn cấp</small>'+fundS:x[3]==='short'?cvS('rid'):x[3]==='fut'?'<small>'+(now?'Anh đã ghi với ngày từ mai tới ngày lương':'Gồm phần vượt ngân sách, không tính lương')+'</small>':x[3]==='card'?cardS:x[3]==='new'?estB(null,'new','Xem cách tính'):'',run);}).join('');
 var S=(now?[['Thiếu tiền',r.sh,'','cash']]:[['Lấy từ tiền kỳ trước',Math.max(0,-dl-r.nd),'',''],['Lấy phần thừa của quỹ',r.fromS,'','from'],['Lấy quỹ để dành',r.fromL,'','from'],['Rút quỹ khẩn cấp',r.fromE,'','from'],[r.ret?'Thiếu, cần có tiền để dành bù':'Thiếu, thành nợ thẻ chịu lãi',r.nd,'','from']]).filter(function(x){return x[1]>=5e4;}),neg=run<=-5e4,mix=S.length&&D.length;
 /* Phần trả nợ: cùng số với Kế hoạch trả nợ */
 var must=r.loanPay+r.cardPay,have=r.cash+must+opt-draw,a0=r.prev,sp=a0+inc-have,kv=function(l,x,sm,c,k,pre){return '<div class="kv'+(c||'')+on(k)+'"><span>'+l+(sm?'<small>'+sm+'</small>':'')+'</span><b'+(x<=-5e4?' class="exp"':'')+'>'+(pre||(x<=-5e4?'−':''))+dpM(Math.abs(x))+'</b></div>';};
 var debt='<div class="fcdebt">'+kv('Có để trả nợ',have,now?'Tiền đang có '+dpM(inc)+(sp>=5e4?' − chi tiêu tới ngày lương '+dpM(sp):''):(a0<=-5e4?'Thiếu từ kỳ trước −'+dpM(-a0):'Tiền kỳ trước '+dpM(a0))+' + '+fcInNm(r).toLowerCase()+(r.bonus?', thưởng ':' ')+dpM(inc)+(sp>=0?' − chi tiêu, nạp quỹ '+dpM(sp):' + phần quẹt thẻ chưa trả '+dpM(-sp)),'','have')+
  (must?kv('Phải trả vay và thẻ',must,'','','must','−'):'')+(opt?kv('Trả trước khoản vay (tự chọn)',opt,'','','','−'):'')+(draw>=5e4?kv('Lấy từ các quỹ để bù',draw,'','','from','+'):'')+
  kv(r.cash<=-5e4?'= Thiếu tiền':'= Tiền trong tài khoản '+(now?'tới ngày lương':'cuối kỳ'),r.cash,'Không gồm tiền trong quỹ',' fsum','cash',r.cash<=-5e4?' ':'')+
  '</div>';
 var ln=function(l,x,sm,k,pre){return tr([l,Math.abs(x),'',k],sm?'<small>'+sm+'</small>':'',null,pre||(x<=-5e4?'−':''));},sum=function(l,x){return '<div class="fct sum'+on('due')+'"><span>'+l+'</span><b class="'+(x<=-5e4?'exp':'inc')+'">'+mil(Math.abs(x))+'</b><em></em></div>';};
 var toFree=hasP||hasU?'<div class="fctb fcend">'+(hasP?ln(r.prev>0?'Tiền có từ kỳ trước':'Thiếu từ kỳ trước',r.prev,r.prev>0&&dl<=-5e4&&S.some(function(x){return x[0]==='Lấy từ tiền kỳ trước';})?'Đã lấy '+mil(Math.min(-dl,r.prev))+' ở trên':'','cash',r.prev>0?'+':''):'')+(hasU?(hasP?tr(['<b>Tiền trong tài khoản</b>',Math.abs(r.cash),'','cash'],'',null,r.cash<=-5e4?'= −':'= '):'')+(r.Ue>=5e4?ln('Đã quẹt, chưa tới hạn trả',r.Ue,'Nợ thẻ đang có, trả ở các kỳ sau','due','−'):'')+(r.U-r.Ue>=5e4?tr(['Ước tính sẽ quẹt, chưa trả',r.U-r.Ue,'','due'],estB(null,'left','Xem cách tính'),null,'−'):''):'')+sum(!hasU&&r.cash<=-5e4?'Thiếu tiền cuối kỳ':!hasU?'Tiền trong tài khoản cuối kỳ':v<=-5e4?'Còn thiếu để trả đủ thẻ':'Còn dư thật',v)+(v<=-1e5&&r.cash>-5e4?'<p class="fcwarn">Tài khoản còn tiền nhờ thẻ chưa tới hạn. Lương kỳ sau phải gánh phần này.</p>':'')+'</div>':'';
 var ev=UI.fcEv!=null&&FCV&&FCV.ev[UI.fcEv],bk=UI.fcVia&&H==='have';
 return '<div class="card fcread"><div class="fcnav"><button data-act="fc-step" data-n="-1" aria-label="Kỳ trước"'+(i?'':' disabled')+'>‹</button><span><b>'+(now?'Từ nay tới '+(F.cy.late?'khi lương về':fmtD(addDays(r.end,1))):(r.ret&&!(r.wage>0)?'Kỳ ':'Kỳ lương ')+fmtD(r.date))+'</b><small>'+(F.real?'Theo giá hôm nay':'Chạm hoặc kéo trên biểu đồ để đổi kỳ')+'</small></span><button data-act="fc-step" data-n="1" aria-label="Kỳ sau"'+(i<F.n?'':' disabled')+'>›</button></div>'+
  (ev?'<button class="fcbk" data-act="fc-back">'+ev.ic+' '+ev.t+'<span>Về danh sách mốc ↓</span></button>':bk?'<button class="fcbk" data-act="back" data-sub="debtplan">🎯 Có để trả nợ<span>‹ Về Kế hoạch trả nợ</span></button>':'')+(bk?debt:'')+fcGapBox(F,i)+
  '<div class="fcmain"><small>'+(r.sh>=1?'Thiếu tiền':'Tiền trong tài khoản '+(now?'tới ngày lương':'cuối kỳ'))+'</small><b class="'+(r.sh>=1?'exp':'inc')+'">'+(r.sh>=1?milT(r.sh):milT(r.cash))+'</b>'+nm(Math.abs(q.cash))+(r.sh>=1?(hasU?'<p>Chưa kể nợ thẻ chưa tới hạn '+milT(r.U)+'</p>':''):'<p'+(v<=-5e4?' class="cam"':'')+'>'+(hasU?(v<=-5e4?'Nợ thẻ ':'Để dành trả thẻ ')+milT(r.U)+', <b>'+fcFree(v)+'</b>':(r.U>=500?'Nợ thẻ còn rất ít':'Không còn nợ thẻ')+', <b>'+fcFree(v)+'</b>')+'</p>')+(F.plan&&F.plan[i]!=null?(function(){var d=r.cash-F.plan[i];return '<p class="plin">Kế hoạch đã lưu '+(F.plan[i]<0?'−':'')+milT(Math.abs(F.plan[i]))+(Math.abs(d)<1e5?', nay vẫn vậy':', nay '+(d<0?'thấp hơn ':'cao hơn ')+milT(Math.abs(d)))+'</p>';})():'')+'</div><div class="fckp"><div><small>Quỹ khẩn cấp</small><b>'+milT(r.E)+'</b>'+nm(q.E)+'</div><div><small>Quỹ khác</small><b>'+milT(fcOther(r))+'</b>'+nm(fcOther(q))+'</div><div><small>Còn nợ vay</small><b>'+milT(r.loans)+'</b>'+nm(q.loans)+'</div></div>'+
  (function(){var l=(r.sinks||[]).filter(function(x){return x.bal>=5e4;}),t=v+r.E+fcOther(r);return '<div class="fcall">'+(l.length?'<small>Tổng các quỹ '+milT(r.E+fcOther(r))+'</small>':'')+(l.length?'<small>Quỹ khác gồm '+l.map(function(x){return esc(x.name)+' '+milT(x.bal);}).join(' · ')+'</small>':'')+'<div><span>'+(v<0?'Các quỹ trừ phần còn thiếu':'Còn dư thật và các quỹ')+'</span><b class="'+(t<0?'exp':'')+'">'+(t<0?'−':'')+milT(Math.abs(t))+'</b></div></div>';})()+
  '<div class="fcin'+on('salary')+'"><span>'+(now?'💰 Tiền các tài khoản, ngoài quỹ':'💵 '+(r.bonus?fcInNm(r)+' '+mil(r.salary)+' + '+r.bonusName+' '+mil(r.bonus):fcInNm(r)+(r.lump>0?', có '+mil(r.lump)+' nhận một lần':'')))+'</span><b>'+mil(inc)+'</b></div>'+(now?estB(null,'cash','Xem cách tính'):'')+
  '<div class="fcbar">'+P.map(function(x){return '<i style="flex:'+(x[1]/w*1000).toFixed(1)+' 1 0;background:'+x[2]+'"></i>';}).join('')+(tot>inc+1?'<u style="left:'+(inc/tot*100).toFixed(1)+'%"></u>':'')+'</div>'+(tot>inc+1&&inc>=1?'<small class="fcmk">Vạch dọc: hết '+(now?'tiền đang có':r.bonus?'lương, thưởng':fcInNm(r).toLowerCase())+' ở đây</small>':'')+
  '<div class="fctb"><div class="fct hd"><i class="no"></i><span>'+(now?'Phải lo tới ngày lương':inc>=1?fcInNm(r)+' chi theo thứ tự':'Các khoản chi')+'</span><b>Số tiền</b><em>Còn lại</em></div>'+body+'</div>'+
  (r.bigFree>0?'':bigs?'<div class="fcbn'+on('big')+'">'+bigs+'</div>':'')+
  (S.length||D.length?'<div class="fctb fcend"><div class="fct sum"><span>'+(neg?now?'Còn thiếu':'Còn thiếu, bù bằng':mix?'Còn lại':'Còn lại, dùng để')+'</span><b class="'+(neg?'exp':'inc')+'">'+mil(Math.abs(run))+'</b><em></em></div>'+S.map(function(x){return now?'':tr(x,'',null,mix?'+':'');}).join('')+D.map(function(x){return tr(x,x[3]==='E'?emS:'',null,mix?'−':'');}).join('')+'</div>':'')+(r.wait&&r.wait.length?'<div class="fcbn'+on('big')+'"><small class="exp">⏳ Hoãn vì chưa đủ tiền: '+r.wait.map(function(x){return esc(x.name)+' '+mil(x.amt);}).join(', ')+'</small></div>':'')+(r.sk2>=5e4&&r.outF<1?'<div class="fcbn'+on('outF')+'"><small>Kỳ này bớt nạp quỹ '+mil(r.sk2)+' vì không còn dư</small>'+fundS+'</div>':'')+(!now&&emF&&r.outE<1&&lack(r.eW||0,0)?'<div class="fcbn"><small>Quỹ khẩn cấp: '+lack(r.eW,0).replace('Mức','mức')+'</small>'+fundB(emF.id,'Mở quỹ')+'</div>':'')+toFree+(bk?'':'<details class="fold fcdf"'+(H==='have'||H==='must'?' open':'')+'><summary>Tách riêng phần trả nợ vay và thẻ</summary>'+debt+'</details>')+'</div>';
}

/* ================= Sổ Tiền 2.27: lưu kế hoạch dòng tiền, so với thực tế =================
   S.settings.plans = {list:[bản đã lưu], base:mã bản làm mốc, hide:ẩn đường trên biểu đồ, seen:kỳ đã nhắc, marks:{mã giao dịch: 1 là khoản chi lớn, 0 là không}}.
   Bản đã lưu giữ số của từng kỳ và các giả định lúc lưu, không tính lại. Số thực tế thì tính lại từ sổ mỗi lần mở. */
function plansSave(ch){return setSetting('plans',Object.assign(plansOf(),ch)).then(function(){scheduleAutoSync();});}
function planMake(name){var F=planFc(),b=F.b,fs=F.fs;
 return {id:uid(),name:name,at:nowIso(),day:todayStr(),app:APP_VERSION,
  A:{salary:b.salary,payDay:b.payDay,need:b.need,flex:b.flex,groups:Object.assign({},b.groups),emergency:b.emergency,tet:fs.tet,tetMonth:fs.tetMonth,oth:fs.oth,othMonth:fs.othMonth,raisePct:fs.raisePct,raiseEvery:fs.raiseEvery,raiseYm:fs.raiseYm,inflPct:fs.inflPct,
   changes:fs.changes.map(function(c){return {name:c.name,before:c.before,after:c.after,ym:c.ym};}),bigs:fs.bigs.map(function(c){return {name:c.name,amount:c.amount,every:c.every,ym:c.ym,date:c.date,fund:c.fundId?fundName(c.fundId):''};}),
   funds:liveFunds().filter(function(f){return f.kind!=='emergency'&&f.perCycle>0;}).map(function(f){return {name:f.name,per:f.perCycle};})},
  rows:F.pts.map(planPack)};}
/* Đường kế hoạch trên biểu đồ dự báo: ghép theo ngày cuối kỳ, ngoài phần đã lưu thì để trống, không kéo dài thêm */
function planLine(F,F0,real){var pl=planBase();if(!pl||UI.fcVia)return null;var R=planRows(pl),k=0,v=F0.pts.map(function(q){var b=null,d0=13,i,d,lo=addDays(q.end,-13),hi=addDays(q.end,13);while(k<R.length&&R[k].end<lo)k++;for(i=k;i<R.length&&R[i].end<=hi;i++){d=Math.abs(dayDiff(R[i].end,q.end));if(d<d0){d0=d;b=R[i];}}return b?b.cash/(real?q.gr:1):null;});
 return v.some(function(x){return x!=null;})?v:null;}
function planPoly(v,X,Y){var o='',run=[];v.concat([null]).forEach(function(x,i){if(x!=null){run.push(X(i).toFixed(1)+','+Y(x).toFixed(1));return;}if(run.length>1)o+='<polyline class="plline" points="'+run.join(' ')+'"/>';run=[];});return o;}
function planBar(){if(UI.fcVia)return '';var p=plansOf(),pl=planBase();
 if(!pl)return '<div class="plbar"><button class="btn sm" data-act="pl-save">📌 Lưu kế hoạch</button><span>Giữ lại số hôm nay để sau này so với thực tế.</span></div>';
 return '<div class="plbar"><button class="btn sm" data-act="more" data-sub="plans">📌 So với kế hoạch ›</button><button class="btn sm ghost" data-act="pl-save">Lưu bản mới</button></div>';}
function planSaveForm(){var p=plansOf(),b=planBase();if(!(budget().salary>0))return toast('Đặt lương và ngân sách trước',true);if(p.list.length>=PL_MAX)return toast('Đã có '+PL_MAX+' bản. Xóa bớt bản cũ trước',true);
 var f=[{key:'name',label:'Tên',value:'Kế hoạch '+fmtD(todayStr())}],ry=fcSettings().ry,done=b&&planPairs(b).some(function(q){return q.cy&&!q.run&&!q.no;});if(b)f.push({key:'base',label:'So thực tế với',type:'select',value:done?'old':'new',options:[['old','Vẫn là bản cũ: '+planTitle(b)],['new','Bản mới này']]});
 openForm({title:'Lưu kế hoạch',text:(ry?'Giữ lại số của mọi kỳ lương tới hết năm nghỉ hưu '+ry:'Giữ lại số của 10 năm tới')+' và các giả định như hôm nay. '+(ry?'':'Muốn giữ tới lúc nghỉ hưu thì nhập năm sinh và tuổi nghỉ ở phần Giả định của Dự báo trước. ')+'Sau này đổi ngân sách hay ghi thêm giao dịch thì bản này vẫn giữ nguyên.',focus:false,fields:f,onSave:function(v){
  var x=planMake(v.name||'Kế hoạch '+fmtD(todayStr())),ch={list:p.list.concat([x]),seen:cycleAt().from};ch.base=!b||v.base==='new'?x.id:b.id;return plansSave(ch).then(function(){toast('Đã lưu kế hoạch');render();});}});}
/* 2.31: so theo khoảng dài. sp: số kỳ tính từ kỳ đủ đầu tiên của kế hoạch, hoặc 'all'.
   Kỳ đã xong: cộng kế hoạch và thực tế, tiền lúc đó. Kỳ chưa tới: cộng kế hoạch và dự báo hiện tại. Kỳ đang chạy không cộng vào bảng nào, phần lệch của nó nằm trong số còn dư lúc bắt đầu.
   real: chia hai bên cho cùng hệ số giá của dự báo hiện tại, tức là so theo cùng một thước đo */
var PL_F=['inc','loan','need','flex','bigT','int'],PL_G={inc:1,loan:-1,need:-1,flex:-1,bigT:-1,int:-1};
function planRange(pl,sp){var R=planRows(pl),L=R.length-1,want=sp==='all'?L:Number(sp),M=Math.min(want,L),td=todayStr(),o={R:R,M:M,want:want,short:want>M,past:null,fut:null,k0:-1,F:null,real:false,infl:0};
 var Q=planPairs(pl).filter(function(q){return q.i<=M;});o.C=Q.filter(function(q){return q.cy&&!q.run&&!q.no;}).map(function(q){var c=planCmp(pl,q);c.i=q.i;return c;});o.no=Q.filter(function(q){return q.no;}).length;
 if(budget().salary>0&&R[L].end>=td){var F=o.F=forecast({n:Math.max(1,R.filter(function(r){return r.end>=td;}).length+1)}),d0=1e9;R.forEach(function(r,i){var d=Math.abs(dayDiff(r.end,F.pts[0].end));if(d<d0){d0=d;o.k0=i;}});}
 var k0=o.k0,F=o.F;o.infl=F?F.fs.inflPct:0;o.long=M>=60;o.real=o.long&&o.infl>0&&!UI.fcNom;
 /* tổng tiền còn lại ở cuối từng kỳ: kế hoạch, và thực tế nối dự báo. pf, cf: riêng phần còn dư thật ngoài quỹ */
 var gr=function(i){var k=k0>=0?i-k0:-1;return o.real&&k>0&&F.pts[k]?F.pts[k].gr:1;},by={};o.C.forEach(function(c){by[c.i]=c.a;});
 o.pv=[];o.cv=[];o.pf=[];o.cf=[];for(var i=0;i<=M;i++){var g=gr(i),k=k0>=0?i-k0:-1,z=k>=0?(F.pts[k]?planRow(planPack(F.pts[k])):null):by[i]||(R[i].end<td?moneyAt(R[i].end):null);o.pv.push(R[i].tot/g);o.cv.push(z?z.tot/g:null);o.pf.push(R[i].free/g);o.cf.push(z?z.free/g:null);if(i===M&&z){var dv=function(x){return {free:x.free/g,E:x.E/g,FB:x.FB/g};};o.at={p:dv(R[i]),a:dv(z)};}}
 var W=[];
 if(o.C.length){var P=o.past={n:o.C.length,p:{},a:{},P:0,A:0},add=function(t,k,v){t[k]=(t[k]||0)+v;};o.C.forEach(function(c){PL_F.forEach(function(k){if(k==='int')return;add(P.p,k,c.r[k]);add(P.a,k,c.a[k]);});add(P.p,'oth',c.oP);add(P.a,'oth',c.oA+c.sh);P.P+=c.P;P.A+=c.A;});}
 if(k0>=0&&M>k0){var U=o.fut={n:M-k0,p:{},a:{},p0:R[k0].tot,a0:o.cv[k0],pE:0,aE:0,from:F.pts[1].date},w={};PL_F.forEach(function(k){U.p[k]=U.a[k]=w[k]=0;});
  var pf=U.p0,af=U.a0,g0=1;for(i=k0+1;i<=M;i++){var q=planRow(planPack(F.pts[i-k0])),x=R[i],y=gr(i);PL_F.forEach(function(k){U.p[k]+=x[k]/y;U.a[k]+=q[k]/y;w[k]+=PL_G[k]*(q[k]-x[k]);});U.pE+=pf*(1/g0-1/y);U.aE+=af*(1/g0-1/y);pf=x.tot;af=q.tot;g0=y;}
  var net=function(t){return PL_F.reduce(function(v,k){return v+PL_G[k]*t[k];},0);};U.p1=o.pv[M];U.a1=o.cv[M];U.pO=U.p1-(U.p0+net(U.p)-U.pE);U.aO=U.a1-(U.a0+net(U.a)-U.aE);
  var gM=gr(M);PL_F.forEach(function(k){W.push([k,w[k]/gM]);});W.push(['start',(U.a0-U.p0)/gM]);} /* phần góp vào số lệch cuối khoảng: tiền lệch lúc đó tính theo giá ở cuối khoảng, nên cộng lại đúng bằng d */
 else if(o.past){PL_F.forEach(function(k){if(k!=='int')W.push([k,PL_G[k]*(o.past.a[k]-o.past.p[k])]);});W.push(['oth',o.past.a.oth-o.past.p.oth]);
  if(o.cv[0]!=null&&o.cv[M]!=null){var E=o.end={p0:o.pv[0],a0:o.cv[0]};E.pO=o.pv[M]-E.p0-o.past.P;E.aO=o.cv[M]-E.a0-o.past.A;W.push(['c0',E.a0-E.p0],[k0===M?'run':'no',E.aO-E.pO]);}}
 o.p1=o.pv[M];o.a1=o.cv[M];o.d=o.a1==null?null:o.a1-o.p1;o.W=W;return o;}
/* Biểu đồ tổng tiền còn lại: kế hoạch (tím), đã qua (liền), dự báo hiện tại (đứt) */
function planRangeChart(o){var M=o.M,W=340,H=176,pt=20,pb=24,pl=10,pr=10,all=o.pv.concat(o.cv).filter(function(v){return v!=null;}).concat([0]),lo=Math.min.apply(null,all),hi=Math.max.apply(null,all),pd=(hi-lo)*.06||1,X=function(i){return pl+(W-pl-pr)*(M?i/M:0);},Y=function(v){return pt+(hi+pd-v)*(H-pt-pb)/(hi-lo+2*pd);},s='',i;
 var ln=function(v,a,z){var q=[];for(var i=a;i<=z;i++)if(v[i]!=null)q.push(X(i).toFixed(1)+','+Y(v[i]).toFixed(1));return q.length>1?q.join(' '):'';},g=function(p,x){return p?'<polyline points="'+p+'" '+x+'/>':'';};
 s+='<line x1="4" x2="'+(W-4)+'" y1="'+Y(0).toFixed(1)+'" y2="'+Y(0).toFixed(1)+'" stroke="var(--ink3)" stroke-dasharray="3 3"/>';
 var k0=o.k0,z=k0<0||k0>M?M:k0-1;for(i=z;i>0&&o.cv[i]==null;)i--;z=i;
 s+=g(ln(o.pv,0,M),'class="plline"')+(z>0?g(ln(o.cv,0,z),'fill="none" stroke="var(--c1)" stroke-width="2.2" stroke-linejoin="round"'):'')+(k0>=0&&k0<=M?g(ln(o.cv,Math.max(0,z),M),'fill="none" stroke="var(--c1)" stroke-width="2" stroke-linejoin="round" stroke-dasharray="5 4"'):'');
 if(z>=0&&k0>0&&k0<=M)s+='<circle cx="'+X(z).toFixed(1)+'" cy="'+Y(o.cv[z]).toFixed(1)+'" r="3.5" fill="var(--c1)" stroke="var(--surface)" stroke-width="1.5"/>';
 /* số ở cuối hai đường; sát nhau thì đẩy một số xuống dưới */
 var a=o.pv[M],b=o.cv[M],ya=Y(a),yb=b==null?null:Y(b),tx=function(v,y,c){return '<text class="fcn" x="'+(W-pr)+'" y="'+Math.max(11,Math.min(H-pb-3,y)).toFixed(1)+'" text-anchor="end" style="fill:'+c+'">'+milT(v)+'</text>';},dn=function(y){return y+16;},up=function(y){return y-7;};
 if(b==null||Math.abs(b-a)<PL_NEAR){var j=Math.max(0,Math.round(M*.9));s+=tx(a,Y(o.pv[j])<ya-3?dn(ya):up(ya),'var(--ink)');}else{var ta=ya<yb?up(ya):dn(ya),tb=ya<yb?dn(yb):up(yb);s+=tx(a,ta,'var(--c7)')+tx(b,tb,'var(--c1)');}
 var st=M<=12?3:M<=60?12:Math.ceil(M/12/5)*12;for(i=0;i<=M;i+=st){if(i&&i!==M&&M-i<st*.5)continue;s+='<text x="'+Math.max(16,Math.min(W-16,X(i))).toFixed(1)+'" y="'+(H-6)+'" font-size="10" text-anchor="middle" fill="var(--ink2)">'+(M<=12?o.R[i].date.slice(5,7)+'/'+o.R[i].date.slice(2,4):o.R[i].date.slice(0,4))+'</text>';}
 return '<svg viewBox="0 0 '+W+' '+H+'" class="lchart fcsvg" role="img" aria-label="Tổng tiền còn lại theo kế hoạch và theo số hiện tại">'+s+'</svg><div class="lg fclg"><span><i style="background:var(--c7);opacity:.6"></i>Kế hoạch</span>'+(z>0?'<span><i style="height:0;width:16px;border-radius:0;border-top:2px solid var(--c1)"></i>Thực tế</span>':'')+(k0>=0&&k0<=M?'<span><i style="height:0;width:16px;border-radius:0;border-top:2px dashed var(--c1)"></i>Dự báo hiện tại</span>':'')+'</div>';}
function planRangeView(pl,sp){var o=planRange(pl,sp),R=o.R,M=o.M,y=planRangeSay(o),h='',neg=-1,i;if(o.k0>=0)for(i=M;i>o.k0&&o.cf[i]!=null&&o.cf[i]<=-1e5&&o.pf[i]>o.cf[i]+1e5;i--)neg=i;var m=function(v){return Math.abs(v)<5e4?'0':(v<0?'−':'')+milT(Math.abs(v));},sg=function(v){return Math.abs(v)<5e4?'0':(v>0?'+':'−')+milT(Math.abs(v));};
 var tr=function(l,p,a,good,cls){if((!cls||cls===' sub')&&Math.abs(p)<5e4&&Math.abs(a)<5e4)return '';var d=a-p,k=Math.abs(d)<5e4||!good?'':d*good>0?'inc':'exp';return '<div class="plr'+(cls||'')+'"><span>'+l+'</span><em>'+m(p)+'</em><em>'+m(a)+'</em><b class="'+k+'">'+sg(d)+'</b></div>';},
  hd=function(t){return '<div class="plr hd"><span></span><em>Kế hoạch</em><em>'+t+'</em><b>Chênh</b></div>';},
  mid=function(p,a){return tr('Thu nhập',p.inc,a.inc,1)+tr('Trả nợ vay',p.loan,a.loan,0)+tr('Thiết yếu',p.need,a.need,-1)+tr('Linh hoạt',p.flex,a.flex,-1)+tr('Khoản chi lớn, chi từ quỹ',p.bigT,a.bigT,-1);},
  last=function(){return tr('Tổng tiền còn lại tới '+fmtMY(R[M].date),o.p1,o.a1,1,' sum')+(o.at?planWhere(tr,o.at.p,o.at.a):'');};;
 if(o.long)h+=o.infl>0?'<div class="seg mini fcunit"><button data-act="fc-unit" data-v="0" class="'+(o.real?'on':'')+'" aria-pressed="'+o.real+'">Giá hôm nay</button><button data-act="fc-unit" data-v="1" class="'+(o.real?'':'on')+'" aria-pressed="'+!o.real+'">Tiền năm đó</button></div>':'';
 h+='<div class="card fcbox plrg"><p class="plsay '+y.c+'">'+y.t+'</p><p class="hint" style="text-align:center">Kỳ lương '+fmtMY(R[1].date)+' tới '+fmtMY(R[M].date)+'. So với '+esc(planTitle(pl))+'.'+(o.short&&sp!=='all'?' <b>Bản này chỉ có số tới '+planTo(pl)+' nên chỉ so tới đó.</b>':'')+'</p>'+planRangeChart(o)+(o.fut&&Math.abs((pl.A.inflPct||0)-o.infl)>.001?'<p class="hint">Lúc lưu kế hoạch đặt giá cả tăng '+fcPct(pl.A.inflPct||0)+' mỗi năm, nay là '+fcPct(o.infl)+'. Một phần chênh lệch đến từ việc đổi mức này.</p>':'')+(o.fut&&pl.A.payDay&&pl.A.payDay!==budget().payDay?'<p class="hint">Lúc lưu kế hoạch nhận lương ngày '+pl.A.payDay+', nay là ngày '+budget().payDay+', nên hai bên lệch nhau vài ngày.</p>':'')+'<p class="hint">Tổng tiền còn lại gồm tiền trong tài khoản và trong các quỹ, đã trừ hết nợ thẻ.</p>'+(neg>=0?'<p class="fcwarn">Dự báo hiện tại bắt đầu thiếu tiền từ kỳ '+fmtMY(R[neg].date)+'. Phần thiếu tính thành nợ thẻ, lãi cộng dồn nên càng về sau số lệch càng lớn.</p>':'')+'</div>';
 var same=false,P=o.past;h+='<h2>Các kỳ đã xong</h2>'+(P?'<div class="card fcbox"><p class="hint">Đã xong '+P.n+' trên '+M+' kỳ'+(o.no?', không tính '+o.no+' kỳ chưa so được':'')+'. Số cộng lại của các kỳ này.</p><div class="plt">'+hd('Thực tế')+mid(P.p,P.a)+tr('Khoản khác',P.p.oth,P.a.oth,1)+tr('Để dư các kỳ này',P.P,P.A,1,' sum')+(o.end?tr('Còn lại từ trước đó',o.end.p0,o.end.a0,1)+tr(o.k0===M?(o.no?'Kỳ đang chạy (dự báo) và kỳ chưa so được':'Kỳ đang chạy (dự báo)'):'Các kỳ chưa so được',o.end.pO,o.end.aO,1)+last():'')+'</div></div>':
  '<p class="hint">Chưa có kỳ nào xong. '+(R[1].end>=todayStr()?'Có số thực tế từ khoảng '+fmtD(addDays(R[1].end,1))+'.':'')+(o.no?' Có '+o.no+' kỳ chưa so được.':'')+'</p>');
 var U=o.fut;if(U){same=Math.abs(U.a0-U.p0)<5e4&&Math.abs(U.a1-U.p1)<5e4&&['free','E','FB'].every(function(k){return Math.abs(o.at.a[k]-o.at.p[k])<5e4;})&&PL_F.every(function(k){return Math.abs(U.a[k]-U.p[k])<5e4;});h+='<h2>Các kỳ chưa tới</h2><div class="card fcbox"><p class="hint">'+U.n+' kỳ, từ '+fmtD(U.from)+'. Kế hoạch đã lưu so với dự báo hiện tại'+(o.real?', tính theo giá hôm nay':'')+'.</p>'+(same?'<p>Mọi khoản đều giống kế hoạch.</p><details class="fold"><summary>Xem từng khoản</summary>':'')+'<div class="plt">'+hd('Dự báo')+tr('Tiền lúc bắt đầu<small>gồm quỹ và phần lệch của kỳ đang chạy</small>',U.p0,U.a0,1)+mid(U.p,U.a)+tr('Lãi thẻ',U.p.int,U.a.int,-1)+tr('Khoản khác',U.pO,U.aO,1)+(o.real?tr('Do giá cả tăng',-U.pE,-U.aE,0):'')+last()+'</div>'+(same?'</details>':'')+
   (o.real&&!same?'<p class="hint">Do giá cả tăng: tiền để dành nhiều năm mua được ít hơn, vì app chưa tính lãi tiết kiệm.</p>':'')+'</div>';}
 if(o.long)h+='<details class="fold"><summary>Tổng tiền còn lại cuối mỗi năm</summary><div class="card fcbox"><div class="plt">'+hd('Hiện tại')+R.map(function(r,i){return i&&i<=M&&(i===M||R[i+1].date.slice(0,4)!==r.date.slice(0,4))&&o.cv[i]!=null?tr(r.date.slice(0,4),o.pv[i],o.cv[i],1,' yr'):'';}).join('')+'</div></div></details>';
 return h;}
/* Màn So với kế hoạch */
function subPlans(){var p=plansOf(),pl=planBase(),h=subHeader('So với kế hoạch','Dự báo','forecast');
 if(!pl)return h+'<p class="empty">Chưa lưu kế hoạch nào.<br>Lưu số dự báo hôm nay, khi mỗi kỳ lương xong app sẽ so với thực tế.</p><button class="btn primary" data-act="pl-save">Lưu kế hoạch hôm nay</button><button class="btn ghost" data-act="pl-paste">Lấy lại từ Google Sheet</button>';
 var Q=planPairs(pl),D=Q.filter(function(q){return q.cy&&!q.run&&!q.no;}),R=Q.filter(function(q){return q.run;})[0],N=Q.filter(function(q){return q.no;}),sp=UI.plSpan||(D.length?'k':'12');
 h+='<div class="seg fcspan">'+[['k','Từng kỳ'],['12','1 năm'],['60','5 năm'],['120','10 năm'],['all','Toàn bộ']].map(function(x){return '<button data-act="pl-span" data-v="'+x[0]+'" class="'+(sp===x[0]?'on':'')+'" aria-pressed="'+(sp===x[0])+'">'+x[1]+'</button>';}).join('')+'</div>';
 if(sp!=='k')h+=planRangeView(pl,sp);
 else if(D.length){var i=UI.plI;if(i==null||!(i>=0&&i<D.length))i=D.length-1;UI.plIx=i;h+=planView(planCmp(pl,D[i]),i,D.length);
  if(D.length>1)h+='<h2>Các kỳ đã xong</h2><div class="card">'+D.map(function(q,j){var c=planCmp(pl,q);return '<button class="row'+(j===i?' plon':'')+'" data-act="pl-pick" data-n="'+j+'"><span class="row-main"><span>'+fmtDM(q.cy.from)+' – '+fmtD(q.cy.to)+'</span><small>'+c.say.t+'</small></span><b class="'+(Math.abs(c.d)<PL_NEAR?'':c.d<0?'exp':'inc')+'">'+plSg(c.d)+'</b></button>';}).reverse().join('')+'</div>';}
 else{var n=planRow(pl.rows[1]);h+='<div class="notice col"><b>Chưa có kỳ lương nào để so</b><span>'+(R?'Kỳ '+fmtD(R.cy.from)+' – '+fmtD(R.cy.to)+' đang chạy. Kỳ này xong thì app so ngay ở đây.':'Kỳ đầu tiên so được bắt đầu khoảng '+fmtD(n.date)+', xong khoảng '+fmtD(n.end)+'. Kỳ đang chạy lúc lưu không so vì chỉ còn một phần.')+'</span></div>';}
 if(N.length&&sp==='k')h+='<p class="hint">'+N.map(function(q){return q.no;}).join('<br>')+'</p>';
 h+='<h2>Các bản đã lưu</h2><div class="card">'+p.list.slice().reverse().map(function(x){var on=x.id===pl.id;return '<button class="row" data-act="pl-open" data-id="'+esc(x.id)+'"><span class="pin-n'+(on?' on':'')+'">'+(on?'✓':'')+'</span><span class="row-main"><span>'+esc(planTitle(x))+'</span><small>'+(on?'Đang dùng để so':'Lưu ngày '+fmtD(x.day))+', có số tới '+planTo(x)+'</small></span><span class="chev">›</span></button>';}).join('')+'</div>'+(fcSettings().ry>Number(planEnd(pl).slice(0,4))?'<p class="hint">Bản đang dùng để so chỉ có số tới '+planTo(pl)+'. Muốn có đủ tới năm nghỉ hưu '+fcSettings().ry+' thì lưu bản mới.</p>':'')+
  '<button class="btn" data-act="pl-save">📌 Lưu bản mới hôm nay</button><button class="btn ghost" data-act="pl-paste">Lấy lại từ Google Sheet</button>'+
  '<details class="fold"><summary>Cách so</summary><div class="card prose"><p>Kế hoạch giữ nguyên như lúc lưu. Số thực tế tính từ giao dịch đã ghi, nên sửa giao dịch cũ thì số thực tế đổi theo.</p><p>Hơn hay kém kế hoạch tính theo tổng tiền còn lại: tiền trong tài khoản và trong các quỹ, trừ hết nợ thẻ. Nhờ vậy quẹt thẻ mà chưa tới hạn trả vẫn tính là đã chi.</p><p>Nạp quỹ hay rút quỹ chỉ là chuyển tiền từ chỗ này sang chỗ khác nên không làm tổng thay đổi. Chi thêm một khoản thì tổng giảm, dù khoản đó trả từ quỹ hay từ tài khoản.</p><p>Chi bằng thẻ tính vào kỳ lúc quẹt. Trả nợ thẻ không tính là chi thêm lần nữa.</p><p>Khoản khác gồm cho vay, đi vay, mua vàng, điều chỉnh số dư và lãi thẻ dự kiến.</p><p>Khoản tính sang kỳ khác là khoản trả ở kỳ này nhưng tính vào ngân sách kỳ trước hoặc kỳ sau, ví dụ học phí đóng ngay trước ngày lương.</p></div></details>';
 return h;}
function planView(c,i,n){var r=c.r,a=c.a,m=function(v){return Math.abs(v)<5e4?'0':(v<0?'−':'')+mil(Math.abs(v));};
 /* good: 1 là nhiều hơn thì tốt, −1 là nhiều hơn thì xấu, 0 không tô màu */
 var tr=function(l,p,x,good,cls,act){var d=x-p,k=Math.abs(d)<5e4||!good?'':d*good>0?'inc':'exp',tg=act?'button':'div';return '<'+tg+(act?' data-act="'+act+'"':'')+' class="plr'+(cls||'')+'"><span>'+l+'</span><em>'+m(p)+'</em><em>'+m(x)+'</em><b class="'+k+'">'+plSg(d)+'</b></'+tg+'>';};
 var G=c.G.filter(function(g){return Math.abs(g.a-g.p)>=1e5;}).sort(function(x,y){return Math.abs(y.a-y.p)-Math.abs(x.a-x.p);}).slice(0,3);
 var why=c.why.filter(function(x){return Math.abs(x.v)>=5e4;}),mx=Math.max.apply(null,why.map(function(x){return Math.abs(x.v);}).concat([1]));
 var cd=a.cash-r.cash;
 return '<div class="card fcread"><div class="fcnav"><button data-act="pl-step" data-n="-1" aria-label="Kỳ trước"'+(i?'':' disabled')+'>‹</button><span><b>Kỳ '+fmtD(c.cy.from)+' – '+fmtD(c.cy.to)+'</b><small>So với '+esc(planTitle(planBase()))+'</small></span><button data-act="pl-step" data-n="1" aria-label="Kỳ sau"'+(i<n-1?'':' disabled')+'>›</button></div>'+
  '<p class="plsay '+c.say.c+'">'+c.say.t+'</p>'+(c.say.s?'<p class="hint" style="text-align:center">'+c.say.s+'</p>':'')+
  '<div class="plt"><div class="plr hd"><span></span><em>Kế hoạch</em><em>Thực tế</em><b>Chênh</b></div>'+
  tr('Thu nhập',r.inc,a.inc,1)+tr('Trả nợ vay',r.loan,a.loan,0)+tr('Thiết yếu',r.need,a.need,-1)+tr('Linh hoạt',r.flex,a.flex,-1)+G.map(function(g){return tr(esc(g.n),g.p,g.a,-1,' sub');}).join('')+
  tr('Khoản chi lớn, chi từ quỹ ›'+(r.bigT>=5e5&&a.bigT<r.bigT*0.5?'<small>Đã chi rồi? Chạm để chọn</small>':''),r.bigT,a.bigT,-1,'','pl-big')+(Math.abs(c.oP)>=5e4||Math.abs(c.oA)>=5e4?tr('Khoản khác',c.oP,c.oA,1):'')+(Math.abs(c.sh)>=5e4?tr('Khoản tính sang kỳ khác',0,c.sh,0):'')+
  tr('Để dư trong kỳ',c.P,c.A,1,' sum')+'</div>'+
  '<h3 class="plh">Cuối kỳ</h3><div class="plt">'+tr('Còn lại từ kỳ trước',c.p0,a.tot0,1)+tr('Để dư trong kỳ',c.P,c.A,1)+tr('Tổng tiền còn lại',r.tot,a.tot,1,' sum')+planWhere(tr,r,a)+'</div>'+
  '<h3 class="plh">Tài khoản và thẻ</h3><div class="plt">'+tr('Tiền trong tài khoản',r.cash,a.cash,1)+tr('Nợ thẻ chưa trả',r.owe,a.owe,-1)+'</div>'+
  (a.free-r.free<=-PL_NEAR&&cd>=-1e5?'<p class="fcwarn">Tài khoản không ít hơn kế hoạch, nhưng là vì còn nợ thẻ chưa trả nhiều hơn '+mil(a.owe-r.owe)+'.</p>':'')+
  (why.length?'<h3 class="plh">Vì sao '+(c.d<0?'để dư ít hơn':'để dư nhiều hơn')+' '+mil(Math.abs(c.d))+'</h3><div class="plw">'+why.slice().sort(function(x,y){return Math.abs(y.v)-Math.abs(x.v);}).map(function(x){return '<div><span>'+x.n.charAt(0).toUpperCase()+x.n.slice(1)+'</span><i><u class="'+(x.v<0?'n':'p')+'" style="width:'+(Math.abs(x.v)/mx*50).toFixed(1)+'%"></u></i><b class="'+(x.v<0?'exp':'inc')+'">'+plSg(x.v)+'</b></div>';}).join('')+'</div>':'')+'</div>';}
/* Chọn giao dịch nào là khoản chi lớn của kỳ, để không nằm lẫn trong thiết yếu, linh hoạt */
function planBigPick(){var pl=planBase();if(!pl)return;var D=planPairs(pl).filter(function(q){return q.cy&&!q.run&&!q.no;}),q=D[UI.plIx];if(!q)return;var marks=Object.assign({},plansOf().marks),bd=bDater(),cy=q.cy,ch={};
 var l=liveTx().filter(function(t){if(t.type!=='expense')return false;if(t.fundId)return t.date>=cy.from&&t.date<=cy.to;var d=bd(t);return d>=cy.from&&d<=cy.to&&txNeed(t)!=='NO';}),on=function(t){return !!t.fundId||(ch[t.id]!=null?ch[t.id]:planIsBig(t,q.r,marks));};
 l=l.sort(function(a,b){return (on(b)?1:0)-(on(a)?1:0)||b.amount-a.amount;}).slice(0,25);
 var body=function(){return l.map(function(t){return '<button class="row" data-pick="'+esc(t.id)+'"'+(t.fundId?' disabled':'')+'><span class="pin-n'+(on(t)?' on':'')+'">'+(on(t)?'✓':'')+'</span><span class="row-main"><span>'+esc(t.categoryId?catPath(t.categoryId):'Chưa phân loại')+'</span><small>'+fmtDM(t.date)+(t.fundId?' · từ '+esc(fundName(t.fundId)):'')+(t.note?' · '+esc(t.note):'')+'</small></span><b>'+grp(t.amount)+'</b></button>';}).join('');};
 var el=document.createElement('div');el.className='modal pull';el.innerHTML='<div class="modal-box"><h3>Khoản chi lớn trong kỳ</h3><p>'+(q.r.bigs.length?'Kế hoạch có: '+q.r.bigs.map(function(b){return esc(b[0])+' '+mil(b[1]);}).join(', ')+'.':'Kế hoạch kỳ này không có khoản chi lớn nào.')+'</p><p class="hint">Chọn khoản nào là chi lớn thì khoản đó không tính vào thiết yếu, linh hoạt ở bảng so. Ngân sách không đổi. Khoản trả từ quỹ luôn nằm ở đây.</p><div class="card" id="plb">'+(body()||'<p class="empty">Kỳ này chưa có khoản chi nào.</p>')+'</div><div class="modal-actions pin-act"><span class="sp"></span><button class="btn ghost" data-m="cancel">Hủy</button><button class="btn primary" data-m="ok">Lưu</button></div></div>';
 $('#layers').appendChild(el);el.addEventListener('click',function(e){var b=e.target.closest('[data-pick]');if(b){var t=l.filter(function(x){return x.id===b.getAttribute('data-pick');})[0];if(t&&!t.fundId){ch[t.id]=on(t)?0:1;var y=$('.modal-box',el).scrollTop;$('#plb',el).innerHTML=body();$('.modal-box',el).scrollTop=y;}return;}
  if(e.target.closest('[data-m="cancel"]')||e.target===el)return el.remove();if(e.target.closest('[data-m="ok"]'))plansSave({marks:Object.assign(marks,ch)}).then(function(){el.remove();render();},function(){toast('Không lưu được',true);});});}
/* Xem một bản đã lưu: các giả định lúc đó, dùng làm mốc hoặc xóa */
function planOpen(id){var p=plansOf(),x=p.list.filter(function(q){return q.id===id;})[0];if(!x)return;var A=x.A,on=planBase()===x,kv=function(l,v){return '<div class="kv"><span>'+l+'</span><b>'+v+'</b></div>';},R=planRows(x),Y=R.length>13?R.filter(function(r,i){return i&&(i===R.length-1||R[i+1].date.slice(0,4)!==r.date.slice(0,4));}):[];
 var h=kv('Lương mỗi kỳ',mil(A.salary))+(A.tet?kv('Thưởng Tết','tháng '+A.tetMonth+': '+mil(A.tet)):'')+(A.oth?kv('Thưởng khác','tháng '+A.othMonth+': '+mil(A.oth)):'')+kv('Thiết yếu',mil(A.need))+kv('Linh hoạt',mil(A.flex))+(A.emergency?kv('Nạp quỹ khẩn cấp',mil(A.emergency)):'')+(A.funds||[]).map(function(f){return kv('Nạp '+esc(f.name),mil(f.per));}).join('')+
  (A.bigs||[]).map(function(b){return kv(esc(b.name)+'<small style="display:block">'+(b.date?fmtD(b.date):ymText(b.ym))+', '+fcBigEvery(b.every).toLowerCase()+(b.fund?', từ '+esc(b.fund):'')+'</small>',mil(b.amount));}).join('')+(A.changes||[]).map(function(c){return kv(esc(c.name)+'<small style="display:block">từ '+ymText(c.ym)+'</small>',mil(c.before)+' → '+mil(c.after));}).join('')+
  (A.raisePct?kv('Tăng lương',fcPct(A.raisePct)+', '+fcEvery(A.raiseEvery).toLowerCase()):'')+(A.inflPct?kv('Giá cả tăng mỗi năm',fcPct(A.inflPct)):'');
 var el=document.createElement('div');el.className='modal pull';el.innerHTML='<div class="modal-box"><h3>'+esc(planTitle(x))+'</h3><p>Lưu ngày '+fmtD(x.day)+', có số của <b>'+(R.length-1)+' kỳ lương, tới '+planTo(x)+'</b>. Bản này không đổi theo ngân sách hay giao dịch ghi sau.</p><h2>Giả định lúc lưu</h2><div class="card">'+h+'</div><h2>Tiền trong tài khoản, '+Math.min(12,R.length-1)+' kỳ đầu</h2><div class="card">'+R.slice(1,13).map(function(r){return kv('Kỳ lương '+fmtD(r.date),(r.cash<0?'−':'')+mil(Math.abs(r.cash)));}).join('')+'</div>'+
  (Y.length?'<h2>Cuối mỗi năm, tới '+planTo(x)+'</h2><div class="card">'+Y.map(function(r){var v=r.cash/(A.inflPct?r.gr:1);return kv(r.date.slice(0,4),(v<0?'−':'')+milT(Math.abs(v)));}).join('')+'</div>'+(A.inflPct?'<p class="hint">Các năm tính theo giá hôm nay, giống biểu đồ Dự báo khi xem từ 5 năm.</p>':''):'')+
  (on?'':'<button class="btn primary fcwide" data-m="base">Dùng bản này để so</button><p class="hint">Đổi bản để so thì kết quả của các kỳ đã xong cũng tính lại theo bản này.</p>')+'<div class="modal-actions pin-act"><button class="btn danger" data-m="del">Xóa bản này</button><span class="sp"></span><button class="btn ghost" data-m="cancel">Đóng</button></div></div>';
 $('#layers').appendChild(el);el.addEventListener('click',function(e){var b=e.target.closest('[data-m]');if(!b){if(e.target===el)el.remove();return;}var m=b.getAttribute('data-m');if(m==='cancel')return el.remove();
  if(m==='base')return plansSave({base:x.id}).then(function(){UI.plI=null;el.remove();toast('Đã đổi bản để so');render();},function(){toast('Không lưu được',true);});
  if(m==='del')confirmBox('Xóa '+esc(planTitle(x))+'?','Xóa rồi thì không so với bản này được nữa. Dòng của bản này trên Google Sheet cũng mất ở lần đồng bộ tới.','Xóa').then(function(ok){if(!ok)return;var l=plansOf().list.filter(function(q){return q.id!==x.id;});plansSave({list:l,base:on?(l.length?l[l.length-1].id:''):plansOf().base}).then(function(){UI.plI=null;el.remove();toast('Đã xóa');render();},function(){toast('Không lưu được',true);});});});}
/* Dán lại bản đã đồng bộ lên Google Sheet (tab CaiDat), dùng khi đổi máy mà không có file sao lưu */
function planPaste(){openForm({title:'Lấy lại từ Google Sheet',text:'Mở Google Sheet của Sổ Tiền, tab CaiDat, tìm dòng bắt đầu bằng "Kế hoạch đã lưu". Chép ô bên phải rồi dán vào đây. Bản dài nằm ở nhiều ô, có ghi ô 1/2, ô 2/2: chép hết các ô đó rồi dán chung một lần.',focus:false,saveLabel:'Lấy lại',fields:[{key:'t',label:'Nội dung ô',type:'textarea',value:''}],onSave:function(v){
 var q=planParse(v.t),x=q.x;if(q.two)return toast('Đang có ô của hai bản khác nhau, mỗi lần chỉ dán một bản',true),false;if(q.miss)return toast('Bản này có '+q.n+' ô, còn thiếu ô '+q.miss.join(', '),true),false;if(!planOk(x))return toast('Nội dung chưa đúng, hãy chép trọn ô',true),false;
 var p=plansOf();if(p.list.some(function(q){return q.id===x.id;}))return toast('Bản này đã có trong app',true),false;if(p.list.length>=PL_MAX)return toast('Đã có '+PL_MAX+' bản. Xóa bớt bản cũ trước',true),false;
 var l=p.list.concat([x]).sort(function(a,b){return a.at<b.at?-1:1;});return plansSave({list:l,base:p.base||x.id}).then(function(){toast('Đã lấy lại kế hoạch');render();});}});}
/* Nhắc nhẹ ở Trang chủ trong 10 ngày đầu kỳ lương, mỗi kỳ một lần tới khi lưu hoặc bỏ qua */
function planNotice(){if(!(budget().salary>0))return '';var cy=cycleAt(),p=plansOf();if(cy.late||p.seen===cy.from||dayDiff(cy.from,todayStr())>9)return '';if(p.list.some(function(x){return x.day>=cy.from;}))return '';
 var pl=planBase(),c=null;if(pl){var D=planPairs(pl).filter(function(q){return q.cy&&!q.run&&!q.no;}),z=D[D.length-1];if(z&&z.cy.to===addDays(cy.from,-1))c=planCmp(pl,z);}
 return '<div class="notice col"><b>📌 '+(c?'Kỳ vừa xong: '+c.say.t:'Lưu kế hoạch cho kỳ lương mới?')+'</b><span>'+(c?'Anh có thể lưu thêm một bản kế hoạch theo số hôm nay.':'Giữ lại số dự báo hôm nay để sau này so với thực tế.')+'</span><div class="btnrow" style="margin-top:4px">'+(c?'<button class="btn sm" data-act="more" data-sub="plans">Xem so sánh</button>':'')+'<button class="btn sm'+(c?'':' primary')+'" data-act="pl-save">Lưu kế hoạch</button><button class="btn sm ghost" data-act="pl-skip">Bỏ qua</button></div></div>';}
/* Tiền dư, tiền thưởng chảy qua các chặng nào */
function fcSteps(F){
 var fs=F.fs,b=F.b;var node=function(ic,t,s,c){return '<span class="fcn1'+(c?' '+c:'')+'"><i>'+ic+'</i><b>'+t+'</b><small>'+s+'</small></span>';},ar='<span class="fcar">›</span>';
 var card=F.card0>0?node('💳','Trả nợ thẻ','còn '+mil(F.card0),'now'):node('✅','Trả nợ thẻ','đã hết nợ','ok');
 var done=F.Et>0&&F.E0>=F.Et;var em=node(done?'✅':'🛟','Quỹ khẩn cấp',done?'đã đủ '+mil(F.Et):b.emergency>0?mil(b.emergency)+' mỗi kỳ'+(F.Et?', tới '+mil(F.Et):''):'chưa đặt mức nạp',done?'ok':F.card0>0?'':'now');
 var h='<div class="card fcflow"><div class="fcft">💵 Lương còn dư mỗi kỳ</div><div class="fcfr">'+card+ar+em+ar+node('💰','Để dư','trả trước khoản vay nếu muốn',done&&!(F.card0>0)?'now':'')+'</div>';
 var bn=[];if(fs.tet)bn.push('Tết '+mil(fs.tet)+', tháng '+fs.tetMonth);if(fs.oth)bn.push('Khác '+mil(fs.oth)+', tháng '+fs.othMonth);
 if(bn.length)h+='<div class="fcft">🎁 Thưởng <small>'+bn.join(' · ')+'</small></div><div class="fcfr">'+node('💳','Trả nợ thẻ','')+ar+node('📅','Khoản có ngày','không hoãn được')+ar+node('🛟','Quỹ khẩn cấp','')+ar+node('🫙','Còn lại','hoãn được, để dành')+'</div>';
 if(F.Et>0||F.E0>0||F.rows.some(function(r){return r.E>0;}))h+='<p class="fcover">🛟 Kỳ nào thiếu tiền: thôi nạp quỹ, hoãn khoản hoãn được, lấy phần thừa của các quỹ, rồi tới quỹ khẩn cấp. Hết quỹ mới thành nợ thẻ.</p>';
 return h+'</div>';
}
function fcAssume(F){
 var fs=F.fs,b=F.b;var row=function(act,ic,t,s,v,x){return '<button class="row" data-act="'+act+'"'+(x||'')+'><span class="row-ic">'+ic+'</span><span class="row-main"><span>'+t+'</span>'+(s?'<small>'+s+'</small>':'')+'</span>'+(v?'<b class="fcv">'+v+'</b>':'')+'<span class="chev">›</span></button>';};
 var yr=fs.bigs.reduce(function(s,c){return s+(c.every?c.amount/c.every:0);},0);
 return '<div class="card menu">'+
  row('budget-edit','💵','Lương và ngân sách mỗi kỳ','Thiết yếu '+mil(b.need)+' · Linh hoạt '+mil(b.flex),mil(b.salary))+
  (function(){var u=realSpend();return row('fc-real','🧾','Mức chi thật mỗi kỳ',u.ok?'Thiết yếu '+mil(u.TY)+' · Linh hoạt '+mil(u.LH)+(u.rare>0?'<br>'+(u.rareOn?'Đã gồm ':'Chưa gồm ')+mil(u.rare)+' khoản không thường xuyên':'')+'<br>Dùng cho đường xám, tính lại sau mỗi kỳ lương. Chạm để xem từng kỳ':'Cần 3 kỳ lương đã xong, hiện có '+u.n+'. Đủ 3 kỳ thì có đường xám trên biểu đồ',u.ok?mil(u.TY+u.LH):'');})()+
  row('fc-raise','📈','Tăng lương định kỳ',fs.raisePct>0?fcEvery(fs.raiseEvery)+' một lần, '+(F.raises.length?'lần tới '+fmtMY(F.raises[0].date):'chưa tới trong thời gian đang xem'):'Chưa đặt',fs.raisePct>0?'+'+fcPct(fs.raisePct):'')+
  F.chg.map(function(x){var c=x.c;return row(x.past?'fc-due':'fc-chg',c.after<c.before?'✂️':'🔺',esc(c.name),x.past?'<span class="exp">Đã tới kỳ '+ymText(c.ym)+'. Chạm để cập nhật ngân sách</span>':'Từ kỳ lương '+ymText(c.ym)+(x.date?'':' (ngoài thời gian đang xem)'),mil(c.before)+' → '+mil(c.after),' data-id="'+esc(c.id)+'"');}).join('')+
  row('fc-chg','➕','Thêm khoản chi sẽ thay đổi','Ví dụ: học phí từ năm học sau giảm còn 3 tr')+
  F.bigs.map(function(x){var c=x.c;return row(x.past?'fc-bigdue':'fc-big',fcBigIc(c.name),esc(c.name),x.past&&!(c.date>todayStr())?'<span class="exp">Đã tới '+(c.date?'ngày '+fmtD(c.date):'kỳ '+ymText(c.ym))+', chưa xác nhận đã chi</span>':fcBigEvery(c.every)+', '+(c.every?'lần tới ':'')+(c.date?fmtD(c.date):'kỳ lương '+ymText(c.ym))+penAdjTxt(c)+(x.def&&!x.date?' (chưa đủ tiền trong thời gian đang xem)':x.date||x.past?'':' (ngoài thời gian đang xem)')+(c.flex?' · hoãn được':'')+' · '+(x.s?esc(x.s.f.name):'Tiền dư'),mil(c.amount),' data-id="'+esc(c.id)+'"');}).join('')+
  row('fc-bignew','➕','Thêm khoản chi lớn',yr>0?'Các khoản lặp lại tính đều ra khoảng '+mil(yr)+' mỗi năm':'Ví dụ: du lịch mỗi năm, đổi điện thoại, sửa nhà')+
  row('fc-infl','🛒','Giá cả tăng',fs.inflPct>0?'Chi tiêu tăng đều theo mức này mỗi năm':'Chưa đặt: chi tiêu giữ nguyên suốt'+(F.n>24?', xem xa sẽ đẹp hơn thực tế':''),fs.inflPct>0?'+'+fcPct(fs.inflPct):'')+
  row('fc-edit','🎁','Thưởng',fs.tet||fs.oth?[fs.tet?'Tết '+mil(fs.tet)+' (tháng '+fs.tetMonth+')':'',fs.oth?'Khác '+mil(fs.oth)+' (tháng '+fs.othMonth+')':''].filter(Boolean).join(' · '):'Chưa tính thưởng')+
  row('fc-retire','🌴','Nghỉ hưu, lương hưu',F.PN?'Nghỉ làm '+ymT(F.PN.A.stop)+(F.PN.cA.amt>0?', lương hưu từ '+ymT(F.PN.cA.start):', chưa đủ năm đóng để có lương hưu'):(fs.birthY&&fs.retireAge?'Nghỉ lúc '+fs.retireAge+' tuổi, năm '+(fs.birthY+fs.retireAge)+'. ':'')+'Chạm để khai và ước tính lương hưu',F.PN&&F.PN.cA.amt>0?milT(F.PN.cA.real):'')+(F.PN?row('pen-sp','🧺','Chi khi nghỉ hưu',penAdjN(F.PN.C,F.PN)?'Đã chỉnh '+penAdjN(F.PN.C,F.PN)+' khoản, từ '+ymT(ymAdd(F.PN.last,1)):'Bỏ hoặc bớt từng khoản từ '+ymT(ymAdd(F.PN.last,1))):'')+'</div>';
}
function fcRows(F){
 var dueTxt=function(l,sh,g){return l&&l.length?'<small>Đến hạn: '+l.map(function(x){return esc(x.r.name)+' '+mil(x.r.amount/(F.real&&g||1))+' ('+fmtDM(x.occ)+')';}).join(', ')+'</small>'+(sh>0?'<small class="exp">Quỹ thiếu '+mil(sh)+', lấy từ tiền dư</small>':''):'';};
 var bigTxt=function(l){return l.map(function(x){return '<small>'+fcBigIc(x.name)+' '+esc(x.name)+' '+mil(x.amt)+': '+fcBigSrc(x)+'</small>';}).join('');};
 var one=function(r){return '<div class="row"><span class="row-main"><span>Kỳ '+fmtD(r.date)+(r.bonus?' · '+r.bonusName+' '+mil(r.bonus):'')+'</span><small>'+(r.sh>=1?'Thiếu tiền '+mil(r.sh):'Trong tài khoản '+mil(r.cash)+(r.U>=5e4?' · Để trả thẻ '+mil(r.U)+', '+fcFree(r.free-r.card):''))+' · Quỹ khẩn cấp '+mil(r.E)+' · Dư nợ vay '+mil(r.loans)+'</small>'+(r.skip>=5e4?'<small>Bớt nạp quỹ '+mil(r.skip)+' vì không đủ tiền</small>':'')+(r.wait&&r.wait.length?'<small class="exp">Hoãn: '+r.wait.map(function(w){return esc(w.name)+' '+mil(w.amt);}).join(', ')+'</small>':'')+(r.fromS+r.fromL>0?'<small class="exp">Lấy '+mil(r.fromS+r.fromL)+' từ các quỹ để bù phần thiếu</small>':'')+(r.fromE>0?'<small class="exp">Rút quỹ khẩn cấp '+mil(r.fromE)+' để bù phần thiếu</small>':'')+(r.sinks&&r.sinks.length?'<small>'+r.sinks.map(function(s){return esc(s.name)+' '+mil(s.bal);}).join(' · ')+'</small>':'')+dueTxt(r.dues,r.short,r.gr)+bigTxt(r.bigs)+'</span><span class="tx-amt'+(r.net<0?' exp':'')+'">'+mil(r.net)+'</span></div>';};
 var first=F.dues0&&F.dues0.length||F.big0.list.length?'<div class="row"><span class="row-main"><span>Từ nay tới '+fmtD(F.cy.to)+'</span>'+dueTxt(F.dues0,F.short0)+bigTxt(F.big0.list)+'</span></div>':'';
 if(F.n<=24)return '<div class="card">'+first+F.rows.map(one).join('')+'</div>';
 var ys=[],m={};F.rows.forEach(function(r){var y=r.date.slice(0,4);if(!m[y]){m[y]=[];ys.push(y);}m[y].push(r);}); /* xem dài: gộp theo năm, bấm để mở từng kỳ */
 return '<div class="card">'+first+ys.map(function(y){var z=m[y][m[y].length-1],v=z.free-z.card;return '<details class="kvd"><summary class="kv"><span><span class="ar"></span>Năm '+y+'<small style="display:block;padding-left:16px">'+(z.sh>=1?'Thiếu '+milT(z.sh):'Trong tài khoản '+milT(z.cash)+(z.U>=5e4?', '+fcFree(v):''))+' · Quỹ khẩn cấp '+milT(z.E)+' · Quỹ khác '+milT(fcOther(z))+'</small></span><b class="'+(z.net<0?'exp':'')+'">'+milT(z.net)+'</b></summary>'+m[y].map(one).join('')+'</details>';}).join('')+'</div>';
}
function fcNotes(F){
 var fs=F.fs,b=F.b;var L=[];
 if(F.hist)L.push('Đường xám: chi theo mức chi thật, lấy mức ở giữa của '+F.hist.n+' kỳ lương đã xong gần nhất (tổng Thiết yếu và Linh hoạt, không gồm chi từ quỹ). Mỗi khi xong một kỳ lương, app thêm kỳ đó và bỏ kỳ cũ nhất. Các mốc, bảng và tài sản ròng bên dưới đều theo đường xanh.');
 L.push('Đường xanh: mỗi kỳ chi đúng ngân sách và trả khoản vay theo lịch. Khoản vay trả xong thì tiền đó thành tiền dư.');
 if(F.rates.length)L.push('Lãi thẻ tính trên phần còn thiếu, trả thẻ lãi cao trước: '+F.rates.slice().reverse().map(function(x){return esc(x.name)+' '+fcPct(x.apr)+'/năm'+(x.est?' (ước tính, chưa khai lãi suất)':'');}).join('; ')+(F.rateM?'. Phần thiếu nhiều hơn nợ hôm nay thì tính theo '+esc(F.rateM.name)+' '+fcPct(F.rateM.apr)+'/năm'+(F.rateM.use?', thẻ hay quẹt nhất':''):'')+'. Tổng lãi '+mil(F.cardInt)+'.');
 else if(F.rateM&&F.rows.some(function(r){return r.sh>0;}))L.push('Lãi thẻ tính trên phần còn thiếu theo '+esc(F.rateM.name)+' '+fcPct(F.rateM.apr)+'/năm'+(F.rateM.est?' (ước tính, chưa khai lãi suất)':'')+(F.rateM.use?', thẻ hay quẹt nhất':', thẻ có lãi cao nhất')+'. Tổng lãi '+mil(F.cardInt)+'.');
 else if(F.rows.some(function(r){return r.sh>0;}))L.push('Chưa tính lãi trên phần thiếu tiền.');
 L.push('Thẻ trả theo hạn sao kê, sớm hơn hạn ngân hàng 2 ngày làm việc (không tính cuối tuần, ngày lễ). Nợ đang có chia theo hạn từng thẻ và lịch trả góp.'+(F.hasW?' Phần sẽ quẹt ước tính theo tỷ lệ quẹt thẻ thường thấy ở tối đa 6 kỳ trước, trừ vào ngân sách ngay kỳ quẹt và trả ở kỳ có hạn, nên không bị trừ hai lần.':' Chưa đủ 3 kỳ để ước tính phần sẽ quẹt nên coi như trả ngay.'));
 L.push('Tiền trong tài khoản (đường liền) gồm cả phần đã quẹt thẻ mà chưa tới hạn trả. Tiền dư, tức còn dư thật (đường chấm), là phần còn lại sau khi trừ hết nợ thẻ. Thiếu tiền là khi tới hạn mà tài khoản không đủ trả. App chỉ dùng tiền dư để nạp quỹ, mua khoản hoãn được và trả trước khoản vay.');
 L.push('Kỳ trả vay quá hạn chưa ghi được trừ ngay ở kỳ này.');
 if(F.sp)L.push('Mỗi kỳ nạp '+mil(F.sp)+' vào quỹ chi không thường xuyên, ngoài thiết yếu và linh hoạt. Kỳ nào không đủ tiền thì nạp ít lại hoặc không nạp.');
 L.push('Khoản định kỳ gắn quỹ trừ vào quỹ khi đến hạn, quỹ thiếu thì lấy từ tiền dư. Các khoản chi khác từ quỹ (như chi Tết) chỉ được tính khi đã khai ở Khoản chi lớn, Khoản định kỳ, hoặc mục Chưa biết trước ở màn từng quỹ. Mục Chưa biết trước trừ từ quỹ mỗi kỳ, từ kỳ lương tới, sau các khoản đã khai và chỉ trừ tới khi quỹ hết.');
 if(fs.bigs.length)L.push('Khoản chi lớn nhập theo giá hôm nay, tăng theo mức giá cả tăng, trừ vào kỳ lương đã chọn. Quỹ được chọn trả trước, thiếu thì lấy từ tiền dư. Khoản hoãn được: tới ngày mà quỹ và tiền dư không đủ thì dời sang kỳ sau.');
 L.push('Nhận lương xong mà vẫn thiếu tiền thì lần lượt: thôi nạp quỹ, lấy phần thừa của quỹ có khoản tới hạn (số dư trừ mọi khoản 12 kỳ tới), lấy quỹ để dành chưa gắn khoản nào, rút quỹ khẩn cấp; hết quỹ mới thành nợ thẻ và tính lãi. Quỹ Tết và tiền dành cho khoản sắp tới hạn không bị lấy. Các kỳ sau hết thiếu rồi mới nạp lại quỹ. Thẻ tới hạn mà không đủ tiền trả cũng tính là thiếu tiền, vì lãi thẻ cao.');
 if(fs.tet||fs.oth)L.push('Thưởng nhận lại hằng năm với số tiền không đổi.');
 L.push('Tăng lương áp vào lương; giá cả tăng áp vào thiết yếu, linh hoạt và khoản chi lớn. Mức nạp quỹ, thưởng và khoản định kỳ gắn quỹ giữ nguyên.');
 if(F.PN)L.push('Phần Lương hưu đã khai: có lương tới hết tháng '+ymT(F.PN.A.stop)+', sau đó thôi lương và thưởng, tới tháng đủ tuổi thì cộng lương hưu. Khi mọi người đã nghỉ làm thì chi theo mức ở màn Lương hưu, mục Chi khi nghỉ hưu. Sau khi có người nghỉ làm, phần thiếu không bị tính lãi thẻ.');
 L.push('Tiền dư để yên, không tính lãi gửi tiết kiệm hay đầu tư. Lãi suất vay giữ như hiện nay.');
 return '<div class="card prose">'+L.map(function(x){return '<p>'+x+'</p>';}).join('')+'</div>';
}
/* Sửa từng giả định: chỉ ghi phần vừa đổi, giữ nguyên phần còn lại */
function fcSave(p){return setSetting('forecast',Object.assign({},S.settings.forecast||{},p)).then(function(){render();});}
function fcForm(){var fs=fcSettings();
 openForm({title:'Thưởng',text:'Nhập số tiền thực nhận. Để 0 nếu chưa biết.',focus:false,fields:[{key:'tet',label:'Thưởng Tết',type:'money',value:fs.tet},{key:'tetMonth',label:'Nhận thưởng Tết vào',type:'select',value:String(fs.tetMonth),options:fcMonths([12,1,2])},{key:'oth',label:'Thưởng khác trong năm',type:'money',value:fs.oth},{key:'othMonth',label:'Nhận thưởng khác vào',type:'select',value:String(fs.othMonth),options:fcMonths([3,4,5,6,7,8,9,10,11])}],
  onSave:function(v){return fcSave({tet:v.tet,tetMonth:Number(v.tetMonth)||1,oth:v.oth,othMonth:Number(v.othMonth)||8});}});}
/* Chọn khoản chi một lần để bỏ ra khỏi mức chi thật */
/* 2.19: mỗi khoản lớn có 3 cách tính, chạm để đổi: Tính mỗi kỳ, Lâu lâu mới có, Bỏ hẳn. Khoản app thấy đã tính riêng có thêm lựa chọn đó */
function fcRealPick(){
 var u=realSpend();if(!u.ps.length)return toast('Chưa có kỳ lương nào đã xong để tính',true);var kind=Object.assign({},u.kind),on=u.rareOn,bd=bDater();var lo=u.pa[u.pa.length-1].from,l6=u.ps[u.ps.length-1].from,hi=u.ps[0].to;
 var NAME={k:'Tính mỗi kỳ',r:'Lâu lâu mới có',x:'Bỏ hẳn',d:'Đã tính riêng'},of=function(id){return kind[id]||'k';};
 var l=liveTx().filter(function(t){if(t.type!=='expense'||t.fundId||t.overFund||txNeed(t)==='NO')return false;var d=bd(t);return d>=lo&&d<=hi&&(d>=l6||!!u.auto[t.id]||of(t.id)!=='k');}).sort(function(a,b){return (of(b.id)!=='k'?1:0)-(of(a.id)!=='k'?1:0)||b.amount-a.amount;});l=l.slice(0,Math.max(20,l.filter(function(t){return of(t.id)!=='k';}).length));
 var pack=function(){var f=S.settings.forecast||{},o={rareTx:[],keepTx:[],skipTx:[],rareOn:on},vis={};l.forEach(function(t){vis[t.id]=1;});
  ['rareTx','keepTx','skipTx'].forEach(function(q){(Array.isArray(f[q])?f[q]:[]).forEach(function(id){if(!vis[id])o[q].push(id);});}); /* khoản ngoài danh sách đang xem giữ nguyên lựa chọn cũ */
  l.forEach(function(t){var k=of(t.id),a=u.auto[t.id]||'k';if(k!==a)o[k==='r'?'rareTx':k==='k'?'keepTx':'skipTx'].push(t.id);});return o;};
 var el=document.createElement('div');el.className='modal pull';
 var body=function(){return l.map(function(t){var k=of(t.id);return '<button class="row" data-pick="'+esc(t.id)+'"><span class="row-ic">'+esc(catIcon(t.categoryId)||'•')+'</span><span class="row-main"><span>'+esc(t.categoryId?catPath(t.categoryId):'Chưa phân loại')+'</span><small>'+fmtDM(t.date)+(t.note?' · '+esc(t.note):'')+'</small></span><span class="fcr-r"><b>'+grp(t.amount)+'</b><small class="fck '+k+'">'+NAME[k]+'</small></span></button>';}).join('');};
 /* tính lại ngay theo lựa chọn đang chạm, chưa lưu */
 var head=function(){var old=S.settings.forecast,v;S.settings.forecast=Object.assign({},old,pack());try{v=realSpend();}finally{S.settings.forecast=old;}
  if(!v.ok)return '<p>Mới có '+v.n+' kỳ đã xong, cần 3 kỳ.</p>';
  return '<div class="card">'+v.rows.map(function(x){return '<div class="kv"><span>'+fmtDM(x.from)+' – '+fmtDM(x.to)+(x.rare>0?'<small style="display:block">và '+mil(x.rare)+' khoản lâu lâu mới có</small>':'')+'</span><b>'+mil(x.TY+x.LH)+'</b></div>';}).join('')+
   '<div class="kv"><span>Mức ở giữa mỗi kỳ</span><b>'+mil(v.base)+'</b></div><button class="kv fcr-on" data-m="rare" aria-pressed="'+on+'"><span>'+(on?'☑':'☐')+' Cộng khoản lâu lâu mới có<small style="display:block">'+v.rareN+' khoản, chia đều '+v.pa.length+' kỳ gần nhất</small></span><b>'+mil(v.rare)+'</b></button>'+
   '<div class="kv"><span><b>Dùng cho đường xám</b><small style="display:block">Thiết yếu '+mil(v.TY)+' · Linh hoạt '+mil(v.LH)+'</small></span><b>'+mil(v.TY+v.LH)+'</b></div></div>';};
 el.innerHTML='<div class="modal-box"><h3>Mức chi thật mỗi kỳ</h3><div id="fcr-head">'+head()+'</div><p>Các khoản lớn nhất trong những kỳ trên. Chạm một khoản để đổi cách tính.</p><p class="hint"><b>Lâu lâu mới có</b>: khoản lớn bất thường, hoặc khoản có dấu Không thường xuyên. Không lặp lại mỗi kỳ, chỉ tính trung bình khi bật ở trên. <b>Bỏ hẳn</b>: sẽ không chi nữa. <b>Đã tính riêng</b>: đã có trong khoản chi lớn, khoản trả từ quỹ, hoặc khoản định kỳ đang tạm dừng.</p><div class="card" id="fcr-list">'+body()+'</div><div class="modal-actions pin-act"><span class="sp"></span><button class="btn ghost" data-m="cancel">Hủy</button><button class="btn primary" data-m="ok">Lưu</button></div></div>';
 $('#layers').appendChild(el);
 el.addEventListener('click',function(e){var b=e.target.closest('[data-pick]');
  if(b){var id=b.getAttribute('data-pick'),seq=u.auto[id]==='d'?['d','k','r','x']:['k','r','x'];kind[id]=seq[(seq.indexOf(of(id))+1)%seq.length];var y=$('.modal-box',el).scrollTop;$('#fcr-list',el).innerHTML=body();$('#fcr-head',el).innerHTML=head();$('.modal-box',el).scrollTop=y;return;}
  if(e.target.closest('[data-m="rare"]')){on=!on;$('#fcr-head',el).innerHTML=head();return;}
  if(e.target.closest('[data-m="cancel"]')||e.target===el)return el.remove();
  if(e.target.closest('[data-m="ok"]'))fcSave(pack()).then(function(){el.remove();toast('Đã lưu');},function(){toast('Không lưu được',true);});});
}
function fcRaiseForm(){var fs=fcSettings();var ym=fs.raiseYm||fcNextYm();
 openForm({title:'Tăng lương định kỳ',text:'Tính trên lương '+mil(budget().salary)+' đang đặt ở Ngân sách. Để 0 nếu không tính.',focus:false,fields:[{key:'pct',label:'Mỗi lần tăng (%)',type:'decimal',value:fs.raisePct||''},{key:'every',label:'Bao lâu tăng một lần',type:'select',value:String(fs.raiseEvery),options:[['1','Mỗi năm'],['2','2 năm'],['3','3 năm'],['5','5 năm']]},{key:'m',label:'Lần tăng tới',type:'select',value:String(Number(ym.slice(5,7))),options:fcMonths(FCM)},{key:'y',label:'Năm',type:'select',value:ym.slice(0,4),options:fcYears(ym.slice(0,4))}],
  onSave:function(v){if(!(v.pct>=0&&v.pct<=50))return toast('Mức tăng từ 0 đến 50%',true),false;var q=v.y+'-'+pad(Number(v.m));if(v.pct>0&&q<fcNextYm()&&q!==fs.raiseYm)return toast('Chọn từ kỳ lương '+ymText(fcNextYm())+' trở đi',true),false;return fcSave({raisePct:v.pct,raiseEvery:Number(v.every)||1,raiseYm:q});}});}
function fcInflForm(){openForm({title:'Giá cả tăng mỗi năm',text:'Thiết yếu, linh hoạt và khoản chi lớn sẽ tăng dần theo mức này. Tham khảo: giá tiêu dùng cả nước tăng 3,63% năm 2024 và 3,31% năm 2025. Để 0 nếu không tính.',focus:false,fields:[{key:'pct',label:'Mỗi năm tăng (%)',type:'decimal',value:fcSettings().inflPct||''}],
 onSave:function(v){if(!(v.pct>=0&&v.pct<=30))return toast('Mức tăng từ 0 đến 30%',true),false;return fcSave({inflPct:v.pct});}});}
function fcRetireForm(go){var fs=fcSettings();
 openForm({title:'Nghỉ hưu',text:'Dùng để tính dự báo tới hết năm nghỉ hưu.',focus:false,fields:[{key:'by',label:'Năm sinh',type:'number',value:fs.birthY||''},{key:'age',label:'Tuổi dự định nghỉ hưu',type:'number',value:fs.retireAge||''}],
  onSave:function(v){var y=parseYMD(todayStr()).getFullYear(),e=v.by+v.age;if(!(v.by>=1930&&v.by<=y-15&&v.by%1===0))return toast('Nhập năm sinh đủ 4 số',true),false;if(!(v.age>=30&&v.age<=80&&v.age%1===0))return toast('Nhập tuổi nghỉ hưu từ 30 đến 80',true),false;if(e<=y||e>y+50)return toast('Năm nghỉ hưu là '+e+', cần sau năm nay và trong 50 năm tới',true),false;
   var p={birthY:v.by,retireAge:v.age};if(go)p.span='retire';return fcSave(p);}});}
function fcChgForm(id){
 var fs=fcSettings(),c=fs.changes.filter(function(x){return x.id===id;})[0]||null,b=budget();var ym=c?c.ym:fcNextYm();
 var its=c?[]:Object.keys(b.items).map(function(k){return [k,catPath(k)+' ('+mil(b.items[k])+')'];});var fl=[];
 if(its.length)fl.push({key:'cat',label:'Lấy từ hạng mục trong ngân sách',type:'select',value:'',options:[['','Tự nhập']].concat(its)});
 fl.push({key:'name',label:'Tên khoản chi',value:c?c.name:'',placeholder:'Ví dụ: Học phí'},{key:'before',label:'Mỗi kỳ đang chi',type:'money',value:c?c.before:0},{key:'after',label:'Sau đó mỗi kỳ còn',type:'money',value:c?c.after:0},{key:'m',label:'Bắt đầu từ',type:'select',value:String(Number(ym.slice(5,7))),options:fcMonths(FCM)},{key:'y',label:'Năm',type:'select',value:ym.slice(0,4),options:fcYears(ym.slice(0,4))});
 openForm({title:c?'Sửa khoản thay đổi':'Khoản chi sẽ thay đổi',text:'Chỉ nhập khoản đang nằm trong Thiết yếu hoặc Linh hoạt. Để 0 ở ô "còn" nếu sẽ hết hẳn.',focus:false,fields:fl,
  onSave:function(v){if(!v.name)return toast('Nhập tên khoản chi',true),false;if(v.before===v.after)return toast('Hai mức đang bằng nhau',true),false;if(v.before>b.need+b.flex)return toast('Mức đang chi lớn hơn cả ngân sách',true),false;
   var q=v.y+'-'+pad(Number(v.m));if(q<fcNextYm()&&!(c&&q===c.ym))return toast('Chọn từ kỳ lương '+ymText(fcNextYm())+' trở đi',true),false;
   var o={id:c?c.id:uid(),name:v.name,before:v.before,after:v.after,ym:q,cat:c?c.cat:v.cat||''};var l=fcSettings().changes.filter(function(x){return x.id!==o.id;}).concat([o]);return fcSave({changes:l});},
  onDelete:c?function(){return fcSave({changes:fcSettings().changes.filter(function(x){return x.id!==c.id;})});}:null});
 var el=$('#layers').lastElementChild,se=el&&el.querySelector('[name="cat"]');if(se)se.addEventListener('change',function(){var k=se.value;if(!k)return;el.querySelector('[name="name"]').value=(catById(k)||{}).name||'';el.querySelector('[name="before"]').value=grp(b.items[k]);});
}
/* Thêm khoản chi lớn: chọn mẫu trước, mẫu chỉ điền tên và bao lâu một lần */
var FCB=[['✈️','Du lịch',1],['📱','Đổi điện thoại',3],['🏠','Sửa nhà',5],['🛍️','Khoản khác',1]];
function fcBigNew(){
 var el=document.createElement('div');el.className='modal pull';
 el.innerHTML='<div class="modal-box"><h3>Thêm khoản chi lớn</h3><p>Khoản không chi hằng tháng nhưng tốn nhiều tiền.</p>'+FCB.map(function(q,i){return '<button class="btn fcwide" data-m="'+i+'">'+q[0]+' '+q[1]+'</button>';}).join('')+'<div class="modal-actions"><span class="sp"></span><button class="btn ghost" data-m="cancel">Hủy</button></div></div>';
 $('#layers').appendChild(el);
 el.addEventListener('click',function(e){var bt=e.target.closest('[data-m]');if(!bt){if(e.target===el)el.remove();return;}el.remove();var q=FCB[bt.getAttribute('data-m')];if(q)fcBigForm('',q===FCB[3]?{name:'',every:1}:{name:q[1],every:q[2]});});
}
function fcBigForm(id,pre){
 var fs=fcSettings(),c=fs.bigs.filter(function(x){return x.id===id;})[0]||null,td=todayStr();
 var dt=c?c.date||clampDay(Number(c.ym.slice(0,4)),Number(c.ym.slice(5,7)),budget().payDay):'',fu=liveFunds().filter(function(f){return f.kind==='sinking';}),df=c?c.fundId:pre&&pre.fundId!=null?pre.fundId:(fu.filter(function(f){return stripVN(f.name)==='du lich va mua sam lon';})[0]||{}).id||'';if(!fu.some(function(f){return f.id===df;}))df='';
 var ev=[1,2,3,4,5,7,10],e0=c?c.every:pre?pre.every:1;if(e0&&ev.indexOf(e0)<0)ev.push(e0);
 var rl=recList().filter(function(r){return !r.paused&&r.kind==='expense'&&recMonths(r)>=6;}).map(function(r){return esc(r.name);});
 openForm({title:c?'Sửa khoản chi lớn':'Khoản chi lớn',text:'Chỉ nhập khoản chưa nằm trong Thiết yếu, Linh hoạt và chưa khai ở Khoản định kỳ, để khỏi trừ hai lần.'+(rl.length?' Đã có ở Khoản định kỳ: '+rl.join(', ')+'.':''),focus:false,fields:[
  {key:'name',label:'Tên khoản chi',value:c?c.name:pre?pre.name:'',placeholder:'Ví dụ: Du lịch hè'},{key:'amount',label:'Số tiền mỗi lần, theo giá hôm nay',type:'money',value:c?c.amount:0},
  {key:'every',label:'Bao lâu một lần',type:'select',value:String(e0),options:ev.map(function(n){return [String(n),fcBigEvery(n)];}).concat([['0','Chỉ một lần']])},
  {key:'date',label:'Ngày cần tiền (chưa rõ thì chọn ngày sớm nhất có thể)',type:'date',value:dt},{key:'flex',label:'Nếu tới ngày mà thiếu tiền',type:'select',value:c&&c.flex?'1':'',options:[['','Vẫn phải chi'],['1','Hoãn được']]},
  {key:'fundId',label:'Lấy tiền từ (quỹ thiếu thì phần còn lại lấy tiền dư)',type:'select',value:df,options:[['','Tiền dư']].concat(fu.map(function(f){return [f.id,f.name];}))}],
  onSave:function(v){if(!v.name)return toast('Nhập tên khoản chi',true),false;if(!(v.amount>0))return toast('Nhập số tiền',true),false;
   if(!validYMD(v.date))return toast('Chọn ngày cần tiền',true),false;if(v.date<td&&!(c&&v.date===dt))return toast('Chọn từ hôm nay trở đi',true),false;
   var o={id:c?c.id:uid(),name:v.name,amount:v.amount,every:Number(v.every)||0,ym:bigYm(v.date),date:v.date,flex:v.flex==='1',fundId:v.fundId||''},l=fcSettings().bigs;l=c?l.map(function(x){return x.id===o.id?o:x;}):l.concat([o]);return fcSave({bigs:l});},
  onDelete:c?function(){return fcSave({bigs:fcSettings().bigs.filter(function(x){return x.id!==c.id;})});}:null});
}
/* Chạm, kéo trên biểu đồ để chọn kỳ */
(function(){var on=false,x0=0;var go=function(e,snap){var s=e.target.closest&&e.target.closest('.fcsvg');if(!s||!FCV)return false;var r=s.getBoundingClientRect(),g=fcGeo(FCV.F),x=(e.clientX-r.left)/r.width*g.W;var i=g.n<2?0:Math.round((x-g.X(0))/(g.X(g.n-1)-g.X(0))*(g.n-1));if(snap){var bd=10;(FCV.F.gp||[]).forEach(function(l,k){var d=Math.abs(g.X(k)-x);if(l.length&&d<bd){bd=d;i=k;}});}fcPick(i);return true;};
 document.addEventListener('pointerdown',function(e){x0=e.clientX;on=go(e,1);});document.addEventListener('pointermove',function(e){if(on&&(x0==null||Math.abs(e.clientX-x0)>4)){x0=null;go(e);}});['pointerup','pointercancel'].forEach(function(k){document.addEventListener(k,function(){on=false;});});})();

/* ---------- Kế hoạch trả nợ: thẻ và trả trước khoản vay ---------- */
/* Dòng trạng thái từng thẻ sau kế hoạch: phần còn lại trả khi nào */
function cardPlanRows(P){
 return P.list.map(function(x){var st=x.st,parts=[];
  if(!st||st.none){parts.push(st&&st.none?'Chưa theo dõi kỳ sao kê nào (nhập số sao kê để app biết hạn)':'Chưa khai ngày sao kê');}
  else{
   if(x.minShort)parts.push('<b class="exp">Thiếu tối thiểu '+(x.minEst?'khoảng ':'')+grp(x.minShort)+', '+dueTxt(st.due)+'</b>');
   if(x.overLeft>0)parts.push('<span class="exp">Còn '+grp(x.overLeft)+' quá hạn đang chịu lãi</span>: trả bằng lương '+fmtDM(P.payday));
   if(x.dueLeft>0)parts.push(x.later?'Sao kê còn '+grp(x.dueLeft)+': trả đủ bằng lương '+fmtDM(P.payday)+', '+dueTxt(st.due):'<span class="exp">Sao kê còn '+grp(x.dueLeft)+' không trả đủ được trước hạn ngân hàng '+fmtDM(st.due)+'</span>: sẽ bị tính lãi, trả nốt bằng lương '+fmtDM(P.payday));
   if(!x.overLeft&&!x.dueLeft&&!x.minShort&&st.left>0&&x.full)parts.push('Sao kê '+fmtDM(st.stmt)+' trả đủ theo kế hoạch');
   if(st.left<=0)parts.push('Sao kê '+fmtDM(st.stmt)+' đã trả đủ');
   else if(!x.overLeft&&!x.dueLeft&&!x.minShort&&!x.full&&x.paid>0)parts.push('Trả hết phần còn nợ của sao kê '+fmtDM(st.stmt)+' theo kế hoạch');
  }
  if(x.parts&&x.parts.length){var y=x.parts[0],more=x.parts.slice(1);parts.push('Chưa lên sao kê: '+grp(y.amt)+' vào sao kê '+fmtDM(y.stmt)+', '+dueTxt(y.due));
   if(more.length)parts.push('Trả góp các kỳ sau: '+grp(more.reduce(function(s,z){return s+z.amt;},0))+' ('+more.length+' kỳ, tới sao kê '+fmtD(more[more.length-1].stmt)+')');
   else if(!instStmts(x.a.card).length&&/tr[aả] g[oó]p/i.test(x.a.card.note||''))parts.push('Có ghi chú trả góp nhưng chưa khai số kỳ: vào Thông số thẻ để app tách phần chưa tới kỳ');}
  if(x.aprEst)parts.push('<span class="muted">Chưa khai lãi suất, đang ước tính '+CARD_APR_DEFAULT+'%/năm</span>');
  return {a:x.a,debt:x.debt,parts:parts};});
}
/* Chi tiết phần sẽ quẹt thẻ từ nay tới ngày lương, dùng chung cho Kế hoạch trả nợ và Dự báo */
var flPc=function(v){return Math.round(v*100)+'%';},flSub=function(l,v,sm){return '<div class="kv bsub"><span>'+l+(sm?'<small>'+sm+'</small>':'')+'</span><b>'+v+'</b></div>';},flHint=function(t){return '<p class="hint">'+t+'</p>';},flMore=function(t,h){return '<details class="kvd kvn"><summary class="kv"><span><span class="ar"></span>'+t+'</span></summary>'+h+'</details>';};
function floatCats(f){
 var nm=function(x){var c=catById(x.id);return esc(c?c.name:'Chưa chọn hạng mục');},rows=f.rows.filter(function(x){return x.amt>0;}),top=rows.slice(0,rows.length>6?5:6),rest=rows.slice(top.length),zero=f.rows.filter(function(x){return !x.amt;}).slice(0,3);
 return flHint('Mỗi hạng mục: tiền còn được chi tới ngày lương × tỷ lệ hay quẹt thẻ.')+top.map(function(x){return flSub(nm(x),grp(x.amt),(x.own?'còn ':'ước còn ')+grp(x.left)+(x.cut?'*':'')+' × '+flPc(x.r)+(x.few?'<br>Ít dữ liệu nên lấy mức chung':''));}).join('')+
  (rest.length?flSub(rest.length+' hạng mục khác',grp(rest.reduce(function(s,x){return s+x.amt;},0)),rest.map(function(x){return nm(x)+' '+grp(x.amt)+(x.cut?'*':'');}).join(', ')):'')+
  f.skip.map(function(x){return flSub('Trừ phần của '+esc(x.name),'−'+grp(x.amt),x.why);}).join('')+
  (rows.some(function(x){return x.cut;})?flHint('* Đã giảm bớt vì phần còn được chi của cả nhóm ít hơn tổng các mức riêng cộng lại.'):'')+
  (zero.length?flHint('Hầu như không quẹt thẻ nên không tính: '+zero.map(nm).join(', ')+'.'):'');
}
function floatPs(ps){return ps.map(function(p){return flSub('Kỳ '+fmtDM(p.lo)+' tới '+fmtDM(p.hi),grp(p.card),p.all>0?'quẹt thẻ '+flPc(p.card/p.all)+' của '+grp(p.all)+' đã chi':'không có khoản chi');}).join('');}
function floatRate(f){return flMore('Tỷ lệ quẹt thẻ lấy từ đâu',floatPs(f.ps)+
   flHint('Tỷ lệ của từng hạng mục là mức ở giữa của những kỳ trên có chi hạng mục đó, nên một kỳ quẹt nhiều bất thường ít làm lệch. Hạng mục mới chi ở 1 kỳ hoặc chưa chi kỳ nào thì lấy mức chung khá thấp: '+flPc(f.qr)+'. Hạng mục không đặt mức riêng thì chia phần còn lại của nhóm theo số đã chi các kỳ trước. Không gồm khoản chi từ quỹ.'));}
/* Dòng "Dời sang kỳ sau nhờ quẹt thẻ": bấm vào để xem từng hạng mục; mở thêm để xem từng thẻ trả ngày nào và các kỳ đã so */
function floatHtml(P,o){
 var ids=[],by={};o.flList.forEach(function(x){if(!by[x.a.id]){by[x.a.id]=[];ids.push(x.a.id);}by[x.a.id].push(x);});
 return '<details class="kvd"><summary class="kv"><span><span class="ar"></span>Dời sang kỳ sau nhờ quẹt thẻ<small style="display:block">Phần chi tiêu ở trên thường quẹt thẻ. Bấm để xem từng hạng mục</small></span><b>+'+grp(o.fl)+'</b></summary>'+floatCats(o.flInfo)+
  flMore('Từng thẻ trả ngày nào',ids.map(function(id){var l=by[id].slice().sort(function(x,y){return x.by<y.by?-1:1;});return flSub(esc(l[0].a.name),grp(l.reduce(function(s,x){return s+x.amt;},0)),l.map(function(x){return grp(x.amt)+' trả bằng lương '+fmtDM(x.pay)+', chậm nhất '+fmtDM(x.by);}).join('<br>'));}).join(''))+
  floatRate(o.flInfo)+'</details>';
}
/* 2.26: cửa sổ cách tính của một số ước tính quẹt thẻ ở Dự báo. k: pay phải trả trong kỳ, new quẹt trong kỳ mà kỳ sau mới trả, left chưa trả tới cuối kỳ.
   Số gồm nhiều phần, mỗi phần quẹt ở một kỳ: từ nay tới ngày lương tính theo từng hạng mục, các kỳ sau tính theo ngân sách cả kỳ. Xem theo giá hôm nay thì mọi số chia cho g của kỳ đang xem */
function estHtml(F,i,k){
 var r=F.raw[i],g=F.real&&i?r.gr:1,L=k==='pay'?r.cardL.filter(function(x){return !x.ex;}):k==='new'?r.nL:r.uL,sum=function(l){return l.reduce(function(s,x){return s+x.amt;},0);},G=function(v){return grp(Math.round(v/g));},ks=[],by={},flo=F.flo;
 L.forEach(function(x){if(!by[x.k]){by[x.k]=[];ks.push(x.k);}by[x.k].push(x);});ks.sort(function(a,b){return a-b;});
 var ky=i?'kỳ lương '+fmtD(r.date):'đoạn từ nay tới ngày lương',pay=function(x){return 'Quẹt '+(x.lo===x.hi?'ngày '+fmtDM(x.lo):fmtDM(x.lo)+' tới '+fmtDM(x.hi))+', trả trước '+fmtDM(x.by);};
 var part=function(q){var l=by[q].slice().sort(function(x,y){return x.by<y.by?-1:x.by>y.by?1:y.amt-x.amt;}),t=sum(l),h,x0=l[0];
  if(q<0){var all=sum(flo.fl),oth=all*flo.rs-t;h='<h2>Quẹt từ nay tới ngày lương</h2><div class="card"><div class="kv"><span>Dự tính còn chi tới ngày lương<small>Thiết yếu '+mil(F.raw[0].need)+' + Linh hoạt '+mil(F.raw[0].flex)+'. Mỗi lần ghi chi tiêu, app tính lại số này và phần sẽ quẹt thẻ.'+(cycleReserveParts().floor>0?' Thiết yếu đã chi gần hết ngân sách nên app giữ mức tối thiểu theo các kỳ trước.':'')+'</small></span><b>'+G(F.raw[0].need+F.raw[0].flex)+'</b></div>'+l.map(function(x){return flSub(esc(x.a.name),G(x.amt),pay(x));}).join('')+
    (Math.abs(oth)>=1e3?flSub('Phần trả ở kỳ khác',G(oth),'Quẹt sau ngày chốt sao kê hoặc tới hạn vào kỳ khác'):'')+(flo.rs<0.999?flSub('Phần bớt vì mức chi đã đổi',G(all*(1-flo.rs)),'Mức chi mới khai ở Dự báo thấp hơn ngân sách đang đặt'):'')+
    '<div class="kv fsum"><span>= Sẽ quẹt từ nay tới ngày lương<small>Cùng số với dòng Dời sang kỳ sau nhờ quẹt thẻ ở màn Trả nợ</small></span><b>'+grp(all)+'</b></div>'+
    '<details class="kvd" open><summary class="kv"><span><span class="ar"></span>Tính theo từng hạng mục</span></summary>'+floatCats(flo.fl.info)+floatRate(flo.fl.info)+'</details></div>';return h;}
  h='<h2>Quẹt trong kỳ lương '+fmtD(x0.p)+'</h2><div class="card"><div class="kv"><span>Ngân sách Thiết yếu và Linh hoạt cả kỳ</span><b>'+G(x0.v)+'</b></div>'+
   l.map(function(x){return flSub(esc(x.a.name),G(x.amt),G(x.v)+' × '+(x.w.r*100).toFixed(2).replace('.',',')+'%'+(x.n<x.all?' × '+x.n+'/'+x.all+' ngày':'')+(x.cut?', bớt lại vì chạm 85% hạn mức thẻ':'')+'<br>'+pay(x));}).join('')+(ks.length>1?'<div class="kv fsum"><span>Cộng</span><b>'+G(t)+'</b></div>':'')+'</div>';return h;};
 var fut=ks.some(function(q){return q>=0;}),wi=flo.wi,ws={};L.forEach(function(x){if(x.w)ws[x.a.id]=x.w;});
 return '<h3>Ước tính sẽ quẹt thẻ</h3><p>'+(k==='pay'?'Phần phải trả trong '+ky+'.':k==='new'?'Phần quẹt trong '+ky+', kỳ sau mới phải trả.':'Phần chưa phải trả tới hết '+ky+'.')+(g!==1?' Tính theo giá hôm nay.':'')+'</p><div class="card"><div class="kv fsum"><span>Tổng ước tính</span><b>'+G(sum(L))+'</b></div></div>'+
  ks.map(part).join('')+
  (fut&&wi?'<div class="card">'+flMore('Tỷ lệ quẹt thẻ của kỳ sau lấy từ đâu',floatPs(wi.ps)+flHint('Lấy mức ở giữa của các kỳ trên: '+(wi.q*100).toFixed(1).replace('.',',')+'% tiền chi là quẹt thẻ, rồi chia cho từng thẻ theo số đã quẹt: '+Object.keys(ws).map(function(id){var w=ws[id];return esc(w.a.name)+' '+(w.r*100).toFixed(2).replace('.',',')+'%';}).join(', ')+'.'))+'</div>'+flHint('Các kỳ sau chưa biết sẽ chi hạng mục nào nên app lấy tỷ lệ chung, coi như chi đều mỗi ngày. Đây là số đoán, quẹt thật bao nhiêu thì số đổi theo.'):flHint('Đây là số đoán theo thói quen các kỳ trước, quẹt thật bao nhiêu thì số đổi theo. Không gồm khoản đã quẹt.'))+
  '<div class="modal-actions pin-act"><span class="sp"></span><button class="btn primary" data-m="cancel">Đóng</button></div>';
}
/* 2.38: cách tính Tiền các tài khoản, ngoài quỹ: cùng cách cộng với metrics() (liquid − funds), nên tổng luôn bằng số ở khung kỳ lương */
function cashHtml(){
 var m=metrics(),bal=balances(),sg=function(v){return (v<0?'−':'')+grp(Math.abs(v));},ac=S.accounts.filter(function(a){return LIQUID[a.type]&&bal[a.id];}).sort(function(x,y){return bal[y.id]-bal[x.id];}),fu=S.funds.map(function(f){return {f:f,v:fundBalance(f)};}),pos=fu.filter(function(x){return x.v>0;}),neg=fu.filter(function(x){return x.v<0;});
 var row=function(l,v,sm){return flSub(l,sg(v),sm);},sum=function(l,v,sm){return '<div class="kv fsum"><span>'+l+(sm?'<small>'+sm+'</small>':'')+'</span><b>'+sg(v)+'</b></div>';};
 return '<h3>Tiền các tài khoản, ngoài quỹ</h3><p>Số dư hôm nay của các tài khoản, trừ phần đã để riêng trong các quỹ.</p>'+
  '<h2>Số dư tài khoản</h2><div class="card">'+ac.map(function(a){return row(accIco(a)+' '+esc(a.name)+(a.archived?' (đã ẩn)':''),bal[a.id]);}).join('')+sum('Cộng các tài khoản',m.liquid)+'</div>'+
  '<h2>Đã để riêng trong quỹ</h2><div class="card">'+pos.map(function(x){return row(esc(x.f.name)+(x.f.archived?' (đã ẩn)':''),-x.v);}).join('')+sum('Trừ tổng các quỹ',-m.funds)+'</div>'+
  '<div class="card">'+sum('= Tiền ngoài quỹ',m.liquid-m.funds,'Cùng số với dòng Tiền các tài khoản, ngoài quỹ ở Dự báo')+'</div>'+
  (neg.length?flHint('Quỹ đang âm thì không còn tiền để riêng nên không trừ ở đây: '+neg.map(function(x){return esc(x.f.name)+' '+sg(x.v);}).join(', ')+'.'):'')+
  flHint('Gồm tiền mặt, tài khoản ngân hàng, ví điện tử, tiết kiệm; chỉ ghi tài khoản đang có số dư. Chưa trừ nợ thẻ và khoản vay; không gồm vàng và tiền người khác nợ mình. Số nào lệch với thực tế thì chỉnh ở Đối chiếu số dư.')+
  '<div class="modal-actions pin-act"><span class="sp"></span><button class="btn primary" data-m="cancel">Đóng</button></div>';
}
function estOpen(k){
 if(!FCV)return;var el=document.createElement('div');el.className='modal pull est';el.innerHTML='<div class="modal-box">'+(k==='cash'?cashHtml():estHtml(FCV.F,UI.fcI||0,k))+'</div>';$('#layers').appendChild(el);
 el.addEventListener('click',function(e){if(e.target===el||e.target.closest('[data-m="cancel"]'))el.remove();});
}
function cashPlanHtml(P,o,m,E,Et){
 var needEm=Et>0&&E<Et,sal=budget().salary>0;var t;
 if(o.hot>0)t='Có '+grp(o.hot)+' nợ thẻ đã quá hạn, đang bị tính lãi: trả phần này trước.';
 else if(!(m.card>0))t='Không còn nợ thẻ.';
 else t='Nợ thẻ '+grp(m.card)+' chưa quá hạn, chỉ cần trả đủ khi tới hạn.'+(o.noDate?' Có thẻ chưa khai ngày sao kê nên app chừa đủ phần nợ của thẻ đó.':'');
 var lim=P.spendRes+o.max;
 if(o.max>=1e5)t+=' Lo đủ các khoản dưới đây vẫn dư khoảng '+dnTr(o.max)+(needEm?(o.max>=Et-E?', đủ để nạp đầy quỹ khẩn cấp (thiếu '+upTr(Et-E)+').':': có thể nạp quỹ khẩn cấp (đang có '+mil(E)+'/'+mil(Et)+').'):'.');
 else if(o.split)t+=splitText(P,o);
 else if(o.max>-1e5)t+=' Tiền đang có vừa đủ cho các khoản dưới đây, chưa dư để nạp quỹ.';
 else t+=' Nếu chi hết ngân sách tới ngày lương '+fmtDM(P.payday)+' thì hụt khoảng '+upTr(-o.max)+'.'+(lim>=1e5?' Muốn vừa đủ, từ nay tới đó chi khoảng '+dnTr(lim)+' thay vì '+mil(P.spendRes)+'.':' Tiền đang có không đủ trả nợ, kể cả khi chưa chi tiêu gì.');
 var kv=function(l,v,sm,c){return '<div class="kv'+(c||'')+'"><span>'+l+(sm?'<small style="display:block">'+sm+'</small>':'')+'</span><b>'+v+'</b></div>';};var neg=function(v){return (v?'−':'')+grp(v);};
 var h='<div class="notice">'+t+'</div><div class="card">'+kv('Tiền các tài khoản (gồm sổ tiết kiệm), không tính tiền trong quỹ',sgrp(o.cash))+(o.fut?kv(o.fut>0?'Khoản đã ghi, chưa tới ngày':'Sẽ nhận thêm từ khoản đã ghi, chưa tới ngày',(o.fut>0?'−':'+')+grp(Math.abs(o.fut))):'')+
  kv('Chi tiêu tới ngày lương '+fmtDM(P.payday),neg(P.spendRes),P.floor?'Thiết yếu đã chi gần hết hoặc vượt trần: vẫn giữ '+mil(P.floor)+' theo mức những ngày cuối kỳ của các kỳ trước':'')+
  kv('Trả vay tới ngày lương',neg(P.loanRes))+(o.short?kv('Khoản định kỳ sắp tới mà quỹ không đủ',neg(o.short)):'')+(o.hot?kv('Nợ thẻ quá hạn',neg(o.hot)):'')+
  (o.before?kv('Thẻ cần trả trước ngày lương',neg(o.before),o.beforeL.map(function(x){return esc(x.a.name)+' '+grp(x.amt)+(x.by?', trả chậm nhất '+fmtDM(x.by):', chưa khai ngày sao kê');}).join('<br>')):'')+
  (o.split?floatHtml(P,o)+
   kv(o.pre<0?'= Hụt tiền mặt trước ngày lương':'= Tiền mặt còn tới ngày lương','<span class="'+(o.pre<0?'exp':'inc')+'">'+grp(Math.abs(o.pre))+'</span>')+
   kv(o.flLater>0?'Lương các kỳ sau không đủ trả thẻ':'Thẻ phải trả ở các kỳ sau',neg(o.flLater),'Tổng tiền thẻ phải trả '+grp(o.after+o.fl)+', gồm phần sẽ quẹt '+grp(o.fl)+(o.flLater>0?'':', lương các kỳ tới đủ trả'))+
   kv(o.net<0?'= Thiếu khi tính cả các kỳ sau':'= Đủ khi tính cả các kỳ sau','<span class="'+(o.net<0?'exp':'inc')+'">'+grp(Math.abs(o.net))+'</span>')+'</div>':
  (o.after?kv('Chừa thêm cho thẻ tới hạn sau ngày lương',neg(o.later),'Tổng '+grp(o.after)+(!sal?', chưa khai lương nên chừa đủ':o.later>0?', lương các kỳ tới chưa đủ trả hết':', lương các kỳ tới đủ trả')):'')+
  kv(o.max<0?'= Hụt':'= Còn dư','<span class="'+(o.max<0?'exp':'inc')+'">'+grp(Math.abs(o.max))+'</span>')+'</div>');
 var cys=o.cycles.filter(function(c){return o.split||c.own;});if(!cys.length)return h;
 var plan=liveFunds().reduce(function(s,f){return s+(f.kind!=='emergency'&&f.perCycle>0?f.perCycle:0);},0),c0=cys[0],flOf=function(c){return o.split?c.fl:0;},bal=o.split?Math.max(0,o.pre):0,left0=Math.max(0,bal+c0.spare-c0.card-flOf(c0)); /* bal: dư chuyển sang kỳ sau; kỳ thiếu thì phần chừa hôm nay bù nên kỳ sau tính lại từ 0 */
 return h+'<details class="fold"><summary>Lương các kỳ tới trả thẻ thế nào</summary><div class="card">'+cys.slice(0,12).map(function(c){var cr=Math.max(0,bal),cd=c.card+flOf(c);bal=cr+c.spare-cd;var e=bal;return kv('Kỳ lương '+fmtDM(c.from)+(e<0?': thiếu':': còn'),grp(Math.abs(e)),(c.spare<0?'Thiếu sẵn ':'Dư ')+grp(Math.abs(c.spare))+' sau khi trả vay '+grp(c.loan)+(c.short?', bù quỹ '+grp(c.short):'')+' và chi đúng ngân sách'+(cr>0?', cộng dư kỳ trước '+grp(cr):'')+'<br>'+(cd?'Trả thẻ '+grp(cd)+(flOf(c)?', gồm phần sẽ quẹt '+grp(c.fl):''):'Không có thẻ tới hạn'));}).join('')+'</div>'+
  (plan>0&&left0<plan?'<p class="hint">Kỳ lương '+fmtDM(c0.from)+' trả thẻ xong còn khoảng '+dnTr(left0)+' để nạp các quỹ, ít hơn mức dự định '+mil(plan)+'.</p>':'')+''+(o.split?'<p class="hint">Các kỳ sau coi như không quẹt thẻ tiếp để thấy đúng phần thiếu. Nếu vẫn quẹt đều thì phần thiếu được dời tiếp chứ không mất đi.</p>':'')+'<p class="hint">Thẻ chỉ được miễn lãi khi các kỳ sao kê trước đã trả đủ.</p></details>';
}

/* ---------- 2.20: trả trước khoản vay theo dự báo dòng tiền ---------- */
function prepayHtml(o,P){
 var ls=P.ls,kv=function(l,v,sm,c){return '<div class="kv"><span>'+l+(sm?'<small style="display:block">'+sm+'</small>':'')+'</span><b style="white-space:nowrap"'+(c?' class="'+c+'"':'')+'>'+v+'</b></div>';},note=function(t,s){return '<div class="notice"><span><b>'+t+'</b>'+(s?'<br>'+s:'')+'</span></div>';};
 if(!(budget().salary>0))return note('Chưa đặt lương và ngân sách nên chưa biết kỳ nào trả trước được.','Đặt ở Khác → Ngân sách kỳ lương.');
 if(!ls.length)return note('Chưa đủ thông tin để tính theo dòng tiền.','Khoản vay cần có lãi suất, ngày trả hằng tháng, và số trả mỗi tháng nhiều hơn tiền lãi.');
 var q=P.first,near=q&&q.k<PRE_ACT,when=function(x){return x.d!==x.p?'từ ngày '+fmtD(x.d):'kỳ lương '+fmtMY(x.p);},cap=function(t){return t.charAt(0).toUpperCase()+t.slice(1);},h;
 var go=!!P.pay&&!(o.hot>0),g=P.pay;
 if(o.hot>0)h=note('Trả nợ thẻ quá hạn trước, chưa trả trước khoản vay.','Nợ thẻ quá hạn '+grp(o.hot)+' đang bị tính lãi cao hơn.');
 else if(go)h=note(cap(when(g))+' nên '+(P.pay.full?'tất toán '+esc(P.a.name)+', cần '+mil(paySum(P.pay)):'trả trước khoảng '+mil(g.amt)+' cho '+esc(P.a.name))+'.',PRE_WIN+' kỳ sau đó vẫn không thiếu tiền và không phải rút thêm quỹ.');
 else if(near)h=note('Chưa nên trả trước. Chỉ đủ tiền nếu giữ đúng ngân sách.','Nếu vẫn chi như các kỳ gần đây thì trả xong sẽ không giữ đủ tiền cho các kỳ sau.');
 else if(q)h=note(PRE_ACT+' kỳ tới chưa nên trả trước.','Sớm nhất khoảng '+when(q)+', nếu giữ đúng ngân sách (ước tính).');
 else h=note('Chưa nên trả trước.','Theo dự báo, chưa kỳ nào trả trước vừa có lợi vừa không làm thiếu tiền các kỳ sau.');
 if(near){var kf=(g||q).k,nf=P.R.rows[kf].need,fl=preFloor(P.R,P.a,kf);h+='<div class="card">'+kv('Nếu giữ đúng ngân sách',mil(P.bud),esc(P.a.name)+', '+when(q))+(P.X?kv('Nếu chi như các kỳ gần đây',P.real>0?mil(P.real):'chưa đủ',P.real>0?(g.k!==q.k?'Phải đợi tới '+(g.d!==g.p?fmtD(g.d):'kỳ lương '+fmtMY(g.p)):P.real<P.bud?'App khuyên theo số nhỏ hơn':''):''):kv('Nếu chi như các kỳ gần đây','chưa có số','Cần đủ 3 kỳ lương đã xong'))+kv('Phải giữ lại sau khi trả',mil(fl),'Một kỳ Thiết yếu '+mil(nf)+(fl-nf>=5e4?' và phần quỹ khẩn cấp còn thiếu '+mil(fl-nf):''))+'</div>';}
 else{var W=P.R.rows.slice(0,PRE_WIN),bad=W.filter(function(r){return r.sh>=1e5;})[0],hi=W.reduce(function(m,r){return r.free-r.card>m.free-m.card?r:m;}),fi=preFloor(P.R,ls[0],W.indexOf(hi));
  h+='<div class="card">'+(bad?kv('Dự báo thiếu tiền',fmtMY(bad.date),'Kỳ lương đầu tiên bị thiếu, khoảng '+mil(bad.sh)):'')+kv('Tiền dư nhiều nhất trong '+PRE_WIN+' kỳ tới',mil(hi.free-hi.card),'Kỳ lương '+fmtMY(hi.date)+', cần giữ lại '+mil(fi))+'</div>';}
 ls.forEach(function(a){var L=a.loan,ps=P.best?P.best.pays.filter(function(x){return x.id===a.id&&(!go||x.k>=g.k);}):[],w=feeDrop(L),b='',noFee=L.feePct==null&&!(L.feeUntil&&L.feeUntil<todayStr());
  if(go&&a===P.a){b+=kv(cap(when(g))+(P.pay.full?': tất toán ':': trả ')+mil(P.pay.amt),'lợi '+mil(P.gain),'Đỡ lãi '+mil(P.gain+P.pay.fee)+(P.far?' tính tới '+fmtMY(P.R.rows[P.R.rows.length-1].date):'')+(P.pay.fee?', trừ phí '+mil(P.pay.fee):noFee?'':', miễn phí')+(P.less?'. Hết nợ sớm '+P.less+' tháng':''),'inc');ps=ps.filter(function(x){return x.k>g.k;});}
  if(ps.length){var x=ps[0];b+=kv(go&&a===P.a?'Lần trả tiếp theo':'Dự kiến '+(x.full?'tất toán':'trả bớt'),x.d!==x.p?fmtD(x.d):fmtMY(x.p),(x.full?'Tất toán ':'Khoảng ')+mil(x.amt)+(x.fee?', phí '+mil(x.fee):noFee?'':', miễn phí')+' (ước tính, nếu giữ đúng ngân sách)');}
  if(!b)b=kv(L.fullOnly?'Tất toán':'Trả bớt','chưa đủ tiền');
  if(w){var ki=0;while(ki<P.H-1&&addDays(P.R.rows[ki+1].date,-1)<w)ki++;var fw=feeAt(L,w),need=P.R.rows[ki].lb[a.id]*(1+fw/100);
   if(need>0)b+=kv(fw?'Phí giảm còn '+String(fw).replace('.',',')+'%':'Bắt đầu miễn phí trả trước',fmtD(w),L.fullOnly?'Khi đó cần '+mil(need)+' để tất toán':'Hiện nay '+String(feeAt(L,todayStr())).replace('.',',')+'%');}
  h+='<h2>'+esc(a.name)+'</h2><div class="card">'+b+'</div>'+(noFee?'<p class="hint">Chưa nhập phí trả trước nên số lợi chưa trừ phí. Mở khoản vay → Sửa thông tin để nhập.</p>':'');});
 if(P.st&&P.st.length>1)h+='<h2>Nên dùng tiền dư thế nào</h2><div class="card">'+P.st.filter(function(x,i){return i<4||x===P.best;}).map(function(x){return kv((x===P.best?'✓ ':'')+preName(x.c,ls),'lợi '+mil(x.gain),'Hết các khoản vay '+(function(){var e=x.F.loanEnd.filter(function(z){return ls.some(function(a){return a.id===z.id;});}).map(function(z){return z.date;}).sort();return e.length>=ls.length?fmtMY(e[e.length-1]):'sau '+fmtMY(x.F.rows[P.H-1].date);})()+', tổng phí '+mil(x.pays.reduce(function(s,z){return s+z.fee;},0)),x===P.best&&go?'inc':'');}).join('')+'</div><p class="hint">Tính theo ngân sách, tới khi hết các khoản vay. Dấu ✓ là cách '+(P.best===P.st[0]?'lợi nhất trong các cách app đã thử':'lợi nhất mà vẫn đủ tiền khi chi như các kỳ gần đây')+'.</p>';
 return h+'<details class="fold"><summary>Cách tính phần trả trước</summary><p class="hint">App chạy lại Dự báo dòng tiền với khoản trả thử ở từng kỳ lương. Chỉ tính là trả được khi trong '+PRE_WIN+' kỳ sau đó không kỳ nào thêm nợ thẻ, rút quỹ nhiều hơn, nạp quỹ ít hơn hoặc hoãn thêm khoản chi. Tiền dư đã trừ nợ thẻ và không gồm tiền trong quỹ.</p><p class="hint">Luôn giữ lại một kỳ chi Thiết yếu, cộng phần quỹ khẩn cấp còn thiếu: cần đủ 1 tháng nếu vay lãi trên 12%, đủ mục tiêu nếu lãi từ 12% trở xuống. Trả bớt từ '+mil(PRE_MIN)+' trở lên mới tính.</p><p class="hint">Số lợi là tiền lãi đỡ được trừ phí, tính theo lãi suất hiện tại và giữ nguyên số trả mỗi tháng nên hết nợ sớm hơn. Nếu ngân hàng giảm số trả mỗi tháng thay vì rút ngắn thời gian vay thì lợi ít hơn. Chưa trừ lãi tiết kiệm mất đi khi mang tiền đi trả nợ. Hỏi lại ngân hàng số chính xác trước khi trả.</p></details>';
}

/* ---------- 2.23: Kế hoạch trả nợ bằng biểu đồ thời gian ---------- */
var DPV=null,DP_N=12; /* số cột: từ nay tới ngày lương + 11 kỳ */
function dpSw(c,t,h){return '<span><i style="'+(h?'background:repeating-linear-gradient(45deg,'+c+' 0 2px,transparent 2px 4px)':'background:'+c)+'"></i>'+t+'</span>';}
/* Biểu đồ 1: mỗi kỳ một cột */
function dpBars(D){
 var W=340,H=190,b=H-32,R=D.cols.slice(0,DP_N),n=R.length,w=(W-8)/n,mx=Math.max.apply(null,R.map(function(c){return c.must+c.paid.reduce(function(s,q){return s+q.amt;},0);}).concat([1])),h=function(v){return v/mx*(b-24);},s='',pat='';
 R.forEach(function(c,i){var x=4+i*w+2.5,bw=w-5,y=b,mid=(x+bw/2).toFixed(1),seg=function(v,f){if(!(v>0))return;var z=Math.max(3,h(v));s+='<rect x="'+x.toFixed(1)+'" y="'+(y-z).toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+(z-1.5).toFixed(1)+'" rx="2" fill="'+f+'"/>';y-=z;};
  if(i===D.i1)s+='<rect x="'+(x-2.5).toFixed(1)+'" y="2" width="'+w.toFixed(1)+'" height="'+(H-2)+'" rx="7" fill="var(--surface2)"/>';
  var of=function(t,id,e){return c.L.reduce(function(m,q){return m+(q.t===t&&(!id||q.id===id)&&!!q.est===!!e?q.amt:0);},0);};
  seg(of('c'),'var(--c2)');seg(of('c','',1),'url(#dph-c)');D.ls.forEach(function(a){seg(of('l',a.id),D.co[a.id]);});c.paid.forEach(function(q){seg(q.amt,'url(#dph-'+D.ls.map(function(a){return a.id;}).indexOf(q.id)+')');});
  if(c.short>=5e4)s+='<rect x="'+(x-1.5).toFixed(1)+'" y="'+(y-1.5).toFixed(1)+'" width="'+(bw+3).toFixed(1)+'" height="'+(b-y+1.5).toFixed(1)+'" rx="3.5" fill="none" stroke="var(--exp-text)" stroke-width="2"/>';
  s+='<text x="'+mid+'" y="'+(y-6).toFixed(1)+'" class="v'+(c.short>=5e4?' bad':'')+'">'+(c.must>0?c.must<9.5e5?mil(c.must).replace(' tr',''):String(Math.round(c.must/1e6)).replace(/\B(?=(\d{3})+$)/g,'.'):'0')+'</text>';
  s+='<text x="'+mid+'" y="'+(b+13)+'"'+(i===D.i1?' class="on"':'')+'>'+(i?'T'+Number(c.from.slice(5,7)):'Nay')+'</text>';if(i&&(i===1||c.from.slice(0,4)!==R[i-1].from.slice(0,4)))s+='<text x="'+mid+'" y="'+(b+25)+'" class="y">'+c.from.slice(0,4)+'</text>';
  s+='<rect data-act="dp-col" data-v="'+i+'" x="'+(x-2.5).toFixed(1)+'" y="0" width="'+w.toFixed(1)+'" height="'+H+'" fill="transparent"/>';});
 pat+='<pattern id="dph-c" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="var(--c2)" opacity=".25"/><circle cx="2" cy="2" r="1.1" fill="var(--c2)"/></pattern>';
 D.ls.forEach(function(a,i){pat+='<pattern id="dph-'+i+'" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="'+D.co[a.id]+'" opacity=".25"/><rect width="2.5" height="6" fill="'+D.co[a.id]+'"/></pattern>';});
 return '<svg viewBox="0 0 '+W+' '+H+'" class="lchart dpsvg" role="img" aria-label="Tiền phải trả thẻ và vay từng kỳ lương"><defs>'+pat+'</defs>'+s+'<line x1="4" x2="'+(W-4)+'" y1="'+b+'" y2="'+b+'" stroke="var(--line)"/></svg>';
}
function dpLegend1(D){var R=D.cols.slice(0,DP_N),pre=R.some(function(c){return c.paid.length;}),sh=R.some(function(c){return c.short>=5e4;}),card=R.some(function(c){return c.L.some(function(q){return q.t==='c'&&!q.est;});}),est=R.some(function(c){return c.L.some(function(q){return q.est;});});
 return '<div class="lg fclg">'+(card?dpSw('var(--c2)','Thẻ, đã quẹt'):'')+(est?'<span><i style="background:radial-gradient(var(--c2) 35%,transparent 40%) 0 0/4px 4px"></i>Thẻ, ước tính sẽ quẹt</span>':'')+D.ls.map(function(a){return dpSw(D.co[a.id],esc(a.name));}).join('')+(pre?dpSw('var(--ink2)','Trả trước (tự chọn)',1):'')+(sh?'<span><i style="border:2px solid var(--exp-text)"></i>Kỳ thiếu tiền</span>':'')+'</div><p class="hint dph">Số trên cột là tiền phải trả'+(pre?', chưa gồm trả trước':'')+'.'+(est?' Phần sẽ quẹt tính theo thói quen các kỳ trước, đã nằm trong ngân sách của kỳ quẹt.':card?' Phần thẻ chỉ gồm nợ đã quẹt.':'')+(R.some(function(c){return c.r&&c.r.bonus>0;})?' Các kỳ sau đã tính thưởng dự kiến khai ở Dự báo dòng tiền.':'')+'</p>';}
function dpDetail(D){
 var c=D.cols[D.i1],now=!D.i1,bad=c.short>=5e4,d=c.have-c.must,cell=function(l,v,k){return '<span>'+l+'<b'+(k?' class="'+k+'"':'')+'>'+(v<=-5e4?'−':'')+dpM(v)+'</b></span>';};
 var rows=c.paid.map(function(q){return {t:'l',id:q.id,name:q.name+(q.full?', tất toán':', trả trước'),date:q.d,amt:paySum(q),s:'Tự chọn, không bắt buộc'+(q.fee?'. Gồm phí '+mil(q.fee):'')+(q.int>=1e4?(q.fee?', lãi':'. Gồm lãi')+' những ngày chưa trả '+mil(q.int):q.int<=-1e4?'. Đã trừ '+mil(-q.int)+' lãi được bớt ở kỳ trả góp':''),opt:1};}).concat(c.L).sort(function(x,y){return x.date<y.date?-1:x.date>y.date?1:0;});
 return '<div class="card"><div class="dphd">'+(now?'Từ nay tới '+D.till:'Kỳ lương '+fmtD(c.from))+'</div><div class="dpsum"><button data-act="dp-why">'+cell('Có để trả nợ ›',c.have)+'</button><span>−</span>'+cell('Phải trả',c.must)+'<span>=</span>'+cell(bad?'Thiếu':'Còn lại',Math.abs(d),bad?'exp':'inc')+'</div>'+
  (rows.length?rows.map(function(q){return '<div class="row dpr"><span class="dpd">'+(q.date?fmtDM(q.date):'–')+'</span><i class="dpdot" style="background:'+(q.t==='c'?'var(--c2)':D.co[q.id])+'"></i><span class="row-main"><span>'+esc(q.name)+'</span><small'+(q.exp?' class="exp"':'')+'>'+q.s+'</small></span><span class="tx-amt">'+mil(q.amt)+'</span>'+(now&&!q.opt&&!q.est?'<button class="btn sm primary" data-act="'+(q.t==='c'?'plan-pay':'loan-pay')+'" data-id="'+q.id+'" data-v="'+Math.round(q.amt)+'">Ghi trả</button>':'')+'</div>';}).join(''):'<p class="hint dph">Không có khoản nào phải trả.</p>')+
  '<p class="hint dph">'+'Chạm Có để trả nợ để xem cách tính ở Dự báo dòng tiền. Không gồm tiền trong quỹ.'+(c.U>=5e4&&c.left>5e4?c.left-c.U<=-5e4?' <b class="cam">Còn tiền là nhờ thẻ chưa tới hạn:</b> đã quẹt '+dpM(c.U)+' để trả các kỳ sau, trừ ra thì thiếu '+dpM(c.U-c.left)+'.':' Trong phần còn lại có '+dpM(c.U)+' đã quẹt thẻ, để trả các kỳ sau.':'')+(c.draw>=5e4?' Dự báo phải rút quỹ '+dpM(c.draw)+' để bù'+(c.left<=-5e4?', vẫn thiếu '+dpM(c.left):'')+'.':'')+(c.paid.length?' Trả trước xong còn '+dpM(c.left)+'.':'')+'</p></div>';
}
function dpAxis(g,D){var s='';for(var i=0;i<5;i++){var v=g.s*i,y=g.Y(v).toFixed(1);s+='<line x1="'+g.l+'" x2="'+(g.W-g.r)+'" y1="'+y+'" y2="'+y+'" stroke="var(--line)"/><text x="'+(g.l-5)+'" y="'+(Number(y)+3.5)+'" style="text-anchor:end">'+(v/1e6>=1000?(v/1e9).toFixed(2).replace('.',',').replace(/,?0+$/,'')+' tỷ':String(+(v/1e6).toFixed(1)).replace('.',','))+'</text>';}
 var last=-99,few=g.n<14;for(var k=1;k<=g.n;k++){var f=D.cols[k].from,x=g.X(k);if(few?x-last<44:f.slice(0,4)===D.cols[k-1].from.slice(0,4)||x-last<32)continue;if(x>g.W-16)continue;last=x;s+='<text x="'+x.toFixed(1)+'" y="'+(g.b+16)+'">'+(few?fmtMY(f):f.slice(0,4))+'</text>';}return s;}
function dpArea(D){
 var n=D.n2,g=dpGeo(n,Math.max.apply(null,D.tot.slice(0,n+1).concat(D.base.slice(0,n+1),[1]))),s=dpAxis(g,D),m=n+1;if(D.e>=0)m=Math.min(m,D.e+1);for(var q=m;q<=n;q++)if(D.cols[q].card>=1e5)m=q+1;
 var lo=D.cols.slice(0,m).map(function(){return 0;}),pt=function(v){return v.map(function(x,i){return g.X(i).toFixed(1)+','+g.Y(x).toFixed(1);});},lay=function(f,c){var hi=lo.map(function(v,i){return v+f(D.cols[i]);});s+='<polygon points="'+pt(hi).concat(pt(lo).reverse()).join(' ')+'" fill="'+c+'" stroke="var(--surface)" stroke-width="1.2"/>';lo=hi;};
 D.ls.forEach(function(a){lay(function(c){return c.lb[a.id];},D.co[a.id]);});if(D.cols.slice(0,m).some(function(c){return c.card>0;}))lay(function(c){return c.card;},'var(--c2)');
 if(D.PP.plan)s+='<polyline points="'+pt(D.base.slice(0,n+1)).join(' ')+'" fill="none" stroke="var(--ink2)" stroke-width="1.5" stroke-dasharray="5 4"/>';
 var ps=[];D.mk.forEach(function(z,i){if(z.k>n)return;var x=Math.min(g.W-10,Math.max(g.l+9,g.X(z.k))),y=Math.max(10,Math.min(g.b-10,g.Y(Math.max(D.tot[z.k],D.base[z.k]*(D.PP.plan&&z.k<D.e?1:0)))-14));for(var t=0;t<8&&ps.some(function(p){return Math.abs(p[0]-x)<19&&Math.abs(p[1]-y)<19;});t++)y=y>30?y-19:g.b-10-19*t;ps.push([x,y]);
  s+='<line x1="'+g.X(z.k).toFixed(1)+'" x2="'+g.X(z.k).toFixed(1)+'" y1="'+y.toFixed(1)+'" y2="'+g.b+'" stroke="var(--ink)" opacity=".4"/><circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="9" fill="var(--ink)" stroke="var(--surface)" stroke-width="2"/><text x="'+x.toFixed(1)+'" y="'+(y+3.7).toFixed(1)+'" class="mk">'+(i+1)+'</text>';});
 return '<svg viewBox="0 0 '+g.W+' '+g.H+'" class="lchart dpsvg" data-c="2" role="img" aria-label="Nợ còn lại qua từng kỳ lương">'+s+'<g id="dp-c2">'+dpCur(g,D.i2)+'</g><rect width="'+g.W+'" height="'+g.H+'" fill="transparent"/></svg>';
}
/* Chọn một kỳ trên biểu đồ nợ còn lại, tô nổi mốc của kỳ đó trong danh sách */
function dpPick2(i){var D=DPV;if(!D||!$('#dp-c2'))return;D.i2=i;$('#dp-c2').innerHTML=dpCur(dpGeo(D.n2,1),i);$('#dp-r2').innerHTML=dpRead(D);$$('.dpr[data-n]').forEach(function(x){x.classList.toggle('on',D.mk[Number(x.getAttribute('data-n'))].k===i);});}
function dpCur(g,i){var x=g.X(i).toFixed(1);return i?'<line x1="'+x+'" x2="'+x+'" y1="'+g.t+'" y2="'+g.b+'" stroke="var(--accent)" stroke-width="2"/>':'';}
function dpRead(D){var i=D.i2,c=D.cols[i];return '<b>'+(i?'Cuối kỳ '+fmtMY(c.from):'Tới '+D.till)+': còn nợ '+milT(D.tot[i])+'</b>'+(D.PP.plan&&D.base[i]-D.tot[i]>=5e4?'<br>Nếu không trả trước: '+milT(D.base[i]):'')+'<br>'+D.ls.map(function(a){return esc(a.name)+' '+milT(c.lb[a.id]);}).concat(c.card>=5e4?['Thẻ '+milT(c.card)]:[]).join(' · ');}
function dpLines(D){
 var o=D.st,v=o.v,n=v.length-1,g=dpGeo(n,Math.max.apply(null,v.map(function(x){return x.need;}).concat([1]))),D2={cols:v.map(function(x){return D.cols[x.k];})},s=dpAxis(g,D2),ln=function(f,c){s+='<polyline points="'+v.map(function(x,i){return g.X(i).toFixed(1)+','+g.Y(x[f]).toFixed(1);}).join(' ')+'" fill="none" stroke="'+c+'" stroke-width="2.5" stroke-linejoin="round"/>';};
 if(o.fee!=null){var x=g.X(o.fee),rt=x>g.W-110;s+='<line x1="'+x.toFixed(1)+'" x2="'+x.toFixed(1)+'" y1="'+g.t+'" y2="'+g.b+'" stroke="var(--ink3)"/><text x="'+(x+(rt?-4:4)).toFixed(1)+'" y="'+(g.t-5)+'" style="text-anchor:'+(rt?'end':'start')+'">'+(feeAt(o.a.loan,feeDrop(o.a.loan))?'Giảm phí ':'Hết phí ')+fmtD(feeDrop(o.a.loan))+'</text>';}
 ln('need',D.co[o.a.id]);ln('use','var(--ink)');
 return '<svg viewBox="0 0 '+g.W+' '+g.H+'" class="lchart dpsvg" data-c="3" role="img" aria-label="Tiền dư so với số cần để tất toán">'+s+'<g id="dp-c3">'+dpDots(D,g)+'</g><rect width="'+g.W+'" height="'+g.H+'" fill="transparent"/></svg>';
}
function dpDots(D,g){var o=D.st,q=o.v[o.i],x=g.X(o.i).toFixed(1);return '<line x1="'+x+'" x2="'+x+'" y1="'+g.Y(q.need).toFixed(1)+'" y2="'+g.Y(q.use).toFixed(1)+'" stroke="var(--ink2)" stroke-width="1.5"/>'+[['need',D.co[o.a.id]],['use','var(--ink)']].map(function(z){return '<circle cx="'+x+'" cy="'+g.Y(q[z[0]]).toFixed(1)+'" r="5" fill="'+z[1]+'" stroke="var(--surface)" stroke-width="2"/>';}).join('');}
function dpSettleRead(D){var o=D.st,q=o.v[o.i],d=q.use-q.need,c=function(l,v,k){return '<span>'+l+'<b'+(k?' class="'+k+'"':'')+'>'+milT(v)+'</b></span>';};
 return '<div class="dpsum">'+c('Kỳ '+fmtMY(D.cols[q.k].from)+' cần',q.need)+'<span></span>'+c('Dùng được',q.use)+'<span></span>'+c(d<0?'Còn thiếu':'Dư ra',Math.abs(d),d<0?'exp':'inc')+'</div>';}
function dpSettleBox(D){
 var o=D.st,z=o.at>=0?o.v[o.at]:null,l=o.v[o.v.length-1],x=z?null:o.v.filter(function(q){return q.use>=q.need;})[0],keep=o.v[o.i].keep;
 var say=z?'<b>Kỳ lương '+fmtMY(D.cols[z.k].from)+' đủ tiền tất toán.</b> Cần '+milT(z.need)+', dùng được '+milT(z.use)+'.':x?'<b>Số dư đủ từ kỳ lương '+fmtMY(D.cols[x.k].from)+'</b>, nhưng '+(D.o.hot>0?'đang có nợ thẻ quá hạn, trả phần đó trước.':'app chưa khuyên tất toán vì chưa có lợi hoặc các kỳ sau dễ thiếu tiền.'):'<b>Chưa đủ tiền tất toán sớm.</b> Theo lịch trả hằng tháng thì hết nợ khoảng '+fmtMY(D.cols[Math.min(D.cols.length-1,l.k+1)].from)+'.';
 return (D.own.length>1?'<div class="seg mini dpseg">'+D.own.map(function(a){return '<button data-act="dp-loan" data-id="'+a.id+'" class="'+(a===o.a?'on':'')+'" aria-pressed="'+(a===o.a)+'">'+esc(a.name)+'</button>';}).join('')+'</div>':'')+'<div class="card fcbox">'+dpLines(D)+'<div id="dp-r3">'+dpSettleRead(D)+'</div><div class="lg fclg">'+dpSw(D.co[o.a.id],'Cần để tất toán (gồm phí)')+dpSw('var(--ink)','Tiền dư dùng được')+'</div><p class="dpsay">'+say+'</p><p class="hint dph">Tính theo ngân sách. Tiền dư dùng được đã trừ chi tiêu, nợ thẻ, trả góp và phần phải giữ lại (kỳ đang xem: '+mil(keep)+'). Không gồm tiền trong quỹ.</p></div>';
}
/* Câu kết luận trên cùng */
function dpNote(D){
 var o=D.o,P=D.P,c=D.cols[0],R=D.cols.slice(1,DP_N),sh=R.filter(function(x){return x.short>=5e4;}),d=c.have-c.must,g=D.PP.pay,t,s=[];
 if(o.hot>0){t='Trả '+mil(o.hot)+' nợ thẻ quá hạn trước, phần này đang bị tính lãi.';}
 if(c.short>=5e4){var a='Từ nay tới '+D.till+' thiếu '+upTr(c.short)+' để trả nợ.';if(t)s.push(a);else t=a;
  if(o.fl>=1e5)s.push('Đã tính cả phần thường quẹt thẻ khoảng '+mil(Math.round(o.fl/1e5)*1e5)+' từ nay tới lúc đó.');
  s.push(P.spendRes>=c.short?'Chi bớt '+upTr(c.short)+' thì đủ.':'Dù chưa chi tiêu gì vẫn không đủ trả.');}
 else{var b=c.must>0?'Từ nay tới '+D.till+' đủ tiền trả nợ, còn '+dnTr(d)+'.':'Từ nay tới '+D.till+' không còn khoản nào phải trả.';if(t)s.push(b);else t=b;
  if(o.fl>=1e5&&d-o.fl<=-1e5)s.push('Đủ là nhờ quẹt thẻ khoảng '+mil(Math.round(o.fl/1e5)*1e5)+' như các kỳ trước; nếu trả hết bằng tiền mặt thì thiếu '+upTr(o.fl-d)+'.');}
 var nx=c.L.filter(function(x){return !x.exp&&x.date;})[0];if(nx&&!(o.hot>0))s.push('Khoản gần nhất: '+esc(nx.name)+' '+mil(nx.amt)+', ngày '+fmtDM(nx.date)+'.');
 if(o.noDate)s.push('Có thẻ chưa khai ngày sao kê nên tính như phải trả ngay.');
 if(sh.length)s.push((sh.length===1?'Kỳ lương '+fmtMY(sh[0].from)+' thiếu tiền':sh.length+' kỳ sau thiếu tiền, sớm nhất '+fmtMY(sh[0].from))+', chạm cột viền đỏ để xem.');
 else if(g&&!(o.hot>0)&&!(c.short>=5e4))s.push((g.d!==g.p?'Từ ngày '+fmtD(g.d):'Kỳ lương '+fmtMY(g.p))+' nên '+(g.full?'tất toán '+esc(g.name)+'.':'trả trước '+mil(g.amt)+' cho '+esc(g.name)+'.'));
 return '<div class="notice"><span><b>'+t+'</b>'+(s.length?'<br>'+s.join(' '):'')+'</span></div>';
}
function dpHtml(P,o,PP){
 var D=DPV=dpData(P,o,PP);D.mk=dpMarks(D);D.i1=Math.max(0,Math.min(UI.dpI||0,Math.min(DP_N,D.cols.length)-1));var h=dpNote(D);
 h+='<h2>Từng kỳ lương phải trả bao nhiêu</h2><p class="hint dpt">Triệu đồng. Chạm một cột để xem từng khoản.</p><div class="card fcbox"><div id="dp-1">'+dpBars(D)+'</div>'+dpLegend1(D)+'</div><div id="dp-d">'+dpDetail(D)+'</div>';
 if(D.ls.length)h+='<h2 id="dp-2">Nợ còn lại tới khi hết</h2><p class="hint dpt">Triệu đồng, ước tính nếu giữ đúng ngân sách. Chạm biểu đồ hoặc chạm một mốc để xem kỳ đó.</p><div class="card"><div class="fcbox">'+dpArea(D)+'<p class="dpsay" id="dp-r2">'+dpRead(D)+'</p><div class="lg fclg">'+(D.cols.some(function(c){return c.card>=5e4;})?dpSw('var(--c2)',D.cols.some(function(c){return c.left<=-5e4;})?'Thẻ và phần thiếu tiền':'Thẻ'):'')+D.ls.map(function(a){return dpSw(D.co[a.id],esc(a.name));}).join('')+(PP.plan?'<span><i style="height:0;width:16px;border-radius:0;border-top:2px dashed var(--ink2)"></i>Nếu không trả trước</span>':'')+'</div></div>'+D.mk.map(function(m,i){return '<button class="row dpr'+(m.k===D.i2?' on':'')+'" data-act="dp-mk" data-n="'+i+'"><span class="dpn">'+(i+1)+'</span><span class="row-main"><span>'+m.t+'</span><small>'+m.s+'</small></span><span class="tx-amt">'+m.d+'</span></button>';}).join('')+(D.e<0?'<p class="hint dph">'+D.ls.filter(function(a){return D.cols[D.cols.length-1].lb[a.id]>=1;}).map(function(a){var i=loanInfo(a);return esc(a.name)+(i.months>LOAN_MAX?': trả đều quá '+LOAN_MAX/12+' năm vẫn chưa hết nợ.':i.payoff?': hết nợ khoảng '+fmtMY(i.payoff)+', ngoài khoảng xem của biểu đồ.':': chưa đủ lịch trả nên chưa tính được ngày hết nợ.');}).join('<br>')+'</p>':'')+'</div>';
 var a=D.own.filter(function(x){return x.id===UI.dpLoan;})[0]||D.own[0];if(a){D.st=dpSettle(D,a);if(D.st.v.length>1)h+='<h2>Khi nào đủ tiền tất toán'+(D.own.length>1?'':' '+esc(a.name))+'</h2><p class="hint dpt">Triệu đồng. Hai đường gặp nhau là đủ tiền. Chạm để xem từng kỳ.</p><div id="dp-3">'+dpSettleBox(D)+'</div>';}
 return h;
}
/* Chạm, kéo trên biểu đồ 2 và 3 */
(function(){var on=null;var go=function(e){var s=on,D=DPV;if(!s||!D||!s.isConnected)return;var r=s.getBoundingClientRect(),two=s.getAttribute('data-c')==='2',n=two?D.n2:D.st.v.length-1,g=dpGeo(n,two?Math.max.apply(null,D.tot.slice(0,n+1).concat(D.base.slice(0,n+1),[1])):Math.max.apply(null,D.st.v.map(function(x){return x.need;}).concat([1])));
  var i=Math.max(0,Math.min(n,Math.round(((e.clientX-r.left)/r.width*g.W-g.l)/(g.W-g.l-g.r)*n)));if(two)dpPick2(i);else{D.st.i=i;$('#dp-c3').innerHTML=dpDots(D,g);$('#dp-r3').innerHTML=dpSettleRead(D);}};
 document.addEventListener('pointerdown',function(e){on=e.target.closest?e.target.closest('.dpsvg[data-c]'):null;go(e);});document.addEventListener('pointermove',go);['pointerup','pointercancel'].forEach(function(k){document.addEventListener(k,function(){on=null;});});})();
function subDebtPlan(){
 var m=metrics();var em=emergencyFund();var E=em?fundBalance(em):0,Et=emTarget(em);
 var P=cardPlan();var amt=Number(S.settings.prepayAmt)||50000000;
 var rows=cardPlanRows(P);
 var o=cardSetAside(P);var cardHtml=P.list.length?'<h2>Thẻ nên trả ngay</h2><div class="card">'+(P.steps.length?P.steps.map(function(s,i){return '<div class="row"><span class="row-ic">'+(i+1)+'</span><span class="row-main"><span>'+cardNm(s.a)+'</span><small>'+s.why+'</small></span><span class="tx-amt">'+grp(s.amount)+'</span><span class="rec-act"><button class="btn sm primary" data-act="plan-pay" data-id="'+s.a.id+'" data-v="'+s.amount+'">Ghi trả</button></span></div>';}).join(''):'<div class="row"><span class="row-main"><span>Chưa cần trả thêm lúc này</span><small>Xem hạn từng thẻ bên dưới</small></span></div>')+'</div>'+
  (P.lack>=1e3?'<div class="notice"><span><b>Tiền đang có không đủ, còn thiếu '+grp(P.lack)+'</b> cho phần quá hạn và phần tới hạn trước ngày lương '+fmtDM(P.payday)+(P.minLack>=1e3?', trong đó thiếu '+grp(P.minLack)+' tiền trả tối thiểu':'')+'.'+(P.short>=1e3?' Đã chừa '+grp(P.short)+' cho khoản sắp tới hạn mà quỹ không đủ.':'')+'</span></div>':P.short>=1e3?'<div class="notice">Đã chừa '+grp(P.short)+' cho khoản sắp tới hạn mà quỹ không đủ.</div>':'')+
  (P.spendFull>0?'<div class="notice">Kế hoạch dùng '+grp(P.spendFull)+' trong tiền giữ cho chi tiêu để trả ĐỦ sao kê. Từ nay tới ngày lương '+fmtDM(P.payday)+', chi tiêu bằng chính thẻ vừa trả đủ (khoản quẹt mới vẫn miễn lãi tới hạn kỳ sau) thay vì tiền mặt. Chỉ làm khi trả đủ được cả sao kê trước hạn; không đụng tiền trả khoản vay.</div>':'')+
  (P.spendMin>0?'<div class="notice">Kế hoạch dùng '+grp(P.spendMin)+' trong tiền giữ cho chi tiêu để trả TỐI THIỂU (tránh phí chậm trả, nợ xấu). Chi tiêu tới ngày lương nên quẹt bằng thẻ đã trả đủ sao kê (còn miễn lãi); không quẹt thẻ còn nợ sao kê chưa trả đủ vì khoản quẹt mới bị tính lãi ngay.</div>':'')+
  '<h2>Từng thẻ</h2><div class="card">'+rows.map(function(r){return '<div class="row" style="align-items:flex-start"><span class="row-main"><span>'+cardNm(r.a)+' · nợ '+grp(r.debt)+'</span>'+r.parts.map(function(t){return '<small>'+t+'</small>';}).join('')+'</span></div>';}).join('')+'</div>'+
  '<details class="fold"><summary>App xếp thứ tự trả thẻ thế nào</summary><p class="hint">(1) trả đủ mức tối thiểu của mọi thẻ để khỏi phí chậm trả và nợ xấu, thẻ chưa nhập số của ngân hàng thì ước tính '+MIN_PCT+'%; (2) trả phần quá hạn đang chịu lãi, lãi suất cao trước; (3) trả ĐỦ dư nợ sao kê chưa tới hạn để giữ miễn lãi, vì trả thiếu là bị tính lãi trên mọi giao dịch kỳ đó từ ngày quẹt và mất miễn lãi kỳ sau; (4) tiền còn lại trả bớt sao kê không trả đủ được; (5) phần chưa lên sao kê chưa cần trả sớm. Trước khi chia, app đã chừa chi tiêu, trả vay và khoản tới hạn trước ngày lương mà quỹ không đủ. Hạn trả app nhắc sớm hơn hạn ngân hàng 2 ngày làm việc, không tính cuối tuần và ngày lễ. Nhập số sao kê ngân hàng trong màn từng thẻ để số liệu chính xác. Không đụng tới tiền đã để trong quỹ.</p></details>'
  :'';
 var loanHtml=loans().map(function(a){var c=prepayCompare(a,amt);if(!c)return '';var L=a.loan||{};
  if(c.bad)return '<h2>'+esc(a.name)+'</h2><div class="card"><p class="hint keep" style="padding:0 14px">Số trả mỗi tháng không đủ trả lãi nên nợ không giảm. '+(c.ok?(c.full?'Tất toán ngay ':'Trả trước ngay ')+grp(c.x)+(c.x>=loanInfo(a).bal?' thì hết nợ':c.leftNow>0?' thì nợ bắt đầu giảm, sau '+LOAN_MAX/12+' năm còn nợ '+grp(c.leftNow):' thì hết nợ sau '+c.monthsNow+' tháng')+(c.feeNow?', phí '+grp(c.feeNow):'')+'.':'Trả trước '+grp(c.x)+' vẫn chưa đủ, cần khoảng '+grp(c.min)+' trở lên'+(c.minFee?', cộng phí khoảng '+grp(c.minFee)+',':'')+' thì nợ mới giảm.')+' Hãy kiểm tra lại thông tin khoản vay.</p></div>';
  var noTerm=L.feePct==null&&!(L.feeUntil&&L.feeUntil<todayStr());
  var now='<div class="kv" style="border-bottom:0"><span>'+(c.full?'Tất toán ngay '+grp(c.x):'Trả trước ngay '+grp(c.x))+'</span><b class="'+(c.netNow<0?'exp':'inc')+'">'+(c.netNow<0?'lỗ ':'lợi ')+grp(c.netNow)+'</b></div><small class="muted" style="display:block;padding:0 14px 10px;border-bottom:1px solid var(--line)">Đỡ lãi ≈ '+grp(c.saveNow)+(c.monthsLess>0&&isFinite(c.monthsLess)?' (xong sớm '+c.monthsLess+' tháng)':'')+(c.left>0?' trong '+LOAN_MAX/12+' năm. Không trả trước thì lúc đó vẫn còn nợ '+grp(c.left)+(c.leftNow>0?', trả trước thì còn '+grp(c.leftNow):', trả trước thì hết nợ sau '+c.monthsNow+' tháng'):'')+(c.feeNow?' − phí '+grp(c.feeNow)+' ('+String(feeAt(L,todayStr())).replace('.',',')+'%)':noTerm?' · chưa gồm phí':' · miễn phí')+'</small>';
  var wait=c.wait?'<div class="kv" style="border-bottom:0"><span>Chờ tới '+fmtD(c.wait.date)+(feeAt(L,c.wait.date)>0?' (phí '+String(feeAt(L,c.wait.date)).replace('.',',')+'%)':' (miễn phí)')+(c.full?' rồi tất toán '+grp(c.wait.x):'')+'</span><b class="'+(c.wait.net<0?'exp':'inc')+'">'+(c.wait.net<0?'lỗ ':'lợi ')+grp(c.wait.net)+'</b></div><small class="muted" style="display:block;padding:0 14px 10px;border-bottom:1px solid var(--line)">Đỡ lãi ≈ '+grp(c.wait.save)+(c.wait.cost?' (ít hơn trả ngay '+grp(c.wait.cost)+' vì vẫn chịu lãi những ngày chờ)':'')+(c.wait.fee?' − phí '+grp(c.wait.fee):' · miễn phí')+'</small>':'';
  var verdict=c.wait?(c.wait.net>c.netNow?'Nên chờ tới '+fmtD(c.wait.date)+': '+(c.wait.net>0?'lợi':'đỡ thiệt')+' hơn '+grp(c.wait.net-c.netNow)+'.':'Trả ngay '+(c.netNow>0?'lợi':'đỡ thiệt')+' hơn chờ '+grp(c.netNow-c.wait.net)+'.'):(c.netNow>0?'Trả trước có lợi.':'Trả trước không có lợi.');
  var need=c.full?'Cần '+mil(c.x+c.feeNow)+' (gồm phí) để tất toán ngay'+(c.wait?', khoảng '+mil(c.wait.x+c.wait.fee)+' nếu chờ tới '+fmtD(c.wait.date):'')+'; chưa gồm lãi phát sinh tới ngày trả. ':'';
  return '<h2>'+esc(a.name)+'</h2><div class="card">'+(noTerm?'<p class="hint" style="padding:0 14px">'+(L.feeAfter>0?'Chưa nhập phí trả trước hiện tại: kết quả trả ngay là TẠM TÍNH, chưa gồm phí.':'Chưa nhập phí trả trước: kết quả dưới đây là TẠM TÍNH, chưa gồm phí.')+' Mở khoản vay → Sửa thông tin để nhập.</p>':'')+now+wait+'<p style="margin:0;padding:10px 14px"><b>'+verdict+'</b>'+(need?'<br><small class="muted">'+need+'</small>':'')+'</p></div>';}).join('');
 var fold=function(t,h,op){return '<details class="fold"'+(op?' open':'')+'><summary>'+t+'</summary>'+h+'</details>';};
 var PP=prepayPlan();if(o.hot>0)PP.plan=null;if(budget().salary>0&&!PP.R)PP.R=forecast({n:Math.min(120,Math.max(DP_N,loans().reduce(function(x,a){return Math.max(x,loanInfo(a).months||0);},0)+2)),pre:[]});
 var pre='<h2>Trả trước khoản vay</h2>'+(loanHtml?prepayHtml(o,PP)+fold('Tính thử với số tiền khác','<p class="hint">Coi như đã có sẵn tiền, không xét dự báo dòng tiền. <button class="btn sm" data-act="prepay-amt">Giả định trả: '+mil(amt)+'</button></p>'+loanHtml+'<p class="hint">Đỡ lãi tính theo lãi suất hiện tại, giữ nguyên số trả mỗi tháng (trả trước thì xong sớm hơn). Khoản vay chỉ cho tất toán thì tính trên toàn bộ dư nợ. Đây là ước tính, hỏi lại ngân hàng số chính xác trước khi trả.</p>',UI.preOpen):
  '<p class="empty">Chưa có khoản vay có lãi và lịch trả.</p>'),cash=cashPlanHtml(P,o,m,E,Et);DPV=null;
 if(!PP.R)return subHeader('Kế hoạch trả nợ')+'<h2>Tiền đang có và các khoản phải lo</h2>'+cash+cardHtml+pre; /* chưa đặt lương: chưa vẽ được theo kỳ lương */
 return subHeader('Kế hoạch trả nợ')+(P.list.length||loans().some(function(a){return loanInfo(a).bal>0;})?dpHtml(P,o,PP):'<div class="notice">Không còn nợ thẻ hay nợ vay.</div>')+
  '<h2>Chi tiết</h2>'+fold('Tiền đang có và các khoản phải lo',cash)+(cardHtml?fold('Thẻ nên trả ngay và từng thẻ',cardHtml,o.hot>0):'')+(loanHtml?fold('Trả trước khoản vay',pre,UI.preOpen):'');
}

/* ---------- Sự kiện 2.0 ---------- */
var ACT2={
 'hist-remove':function(el){var id=el.getAttribute('data-id');var h=(S.settings.histImports||[]).filter(function(x){return x.id===id;})[0];if(!h)return;confirmBox('Gỡ '+grp(h.count)+' giao dịch lịch sử?','Các giao dịch đã nhập từ '+esc(h.source||id)+' sẽ bị xóa, số dư đầu các tài khoản trả lại như trước, số dư hiện tại giữ nguyên. Tài khoản, hạng mục đã tạo lúc nhập vẫn giữ (tài khoản ở dạng ẩn).','Gỡ').then(function(ok){if(!ok)return;histRemove(id).then(function(n){toast('Đã gỡ '+grp(n)+' giao dịch, số dư đầu đã trả lại như trước');render();scheduleAutoSync();}).catch(function(e){toast('Không gỡ được: '+e.message,true);});});},
 'rec-edit':function(el){var id=el.getAttribute('data-id');recForm(id?recList().filter(function(x){return x.id===id;})[0]:null);},
 'rec-do':function(el){var r=recList().filter(function(x){return x.id===el.getAttribute('data-id');})[0];if(!r)return;var occ=el.getAttribute('data-occ');var rf=r.kind==='expense'?recFund(r):null;openEntry(null,{type:r.kind,amount:r.amount||0,categoryId:r.categoryId||null,accountId:r.accountId,toAccountId:r.toAccountId||null,note:r.name,fundId:rf?rf.id:null});if(E)E.recRef={id:r.id,occ:occ};},
 'rec-ics':function(){var ev=recList().map(recEvent).filter(Boolean);if(!ev.length)return toast('Chưa có khoản định kỳ nào sắp tới',true);openIcs(icsFile(ev),'sotien-khoan-dinh-ky.ics');},
 'rec-skip':function(el){var id=el.getAttribute('data-id'),occ=el.getAttribute('data-occ');recMark(id,occ,'skip').then(function(){toast('Đã bỏ qua kỳ '+fmtDM(occ));render();});},
 'pl-save':function(){planSaveForm();},'pl-paste':function(){planPaste();},'pl-big':function(){planBigPick();},'pl-open':function(el){planOpen(el.getAttribute('data-id'));},
 'pl-line':function(){plansSave({hide:!plansOf().hide}).then(render);},'pl-pick':function(el){UI.plI=Number(el.getAttribute('data-n'));render();window.scrollTo(0,0);},'pl-step':function(el){UI.plI=(UI.plIx||0)+Number(el.getAttribute('data-n'));render();},
 'pl-span':function(el){UI.plSpan=el.getAttribute('data-v');render();},
 'pl-skip':function(){plansSave({seen:cycleAt().from}).then(render,function(){toast('Không lưu được',true);});},
 'fc-edit':function(){fcForm();},
 'fc-raise':function(){fcRaiseForm();},
 'fc-due':function(el){fcDueAsk(el.getAttribute('data-id'));},
 'fc-unit':function(el){UI.fcNom=el.getAttribute('data-v')==='1';render();},
 'fc-infl':function(){fcInflForm();},
 'fc-retire':function(){UI.penFrom=true;UI.fcPen=false;UI.sub='pension';render();window.scrollTo(0,0);},
 'pen-info':function(el){penInfoForm(el.getAttribute('data-k'));},
 'pen-hist':function(el){var k=el.getAttribute('data-k'),C=penSet(),P=k==='b'?C.b:C.a;if(!P.info)return penInfoForm(k);UI.penWho=k;UI.sub='penhist';render();window.scrollTo(0,0);},
 'pen-mode':function(el){var k=UI.penWho==='b'?'b':'a',p={};p[k]=Object.assign(penRaw(k),{mode:el.getAttribute('data-v')});return penSave(p);},
 'pen-quick':function(){penQuickForm();},
 'pen-seg':function(el){penSegForm(Number(el.getAttribute('data-n')));},
 'pen-paste':function(){penPasteForm();},
 'pen-as':function(){penAsForm();},
 'pen-spend-f':function(){penSpendForm();},
 'pen-how':function(el){penHow(el.getAttribute('data-k'));},
 'pen-spend':function(){penSpendHow();},
 'pen-sp':function(el){var m=el.closest('.modal');if(m)m.remove();if(UI.sub!=='penspend')UI.penSpFrom=UI.sub;UI.sub='penspend';render();window.scrollTo(0,0);},
 'pen-adj':function(el){penAdjForm(el.getAttribute('data-k'));},
 'pen-grp':function(el){UI.penG=el.getAttribute('data-k');UI.sub='pengrp';render();window.scrollTo(0,0);},
 'pen-grp-it':function(el){penAdjSet(el.getAttribute('data-k'),null);},
 'pen-med':function(){penMedForm();},
 'pen-split':function(){penSplit();},
 'pen-reset':function(){confirmBox('Trả tất cả về như cũ?','Bỏ hết các mức đã chỉnh cho lúc nghỉ hưu. Y tế tuổi già và các khoản đang khai vẫn giữ nguyên.','Trả về như cũ').then(function(y){if(y)penSave({adj:null});});},
 'pen-need':function(){penNeedHow();},
 'pen-have':function(){penHavePick();},
 'pen-fc':function(){UI.fcI=0;UI.fcHl='';UI.fcEv=null;UI.fcVia=null;UI.penFrom=false;UI.fcPen=true;UI.sub='forecast';return fcSave({span:'life'}).then(function(){window.scrollTo(0,0);});},
 'fc-chg':function(el){fcChgForm(el.getAttribute('data-id'));},
 'fc-big':function(el){fcBigForm(el.getAttribute('data-id'));},
 'fc-bignew':function(){fcBigNew();},
 'fc-bigdue':function(el){fcBigAsk(el.getAttribute('data-id'));},
 'fc-step':function(el){fcPick((UI.fcI||0)+Number(el.getAttribute('data-n')));},
 'fc-ev':function(el){var j=Number(el.getAttribute('data-n')),e=FCV&&FCV.ev[j];if(!e)return;UI.fcEv=j;fcPick(e.i,e.hl||'x');jumpTo('#fc-top');},
 'fc-est':function(el){estOpen(el.getAttribute('data-k'));},
 'fc-back':function(){var b=$('.fcm[data-n="'+UI.fcEv+'"]');jumpTo(b||'#fc-road',1);},
 'fc-span':function(el){var v=el.getAttribute('data-v');UI.fcI=0;UI.fcHl='';UI.fcEv=null;UI.fcVia=null;if(v==='retire'){var fs=fcSettings();if(!(fs.birthY&&fs.retireAge&&fs.birthY+fs.retireAge>parseYMD(todayStr()).getFullYear()))return fcRetireForm(true);return fcSave({span:'retire'});}if(v==='life')return fcSave({span:'life'});return fcSave({span:'',cycles:Number(v)});},
 'prepay-amt':function(){openForm({title:'Số tiền định trả trước',text:'Dùng để so sánh trả trước khoản vay. Khoản vay chỉ cho tất toán thì tính trên toàn bộ dư nợ.',fields:[{key:'v',label:'Số tiền',type:'money',value:Number(S.settings.prepayAmt)||50000000}],onSave:function(v){if(!(v.v>0))return toast('Nhập số tiền',true),false;UI.preOpen=true;return setSetting('prepayAmt',v.v).then(function(){render();});}});},
 'loan-skip':function(el){var id=el.getAttribute('data-id'),occ=el.getAttribute('data-occ');confirmBox('Bỏ qua kỳ '+fmtDM(occ)+'?','Dùng khi kỳ này đã trả ngoài app hoặc không phải trả. App sẽ không nhắc và không giữ tiền cho kỳ này nữa. Nếu sau này vẫn ghi trả kỳ này trong app thì lần ghi đó tính cho kỳ kế tiếp; dư nợ lệch thì chỉnh ở Đối chiếu số dư.','Bỏ qua').then(function(ok){if(!ok)return;var m=Object.assign({},S.settings.loanSkip||{});m[id]=Object.assign({},m[id]||{});m[id][occ]=1;setSetting('loanSkip',m).then(function(){toast('Đã bỏ qua kỳ '+fmtDM(occ));render();});});},
 /* mở đúng kỳ ở Dự báo dòng tiền, tính cả khoản trả trước dự kiến để hai màn ra cùng số */
 'dp-why':function(){if(!DPV)return;var sp=fcSettings().span;UI.dpI=DPV.i1;UI.fcVia={span:sp==='6'?'12':sp,pre:(DPV.PP.plan?DPV.PP.plan.pays:[]).map(function(q){return {k:q.k,id:q.id,amt:q.amt};})};UI.fcI=DPV.i1;UI.fcHl='have';UI.fcEv=null;UI.sub='forecast';render();window.scrollTo(0,0);var el=$('#fc-read');if(el)window.scrollTo(0,Math.max(0,el.getBoundingClientRect().top+window.scrollY-60));},
 'fund-fc':function(el){UI.fcVia=null;UI.fcEv=null;UI.fcI=Number(el.getAttribute('data-v'))||0;UI.fcHl='big';UI.sub='forecast';render();window.scrollTo(0,0);jumpTo('#fc-read');},
 'nt-span':function(el){var v=el.getAttribute('data-v');if(v==='retire'&&!fcSettings().ry)return toast('Nhập năm sinh và tuổi nghỉ hưu ở Dự báo dòng tiền trước',true);UI.netSpan=v;render();},
 'nt-now':function(){if(NTV)ntPick(NTV.now);},
 'dp-mk':function(el){var D=DPV;if(!D)return;var m=D.mk[Number(el.getAttribute('data-n'))];if(!m)return;if(m.k<=D.n2)dpPick2(m.k);if(m.k<Math.min(DP_N,D.cols.length)){UI.dpI=D.i1=m.k;$('#dp-1').innerHTML=dpBars(D);$('#dp-d').innerHTML=dpDetail(D);}jumpTo('#dp-2');},
 'dp-col':function(el){if(!DPV)return;UI.dpI=DPV.i1=Number(el.getAttribute('data-v'));$('#dp-1').innerHTML=dpBars(DPV);$('#dp-d').innerHTML=dpDetail(DPV);},
 'dp-loan':function(el){if(!DPV)return;var id=UI.dpLoan=el.getAttribute('data-id'),a=DPV.own.filter(function(x){return x.id===id;})[0];if(!a)return;DPV.st=dpSettle(DPV,a);$('#dp-3').innerHTML=dpSettleBox(DPV);},
 'plan-pay':function(el){openEntry(null,{type:'transfer',toAccountId:el.getAttribute('data-id'),amount:Number(el.getAttribute('data-v'))||0,note:'Trả thẻ theo kế hoạch'});},
 'split-open':function(el){var t=S.transactions.filter(function(x){return x.id===el.getAttribute('data-id');})[0];if(!t)return;var c=catById(t.categoryId);if(c&&c.role==='salary')openSalarySplit(t);else openBonusSplit(t);},
 'seed-file':function(){var i=$('#seed-input');if(i)i.click();},
 'seed-apply':function(){var sd=window.SOTIEN_SEED;confirmBox('Nạp số dư đầu kỳ?','App sẽ thêm '+sd.accounts.length+' tài khoản với số dư trong file (tài khoản trùng tên đã có thì bỏ qua)'+(sd.budget?', đặt mức ngân sách':'')+(sd.funds?', đặt mục tiêu quỹ':'')+'. Sau đó anh đối chiếu với số dư thật.','Nạp').then(function(ok){if(!ok)return;applySeed().then(function(r){toast('Đã thêm '+r.added+(r.updated?', cập nhật '+r.updated:'')+' tài khoản'+(r.skipped.length?'. Bỏ qua: '+r.skipped.join(', '):'')+(false?', bỏ qua '+r.skipped.length+' trùng tên':''));UI.sub='recon';render();window.scrollTo(0,0);});});},
 'v2-start':function(){setSetting('v2start',todayStr()).then(function(){toast('Kỳ ngân sách bắt đầu từ hôm nay');render();});},
 drill:function(el){var g=function(k){return el.getAttribute('data-'+k);};drillOpen({k:g('k'),v:g('v'),kind:g('kind')||'expense',c:g('c')||null,y:g('y')});},
 'drill-sub':function(el){if(!DRILL)return;DRILL.c=el.getAttribute('data-c')||null;drillOpen(DRILL);},
 'drill-close':function(){drillClose();},
 'drill-pc':function(el){if(!DRILL)return;DRILL.pc=el.getAttribute('data-c')||null;drillOpen(DRILL);},
 'home-acc':function(el){var h=UI.hist;UI.hist={p:h.p,q:'',type:'all',acc:el.getAttribute('data-id'),cat:null};UI.tab='history';UI.sub=null;render();window.scrollTo(0,0);},
 'rep-acc':function(el){var p=JSON.parse(JSON.stringify(UI.rep.p));UI.histInit=true;UI.hist={p:p,q:'',type:'all',acc:el.getAttribute('data-id'),cat:null};UI.tab='history';UI.sub=null;render();window.scrollTo(0,0);},
 'hist-acc-pick':function(){var h=UI.hist;var act=S.accounts.filter(function(a){return !a.archived;}),arch=S.accounts.filter(function(a){return a.archived;});
  var it=function(a){return {v:a.id,ico:accIco(a),label:a.name,sub:ACC_TYPES[a.type]||'',on:h.acc===a.id};};
  pickList('Lọc theo tài khoản',[{items:[{v:'all',icon:'∗',label:'Tất cả tài khoản',on:!h.acc||h.acc==='all'}].concat(act.map(it))}].concat(arch.length?[{h:'Tài khoản đã ẩn',items:arch.map(it)}]:[]),function(v){UI.hist.acc=v;render();});},
 'hist-cat-pick':function(){var h=UI.hist;var it=function(c){return {v:c.id,icon:c.icon||'•',label:c.name,on:h.cat===c.id};};
  var par=function(k,ar){return S.categories.filter(function(c){return c.kind===k&&!c.parentId&&!!c.archived===!!ar;}).map(it);};var arc=par('expense',1).concat(par('income',1));
  pickList('Lọc theo hạng mục',[{items:[{v:'',icon:'∗',label:'Tất cả hạng mục',on:!h.cat},{v:'none',icon:'∅',label:'Không có hạng mục',sub:'Khoản thu, chi chưa gắn hạng mục',on:h.cat==='none'}]},{h:'Chi',items:par('expense')},{h:'Thu',items:par('income')}].concat(arc.length?[{h:'Hạng mục đã ẩn',items:arc}]:[]),function(v){UI.hist.cat=v||null;render();});},
 'quick-pin':function(el){var cid=el.getAttribute('data-id');var x=quickSuggest().filter(function(q){return q.categoryId===cid;})[0];if(!x)return;var l=(S.settings.quick||[]).slice();if(l.some(function(q){return q.categoryId===cid;}))return;if(livePins().length>=QUICK_MAX)return toast('Đã đủ '+QUICK_MAX+' nút ghim',true);l.push({id:uid(),icon:x.icon,label:x.n?quickShort(x.label):x.label,categoryId:cid,amount:x.amount||0,accountId:x.accountId||null});setSetting('quick',l).then(function(){toast('Đã ghim '+(x.n?quickShort(x.label):x.label));render();});},
 'quick-edit':function(el){var id=el.getAttribute('data-id');quickForm(id?(S.settings.quick||[]).filter(function(x){return x.id===id;})[0]:null);},
 'budget-edit':function(){budgetForm();},
 'bud-tog':function(el){UI.budOpen=UI.budOpen||{};var k=el.getAttribute('data-k');UI.budOpen[k]=!UI.budOpen[k];render();},
 'bud-cat':function(el){var cy=cycleAt();drillOpen({k:'bud',v:el.getAttribute('data-id'),sec:el.getAttribute('data-sec'),from:cy.from,to:cy.to});},
 'bud-plan':function(el){budPlanForm(el.getAttribute('data-id'));},
 'fc-fund':function(el){fundFromFc(el.getAttribute('data-id'));},'fc-gap':function(el){gapOpen(Number(el.getAttribute('data-n')));},'fc-gapgo':function(el){UI.fcEv=null;fcPick(Number(el.getAttribute('data-v')),'x');jumpTo('#fc-top');},'fc-split':function(){UI.fcSplit=!UI.fcSplit;var y=window.scrollY;render();window.scrollTo(0,y);},
 'fund-open':function(el){UI.fundFrom=null;UI.fundId=el.getAttribute('data-id');UI.sub='fund';render();window.scrollTo(0,0);},
 'fund-add':function(){fundForm(null);},
 'fund-match':function(){var f=fundById(UI.fundId);if(f&&f.accountId)fundMatch(f);},
 'fund-edit':function(){var f=fundById(UI.fundId);if(f)fundForm(f);},
 'fund-per':function(){var f=fundById(UI.fundId);if(f)fundPerForm(f);},
 'fund-unk':function(){var f=fundById(UI.fundId);if(f)fundUnkForm(f);},
 'fund-setper':function(el){var f=fundById(UI.fundId);if(!f)return;var old=f.perCycle,u0=f.updatedAt,s0=f.synced;f.perCycle=Number(el.getAttribute('data-v'))||0;f.updatedAt=nowIso();f.synced=0;DBX.put('funds',f).then(function(){toast(f.perCycle?'Mỗi kỳ lương nạp '+grp(f.perCycle):'Đã ngừng nạp mỗi kỳ');render();scheduleAutoSync();},function(){f.perCycle=old;f.updatedAt=u0;f.synced=s0;toast('Không lưu được',true);});},
 'paygap-seen':function(){var g=payGap();if(g)setSetting('payGapSeen',{from:cycleAt().from,short:g.short}).then(render,function(){toast('Không lưu được',true);});},
 'fc-real':function(){fcRealPick();},
 'fund-move':function(el){var f=fundById(UI.fundId);if(f)fundMoveForm(f,Number(el.getAttribute('data-v')),null,Number(el.getAttribute('data-x'))||0);},
 'fund-xfer':function(el){var f=fundById(UI.fundId);if(f)fundXferForm(f,Number(el.getAttribute('data-v'))||0);},
 'fund-item':function(){fcBigForm('',{name:'',every:1,fundId:UI.fundId});},
 'fund-items':function(){var h=$('#fund-items');if(h)h.scrollIntoView({behavior:'smooth',block:'start'});},
 'fund-slow':function(){var f=fundById(UI.fundId);if(!f||fundLinked(f))return;var o=[f.mode,f.updatedAt,f.synced];f.mode='slow';f.updatedAt=nowIso();f.synced=0;DBX.put('funds',f).then(function(){toast('Đã đổi sang để dành dần');render();scheduleAutoSync();},function(e){f.mode=o[0];f.updatedAt=o[1];f.synced=o[2];toast('Không ghi được: '+e.message,true);});},
 'fund-zero':function(){var f=fundById(UI.fundId),b=fundBalance(f);if(!(b<0))return;confirmBox('Đưa '+esc(f.name)+' về 0?','Quỹ âm '+grp(-b)+' nghĩa là số tiền đó đã chi từ tiền ngoài quỹ trước đây. App ghi một dòng điều chỉnh, không trừ thêm tiền của anh.','Đưa về 0').then(function(ok){if(!ok)return;addFundMoves([{fundId:f.id,amount:-b,source:'zero',note:'Đưa quỹ âm về 0'}]).then(function(){toast('Đã đưa về 0');render();scheduleAutoSync();},function(e){toast('Không ghi được: '+e.message,true);});});},
 'e-fundtop':function(){syncEntryFromDOM();entryFundTop();},
 'fund-move-edit':function(el){var m=S.fundMoves.filter(function(x){return x.id===el.getAttribute('data-id');})[0];var f=m&&fundById(m.fundId);if(m&&f)fundMoveForm(f,m.amount<0?-1:1,m);},
 'loan-open':function(el){UI.loanId=el.getAttribute('data-id');UI.sub='loan';render();window.scrollTo(0,0);},
 'loan-pay':function(el){var a=accById(el.getAttribute('data-id'));if(a)loanPayForm(a);},
 'loan-edit':function(el){var a=accById(el.getAttribute('data-id'));if(a)loanForm(a);},
 'asset-value':function(el){var a=accById(el.getAttribute('data-id'));if(a)assetValueForm(a);},
 'recon-one':function(el){var a=accById(el.getAttribute('data-id'));if(a)reconOneForm(a);},
 'recon-save':function(){reconSave();},
 'e-need0':function(){syncEntryFromDOM();E.need=null;renderEntry();},
 'e-bshift':function(el){syncEntryFromDOM();E.bshift=Number(el.getAttribute('data-v'))||0;E.bshiftPicked=true;renderEntry();},
 'collect-open':function(){openCollect();},
 'collect-seen':function(){var c=collectTop();if(c)collectMark(c.k).then(render,function(){toast('Không lưu được',true);});},
 'fgap-seen':function(el){fundSeenSet(el.getAttribute('data-id'),true);},
 'fgap-back':function(el){fundSeenSet(el.getAttribute('data-id'),false);},
 'note-all':function(){UI.noteAll=!UI.noteAll;render();},
 'fgap-all':function(){UI.fgapAll=!UI.fgapAll;render();},
 'day-cal':function(){UI.dcAt='';UI.dcDay='';UI.dcK='both';UI.sub='daycal';render();window.scrollTo(0,0);},
 'dc-k':function(el){UI.dcK=el.getAttribute('data-v');render();},
 'dc-go':function(el){UI.dcAt=el.getAttribute('data-v');UI.dcDay='';render();},
 'dc-day':function(el){UI.dcDay=el.getAttribute('data-v');render();},
 'alert-seen':function(){var st=budgetStatus();var A=budgetAlerts(st);var m={};A.list.forEach(function(a){m[a.key]=a.level;});var o={};o[st.cy.from]=m;setSetting('alertSeen',o).then(render,function(){toast('Không lưu được',true);});},
 'close-open':function(el){UI.closeFrom=el.getAttribute('data-from');UI.closeBack=el.getAttribute('data-back')||null;UI.sub='close';render();window.scrollTo(0,0);},
 'close-save':function(el){var f=el.getAttribute('data-from');var cy=cycleAt(f);if(preV2(cy))return;var o=Object.assign({},closings());var ok0=closingKey(cy);var old=ok0?o[ok0]:null;if(ok0&&ok0!==cy.from)delete o[ok0];var ns=closeSnap(cy);if(old){['capNeed','capFlex','capGroups','capDebt','phase'].forEach(function(k){if(old[k]!=null)ns[k]=old[k];});if(old.factor&&cy.factor&&old.factor!==cy.factor){var kf=cy.factor/old.factor;ns.capNeed=Math.round(ns.capNeed*kf/1000)*1000;ns.capFlex=Math.round(ns.capFlex*kf/1000)*1000;var g2={};Object.keys(ns.capGroups||{}).forEach(function(g){g2[g]=Math.round(ns.capGroups[g]*kf/1000)*1000;});ns.capGroups=g2;} /* kỳ đổi số ngày: trần theo tỉ lệ mới */ns.result=Math.round((ns.capNeed-ns.need)+(ns.capFlex-ns.flex));}o[cy.from]=ns; /* chốt lại: giữ trần lúc chốt lần đầu */var ks=Object.keys(o).sort();while(ks.length>36){delete o[ks.shift()];}setSetting('closings',o).then(function(){toast('Đã chốt kỳ '+fmtDM(cy.from)+' – '+fmtDM(cy.to));render();scheduleAutoSync();},function(e){toast('Không lưu được: '+e.message,true);});},
 'e-freq':function(){syncEntryFromDOM();var a=catAttr(catById(E.categoryId)).freq,v=(E.freq||a)==='KTX'?'TX':'KTX';E.freq=v===a?null:v;renderEntry();},
 'need-back':function(el){needBack([el.getAttribute('data-id')]);},
 'need-all':function(){var l=needOld();confirmBox('Đưa '+l.length+' khoản về theo hạng mục?','Số tiền và hạng mục giữ nguyên, chỉ đổi nhóm Thiết yếu, Linh hoạt. Thống kê các kỳ có những khoản này sẽ đổi theo.','Đưa về').then(function(ok){if(ok)needBack(l.map(function(t){return t.id;}));});},
 'e-who':function(el){syncEntryFromDOM();E.forWho=el.getAttribute('data-v');renderEntry();},
 'e-fund':function(){syncEntryFromDOM();openFundPicker(function(id){E.fundId=id;E.fundAuto=0;E.fundPicked=1;renderEntry();});},
 'tx-sort':function(el){SORT[el.getAttribute('data-ctx')]=el.getAttribute('data-v');if($('#drill'))drillRefresh();else render();},
 'e-pin':function(el){var x=entryQuick().filter(function(q){return q.id===el.getAttribute('data-id');})[0];if(!x||!E)return;syncEntryFromDOM();
  E.categoryId=x.categoryId;E.forWho=catAttr(catById(x.categoryId)).forWho;E.need=null;E.freq=null;
  if(!E.amount||E.amount===E.pinAmt){E.amount=x.amount||0;E.pinAmt=E.amount;} /* số tiền anh đã gõ thì giữ nguyên */
  if(!E.accPicked){var a=x.accountId?accById(x.accountId):null;E.accountId=a&&!a.archived?a.id:E.accDef;} /* tài khoản anh đã tự chọn thì giữ nguyên */
  entryAutoFund();renderEntry();},
 'kp-hide':function(){kpShow('');},
 'e-ev-clear':function(){syncEntryFromDOM();E.event='';renderEntry();},
 'pin-pick':function(){openPinPicker();},
 'bal-all':function(){UI.balAll=!UI.balAll;render();},
 'ev-open':function(el){var bk=UI.sub==='events'?'events':(UI.sub==='event'?UI.evBack:UI.sub);UI.evKey=stripVN(el.getAttribute('data-name'));UI.evBack=bk||null;drillClose();UI.sub='event';render();window.scrollTo(0,0);},
 'ev-rename':function(){var e=evGet(UI.evKey);if(e)evRenameForm(e);},
 'ev-merge':function(){var e=evGet(UI.evKey);if(e)evMergePick(e);},
 'ev-auto':function(el){evAutoForm(el.getAttribute('data-name')||'');},
 'ev-auto-off':function(){setSetting('evAuto',null).then(function(){toast('Đã tắt tự gắn sự kiện');render();});},
 'e-split-add':function(){syncEntryFromDOM();E.split.push({person:'',amount:0});renderEntry();var r=$$('.sp-name');if(r.length)r[r.length-1].focus();},
 'e-split-del':function(el){syncEntryFromDOM();E.split.splice(Number(el.getAttribute('data-i')),1);renderEntry();},
 'e-split-even':function(){syncEntryFromDOM();if(!E.amount)return toast('Nhập tổng số tiền trước',true);var n=E.split.length+1;var each=Math.floor(E.amount/n/1000)*1000;E.split.forEach(function(x){x.amount=each;});renderEntry();}
};
document.addEventListener('input',function(e){
 var t=e.target;if(!E)return;
 if(t.id==='e-amt'){syncEntryFromDOM();fundNoteRefresh();}
 if(t.id==='e-amt'||(t.classList&&t.classList.contains('sp-amt'))){syncEntryFromDOM();var o=$('#e-own');if(o){var v=splitOwn();o.textContent=fmtMoney(v);o.className=v<0?'exp':'';}fundNoteRefresh();}
});
document.addEventListener('change',function(e){var t=e.target;if(t&&t.name==='done'&&t.closest){var m=t.closest('.modal');var sb=m&&m.querySelector('[data-m=save]');if(sb)sb.textContent=t.checked?'Tiếp tục':'Ghi';}});
document.addEventListener('change',function(e){
 if(!e.target||e.target.id!=='seed-input'||!e.target.files||!e.target.files[0])return;
 var rd=new FileReader();rd.onload=function(){var d;try{d=JSON.parse(rd.result);}catch(x){return toast('File không đúng định dạng',true);}
  if(d&&d.kind==='sotien-history')return histAsk(d);
  if(!d||!Array.isArray(d.accounts)||!d.accounts.length)return toast('File không có danh sách tài khoản',true);
  window.SOTIEN_SEED=d;ACT2['seed-apply']();};rd.readAsText(e.target.files[0]);e.target.value='';
});
document.addEventListener('input',function(e){
 var t=e.target;var r=t.closest&&t.closest('.recon');if(!r||!(t.classList.contains('rc-v')||t.classList.contains('rc-o')))return;var a=accById(r.getAttribute('data-id'));var vi=r.querySelector('.rc-v'),oc=r.querySelector('.rc-o');var d=a&&vi.value.trim()?reconDiff(a,digits(vi.value),!!(oc&&oc.checked)):0;var s=r.querySelector('.rc-d');s.textContent=d?('Chênh '+(d>0?'+':'−')+grp(Math.abs(d))+(Math.abs(d)>=RECON_SMALL?' · cần ghi lý do':'')):(vi.value.trim()?'Khớp':'');s.className='rc-d'+(Math.abs(d)>=RECON_SMALL?' exp':'');
});

/* ---------- Khác, hạng mục (2.0) ---------- */
function viewMore(){
 var pend=pendingCount();var last=S.settings.lastSync?new Date(S.settings.lastSync):null;var m=metrics();var b=budget();
 var item=function(sub,icon,title,subtitle,badge){return '<button class="row" data-act="more" data-sub="'+sub+'"><span class="row-ic">'+icon+'</span><span class="row-main"><span>'+title+'</span><small>'+subtitle+'</small></span>'+(badge?'<span class="badge">'+badge+'</span>':'')+'<span class="chev">›</span></button>';};
 return '<header class="top"><h1>Khác</h1></header>'+
  '<button class="btn sm" data-act="pin-pick" style="margin:6px 0 0">📌 Chọn mục ghim lên Tổng quan'+(homePins().length?' ('+homePins().length+'/'+PIN_MAX+')':'')+'</button><h2>Tiền và nợ</h2><div class="card menu">'+
  item('accounts','💳','Tài khoản',S.accounts.filter(function(a){return !a.archived;}).length+' tài khoản đang dùng')+
  item('cards','💳','Thẻ tín dụng',(function(){var al=dueAlerts()[0];var n=cards().length;return n?(al?esc(al.a.name)+' còn '+grp(al.s.left)+', '+dueTxt(al.s.due):n+' thẻ · không có kỳ cần trả'):'Hạn trả, miễn lãi, hoàn tiền';})(),(function(){var n=dueSoon().length;return n?n+' sắp hạn':'';})())+
  item('funds','🫙','Quỹ',liveFunds().length+' quỹ · '+grp(m.funds))+
  item('debts','🤝','Vay nợ theo người',(function(){var d=debtSummary();return (d.recv||d.pay)?'Phải thu '+grp(d.recv)+' · Phải trả '+grp(d.pay):'Chưa có khoản vay';})())+
  item('net','📒','Tài sản và nợ','Tài sản ròng '+(m.net<0?'−':'')+grp(m.net))+
  item('recon','⚖️','Đối chiếu số dư','Nhập số dư thật, app ghi chênh lệch')+
  '</div><h2>Kế hoạch</h2><div class="card menu">'+
  item('budget','🧭','Ngân sách kỳ lương','Linh hoạt tối đa '+grp(b.flex)+' mỗi kỳ')+
  item('forecast','🔭','Dự báo dòng tiền','Tiền dư, nợ, quỹ tới 10 năm hoặc tới khi nghỉ hưu')+
  item('debtplan','🎯','Kế hoạch trả nợ','Trả thẻ nào trước, có nên trả trước khoản vay')+
  item('pension','🌴','Lương hưu',(function(){var N=penPlan(0);return N?'Ước tính '+milT(N.cA.real+(N.cB?N.cB.real:0))+' mỗi tháng, giá hôm nay':'Ước tính lương hưu và tiền cần để dành';})())+
  '</div><h2>Ghi chép</h2><div class="card menu">'+
  item('recurring','🗓️','Khoản định kỳ',(function(){var n=recList().length;var d=recDue().length;return (n?n+' khoản':'Học phí, gói đăng ký, điện nước')+(d?' · '+d+' sắp đến hạn':'');})())+
  item('events','🏷️','Sự kiện',(function(){var n=evList().length,a=evAuto();return (n?n+' sự kiện':'Xem chi tiêu theo chuyến đi, dịp lễ')+(a?' · đang tự gắn '+esc(a.name):'');})())+
  item('categories','🗂️','Hạng mục',S.categories.filter(function(c){return !c.archived;}).length+' hạng mục'+(needOld().length?' · '+needOld().length+' khoản nên xem lại nhóm':''))+
  item('quick','⚡','Nút ghi nhanh',Math.min(livePins().length,QUICK_MAX)+' nút ghim trong màn ghi giao dịch')+
  '</div><h2>Dữ liệu và ứng dụng</h2><div class="card menu">'+
  item('sync','☁️','Đồng bộ Google Sheets',inArt()?'Chỉ hoạt động ở bản cài trên iPhone':(S.settings.scriptUrl?(last?'Lần cuối '+pad(last.getDate())+'/'+pad(last.getMonth()+1)+' '+pad(last.getHours())+':'+pad(last.getMinutes()):'Chưa đồng bộ lần nào'):'Chưa cấu hình'),pend&&S.settings.scriptUrl&&!inArt()?pend+' chờ':'')+
  item('export','📤','Xuất dữ liệu, sao lưu','Excel, CSV, JSON')+
  item('pin','🔒','Mã khóa app',S.settings.pinHash?'Đang bật':'Chưa đặt')+
  item('guide','📖','Hướng dẫn','Cài lên iPhone, ngân sách, quỹ, Google Sheets')+
  '</div><p class="hint" style="text-align:center;margin-top:18px">Sổ Tiền '+APP_VERSION+' · dữ liệu lưu trên thiết bị này</p>';
}
function catForm(c,kind,parentId){
 var isNew=!c;c=c||{name:'',icon:'',kind:kind,parentId:parentId||null,archived:false};
 var parents=S.categories.filter(function(x){return x.kind===c.kind&&!x.parentId&&x.id!==c.id&&!x.archived;});
 var hasKids=!isNew&&S.categories.some(function(x){return x.parentId===c.id;});
 var fields=[{key:'name',label:'Tên',value:c.name,autofocus:true},{key:'icon',label:'Biểu tượng: chạm để chọn, để trống thì theo hạng mục cha',type:'emoji',value:c.icon,names:function(el){var s=el.querySelector('[name=parentId]'),p=s&&catById(s.value);return [el.querySelector('[name=name]').value,p?p.name:''];}}];
 if(!hasKids)fields.push({key:'parentId',label:'Thuộc hạng mục cha',type:'select',value:c.parentId||'',options:[['','(là hạng mục cha)']].concat(parents.map(function(p){return [p.id,p.name];}))});
 var isExpChild=c.kind==='expense'&&(c.parentId||!isNew&&!hasKids);
 if(c.kind==='expense'){var a=catAttr(c);
  fields.push({key:'need',label:'Nhóm',type:'select',value:c.need||a.need,options:[['TY','Thiết yếu (không bỏ được)'],['LH','Linh hoạt (cắt được)'],['NO','Trả nợ vay']]});
  fields.push({key:'freq',label:'Thời điểm',type:'select',value:c.freq||a.freq,options:[['TX','Thường xuyên'],['KTX','Không thường xuyên']]});
  fields.push({key:'group',label:'Thanh theo dõi (chỉ cho Linh hoạt)',type:'select',value:c.group||'',options:[['','Còn lại']].concat(GROUPS.filter(function(g){return g[0]!=='khac';}))});
  fields.push({key:'forWho',label:'Cho ai mặc định',type:'select',value:c.forWho||a.forWho,options:FOR_WHO.map(function(w){return [w,w];})});
  fields.push({key:'shift',label:'Hay đóng sát ngày lương (ghi gần ngày lương thì hỏi tính vào kỳ nào)'+(c.parentId?'; trống = theo hạng mục cha':''),type:'check',value:!!c.shift});
  var cf=c.fundId&&fundById(c.fundId)?c.fundId:'';fields.push({key:'fundId',label:'Mặc định chi từ quỹ'+(c.parentId?' (trống = theo hạng mục cha)':' (áp dụng cho các hạng mục con)'),type:'select',value:cf,options:[['','Không']].concat(S.funds.filter(function(f){return !f.archived||f.id===cf;}).map(function(f){return [f.id,f.name];}))});
 }
 if(c.kind==='income')fields.push({key:'role',label:'Vai trò',type:'select',value:c.role||'',options:[['','Thường'],['salary','Lương (bắt đầu kỳ ngân sách, mở Chia lương)'],['bonus','Thưởng (mở Chia thưởng)']]});
 if(!isNew)fields.push({key:'archived',label:'Ẩn hạng mục',type:'check',value:!!c.archived});
 openForm({title:isNew?'Thêm hạng mục '+(c.kind==='expense'?'chi':'thu'):'Sửa hạng mục',fields:fields,onSave:function(v){
  if(!v.name)return toast('Nhập tên hạng mục',true),false;
  var now=nowIso();var obj=isNew?{id:uid(),kind:c.kind,createdAt:now,sortOrder:S.categories.length,v2:true}:c;
  c._oldName=c.name;obj.name=v.name;obj.icon=v.icon||'';if(!hasKids)obj.parentId=v.parentId||null;if(!isNew)obj.archived=!!v.archived;obj.updatedAt=now;
  var chg=!isNew&&(obj.name!==c._oldName);
  if(c.kind==='expense'){if(!isNew&&(obj.need!==v.need||obj.freq!==v.freq))chg=true;obj.need=v.need;obj.freq=v.freq;obj.group=v.group||(obj.group==='vo'?'vo':null);obj.forWho=(obj.parentId||v.forWho!=='Cả nhà')?v.forWho:null;obj.fundId=v.fundId||null;obj.shift=v.shift?true:null;}
  if(c.kind==='income')obj.role=v.role||null;delete obj._oldName;
  if(isNew)S.categories.push(obj);
  var rs=[];if(chg){var ids={};ids[obj.id]=1;S.categories.forEach(function(k){if(k.parentId===obj.id)ids[k.id]=1;});S.transactions.forEach(function(t){if(ids[t.categoryId]||ids[t.splitCatId]){t.synced=0;rs.push(t);}});}
  return Promise.all([DBX.put('categories',obj),DBX.bulkPut('transactions',rs)]).then(function(){toast('Đã lưu');render();scheduleAutoSync();});
 },onDelete:isNew?null:function(){
  if(hasKids){toast('Hạng mục còn hạng mục con. Hãy ẩn thay vì xóa.',true);return false;}
  if(S.transactions.some(function(t){return t.categoryId===c.id;})){toast('Hạng mục đã có giao dịch. Hãy ẩn thay vì xóa.',true);return false;}
  if((S.settings.quick||[]).some(function(q){return q.categoryId===c.id;})){toast('Hạng mục đang dùng cho nút ghi nhanh. Sửa nút trước.',true);return false;}
  if(fcSettings().changes.some(function(x){return x.cat===c.id;})){toast('Hạng mục đang nằm trong Khoản chi sẽ thay đổi ở Dự báo. Sửa ở đó trước.',true);return false;}
  return confirmBox('Xóa hạng mục "'+esc(c.name)+'"?','','Xóa').then(function(ok){if(!ok)return false;S.categories=S.categories.filter(function(x){return x.id!==c.id;});return DBX.del('categories',c.id).then(function(){toast('Đã xóa');render();});});
 }});
}
ACT2.edit=function(el){var t=S.transactions.filter(function(x){return x.id===el.getAttribute('data-id');})[0];if(!t)return;if(t.type==='adjust')adjustForm(t);else openEntry(t);};
ACT2['e-cat']=function(){syncEntryFromDOM();openCatPicker(E.type,function(id){E.categoryId=id;if(E.type==='expense'){var a=catAttr(catById(id));E.forWho=a.forWho;E.need=null;E.freq=null;if(!E.id)entryAutoFund();else entryEditAutoFund();}renderEntry();});};
/* Quỹ tự chọn khi ghi mới: theo hạng mục (mặc định chi từ quỹ), không có thì theo tài khoản gắn quỹ. Chỉ thay quỹ do app tự chọn, không thay quỹ người dùng đã chọn. */
/* Sửa khoản chi cũ: chỉ tự chọn quỹ khi hạng mục hoặc tài khoản khác với khoản gốc (quỹ hạng mục trước, rồi quỹ của tài khoản); không động tới quỹ có sẵn hoặc người dùng tự chọn */
function entryEditAutoFund(){if(!E||!E.id||E.type!=='expense'||E.fundPicked||(E.fundId&&!E.fundAuto))return;var cf=E.categoryId!==E.cat0?catFund(catById(E.categoryId)):null;var fa=E.accountId!==E.acc0?fundOfAccount(E.accountId):null;var f=cf||fa||null;if(f&&f===E.overFund){E.fundId=null;E.fundAuto=0;return;} /* khoản đã tính vào ngân sách vì quỹ thiếu: giữ nguyên, muốn chi từ quỹ thì chọn tay */if(f&&f!==E.fundId)toast('Đã chọn chi từ '+fundName(f)+(cf?' (quỹ mặc định của hạng mục)':' (tài khoản gắn quỹ)'));E.fundId=f;E.fundAuto=f?1:0;}

/* ---------- Sự kiện ---------- */
var ACT={
 tab:function(el){UI.tab=el.getAttribute('data-tab');UI.sub=null;render();window.scrollTo(0,0);},
 add:function(){openEntry(null);},
 edit:function(el){var t=S.transactions.filter(function(x){return x.id===el.getAttribute('data-id');})[0];if(t)openEntry(t);},
 'acc-add':function(){accForm(null);},
 'acc-edit':function(el){var a=accById(el.getAttribute('data-id'));if(a)accForm(a);},
 'per-unit':function(el){var p=periodOf(el.getAttribute('data-ctx'));var u=el.getAttribute('data-v');if(u==='custom'){setPeriodUnit(p,'custom');render();openCustomPeriod(p,render);return;}setPeriodUnit(p,u);render();},
 'per-step':function(el){if(stepPeriod(periodOf(el.getAttribute('data-ctx')),Number(el.getAttribute('data-v'))))render();},
 'per-custom':function(el){openCustomPeriod(periodOf(el.getAttribute('data-ctx')),render);},
 'hist-type':function(el){UI.hist.type=el.getAttribute('data-v');render();},
 'rep-kind':function(el){UI.rep.kind=el.getAttribute('data-v');render();},
 'rep-toggle':function(el){var id=el.getAttribute('data-id');UI.rep.open[id]=!UI.rep.open[id];render();},
 more:function(el){UI.sub=el.getAttribute('data-sub');UI.penFrom=UI.fcPen=false;if(UI.sub==='forecast'){UI.fcVia=null;UI.fcHl='';UI.fcEv=null;}render();window.scrollTo(0,0);},
 back:function(el){var y=UI.sub==='fund'&&UI.fundFrom!=null?UI.fundFrom:0;if(y||UI.sub==='fund')UI.fundFrom=null;UI.sub=el.getAttribute('data-sub')||null;render();window.scrollTo(0,y);},
 'cat-tab':function(el){UI.cattab=el.getAttribute('data-v');render();},
 'cat-add':function(el){catForm(null,el.getAttribute('data-kind'),el.getAttribute('data-parent')||null);},
 'cat-edit':function(el){var c=catById(el.getAttribute('data-id'));if(c)catForm(c);},
 'sync-save':function(){var u=$('#sync-url').value.trim(),t=$('#sync-token').value.trim()||S.settings.token||'',a=$('#sync-auto').checked;Promise.all([setSetting('scriptUrl',u),setSetting('token',t),setSetting('autoSync',a)]).then(function(){toast('Đã lưu cấu hình');render();});},
 'sync-test':function(){ACT['sync-save']();setTimeout(function(){setSyncStatus('Đang kiểm tra…');api({action:'ping'}).then(function(j){setSyncStatus('Kết nối tốt. Sheet: '+j.sheet);toast('Kết nối tốt');}).catch(function(e){setSyncStatus('Lỗi: '+e.message);toast(e.message,true);});},300);},
 'sync-now':function(){syncNow(false);},
 'cloud-save':function(){cloudSave();},'cloud-restore':function(){cloudRestore();},'cloud-take':function(){cloudTake();},
 'copy-gs':function(el){var done=function(){toast('Đã sao chép mã Apps Script');};if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(GS_CODE).then(done).catch(function(){var d=el.closest('.screen').querySelector('details');if(d){d.open=true;var r=document.createRange();r.selectNodeContents(d.querySelector('pre'));var s=window.getSelection();s.removeAllRanges();s.addRange(r);toast('Hãy sao chép mã đã được chọn');}});}else toast('Trình duyệt không hỗ trợ sao chép',true);},
 'export-xlsx':function(){exportXLSX();},
 'export-csv':function(){exportCSV();},
 'export-json':function(){exportJSON();},
 'import-undo':function(){undoImport();},
 'backup-later':function(){setSetting('backupSnooze',addDays(todayStr(),7)).then(render);},
 'pin-set':function(){pinSetForm();},
 'pin-remove':function(){pinRemoveForm();},
 'e-cancel':function(){entryCloseAsk();},
 'e-save':function(){saveEntry();},
 'e-delete':function(){deleteEntry();},
 'e-type':function(el){syncEntryFromDOM();var k=el.getAttribute('data-v');var cur=DEBT[E.type]?'debt':E.type;if(k!==cur){if(k==='debt'){E.type='lend';E.categoryId=null;}else{E.type=k;if(k==='transfer')E.categoryId=null;else{var c=E.categoryId?catById(E.categoryId):null;if(!c||c.kind!==k){var rc=recentCats(k)[0];E.categoryId=rc?rc.id:null;}}E.need=null;E.freq=null;E.fundId=null;E.fundAuto=0;E.fundPicked=0;E.forWho=E.type==='expense'?catAttr(catById(E.categoryId)).forWho:'Cả nhà';if(E.id&&E.type==='expense'){if(E.fund0&&E.categoryId===E.cat0&&E.accountId===E.acc0&&fundById(E.fund0))E.fundId=E.fund0;else entryEditAutoFund();}else entryAutoFund();}renderEntry();}},
 'e-dtype':function(el){syncEntryFromDOM();E.type=el.getAttribute('data-v');renderEntry();},
 'e-person-pick':function(el){if(!E)return;E.person=el.getAttribute('data-name');var i=$('#e-person');if(i){i.value=E.person;i.blur();}var h=$('#e-debt-hint');if(h)h.innerHTML=debtHint();peopleRefresh();},
 'e-loan-pick':function(el){if(!E)return;syncEntryFromDOM();var a=accById(el.getAttribute('data-id'));if(!a)return;var i=$('#e-person');if(i)i.blur();var me=E;loanPayForm(a,{date:E.date,acc:E.accountId,amount:E.amount,done:function(){if(E===me)closeEntry();}});},
 'e-fill':function(el){var v=Number(el.getAttribute('data-v'))||0;E.amount=v;var a=$('#e-amt');if(a)a.value=grp(v);},
 'home-chart':function(){UI.hist={p:newPeriod(),q:'',type:'expense',acc:'all',cat:null};UI.tab='history';UI.sub=null;render();window.scrollTo(0,0);},
 'home-cat':function(el){var id=el.getAttribute('data-id');UI.hist={p:newPeriod(),q:'',type:'expense',acc:'all',cat:id||null};UI.tab='history';UI.sub=null;render();window.scrollTo(0,0);},
 'hist-cat-clear':function(){UI.hist.cat=null;render();},
 'hist-acc-clear':function(){UI.hist.acc='all';render();},
 'hist-clear':function(){var h=UI.hist;h.q='';h.type='all';h.acc='all';h.cat=null;render();},
 'debt-person':function(el){UI.person=el.getAttribute('data-name');UI.sub='debt-person';render();window.scrollTo(0,0);},
 'debt-new':function(el){openEntry(null,{type:el.getAttribute('data-v'),person:el.getAttribute('data-name')||'',amount:Number(el.getAttribute('data-amt'))||0});},
 'e-cat':function(){syncEntryFromDOM();openCatPicker(E.type,function(id){E.categoryId=id;renderEntry();});},
 'e-acc':function(){syncEntryFromDOM();openAccPicker(E.type==='transfer'?'Chuyển từ tài khoản':'Tài khoản',entryAcc,E.type==='expense'?'expense':'');},
 'e-accq':function(el){syncEntryFromDOM();var id=el.getAttribute('data-id');if(el.getAttribute('data-k')){E.toAccountId=id;renderEntry();}else entryAcc(id);},
 'e-to':function(){syncEntryFromDOM();openAccPicker('Chuyển đến tài khoản',function(id){E.toAccountId=id;renderEntry();},'to');},
 'card-open':function(el){UI.cardId=el.getAttribute('data-id');UI.sub='card';render();window.scrollTo(0,0);},
 'card-form':function(el){var id=el.getAttribute('data-id');cardForm(id?accById(id):null);},
 'card-stmt':function(el){var a=accById(el.getAttribute('data-id'));if(a&&cardReady(a))stmtForm(a);},
 'card-pay':function(el){var a=accById(el.getAttribute('data-id'));if(a)openEntry(null,{type:'transfer',toAccountId:a.id,amount:Number(el.getAttribute('data-amt'))||0,note:'Trả thẻ '+a.name});},
 'rule-add':function(el){var a=accById(el.getAttribute('data-id'));if(a)ruleForm(a,null);},
 'rule-edit':function(el){var a=accById(UI.cardId);if(!a)return;var r=(a.card.rules||[]).filter(function(x){return x.id===el.getAttribute('data-id');})[0];if(r)ruleForm(a,r);},
 'cal-all':function(){var ev=readyCards().map(recurringEvent);if(!ev.length)return toast('Chưa có thẻ nào khai ngày đến hạn',true);openIcs(icsFile(ev),'sotien-nhac-han-the.ics');},
 'cal-period':function(el){var a=accById(el.getAttribute('data-id'));if(a)openIcs(icsFile([periodEvent(a)]),'sotien-nhac-'+stamp()+'.ics');},
 'close-layer':function(el){var o=el.closest('.overlay,.modal');if(o)o.remove();}
};
Object.assign(ACT,ACT2);
/* Hộp vừa mở: bỏ qua chạm vào nền trong 400 ms đầu (tránh chạm đúp làm hộp đóng ngay) */
(function(){var L=$('#layers');if(!L||!window.MutationObserver)return;new MutationObserver(function(ms){ms.forEach(function(m){m.addedNodes.forEach(function(n){if(n.nodeType===1&&n.classList&&n.classList.contains('pull')){var bx=n.querySelector('.modal-box');if(bx&&!bx._pullMv){bx._pullMv=1;bx.addEventListener('touchmove',function(){},{passive:false});}}if(n.nodeType===1)n._t0=Date.now();});});}).observe(L,{childList:true});
 document.addEventListener('click',function(e){var t=e.target;if(t&&t.classList&&(t.classList.contains('modal')||t.classList.contains('overlay'))&&t._t0&&Date.now()-t._t0<400){e.stopPropagation();e.preventDefault();}},true);})();
document.addEventListener('click',function(e){var el=e.target.closest('[data-act]');if(!el)return;var fn=ACT[el.getAttribute('data-act')];if(fn){e.preventDefault();fn(el);}});
/* 2.2: vuốt từ mép trái sang phải để quay lại */
var E0=null;
(function(){var o=openEntry;openEntry=function(t,p){o(t,p);try{if(E){syncEntryFromDOM();E0=eSig();}}catch(e){E0=null;}};})();
['input','change'].forEach(function(ev){document.addEventListener(ev,function(e){if(e.target&&e.target.type==='search')return;var L=e.target&&e.target.closest&&e.target.closest('#layers > *');if(L)L._dirty=true;},true);});
function entryCloseAsk(){if(!$('#entry'))return;if(E&&E._saving)return;var dirty=true;try{syncEntryFromDOM();dirty=!E0||eSig()!==E0;}catch(e){}
 if(!dirty)return closeEntry();
 return confirmBox('Bỏ khoản đang ghi?','Những gì anh vừa nhập sẽ không được lưu.','Bỏ').then(function(ok){if(ok&&$('#entry'))closeEntry();});}
function goBack(){
 if($('#lock'))return;
 var L=$('#layers');var top=L&&L.lastElementChild;
 if(top){
  if(top.id==='entry')return entryCloseAsk();
  if(top.id==='drill')return drillClose();
  var cancel=top.querySelector('[data-m="cancel"],[data-act="close-layer"]');
  var close=function(){if(cancel)cancel.click();else top.remove();};
  if(top._dirty&&top.querySelector('input:not([type=search]),select,textarea'))return confirmBox('Bỏ thay đổi?','Những gì anh vừa nhập sẽ không được lưu.','Bỏ').then(function(ok){if(ok&&top.parentNode)close();});
  return close();
 }
 var b=$('#app .back');if(!b)return;
 var typed=[].slice.call(document.querySelectorAll('#app input:not([type=search]):not([type=checkbox]),#app textarea')).some(function(i){return i.value!==i.defaultValue;})||[].slice.call(document.querySelectorAll('#app input[type=checkbox]')).some(function(i){return i.checked!==i.defaultChecked;})||[].slice.call(document.querySelectorAll('#app select')).some(function(se){return se.id!=='hist-acc'&&[].slice.call(se.options).some(function(o){return o.selected!==o.defaultSelected;})&&se.options.length>0&&!(se.selectedIndex===0&&![].slice.call(se.options).some(function(o){return o.defaultSelected;}));});
 if(typed)return confirmBox('Bỏ thay đổi?','Những gì anh vừa nhập sẽ không được lưu.','Bỏ').then(function(ok){if(ok&&b.isConnected)b.click();});
 b.click();
}
(function(){var x0=0,y0=0,on=false,dx=0,dyS=0,hint=null,stop=null;
 var clear=function(){on=false;if(hint){hint.remove();hint=null;}};
 var hScroll=function(el){for(var n=el;n&&n.nodeType===1&&n!==document.body;n=n.parentElement){if(n.scrollWidth>n.clientWidth+2&&n.scrollLeft>0){var ox=getComputedStyle(n).overflowX;if(ox==='auto'||ox==='scroll')return true;}}return false;};
 var standalone=function(){try{return !!(navigator.standalone||(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||window.__SWIPE_ANY);}catch(e){return false;}};
 document.addEventListener('touchstart',function(e){if(stop){var s=stop;stop=null;s();}clear();if(e.touches.length!==1)return;var t=e.touches[0];if($('#lock')||!standalone())return;
  var tg=e.target&&e.target.closest?e.target:null;if(!tg||tg.closest('input,textarea,select,.seg,.fcsvg,.dpsvg')||hScroll(tg))return;
  var L=$('#layers');if(!(L&&L.lastElementChild)&&!$('#app .back'))return;on=true;x0=t.clientX;y0=t.clientY;dx=0;dyS=0;
  stop=trackTouch(tg,function(e){if(!on)return;if($('#lock')||document.querySelector('.modal.pull > .modal-box[style*="translateY"]'))return clear();var t=e.touches[0];dx=t.clientX-x0;var dy=t.clientY-y0;dyS=dy;
   if((!hint&&Math.abs(dy)>14&&Math.abs(dy)>Math.abs(dx))||(Math.abs(dy)>40&&Math.abs(dy)>dx))return clear();
   if(dx>12){if(!hint){hint=document.createElement('div');hint.className='swipe-hint';hint.textContent='‹';document.body.appendChild(hint);}var k=Math.min(dx,90);hint.style.transform='translate('+(k-46)+'px,-50%)';hint.style.opacity=Math.min(1,dx/80);hint.classList.toggle('ok',dx>=80&&Math.abs(dy)<dx*0.5);}},
   function(cancel){stop=null;if(!on)return;var go=!cancel&&dx>=80&&Math.abs(dyS)<dx*0.5;clear();if(go)goBack();},true);},{passive:true});
})();
/* 2.7: màn Báo cáo, vuốt sang phải xem kỳ trước, sang trái xem kỳ sau */
(function(){var x0=0,y0=0,dx=0,dy=0,on=false,hint=null,stop=null;
 var can=function(){var L=$('#layers');return UI.tab==='reports'&&!UI.sub&&!$('#lock')&&!(L&&L.lastElementChild)&&UI.rep.p.unit!=='all'&&!(UI.rep.p.unit==='custom'&&!(UI.rep.p.from&&UI.rep.p.to));};
 var clear=function(){on=false;if(hint){hint.remove();hint=null;}};
 var sx=function(el){for(var n=el;n&&n.nodeType===1&&n!==document.body;n=n.parentElement){if(n.scrollWidth>n.clientWidth+2){var ox=getComputedStyle(n).overflowX;if(ox==='auto'||ox==='scroll')return true;}}return false;};
 var ok=function(){return Math.abs(dx)>=60&&Math.abs(dy)<Math.abs(dx)*0.6;};
 document.addEventListener('touchstart',function(e){if(stop){var s=stop;stop=null;s();}clear();if(e.touches.length!==1||!can())return;
  var tg=e.target&&e.target.closest?e.target:null;if(!tg||!tg.closest('#app .screen')||tg.closest('input,textarea,select')||sx(tg))return;
  var t=e.touches[0],w=window.innerWidth;if(!navigator.standalone&&(t.clientX<20||t.clientX>w-20))return; /* mép màn hình: để Safari tự xử lý */
  on=true;x0=t.clientX;y0=t.clientY;dx=0;dy=0;
  stop=trackTouch(tg,function(e){if(!on)return;if(e.touches.length!==1||!can())return clear();var t=e.touches[0];dx=t.clientX-x0;dy=t.clientY-y0;
   if((!hint&&Math.abs(dy)>14&&Math.abs(dy)>Math.abs(dx))||Math.abs(dy)>60)return clear();
   if(Math.abs(dx)>14){var nx=dx<0;if(hint&&hint._nx!==nx){hint.remove();hint=null;}if(!hint){hint=document.createElement('div');hint._nx=nx;hint.className='swipe-hint'+(nx?' nx':'');hint.textContent=nx?'›':'‹';document.body.appendChild(hint);}
    var k=Math.min(Math.abs(dx),76);hint.style.transform='translate('+(nx?46-k:k-46)+'px,-50%)';hint.style.opacity=Math.min(1,Math.abs(dx)/60);hint.classList.toggle('ok',ok());}
   else if(hint){hint.remove();hint=null;}},
   function(cancel){stop=null;if(!on)return;var go=!cancel&&ok()&&can(),dir=dx>0?-1:1;clear();if(!go||!stepPeriod(UI.rep.p,dir))return;render();var sc=$('#app .screen');if(sc)sc.classList.add(dir<0?'slp':'sln');},true);},{passive:true});
})();
/* 2.2.1: danh sách trượt đang ở đầu, kéo xuống thêm thì đóng */
(function(){var box=null,y0=0,x0=0,dy=0,live=false,stop=null;
 var reset=function(){if(box){box.style.transition='transform .18s';box.style.transform='';var b=box;setTimeout(function(){b.style.transition='';},200);}box=null;live=false;};
 var lx=0,ly=0;var eatClick=function(){var h=function(ev){if(!ev.isTrusted||Math.abs(ev.clientX-lx)>30||Math.abs(ev.clientY-ly)>30)return;ev.stopPropagation();ev.preventDefault();document.removeEventListener('click',h,true);};document.addEventListener('click',h,true);setTimeout(function(){document.removeEventListener('click',h,true);},150);};
 document.addEventListener('touchstart',function(e){if(stop){var s=stop;stop=null;s();}if(box){box.style.transform='';box.style.transition='';}box=null;live=false;if(e.touches.length!==1)return;var b=e.target.closest&&e.target.closest('.modal.pull > .modal-box');if(!b||$('#lock'))return;if(e.target.closest('input,textarea,select'))return; /* 2.4.1: chạm vào ô nhập thì không kéo đóng */var t=e.touches[0];box=b;b.style.transition='';y0=t.clientY;x0=t.clientX;dy=0;live=false;
  stop=trackTouch(e.target,function(e){if(!box)return;if(!box.isConnected){box=null;live=false;return;}var t=e.touches[0];lx=t.clientX;ly=t.clientY;dy=t.clientY-y0;var dx=t.clientX-x0;
   if(!live){if(box.scrollTop>0){y0=t.clientY;x0=t.clientX;dy=0;return;}if(Math.abs(dx)>Math.abs(dy)&&Math.abs(dx)>10){box=null;return;}if(dy<-6){box=null;return;}if(dy>10)live=true;}
   if(live){if(e.cancelable)e.preventDefault();box.style.transform='translateY('+Math.max(0,dy-10)+'px)';}},
   function(cancel){stop=null;if(!box)return;if(!box.isConnected){box=null;live=false;return;}var b=box,wasLive=live,go=!cancel&&live&&dy>110;if(!go){reset();if(wasLive)eatClick();return;}box=null;live=false;var m=b.parentNode;
    if(m&&m.id==='drill')return drillClose();var c=m&&m.querySelector('[data-m="cancel"]');var cl=function(){if(c)c.click();else if(m)m.remove();};
    if(m&&m._dirty&&m.querySelector('input:not([type=search]),select,textarea')){b.style.transition='transform .18s';b.style.transform='';return confirmBox('Bỏ thay đổi?','Những gì anh vừa nhập sẽ không được lưu.','Bỏ').then(function(ok){if(ok&&m.parentNode)cl();});} /* 2.4.1: đã sửa thì hỏi trước khi đóng */
    cl();},false);},{passive:true});
})();
document.addEventListener('input',function(e){
 var t=e.target;
 if(t.classList&&t.classList.contains('money')){var v=digits(t.value);t.value=/\d/.test(t.value)?grp(v):'';}
  if((t.id==='e-amt'||t.id==='e-date')&&E){syncEntryFromDOM();var cb=$('#e-cb');if(cb)cb.innerHTML=entryCbHtml();var bpx=$('#e-bp');if(bpx)bpx.innerHTML=bpRow();}
 if(t.id==='e-person'&&E){E.person=t.value;var h=$('#e-debt-hint');if(h)h.innerHTML=debtHint();peopleRefresh(true);}
 if(t.id==='hist-q'){UI.hist.q=t.value;var l=$('#hist-list');if(l)l.innerHTML=histList();}
});
document.addEventListener('change',function(e){
 var t=e.target;
 if(t.id==='e-date'&&E){syncEntryFromDOM();var fh=$('#e-fut');if(fh){fh.textContent=futHint();fh.hidden=!futHint();}var cb=$('#e-cb');if(cb)cb.innerHTML=entryCbHtml();var bpx=$('#e-bp');if(bpx)bpx.innerHTML=bpRow();}
 if(t.id==='hist-acc'){UI.hist.acc=t.value;render();}
 if(t.id==='import-json'&&t.files&&t.files[0]){importJSON(t.files[0]);t.value='';}
 if(t.id==='hist-input'&&t.files&&t.files[0]){histOpenFile(t.files[0]);t.value='';}
});
document.addEventListener('keydown',function(e){if(e.key==='Enter'&&E&&e.target.closest('#entry')&&e.target.tagName==='INPUT'){e.preventDefault();saveEntry();}});

/* ---------- Khởi động ---------- */
function init(){
 DBX.open().then(load).then(function(){
  try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(function(){});}catch(e){}
  if(!inArt()&&'serviceWorker' in navigator){try{navigator.serviceWorker.register('./sw.js').catch(function(){});}catch(e){}}
  if(S.settings.pinHash)showLock();
  render();dayTick();
  if(S.settings.autoSync)setTimeout(function(){syncNow(true);},800);
 }).catch(function(e){$('#app').innerHTML='<div class="screen"><p class="empty">Không mở được bộ nhớ của trình duyệt: '+esc(e.message||e)+'<br>Hãy mở app bằng Safari (không dùng chế độ riêng tư).</p></div>';});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
