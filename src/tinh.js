/* SỔ TIỀN: phần tính toán. Không đụng màn hình, không tạo HTML, không gọi hàm giao diện (bài thử tests/dot6.js bắt lỗi này).
   Dùng chung phạm vi với src/giao-dien.js sau khi ghep.js ghép vào index.html; chạy riêng được trong Node (tests/tinh-node.js). */
var APP_VERSION='2.50.0';

/* ---------- Tiện ích ---------- */
var pad=function(n){return String(n).padStart(2,'0');};
var nowIso=function(){return new Date().toISOString();};
var todayStr=function(){var d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
var parseYMD=function(s){var p=String(s||'').split('-').map(Number);return new Date(p[0],(p[1]||1)-1,p[2]||1);};
var validYMD=function(s){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(parseYMD(s).getTime());};
var ymd=function(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
var addDays=function(s,n){var d=parseYMD(s);d.setDate(d.getDate()+n);return ymd(d);};
var dayDiff=function(a,b){return Math.round((parseYMD(b)-parseYMD(a))/864e5);};
var lastDay=function(y,m){return new Date(y,m,0).getDate();};
var fmtD=function(s){var d=parseYMD(s);return pad(d.getDate())+'/'+pad(d.getMonth()+1)+'/'+d.getFullYear();};
var fmtDM=function(s){var d=parseYMD(s);return pad(d.getDate())+'/'+pad(d.getMonth()+1);};
var WD=['CN','Th 2','Th 3','Th 4','Th 5','Th 6','Th 7'];
var fmtDay=function(s){var d=parseYMD(s);var cur=new Date().getFullYear();return WD[d.getDay()]+', '+pad(d.getDate())+'/'+pad(d.getMonth()+1)+(d.getFullYear()!==cur?'/'+d.getFullYear():'');};
var grp=function(n){return String(Math.round(Math.abs(Number(n)||0))).replace(/\B(?=(\d{3})+(?!\d))/g,'.');};
var fmtMoney=function(n){return ((Number(n)||0)<0?'−':'')+grp(n)+' đ';};
var fmtCompact=function(n){var a=Math.abs(Number(n)||0);var r=function(v,d){var s=v.toFixed(d);if(d)s=s.replace(/\.?0+$/,'');return s.replace('.',',');};if(a>=1e9)return r(a/1e9,2)+' tỷ';if(a>=1e6)return r(a/1e6,1)+'tr';if(a>=1e3)return Math.round(a/1e3)+'k';return String(Math.round(a));};
var digits=function(s){return Number(String(s==null?'':s).replace(/\D/g,''))||0;};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});};
var stripVN=function(s){return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase().trim();};
var TYPE_LABEL={expense:'Chi',income:'Thu',transfer:'Chuyển',lend:'Cho vay',collect:'Thu nợ',borrow:'Đi vay',repay:'Trả nợ',adjust:'Điều chỉnh'};
/* Vay nợ: dir = chiều tiền vào (+1) / ra (−1) tài khoản; side = r (phải thu) / p (phải trả) */
var DEBT={lend:{label:'Cho vay',icon:'💸',dir:-1,side:'r'},collect:{label:'Thu nợ',icon:'💰',dir:1,side:'r'},borrow:{label:'Đi vay',icon:'🤝',dir:1,side:'p'},repay:{label:'Trả nợ',icon:'↩️',dir:-1,side:'p'}};

/* ---------- Logo ngân hàng, ví (2.26) ----------
   Hình lưu sẵn trong app nên không có mạng vẫn hiện. Logo thuộc về từng ngân hàng, chỉ dùng để nhận ra tài khoản. k: mã; n: tên; s: tên ngắn; q: chữ nhận ra trong tên tài khoản; d: hình webp 108 điểm */
var ACC_TYPES={cash:'Tiền mặt',bank:'Ngân hàng',ewallet:'Ví điện tử',credit:'Thẻ tín dụng',savings:'Tiết kiệm',loan:'Khoản vay',asset:'Tài sản',receivable:'Phải thu',other:'Khác'};
var PALETTE=['var(--c1)','var(--c2)','var(--c3)','var(--c4)','var(--c5)','var(--c6)','var(--c7)'];

/* ---------- Lưu trữ (IndexedDB) ---------- */
var S={accounts:[],categories:[],transactions:[],funds:[],fundMoves:[],settings:{}};
function sortTx(){S.transactions.sort(function(a,b){return a.date<b.date?1:a.date>b.date?-1:(a.createdAt<b.createdAt?1:-1);});}

/* ---------- Tra cứu ---------- */
var catById=function(id){for(var i=0;i<S.categories.length;i++)if(S.categories[i].id===id)return S.categories[i];return null;};
var accById=function(id){for(var i=0;i<S.accounts.length;i++)if(S.accounts[i].id===id)return S.accounts[i];return null;};
var accName=function(id){var a=accById(id);return a?a.name:'(đã xóa)';};
function catPath(id){var c=catById(id);if(!c)return '';var p=c.parentId?catById(c.parentId):null;return p?p.name+' › '+c.name:c.name;}
function catParent(id){var c=catById(id);if(!c)return null;return c.parentId?(catById(c.parentId)||c):c;}
function catIcon(id){var c=catById(id);if(!c)return '•';if(c.icon)return c.icon;var p=c.parentId?catById(c.parentId):null;return (p&&p.icon)||'•';}
/* skipId: khoản đang sửa, vẫn giữ tên người nhưng không cộng số tiền của khoản đó */
function debtsByPerson(skipId){var m={},order=[],hz=balDay();liveTx().forEach(function(t){if(!DEBT[t.type])return;var k=stripVN(t.person||'')||'(khong ten)';if(!m[k]){m[k]={key:k,name:t.person||'(không tên)',recv:0,pay:0,last:t.date,n:0};order.push(k);}var o=m[k];o.n++;if(t.date>o.last)o.last=t.date;if((skipId&&t.id===skipId)||t.date>hz)return;if(t.type==='lend')o.recv+=t.amount;else if(t.type==='collect')o.recv-=t.amount;else if(t.type==='borrow')o.pay+=t.amount;else o.pay-=t.amount;});return order.map(function(k){return m[k];}).sort(function(a,b){return a.last<b.last?1:a.last>b.last?-1:0;});}
function debtSummary(){var r=0,p=0;debtsByPerson().forEach(function(x){if(x.recv>0)r+=x.recv;if(x.pay>0)p+=x.pay;});return {recv:r,pay:p};}
function personOutstanding(name,skipId){var k=stripVN(name);if(!k)return null;return debtsByPerson(skipId).filter(function(x){return x.key===k;})[0]||null;}
function people(){var s={},out=[];S.transactions.forEach(function(t){if(t.person){var k=stripVN(t.person);if(!s[k]){s[k]=1;out.push(t.person);}}});return out.sort();}
function groupByParent(txns){
 var byP={},order=[];
 txns.forEach(function(t){var p=catParent(t.categoryId);var key=p?p.id:'none';if(!byP[key]){byP[key]={id:key,name:p?p.name:'Chưa phân loại',icon:p?p.icon:'•',total:0,ch:{},corder:[]};order.push(key);}var o=byP[key];o.total+=t.amount;var c=catById(t.categoryId);var ck=(c&&c.parentId)?c.id:'self';if(!o.ch[ck]){o.ch[ck]={key:ck,name:(c&&c.parentId)?c.name:'(ghi trực tiếp vào hạng mục cha)',total:0};o.corder.push(ck);}o.ch[ck].total+=t.amount;});
 var parts=order.map(function(k){var o=byP[k];o.children=o.corder.map(function(ck){return o.ch[ck];}).sort(function(a,b){return b.total-a.total;});return o;}).sort(function(a,b){return b.total-a.total;});
 parts.forEach(function(p,i){p.color=i<7?PALETTE[i]:'var(--c-other)';});
 return parts;
}
function donutParts(parts){var dp=parts.slice(0,7).map(function(p){return {id:p.id,label:p.name,icon:p.icon,value:p.total,color:p.color};});if(parts.length>7){var rest=0;parts.slice(7).forEach(function(p){rest+=p.total;});dp.push({id:'',label:'Khác',icon:'',value:rest,color:'var(--c-other)'});}return dp;}
function liveTx(){return S.transactions.filter(function(t){return !t.deletedAt;});}
function sumBy(txns,type){var s=0;for(var i=0;i<txns.length;i++)if(txns[i].type===type)s+=txns[i].amount;return s;}
function recentCats(kind){var seen={},out=[];for(var i=0;i<S.transactions.length&&out.length<8;i++){var t=S.transactions[i];if(t.deletedAt||t.type!==kind||!t.categoryId||seen[t.categoryId])continue;var c=catById(t.categoryId);if(!c||c.archived)continue;seen[t.categoryId]=1;out.push(c);}return out;}
function pendingCount(){var n=0;for(var i=0;i<S.transactions.length;i++)if(!S.transactions[i].synced)n++;return n;}

/* ---------- Kỳ xem (Lịch sử, Báo cáo) ---------- */
/* cf trống = luôn theo kỳ hiện tại (app mở qua ngày lương vẫn sang kỳ mới) */
function setCf(p,d){p.cf=cycleAt(d).from===cycleAt().from?'':d;}
function firstExp(){return liveTx().reduce(function(m,t){return t.type==='expense'&&(!m||t.date<m)?t.date:m;},'');}
function repCycle(p){var cur=cycleAt();var c=p.cf?cycleAt(p.cf):cur;return c.from===cur.from?cur:c;}
function newPeriod(){var d=new Date();return {unit:'month',y:d.getFullYear(),m:d.getMonth()+1,from:'',to:''};}
function periodRange(p){
 if(p.unit==='cycle'){var c=repCycle(p);return {from:c.from,to:c.to,label:(c.from.slice(0,4)===c.to.slice(0,4)?fmtDM(c.from):fmtD(c.from))+' – '+fmtD(c.to),cy:c};}
 if(p.unit==='month')return {from:p.y+'-'+pad(p.m)+'-01',to:p.y+'-'+pad(p.m)+'-'+pad(lastDay(p.y,p.m)),label:'Tháng '+p.m+'/'+p.y};
 if(p.unit==='year')return {from:p.y+'-01-01',to:p.y+'-12-31',label:'Năm '+p.y};
 if(p.unit==='custom'&&p.from&&p.to)return {from:p.from,to:p.to,label:fmtD(p.from)+' – '+fmtD(p.to)};
 return {from:'',to:'9999-12-31',label:'Tất cả thời gian'};
}
function inRange(t,r){return (!r.from||t.date>=r.from)&&t.date<=r.to;}
function anchorOf(p){var r=periodRange(p),t=todayStr();if(p.unit==='all'||(t>=r.from&&t<=r.to))return t;if(p.unit==='cycle')return addDays(r.from,15);return r.from;} /* kỳ lương bắt đầu cuối tháng: lấy giữa kỳ để sang đúng tháng */
function setPeriodUnit(p,unit){
 var a=parseYMD(anchorOf(p));
 if(unit==='custom'){var r=periodRange(p);if(p.unit==='all'){r={from:ymd(new Date(a.getFullYear(),a.getMonth(),1)),to:todayStr()};}p.from=r.from;p.to=r.to;}
 if(unit==='cycle'){var t0=todayStr(),r0=periodRange(p),d0=ymd(a);if(p.unit!=='cycle'&&d0!==t0){if(p.unit==='month')d0=r0.from.slice(0,8)+'15';var f0=firstExp();if(f0&&d0<f0&&f0<=r0.to)d0=f0;}setCf(p,d0);}
 p.y=a.getFullYear();p.m=a.getMonth()+1;p.unit=unit;
}
function shiftPeriod(p,dir){
 if(p.unit==='cycle'){var c=repCycle(p);setCf(p,addDays(dir<0?c.from:c.to,dir<0?-1:1));return;}
 if(p.unit==='month'){p.m+=dir;if(p.m<1){p.m=12;p.y--;}if(p.m>12){p.m=1;p.y++;}}
 else if(p.unit==='year')p.y+=dir;
 else if(p.unit==='custom'&&p.from&&p.to){
  var f=parseYMD(p.from),t=parseYMD(p.to);
  if(f.getDate()===1&&t.getDate()===lastDay(t.getFullYear(),t.getMonth()+1)){
   var n=(t.getFullYear()-f.getFullYear())*12+t.getMonth()-f.getMonth()+1;
   var nf=new Date(f.getFullYear(),f.getMonth()+dir*n,1),nt=new Date(nf.getFullYear(),nf.getMonth()+n,0);p.from=ymd(nf);p.to=ymd(nt);
  }else{var len=dayDiff(p.from,p.to)+1;p.from=addDays(p.from,dir*len);p.to=addDays(p.to,dir*len);}
 }
}

/* ---------- Giao diện ---------- */
/* 2.10: mọi danh sách giao dịch xếp được theo thời gian (mới nhất trước) hoặc số tiền (lớn tới nhỏ). ctx = màn đang xem, mỗi màn nhớ cách xếp riêng tới khi đóng app */
var SORT={};
function sortAmt(l,ctx){return SORT[ctx]==='amt'?l.map(function(x,i){return [x,i];}).sort(function(a,b){return Math.abs(b[0].amount)-Math.abs(a[0].amount)||a[1]-b[1];}).map(function(p){return p[0];}):l;}

/* ---------- 2.7: Báo cáo tách chi tiêu và trả nợ vay ----------
   Chi tiêu = khoản Chi không thuộc nhóm Trả nợ (lãi, phí phạt thẻ vẫn là chi tiêu). Trả nợ vay = gốc (Chuyển từ tài khoản khác vào tài khoản Khoản vay) + lãi (khoản Chi nhóm Trả nợ).
   Chênh lệch thu chi (trước 2.45 gọi là Còn lại) = Thu − Chi tiêu − Trả nợ vay. Vay mượn theo người không nằm ở đây (giống màn Ngân sách). */
function isSpend(t){return t.type==='expense'&&txNeed(t)!=='NO';}
function isLoanInt(t){return t.type==='expense'&&txNeed(t)==='NO';}
function isLoanAcc(id){var a=accById(id);return !!(a&&a.type==='loan');}
function isLoanPrin(t){return t.type==='transfer'&&isLoanAcc(t.toAccountId)&&!isLoanAcc(t.accountId);}
/* Giao dịch của kỳ đang xem: bud = tính vào kỳ (theo kỳ lương thì khoản chi theo kỳ áp dụng, như màn Ngân sách), act = theo ngày thật (để so với số dư tài khoản) */
function repTx(p){var rg=periodRange(p);var act=liveTx().filter(function(t){return inRange(t,rg);});if(p.unit!=='cycle')return {rg:rg,bud:act,act:act,shift:0};
 var bd=bDater();var bud=liveTx().filter(function(t){if(t.type!=='expense'||t.fundId)return inRange(t,rg);var d=bd(t);return d>=rg.from&&d<=rg.to;});
 return {rg:rg,bud:bud,act:act,shift:sumBy(bud,'expense')-sumBy(act,'expense')};}
function repStats(txns){
 var r={inc:0,sal:0,bon:0,spend:0,prin:0,int:0,TY:0,LH:0,fund:0};
 txns.forEach(function(t){if(t.type==='income'){r.inc+=t.amount;var ic=catById(t.categoryId);if(ic&&ic.role==='salary')r.sal+=t.amount;else if(ic&&ic.role==='bonus')r.bon+=t.amount;}else if(isLoanPrin(t))r.prin+=t.amount;else if(t.type==='expense'){if(txNeed(t)==='NO')r.int+=t.amount;else{r.spend+=t.amount;if(t.fundId)r.fund+=t.amount;else if(txNeed(t)==='TY')r.TY+=t.amount;else r.LH+=t.amount;}}});
 r.repay=r.prin+r.int;r.rem=r.inc-r.spend-r.repay;return r;
}
/* Phần thiếu lấy từ đâu, phần dư đi đâu: so số dư đầu và cuối kỳ xem của mọi tài khoản trừ khoản vay. Tổng các dòng = −(Còn lại). shift = khoản chi tính theo kỳ áp dụng trừ khoản chi theo ngày thật. */
var SRC_LABEL={cash:['Tiền mặt, ngân hàng, ví giảm','Tiền mặt, ngân hàng, ví tăng'],savings:['Sổ tiết kiệm giảm','Sổ tiết kiệm tăng'],credit:['Nợ thẻ tín dụng tăng','Nợ thẻ tín dụng giảm'],receivable:['Khoản phải thu giảm','Khoản phải thu tăng'],asset:['Tài sản (vàng…) giảm','Tài sản (vàng…) tăng'],other:['Tài khoản khác giảm','Tài khoản khác tăng'],loan:['Vay thêm từ khoản vay','Khoản vay: ghi giảm nợ khác'],pin:['Thu nợ, đi vay theo người',''],pout:['','Cho vay, trả nợ theo người'],adj:['Điều chỉnh số dư','Điều chỉnh số dư'],shift:['Đã trả ở kỳ khác, tính vào kỳ này','Trả trong kỳ này, tính sang kỳ khác']};
function repSources(txns,shift){
 var v={shift:shift||0};var add=function(k,x){v[k]=(v[k]||0)+x;};
 var grpOf=function(id){var a=accById(id);var ty=a?a.type:'other';return ty==='bank'||ty==='ewallet'||ty==='cash'?'cash':SRC_LABEL[ty]?ty:'other';};
 txns.forEach(function(t){
  if(t.type==='transfer'){var fl=isLoanAcc(t.accountId),tl=isLoanAcc(t.toAccountId);if(fl&&tl)return;if(!fl)add(grpOf(t.accountId),t.amount);if(!tl)add(grpOf(t.toAccountId),-t.amount);if(fl)add('loan',t.amount);return;}
  var f=flowDir(t)*t.amount;
  if(isLoanAcc(t.accountId)){if(t.type==='income'||t.type==='expense')add('loan',-f);return;} /* lãi nhập thẳng vào dư nợ: như vay thêm */
  add(grpOf(t.accountId),-f);
  if(t.type==='adjust')add('adj',f);else if(DEBT[t.type])add(f>0?'pin':'pout',f);
 });
 var up=[],dn=[],su=0,sd=0;Object.keys(SRC_LABEL).forEach(function(k){var x=Math.round(v[k]||0);if(x>0){up.push([SRC_LABEL[k][0],x]);su+=x;}else if(x<0){dn.push([SRC_LABEL[k][1],-x]);sd-=x;}});
 var by=function(a,b){return b[1]-a[1];};return {up:up.sort(by),dn:dn.sort(by),su:su,sd:sd};
}
/* Khoản lãi thuộc khoản vay nào: theo liên kết với khoản gốc, theo ghi chú, rồi mới tới khoản gốc duy nhất (chưa gắn với khoản lãi khác) cùng ngày cùng tài khoản trả */
function loanOfInt(t,prins){t=overParent(t)||t; /* phần vượt quỹ theo khoản của nó */
 if(isLoanAcc(t.accountId))return t.accountId;
 var base=function(x){return stripVN(String(x.note||'').replace(/\(phần.*$/,'')).trim();};
 var l=prins.filter(function(p){return (t.linkedId&&p.id===t.linkedId)||(p.linkedId&&p.linkedId===t.id);});if(l.length)return l[0].toAccountId;
 var same=prins.filter(function(p){return p.date===t.date&&p.accountId===t.accountId;});
 var b=base(t);var bn=b?same.filter(function(p){return base(p)===b;}):[];if(bn.length&&bn.every(function(p){return p.toAccountId===bn[0].toAccountId;}))return bn[0].toAccountId;
 var w=function(x){return ' '+stripVN(x).replace(/[^a-z0-9]+/g,' ').trim()+' ';},bw=w(b);var ln=S.accounts.filter(function(a){var k=w(a.name);return a.type==='loan'&&k.trim()&&bw.indexOf(k)>=0;}).sort(function(x,y){return stripVN(y.name).length-stripVN(x.name).length;});if(ln.length)return ln[0].id; /* tên khoản vay trong ghi chú; nhiều tên khớp thì lấy tên dài nhất */
 var ids={};same.forEach(function(p){if(!p.linkedId)ids[p.toAccountId]=1;});var k=Object.keys(ids);return k.length===1?k[0]:'';
}
function repLoans(txns){
 var pr=txns.filter(isLoanPrin),o={},ord=[];var get=function(id){if(!o[id]){o[id]={id:id,name:id?accName(id):'Lãi vay khác',prin:0,int:0};ord.push(id);}return o[id];};
 pr.forEach(function(t){get(t.toAccountId).prin+=t.amount;});txns.forEach(function(t){if(isLoanInt(t))get(loanOfInt(t,pr)).int+=t.amount;});
 return ord.map(function(i){return o[i];}).sort(function(a,b){return (b.prin+b.int)-(a.prin+a.int);});
}
function ymOf(d){return d.slice(0,7);}
/* Mức thường chi mỗi tháng: trung vị tối đa 12 tháng có ghi chép trước tháng đang xem (bỏ tháng đầu nếu ghi từ giữa tháng), không tính khoản chi từ quỹ */
function usualMonth(ym){
 var first='',m={};liveTx().forEach(function(t){if(t.type!=='expense')return;if(!first||t.date<first)first=t.date;var k=ymOf(t.date);if(k>=ym)return;var x=m[k]||(m[k]={TY:0,LH:0});if(!t.fundId&&txNeed(t)!=='NO')x[txNeed(t)==='TY'?'TY':'LH']+=t.amount;});
 if(first&&Number(first.slice(8))>5)delete m[ymOf(first)];
 var ks=Object.keys(m).sort().slice(-12);if(ks.length<3)return null;
 var med=function(f){var a=ks.map(function(k){return m[k][f];}).sort(function(x,y){return x-y;});var h=Math.floor(a.length/2);return a.length%2?a[h]:(a[h-1]+a[h])/2;};
 return {TY:med('TY'),LH:med('LH'),n:ks.length};
}
/* Các kỳ trả vay còn phải trả trong kỳ lương hiện tại (chỉ khi đang xem kỳ hiện tại) */
function repUpcoming(p){if(p.unit!=='cycle')return null;var c=repCycle(p);if(c.from!==cycleAt().from)return null;var l=loanDues(c.to);if(!l.length)return null;return {list:l,amt:l.reduce(function(s,x){return s+x.amt;},0)};}
/* 2.16: các quỹ trong khoảng đang xem: đầu kỳ, nạp, rút, chi từ quỹ, cuối kỳ. Tính theo ngày ghi, kể cả quỹ đã ẩn */
function repFunds(rg){
 var o={open:0,add:0,out:0,spent:0,close:0,adj:0,pair:0,l:[]},by={};S.funds.forEach(function(f){by[f.id]={f:f,open:0,add:0,out:0,spent:0,adj:0};}); /* adj: đưa quỹ âm về 0, không phải tiền nạp; pair: chuyển giữa hai quỹ */
 S.fundMoves.forEach(function(m){var x=by[m.fundId];if(!x||m.deletedAt)return;if(rg.from&&m.date<rg.from)x.open+=m.amount;else if(inRange(m,rg)){if(m.source==='zero'){o.adj+=m.amount;x.adj+=m.amount;}else if(m.amount>0)x.add+=m.amount;else x.out-=m.amount;if(m.pairId&&!m.deletedAt)o.pair+=Math.max(0,m.amount);}});
 liveTx().forEach(function(t){var x=t.type==='expense'&&t.fundId?by[t.fundId]:null;if(!x)return;if(rg.from&&t.date<rg.from)x.open-=t.amount;else if(inRange(t,rg))x.spent+=t.amount;});
 S.funds.slice().sort(function(a,b){return (a.sortOrder||0)-(b.sortOrder||0);}).forEach(function(f){var x=by[f.id];x.close=x.open+x.add+x.adj-x.out-x.spent;if(!x.open&&!x.add&&!x.out&&!x.spent&&!x.adj)return;['open','add','out','spent','close'].forEach(function(k){o[k]+=x[k];});o.l.push(x);});
 o.add-=o.pair;o.out-=o.pair;o.net=o.close-o.open-o.adj;return o;
}
/* Phần còn lại của kỳ: bao nhiêu nằm ở quỹ, bao nhiêu ở ngoài quỹ */
function repFree(st,fu){var y=st.rem-fu.net;return (fu.net>0?'Vào quỹ '+mil(fu.net):'Quỹ giảm '+mil(-fu.net))+', ngoài quỹ '+(y<0?'giảm ':fu.net>0?'còn ':'tăng ')+mil(Math.abs(y));}

/* ---------- Sự kiện (2.10) ----------
   Sự kiện là chữ ghi trên giao dịch (t.event); hai tên chỉ khác dấu hoặc chữ hoa tính là một. Tính trọn sự kiện, không cắt theo kỳ.
   Chi = phần của mình; phần trả hộ khi chia tiền nằm ở các khoản Cho vay đi kèm. */
function evList(){
 var m={},o=[];
 grpTx(liveTx()).forEach(function(t){if(!t.event)return;var k=stripVN(t.event);if(!k)return;var e=m[k];if(!e){e=m[k]={key:k,name:t.event,spend:0,inc:0,lend:0,n:0,from:t.date,to:t.date,last:''};o.push(e);}
  e.n++;if(t.date<e.from)e.from=t.date;if(t.date>e.to)e.to=t.date;if(t.date>e.last){e.last=t.date;e.name=t.event;}
  if(t.type==='expense')e.spend+=t.amount;else if(t.type==='income')e.inc+=t.amount;else if(t.type==='lend')e.lend+=t.amount;});
 return o.sort(function(a,b){return a.last<b.last?1:a.last>b.last?-1:0;});
}
function evGet(k){return evList().filter(function(e){return e.key===k;})[0]||null;}
function evDates(e){return e.from===e.to?fmtD(e.from):(e.from.slice(0,4)===e.to.slice(0,4)?fmtDM(e.from):fmtD(e.from))+' – '+fmtD(e.to);}
/* Tự gắn: {name,to}; qua ngày kết thúc thì tự hết hiệu lực */
function evAuto(){var a=S.settings.evAuto;return a&&a.name&&a.to>=todayStr()?a:null;}

/* ---------- Thẻ tín dụng ---------- */
/* Quy ước: giao dịch đúng ngày sao kê tính vào kỳ sao kê đó; giả định trả hết dư nợ sao kê mỗi kỳ. */
function cards(all){return S.accounts.filter(function(a){return a.type==='credit'&&(all||!a.archived);});}
function cardReady(a){return !!(a&&a.type==='credit'&&a.card&&a.card.stmtDay>=1&&a.card.dueDay>=1);}
function theNm(a){return (/^thẻ /i.test(a.name)?'':'thẻ ')+cardNm(a);} /* tên đã có chữ Thẻ thì không ghi hai lần */
function cardNm(a){return esc(a.name)+(a.archived?' (đã ẩn)':'');}
function readyCards(){return cards().filter(cardReady);}
function clampDay(y,m,d){return y+'-'+pad(m)+'-'+pad(Math.min(d,lastDay(y,m)));}
function stmtIn(c,y,m){return clampDay(y,m,c.stmtDay);}
function dueOf(c,stmt){var d=parseYMD(stmt);var y=d.getFullYear(),m=d.getMonth()+1;if(c.dueDay<=c.stmtDay){m++;if(m>12){m=1;y++;}}return clampDay(y,m,c.dueDay);}
function nextStmt(c,date){var d=parseYMD(date);var y=d.getFullYear(),m=d.getMonth()+1;var s=stmtIn(c,y,m);if(s>=date)return s;m++;if(m>12){m=1;y++;}return stmtIn(c,y,m);}
function prevStmt(c,date){var d=parseYMD(date);var y=d.getFullYear(),m=d.getMonth()+1;var s=stmtIn(c,y,m);if(s<=date)return s;m--;if(m<1){m=12;y--;}return stmtIn(c,y,m);}
function stmtBefore(c,stmt){return prevStmt(c,addDays(stmt,-1));}
/* Số ngày miễn lãi nếu quẹt vào ngày date = đến kỳ sao kê kế tiếp + từ sao kê đến hạn */
function freeDays(c,date){var s=nextStmt(c,date);var due=dueOf(c,s);return {days:dayDiff(date,due),stmt:s,due:due};}
function balanceAt(a,date){var b=a.openingBalance||0;for(var i=0;i<S.transactions.length;i++){var t=S.transactions[i];if(t.date<=date)b+=accFlow(t,a.id);}return b;}
/* Số sao kê thật nhập từ bảng sao kê ngân hàng: c.stmts = [{date,bal,due,min}]. Khớp kỳ app tự tính nếu lệch ngày sao kê không quá 5 ngày. */
function stmtActual(c,s){var best=null,bd=99;(c.stmts||[]).forEach(function(x){if(!x||!validYMD(x.date))return;var d=Math.abs(dayDiff(s,x.date));if(d<=5&&d<bd){bd=d;best=x;}});return best;}
/* Sao kê thật mới nhất của kỳ hiện tại: ngày từ (ngày sao kê app tính − 5) tới hôm nay */
function stmtLatest(c,s,today){var best=null,lo=addDays(s,-5);(c.stmts||[]).forEach(function(x){if(!x||!validYMD(x.date)||x.date>today||x.date<lo)return;if(!best||x.date>best.date)best=x;});return best;}
/* Kỳ sao kê gần nhất: dư nợ sao kê, đã trả (mọi khoản ghi có vào thẻ sau ngày sao kê, trừ dòng điều chỉnh số dư), còn phải trả */
function cardStatus(a,today){
 today=today||todayStr();var c=a.card;var s=prevStmt(c,today);var act=stmtLatest(c,s,today);
 var sd=act?act.date:s;var calc=s;if(act){var pp=prevStmt(c,act.date),nn=nextStmt(c,act.date);calc=Math.abs(dayDiff(pp,act.date))<=Math.abs(dayDiff(act.date,nn))?pp:nn;} /* kỳ app tính gần ngày sao kê thật nhất */
 var due=act&&validYMD(act.due||'')?act.due:dueOf(c,calc);if(act&&!validYMD(act.due||'')&&due<=sd)due=addDays(sd,Math.max(1,dayDiff(calc,dueOf(c,calc)))); /* hạn suy ra không được trước ngày sao kê thật */
 if(!act&&c.since&&s<c.since){var ns=nextStmt(c,c.since>today?c.since:today);return {none:true,stmt:ns,calc:ns,due:dueOf(c,ns),owed:0,paid:0,left:0,min:0,minLeft:0,actual:false,daysLeft:dayDiff(today,dueOf(c,ns))};}
 var owed=act?Math.max(0,Number(act.bal)||0):Math.max(0,-balanceAt(a,s)-instAfter(c,s).length*(Number(c.instPer)||0)); /* gốc góp chưa tới kỳ chưa phải trả */var paid=0;
 for(var i=0;i<S.transactions.length;i++){var t=S.transactions[i];if(t.type!=='adjust'&&t.date>sd&&t.date<=today){var f=accFlow(t,a.id);if(f>0)paid+=f;}}
 var left=Math.max(0,owed-paid);var min=act?Math.max(0,Number(act.min)||0):0;
 return {stmt:sd,calc:calc,due:due,owed:owed,paid:paid,left:left,min:min,minLeft:left>0?Math.max(0,Math.min(left,min-paid)):0,actual:!!act,daysLeft:dayDiff(today,due)};
}
/* Trả góp qua thẻ: c.instPer = gốc mỗi kỳ, c.instN = số kỳ kể từ kỳ sao kê c.instFrom. Toàn bộ gốc còn lại đã nằm trong dư nợ thẻ. */
function instStmts(c){var o=[];if(!c||!(c.instPer>0)||!(c.instN>0)||!validYMD(c.instFrom||'')||!(c.stmtDay>=1))return o;var s=nextStmt(c,c.instFrom);for(var i=0;i<Math.min(60,c.instN);i++){o.push(s);s=nextStmt(c,addDays(s,1));}return o;}
/* Các kỳ góp lên sao kê sau ngày date */
function instAfter(c,date){return instStmts(c).filter(function(s){return s>date;});}
/* Ngày mốc: các kỳ sao kê tới mốc này đã chốt (sao kê ngân hàng ra sớm hơn ngày app tính thì lấy ngày app tính của kỳ đó) */
function stmtBase(a){var t=todayStr();var st=cardStatus(a);return !st.none&&st.calc>t?st.calc:t;}
function instLeft(a){return cardReady(a)?instAfter(a.card,stmtBase(a)):[];}
/* Phần nợ chưa lên sao kê chia theo từng kỳ sao kê: kỳ tới gồm khoản quẹt mới và một kỳ góp, các kỳ góp sau nằm ở sao kê của chúng */
function unbilledParts(a,amt){
 if(!(amt>0))return [];var c=a.card,base=stmtBase(a),per=Number(c.instPer)||0;var ns=nextStmt(c,addDays(base,1));var late=instAfter(c,ns);
 var first=Math.max(0,amt-late.length*per),rem=amt-first,o=[];if(first>0)o.push({stmt:ns,due:dueOf(c,ns),amt:first});
 late.forEach(function(s){var v=Math.min(rem,per);rem-=v;if(v>0)o.push({stmt:s,due:dueOf(c,s),amt:v});});return o;
}
function cardDebtNow(a){return Math.max(0,-(balances()[a.id]||0));}
/* Hoàn tiền */
function cbPeriod(c,date){
 if(c.cbPeriod==='cycle'){var e=nextStmt(c,date);return {from:addDays(stmtBefore(c,e),1),to:e,label:'Kỳ '+fmtDM(addDays(stmtBefore(c,e),1))+'–'+fmtDM(e)};}
 var d=parseYMD(date);var y=d.getFullYear(),m=d.getMonth()+1;return {from:y+'-'+pad(m)+'-01',to:y+'-'+pad(m)+'-'+pad(lastDay(y,m)),label:'Tháng '+m+'/'+y};
}
function matchRule(c,catId){
 var rules=c.rules||[];if(!rules.length)return null;
 var cat=catId?catById(catId):null;var par=cat&&cat.parentId?cat.parentId:null;
 var by=function(sc){for(var i=0;i<rules.length;i++)if(rules[i].scope===sc)return rules[i];return null;};
 var m=cat&&cat.mapTo?cat.mapTo:null;var pc=par?catById(par):null;var pm=pc&&pc.mapTo?pc.mapTo:null;var mc=m?catById(m):null;var mpar=mc&&mc.parentId?mc.parentId:null;
 return (catId&&by(catId))||(par&&by(par))||(m&&by(m))||(pm&&by(pm))||(mpar&&by(mpar))||by('all');
}
/* Chi tiêu thẻ: khoản Chi + phần chia tiền (Cho vay có splitCatId) quẹt cùng thẻ, tính theo hạng mục của hóa đơn */
function cardSpend(a,from,to,excludeId){var out=[];liveTx().forEach(function(t){if(t.accountId!==a.id||t.date<from||t.date>to||(t.id===excludeId||(excludeId&&t.overFund&&t.linkedId===excludeId)))return;if(t.type==='expense')out.push(t);else if(t.type==='lend'&&t.splitCatId)out.push(Object.assign({},t,{type:'expense',categoryId:t.splitCatId}));});return out;}
/* Chạy lần lượt các khoản chi trong kỳ, trừ dần trần của từng quy tắc và trần cả thẻ; extra = khoản đang định ghi (tính sau cùng) */
function cashbackSim(a,from,to,extra,excludeId){
 var c=a.card;var list=cardSpend(a,from,to,excludeId).sort(function(x,y){return x.date<y.date?-1:x.date>y.date?1:(x.createdAt<y.createdAt?-1:1);});
 if(extra)list.push(extra);
 var usedRule={},usedCard=0,spend=0,est=0,ex=0;
 list.forEach(function(t){spend+=t.amount;var r=matchRule(c,t.categoryId);if(!r)return;var raw=t.amount*r.rate/100;var room=Infinity;
  if(r.cap>0)room=Math.min(room,r.cap-(usedRule[r.id]||0));if(c.cbCap>0)room=Math.min(room,c.cbCap-usedCard);
  var v=Math.max(0,Math.min(raw,room));usedRule[r.id]=(usedRule[r.id]||0)+v;usedCard+=v;est+=v;if(t===extra)ex=v;});
 var minOk=!(c.cbMin>0)||spend>=c.cbMin;
 return {spend:spend,est:Math.round(est),extra:Math.round(ex),minOk:minOk,needMore:Math.max(0,(c.cbMin||0)-spend),capLeft:c.cbCap>0?Math.max(0,Math.round(c.cbCap-usedCard)):null,usedRule:usedRule};
}
function cbEstimate(a,amount,catId,date,excludeId){var p=cbPeriod(a.card,date||todayStr());return cashbackSim(a,p.from,p.to,{amount:amount,categoryId:catId,date:date},excludeId);}
/* Tỷ lệ hoàn thực tế cho "mọi chi tiêu" hôm nay (0 nếu đã hết trần) */
function generalRate(a){var r=matchRule(a.card,null);if(!r)return {rate:0,eff:0};var sim=cbEstimate(a,1000000,null,todayStr());return {rate:r.rate,eff:sim.extra/10000};}
function cbHistory(a,n){
 var c=a.card,out=[],d=todayStr(),cc=cashbackCat();
 for(var i=0;i<n;i++){var p=cbPeriod(c,d);var sim=cashbackSim(a,p.from,p.to);var got=0;
  if(cc)liveTx().forEach(function(t){var tc=t.categoryId?catById(t.categoryId):null;if(t.type==='income'&&t.accountId===a.id&&tc&&tc.kind==='income'&&stripVN(tc.name)==='hoan tien the'&&t.date>=p.from&&t.date<=p.to)got+=t.amount;});
  out.push({label:p.label,est:(sim.minOk||i===0)?sim.est:0,minOk:sim.minOk,spend:sim.spend,cur:i===0,got:got});d=addDays(p.from,-1);}
 return out;
}
/* Năm thẻ (tính từ ngày phát hành) và tiến độ chi để miễn phí thường niên */
function cardYear(c,today){
 if(!validYMD(c.issueDate||''))return null;today=today||todayStr();var iss=parseYMD(c.issueDate);
 var at=function(y){return clampDay(y,iss.getMonth()+1,iss.getDate());};
 var y=parseYMD(today).getFullYear();var start=at(y);if(start>today){y--;start=at(y);}
 var end=addDays(at(y+1),-1);return {from:start,to:end,daysLeft:dayDiff(today,end)};
}
function feeStatus(a,today){
 var c=a.card;var cy=cardYear(c,today);if(!cy||!(c.feeWaiverMin>0))return null;today=today||todayStr();
 var spent=0;cardSpend(a,cy.from,today).forEach(function(t){spent+=t.amount;});
 var need=Math.max(0,c.feeWaiverMin-spent);
 return {from:cy.from,to:cy.to,daysLeft:cy.daysLeft,spent:spent,min:c.feeWaiverMin,need:need,warn:need>0&&cy.daysLeft<=60};
}
/* Thẻ có kỳ cần trả gần nhất */
/* Thẻ đã ẩn mà còn nợ vẫn phải nhắc */
function dueAlerts(){return cards(true).filter(function(a){return cardReady(a)&&(!a.archived||cardDebtNow(a)>0);}).map(function(a){return {a:a,s:cardStatus(a)};}).filter(function(x){return x.s.left>0;}).sort(function(x,y){return x.s.due<y.s.due?-1:1;});}
function bestCards(){
 var list=readyCards().map(function(a){return {a:a,f:freeDays(a.card,todayStr()),g:generalRate(a)};});
 var byFree=list.slice().sort(function(x,y){return y.f.days-x.f.days;});
 var byCb=list.filter(function(x){return x.g.eff>0;}).sort(function(x,y){return y.g.eff-x.g.eff;});
 return {free:byFree[0]||null,cb:byCb[0]||null,list:list};
}
var pct=function(v){return (Math.round(v*100)/100).toString().replace('.',',')+'%';};
/* 2.45: mọi nơi ghi cùng một kiểu: ngày nên trả (sớm hơn 2 ngày làm việc) và hạn của ngân hàng */
function dueTxt(due){var td=todayStr(),by=payByDate(due);if(due<td)return 'quá hạn '+dayDiff(due,td)+' ngày, nên trả ngay, hạn ngân hàng '+fmtDM(due);return due===td?'phải trả hôm nay, đúng hạn ngân hàng':by===td?'nên trả hôm nay, hạn ngân hàng '+fmtDM(due):'nên trả chậm nhất '+fmtDM(by)+', hạn ngân hàng '+fmtDM(due);}
var capS=function(t){return t.charAt(0).toUpperCase()+t.slice(1);};
function daysText(n){return n>0?'còn '+n+' ngày':n===0?'hôm nay':'quá hạn '+(-n)+' ngày';}
function ruleScopeLabel(r){return r.scope==='all'?'Mọi chi tiêu':(catById(r.scope)?catPath(r.scope)+(r.needsPick?' (hạng mục cũ, hãy chọn lại)':''):'(hạng mục đã xóa)');}
/* Lịch nhắc (.ics) cho Lịch iPhone */
function icsEsc(s){return String(s).replace(/[\\;,]/g,function(c){return '\\'+c;}).replace(/\n/g,'\\n');}
function icsEvent(o){ /* o.alarms: danh sách số ngày nhắc trước (mặc định 3 và 1), kèm nhắc đúng ngày */
 var d=o.date.replace(/-/g,'');var stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');
 var L=['BEGIN:VEVENT','UID:'+o.uid+'@sotien','DTSTAMP:'+stamp,'DTSTART:'+d+'T090000','DTEND:'+d+'T093000','SUMMARY:'+icsEsc(o.title),'DESCRIPTION:'+icsEsc(o.desc||'')];
 if(o.rrule)L.push('RRULE:'+o.rrule);
 (o.alarms||[3,1]).filter(function(n,i,a){return n>0&&a.indexOf(n)===i;}).sort(function(a,b){return b-a;}).map(function(n){return ['P'+n+'D',n===1?'ngày mai':n+' ngày nữa'];}).forEach(function(x){L.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+icsEsc(o.title+' ('+x[1]+')'),'TRIGGER:-'+x[0],'END:VALARM');});
 L.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+icsEsc(o.title+' (hôm nay)'),'TRIGGER:PT0M','END:VALARM','END:VEVENT');
 return L.join('\r\n');
}
function icsFile(events){return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//So Tien//VI','CALSCALE:GREGORIAN','METHOD:PUBLISH'].concat(events).concat(['END:VCALENDAR']).join('\r\n')+'\r\n';}
function recurringEvent(a){
 var c=a.card;var t=todayStr();var s=prevStmt(c,t);var due=dueOf(c,s);if(due<t)due=dueOf(c,nextStmt(c,t));
 var day=c.dueDay>28?28:c.dueDay;if(parseYMD(due).getDate()>28)due=due.slice(0,8)+'28';
 var early='';for(var i=0,q=due;i<24;i++,q=dueOf(c,nextStmt(c,q))){var by=payByRaw(q);if(by>=t&&dayDiff(by,q)>=5)early+='\r\n'+icsEvent({uid:'due-'+a.id+'-'+q,date:by,title:'Nên trả thẻ '+a.name+' hôm nay',desc:'Hạn ngân hàng '+fmtD(q)+', ngay sau kỳ nghỉ lễ nên trả sớm để tiền kịp vào thẻ.'});if(dueOf(c,nextStmt(c,q))<=q)break;}
 return icsEvent({uid:'due-'+a.id,date:due,title:'Hạn trả thẻ '+a.name,desc:'Mở Sổ Tiền để xem số còn phải trả.'+(c.dueDay>28?' Hạn thật là ngày '+c.dueDay+' (hoặc cuối tháng); nhắc ngày 28 cho an toàn.':''),rrule:'FREQ=MONTHLY;BYMONTHDAY='+day})+early;
}
function periodEvent(a){var st=cardStatus(a),ld=dayDiff(payByRaw(st.due),st.due);return icsEvent({alarms:[ld,3,1],uid:'due-'+a.id+'-'+(st.calc||st.stmt),date:st.due,title:'Trả thẻ '+a.name+': '+fmtMoney(st.left),desc:'Kỳ sao kê '+fmtD(st.stmt)+'. Dư nợ sao kê '+fmtMoney(st.owed)+', đã trả '+fmtMoney(st.paid)+'. Nên trả chậm nhất '+fmtD(payByRaw(st.due))+'.'});}
function recEvent(r){var nx=recNext(r);if(!nx||r.paused)return null;var n=recMonths(r);var rf=r.kind==='expense'?recFund(r):null;var lead=recLead(r);
 var ad=r.every==='cycle'&&validYMD(r.due||'')?parseYMD(r.due).getDate():Number(r.day)||0;
 var base={title:(r.kind==='transfer'?'Chuyển: ':'Đến hạn: ')+r.name+(r.amount?' '+grp(r.amount)+' đ':''),desc:(rf?'Chi từ '+rf.name+'. ':'')+'Mở Sổ Tiền, trang chủ → Sắp đến hạn → Ghi.'+(r.every==='cycle'?' Hạn có thể lệch khi được tặng thêm tháng: sửa hạn trong app rồi thêm lại vào Lịch.':''),alarms:n<2?[lead,1]:[lead,7,1]};
 if(ad>28){ /* ngày 29–31: tháng thiếu ngày thì app lùi về cuối tháng; lịch iPhone lặp theo quy tắc sẽ bỏ qua tháng đó, nên ghi từng kỳ trong 3 năm tới */
  return recOccs(r,nx,addMonths(nx,36)).slice(0,36).map(function(o){return icsEvent(Object.assign({uid:'rec-'+r.id+'-'+o,date:o},base));}).join('\r\n');}
 return icsEvent(Object.assign({uid:'rec-'+r.id,date:nx,rrule:r.every==='year'?'FREQ=YEARLY':'FREQ=MONTHLY;INTERVAL='+n},base));}

/* ---------- Màn hình Thẻ tín dụng ---------- */
/* 2.45: tổng nợ mọi thẻ, kể cả thẻ đã ẩn, và phần phải trả của các kỳ sao kê đang tới hạn */
function cardTotals(){var o={debt:0,due:0,n:0,next:null};cards(true).forEach(function(a){var d=cardDebtNow(a);if(d>0){o.debt+=d;o.n++;}});dueAlerts().forEach(function(x){o.due+=x.s.left;if(!o.next||x.s.due<o.next.s.due)o.next=x;});return o;}
/* 2.45: thẻ phải trả trong mấy ngày tới */
function dueSoon(){var td=todayStr();return dueAlerts().filter(function(x){return x.s.daysLeft<5||dayDiff(td,payByRaw(x.s.due))<3;});}
/* Tài khoản hay dùng (2.26): 5 tài khoản có nhiều khoản nhất trong 90 ngày, tính riêng cho từng loại; giữ nguyên trong lúc đang ghi. Xếp theo thứ tự tài khoản chứ không theo số lần, để ô đỡ đổi chỗ */
function topAccs(k){
 var to=k==='to',ty=E.type,key=ty+(to?'>':'');E.tops=E.tops||{};if(E.tops[key])return E.tops[key];
 var n={},from=addDays(todayStr(),-90),dt=!!DEBT[ty];liveTx().forEach(function(t){if(t.date<from)return;var id=to?t.toAccountId:t.accountId;if(id)n[id]=(n[id]||0)+(t.type===ty||(dt&&DEBT[t.type])?1e5:0);if(t.accountId)n[t.accountId]=(n[t.accountId]||0)+1;});
 var l=S.accounts.filter(function(a){return !a.archived&&(ty==='transfer'||!{loan:1,asset:1,receivable:1}[a.type]);}),sc=function(a){var v=n[a.id]||0;return v<1e5&&a.type!=='bank'&&a.type!=='cash'&&a.type!=='ewallet'&&(ty!=='expense'||a.type!=='credit')?v/1e6-1:v;};
 return E.tops[key]=l.map(function(a,i){return {a:a,i:i,v:sc(a)};}).sort(function(x,y){return y.v-x.v||x.i-y.i;}).slice(0,5).sort(function(x,y){return x.i-y.i;}).map(function(x){return x.a.id;});
}
/* Ghi khoản trả góp còn n kỳ, kỳ đầu là kỳ sao kê tới */
function setInst(a,per,n){var c=a.card;c.instPer=0;c.instN=0;c.instFrom='';if(per>0&&n>0){var ns=nextStmt(c,addDays(stmtBase(a),1));c.instPer=per;c.instN=n;c.instFrom=ns;}}

/* ---------- Màn hình nhập giao dịch ---------- */
var E=null;

/* ---------- Đồng bộ Google Sheets ---------- */
function cardsPayload(){
 var cbl={month:'Tháng dương lịch',cycle:'Kỳ sao kê'};var list=cards(true).filter(function(a){return a.card;});
 var rules=[];list.forEach(function(a){(a.card.rules||[]).forEach(function(r){rules.push({cardId:a.id,cardName:a.name,scope:ruleScopeLabel(r),rate:r.rate,cap:r.cap||0});});});
 return {cards:list.map(function(a){var c=a.card;return {id:a.id,name:a.name,limit:c.limit||0,stmtDay:c.stmtDay,dueDay:c.dueDay,issueDate:c.issueDate||'',annualFee:c.annualFee||0,feeWaiverMin:c.feeWaiverMin||0,cbPeriodLabel:cbl[c.cbPeriod]||cbl.month,cbCap:c.cbCap||0,cbMin:c.cbMin||0,note:c.note||'',archived:!!a.archived};}),rules:rules};
}
function resolveAccount(name){var k=stripVN(name);if(!k)return null;var l=S.accounts.filter(function(a){return stripVN(a.name)===k;});return l.filter(function(a){return !a.archived;})[0]||l[0]||null;}
function resolveCategory(name,kind){
 if(!name)return null;var parts=String(name).split(/[>›/]/).map(function(s){return s.trim();}).filter(Boolean);if(!parts.length)return null;
 var k=stripVN(parts[parts.length-1]);var cands=S.categories.filter(function(c){return c.kind===kind&&!c.archived&&stripVN(c.name)===k;});
 if(parts.length>1){var pk=stripVN(parts[0]);var m=cands.filter(function(c){var p=c.parentId?catById(c.parentId):null;return p&&stripVN(p.name)===pk;})[0];if(m)return m;}
 return cands.filter(function(c){return c.parentId;})[0]||cands[0]||null;
}
/* Tab ChoNhap, Hành động "ngân sách": cột Ghi chú là JSON mức ngân sách. items thay toàn bộ mức được chi theo hạng mục. */
function inboxJSON(it){var raw=String(it.note||'').replace(/[“”„‟″]/g,'"');if(/"[^"]*"\s*:\s*"?\s*\d{1,3}([.,]\d{3})+\b/.test(raw))return {err:'Số tiền ghi nguyên và liền, không dấu chấm/phẩy (ví dụ 50000000)'};var j;try{j=JSON.parse(raw||'{}');}catch(e){return {err:'Ghi chú phải là JSON'};}if(!j||typeof j!=='object'||Array.isArray(j)||!Object.keys(j).length)return {err:'Ghi chú phải là JSON có ít nhất một trường'};return {j:j};}
function strictCat(name,withArchived){var parts=String(name||'').split(/[>›\/]/).map(function(x){return x.trim();}).filter(Boolean);if(!parts.length)return {err:'Thiếu tên hạng mục'};
 var k=stripVN(parts[parts.length-1]);var cands=S.categories.filter(function(c){return c.kind==='expense'&&(withArchived||!c.archived)&&stripVN(c.name)===k;});
 if(parts.length>1){var pk=stripVN(parts[0]);cands=cands.filter(function(c){var p=c.parentId?catById(c.parentId):null;return p&&stripVN(p.name)===pk;});}
 if(withArchived&&cands.length>1){var live=cands.filter(function(c){return !c.archived;});if(live.length)cands=live;} /* trùng tên: ưu tiên hạng mục đang dùng */
 if(!cands.length)return {err:'Không tìm thấy hạng mục: '+name};if(cands.length>1)return {err:'Có nhiều hạng mục tên '+parts[parts.length-1]+', ghi rõ "Cha > Con"'};return {c:cands[0]};}

/* ---------- Bản sao đầy đủ trên Google Sheets (2.42) ---------- */
function cfgSig(){return JSON.stringify([S.accounts,S.categories,S.funds,S.fundMoves,BK_SET.map(function(k){return S.settings[k];})]);}
/* Trước khi đồng bộ. Máy chưa nối lần nào thì Sheet phải dùng mã mới, vì mã cũ không chặn được máy trống ghi đè. Vừa khôi phục xong thì nhận làm máy chính */
function sheetMoved(){return !!S.settings.syncUrl&&S.settings.syncUrl!==S.settings.scriptUrl;}
/* Tự lưu bản sao nhiều nhất mỗi giờ một lần, riêng khi đổi tài khoản, hạng mục, quỹ, cài đặt thì lưu ngay. Giao dịch ghi sau bản sao thì lúc khôi phục lấy thêm từ tab GiaoDich.
   Sheet giữ bản mới nhất của mỗi ngày */
var CLOUD_GAP=36e5;
function cfgKey(){var s=cfgSig(),h=5381;for(var i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))|0;return s.length+'.'+h;}
function cloudDue(){var l=S.settings.lastCloud||'';return !l||S.settings.cloudCfg!==cfgKey()||Date.now()-new Date(l).getTime()>=CLOUD_GAP||localDay(l)!==todayStr();}
function cloudWhen(at){return new Date(at).toLocaleString('vi-VN',{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'});}
/* Đọc lại một giao dịch từ dữ liệu gốc ở tab GiaoDich, hỏng thì trả về null */
function cloudTx(x,accs){var t=null;try{t=JSON.parse(x.raw);}catch(e){}return !t||t.id!==x.id||backupCheck({app:'sotien',accounts:accs,categories:[],transactions:[t]}).err?null:t;}
/* Thay hoặc thêm vào bản sao d các giao dịch mới hơn nằm trong tab GiaoDich. Trả về số khoản đã lấy và số khoản không lấy được */
function cloudMerge(d,newer){
 var vt={},has={},hm={},q={},r={ok:0,bad:0,thieu:0};d.categories.forEach(function(c){hm[c.id]=1;});d.funds.forEach(function(f){q[f.id]=1;});d.transactions.forEach(function(t,i){vt[t.id]=i;});d.accounts.forEach(function(a){has[a.id]=1;});
 newer.forEach(function(x){var t=cloudTx(x,d.accounts);
  if(!t||!has[t.accountId]||(t.toAccountId&&!has[t.toAccountId])){if(!x.deleted||x.id in vt)r.bad++;return;}
  t.synced=1;if(t.id in vt)d.transactions[vt[t.id]]=t;else{vt[t.id]=d.transactions.length;d.transactions.push(t);}r.ok++;if(!t.deletedAt&&((t.categoryId&&!hm[t.categoryId])||(t.fundId&&!q[t.fundId])))r.thieu++;});
 return r;
}
/* Dấu của dữ liệu trong máy, để biết từ lúc xem trước tới lúc thay có cửa sổ khác của app ghi thêm gì không */
function dataKey(r){return JSON.stringify([r.accounts,r.categories,r.transactions,r.funds,r.fundmoves]);}

/* ---------- Xuất, sao lưu ---------- */
function exportRows(){return liveTx().slice().sort(function(a,b){return a.date<b.date?-1:a.date>b.date?1:0;}).map(function(t){var p=txPayload(t);return {'Mã':p.id,'Ngày':p.date,'Loại':p.typeLabel,'Số tiền':p.amount,'Tài khoản':p.account,'Đến tài khoản':p.toAccount,'Đối tượng':p.person,'Hạng mục cha':p.catParent,'Hạng mục con':p.catChild,'Ghi chú':p.note,'Cho ai':p.forWho,'Sự kiện':p.event,'Nhóm':p.needLabel,'Thời điểm':p.freqLabel,'Quỹ':p.fund,'Nguồn':p.source,'Cập nhật lúc':p.updatedAt};});}
function csvOf(rows){if(!rows.length)return '';var keys=Object.keys(rows[0]);var q=function(v){v=String(v==null?'':v);return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;};return '﻿'+keys.join(',')+'\n'+rows.map(function(r){return keys.map(function(k){return q(r[k]);}).join(',');}).join('\n');}
var stamp=function(){return todayStr().replace(/-/g,'');};

/* ---------- Mã khóa ---------- */
function pinLeft(){var f=S.settings.pinFail;return f&&f.until?Math.min(36e5,Math.max(0,f.until-Date.now())):0;}
function pinWaitText(){return 'Nhập sai nhiều lần, thử lại sau '+Math.ceil(pinLeft()/6e4)+' phút';}

/* ================= Sổ Tiền 2.0 ================= */
function sgrp(n){return (n<0?'−':'')+grp(n);}
var NEED_LABEL={TY:'Thiết yếu',LH:'Linh hoạt',NO:'Trả nợ'};
var FREQ_LABEL={TX:'Thường xuyên',KTX:'Không thường xuyên'};
var GROUPS=[['nhau','Nhậu, ăn chơi nhóm'],['anngoai','Ăn ngoài, cà phê'],['khac','Còn lại'],['phithe','Lãi, phí, phạt thẻ']];
/* 2.37: nhóm Vợ gộp vào Còn lại. Hạng mục, ngân sách, kỳ đã chốt, kế hoạch đã lưu và bản sao lưu cũ vẫn còn mã vo: không sửa dữ liệu, chỉ cộng vào khac mỗi khi đọc */
function gFold(g){var o={};Object.keys(g||{}).forEach(function(k){if(k!=='vo')o[k]=g[k];});if(g&&g.vo!=null)o.khac=(Number(o.khac)||0)+(Number(g.vo)||0);return o;}
var GROUP_LABEL={};GROUPS.forEach(function(g){GROUP_LABEL[g[0]]=g[1];});
var LIQUID={cash:1,bank:1,ewallet:1,savings:1};
/* Mức ngân sách và mục tiêu quỹ thật nằm trong file số dư đầu kỳ (không nằm trong mã app) */
var DEFAULT_BUDGET={salary:0,debt:0,need:0,flex:0,emergency:0,payDay:25,phase:'payoff',
 groups:{nhau:0,anngoai:0,khac:0,phithe:0},items:{}}; /* items: mức được chi mỗi kỳ theo hạng mục (mã hạng mục → số tiền) */
var DEFAULT_QUICK=[['🍱','Ăn trưa','an trua, an toi ngay lam viec',0],['☕','Cà phê','an ngoai (gom ca phe, an vat)',0],['⛽','Xăng','xang xe',0],['🛒','Đi chợ','di cho, sieu thi',0],['🍻','Nhậu','nhau, an choi nhom',0],['🅿️','Gửi xe','gui xe, bao duong o to',0]];

/* ---------- Thuộc tính hạng mục, giao dịch ---------- */
function catAttr(c){
 if(!c)return {need:'LH',freq:'TX',group:'',forWho:'Cả nhà'};
 if(!c.v2&&c.mapTo){var mc=catById(c.mapTo);if(mc&&mc!==c)return catAttr(mc);}
 if(!c.v2&&c.parentId&&!c.need){var op=catById(c.parentId);if(op&&op.mapTo){var mp=catById(op.mapTo);if(mp)return catAttr(mp);}}
 if(!c.parentId&&!c.need){var ks=S.categories.filter(function(k){return k.parentId===c.id&&(k.v2?(!k.archived&&k.need):k.mapTo);}).map(catAttr);if(ks.length&&ks.every(function(k){return k.need===ks[0].need&&k.freq===ks[0].freq;}))return {need:ks[0].need,freq:ks[0].freq,group:'',forWho:c.forWho||'Cả nhà'};}
 var p=c.parentId?catById(c.parentId):null;
 return {need:c.need||(p&&p.need)||'LH',freq:c.freq||(p&&p.freq)||'TX',group:c.group==='vo'?'':c.group||'',forWho:c.forWho||(p&&p.forWho)||'Cả nhà'};
}
function txNeed(t){return t.need||catAttr(catById(t.categoryId)).need;}
/* 2.48: nhóm luôn theo hạng mục. Khoản cũ từng bị đổi nhóm bằng tay thì giữ nguyên tới khi người dùng xem lại */
function needOff(t){return t.type==='expense'&&!!t.need&&t.need!==catAttr(catById(t.categoryId)).need;}
function needOld(){return liveTx().filter(needOff);}
function txFreq(t){return t.freq||catAttr(catById(t.categoryId)).freq;}
function txGroup(t){var g=catAttr(catById(t.categoryId)).group;return g||'khac';}
function catByRole(role){return S.categories.filter(function(c){return c.role===role&&!c.archived;})[0]||null;}
function catByName(kind,key){return S.categories.filter(function(c){return c.kind===kind&&!c.archived&&c.parentId&&stripVN(c.name)===key;})[0]||null;}
function flowDir(t){if(t.type==='income')return 1;if(t.type==='expense')return -1;if(t.type==='adjust')return t.adj<0?-1:1;return DEBT[t.type]?DEBT[t.type].dir:0;}

/* ---------- Ngân sách ---------- */
function budget(){var b=S.settings.budget||{};var d=DEFAULT_BUDGET;var o={};Object.keys(d).forEach(function(k){o[k]=(b[k]!=null&&k!=='groups'&&k!=='items')?b[k]:d[k];});o.groups=Object.assign({},d.groups,gFold(b.groups));o.items={};var bi=b.items||{};Object.keys(bi).forEach(function(k){var c=catById(k);if(Number(bi[k])>0&&c&&!c.archived)o.items[k]=Number(bi[k]);});return o;}
/* Mục ngân sách của hạng mục (theo nhóm hiện tại của hạng mục) và của giao dịch (theo nhóm ghi trên giao dịch): TY, NO hoặc mã nhóm linh hoạt */
function secOf(need,group){if(need==='TY')return 'TY';if(need==='NO')return 'NO';return GROUP_LABEL[group]?group:'khac';}
function catSec(c){var a=catAttr(c);return secOf(a.need,a.group);}
function txSec(t){return secOf(txNeed(t),txGroup(t));}
/* Quỹ mặc định của hạng mục (hạng mục con kế thừa hạng mục cha); quỹ gắn với tài khoản */
function catFund(c){if(!c)return null;var id=c.fundId||null;if(!id&&c.parentId){var p=catById(c.parentId);id=p?p.fundId||null:null;}var f=id?fundById(id):null;return f&&!f.archived?f.id:null;}
function fundOfAccount(accId){if(!accId)return null;var f=S.funds.filter(function(x){return !x.archived&&x.accountId===accId;})[0];return f?f.id:null;}
/* Mức thường chi mỗi kỳ của từng hạng mục: N kỳ lương đủ ngày trước kỳ cy (mốc theo ngày lương dự kiến), chỉ tính khoản chi không ghi "chi từ quỹ".
   Hạng mục có chi ở ít nhất 3/4 số kỳ: trung vị; ít hơn: trung bình, bỏ kỳ cao nhất (để khoản chi một lần không đẩy mức lên); chỉ 1 kỳ có chi: 0. */
function usualSpend(cy,N){
 cy=cy||cycleAt();N=N||12;var pd=budget().payDay;
 var lim=addDays(cy.from,cy.startNoSalary?7:10);var d=parseYMD(lim);var y=d.getFullYear(),m=d.getMonth()+1;var p=clampDay(y,m,pd);if(p>lim){m--;if(m<1){m=12;y--;}p=clampDay(y,m,pd);} /* lương về sớm tới 10 ngày (kỳ không bắt đầu bằng lương: 7 ngày): mốc kỳ vừa xong vẫn là ngày lương dự kiến của tháng này */
 var bnd=[p];for(var i=0;i<N;i++){m--;if(m<1){m=12;y--;}bnd.unshift(clampDay(y,m,pd));} /* kỳ i: bnd[i] tới trước bnd[i+1] */
 var sal0=cycleStarts().sal;bnd=bnd.map(function(b0,ix){var best=null;sal0.forEach(function(x){var d=Math.abs(dayDiff(x,b0));if(d<=10&&(!best||d<best.d))best={x:x,d:d};});return best&&(ix===N||best.x<=cy.from)?best.x:b0;}); /* 2.5: mốc theo ngày lương thật (lệch ≤ 10 ngày) cho khớp kỳ ngân sách */
 var first=null;var firstC={};var per={};var lo=bnd[0],hi=bnd[N]<cy.from?bnd[N]:cy.from; /* khoản từ ngày bắt đầu kỳ hiện tại thuộc kỳ hiện tại */
 var bd=bDater();
 liveTx().forEach(function(t){if(t.type!=='expense')return;var ck=t.categoryId||'none';if(!first||t.date<first)first=t.date;if(t.fundId||t.overFund)return;if(!firstC[ck]||t.date<firstC[ck])firstC[ck]=t.date;var dt=bd(t);if(dt!==t.date&&dt!==PENDING){for(var q0=0;q0<=N;q0++){var dd=dayDiff(bnd[q0],dt);if(Math.abs(dd)<=10){dt=dt>t.date?(dt<bnd[q0]?bnd[q0]:dt):(dt>=bnd[q0]?addDays(bnd[q0],-1):dt);break;}}}if(dt<lo||dt>=hi)return; /* 2.5: theo kỳ áp dụng; lương về sớm/trễ thì khoản dời kỳ xếp theo mốc ngày lương dự kiến gần nhất */
  var k=0;while(k<N-1&&dt>=bnd[k+1])k++;var key=t.categoryId||'none';var a=per[key]||(per[key]=[]);a[k]=(a[k]||0)+t.amount;});
 var n=0;if(first)for(var j=0;j<N;j++)if(bnd[j+1]>first)n++; /* chỉ tính các kỳ từ khi có dữ liệu */
 var v={};if(!n)return {v:v,n:0,from:lo,to:addDays(hi,-1)};
 Object.keys(per).forEach(function(key){var nc=0;for(var q=0;q<N;q++)if(bnd[q+1]>firstC[key])nc++; /* hạng mục mới có chi gần đây: chỉ tính từ kỳ có khoản chi đầu tiên */
  var vals=[];for(var j=N-nc;j<N;j++)vals.push(per[key][j]||0);var act=vals.filter(function(x){return x>0;}).length;var r=0;
  if(act>=Math.ceil(nc*0.75)){var s=vals.slice().sort(function(a,b){return a-b;});var h=Math.floor(s.length/2);r=s.length%2?s[h]:(s[h-1]+s[h])/2;}
  else if(act>=2&&nc>1){var sum=0,mx=0;vals.forEach(function(x){sum+=x;if(x>mx)mx=x;});r=(sum-mx)/(nc-1);}
  if(r>0)v[key]=Math.round(r/1000)*1000;});
 return {v:v,n:n,from:bnd[N-n],to:addDays(hi,-1)};
}
function addMonths(s,n){var d=parseYMD(s);var y=d.getFullYear(),m=d.getMonth()+1+n,day=d.getDate();while(m>12){m-=12;y++;}while(m<1){m+=12;y--;}return clampDay(y,m,day);}
/* Ngày lương dự kiến đầu tiên >= from (strict: > from) */
function payOnOrAfter(from,strict){var b=budget();var d=parseYMD(from);var y=d.getFullYear(),m=d.getMonth()+1;for(var i=0;i<3;i++){var p=clampDay(y,m,b.payDay);if(strict?p>from:p>=from)return p;m++;if(m>12){m=1;y++;}}return addDays(from,30);}
function salaryDates(){var o={};liveTx().forEach(function(t){if(t.type!=='income')return;var c=catById(t.categoryId);if(c&&c.role==='salary')o[t.date]=1;});return Object.keys(o).sort();}
function cycleAt(date){
 date=date||todayStr();
 var cs=cycleStarts();var sal=cs.sal;var starts=cs.starts;
 var cur=null;starts.forEach(function(x){if(x<=date)cur=x;});
 var isSal;var fb=!cur;
 if(!cur){var p=clampDay(parseYMD(date).getFullYear(),parseYMD(date).getMonth()+1,budget().payDay);if(p<=date)cur=p;else{var dm=parseYMD(date);var py=dm.getFullYear(),pm=dm.getMonth();if(pm<1){pm=12;py--;}cur=clampDay(py,pm,budget().payDay);}isSal=true;}
 else isSal=sal.indexOf(cur)>=0;
 var next=null;for(var i=0;i<starts.length;i++)if(starts[i]>cur){next=starts[i];break;}
 var end=next?addDays(next,-1):addDays(isSal?payOnOrAfter(addDays(cur,15)):payOnOrAfter(cur,true),-1);
 var cut=1;if(fb&&next){var pe=addDays(payOnOrAfter(addDays(cur,15)),-1);if(pe<end)end=pe;else{var fl=dayDiff(cur,pe)+1;if(fl>0)cut=Math.min(1,(dayDiff(cur,end)+1)/fl);}} /* 2.5: kỳ trước khi dùng 2.0 tính theo ngày lương dự kiến, không kéo dài tới ngày bắt đầu 2.0 */
 var planDays=dayDiff(cur,end)+1;var late=false;if(!next&&end<date){end=date;late=true;}
 var days=dayDiff(cur,end)+1;var factor=isSal?cut:Math.min(1,planDays/30);var first=!isSal&&factor<1;
 return {from:cur,to:end,days:days,planDays:planDays,factor:factor,first:first,startNoSalary:!isSal,late:late,daysLeft:Math.max(0,dayDiff(date,end))};
}
/* Lịch trả nợ vay rơi vào kỳ (theo ngày trả hằng tháng của từng khoản vay) */
function scheduledDebt(cy,out){var s=0;loans().forEach(function(a){var L=a.loan||{};if(!(L.monthly>0)||!L.payDay)return;var d=parseYMD(cy.from);var y=d.getFullYear(),m=d.getMonth()+1;var owe=null;var r=(L.rate||0)/1200;
 for(var i=0;i<4;i++){var p=clampDay(y,m,L.payDay);if(p>cy.to)break;if(p>=cy.from){if(owe===null)owe=Math.max(0,-balanceAt(a,addDays(cy.from,-1)),-balanceAt(a,addDays(p,-1)));var it=Math.round(owe*r);var pay=Math.min(L.monthly,owe+it);s+=pay;if(out)out[a.id]=(out[a.id]||0)+pay;owe=Math.max(0,owe-(pay-it));}m++;if(m>12){m=1;y++;}}});return s;} /* nhiều kỳ trả trong một kỳ lương: dư nợ giảm dần sau mỗi kỳ */
function payDayIn(monthDate,day){var d=parseYMD(monthDate);return clampDay(d.getFullYear(),d.getMonth()+1,day);}
function budgetStatus(cy){
 cy=cy||cycleAt();var b=budget();var f=cy.factor;
 var r={cy:cy,need:0,flex:0,debt:0,fund:0,groups:{},cats:{},fundBy:{},loanBy:{},shiftIn:0,shiftOut:0,pending:0,card:0,over:0};GROUPS.forEach(function(g){r.groups[g[0]]=0;});
 var bd=bDater(); /* 2.5: khoản chi ghi "tính vào kỳ trước/kỳ sau" tính theo kỳ áp dụng */
 liveTx().forEach(function(t){
  var bud=t.type==='expense'&&!t.fundId;var d=bud?bd(t):t.date;var inDate=t.date>=cy.from&&t.date<=cy.to;
  if(d<cy.from||d>cy.to){if(bud&&inDate){if(d===PENDING)r.pending+=t.amount;else r.shiftOut+=t.amount;}return;}
  if(bud&&!inDate)r.shiftIn+=t.amount;
  if(t.type==='expense'){
   if(t.fundId){r.fund+=t.amount;r.fundBy[t.fundId]=(r.fundBy[t.fundId]||0)+t.amount;return;}
   if(t.overFund)r.over+=t.amount;
   var n=txNeed(t);
   if(n==='TY')r.need+=t.amount;else if(n==='NO')r.debt+=t.amount;else{r.flex+=t.amount;var g=txGroup(t);r.groups[g]=(r.groups[g]||0)+t.amount;}
   if(n!=='NO'){var ac=accById(t.accountId);if(ac&&ac.type==='credit')r.card+=t.amount;}
   var sc=txSec(t);var cm=r.cats[sc]||(r.cats[sc]={});var ck=t.categoryId||'none';cm[ck]=(cm[ck]||0)+t.amount;
  }else if(t.type==='transfer'){var to=accById(t.toAccountId),fr=accById(t.accountId);if(to&&to.type==='loan'&&!(fr&&fr.type==='loan')){r.debt+=t.amount;r.loanBy[to.id]=(r.loanBy[to.id]||0)+t.amount;}}
 });
 var r1k=function(x){return Math.round(x*f/1000)*1000;}; /* làm tròn tới nghìn */
 var gc={};Object.keys(b.groups).forEach(function(k){gc[k]=r1k(b.groups[k]);});
 var ic={};Object.keys(b.items).forEach(function(k){ic[k]=r1k(b.items[k]);});var dby={};
 r.cap={need:r1k(b.need),flex:r1k(b.flex),debt:scheduledDebt(cy,dby),debtBy:dby,groups:gc,items:ic};
 r.flexLeft=r.cap.flex-r.flex;
 return r;
}

/* ================= Sổ Tiền 2.5: kỳ áp dụng, bù chéo linh hoạt, cảnh báo giữa kỳ, chốt kỳ ================= */
/* Các mốc bắt đầu kỳ (2.8): mọi ngày có lương, kể cả trước khi dùng 2.0; hai khoản lương cách nhau dưới 15 ngày tính chung một kỳ.
   Chỉ khi không có lương nào trong 45 ngày trước ngày bắt đầu 2.0 thì ngày đó mới là một mốc (kỳ đầu, trần theo tỉ lệ số ngày). */
function cycleStarts(){var st=S.settings.v2start||'';var sal=[];salaryDates().forEach(function(x){var last=sal[sal.length-1];if(last&&dayDiff(last,x)<15)return;sal.push(x);});var starts=sal.slice();if(st&&!sal.some(function(x){return x<=st&&dayDiff(x,st)<=45;})&&starts.indexOf(st)<0)starts.push(st);starts.sort();return {sal:sal,starts:starts};}
/* Kỳ kết thúc trước ngày bắt đầu 2.0: chỉ để tham khảo, không chốt */
function preV2(cy){var st=S.settings.v2start||'';return !st||cy.to<st;}
var PENDING='9999-12-31';
/* Ngày tính ngân sách của khoản chi: bshift −1 = tính vào kỳ trước (ngày cuối kỳ trước), +1 = kỳ sau (ngày đầu kỳ sau; kỳ sau chưa có lương thì chờ).
   Số dư tài khoản, sao kê thẻ vẫn theo ngày chi thật. Tạo một lần rồi dùng cho cả danh sách. */
function bDater(){var C=cycleStarts();var cs=C.starts;var old0=S.settings.v2start||cs[0]||'';var isSal={};C.sal.forEach(function(x){isSal[x]=1;});var shc={};S.categories.forEach(function(c){if(catShift(c))shc[c.id]=1;});
 return function(t){var sh=t&&t.type==='expense'?(Number(t.bshift)||0):0;
  if(!sh&&t&&t.type==='expense'&&!t.fundId&&t.bshift==null&&shc[t.categoryId]&&cs.length&&t.date<old0){for(var q=0;q<cs.length;q++)if(cs[q]>t.date){if(isSal[cs[q]]&&dayDiff(t.date,cs[q])<=4)return cs[q];break;}if(t.date<cs[0]){var np=payOnOrAfter(t.date,true);if(np<=cs[0]&&dayDiff(t.date,np)<=4)return np;}} /* dữ liệu trước 2.0 (chưa có lựa chọn kỳ): khoản hay đóng sát ngày lương trong 4 ngày cuối kỳ coi là cho kỳ sau */
  if(!sh)return t.date;
  var cur=null;for(var i=0;i<cs.length;i++){if(cs[i]<=t.date)cur=cs[i];else break;}
  if(!cs.length||t.date<cs[0]){ /* trước ngày bắt đầu 2.0: theo ngày lương dự kiến */
   var pc=cycleAt(t.date);if(sh<0)return dayDiff(pc.from,t.date)<=9?addDays(pc.from,-1):t.date;
   var nx=addDays(pc.to,1);return (cs.length&&nx>cs[0])?cs[0]:nx;}
  /* Kỳ trước: chỉ khi khoản chi nằm trong 9 ngày đầu của kỳ bắt đầu bằng lương (lương sửa ngày, xóa lương thì khoản giữ ngày thật) */
  if(sh<0)return (isSal[cur]&&dayDiff(cur,t.date)<=9)?addDays(cur,-1):t.date;
  /* Kỳ sau: lương ghi sau với ngày trùng hoặc trước ngày chi (lương về sớm, ghi trễ) thì khoản đã ở kỳ mới */
  if(isSal[cur]&&dayDiff(cur,t.date)<=9)return t.date;
  for(var j=0;j<cs.length;j++)if(cs[j]>t.date)return cs[j];return PENDING;};}
/* Hạng mục "hay đóng sát ngày lương" (hạng mục con theo hạng mục cha) */
function catShift(c){if(!c)return false;if(c.shift)return true;var p=c.parentId?catById(c.parentId):null;return !!(p&&p.shift);}
/* Ngày chi có gần ngày lương không: s = 3 ngày đầu kỳ bắt đầu bằng lương; e = 4 ngày cuối kỳ và gần ngày lương dự kiến (hoặc lương đang trễ) */
function bpNear(date){var cy=cycleAt(date);var C=cycleStarts();var nx=addDays(cy.to,1);var nSal=C.sal.indexOf(nx)>=0,nAny=C.starts.indexOf(nx)>=0;var lateS=cy.late&&Math.abs(dayDiff(addDays(cy.from,cy.planDays),date))<=2;return {s:lateS||(!cy.startNoSalary&&dayDiff(cy.from,date)<=2),e:cy.late||(dayDiff(date,cy.to)<=3&&(nSal||(!nAny&&dayDiff(date,payOnOrAfter(date))<=4)))};} /* cuối kỳ: kỳ kết thúc vì có lương thật, hoặc chưa có lương kỳ sau mà gần ngày lương dự kiến; kỳ bị cắt bởi ngày bắt đầu 2.0 thì không */
/* Các kỳ trước kỳ cy (gần nhất trước) */
function prevCycles(cy,n){var o=[];var c=cy;for(var i=0;i<n;i++){var p=cycleAt(addDays(c.from,-1));if(!p||p.from>=c.from)break;o.push(p);c=p;}return o;}
function fullCy(c,first){var a=(first&&first>c.from)?first:c.from;var n=dayDiff(a,c.to)+1;return n>=25&&n<=45;} /* kỳ đủ dài và đủ dữ liệu (bỏ kỳ đầu dùng 2.0, kỳ bị cắt ngắn, kỳ mới bắt đầu ghi chép, kỳ dài quá 45 ngày do thiếu một lần ghi lương) để so sánh */
function avgNeed(cy,n){var ps=prevCycles(cy,n+3);var first=liveTx().reduce(function(m,t){return t.type==='expense'&&(!m||t.date<m)?t.date:m;},null);ps=ps.filter(function(p){return first&&fullCy(p,first)&&!(p.factor<1);}).slice(0,n);if(!ps.length)return null;var s=0;ps.forEach(function(p){s+=budgetStatus(p).need;});return {avg:Math.round(s/ps.length/1000)*1000,n:ps.length};}
/* Tiến độ thời gian của kỳ */
function paceInfo(cy,date){date=date||todayStr();var tot=Math.max(1,dayDiff(cy.from,cy.to)+1);var el=Math.min(tot,Math.max(1,dayDiff(cy.from,date)+1));return {day:el,total:tot,p:el/tot,left:Math.max(1,dayDiff(date,cy.to)+1)};}
function alertLevel(kind,spent,cap,pi,flexOk){
 if(!(cap>0))return spent>0?((kind==='grp'&&flexOk)?3:2):0;
 var ps=spent/cap;if(ps>1)return (kind==='grp'&&flexOk)?3:2;
 if(kind==='TY')return ps>=0.95?1:0;
 if(pi.day<=7)return ps>=0.5?1:0;
 var md=Math.min(1000000,Math.round(cap/6));
 return (ps>=0.8||(ps>pi.p+0.15&&spent-cap*pi.p>=md))?1:0;
}
function budgetAlerts(st){var pi=paceInfo(st.cy);var flexOk=st.flex<=st.cap.flex;var out=[];
 var add=function(key,label,kind,spent,cap){var lv=alertLevel(kind,spent,cap,pi,flexOk);if(lv)out.push({key:key,label:label,level:lv,spent:spent,cap:cap});};
 add('TY','Thiết yếu','TY',st.need,st.cap.need);add('flex','Linh hoạt (tổng)','flex',st.flex,st.cap.flex);
 GROUPS.forEach(function(g){add(g[0],g[1],'grp',st.groups[g[0]]||0,st.cap.groups[g[0]]||0);});
 return {pi:pi,list:out,flexOk:flexOk};}

/* ---------- Chốt kỳ ---------- */
function closings(){return S.settings.closings||{};}
/* Bản chốt của kỳ: theo ngày bắt đầu; sửa ngày lương mở kỳ (lệch ≤ 9 ngày) hoặc cùng ngày kết thúc vẫn nhận */
function closingKey(cy){if(preV2(cy))return null;var cl=closings();if(cl[cy.from])return cy.from;var cs=cycleStarts().starts;var best=null,bd0=99;Object.keys(cl).forEach(function(k){var x=cl[k];if(!x||cs.indexOf(k)>=0)return; /* chỉ nhận bản chốt mồ côi: không còn kỳ nào bắt đầu đúng ngày đó */var d=Math.abs(dayDiff(k,cy.from));if((x.to===cy.to||d<=9)&&d<bd0){bd0=d;best=k;}});return best;}
function closingFor(cy){var k=closingKey(cy);return k?closings()[k]:null;}
/* Trần dùng để xem một kỳ: kỳ đã chốt dùng trần lúc chốt (đổi mức ngân sách sau này không làm đổi kết quả kỳ cũ) */
function capsOf(st,snap){if(!snap)return {need:st.cap.need,flex:st.cap.flex,groups:st.cap.groups,debt:st.cap.debt,phase:payPhase()};return {need:snap.capNeed,flex:snap.capFlex,groups:snap.capGroups?gFold(snap.capGroups):st.cap.groups,debt:snap.capDebt!=null?snap.capDebt:st.cap.debt,phase:snap.phase||payPhase()};}
function dN0(st,snap){return Math.round(st.need)!==snap.need||Math.round(st.flex)!==snap.flex;}
function cyResult(st,snap){var k=capsOf(st,snap);return Math.round((k.need-st.need)+(k.flex-st.flex));}
function closeSnap(cy){var st=budgetStatus(cy);return {from:cy.from,to:cy.to,factor:cy.factor,closedAt:nowIso(),closedDay:todayStr(),need:Math.round(st.need),capNeed:st.cap.need,flex:Math.round(st.flex),capFlex:st.cap.flex,groups:JSON.parse(JSON.stringify(st.groups)),capGroups:JSON.parse(JSON.stringify(st.cap.groups)),debt:Math.round(st.debt),capDebt:st.cap.debt,fund:Math.round(st.fund),card:Math.round(st.card),result:Math.round((st.cap.need-st.need)+(st.cap.flex-st.flex)),phase:payPhase()};}
/* Kỳ vừa xong cần chốt: kỳ ngay trước kỳ hiện tại, từ khi dùng 2.0, chưa chốt */
function closeDue(){var cy=cycleAt();var st=S.settings.v2start||'';if(!st)return null;var p=cycleAt(addDays(cy.from,-1));if(p.from>=cy.from||preV2(p)||closingFor(p))return null;return p;}
/* Kỳ bắt đầu trước và kết thúc sau ngày đặt ngân sách */
function cyMixed(cy){var st=S.settings.v2start||'';return !!st&&cy.from<st&&cy.to>=st;}
/* Gợi ý chỉnh trần: vượt 3 kỳ liền hoặc 4 trong 6 kỳ gần nhất; dưới 80% trần 4 kỳ liền */
function trendSuggest(cy){
 var cs=[cy].concat(prevCycles(cy,8));var first=liveTx().reduce(function(m,t){return t.type==='expense'&&(!m||t.date<m)?t.date:m;},null);cs=cs.filter(function(c){return first&&fullCy(c,first);}).slice(0,6);
 var sts=cs.map(function(c){return budgetStatus(c);});var out=[];if(sts.length<3)return out;
 var spentItem=function(st,id){var s=0;Object.keys(st.cats).forEach(function(k){s+=st.cats[k][id]||0;});return s;};
 var check=function(label,get,act,id){var v=sts.map(get).filter(function(x){return x[1]>0;});if(v.length<3)return;
  var over=v.map(function(x){return x[0]>x[1];});var o3=over[0]&&over[1]&&over[2];var o46=v.length>=4&&over.slice(0,6).filter(Boolean).length>=4;
  var u4=v.length>=4&&v.slice(0,4).every(function(x){return x[0]<0.8*x[1];});
  if(o3||o46)out.push({up:true,label:label,act:act,id:id,txt:esc(label)+' vượt trần '+(o3?'3 kỳ liền':over.slice(0,6).filter(Boolean).length+'/'+Math.min(6,v.length)+' kỳ gần nhất')+' (trần '+grp(v[0][1])+', kỳ gần nhất '+grp(v[0][0])+'). Nên tăng trần hoặc xem lại khoản chi.'});
  else if(u4)out.push({up:false,label:label,act:act,id:id,txt:esc(label)+' dưới 80% trần 4 kỳ liền (trần '+grp(v[0][1])+'). Có thể hạ trần để dồn thêm cho '+(payPhase()==='payoff'?'trả thẻ':'Quỹ khẩn cấp')+'.'});};
 check('Thiết yếu',function(st){return [st.need,st.cap.need];},'budget-edit');
 GROUPS.forEach(function(g){if(g[0]==='phithe')return;check(g[1],function(st){return [st.groups[g[0]]||0,st.cap.groups[g[0]]||0];},'budget-edit');});
 Object.keys(budget().items).forEach(function(id){var ic=catById(id);if(!ic||ic.archived)return;check(catPath(id),function(st){return [spentItem(st,id),st.cap.items[id]||0];},'bud-plan',id);});
 return out;
}

/* ---------- Quỹ ---------- */
var fundById=function(id){for(var i=0;i<S.funds.length;i++)if(S.funds[i].id===id)return S.funds[i];return null;};
function fundName(id){var f=fundById(id);return f?f.name:'(quỹ đã xóa)';}
function fundBalance(f){if(!f)return 0;var s=0,hz=balDay();S.fundMoves.forEach(function(m){if(m.fundId===f.id&&!m.deletedAt&&!(m.date>hz))s+=m.amount;});liveTx().forEach(function(t){if(t.type==='expense'&&t.fundId===f.id&&t.date<=hz)s-=t.amount;});return s;}
function liveFunds(){return S.funds.filter(function(f){return !f.archived;}).sort(function(a,b){return (a.sortOrder||0)-(b.sortOrder||0);});}

/* ---------- 2.17: ba kiểu quỹ, quỹ không âm ----------
   em: khẩn cấp. date: có ngày cần, gắn với Khoản định kỳ hoặc Khoản chi lớn. slow: để dành dần, chưa rõ ngày.
   Quỹ có gắn khoản thì luôn là "có ngày cần". Chưa chọn kiểu: quỹ Tết là có ngày cần, còn lại là để dành dần. */
function fundLinked(f){return fundRecs(f).length>0||fcSettings().bigs.some(function(c){return c.fundId===f.id;});}
function fundMode(f){return f.kind==='emergency'?'em':fundLinked(f)?'date':f.mode||(/\btet\b/.test(stripVN(f.name))?'date':'slow');}
var FUND_IC={em:'🛟',date:'📅',slow:'🫙'},FUND_KIND={em:'Quỹ khẩn cấp',date:'Có ngày cần',slow:'Để dành dần'};
/* Một tháng thiết yếu và trả nợ; mục tiêu quỹ khẩn cấp: số tự đặt, không đặt thì 3 tháng */
function emMonth(){var b=budget();return (b.need||0)+(b.debt||0);}
function emTarget(f){return f?f.target||3*emMonth():0;}
/* Khoản chi vượt số quỹ đang có được tách ngay lúc ghi: phần đầu chi từ quỹ (tới 0), phần còn lại là khoản chi thường tính vào ngân sách kỳ,
   ghi overFund = mã quỹ và linkedId = khoản chi từ quỹ. Nạp quỹ sau đó không đổi các khoản đã tách. */
/* Khoản đã tách là MỘT khoản khi sửa, xóa, so khớp: khoản cha (chi từ quỹ) + khoản phần vượt đi kèm. */
function overKid(t){if(!t||!t.id||t.type!=='expense'||!t.fundId)return null;return S.transactions.filter(function(x){return !x.deletedAt&&x.id!==t.id&&x.linkedId===t.id&&x.type==='expense'&&!x.fundId&&!!x.overFund;})[0]||null;}
function overParent(t){if(!t||t.deletedAt||t.type!=='expense'||t.fundId||!t.overFund||!t.linkedId)return null;return S.transactions.filter(function(x){return x.id===t.linkedId&&!x.deletedAt&&x.type==='expense'&&!!x.fundId;})[0]||null;}
/* Các giao dịch đi kèm, kể cả phần vượt quỹ của chúng (ví dụ phí chuyển khoản chi từ quỹ) */
function kidsDeep(id){var o=linkedOf(id);o.slice().forEach(function(x){if(x.id===id)return;var k=overKid(x);if(k&&o.indexOf(k)<0)o.push(k);});return o;}
/* Danh sách giao dịch với mỗi khoản đã tách gộp thành một (đủ số tiền), để so khớp khoản định kỳ, lịch sử nhập */
function grpTx(lt){if(lt._g)return lt._g;var k={},n=0;lt.forEach(function(t){var p=t.overFund&&t.linkedId?overParent(t):null;if(p){k[p.id]=t;n++;}});var g=!n?lt:lt.filter(function(t){return !(t.linkedId&&k[t.linkedId]===t);}).map(function(t){return k[t.id]?Object.assign({},t,{amount:t.amount+k[t.id].amount}):t;});lt._g=g;return g;}
/* Chia tổng số tiền của khoản: a trả từ quỹ, b phần vượt. old={id,fundId,a,b} là khoản trước khi sửa (null nếu ghi mới hoặc trước đó không chi từ quỹ); id: mã khoản đang xét.
   Giữ quỹ cũ thì phần đã chia giữ nguyên: tăng tiền thì phần tăng lấy từ số quỹ đang có trước, giảm tiền thì bớt phần vượt trước. Gọi lại với cùng số tiền không đổi gì. */
function splitPlan(f,total,old,id){var bal=fundFree(f,E&&E.date);if(id){var cur=S.transactions.filter(function(x){return x.id===id&&!x.deletedAt;})[0]; /* số dư quỹ không tính chính khoản này */if(cur&&cur.type==='expense'&&cur.fundId===f.id)bal+=cur.amount;}
 if(old&&old.fundId===f.id&&old.a>0){var t0=old.a+old.b;if(total<t0){var b=Math.max(0,old.b-(t0-total));return {a:total-b,b:b};}var a=old.a+Math.min(total-t0,Math.max(0,bal-old.a));return {a:a,b:total-a};}
 var a1=Math.min(total,Math.max(0,bal));return {a:a1,b:total-a1};}
/* Dấu "vượt quỹ" của một khoản không đi kèm khoản cha chỉ còn đúng khi hạng mục vẫn mặc định chi từ quỹ đó hoặc chưa đổi */
function keepOver(of,catId,cat0){return of&&fundById(of)&&(catId===cat0||catFund(catById(catId))===of)?of:null;}
/* Trạng thái của một quỹ và việc nên làm. k: neg đang âm (từ các bản trước), soon thiếu mà không kịp dàn ra nhiều kỳ, per nạp mỗi kỳ chưa đủ, noplan chưa khai khoản nào, extra thừa, over nạp dư, ok */
function fundState(f){
 var b=fundBalance(f),m=fundMode(f),per=f.perCycle||0;if(b<0)return {k:'neg',x:-b,cls:'exp',t:'Đang âm '+grp(-b)+', là tiền đã chi từ trước'};
 if(m==='em'){var M=emMonth(),Et=emTarget(f),g=[M/2,M,3*M].filter(function(v){return v>b&&v<Et;})[0]||Et;if(!M)return {k:'ok',t:Et?'Mục tiêu '+grp(Et):''};
  return {k:'ok',t:(b>0?'Đủ khoảng '+monthsText(b/M):'Chưa có tiền')+(b>=Et?', đã đạt mục tiêu':'. '+(g===M/2?'Mốc nửa tháng':g===M?'Mốc 1 tháng':g===3*M?'Mốc 3 tháng':'Mục tiêu')+' còn thiếu '+grp(g-b))};}
 var u0=fundUnk(f);if(u0&&!fundLinked(f))return {k:'ok',t:per<u0?'Nên nạp '+grp(u0)+' mỗi kỳ cho khoản chưa biết trước, đang đặt '+grp(per):'Nạp '+grp(per)+' mỗi kỳ, đủ cho khoản chưa biết trước'};
 if(m==='slow')return {k:'ok',t:f.target&&b>=f.target?'Đã tới mức tối đa '+grp(f.target):(per?'Nạp '+grp(per)+' mỗi kỳ':'Nạp khi có tiền dư')+(f.target?', tối đa '+grp(f.target):'')};
 var o=fundNeeds(f);if(!o)return {k:'noplan',cls:'cam',t:'Chưa có kế hoạch: chưa khai cần bao nhiêu, ngày nào'};var L=o.at;
 if(o.now>=5e4)return {k:'soon',x:o.now,o:o,e:o.nowAt,cls:'exp',t:'Cần nạp ngay '+grp(o.now)+' cho '+esc(o.nowAt.n)+' '+fmtDM(o.nowAt.d)};
 if(L&&o.per-per>=5e4)return o.atK===1?{k:'soon',x:o.per-per,o:o,e:L,cls:'exp',t:'Còn 1 kỳ lương, cần gom thêm '+grp(o.per-per)+(per>0?' ngoài mức nạp '+grp(per):'')+' cho '+fundTo(o,L)}:{k:'per',x:o.per,o:o,e:L,cls:'cam',t:o.two?'Cần nạp '+grp(o.per)+' mỗi kỳ trong '+o.atK+' kỳ tới để kịp '+fundTo(o,L)+', sau đó '+(fundEven(o)>0?'chỉ cần '+grp(fundEven(o)):'không cần nạp nữa')+'. Đang đặt '+grp(per):'Cần nạp '+grp(o.per)+' mỗi kỳ để đủ mọi khoản tới '+fmtD(L.d)+' ('+esc(L.n)+'), đang đặt '+grp(per)};
 if(o.extra>=5e4)return {k:'extra',x:o.extra,o:o,t:'Thừa '+grp(o.extra)+' so với các khoản sắp tới'};
 var lo=o.u&&o.next?Math.max(o.per,o.next.per):o.per;if(per-lo>=5e4)return {k:'over',x:lo,o:o,t:'Chỉ cần nạp '+grp(lo)+' mỗi kỳ, đang đặt '+grp(per)}; /* có phần chưa biết trước thì vài kỳ chưa dùng tới cũng không giục giảm mức nạp: đám cưới, thăm hỏi hay dồn vào một lúc */
 return {k:'ok',o:o,t:'Đủ theo mức nạp. Khoản tới: '+esc(o.first.n)+' '+fmtDM(o.first.d)};
}
function monthsText(v){return (v<.1&&v>0?'dưới 0,1':(Math.floor(v*10)/10).toFixed(1).replace('.',','))+' tháng';}
/* 2.25: khoản chi từ quỹ f có đủ tiền không, theo một lần chạy dự báo F. Dự báo trừ lần lượt mọi khoản nên mỗi đồng dư chỉ tính cho một quỹ.
   Trả về lần đầu bị thiếu trong mx kỳ: phần quỹ không đủ mà tiền dư cũng không đủ, phải rút quỹ khác, quỹ khẩn cấp, nhờ tiền thẻ chưa tới hạn hoặc bị hoãn. big: chỉ xét lần tới của một khoản chi lớn */
function fundHole(F,f,mx,big){
 for(var k=0;k<F.pts.length&&k<=mx;k++){var r=F.pts[k],l=[],N=r.free-r.card,hit=false,bd=function(x,w){hit=true;if(x.fid===f.id&&(!big||x.id===big)&&(w||x.free>0))l.push({id:x.id,n:x.name,a:x.amt,free:w?x.amt:x.free,w:w});};
  if(!big)r.dues.forEach(function(x){if(x.s.f.id===f.id&&x.short>0)l.push({n:x.r.name,a:x.r.amount,free:x.short,d:x.occ});});r.bigs.forEach(function(x){if(!big||x.id===big)bd(x);});r.wait.forEach(function(x){if(!big||x.id===big)bd(x,1);});
  if(l.length){l.sort(function(a,b){return b.free-a.free;});var it=l[0],sf=r.sinks.filter(function(x){return x.id===f.id;})[0],T=Math.max(r.fromE+r.fromS+r.fromL+r.nd,-N),lack=0;if(it.w)lack=Math.max(1e5,it.a-Math.max(0,sf?sf.bal:0)-Math.max(0,N));else{var q=r.dues.filter(function(x){return x.short>0;}).map(function(x){return {f:x.s.f.id,v:x.short};}).concat(r.bigs.filter(function(x){return x.free>0;}).map(function(x){return {f:x.fid,id:x.id,v:x.free};}));while(q.length&&T>0){var u=q.pop(),v=Math.min(u.v,T);T-=v;if(u.f===f.id&&(!big||u.id===big))lack+=v;}} /* cả kỳ thiếu T: khoản trả sau chịu trước, để hai quỹ không cùng báo thiếu một số tiền */
   if(lack>=1e5)return {k:k,r:r,it:it,lack:lack,d:it.d||bigDay(it.id,r)};}
  if(big&&hit)return null;}
 return null;
}
/* Ngày của khoản chi lớn trong kỳ r ('' khi chỉ khai tháng) */
function bigDay(id,r){var c=fcSettings().bigs.filter(function(x){return x.id===id;})[0];if(!c||!c.date)return '';var d=c.date,n=0;while(c.every&&d<r.date&&n<200){n+=c.every;d=bigShift(c.date,n);}return d<=r.end?d:'';}
/* Mức cảnh báo của quỹ cần nạp thêm. Số cần nạp vẫn do fundNeeds tính; ở đây xem dự báo có đủ tiền để nạp không. Quỹ mà mức nạp đang đặt là đủ thì chỉ báo khi dự báo thiếu tiền cho nó (có kỳ không nạp nổi). Trả về null khi quỹ chưa có khoản nào cần chi.
   lv: do thiếu cả khi có thưởng; bonus chỉ đủ nhờ thưởng; real chỉ đủ khi giữ đúng ngân sách; top đủ tiền nhưng phải nạp ngay; ok đủ chắc */
var FADV=null;
function fundAdvice(f,z){
 z=z||fundState(f);var up=z.k==='soon'||z.k==='per';if(f.archived||!z.o||!(budget().salary>0))return null;
 var A=FADV;if(!A){A=FADV={by:{},per:{},n:13};Promise.resolve().then(function(){FADV=null;});
  liveFunds().forEach(function(g){var y=fundState(g);if(y.k!=='soon'&&y.k!=='per')return;var k=y.o.ps.filter(function(p){return p<=y.e.d;}).length;A.n=Math.max(A.n,Math.min(36,k+1));if(y.o.per>(g.perCycle||0))A.per[g.id]=y.o.per;});
  var fs=fcSettings(),run=function(o){return forecast(Object.assign({n:A.n},o));};A.F=run();A.B=fs.tet+fs.oth>0?run({noBonus:1}):A.F;var R=run({noBonus:1,real:1});A.R=R.act?R:null;}
 if(f.id in A.by)return A.by[f.id];
 var mx=Math.max(12,up?z.o.ps.filter(function(p){return p<=z.e.d;}).length:0),h=fundHole(A.F,f,mx),lv='do';if(!h){h=fundHole(A.B,f,mx);lv='bonus';}if(!h&&A.R&&up){h=fundHole(A.R,f,mx);lv='real';}if(!h)lv=z.k==='soon'?'top':'ok';
 var o=A.by[f.id]={lv:lv,h:h,z:z,n:A.n,per:A.per,cls:lv==='do'?'exp':lv==='ok'?'':'cam',t:'',s:up?z.t:'Mức nạp đang đặt là đủ, nhưng có kỳ không còn tiền để nạp hoặc phải lấy bớt từ quỹ'};if(lv==='ok'&&!up)return A.by[f.id]=null;
 if(!h){o.t=lv==='top'?'Dự báo đủ tiền dư để nạp':'Dự báo đủ tiền dư, không nạp thêm vẫn kịp';return o;}
 var bn=A.F.pts.slice(0,h.k+1).reduce(function(t,r){return t+r.bonus;},0),nm=esc(h.it.n)+' '+(h.d?h.d<=addDays(todayStr(),180)?fmtDM(h.d):fmtD(h.d):fmtMY(h.r.date)),x=upTr(h.lack);
 o.t=h.it.w?(lv==='do'?'Dự báo chưa đủ tiền cho '+nm+', phải hoãn':lv==='bonus'?'Chỉ đủ nhờ thưởng dự kiến '+mil(bn)+'. Không có thưởng thì '+nm+' phải hoãn':'Chỉ đủ khi giữ đúng ngân sách. Chi như các kỳ gần đây mà không có thưởng thì '+nm+' phải hoãn')+', thiếu '+x:
  lv==='do'?'Dự báo thiếu '+x+' cho '+nm+(bn>0?', dù đã tính thưởng '+mil(bn):''):lv==='bonus'?'Chỉ đủ nhờ thưởng dự kiến '+mil(bn)+'. Không có thưởng thì thiếu '+x+' cho '+nm:'Chỉ đủ khi giữ đúng ngân sách. Chi như các kỳ gần đây'+(bn>0?' mà không có thưởng':'')+' thì thiếu '+x+' cho '+nm;
 return o;
}
/* Cách gỡ khi thiếu (chỉ tính ở màn quỹ vì phải chạy thử nhiều lần): giảm số tiền hoặc lùi ngày bao nhiêu thì đủ, và mức nạp cần thì nạp nổi mấy kỳ */
function fundFix(f,a){
 var h=a.h,out=[],base=a.lv==='do'?{}:a.lv==='bonus'?{noBonus:1}:{noBonus:1,real:1},c=h.it.id?fcSettings().bigs.filter(function(x){return x.id===h.it.id;})[0]:null,n=Math.max(a.n,h.k+14),run=function(o){return forecast(Object.assign({n:n},base,o));},ok=function(set){return fundHole(run({big:{id:c.id,set:set}}),f,n,c.id);};
 if(a.z.k==='per'){var x=a.z.x,D=run({n:a.n,per:a.per}),y=a.z.o.atK,g=D.rows.slice(0,y).filter(function(r){return r.sinks.some(function(s){return s.id===f.id&&s.dep>=x*0.99;});}).length;if(y>1&&g<y)out.push('Mức nạp '+grp(x)+(g?' chỉ nạp nổi '+g+' trong '+y+' kỳ tới.':' thì cả '+y+' kỳ tới đều chưa nạp nổi.'));}
 if(c&&!(h.d&&h.d<=todayStr())){var X=c.amount,l=h.lack,i,s='',d0=c.date||clampDay(Number(c.ym.slice(0,4)),Number(c.ym.slice(5,7)),budget().payDay);
  for(i=0;i<5&&l>=1e5;i++){X=Math.floor((X-l/h.r.gr)/1e5)*1e5;if(!(X>=c.amount*0.2)){X=0;break;}var q=ok({amount:X});l=q?q.lack:0;}if(X>0&&l<1e5)s='giảm còn khoảng '+mil(X);
  for(i=1;i<=12&&!(c.every===1&&i>=12);i++){var d=addMonths(d0,i),st={ym:c.date?bigYm(d):d.slice(0,7)};if(c.date)st.date=d;if(!ok(st)){s+=(s?' hoặc ':'')+'lùi tới '+(c.date?fmtD(d):'kỳ lương '+fmtMY(d));break;}}
  out.push(s?'Muốn '+(a.lv==='do'?'đủ tiền':'chắc chắn đủ')+' thì '+s+'.':'Giảm bớt hay lùi trong 12 tháng tới vẫn chưa đủ.');}
 return out.join(' ');
}
/* Trang chủ chỉ hiện quỹ có việc phải làm: quỹ đang âm, và quỹ cần nạp thêm mà dự báo thấy chưa chắc đủ tiền hoặc phải nạp ngay */
function fundGapList(){var l=S.funds.filter(function(f){return !f.archived||fundBalance(f)<0;}).sort(function(a,b){return (a.sortOrder||0)-(b.sortOrder||0);}).map(function(f){var s=fundState(f);return {f:f,s:s,a:fundAdvice(f,s)};}).filter(function(x){return x.s.k==='neg'||(!x.f.archived&&(x.a?x.a.lv!=='ok':x.s.k==='soon'||x.s.k==='per'));});
 l.forEach(function(x){x.c=x.a?x.a.cls:x.s.cls;});return l.filter(function(x){return x.c==='exp';}).concat(l.filter(function(x){return x.c!=='exp';}));}
/* 2.29.1: ẩn quỹ đã xem. fundSeen = {cy: ngày đầu kỳ lương lúc bấm, m: {mã quỹ: {v: 3 đỏ, 2 cam vì có thể thiếu, 1 cam nhưng dự báo đủ; k: khoản đang thiếu; x: số thiếu}}}.
   Hiện lại khi sang kỳ lương mới, mức v tăng, thiếu cho khoản khác, hoặc thiếu nhiều hơn lúc xem từ 20% và ít nhất 1 tr */
function fundGapMark(x){var h=x.a&&x.a.h;return {v:x.c==='exp'?3:h?2:1,k:h?h.it.n:x.s.k==='neg'?'':x.s.e?x.s.e.n:'',x:Math.round(h?h.lack:x.s.x||0)};}
function fundSeenMap(){var o=S.settings.fundSeen;return o&&o.cy===cycleAt().from&&o.m?o.m:{};}
function fundGapSeen(x,m){var o=m[x.f.id],n;if(!o)return false;n=fundGapMark(x);return n.v<o.v?n.v===1||n.k===o.k:n.v===o.v&&n.k===o.k&&n.x-o.x<Math.max(1e6,o.x*0.2);}
function fundGapVis(){var m=fundSeenMap();return fundGapList().filter(function(x){return !fundGapSeen(x,m);});}
/* 2.16: nợ thẻ quá hạn (đang bị tính lãi). Còn phần này thì chưa nạp quỹ khẩn cấp; nợ thẻ chưa tới hạn thì vẫn nạp được. */
function hotCard(){var s=0;cards(true).forEach(function(a){var d=cardDebtNow(a);if(!(d>0)||!cardReady(a))return;var st=cardStatus(a);if(!st.none&&st.daysLeft<0)s+=Math.min(st.left,d);});return s;}
function payPhase(){return hotCard()>0?'payoff':'build';}
/* Còn nạp quỹ được bao nhiêu hôm nay. soft: đúng số "Còn dư" ở Kế hoạch trả nợ (chừa đủ chi tiêu tới ngày lương, trả vay, trả thẻ), null khi chưa khai lương; hard: tiền thật chưa nằm trong quỹ nào */
function fundRoom(){var m=metrics(),r={hard:Math.max(0,Math.round(m.liquid-m.funds)),soft:null,raw:0,payday:''};
 if(budget().salary>0){var P=cardPlan(),o=cardSetAside(P);r.raw=o.max;r.soft=Math.max(0,Math.min(r.hard,o.max));r.payday=P.payday;}return r;}
/* Tiền trong quỹ tăng thêm bao nhiêu khi nạp x (phần bù cho quỹ đang âm là tiền đã chi, không tính) */
function fundUp(f,x){var b=fundBalance(f);return Math.max(0,b+x)-Math.max(0,b);}
/* Các khoản cần chi từ quỹ (Khoản định kỳ, Khoản chi lớn gắn quỹ). per: mức nạp nhỏ nhất mỗi kỳ lương để khoản nào cũng đủ tiền đúng ngày, không trông vào thưởng chưa nhận; now: phần phải nạp ngay vì tới hạn trước kỳ lương kế; extra: phần thừa nếu từ nay không nạp nữa mà vẫn đủ cho mọi khoản 12 tháng tới (khoản xa hơn: tính lần kế tiếp) */
function fundNeeds(f){return withHz(PENDING,function(){return fundNeedsIn(f);});} /* khoản định kỳ ghi trước ngày đã khép lại, nên quỹ cũng phải trừ khoản đó */
function fundNeedsIn(f){
 if(!f||f.kind!=='sinking'||f.archived)return null;var td=todayStr(),cy=cycleAt(td),st0=fcStart(cy),pd=budget().payDay;
 var rs=fundRecs(f).filter(function(r){return !r.paused&&r.amount>0;}),bg=fcSettings().bigs.filter(function(c){return c.fundId===f.id;});if(!rs.length&&!bg.length)return null;
 var h12=addMonths(td,12),hz=h12,lt=liveTx(),used=recUsed(),lo=addDays(td,-35);if(S.settings.v2start&&S.settings.v2start>lo)lo=S.settings.v2start;
 var ooc={},occR=function(r,to){return recOccs(r,lo,to).filter(function(o){var k=r.id+'|'+o;return k in ooc?ooc[k]:ooc[k]=recOpen(r,o,lt,used);});}; /* mỗi kỳ chỉ hỏi một lần, như openOcc ở Dự báo */
 var occB=function(c,to){var o=[],y=Number(c.ym.slice(0,4)),m=Number(c.ym.slice(5,7));for(var i=0;i<200;i++){var d=c.date?bigShift(c.date,y-Number(c.ym.slice(0,4))):clampDay(y,m,pd);if(d>to)break;if(d<(c.date?td:st0)){if(!i)o.push(td);}else o.push(d);if(!c.every)break;y+=c.every;}return o;};
 var src=rs.map(function(r){return {n:r.name,a:r.amount,f:function(to){return occR(r,to);},mx:recMonths(r)+1};}).concat(bg.map(function(c){return {n:c.name,a:c.amount,fx:c.flex,f:function(to){return occB(c,to);},mx:480};}));
 var tot=0,near=0,far=[];src.forEach(function(x){var l=x.f(h12);near+=l.length*x.a;if(!l.length){var z=x.f(addMonths(td,x.mx)).slice(0,1);if(z.length&&z[0]>hz)hz=z[0];if(z.length)far.push({n:x.n,d:z[0],a:x.a});l=z;}tot+=l.length*x.a;});
 var ev=[];src.forEach(function(x){x.f(hz).forEach(function(d){ev.push({d:d<td?td:d,n:x.n,a:x.a,fx:x.fx});});});ev.sort(function(a,b){return a.d<b.d?-1:a.d>b.d?1:0;});if(!ev.length)return null;
 var ps=[],p=addDays(cy.to,1);while(p<=hz&&ps.length<600){if(p>=td)ps.push(p);p=payOnOrAfter(addDays(p,15));}
 var bal=Math.max(0,fundBalance(f)),u=fundUnk(f),o={per:0,now:0,nowAt:null,extra:0,u:u,uk:u?ps.filter(function(d){return d<=h12;}).length:0,next:null,tot:tot,bal:bal,n:ev.length,at:null,atK:0,far:far,near:near,steps:[],first:ev[0],ev:ev,ps:ps};
 var run=function(b0,fn){var c=0,k=0;ev.forEach(function(e){c+=e.a;while(k<ps.length&&ps[k]<=e.d)k++;if(c+u*k>b0)fn(c+u*k-b0,k,e);});};
 run(bal,function(x,k,e){if(!k&&x>o.now){o.now=x;o.nowAt=e;}});
 run(bal+o.now,function(x,k,e){if(!k)return;var v=Math.ceil(x/k/1000)*1000,z=o.steps[o.steps.length-1];if(z&&z.e.d===e.d)o.steps.pop();o.steps.push({e:e,x:x,k:k,v:v});if(v>o.per){o.per=v;o.at=e;o.atK=k;}});
 /* 2.44: chỗ cần giữ lại là mức cao nhất ở mọi mốc, kể cả các lần sau của khoản gần tới hạn trước khoản xa: rút đúng phần thừa thì vẫn không phải nạp */
 o.keep=tot+u*o.uk;run(-1,function(x,k,e){if(x-1>o.keep){o.keep=x-1;o.keepAt=e;}});if(!o.per&&!o.now)o.extra=Math.max(0,bal-o.keep);
 /* 2.34: mức nạp đều sau mốc đang tính (quỹ về 0 rồi góp lại từ đầu cho 12 tháng sau, khoản xa hơn tính lần kế tiếp). Mức o.per cao hơn hẳn mức này là do còn ít kỳ lương: đó là số phải gom cho riêng đợt đó (o.two) */
 var d0=o.at?o.at.d:td,z12=addMonths(d0,12),e2=[],p2=[],q=payOnOrAfter(d0,true);src.forEach(function(x){var l=x.f(z12).filter(function(d){return d>d0;});if(!l.length)l=x.f(addMonths(d0,x.mx+12)).filter(function(d){return d>d0;}).slice(0,1);l.forEach(function(d){e2.push({d:d,n:x.n,a:x.a});});});e2.sort(function(a,b){return a.d<b.d?-1:a.d>b.d?1:0;});
 if(e2.length){while(q<=e2[e2.length-1].d&&p2.length<600){p2.push(q);q=payOnOrAfter(addDays(q,15));}var c2=0,k2=0;e2.forEach(function(e){c2+=e.a;while(k2<p2.length&&p2[k2]<=e.d)k2++;var k=Math.max(1,k2),v=Math.ceil((c2+u*k)/k/1000)*1000;if(!o.next||v>o.next.per)o.next={per:v,x:c2+u*k,k:k,at:e,ev:e2,ps:p2};});}
 else if(u)o.next={per:u,x:u,k:1,at:null,ev:[],ps:[]};
 o.two=!!(o.at&&o.per-(o.next?o.next.per:0)>=1e5);return o;
}
/* 2.34: phần ước tính mỗi kỳ lương cho khoản chưa biết trước (đám cưới, thăm hỏi). Coi như mỗi kỳ chi đúng số này từ quỹ; kỳ nào không dùng thì tiền nằm lại trong quỹ, không lập sổ riêng */
function fundUnk(f){return f&&f.kind==='sinking'&&f.unk>0?f.unk:0;}
/* Nhiều khoản cùng phải gom tới ngày của L thì không gọi tên riêng một khoản */
function fundTo(o,L){return o.ev.filter(function(e){return e.d<=L.d;}).length>1?'các khoản tới '+fmtDM(L.d):esc(L.n)+' '+fmtDM(L.d);}
/* Mức nạp đều nên đặt: phần gom riêng cho đợt gần thì nạp một lần, không đặt thành mức mỗi kỳ */
function fundEven(o){return o.two?(o.next?o.next.per:0):o.per;}
/* Số còn phải nạp ngay để kịp các khoản tới ngày to, coi như mỗi kỳ lương vẫn nạp per. flex: tính cả khoản hoãn được */
function fundCatch(o,bal,per,to,flex){var c=0,k=0,m=0;o.ev.forEach(function(e){while(k<o.ps.length&&o.ps[k]<=e.d)k++;if(e.d>to||(e.fx&&!flex))return;c+=e.a;m=Math.max(m,c+(o.u||0)*k-bal-per*k);});return m;}
/* Khoản chi lớn: dời ngày sang n năm sau, tháng của kỳ lương chứa ngày đó, lần kế tiếp */
function bigShift(d,n){return n?clampDay(Number(d.slice(0,4))+n,Number(d.slice(5,7)),Number(d.slice(8,10))):d;}
function bigYm(d){var y=Number(d.slice(0,4)),m=Number(d.slice(5,7));if(clampDay(y,m,budget().payDay)>d){m--;if(!m){m=12;y--;}}return y+'-'+pad(m);}
function bigNext(c){if(!c.every)return null;var st=fcStart(cycleAt()),td=todayStr(),y0=Number(c.ym.slice(0,4)),n=0,q;do{n+=c.every;q={ym:(y0+n)+c.ym.slice(4),date:c.date?bigShift(c.date,n):''};if(q.date)q.ym=bigYm(q.date);}while(c.date?q.date<=td:clampDay(Number(q.ym.slice(0,4)),Number(q.ym.slice(5,7)),budget().payDay)<st);return q;}
/* Quỹ nạp đều mỗi kỳ lương, ngoài các mức ngân sách */
function sinkPlans(){return liveFunds().filter(function(f){return f.kind==='sinking'&&f.perCycle>0;});}
function sinkPerCycle(){var s=0;liveFunds().forEach(function(f){if(f.kind==='sinking'&&f.perCycle>0)s+=f.perCycle;});return s;}
function fundRecs(f){return recList().filter(function(r){return r.kind==='expense'&&r.fundId===f.id;});}
function emergencyFund(){return liveFunds().filter(function(f){return f.kind==='emergency';})[0]||null;}

/* ---------- Tài sản ròng, tiền khả dụng ---------- */
function metrics(){
 var bal=balances();var o={liquid:0,card:0,funds:0,net:0,recv:0,loans:0,assets:0};
 S.accounts.forEach(function(a){var b=bal[a.id]||0;if(a.archived&&!b)return;
  if(LIQUID[a.type])o.liquid+=b;
  if(a.type==='credit'&&b<0)o.card+=-b;
  if(a.type==='loan')o.loans+=-b;
  if(a.type==='asset')o.assets+=b;
  if(a.type==='receivable')o.recv+=b;else o.net+=b;});
 var ds=debtSummary();o.net-=ds.pay;o.recv+=ds.recv;o.personPay=ds.pay;
 S.funds.forEach(function(f){var v=fundBalance(f);if(v>0)o.funds+=v;}); /* kể cả quỹ đã ẩn còn tiền */
 o.available=o.liquid-o.card-o.funds;
 return o;
}

/* ---------- Khoản vay ---------- */
function loans(){return S.accounts.filter(function(a){return a.type==='loan'&&!a.archived;});}
function loanInfo(a){
 var L=a.loan||{};var bal=Math.max(0,-(balances()[a.id]||0));var r=(L.rate||0)/1200;
 var interest=Math.round(bal*r);var principal=L.monthly>0?Math.max(0,Math.min(bal,L.monthly-interest)):0;
 var next=L.payDay?payDayIn(todayStr(),L.payDay):'';if(next&&next<todayStr())next=payDayIn(addMonths(clampDay(parseYMD(todayStr()).getFullYear(),parseYMD(todayStr()).getMonth()+1,1),1),L.payDay);
 /* kỳ này đã ghi trả gốc (trong 25 ngày trước hạn) thì kỳ tới là tháng sau */
 if(next){var nx=next;if(liveTx().some(function(t){return t.type==='transfer'&&t.toAccountId===a.id&&t.date>addDays(nx,-25)&&t.date<=nx;}))next=payDayIn(addMonths(clampDay(parseYMD(nx).getFullYear(),parseYMD(nx).getMonth()+1,1),1),L.payDay);}
 if(L.payDay&&L.monthly>0){if(!(bal>0))next='';else{var unp=loanInstallments(a).filter(function(o){return !o.paid;});if(unp.length)next=unp[0].date;}}
 var months=null;if(bal>0&&L.monthly>0){if(r>0){var x=1-bal*r/L.monthly;months=x>0?Math.ceil(-Math.log(x)/Math.log(1+r)):null;}else months=Math.ceil(bal/L.monthly);}
 var payoff=(months&&next)?addMonths(next,months-1):'';
 var maturity=(validYMD(L.startDate||'')&&L.termMonths>0)?addMonths(L.startDate,L.termMonths):'';
 return {bal:bal,interest:interest,principal:principal,next:next,months:months,payoff:payoff,maturity:maturity,rate:L.rate||0,monthly:L.monthly||0};
}

/* ---------- Trang chủ ---------- */
/* 2.18: số linh hoạt còn được tiêu theo tiền thật. Khi payGap báo thiếu, phần phải bớt (ngân sách còn lại trừ mức chi tối đa) lấy hết từ Linh hoạt trước, còn dư mới tới Thiết yếu. Ngân sách giữ nguyên.
   Làm tròn lên trăm nghìn để khớp số ở khung cảnh báo. Đã vượt ngân sách thì vẫn hiện số vượt. more: phần Thiết yếu cũng phải bớt, không quá phần Thiết yếu còn lại (2.45); all: phải bớt hết phần đó */
function flexReal(st,g){
 g=g||payGap();var bl=st.flexLeft,cut=g&&g.lv?Math.min(g.plan,Math.ceil((g.plan-g.max)/1e5)*1e5):0,r={left:bl,cut:Math.max(0,cut),bud:bl,more:0,why:'',no:''};
 if(r.cut>0){r.left=bl<0?bl:Math.max(0,bl-r.cut);var nl=Math.max(0,st.cap.need-st.need),mr=Math.min(g.plan-g.max-Math.max(0,bl),nl-g.max); /* plan có khi giữ Thiết yếu nhiều hơn phần ngân sách còn lại (spendReserve): phần giữ thêm đó không phải thứ để bớt */
  r.more=mr>=1e5?mr:0; /* không làm tròn lên: làm tròn thì vượt giới hạn */ r.all=r.more>0&&r.more>=nl;r.needLeft=nl;r.why=g.cash?'thiếu tiền':g.lv===1?'kỳ sau không đủ trả thẻ':'không đủ tiền trả nợ';}
 if(g&&g.no){var z=flexReal(st,g.no),h=g.no,miss=h.cash?h.later:h.short;r.noLeft=z.left;r.no='Đã tính '+bonusText(g.bonus)+' dự kiến nhận '+fmtDM(g.bonus[0].d)+'. Nếu không có thưởng, '+(h.cash&&(!g.cash||h.short-g.short>=1e5)?'hết tiền trước ngày lương, thiếu '+upTr(h.short)+(miss>=1e5?'; kỳ sau thiếu thêm '+upTr(miss)+' tiền thẻ':''):h.lv===2&&!h.cash?'không đủ tiền trả nợ, thiếu '+upTr(miss):miss>=1e5?'kỳ sau thiếu '+upTr(miss)+' tiền thẻ':'thiếu thêm một ít')+(z.left<r.left?(z.left>0?', nên chỉ tiêu tới '+dnTr(z.left):', nên tạm dừng các khoản linh hoạt'):'')+(z.more-r.more>=1e5?(z.left<r.left?' và':', nên')+(z.all?' chỉ chi khoản thiết yếu thật cần':' bớt '+mil(z.more)+' Thiết yếu'):'')+'.';}
 return r;
}
/* Mỗi ngày còn được chi bao nhiêu, làm tròn xuống. Trang chủ và Lịch chi tiêu dùng chung để luôn khớp số */
function perDay(left,pi){var day=left/pi.left,u=day>=100000?10000:1000;return Math.max(0,Math.floor(day/u)*u);}
/* 2.40: nhịp chi của một mục trong kỳ đang chạy, so với chia đều theo ngày.
   Thiết yếu: khoản từ 15% mức của kỳ trở lên (học phí, bảo hiểm) coi là khoản lớn trả một lần, để riêng ra rồi mới so.
   day: mức mỗi ngày từ hôm nay tới cuối kỳ; Linh hoạt lấy đúng số ở Trang chủ (theo tiền thật) */
function dayPace(k,o,st,pi,q){var cap=st.cap[k],tot=st[k],big=0,n=0;
 if(k==='need'&&cap>0)Object.keys(o.by).reduce(function(a,d){return a.concat(o.by[d]);},o.out).forEach(function(t){if(t.amount>=cap*.15){big+=t.amount;n++;}});
 var base=Math.max(0,cap-big),diff=tot-big-base*pi.p,left=k==='flex'?q.left:cap-tot>0?Math.max(0,cap-tot-q.more):cap-tot;
 return {cap:cap,tot:tot,big:big,at:cap>0?Math.min(1,(big+base*pi.p)/cap):0,bigN:n,diff:diff,left:left,day:left>0?(pi.left===1?left:perDay(left,pi)):0,cut:cap-tot>0?(k==='flex'?Math.min(q.cut,q.bud):Math.min(q.more,cap-tot)):0,why:q.why,near:Math.abs(diff)<Math.max(1e5,base*.03),lv:alertLevel(k==='need'?'TY':'flex',tot,cap,pi,true)};}
/* 2.32: lịch chi tiêu của một kỳ lương, mở từ "Ngày 6/34" ở Trang chủ. Cùng cách tính với budgetStatus nên tổng khớp số Đã chi:
   khoản ghi "tính vào kỳ khác" thì theo kỳ áp dụng; ngày nằm ngoài kỳ thì để riêng (out). k: flex linh hoạt, need thiết yếu */
function dayCal(cy,k){var o={by:{},sum:{},out:[],outSum:0,tot:0,max:0},bd=bDater();
 liveTx().forEach(function(t){if(t.type!=='expense'||t.fundId)return;var d=bd(t),n=txNeed(t);
  if((n==='TY'?'need':n==='NO'?'':'flex')!==k||d<cy.from||d>cy.to)return;o.tot+=t.amount;if(t.date<cy.from||t.date>cy.to){o.out.push(t);o.outSum+=t.amount;return;}
  (o.by[t.date]=o.by[t.date]||[]).push(t);o.sum[t.date]=(o.sum[t.date]||0)+t.amount;});
 Object.keys(o.sum).forEach(function(d){o.max=Math.max(o.max,o.sum[d]);});return o;}
/* 5 mức đậm nhạt theo căn bậc hai, để một ngày chi rất lớn không làm các ngày khác nhạt hết. Mỗi tông màu so trong mục của nó */
function dayLv(v,max){return v>0&&max>0?Math.min(5,Math.max(1,Math.ceil(Math.sqrt(v/max)*5-1e-9))):0;}
function dayShort(v){return v>=999500?(v>=9.95e6?String(Math.round(v/1e6)):(v/1e6).toFixed(1).replace('.',',').replace(',0',''))+'tr':v>=1000?Math.round(v/1000)+'k':String(Math.round(v));}
function dcTr(v){return v>=999500?(v/1e6).toFixed(1).replace('.',',').replace(',0','')+' triệu':Math.round(v/1000)+' nghìn';}
/* 2.16: từ nay tới ngày lương có đủ tiền không, cùng số với Kế hoạch trả nợ. lv 2: hết tiền trước ngày lương hoặc không trả nổi nợ dù chưa chi gì; 1: đủ tới ngày lương nhờ quẹt thẻ nhưng lương các kỳ sau không trả hết thẻ; 0: đủ. max: chi tối đa từ nay tới ngày lương để khỏi thiếu */
/* Từ nay tới ngày lương chi tối đa bao nhiêu để không hụt. fl: phần thường quẹt thẻ; bớt chi thì tiền mặt chỉ bớt theo tỷ lệ phần trả bằng tiền mặt */
function spendCap(P,pre,net,fl){var s=P.spendRes,c=s-fl;return Math.max(0,Math.round(Math.min(s+net,pre>=0?s:c>0?s*Math.max(0,c+pre)/c:0)));}
/* 2.22: tính cả thưởng đã khai ở Dự báo. g.bonus: thưởng đang trông vào; g.no: kết quả nếu không có thưởng (chỉ có khi thưởng làm đổi kết quả) */
function payGap(){
 if(!(budget().salary>0))return null;var P=cardPlan(),calc=function(o){
  var pre=o.split?o.pre:o.max+o.later,net=o.split?o.net:o.max,g={lv:0,pay:P.payday,plan:P.spendRes,max:spendCap(P,pre,net,o.split?o.fl:0),short:0,rest:0},c0=Math.max(0,P.spendRes-(o.split?o.fl:0));g.rest=Math.max(0,-(net+P.spendRes),-(pre+c0)); /* 2.45: rest là phần vẫn thiếu dù từ nay không chi gì */
  if(pre<=-1e5||(net<=-1e5&&g.max<1e5)){g.lv=2;g.cash=pre<=-1e5;g.short=g.cash?-pre:-net;g.later=g.cash?Math.max(0,pre-net):0;g.fl=o.split;}else if(net<=-1e5){g.lv=1;g.short=-net;}return g;};
 var g0=calc(cardSetAside(P));if(!g0.lv)return g0;var o=cardSetAside(P,1);if(!o.bonus.length)return g0;
 var g=calc(o);if(g.lv===g0.lv&&Math.abs(g.short-g0.short)<1e5&&Math.abs(g.max-g0.max)<1e5&&Math.abs((g.later||0)-(g0.later||0))<1e5)return g0;
 g.no=g0;g.bonus=o.bonus;return g;
}
/* "thưởng Tết 30 tr" */
function bonusText(l){return l.map(function(x){return x.n+' '+mil(x.amt);}).join(' và ');}
/* Bỏ phần trong ngoặc ở tên hạng mục */
function noParen(t){var f=String(t||'').trim();return f.replace(/\s*\(.*?\)\s*/g,' ').trim()||f;}
function quickShort(t){var f=String(t||'').trim();var x=noParen(f).split(/[,;]/)[0].trim();return x||f;}
/* Hạng mục hay ghi: số lần ghi chi trong 60 ngày tới hết hôm qua (không tính lịch sử nhập) */
function quickAuto(){
 var td=todayStr();
 var from=addDays(td,-60);var by={};
 grpTx(liveTx()).forEach(function(t){if(t.type!=='expense'||t.hist||t.linkedId||!t.categoryId||t.date<from||t.date>=td)return;var c=catById(t.categoryId);if(!c||c.archived||!c.parentId)return;var pc=catById(c.parentId);if(pc&&pc.archived)return;
  var o=by[t.categoryId]||(by[t.categoryId]={id:t.categoryId,n:0,last:'',acc:{},amt:{}});o.n++;if(t.date>o.last)o.last=t.date;o.acc[t.accountId]=(o.acc[t.accountId]||0)+1;o.amt[t.amount]=(o.amt[t.amount]||0)+1;});
 var list=Object.keys(by).map(function(k){return by[k];}).sort(function(a,b){return b.n-a.n||(a.last<b.last?1:a.last>b.last?-1:0)||(a.id<b.id?-1:1);}).map(function(o){
  var acc=Object.keys(o.acc).filter(function(id){var a=accById(id);return a&&!a.archived&&a.type!=='loan'&&a.type!=='asset'&&a.type!=='receivable';}).sort(function(a,b){return o.acc[b]-o.acc[a];})[0]||null;
  var ta=Object.keys(o.amt).sort(function(a,b){return o.amt[b]-o.amt[a];})[0];var amt=(o.n>=3&&o.amt[ta]/o.n>=0.7)?Number(ta):0;
  var c=catById(o.id);return {id:'auto:'+o.id,auto:true,icon:catIcon(o.id),label:c.name,categoryId:o.id,accountId:acc,amount:amt,n:o.n};});
 return list;
}
function catLive(id){var c=catById(id);if(!c||c.archived)return false;var p=c.parentId?catById(c.parentId):null;return !(p&&p.archived);}
var QUICK_MAX=6; /* 2.49.1: số nút ghi nhanh tối đa (trước là 10) */
function livePins(){return (S.settings.quick||[]).filter(function(x){return x.categoryId&&catLive(x.categoryId);});}
/* Gợi ý để ghim: khoản hay ghi trong 60 ngày, thiếu dữ liệu thì thêm mục mặc định */
function quickSuggest(){
 var l=quickAuto(),used={};l.forEach(function(x){used[x.categoryId]=1;});
 if(l.length<10)DEFAULT_QUICK.forEach(function(d){var c=catByName('expense',d[2]);if(c&&catLive(c.id)&&!used[c.id]){used[c.id]=1;l.push({id:'auto:'+c.id,auto:true,icon:d[0],label:d[1],categoryId:c.id,accountId:null,amount:0,n:0});}});
 return l;
}
/* Hàng nút ghim trong màn ghi khoản chi mới */
/* 2.37: m hạng mục ghi nhiều nhất trong 90 ngày tới hết hôm qua, tính cả lịch sử nhập, bỏ mục đã ghim. Xếp theo thứ tự hạng mục để ô đỡ đổi chỗ */
function entryTop(m){var td=todayStr(),lo=addDays(td,-90),n={},pin={};livePins().forEach(function(x){pin[x.categoryId]=1;});
 grpTx(liveTx()).forEach(function(t){if(t.type!=='expense'||t.linkedId||!t.categoryId||t.date<lo||t.date>=td)return;var c=catById(t.categoryId);if(c&&!c.v2&&c.mapTo)c=catById(c.mapTo)||c;if(!c||!c.parentId||pin[c.id]||!catLive(c.id))return;n[c.id]=(n[c.id]||0)+1;});
 var o={};S.categories.forEach(function(c,i){o[c.id]=i;});
 return Object.keys(n).sort(function(a,b){return n[b]-n[a]||o[a]-o[b];}).slice(0,m).sort(function(a,b){return o[a]-o[b];}).map(function(id){return {id:'auto:'+id,icon:catIcon(id),categoryId:id};});}
/* 2.50: emoji có sẵn để chạm chọn cho hạng mục, nút ghi nhanh. Mỗi dòng: emoji, các từ khóa có dấu (cách nhau dấu phẩy) để gợi ý theo tên */
var EMOJIS=[
 ['Ăn uống',[['🍜','ăn uống,ăn ngoài,phở,bún,mì,ăn sáng'],['🍚','cơm,ăn uống,ăn tối'],['🍱','ăn trưa,cơm hộp,ăn uống thông thường'],['🛒','đi chợ,siêu thị,tạp hóa'],['🧺','đi chợ'],['🥬','rau,đi chợ,thực phẩm'],['🥩','thịt,thực phẩm'],['🐟','hải sản,mua cá'],['🍎','trái cây,hoa quả'],['🍞','bánh mì,ăn sáng'],['🍰','bánh,bánh ngọt,sinh nhật'],['🍕','pizza,đồ ăn nhanh'],['🍲','lẩu,ăn tối'],['☕','cà phê,cafe'],['🧋','trà sữa,ăn vặt,đồ uống'],['🍦','kem,ăn vặt'],['🍺','bia,nhậu'],['🍻','nhậu,ăn chơi nhóm,bia,tiếp khách'],['🍷','rượu,tiếp khách']]],
 ['Nhà ở',[['🏠','nhà,nhà ở,tiền nhà,thuê nhà'],['🏢','chung cư,phí quản lý,văn phòng'],['💡','điện,tiền điện'],['💧','nước,tiền nước'],['📶','internet,wifi,mạng'],['🔥','gas,ga'],['🔧','sửa chữa,sửa nhà,bảo dưỡng'],['🛋️','đồ gia dụng,nội thất,nâng cấp nhà'],['🧹','dọn nhà,vệ sinh,người giúp việc'],['🧴','đồ dùng,mỹ phẩm'],['🪴','cây cảnh,cây'],['🔑','thuê nhà,đặt cọc']]],
 ['Đi lại',[['🚗','ô tô,đi lại,xe'],['🛵','xe máy,giao hàng,ship'],['⛽','xăng,xăng xe'],['🅿️','gửi xe,đỗ xe'],['🚕','taxi,xe công nghệ,grab'],['🚌','xe buýt,xe khách'],['🚆','tàu,tàu hỏa'],['🚲','xe đạp'],['🧰','bảo dưỡng,sửa xe,sửa chữa'],['🛣️','cầu đường,phí đường bộ']]],
 ['Con cái, gia đình',[['👶','con,con cái,em bé'],['🧒','con,con cái'],['🍼','sữa,bỉm,tã'],['🧸','đồ chơi'],['🎠','vui chơi,khu vui chơi'],['🎒','học phí,đi học'],['🏫','học phí,trường'],['🎨','năng khiếu,học vẽ'],['👨‍👩‍👧','gia đình'],['👩','vợ'],['👨','chồng'],['👵','bố mẹ,ông bà'],['🐶','thú cưng,chó'],['🐱','thú cưng,mèo']]],
 ['Sức khỏe',[['💊','thuốc,sức khỏe'],['🏥','khám bệnh,khám chữa bệnh,bệnh viện'],['🩺','khám bệnh,khám chữa bệnh'],['🦷','răng,nha khoa'],['👓','kính,mắt'],['🛡️','bảo hiểm'],['🏋️','gym,thể thao,tập'],['⚽','bóng đá,thể thao'],['🏸','cầu lông,thể thao'],['🏊','bơi']]],
 ['Mua sắm',[['🛍️','mua sắm,shopee,tiktok'],['👕','quần áo'],['👗','váy,quần áo'],['👟','giày,giày dép'],['👜','túi,túi xách'],['💄','mỹ phẩm,son'],['💇','cắt tóc,làm tóc'],['💅','chăm sóc cá nhân,làm móng'],['💍','trang sức,cưới'],['📱','điện thoại,đồ công nghệ,ứng dụng'],['💻','laptop,máy tính,đồ công nghệ'],['📦','giao hàng,ship,đơn hàng']]],
 ['Giải trí, quà tặng',[['🎉','giải trí,ăn chơi nhóm,tiệc'],['🎮','game'],['🎬','phim,xem phim'],['🎵','nhạc'],['🎤','karaoke'],['📺','gói đăng ký giải trí,truyền hình,netflix'],['✈️','du lịch,máy bay'],['🏖️','du lịch,biển'],['🏨','khách sạn'],['📷','chụp ảnh,remini,capcut'],['🎁','quà,quà tặng,quan hệ'],['🎂','sinh nhật'],['🧧','lì xì,hiếu hỉ,tết'],['💐','hoa,hiếu hỉ,đám cưới'],['❤️','từ thiện,ủng hộ'],['🙏','công đức,lễ chùa,giỗ']]],
 ['Công việc, tiền bạc',[['💼','công việc,lương'],['📚','sách,học tập,học thêm'],['🎓','khóa học,học bổng,học phí'],['🤖','gói ai,phần mềm'],['🖨️','in ấn,văn phòng phẩm'],['🤝','tiếp khách,đối tác'],['💵','lương,tiền mặt,phụ cấp'],['💰','thưởng,thu nhập,thu khác'],['💳','thẻ,phí phạt thẻ,hoàn tiền thẻ'],['🏦','ngân hàng,lãi vay,chi phí tài chính'],['🐷','tiết kiệm,lãi tiết kiệm'],['📈','đầu tư,chứng khoán'],['🪙','vàng'],['🧾','hóa đơn,thuế,phí'],['🔁','định kỳ,chuyển tiền'],['📌','khác,việc khác'],['❓','chưa phân loại']]]
];
/* Gợi ý n emoji theo các tên (tên đứng trước, chữ đứng trước trong tên được ưu tiên). Có dấu thì so có dấu (gà khác ga); tên gõ không dấu thì so không dấu */
function emojiFor(names,n){
 var sc={},all=[],hit=[];
 EMOJIS.forEach(function(g){g[1].forEach(function(e){all.push(e[0]);sc[e[0]]=0;});});
 names.forEach(function(nm,i){
  var s=String(nm||'').normalize('NFC').toLowerCase(),plain=stripVN(s)===s.trim(),t=' '+s.replace(/[^a-z0-9\u00c0-\u1ef9]+/g,' ').trim()+' ';
  if(t==='  ')return;
  var m=[];EMOJIS.forEach(function(g){g[1].forEach(function(e){e[1].split(',').forEach(function(k){if(plain)k=stripVN(k);for(var j=t.indexOf(' '+k+' ');j>=0;j=t.indexOf(' '+k+' ',j+1))m.push([e[0],j,j+k.length]);});});});
  /* "điện" nằm trong "điện thoại", "tập" nằm trong "học tập" thì không tính */
  m.forEach(function(x){if(m.some(function(y){return y[1]<=x[1]&&y[2]>=x[2]&&y[2]-y[1]>x[2]-x[1];}))return;sc[x[0]]=Math.max(sc[x[0]],(i?1:1000)*(100-Math.min(x[1],90)));});
 });
 hit=all.filter(function(x){return sc[x];}).sort(function(a,b){return sc[b]-sc[a]||all.indexOf(a)-all.indexOf(b);});
 /* chưa đủ thì lấy thêm emoji cùng nhóm với cái khớp nhất, rồi tới mấy cái hay dùng */
 var more=[];EMOJIS.forEach(function(g){var l=g[1].map(function(e){return e[0];});if(hit.length&&l.indexOf(hit[0])>=0)more=l;});
 return hit.concat(more,['🍜','🛒','🏠','🚗','💊','🛍️','🎁']).filter(function(x,i,a){return a.indexOf(x)===i;}).slice(0,n);
}
/* 2.27: tên trên nút luôn lấy theo tên hạng mục hiện tại, đổi tên hạng mục thì nút đổi theo */
function pinName(x){var c=catById(x.categoryId);return c?quickShort(c.name):x.label;}
/* 2.10: ghim mục của trang Khác lên Tổng quan. Mỗi dòng: mã trang, biểu tượng, tên đầy đủ, tên ngắn */
var PIN_MAX=4;
var PINNABLE=[['budget','🧭','Ngân sách kỳ lương','Ngân sách'],['funds','🫙','Quỹ','Quỹ'],['net','📒','Tài sản và nợ','Tài sản, nợ'],['forecast','🔭','Dự báo dòng tiền','Dự báo'],['debtplan','🎯','Kế hoạch trả nợ','Trả nợ'],['events','🏷️','Sự kiện','Sự kiện'],['recurring','🗓️','Khoản định kỳ','Định kỳ'],['recon','⚖️','Đối chiếu số dư','Đối chiếu'],['quick','⚡','Nút ghi nhanh','Ghi nhanh'],['accounts','💳','Tài khoản','Tài khoản'],['debts','🤝','Vay nợ theo người','Vay nợ'],['cards','💳','Thẻ tín dụng','Thẻ'],['categories','🗂️','Hạng mục','Hạng mục'],['sync','☁️','Đồng bộ Google Sheets','Đồng bộ'],['export','📤','Xuất dữ liệu, sao lưu','Sao lưu']];
function homePins(){return (S.settings.homePins||[]).map(function(k){return PINNABLE.filter(function(x){return x[0]===k;})[0];}).filter(Boolean).slice(0,PIN_MAX);}
/* Số dư tài khoản trên trang chủ (2.2.2). 2.10: chỉ hiện tiền mặt, ngân hàng, thẻ tín dụng từ BAL_MIN trở lên, và tài khoản tiền đang âm; còn lại nằm sau nút Xem thêm */
var BAL_MIN=500000;
function balMain(a,b){if((a.type==='cash'||a.type==='bank'||a.type==='credit')&&Math.abs(b)>=BAL_MIN)return true;return !!LIQUID[a.type]&&Math.round(b)<0;}

/* ---------- Màn hình: ngân sách ---------- */
/* 2.9.3: các khoản nạp (sign=1) hoặc rút (sign=-1) quỹ ghi trong kỳ, mới nhất trước */
function cyFundMoves(cy,sign){return S.fundMoves.filter(function(m){return !m.deletedAt&&m.amount*sign>0&&m.date>=cy.from&&m.date<=cy.to;}).sort(function(a,b){return a.date<b.date?1:a.date>b.date?-1:(a.createdAt<b.createdAt?1:-1);});}

/* ---------- Màn hình: quỹ ---------- */
function fundAccOptions(f){return S.accounts.filter(function(a){return ((!a.archived&&LIQUID[a.type])||(f&&a.id===f.accountId))&&!S.funds.some(function(x){return x!==f&&!x.archived&&x.accountId===a.id;});}).map(function(a){return [a.id,a.name];});}
function fundCats(f){return S.categories.filter(function(c){return c.kind==='expense'&&!c.archived&&c.fundId===f.id;});}
/* Số kỳ lương đang xem ở Dự báo dòng tiền */
function forecastSpan(){var fs=fcSettings();return fs.retireY||fs.life?12:fs.cycles;}

/* ---------- Chia lương, chia thưởng ---------- */
/* Tiền các quỹ còn thiếu cho khoản tới hạn trước ngày lương kế, theo dự báo F. all: mọi khoản; set: phần mà "Có thể nạp hôm nay" đã trừ sẵn (khoản định kỳ và khoản lớn đã rõ ngày, không hoãn được); names: tên khoản */
function fundSoon(F){
 var o={all:{},set:{},names:{}},bg={};fcSettings().bigs.forEach(function(c){bg[c.id]=c;});
 var add=function(id,v,st,n,d){o.all[id]=(o.all[id]||0)+v;if(st)o.set[id]=(o.set[id]||0)+v;(o.names[id]=o.names[id]||[]).push({n:n,d:d});};
 F.pre.dues.forEach(function(x){if(x.short>0)add(x.s.f.id,x.short,1,x.r.name,x.occ);});
 F.pre.bigs.forEach(function(x){var c=bg[x.id];if(x.free>0&&x.fn)add(x.fid,x.free,c&&c.date&&!c.flex&&c.date>=todayStr(),x.name,c&&c.date||'');});return o;
}
/* Phần chi tiêu còn lại v của kỳ này sẽ quẹt thẻ mà tới hạn sau kỳ, theo thói quen quẹt các kỳ trước như Dự báo tính cho kỳ sau */
function splitLag(v,end){var td=todayStr();return cardLots().w.reduce(function(t,w){var c=Math.min(v*w.r,Math.max(0,w.cap-cardDebtNow(w.a)));return t+swipeLag(w.a,td,end).reduce(function(x,l){return x+c*l.f;},0);},0);}
/* 2.36: số điền sẵn khi chia lương, chia thưởng: đúng thứ tự và cách tính của một kỳ ở Dự báo, nhưng dùng tiền thật đang có, trừ phần đã nạp trong kỳ này.
   Quỹ có ngày cần nạp mức đều (chỉ bằng tiền còn dư sau chi tiêu, trả vay, trả hết thẻ); khoản tới hạn trong kỳ thì nạp cả phần Dự báo định lấy thẳng từ lương; rồi phần trích từ thưởng, quỹ khẩn cấp, quỹ để dành dần.
   amount: số tối đa được chia, đã trừ phần trả thẻ quá hạn (thưởng mà còn tiền chia nghĩa là đã đủ trả hết thẻ quá hạn, nên quỹ khẩn cấp vẫn được phần); bonus: khoản đang chia là thưởng. Trả về out {mã quỹ: số}, part {mã quỹ: {even mức đều, gom cho khoản tới hạn, bon trích thưởng, want mức đặt chưa nạp}}, loan gợi ý trả trước vay, lack thiếu cho khoản tới hạn, card phần dùng tạm tiền trả thẻ */
function splitFill(amount,bonus){
 var b=budget(),cy=cycleAt(),fs=liveFunds(),ef=emergencyFund(),has=b.salary>0,F=has?forecast({n:1}):null,rm=fundRoom(),so=F?fundSoon(F):{all:{},set:{},names:{}},hot=!bonus&&hotCard()>0,done={},ev={},gm={},bo={},part={},out={},o={out:out,part:part,loan:null,lack:0,card:0,soon:so,room:rm,cut:0};
 S.fundMoves.forEach(function(m){if(!m.deletedAt&&m.amount>0&&!m.pairId&&(m.source==='salary'||(m.source==='manual'&&!/^Khớp số dư/.test(m.note||'')))&&m.date>=cy.from&&m.date<=cy.to)done[m.fundId]=(done[m.fundId]||0)+m.amount;});
 var G=0;Object.keys(so.all).forEach(function(k){G+=so.all[k];});var free=F?F.pre.free-F.pre.card+G:Infinity,U=F?Math.max(F.pre.U,F.pre.Ue+splitLag(F.pre.need+F.pre.flex,cy.to)):0,sinks=fs.filter(function(f){return f.kind==='sinking';}),want=function(f){return Math.max(0,(f.perCycle||0)-(done[f.id]||0));},sum=function(x){return Object.keys(x).reduce(function(t,k){return t+x[k];},0);},even=function(f,w){var x=Math.max(0,Math.min(w,free));ev[f.id]=x;free-=x;part[f.id]={want:w};};
 sinks.forEach(function(f){if(fundMode(f)==='date')even(f,want(f));});
 sinks.forEach(function(f){var g=so.all[f.id]||0;if(!g)return;gm[f.id]=g;var e=Math.min(ev[f.id]||0,g);ev[f.id]=(ev[f.id]||0)-e;free-=g-e;}); /* mức đều cũng dùng cho khoản tới hạn, không cộng hai lần */
 var miss=Math.max(0,-(free+U));if(miss>0)sinks.forEach(function(f){var x=Math.min(ev[f.id]||0,miss);if(x>0){ev[f.id]-=x;free+=x;miss-=x;}});
 if(miss>0)sinks.slice().reverse().forEach(function(f){var x=Math.min(gm[f.id]||0,miss);if(x>0){gm[f.id]-=x;miss-=x;o.lack+=x;}});
 var owe=Math.max(0,Math.min(U,-free)); /* phần đang lấn vào tiền dành trả thẻ, do khoản tới hạn hoặc do chi tiêu */
 if(bonus){var all={};fs.forEach(function(f){all[f.id]=(ev[f.id]||0)+(gm[f.id]||0);});var al=allocPlan(Math.max(0,Math.min(amount-sum(all),free)),all);fs.forEach(function(f){if(al.out[f.id]){bo[f.id]=al.out[f.id];free-=al.out[f.id];}});o.loan=al.loan;}
 if(ef&&!hot){var Et=emTarget(ef),w=Math.max(0,(b.emergency||0)-(done[ef.id]||0));if(Et)w=Math.min(w,Math.max(0,Et-fundBalance(ef)-(bo[ef.id]||0)));even(ef,w);}
 sinks.forEach(function(f){if(fundMode(f)!=='slow')return;var w=want(f);if(f.target)w=Math.min(w,Math.max(0,f.target-fundBalance(f)-(bo[f.id]||0)));even(f,w);});
 /* không vượt số đang chia và "Có thể nạp hôm nay"; khoản tới hạn trước, mức đều, rồi phần trích thưởng */
 var left=amount,soft=rm.soft==null?Infinity:rm.soft,put=function(x,k,f,fr){var v=x[f.id]||0;if(!(v>0))return;var y=Math.min(v,left,soft+fr);if(y<v)y=Math.floor(Math.max(0,y)/1e4)*1e4;if(v-y>=1)o.cut+=v-y;soft-=Math.max(0,y-fr);left-=y;x[f.id]=y;},by=function(md){return fs.filter(function(f){return fundMode(f)===md;});},dt=by('date');
 dt.forEach(function(f){put(gm,'gom',f,so.set[f.id]||0);});dt.concat(ef&&!bonus?[ef]:[]).forEach(function(f){put(ev,'even',f,0);});fs.forEach(function(f){put(bo,'bon',f,0);});(ef&&bonus?[ef]:[]).concat(by('slow')).forEach(function(f){put(ev,'even',f,0);});
 fs.forEach(function(f){var p=part[f.id]=part[f.id]||{want:0};p.even=ev[f.id]||0;p.gom=gm[f.id]||0;p.bon=bo[f.id]||0;p.set=Math.min(p.gom,so.set[f.id]||0);out[f.id]=Math.ceil((p.even+p.gom+p.bon)/1e3)*1e3;});
 o.card=Math.min(owe,sum(gm)); /* chỉ phần của khoản tới hạn thật sự được nạp */
 /* làm tròn lên mà vượt số đang chia thì làm tròn xuống, từ quỹ để dành dần, quỹ khẩn cấp rồi mới tới quỹ có ngày cần */
 by('slow').concat(ef?[ef]:[],dt.slice().reverse()).forEach(function(f){var p=part[f.id];if(sum(out)>amount)out[f.id]=Math.floor((p.even+p.gom+p.bon)/1e3)*1e3;});
 return o;
}
/* Dòng giải thích số điền sẵn của một quỹ */
function splitWhy(p,f){
 var x=p.part[f.id],L=[],n=p.soon.names[f.id]||[],g0=p.soon.all[f.id]||0,to=n.length===1?esc(n[0].n)+(n[0].d?' '+fmtDM(n[0].d):''):n.length+' khoản tới hạn trong kỳ';
 if(g0>0)L.push(x.gom>=g0-1?grp(Math.round(x.gom))+' cho '+to:x.gom>=1e3?grp(Math.round(x.gom))+' cho '+to+', còn thiếu '+grp(Math.round(g0-x.gom)):'chưa đủ tiền cho '+to+', cần '+grp(Math.round(g0)));
 var w=Math.max(0,x.want-Math.min(x.want,g0));if(x.even>=1e3)L.push(grp(Math.round(x.even))+' nạp đều');if(x.want>=1e3&&!(g0>=x.want)&&w-x.even-x.bon>=5e4)L.push('mức đặt '+grp(Math.round(x.want))+', không đủ tiền dư');
 if(x.bon>=1e3)L.push(grp(Math.round(x.bon))+' trích từ thưởng');return L.length?' ('+L.join(', ')+')':'';
}
/* Tổng phần nạp cho khoản mà số có thể nạp đã trừ sẵn */
function splitFree(p,v,key){return liveFunds().reduce(function(s,f){return s+Math.min(p.soon.set[f.id]||0,Math.max(0,v[key+f.id]||0));},0);}
/* 2.49: tiền thu nợ về giữa kỳ, sau khi đã chia lương. collectSeen = {cy: ngày đầu kỳ, m: {mã khoản: {d: phần đã nạp quỹ hoặc đã tính lúc chia lương; a, k: số tiền và trạng thái (can, keep, hot) lúc bấm Đã xem}}}.
   Sửa khoản thu tăng lên thì chỉ phần tăng được tính là mới */
function collectSeenMap(){var o=S.settings.collectSeen;return o&&o.cy===cycleAt().from&&o.m?o.m:{};}
/* Khoản thu nợ trong kỳ này, tiền đã vào tài khoản tiền. Gồm cả khoản chuyển từ tài khoản Phải thu */
function collectList(){
 var cy=cycleAt(),td=todayStr(),liq=function(id){var a=accById(id);return !!a&&!!LIQUID[a.type];};
 return liveTx().filter(function(t){if(t.date<cy.from||t.date>td||!(t.amount>0))return false;if(t.type==='collect')return liq(t.accountId);var a=t.type==='transfer'?accById(t.accountId):null;return !!a&&a.type==='receivable'&&liq(t.toAccountId);});}
/* Lương, thưởng đã về mà chưa chia: màn chia đã tính bằng tiền thật nên chưa nhắc riêng tiền thu nợ */
function splitPending(){var st=S.settings.v2start;if(!st)return [];return liveTx().filter(function(t){if(t.type!=='income'||t.splitDone||t.date<st||t.date>todayStr())return false;var c=catById(t.categoryId);return c&&(c.role==='salary'||c.role==='bonus');});}
/* Có gì cần nhắc về tiền thu nợ không. k: hot còn thẻ quá hạn, trả trước; can nạp thêm được sum; keep nên giữ lại, còn thiếu lack (cash: thiếu ngay tiền mặt tới ngày lương). null: không nhắc */
function collectTop(){
 if(!S.settings.v2start||!(budget().salary>0)||!liveFunds().length||splitPending().length)return null;
 var seen=collectSeenMap(),l=collectList().map(function(t){var o=seen[t.id];return {t:t,x:Math.max(0,t.amount-(o&&o.d||0)),o:o};}).filter(function(q){return q.x>0;}),amt=l.reduce(function(s,q){return s+q.x;},0);if(!(amt>=1e5))return null;
 var p=splitFill(amt,false),sum=Object.keys(p.out).reduce(function(s,k){return s+p.out[k];},0),need=Object.keys(p.part).reduce(function(s,k){return s+Math.max(p.part[k].want||0,p.soon.all[k]||0);},0),hot=hotCard();
 var r={list:l,amt:amt,p:p,sum:sum,hot:hot,lack:0,cash:false,payday:p.room.payday,k:hot>0?'hot':sum>=1e5?'can':'keep'};
 if(r.k==='keep'){if(need<1e5)return null;var q=forecast({n:1}).pre;r.cash=q.sh>=1e5;r.lack=r.cash?q.sh:Math.max(q.card,-p.room.raw,0);}
 /* đã xem hết các khoản thì thôi, trừ khi lúc xem chưa nạp được mà nay nạp được */
 if(l.every(function(q){return q.o&&q.o.k&&q.o.a>=q.t.amount&&(q.o.k==='can'||r.k!=='can');}))return null;
 return r;
}
/* Thẻ nên trả trước: thẻ sắp đến hạn, không thì thẻ nợ nhiều nhất */
function targetCard(){var dc=dueAlerts()[0];if(dc)return dc.a;var bal=balances();var l=cards(true).filter(function(a){return (bal[a.id]||0)<0;}).sort(function(x,y){return (bal[x.id]||0)-(bal[y.id]||0);});return l[0]||null;}
function allocPlan(amount,has){
 var left=Math.max(0,amount),out={},td=todayStr(),fs=liveFunds(),ef=emergencyFund(),M=emMonth(),Et=emTarget(ef),bal=function(f){return Math.max(0,fundBalance(f)+(has&&has[f.id]||0))+(out[f.id]||0);}; /* has: số sắp nạp trong cùng lần chia này */
 var put=function(f,x){x=Math.max(0,Math.min(Math.ceil(x),left));if(x){out[f.id]=(out[f.id]||0)+x;left-=x;}};
 var dated=fs.map(function(f){return {f:f,o:fundMode(f)==='date'?fundNeeds(f):null};}).filter(function(x){return x.o;}).sort(function(a,b){return a.o.first.d<b.o.first.d?-1:1;});
 var need=function(mo,flex){dated.forEach(function(x){put(x.f,fundCatch(x.o,bal(x.f),x.f.perCycle||0,mo?addMonths(td,mo):'9999',flex));});},em=function(v){if(ef)put(ef,Math.min(v,Et)-bal(ef));};
 need(3,false);em(M/2);need(12,false);em(M);var r={out:out,loan:null};
 var L=loans().map(function(a){return {a:a,i:loanInfo(a)};}).filter(function(x){return x.i.rate>12&&x.i.bal>0;}).sort(function(x,y){return y.i.rate-x.i.rate;})[0];if(L&&left>0){r.loan={a:L.a,rate:L.i.rate,amt:Math.min(left,L.i.bal)};left-=r.loan.amt;}
 em(Et);need(12,true);fs.forEach(function(f){if(fundMode(f)==='slow'&&f.target)put(f,f.target-bal(f));});
 r.left=left;return r;
}
function allocText(x){var p=allocPlan(x),l=liveFunds().filter(function(f){return p.out[f.id]>=5e4;}).map(function(f){return esc(f.name)+' '+grp(p.out[f.id]);});
 return (l.length?'Nên nạp: '+l.join(', ')+'.':'')+(p.loan?' '+allocLoan(p):'')||'Các quỹ đã đủ, để phần dư ngoài quỹ.';}
/* Câu gợi ý trả trước khoản vay */
function allocLoan(p){return p.loan?'Nên dùng '+grp(p.loan.amt)+' trả trước '+esc(p.loan.a.name)+' (lãi '+pct(p.loan.rate)+' một năm). Hỏi ngân hàng phí trả trước trước khi làm.':'';}

/* ---------- Màn hình: tài sản và nợ, khoản vay, đối chiếu ---------- */
function ntPoint(d,t,net,liq,gold,card,loan,f){var o={d:d,t:t,net:net,f:!!f,A:[],D:[]},k=net-(liq+gold-card-loan),add=function(l,n,v,c){if(v>=500)l.push({n:n,v:v,c:c});};
 if(liq<0){k+=liq;liq=0;}if(loan<0){k-=loan;loan=0;}add(o.A,'Tiền',liq,'#12806f');add(o.A,'Vàng, tài sản',gold,'#e0a92e');add(o.A,'Khác',k,'var(--c-other)');add(o.D,'Khoản vay',loan,'#c4483f');add(o.D,'Nợ thẻ',card,'#f0946a');add(o.D,'Khác',-k,'var(--c-other)');
 var sum=function(l){return l.reduce(function(s,x){return s+x.v;},0);};o.a=sum(o.A);o.b=sum(o.D);return o;}
function ntSay(p){var x=function(v){return (v>=9.95?String(Math.round(v)):v.toFixed(1).replace('.',',').replace(/,0$/,''))+' lần';};
 if(!(p.b>0))return p.a>0?'Không còn nợ':'Chưa có tài sản, không có nợ';if(!(p.a>0))return 'Chỉ có nợ';var k=p.a/p.b;return Math.abs(k-1)<.005?'Tài sản và nợ bằng nhau':k>1?(k>=20?'Nợ còn rất ít so với tài sản':k>=2?'Tài sản gấp '+x(k)+' nợ':'Tài sản nhiều hơn nợ '+milT(p.a-p.b)):(k<=.5?'Nợ gấp '+x(1/k)+' tài sản':'Tài sản bằng '+Math.round(k*100)+'% nợ');}
function ntGeo(D){var v=D.pt.map(function(p){return p.net;}),lo=Math.min.apply(null,v),hi=Math.max.apply(null,v),W=340,H=204,pt=30,pb=40,pl=14,pr=14,n=v.length,pd=(hi-lo)*.04||1,mn=lo-pd,mx=hi+pd;
 return {W:W,H:H,pt:pt,pb:pb,pl:pl,pr:pr,n:n,v:v,mn:mn,mx:mx,Y:function(x){return pt+(mx-x)*(H-pt-pb)/(mx-mn);},X:function(i){return n<2?(pl+W-pr)/2:pl+i*(W-pl-pr)/(n-1);}};}
/* Kỳ hết âm: từ đó tới cuối thời gian đang xem không âm lại lần nào. -1: không có */
function ntZero(D){var p=D.pt,z=-1;if(p[D.now].net>=0)return z;for(var i=p.length-1;i>D.now&&p[i].net>=0;i--)z=i;return z;}
/* Điểm đang chạm: số ghi trong ô màu cho khỏi lẫn; số nào nằm dưới ô thì tạm ẩn (ntHide) */
function ntTag(D,g){var t=milT(g.v[D.i]),w=t.length*6.1+12,x=g.X(D.i),y=g.Y(g.v[D.i]),up=y-32>=2;return {t:t,w:w,x:Math.max(2,Math.min(g.W-2-w,x-w/2)),y:up?y-30:y+12};}
function payAccounts(){return S.accounts.filter(function(a){return !a.archived&&(a.type==='bank'||a.type==='cash'||a.type==='ewallet'||a.type==='savings');});}
/* opp: số nhập ngược chiều thường gặp (thẻ, khoản vay đang dư tiền; tài khoản đang âm) */
function reconDiff(a,raw,opp){var neg=a.type==='credit'||a.type==='loan';var real=(neg!==!!opp)?-raw:raw;return real-(balances()[a.id]||0);}
function reconOpp(a,b){return a.type==='credit'||a.type==='loan'?b>0:b<0;}
function reconOppText(a){return a.type==='credit'||a.type==='loan'?'Đang dư tiền (trả thừa), không phải đang nợ':'Đang âm';}

/* ---------- Màn hình ghi giao dịch (2.0) ---------- */
function futHint(){return E&&E.date>todayStr()?'Chưa tới ngày: khoản này sẽ vào số dư từ '+fmtD(E.date):'';}

/* ---------- Bàn phím số trong màn ghi (2.10) ----------
   Ô tiền để readonly nên bàn phím iPhone không bật; KP = ô đang nhập ('' là bàn phím đang ẩn) */
function events(){var s={},o=[];S.transactions.forEach(function(t){if(t.event&&!t.deletedAt){var k=stripVN(t.event);if(!s[k]){s[k]=1;o.push(t.event);}}});return o;}
/* Quỹ đang chọn trong màn ghi: số còn lại sau khoản này; báo khi quỹ sẽ âm */
function entryFundVal(){var fb=E&&E.fundId?fundById(E.fundId):null;return fb?esc(fb.name):'Không';}
/* Khoản đang ghi chia thế nào giữa quỹ và ngân sách; bal: số dư quỹ khi chưa có khoản này */
function entryFundPlan(fb){var o=E.id?S.transactions.filter(function(x){return x.id===E.id&&!x.deletedAt;})[0]:null,amt=E.id?(E.amount||0):Math.max(0,splitOwn()),bal=fundFree(fb,E.date);
 var old=o&&o.type==='expense'&&o.fundId?{id:o.id,fundId:o.fundId,a:o.amount,b:E.kid?E.kid.b:0}:null,p=splitPlan(fb,amt,old,E.id);if(old&&old.fundId===fb.id)bal+=old.a;return {p:p,amt:amt,bal:bal};}
/* Quỹ khác có thể bù ngay trong màn ghi: đang có tiền và để chung chỗ với quỹ này */
function fundTopFrom(fb){return liveFunds().filter(function(f){return f.id!==fb.id&&fundFree(f)>0&&(f.accountId||'')===(fb.accountId||'');}).map(function(f,i){return {f:f,s:fundSpare(f),i:i};}).sort(function(a,b){return a.s.r-b.s.r||a.i-b.i;}).map(function(x){return x.f;});}
/* 2.34: thứ tự nên lấy để bù quỹ khác: r 0 phần thừa, 1 quỹ để dành dần, 2 quỹ khẩn cấp, 3 quỹ đang để dành cho khoản khác. x: số lấy được mà không ảnh hưởng khoản đã khai */
function fundSpare(f){var b=Math.max(0,fundFree(f)),m=fundMode(f),o;if(m==='em')return {r:2,x:b,t:'Quỹ khẩn cấp, chỉ dùng khi gấp'};if(m==='slow')return {r:1,x:b,t:'Để dành dần, chưa có ngày cần'};o=fundNeeds(f);if(o&&o.extra>=5e4)return {r:0,x:Math.min(b,o.extra),t:'Đang thừa '+grp(o.extra)};return {r:3,x:0,t:o?'Đang để dành cho '+esc(o.first.n)+' '+fmtDM(o.first.d):'Có ngày cần, chưa khai khoản nào'};}
/* Phần thiếu v tính vào ngân sách kỳ: mức đó còn đủ không, không đủ thì nên lấy từ quỹ nào */
function entryOverNote(fb,v){
 var n=E.need||catAttr(catById(E.categoryId)).need,b=budget();if(!(v>0)||n==='NO'||!(b.salary>0))return '';var cy=cycleAt(E.date),st=budgetStatus(cy),k=n==='TY'?'need':'flex',lb=NEED_LABEL[n]||'Linh hoạt';if(!(st.cap[k]>0))return '';
 var own=0;if(E.id)S.transactions.forEach(function(x){if(!x.deletedAt&&!x.fundId&&x.type==='expense'&&(x.id===E.id||(x.overFund&&x.linkedId===E.id))&&txNeed(x)===(n==='TY'?'TY':'LH'))own+=x.amount;});
 var left=st.cap[k]-st[k]+own;if(v<=left)return ' '+lb+' còn '+grp(left-v)+' sau khoản này.';
 var g=fundTopFrom(fb).map(function(f){return {f:f,s:fundSpare(f)};}).filter(function(q){return q.s.x>=5e4;})[0];
 return ' '+lb+(left>0?' chỉ còn '+grp(left)+', không đủ.':' kỳ này đã hết.')+(g?' Nên lấy từ '+esc(g.f.name)+(g.s.r===0?' (đang thừa '+grp(g.s.x)+')':g.s.r===2?' vì các quỹ khác không có phần thừa, rồi nạp trả lại':'')+'.':'');}
function splitOwn(){var s=0;(E.split||[]).forEach(function(x){s+=x.amount||0;});return (E.amount||0)-s;}
/* Giao dịch đi kèm = các giao dịch trỏ linkedId về giao dịch này (phần chia tiền, phí chuyển, cặp gốc–lãi trỏ chéo nhau) */
function linkedOf(id){return liveTx().filter(function(x){return x.id!==id&&x.linkedId===id;});}
/* Sửa giao dịch cha: giao dịch con đổi tài khoản, ngày, hạng mục tính hoàn tiền theo */
function carryChildren(t,oldAcc,oldDate,oldCat,now){var out=[];linkedOf(t.id).forEach(function(x){var ch=false;if(x.accountId===oldAcc&&oldAcc!==t.accountId){x.accountId=t.accountId;ch=true;}if(x.date===oldDate&&oldDate!==t.date){x.date=t.date;ch=true;}if(x.splitCatId&&t.type==='expense'&&oldCat!==t.categoryId){x.splitCatId=t.categoryId;ch=true;}if(ch){x.updatedAt=now;x.synced=0;out.push(x);var k=overKid(x);if(k){k.accountId=x.accountId;k.date=x.date;k.updatedAt=now;k.synced=0;out.push(k);}}});return out;}
/* Xóa giao dịch kèm giao dịch con và phần đã chia vào quỹ (dùng chung cho app và tab ChoNhap) */
/* Khoản chuyển đi kèm khoản nạp/rút quỹ vừa được sửa: khoản nạp/rút theo số tiền, ngày, chiều (phía quỹ lấy theo khoản chuyển trước khi sửa); không còn chạm tài khoản phía quỹ thì bỏ liên kết */
function syncXferMoves(t,oldAcc,oldTo,now){var out=[];S.fundMoves.forEach(function(m){if(m.deletedAt||m.xferId!==t.id)return;var fside=m.amount>0?oldTo:oldAcc;var sg=(t.type==='transfer'&&fside)?(t.toAccountId===fside?1:(t.accountId===fside?-1:0)):0;if(sg){m.amount=sg*t.amount;m.date=t.date;}else m.xferId=null;m.updatedAt=now;m.synced=0;out.push(m);});return out;}
/* Sửa khoản chuyển đi kèm nạp/rút quỹ (nt: khoản chuyển sau khi sửa): quỹ không cho âm thì không được thành âm vì rút thêm. Trả về câu báo lỗi hoặc '' */
function xferBlock(id,oldAcc,oldTo,nt){var msg='';S.fundMoves.forEach(function(m){if(msg||m.deletedAt||m.xferId!==id)return;var f=fundById(m.fundId);if(!f)return;var fs=m.amount>0?oldTo:oldAcc;var sg=(nt.type==='transfer'&&fs)?(nt.toAccountId===fs?1:nt.accountId===fs?-1:0):0;var nm=sg?sg*nt.amount:m.amount;if(m.pairId&&(!sg||nm!==m.amount||nt.date!==m.date)){msg='Đây là khoản chuyển giữa hai quỹ: xóa rồi chuyển lại ở màn Quỹ';return;}var lw=fundLow(f,m,{amount:nm,date:sg&&nt.date||m.date});if(lw)msg=nm<0?f.name+' không đủ tiền: khoản rút này tối đa '+grp(Math.max(0,-nm+lw)):'Sửa như vậy '+f.name+' sẽ âm '+grp(-lw)+' vì tiền đã được chi hoặc rút';});return msg;}
function cascadeOf(t){var lk=kidsDeep(t.id);var ids={};[t].concat(lk).forEach(function(x){ids[x.id]=1;});
 var fm=S.fundMoves.filter(function(m){return !m.deletedAt&&((m.txId&&ids[m.txId])||(m.xferId&&ids[m.xferId]));});
 fm.forEach(function(m){if(m.xferId&&!ids[m.xferId]){var x=S.transactions.filter(function(y){return y.id===m.xferId&&!y.deletedAt;})[0];if(x){ids[x.id]=1;lk.push(x);}}});
 S.fundMoves.forEach(function(m){if(!m.deletedAt&&m.pairId&&fm.indexOf(m)<0&&fm.some(function(x){return x.pairId===m.pairId;}))fm.push(m);}); /* chuyển giữa hai quỹ: xóa cả hai đầu. Nạp quỹ từ lương, thưởng kèm khoản chuyển sang tài khoản quỹ: xóa cùng */
 return {lk:lk,fm:fm};}
/* Xóa giao dịch này có làm quỹ nào âm không (tiền đã nạp nhờ giao dịch này đã được chi) */
function cascadeNeg(t,c){var d={};c.fm.forEach(function(m){d[m.fundId]=(d[m.fundId]||0)-m.amount;});[t].concat(c.lk).forEach(function(x){if(x.type==='expense'&&x.fundId)d[x.fundId]=(d[x.fundId]||0)+x.amount;});var k=Object.keys(d).filter(function(id){var f=fundById(id);return f&&d[id]<0&&fundFree(f,t.date)+d[id]<0;})[0];return k?'Không xóa được: tiền nạp vào '+fundName(k)+' từ giao dịch này đã được chi, xóa thì quỹ âm '+grp(-fundFree(fundById(k),t.date)-d[k]):'';}
function memSnap(objs){var l=S.accounts.concat(objs||[]).map(function(x){return [x,Object.assign({},x)];});return function(){l.forEach(function(p){Object.keys(p[0]).forEach(function(k){delete p[0][k];});Object.assign(p[0],p[1]);});};} /* trả bộ nhớ về như trước khi ghi hỏng */

/* ---------- Danh sách, báo cáo ---------- */
/* 2.41: số dư chỉ tính khoản đã tới ngày. HZ là ngày chốt khi cần tính trước: Dự báo, kế hoạch trả thẻ tính cả khoản đã ghi tới ngày lương; việc quỹ còn đủ tiền không thì tính mọi khoản đã ghi */
var HZ='';
function balDay(){return HZ||todayStr();}
function withHz(d,fn){var o=HZ;HZ=d;try{return fn();}finally{HZ=o;}}
function planLim(){var cy=cycleAt(),w=addDays(todayStr(),7);return cy.late&&w>cy.to?w:cy.to;}
/* Số tiền lấy khỏi quỹ từ ngày d (mặc định hôm nay) mà sau đó không lúc nào quỹ bị âm: mức thấp nhất của số dư kể từ ngày đó, tính cả khoản nạp, rút, chi đã ghi với ngày sau */
function fundFree(f,d){if(!f)return 0;var td=todayStr(),day={};if(!(d>td))d=td;var b=withHz(d,function(){return fundBalance(f);}),lo=b;
 S.fundMoves.forEach(function(m){if(m.fundId===f.id&&!m.deletedAt&&m.date>d)day[m.date]=(day[m.date]||0)+m.amount;});liveTx().forEach(function(t){if(t.type==='expense'&&t.fundId===f.id&&t.date>d)day[t.date]=(day[t.date]||0)-t.amount;});
 Object.keys(day).sort().forEach(function(k){b+=day[k];if(b<lo)lo=b;});return lo;}
/* Thử đổi một khoản nạp, rút (v: {amount,date}; bỏ trống là xóa) rồi xem có ngày nào quỹ âm hơn trước không. Trả về số âm lớn nhất ở những ngày đó, 0 là ổn */
function fundLow(f,m,v){var i=S.fundMoves.indexOf(m),dA=i<0?0:m.amount,dD=i<0?v.date:m.date,nA=v?v.amount:0,nD=v?v.date:dD,td=todayStr(),ds={},lo=0;
 [dD,nD].concat(S.fundMoves.filter(function(x){return x.fundId===f.id&&!x.deletedAt;}).map(function(x){return x.date;}),liveTx().filter(function(t){return t.type==='expense'&&t.fundId===f.id;}).map(function(t){return t.date;})).forEach(function(d){ds[d>td?d:td]=1;});
 Object.keys(ds).forEach(function(d){var a=withHz(d,function(){return fundBalance(f);}),b=a-(dD<=d?dA:0)+(nD<=d?nA:0);if(b<0&&b<a&&b<lo)lo=b;});return lo;}
function balances(){var b={},hz=balDay();S.accounts.forEach(function(a){b[a.id]=a.openingBalance||0;});for(var i=0;i<S.transactions.length;i++){var t=S.transactions[i];if(t.deletedAt||t.date>hz)continue;if(t.type==='transfer'){b[t.accountId]=(b[t.accountId]||0)-t.amount;b[t.toAccountId]=(b[t.toAccountId]||0)+t.amount;}else{b[t.accountId]=(b[t.accountId]||0)+flowDir(t)*t.amount;}}return b;}
function accFlow(t,id){
 if(t.deletedAt)return 0;
 if(t.type==='transfer')return (t.toAccountId===id?t.amount:0)-(t.accountId===id?t.amount:0);
 if(t.accountId!==id)return 0;
 return flowDir(t)*t.amount;
}
function cashbackCat(){var l=S.categories.filter(function(c){return c.kind==='income'&&stripVN(c.name)==='hoan tien the';});return l.filter(function(c){return !c.archived;})[0]||l[0]||null;}
function drillTitle(d){
 if(d.k==='fund')return 'Chi từ quỹ';
 if(d.k==='bud')return d.v==='none'?'Chưa phân loại':catPath(d.v);
 if(d.k==='month')return 'Tháng '+d.v+'/'+d.y;
 if(d.k==='cat'){var p=d.v==='none'?null:catById(d.v);var t=p?(p.icon?p.icon+' ':'')+p.name:'Chưa phân loại';if(d.c){var c=d.c==='self'?null:catById(d.c);t+=' › '+(c?c.name:'ghi trực tiếp vào hạng mục cha');}return t;}
 if(d.k==='need'){var a=d.v.split('|');return NEED_LABEL[a[0]]+(a[1]?' · '+(a[1]==='TX'?'Thường xuyên':'Không thường xuyên'):'')+(a[2]?' (trừ chi từ quỹ)':'');}
 return 'Chi cho '+d.v;
}
/* 2.10: bấm một dòng ngân sách ở Tổng quan: đã chi / tối đa / còn lại, từng hạng mục (bấm để lọc), rồi từng khoản */
/* Các hạng mục của Vợ gom thành một dòng trong bảng Còn lại, chạm vào thì lọc riêng */
function voCat(c){return !!(c&&c.parentId&&S.categories.some(function(k){return k.parentId===c.parentId&&k.group==='vo';}));}
function hbKey(t){if(t.type==='transfer')return 'acc:'+t.toAccountId;var c=catById(t.categoryId);return voCat(c)&&txSec(t)==='khac'?'par:'+c.parentId:(t.categoryId||'none');}
function budDrillSub(d){var st=budgetStatus(cycleAt(d.from));var p=st.cap.items[d.v];var u=usualSpend(st.cy).v[d.v]||0;return ' · được chi '+(p!=null?grp(p):'chưa đặt')+' · thường '+grp(u);}

/* ---------- Đồng bộ, sao lưu ---------- */
function sheetNote(t){var n=t.note||'';if(t.deletedAt||t.type!=='expense')return n;var p=t.overFund?overParent(t):t,k=p?overKid(p):null;var nm=function(id){return fundName(id).replace(/[\[\]]/g,'');};
 if(k&&(k===t||p===t))return (n?n+' ':'')+'[2 phần của một khoản '+(p.amount+k.amount)+': '+p.amount+' từ quỹ, '+k.amount+' vượt quỹ '+nm(k.overFund)+'; mã '+p.id+']';
 return t.overFund?(n?n+' ':'')+'[vượt quỹ '+nm(t.overFund)+', tính vào ngân sách]':n;}
function txPayload(t){var c=t.categoryId?catById(t.categoryId):null;var p=(c&&c.parentId)?catById(c.parentId):null;var isExp=t.type==='expense';
 return {id:t.id,date:t.date,typeLabel:TYPE_LABEL[t.type]||t.type,amount:t.type==='adjust'?(t.adj<0?-t.amount:t.amount):t.amount,account:accName(t.accountId),toAccount:t.toAccountId?accName(t.toAccountId):'',person:t.person||'',catParent:p?p.name:(c?c.name:''),catChild:p?c.name:'',note:sheetNote(t),source:t.source||'app',createdAt:t.createdAt||'',updatedAt:t.updatedAt||'',deleted:!!t.deletedAt,
  forWho:isExp?(t.forWho||''):'',event:t.event||'',needLabel:isExp?(NEED_LABEL[txNeed(t)]||''):'',freqLabel:isExp?(FREQ_LABEL[txFreq(t)]||''):'',fund:t.fundId?fundName(t.fundId):''};}
function v2Payload(){
 var bal=balances();
 return {funds:S.funds.map(function(f){return {id:f.id,name:f.name,kindLabel:FUND_KIND[fundMode(f)],target:f.target||0,balance:fundBalance(f),archived:!!f.archived};}),
  fundMoves:S.fundMoves.map(function(m){return {id:m.id,date:m.date,fund:fundName(m.fundId),amount:m.amount,source:m.source||'',note:m.note||'',deleted:!!m.deletedAt};}),
  loans:S.accounts.filter(function(a){return a.type==='loan';}).map(function(a){var L=a.loan||{};var li=loanInfo(a);return {id:a.id,name:a.name,lender:L.lender||'',principal:L.principal||0,rate:L.rate||0,termMonths:L.termMonths||0,startDate:L.startDate||'',payDay:L.payDay||0,monthly:L.monthly||0,balance:li.bal,prepay:L.prepay||''};}),
  balances:S.accounts.map(function(a){return {id:a.id,balance:bal[a.id]||0};}),
  settings:sheetSettings()};
}
/* 2.41: định dạng file sao lưu. Đổi cách lưu dữ liệu thì tăng SCHEMA; file cũ hơn vẫn phải đọc được, file mới hơn thì từ chối */
var SCHEMA=3,BK_STORES=['accounts','categories','transactions','funds','fundmoves'],BK_ALL=BK_STORES.concat(['settings']);
/* Cài đặt đi theo bản sao lưu. Mã khóa, mã kết nối, URL và tự đồng bộ là của riêng từng máy, không nằm trong danh sách này */
var BK_SET=['budget','quick','v2start','v20','loanPayAcc','recurring','loanSkip','forecast','histImports','prepayAmt','quick22','closings','alertSeen','fundSeen','homePins','evAuto','plans','payGapSeen','collectSeen'];
function backupData(cd){var g=cd||S.settings,st={scriptUrl:g.scriptUrl||'',autoSync:!!g.autoSync,lastAccount:g.lastAccount||''};BK_SET.forEach(function(k){st[k]=g[k]==null?null:g[k];});
 return {app:'sotien',version:2,schemaVersion:SCHEMA,appVersion:APP_VERSION,exportedAt:nowIso(),accounts:S.accounts,categories:S.categories,transactions:S.transactions,funds:S.funds,fundMoves:S.fundMoves,settings:st};}
/* Kiểm tra cả file trước khi đụng tới dữ liệu đang có. Trả về {err} hoặc các kho đã sẵn sàng để ghi */
function backupCheck(d){
 if(!d||typeof d!=='object'||d.app!=='sotien'||!Array.isArray(d.transactions))return {err:'Đây không phải bản sao lưu của Sổ Tiền'};
 if(Number(d.schemaVersion||d.version||1)>SCHEMA)return {err:'File này do bản app mới hơn tạo ra. Hãy cập nhật app rồi khôi phục lại'};
 var o={accounts:d.accounts,categories:d.categories,transactions:d.transactions,funds:d.funds==null?[]:d.funds,fundmoves:d.fundMoves==null?[]:d.fundMoves},st=d.settings==null?{}:d.settings,err='';
 var NM={accounts:'tài khoản',categories:'hạng mục',transactions:'giao dịch',funds:'quỹ',fundmoves:'nạp rút quỹ'},num=function(v){return typeof v==='number'&&isFinite(v);};
 if(typeof st!=='object'||Array.isArray(st))return {err:'File hỏng ở phần cài đặt'};
 BK_STORES.forEach(function(n){if(err)return;if(!Array.isArray(o[n])){err='File thiếu phần '+NM[n];return;}var seen={};
  o[n].forEach(function(x,i){if(err)return;var bad=!x||typeof x!=='object'||typeof x.id!=='string'||!x.id?'thiếu mã':Object.prototype.hasOwnProperty.call(seen,x.id)?'trùng mã':'';
   if(!bad&&n==='transactions')bad=!TYPE_LABEL[x.type]?'loại không hợp lệ':!num(x.amount)||(x.amount<0&&x.type!=='adjust')?'số tiền không hợp lệ':!validYMD(x.date)?'ngày không hợp lệ':!x.accountId?'thiếu tài khoản':'';
   if(!bad&&n==='fundmoves')bad=!num(x.amount)?'số tiền không hợp lệ':!x.fundId?'thiếu quỹ':'';
   if(!bad&&n==='accounts')bad=!ACC_TYPES[x.type]?'loại không hợp lệ':x.openingBalance!=null&&!num(x.openingBalance)?'số dư đầu không hợp lệ':'';
   if(!bad&&(n==='accounts'||n==='categories'||n==='funds')&&typeof x.name!=='string')bad='thiếu tên';
   if(bad)err='File hỏng ở phần '+NM[n]+', dòng '+(i+1)+': '+bad;else seen[x.id]=1;});});
 if(err)return {err:err};if(!o.accounts.length&&o.transactions.length)return {err:'File có giao dịch nhưng không có tài khoản nào'};
 return {data:o,settings:st};
}
function backupLast(){var a=S.settings.lastBackup||'',b=S.settings.lastCloud||'';return a>b?a:b;}
function backupAge(){var l=localDay(backupLast());if(!l){var f='';S.transactions.forEach(function(t){if(!t.hist&&t.createdAt&&(!f||t.createdAt<f))f=t.createdAt;});l=localDay(f);}return l?dayDiff(l,todayStr()):0;}

/* ================= Sổ Tiền 2.1 ================= */
var mil=function(n){var v=Math.abs(Number(n)||0)/1e6;var s=v>=99.95?String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g,'.'):v.toFixed(1).replace('.',',').replace(/,0$/,'');return ((Number(n)||0)<0&&s!=='0'?'−':'')+s+' tr';};
function lastOfMonth(ym){var y=Number(ym.slice(0,4)),m=Number(ym.slice(5,7));return clampDay(y,m,31);}
function monthStart(date,k){var d=parseYMD(date);var y=d.getFullYear(),m=d.getMonth()+1+k;y+=Math.floor((m-1)/12);m=((m-1)%12+12)%12+1;return clampDay(y,m,1);}
function prevMonthDay(date,day){var d=parseYMD(date),y=d.getFullYear(),m=d.getMonth();if(m<1){m=12;y--;}return clampDay(y,m,day);}
function nextMonthDay(date,day){var d=parseYMD(date);var y=d.getFullYear(),m=d.getMonth()+2;if(m>12){m=1;y++;}return clampDay(y,m,day);}

/* ---------- Nhập lịch sử (MISA) ---------- */
function histFlows(list){var f={};list.forEach(function(t){if(t.deletedAt)return;if(t.type==='transfer'){f[t.accountId]=(f[t.accountId]||0)-t.amount;f[t.toAccountId]=(f[t.toAccountId]||0)+t.amount;}else f[t.accountId]=(f[t.accountId]||0)+flowDir(t)*t.amount;});return f;}
function histStamp(date,time,i){var tm=/^\d{1,2}:\d{2}$/.test(String(time||''))?String(time):'12:00';if(tm.length===4)tm='0'+tm;var d=new Date(date+'T'+tm+':00');if(isNaN(d))d=new Date(date+'T12:00:00');return new Date(d.getTime()+(i%1000)).toISOString();}
function histOffsetW(before,after){ /* sửa/xóa giao dịch lịch sử: đưa chênh lệch vào số dư đầu, số dư hiện tại giữ nguyên; trả về các tài khoản cần ghi */
 if(!before||!before.hist)return [];var f0=histFlows([before]),f1=after?histFlows([after]):{};var now=nowIso();var w=[];
 Object.keys(Object.assign({},f0,f1)).forEach(function(id){var d=(f1[id]||0)-(f0[id]||0);var a=accById(id);if(d&&a){a.openingBalance=(a.openingBalance||0)-d;a.updatedAt=now;w.push(a);}});
 return w;}

/* ---------- Khoản định kỳ ---------- */
function recList(){return S.settings.recurring||[];}
function recOccs(r,from,to){var out=[];if(!r||!from||!to||from>to)return out;
 if(r.every==='cycle'){if(!validYMD(r.due||''))return out;var n=recMonths(r);for(var k=0;k<1200;k++){var q=addMonths(r.due,k*n);if(q>to)break;if(q>=from)out.push(q);}return out;} /* mỗi N tháng tính từ ngày hết hạn (hạn tới) */
 if(!(r.day>=1))return out;var st=validYMD(r.start||'')?r.start:'';var d=parseYMD(from);var y=d.getFullYear(),m=d.getMonth()+1;
 for(var i=0;i<1200;i++){if(clampDay(y,m,1)>to)break;if(r.every!=='year'||m===(Number(r.month)||1)){var p=clampDay(y,m,r.day);if(p>=from&&p<=to&&(!st||p>=st))out.push(p);}m++;if(m>12){m=1;y++;}}return out;}
/* Số tháng mỗi lần trả; số ngày nhắc trước (hằng tháng 3, còn lại 30); khoảng ngày coi là đã trả kỳ đó */
function recMonths(r){if(!r||r.every==='month')return 1;if(r.every==='year')return 12;var n=Math.round(Number(r.n)||12);return Math.max(1,Math.min(36,n));}
function recLead(r){var v=Math.round(Number(r&&r.lead)||0);if(v>=1&&v<=90)return v;return (!r||recMonths(r)<2)?3:30;} /* mặc định: trả hằng tháng 3 ngày, khoản từ 2 tháng trở lên 30 ngày */
function recWin(r,occ){var back=(r.every==='month'||!(r.amount>0))?6:Math.max(6,Math.min(recLead(r),Math.floor(recMonths(r)*30/2))); /* khoản "tùy kỳ" (không có số tiền) giữ ±6 ngày để khỏi khớp nhầm */var amt=r.amount||0;return {lo:addDays(occ,-back),hi:addDays(occ,6),tol:amt>0?Math.max(1000,Math.round(amt*0.1)):Infinity};} /* khoản nhiều tháng hay trả sớm: nhận giao dịch từ lúc bắt đầu nhắc */
function recYearAmt(r){return r&&r.amount>0?Math.round(r.amount*12/recMonths(r)):0;}
function recFund(r){var f=r&&r.fundId?fundById(r.fundId):null;return f&&!f.archived&&f.kind==='sinking'?f:null;}
function recEveryText(r){if(r.every==='cycle')return 'Mỗi '+recMonths(r)+' tháng';if(r.every==='year')return 'Ngày '+r.day+'/'+r.month+' hằng năm';return 'Ngày '+r.day+' hằng tháng';}
function recUsed(){var u={};recList().forEach(function(r){Object.keys(r.done||{}).forEach(function(k){var v=r.done[k];if(v&&v!=='skip')u[v]=1;});});return u;}
function recCands(r,occ,lt,used){lt=grpTx(lt);var w=recWin(r,occ);var lo=w.lo,hi=w.hi;var amt=r.amount||0;var tol=w.tol;
 return lt.filter(function(t){if(used[t.id]||t.type!==r.kind||t.date<lo||t.date>hi||Math.abs(t.amount-amt)>tol)return false;return r.kind==='transfer'?(t.toAccountId===r.toAccountId&&t.accountId===r.accountId):t.categoryId===r.categoryId;})
  .map(function(t){return {t:t,s:[t.accountId===r.accountId?0:1,amt?Math.abs(t.amount-amt):0,Math.abs(dayDiff(occ,t.date))]};});}
/* used: các giao dịch đã gắn cho một kỳ khác (mỗi giao dịch chỉ khớp một kỳ) */
function recStatus(r,occ,lt,used){
 used=used||recUsed();var dn=(r.done||{})[occ];if(dn==='skip')return 'skip';
 if(dn&&lt.some(function(t){return t.id===dn;}))return 'done';
 var w=recWin(r,occ);var lo=w.lo,hi=w.hi;var amt=r.amount||0;var tol=w.tol;lt=grpTx(lt);
 var c=lt.filter(function(t){if(used[t.id]||t.type!==r.kind||t.date<lo||t.date>hi||Math.abs(t.amount-amt)>tol)return false;return r.kind==='transfer'?(t.toAccountId===r.toAccountId&&t.accountId===r.accountId):t.categoryId===r.categoryId;});
 if(!c.length)return null;
 c.sort(function(x,y){return ((x.accountId===r.accountId?0:1)-(y.accountId===r.accountId?0:1))||(amt?Math.abs(x.amount-amt)-Math.abs(y.amount-amt):0)||(Math.abs(dayDiff(occ,x.date))-Math.abs(dayDiff(occ,y.date)));});
 used[c[0].id]=1;return 'auto';
}
/* Kỳ định kỳ này còn phải trả: chưa ghi, chưa bỏ qua, chưa có giao dịch khớp */
function recOpen(r,o,lt,used){var dn=(r.done||{})[o];if(dn==='skip'||(dn&&lt.some(function(t){return t.id===dn;})))return false;return !(o<=addDays(todayStr(),recLead(r))&&recStatus(r,o,lt,used));}
function recNext(r){var td=todayStr();var f=r.every!=='cycle'&&validYMD(r.start||'')&&r.start>td?r.start:td;var occ=recOccs(r,f,addDays(r.every==='cycle'&&validYMD(r.due||'')&&r.due>f?r.due:f,400+31*recMonths(r)));var hi=addDays(td,recLead(r));var due=null,lt=null,used=null;
 for(var i=0;i<occ.length;i++){if(r.paused)return occ[i];if(occ[i]<=hi){if(!due)due=recDue().filter(function(x){return x.r&&x.r.id===r.id;}).map(function(x){return x.occ;});if(due.indexOf(occ[i])<0)continue;return occ[i];}
  if(!lt){lt=liveTx();}var dn=(r.done||{})[occ[i]];if(dn==='skip'||(dn&&lt.some(function(t){return t.id===dn;})))continue;return occ[i];} /* kỳ đã ghi, đã bỏ qua hoặc đã có giao dịch khớp thì lấy kỳ sau */
 return '';}
/* Các kỳ trả của khoản vay từ ngày bắt đầu 2.0 (hoặc 35 ngày trước) tới 2 tháng tới; mỗi lần chuyển trả gốc tính cho kỳ sớm nhất chưa trả (trả sớm tối đa 25 ngày) */
function loanInstallments(a){
 var L=a.loan||{};if(!(L.monthly>0)||!(L.payDay>=1))return [];if(!((-(balances()[a.id]||0))>0))return [];
 var td=todayStr();var from=S.settings.v2start||addDays(td,-35);
 var made=localDay(a.createdAt);if(made&&made>from)from=made; /* khoản vay thêm sau: nhắc từ ngày tạo */
 if(validYMD(L.schedFrom||'')&&L.schedFrom>from)from=L.schedFrom; /* lịch trả khai sau: nhắc từ ngày khai */
 if(validYMD(L.startDate||'')&&L.startDate>=from)from=addDays(L.startDate,1);
 var occ=recOccs({day:L.payDay,every:'month'},from,addDays(td,400)).map(function(d){return {date:d,paid:false};});
 var skip=(S.settings.loanSkip||{})[a.id]||{};occ.forEach(function(o){if(skip[o.date]){o.paid=true;o.skip=true;}});
 liveTx().filter(function(t){if(t.type!=='transfer'||t.toAccountId!==a.id||t.date<addDays(from,-25))return false;var f=accById(t.accountId);return !(f&&f.type==='loan');}).sort(function(x,y){return x.date<y.date?-1:x.date>y.date?1:0;}).forEach(function(t){
  var nearSkip=occ.some(function(o){return o.skip&&Math.abs(dayDiff(o.date,t.date))<=7;});var U=occ.filter(function(o){return !o.paid&&(t.inst>0||o.date<=addDays(t.date,nearSkip?56:25));});if(!U.length)return;
  var n=0;
  if(t.inst>0)n=t.inst; /* số kỳ ghi rõ khi trả */
  else{var dd=dayDiff(t.date,U[0].date);var due2=U.length>=2&&U[1].date<=addDays(t.date,dd<0?25:12);var k=0,pr=1;
   if(due2||t.amount>L.monthly*1.1){pr=Math.max(1,L.monthly-Math.round(Math.max(0,-balanceAt(a,addDays(t.date,-1)))*(L.rate||0)/1200));k=Math.round(t.amount/pr);} /* gốc ước tính mỗi kỳ theo dư nợ lúc trả */
   var lv=catByName('expense','lai vay ngan hang');var withInt=!(L.rate>0)||liveTx().some(function(x){return x.type==='expense'&&((t.linkedId&&x.id===t.linkedId)||(lv&&x.categoryId===lv.id&&x.accountId===t.accountId&&(!x.linkedId||x.linkedId===t.id)&&Math.abs(dayDiff(x.date,t.date))<=1));}); /* có ghi kèm lãi (cùng lúc hoặc ghi riêng trong 1 ngày) */
   if(k>=2&&U.length>=k&&U[k-1].date<=addDays(t.date,dd<0?25:12)&&Math.abs(t.amount-k*pr)<=0.1*k*pr)n=k; /* trả gộp: các kỳ tới hạn trong 12 ngày, hoặc 25 ngày khi đang có kỳ quá hạn (xét trước) */
   else if(t.amount<=L.monthly*1.1)n=1; /* một kỳ (kể cả lệch chút do lãi, phí) */
   else if(dd<=7||(dd<=12&&withInt))n=1; /* kỳ kèm trả bớt gốc (kể cả trả bù kỳ quá hạn); sớm 8-12 ngày chỉ khi ghi kèm lãi */
   /* còn lại: trả trước một phần, không tính là trả kỳ */}
  for(var i=0;i<Math.min(n,U.length);i++){U[i].paid=true;U[i].tx=t.id;}});
 return occ;
}
function recDue(){
 var td=todayStr(),hi=addDays(td,3),lo=addDays(td,-35);var st=S.settings.v2start||'';if(st>lo)lo=st;var lt=liveTx();var out=[];var used=recUsed();
 var occs=[];recList().forEach(function(r){if(r.paused)return;recOccs(r,lo,addDays(td,recLead(r))).forEach(function(o){occs.push({r:r,occ:o});});}); /* mỗi khoản nhắc trước số ngày riêng; khoản vay vẫn 3 ngày */
 var open=occs.filter(function(x){var dn=(x.r.done||{})[x.occ];return !(dn==='skip'||(dn&&lt.some(function(t){return t.id===dn;})));});
 /* khoản có số tiền cố định: chọn cặp (kỳ, giao dịch) khớp nhất trên toàn bộ trước */
 var pairs=[];open.forEach(function(x,i){if(!(x.r.amount>0))return;recCands(x.r,x.occ,lt,used).forEach(function(c){pairs.push({i:i,t:c.t,s:c.s});});});
 pairs.sort(function(a,b){for(var k=0;k<3;k++)if(a.s[k]!==b.s[k])return a.s[k]-b.s[k];return 0;});
 var hit={};pairs.forEach(function(p){if(hit[p.i]||used[p.t.id])return;hit[p.i]=1;used[p.t.id]=1;});
 open.forEach(function(x,i){if(x.r.amount>0&&!hit[i])out.push({r:x.r,occ:x.occ,amount:x.r.amount});});
 open.filter(function(x){return !(x.r.amount>0);}).sort(function(a,b){return a.occ<b.occ?-1:a.occ>b.occ?1:0;}).forEach(function(x){if(!recStatus(x.r,x.occ,lt,used))out.push({r:x.r,occ:x.occ,amount:0});});
 out.sort(function(a,b){return a.occ<b.occ?-1:a.occ>b.occ?1:0;});
 loans().forEach(function(a){var li=loanInfo(a);if(!(li.bal>0))return;loanInstallments(a).forEach(function(o){if(!o.paid&&o.date<=hi)out.push({loan:a,occ:o.date,amount:Math.min(li.monthly,li.bal+li.interest)});});});
 return out.sort(function(a,b){return a.occ<b.occ?-1:a.occ>b.occ?1:0;});
}
function localDay(iso){if(!iso)return '';var d=new Date(iso);if(isNaN(d))return '';return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
function recWhen(occ){var dd=dayDiff(todayStr(),occ);return dd<0?'quá '+(-dd)+' ngày':dd===0?'hôm nay':'còn '+dd+' ngày';}
/* Số dư quỹ còn lại cho từng khoản đến hạn, trừ dần theo thứ tự ngày (nhiều khoản cùng một quỹ) */
function recFundRun(l){var run={};return l.map(function(x){var r=x.r;var rf=r&&r.kind==='expense'?recFund(r):null;if(!rf)return null;if(!(rf.id in run))run[rf.id]=fundFree(rf);var fb=run[rf.id];var amt=r.amount>0?r.amount:0;run[rf.id]=Math.max(Math.min(fb,0),fb-amt);return {f:rf,bal:fb,short:amt>0&&amt>fb?amt-Math.max(0,fb):0};});}
function recSpendAccounts(){return S.accounts.filter(function(a){return !a.archived&&a.type!=='loan'&&a.type!=='asset'&&a.type!=='receivable';});}

/* ---------- Cân đối theo tháng ---------- */
function netByMonth(maxMonths){
 var lt=liveTx().slice().sort(function(a,b){return a.date<b.date?-1:a.date>b.date?1:0;});
 var td=todayStr(),cur=td.slice(0,7);var first=lt.length&&lt[0].date.slice(0,7)<cur?lt[0].date.slice(0,7):cur;
 var months=[];var y=Number(first.slice(0,4)),m=Number(first.slice(5,7));for(var g=0;g<600;g++){var k=y+'-'+pad(m);months.push(k);if(k>=cur)break;m++;if(m>12){m=1;y++;}}
 var st0=S.settings.v2start||'';var late=[];var hasHist={};lt.forEach(function(t){if(t.hist){hasHist[t.accountId]=1;if(t.toAccountId)hasHist[t.toAccountId]=1;}});var bal={},types={};S.accounts.forEach(function(a){types[a.id]=a.type;var cd=localDay(a.createdAt);if(st0&&!a.hist&&!hasHist[a.id]&&cd>st0&&(a.openingBalance||0)){bal[a.id]=0;var f1=lt.filter(function(t){return t.accountId===a.id||t.toAccountId===a.id;})[0];late.push({id:a.id,d:f1&&f1.date<cd?f1.date:cd,v:a.openingBalance});}else bal[a.id]=a.openingBalance||0;});
 var pp={};var i=0;var rows=[];
 months.forEach(function(k){var end=k===cur?td:lastOfMonth(k);
  late.forEach(function(x){if(!x.done&&x.d<=end){bal[x.id]+=x.v;x.done=1;}});
  while(i<lt.length&&lt[i].date<=end){var t=lt[i++];
   if(t.type==='transfer'){bal[t.accountId]=(bal[t.accountId]||0)-t.amount;bal[t.toAccountId]=(bal[t.toAccountId]||0)+t.amount;}else bal[t.accountId]=(bal[t.accountId]||0)+flowDir(t)*t.amount;
   if(t.type==='borrow'||t.type==='repay'){var pk=stripVN(t.person||'');pp[pk]=(pp[pk]||0)+(t.type==='borrow'?t.amount:-t.amount);}}
  var o={m:k,end:end,liquid:0,card:0,loans:0,assets:0,net:0};
  Object.keys(bal).forEach(function(id){var b=bal[id]||0,ty=types[id];if(LIQUID[ty])o.liquid+=b;if(ty==='credit'&&b<0)o.card+=-b;if(ty==='loan')o.loans+=-b; /* như metrics: khoản vay dư dương làm giảm tổng vay */if(ty==='asset')o.assets+=b;if(ty!=='receivable')o.net+=b;});
  var pay=0;Object.keys(pp).forEach(function(k2){if(pp[k2]>0)pay+=pp[k2];});o.loans+=pay;o.net-=pay;
  rows.push(o);});
 return maxMonths&&rows.length>maxMonths?rows.slice(-maxMonths):rows;
}

/* ---------- Lương hưu (2.39) ---------- */
/* Hệ số trượt giá cho người hưởng trong năm PEN_HSY, theo Công văn 340/BHXH-CSXH năm 2026 (năm 1994: mọi năm trước 1995). Đầu mỗi năm có bảng mới thì sửa hai dòng này.
   PEN_CAP: lương đóng tối đa, 20 lần mức tham chiếu; PEN_MIN: mức thấp nhất, bằng mức tham chiếu (từ 01/7/2026) */
var PEN_HSY=2026,PEN_HS={1994:5.81,1995:4.91,1996:4.65,1997:4.5,1998:4.18,1999:4.01,2000:4.07,2001:4.09,2002:3.94,2003:3.81,2004:3.54,2005:3.27,2006:3.05,2007:2.81,2008:2.29,2009:2.14,2010:1.96,2011:1.65,2012:1.51,2013:1.42,2014:1.36,2015:1.36,2016:1.32,2017:1.28,2018:1.23,2019:1.2,2020:1.16,2021:1.14,2022:1.11,2023:1.07,2024:1.03,2025:1,2026:1};
var PEN_CAP=50600000,PEN_MIN=2530000;
/* 2.39.1: mức tối đa của các tháng đã qua: 20 lần lương cơ sở (trước đây là lương tối thiểu chung) từ tháng ghi ở cột đầu. Trước 01/2007 chưa có mức tối đa (Nghị định 152/2006) */
var PEN_CAPS=[['2007-01',450],['2008-01',540],['2009-05',650],['2010-05',730],['2011-05',830],['2012-05',1050],['2013-07',1150],['2016-05',1210],['2017-07',1300],['2018-07',1390],['2019-07',1490],['2023-07',1800],['2024-07',2340],['2026-07',2530]];
function penCapAt(ym){var c=Infinity;PEN_CAPS.forEach(function(x){if(x[0]<=ym)c=x[1]*20000;});return c;}
function ymAdd(ym,n){var t=Number(ym.slice(0,4))*12+Number(ym.slice(5,7))-1+n;return Math.floor(t/12)+'-'+pad(t%12+1);}
function ymDiff(a,b){return (Number(b.slice(0,4))-Number(a.slice(0,4)))*12+Number(b.slice(5,7))-Number(a.slice(5,7));}
function ymOk(v){return /^\d{4}-(0[1-9]|1[0-2])$/.test(v||'');}
function ymNow(){return todayStr().slice(0,7);}
/* Tháng đủ tuổi nghỉ hưu, điều kiện làm việc bình thường: nam 62 tuổi từ 2028, nữ 60 tuổi từ 2035 (Điều 169 Bộ luật Lao động) */
function penReach(sex,birth){for(var y=2021;y<2200;y++){var a=sex==='nu'?Math.min(664+4*(y-2021),720):Math.min(723+3*(y-2021),744),m=ymAdd(birth,a);if(Number(m.slice(0,4))<=y)return m;}return '';}
/* Tháng lẻ: 1–6 tháng tính nửa năm, 7–11 tháng tính một năm */
function penYears(n){var y=Math.floor(n/12),l=n%12;return y+(l?l<=6?0.5:1:0);}
function penRate(sex,n){if(n<180)return 0;var y=penYears(n);return Math.min(75,sex==='nu'?45+2*(y-15):y<20?25+y:45+2*(y-20));}
/* Hệ số của năm đóng t khi bắt đầu hưởng ở năm Y; sau năm có bảng thì ước tính theo mức giá cả tăng i */
function penCoef(t,Y,i){var b=PEN_HSY-1,h=t<=b?PEN_HS[Math.max(1994,t)]*Math.pow(1+i,Math.max(0,Y-1-b)):Math.pow(1+i,Math.max(0,Y-1-t));return Math.max(1,Math.round(h*100)/100);}
/* Trợ cấp một lần khi đóng thừa năm, tính bằng số lần mức bình quân. Từ 01/3/2027 tháng lẻ trước tuổi chuyển sang phần sau tuổi */
function penExtra(sex,n,late,start){var o=Math.max(0,n-(sex==='nu'?360:420)),a=Math.min(o,late),b=o-a;if(start>='2027-03'&&a>0){a+=b%12;b-=b%12;}return 0.5*penYears(b)+2*penYears(a);}
/* Thiết lập nằm trong settings.forecast.pen. a: người dùng (năm sinh, tuổi nghỉ dùng chung với Dự báo), b: vợ hoặc chồng */
function penSet(){
 var f=S.settings.forecast||{},p=f.pen||{},n=function(v){return Math.max(0,Number(v)||0);};
 var one=function(q,by,age,nm){q=q||{};by=Math.round(n(by));age=Math.round(n(age));var bm=Math.round(n(q.bm)),o={name:String(q.name||nm),sex:q.sex==='nu'||q.sex==='nam'?q.sex:'',by:by,bm:bm,age:age,w:n(q.w),mode:q.mode==='s'?'s':'q',st:ymOk(q.st)?q.st:'',w0:n(q.w0),gap:Math.round(n(q.gap)),
  segs:(Array.isArray(q.segs)?q.segs:[]).filter(function(s){return s&&ymOk(s.f)&&n(s.w)>0&&(!s.t||ymOk(s.t)&&s.t>=s.f);}).map(function(s){return {f:s.f,t:s.t||'',w:n(s.w)};}).sort(function(x,y){return x.f<y.f?-1:x.f>y.f?1:0;}),net:n(q.net),inB:q.inB!==false};
  o.info=!!(o.sex&&by>=1930&&bm>=1&&bm<=12&&age>=30&&age<=80);o.hist=o.mode==='s'?o.segs.length>0:!!(o.st&&o.w0>0&&o.w>0);
  if(o.info){o.birth=by+'-'+pad(bm);o.stop=ymAdd(o.birth,age*12);o.reach=penReach(o.sex,o.birth);}return o;};
 var a=one(p.a,f.birthY,f.retireAge,'Anh'),b=p.b?one(p.b,p.b.by,p.b.age,'Vợ'):null,ids=function(l){return Array.isArray(l)?l:[];},lim=function(v,d,lo,hi){v=v==null?d:Number(v);return isFinite(v)?Math.max(lo,Math.min(hi,v)):d;};
 return {a:a,b:b,adj:penAdjOf(p.adj),ok:a.info&&a.hist,spend:n(p.spend),med:n(p.med),end:Math.round(lim(p.end,85,65,110)),dw:lim(p.dw,0,-5,5),dp:lim(p.dp,-1,-5,3),acc:ids(p.acc),fund:ids(p.fund),i:n(f.inflPct)/100};
}
/* 2.47: chỉnh từng khoản chi từ tháng cả nhà đã nghỉ (sau N.last), nằm trong pen.adj, khoản gốc giữ nguyên.
   Khóa: b:mã khoản chi lớn, r:mã khoản định kỳ của quỹ, u:mã quỹ (phần chưa biết trước), p:mã quỹ (mức nạp của quỹ chưa khai khoản nào), need, flex (một tổng cho cả nhóm), c:mã hạng mục, l:need và l:flex (phần chưa chia của nhóm).
   m: off là bỏ, num là số khác; a: số tiền; e: mấy năm một lần (chỉ khoản chi lớn lặp lại). Khoản gốc đã xóa thì phần chỉnh không dùng tới */
function penAdjOf(o){var z={};if(o&&typeof o==='object'&&!Array.isArray(o))Object.keys(o).forEach(function(k){var x=o[k]||{},a=Math.max(0,Number(x.a)||0),e=Math.min(50,Math.round(Math.max(0,Number(x.e)||0)));if(x.m==='off'||x.m==='num'&&!a)z[k]={m:'off',a:0,e:0};else if(x.m==='num'&&isFinite(a))z[k]={m:'num',a:a,e:e};});return z;}
/* Mức của khoản k ở tháng ym, v là mức gốc */
function penAmt(N,k,ym,v){var a=N&&ym>N.last?N.C.adj[k]:null;return a?a.a:v;}
/* Tháng cần tiền thật của lần thứ n (tính theo năm) của khoản chi lớn */
function penBigMon(c,n){return c.date?bigShift(c.date,n).slice(0,7):(Number(c.ym.slice(0,4))+n)+c.ym.slice(4);}
/* Khoản chi lớn c có lần nào vào n năm sau lần đã khai không. Đổi nhịp: lấy lần gần nhất trước khi nghỉ cộng nhịp mới; vẫn rơi vào trước khi nghỉ thì lấy đúng tháng đó ở lần đầu từ khi nghỉ; chưa có lần nào thì giữ lần đầu đã khai */
function penBigOn(c,n,N){
 if(n<0)return false;var a=N?N.C.adj['b:'+c.id]:null,old=n===0||(c.every>0&&n%c.every===0);if(!a||penBigMon(c,n)<=N.last)return old;if(a.m==='off')return false;
 var e=c.every>0?a.e||c.every:0;if(!e||e===c.every)return old;var f=Math.max(0,Number(N.last.slice(0,4))-Number(penBigMon(c,0).slice(0,4))-1);while(penBigMon(c,f)<=N.last)f++;
 var s=f>0?Math.max(f,Math.floor((f-1)/c.every)*c.every+e):0;return n>=s&&(n-s)%e===0;
}
/* Mức nạp quỹ sau khi cả nhà nghỉ: đổi theo tỷ lệ chi mỗi năm của các khoản lặp lại đã khai cho quỹ. Quỹ chưa khai khoản nào thì theo mức chỉnh riêng */
function penFundBase(f,N){
 var o=0,z=0,A=N?N.C.adj:{},add=function(k,v,d){o+=v/d;var a=A[k];z+=a?a.a/(a.e||d):v/d;};
 recList().forEach(function(r){if(r.fundId===f.id&&!r.paused&&r.kind==='expense'&&r.amount>0&&recFund(r)){var a=A['r:'+r.id],d=recMonths(r)/12;o+=r.amount/d;z+=(a?a.a:r.amount)/d;}});
 var u=fundUnk(f);if(u){o+=u*12;z+=(A['u:'+f.id]?A['u:'+f.id].a:u)*12;}
 fcSettings().bigs.forEach(function(c){if(c.fundId===f.id&&c.every>0)add('b:'+c.id,c.amount,c.every);});
 return {o:o,z:z};
}
function penFundPer(f,per,N){var b=penFundBase(f,N);if(b.o>0)return b.z===b.o?per:Math.round(per*b.z/b.o);var a=N?N.C.adj['p:'+f.id]:null;return a?a.a:per;}
/* Số tháng và lương đóng theo từng năm. Phần đã đóng: nhập từng giai đoạn, hoặc nhập nhanh thì chia đều từ mức đầu tới mức hiện nay; tháng nào cao hơn mức tối đa lúc đó thì tính bằng mức tối đa. Phần từ tháng sau tới lúc nghỉ: lương hiện nay tăng mỗi năm theo g, không quá mức tối đa */
function penHist(P,i,g){
 var now=ymNow(),y0=Number(now.slice(0,4)),to=P.stop<now?P.stop:now,Y={},n=0,cut=0,late=0,first='',add=function(ym,w,k){var y=ym.slice(0,4);if(ym<=now){var cp=penCapAt(ym);if(w>cp){w=cp;cut=1;}}if(!Y[y])Y[y]={n:0,s:0};Y[y].n+=k;Y[y].s+=w*k;if(!first)first=ym;if(ym>P.reach)late+=k;},m,j;
 if(P.mode==='s')P.segs.forEach(function(x){var e=!x.t||x.t>to?to:x.t;for(m=x.f;m<=e;m=ymAdd(m,1)){add(m,x.w,1);n++;}});
 else if(P.hist&&P.st<=to){var all=ymDiff(P.st,to)+1,sp=Math.max(1,ymDiff(P.st,now)),k=Math.max(0,all-P.gap)/all;for(j=0;j<all;j++)add(ymAdd(P.st,j),P.w0+(P.w-P.w0)*j/sp,k);n=Math.max(0,all-P.gap);}
 var past=n,wz=0;if(P.w>0)for(m=ymAdd(now,1);m<=P.stop;m=ymAdd(m,1)){j=Number(m.slice(0,4))-y0;wz=Math.min(P.w*Math.pow(1+g,j),PEN_CAP*Math.pow(1+i,j));if(wz<P.w*Math.pow(1+g,j))cut=1;add(m,wz,1);n++;}
 return {Y:Y,n:n,past:past,late:Math.round(late),first:first,wz:wz,cut:cut};
}
/* k: −1 thấp, 0 số chính, 1 cao. amt là tiền năm bắt đầu nhận, real là giá hôm nay */
function penCalc(P,k,C){
 var i=C.i,o={P:P,start:ymAdd(P.stop>P.reach?P.stop:P.reach,1),amt:0,real:0,rate:0,avg:0,lump:0,ext:0};
 var h=penHist(P,i,Math.max(-0.5,i+(C.dw+k)/100)),Y=Number(o.start.slice(0,4)),sum=0;Object.keys(h.Y).forEach(function(y){sum+=h.Y[y].s*penCoef(Number(y),Y,i);});
 o.h=h;o.n=h.n;o.miss=Math.max(0,180-h.n);o.gp=Math.max(0,i+(C.dp+k)/100);o.d=Math.max(0,ymDiff(ymNow(),o.start));o.gr=Math.pow(1+i,o.d/12);
 if(h.n>=180){o.avg=sum/h.n;o.rate=penRate(P.sex,h.n);o.calc=o.avg*o.rate/100;o.amt=o.calc;if(h.n>=240&&h.first<'2025-07'){var mn=PEN_MIN*o.gr;if(o.amt<mn){o.amt=mn;o.min=1;}}o.ext=penExtra(P.sex,h.n,h.late,o.start);o.lump=o.ext*o.avg;o.real=o.amt/o.gr;}
 return o;
}
function penAt(c,ym){return !c||!(c.amt>0)||ym<c.start?0:c.amt*Math.pow(1+c.gp,Math.floor(ymDiff(c.start,ym)/12));}
/* Các mốc và mức dùng chung cho màn Lương hưu và Dự báo. first: tháng người đầu tiên nghỉ làm, last: tháng cả hai đã nghỉ */
function penPlan(k,C){
 C=C||penSet();if(!C.ok)return null;var b=budget(),B=C.b&&C.b.info?C.b:null,wB=B&&B.net>0,o={C:C,A:C.a,B:B,cA:penCalc(C.a,k||0,C),cB:B&&B.hist?penCalc(B,k||0,C):null};
 o.netB=wB?B.net:0;o.inB=wB&&B.inB;if(o.inB)o.netB=Math.min(o.netB,b.salary);
 o.first=wB&&B.stop<C.a.stop?B.stop:C.a.stop;o.last=wB&&B.stop>C.a.stop?B.stop:C.a.stop;
 var e1=ymAdd(C.a.birth,C.end*12),e2=B?ymAdd(B.birth,C.end*12):'';o.end=e2>e1?e2:e1;return o;
}
/* Lương còn nhận ở tháng ym. sal: lương ở Ngân sách sau các lần tăng. Lương của vợ chồng chưa nằm trong ngân sách thì chỉ cộng từ lúc người đầu tiên nghỉ làm */
function penWage(N,ym,sal,gr){var s0=budget().salary,nb=N.netB*(N.inB?s0>0?sal/s0:1:gr||1),a=N.inB?sal-nb:sal;return (ym<=N.A.stop?a:0)+(N.netB>0&&ym<=N.B.stop&&(N.inB||ym>N.first)?nb:0);}
/* Khi cả nhà đã nghỉ: trọn Thiết yếu, nửa Linh hoạt, thêm y tế; hoặc mức tự nhập. 2.47: chưa tự nhập tổng thì chỉnh được riêng từng dòng */
/* 2.48: Thiết yếu, Linh hoạt chỉnh tới từng hạng mục. Mức gốc của hạng mục là mức đặt ở Ngân sách, chưa đặt thì lấy số thường chi; hạng mục chi từ quỹ đã tính ở quỹ nên không có ở đây. Danh sách được giữ trên C để khỏi tính lại từng tháng */
var PEN_S={need:1,flex:0.5};
function penCats(C){
 if(C.cats)return C.cats;var o={need:[],flex:[]},it=budget().items,u=usualSpend().v;
 S.categories.forEach(function(c){if(c.kind!=='expense'||c.archived||catFund(c))return;var n=catAttr(c).need;if(n!=='NO')o[n==='TY'?'need':'flex'].push({id:c.id,v:it[c.id]||u[c.id]||0,plan:it[c.id]>0});});return C.cats=o;
}
/* Một nhóm sau khi nghỉ. Các hạng mục cộng lại quá mức của nhóm thì bớt đều cho vừa, còn thiếu thì là phần chưa chia. Khoản chi sẽ thay đổi (cap.by) trừ thẳng vào hạng mục của nó. v: mức khi Giữ (Linh hoạt đã lấy một nửa); số tự nhập dùng nguyên */
function penGrp(C,g,cap){
 var s=PEN_S[g],G=cap[g],by=cap.by||{},A=C.adj,sum=0,n=0,t=0,l=penCats(C)[g].map(function(x){var v=Math.max(0,x.v-(by[x.id]||0));sum+=v;return {k:'c:'+x.id,id:x.id,v:v,plan:x.plan};}),q=sum>G?G/sum:1;
 l.forEach(function(x){x.b=x.v*q;x.v=x.b*s;});var lb=q<1?0:Math.max(0,G-sum);l.push({k:'l:'+g,id:'',b:lb,v:lb*s});
 l.forEach(function(x){var a=A[x.k];if(a)n++;t+=a?a.a:x.v;});return {l:l,n:n,q:q,sum:sum,t:A[g]?A[g].a:n?t:G*s};
}
function penItem(C){return Object.keys(C.adj).some(function(k){return /^[cl]:/.test(k);});}
function penSpend(C,cap){var n=cap.need,f=cap.flex*0.5,t=n+f;if(C.spend>0){var q=t>0?C.spend/t:0;n=t>0?n*q:C.spend;f=t>0?f*q:0;}else{var it=penItem(C);if(C.adj.need)n=C.adj.need.a;else if(it)n=penGrp(C,'need',cap).t;if(C.adj.flex)f=C.adj.flex.a;else if(it)f=penGrp(C,'flex',cap).t;}return {need:n+C.med,flex:f};}
function penCap(ym){var b=budget(),c={need:b.need,flex:b.flex,by:{}};fcSettings().changes.forEach(function(x){if(x.ym<=ym)fcCut(c,x);});return c;}
/* Khoản lặp lại ngoài Thiết yếu và Linh hoạt, tính đều mỗi tháng: khoản chi lớn, khoản định kỳ trả từ quỹ, phần chưa biết trước của quỹ. C: tính theo các mức đã chỉnh cho lúc cả nhà nghỉ */
function penRep(C){
 var A=C?C.adj:{},t=0,v=function(k,x){return A[k]?A[k].a:x;};
 fcSettings().bigs.forEach(function(c){var a=A['b:'+c.id];if(c.every>0)t+=v('b:'+c.id,c.amount)/(a&&a.e||c.every)/12;});recList().forEach(function(r){if(!r.paused&&r.kind==='expense'&&r.amount>0&&recFund(r))t+=v('r:'+r.id,r.amount)/recMonths(r);});liveFunds().forEach(function(f){var u=fundUnk(f);t+=u?v('u:'+f.id,u):0;});return t;
}
/* Chạy từng tháng của cả nhà từ lúc người đầu tiên nghỉ làm, giá hôm nay. need: mức thiếu cộng dồn lớn nhất, tức là tiền cần có lúc đó */
function penHouse(k,C){
 var N=penPlan(k,C);if(!N)return null;C=N.C;var now=ymNow(),b=budget(),rep0=penRep(),rep1=penRep(C),i=C.i,L=loans().map(function(a){var l=a.loan||{},z=loanInfo(a);return {bal:Math.max(0,z.bal||0),r:(l.rate||0)/1200,pay:l.monthly||0};}),ones=fcSettings().bigs.filter(function(c){return !c.every;});
 var from=ymAdd(N.first,1);if(from<now)from=now;var cum=0,low=0,ys=[],by={},lp=0,okF='',okT='',run='',rn=0;
 for(var m=ymAdd(now,1),d=1;m<=N.end;m=ymAdd(m,1),d++){
  var g=Math.pow(1+i,d/12),loan=0;L.forEach(function(x){if(x.bal>0&&x.pay>0){var it=x.bal*x.r,q=Math.min(x.pay,x.bal+it);x.bal-=q-it;loan+=q;}});
  if(m<from)continue;loan/=g;lp+=loan;
  var c=penCap(m);if(m>N.last)c=penSpend(C,c);var w=penWage(N,m,b.salary),pa=penAt(N.cA,m)/g,pb=penAt(N.cB,m)/g,out=c.need+c.flex+(m>N.last?rep1:rep0)+loan;
  [N.cA,N.cB].forEach(function(x){if(x&&x.lump>0&&x.start===m)cum+=x.lump/g;});ones.forEach(function(x){if(x.ym===m)cum-=penAmt(N,'b:'+x.id,penBigMon(x,0),x.amount);});
  cum+=w+pa+pb-out;if(cum<low)low=cum;if(m>N.last){if(pa+pb>0&&pa+pb>=out-5e4){if(!rn++)run=m;if(!okF)okF=m;else if(okT&&rn>12){okF=run;okT='';}}else{rn=0;if(okF&&!okT)okT=m;}} /* okF: tháng đầu lương hưu đủ chi sau khi mọi người đã nghỉ; okT: tháng thiếu lại nếu có. Thiếu rồi đủ lại hơn 12 tháng liền (người thứ hai có lương hưu) thì lấy đợt sau; ngắn hơn chỉ là do lương hưu mỗi năm mới tăng một lần */
  var y=m.slice(0,4);if(!by[y]){by[y]={y:y,n:0,w:0,pa:0,pb:0,out:0};ys.push(by[y]);}var z=by[y];z.n++;z.w+=w;z.pa+=pa;z.pb+=pb;z.out+=out;}
 ys.forEach(function(z){['w','pa','pb','out'].forEach(function(q){z[q]/=z.n;});});
 var full=ymAdd(N.last,1);[N.cA,N.cB].forEach(function(c){if(c&&c.amt>0&&c.start>full)full=c.start;}); /* 2.44: chỉ chờ người thật sự có lương hưu */var gf=Math.pow(1+i,Math.max(0,ymDiff(now,full))/12),cf=penSpend(C,penCap(full));
 return {N:N,need:-low,ys:ys,from:from,rep:rep1,full:full,okFrom:okF,okTo:okT,pen:(penAt(N.cA,full)+penAt(N.cB,full))/gf,cap:penCap(full),sp:cf,out:cf.need+cf.flex+rep1,left:cum,loan:lp,mon:Math.max(0,ymDiff(now,from))};
}
/* Tiền đã để dành. Tiền trong quỹ nằm sẵn trong tài khoản nên không cộng hai lần. Tài khoản đã chọn: bớt phần đang giữ cho các quỹ không chọn (cut) khi tổng tiền không đủ cho cả hai */
function penHave(C){var bal=balances(),a=0,g=0,q=0,all=0,oth=0;S.accounts.forEach(function(x){if(x.archived)return;var v=Math.max(0,bal[x.id]||0),on=C.acc.indexOf(x.id)>=0;if(LIQUID[x.type]){all+=v;if(on)a+=v;}else if(x.type==='asset'&&on)g+=v;});liveFunds().forEach(function(f){var v=Math.max(0,fundBalance(f));if(C.fund.indexOf(f.id)>=0)q+=v;else oth+=v;});var u=Math.min(a,Math.max(0,all-oth));return {v:Math.max(u,q)+g,cut:a-u};}

/* ---------- Màn Lương hưu ---------- */
function penYm(n){var y=Math.floor(n/12),l=n%12;return (y?y+' năm':'')+(l?(y?' ':'')+l+' tháng':y?'':'0 tháng');}
function ymT(ym){return Number(ym.slice(5,7))+'/'+ym.slice(0,4);}
function penSg(v){return (v<0?'+':v>0?'−':'')+String(Math.abs(v)).replace('.',',')+' điểm %';}
function penRel(d){return d?(d>0?'nhanh hơn':'chậm hơn')+' giá cả '+String(Math.abs(d)).replace('.',',')+' điểm %':'bằng giá cả';}
function penRange(a,b){a=milT(a);b=milT(b);return a===b?a:a+' đến '+b;}

/* ---- Nhập liệu ---- */
function penNm(P){return esc(/^(Vợ|Chồng)$/.test(P.name)?P.name.toLowerCase():P.name);}
function penRaw(k){return Object.assign({},((S.settings.forecast||{}).pen||{})[k]||{});}
function penYmF(k,l,ym,opt){return [{key:k+'m',label:l+': tháng',type:'select',value:ym?String(Number(ym.slice(5,7))):'',options:(opt?[['',opt]]:[['','Chọn']]).concat(FCM.map(function(i){return [String(i),'Tháng '+i];}))},{key:k+'y',label:l+': năm',type:'number',value:ym?ym.slice(0,4):''}];}
/* 2.39.2: dán một lần nhiều giai đoạn, ví dụ "01/2015 - 06/2016: 8.000.000". Cuối là "nay", tiền là "tối đa" cũng được */
function penParse(txt){
 var re=/(?:từ\s*)?(?:tháng\s*)?(\d{1,2})\/(\d{4})\s*(?:-|–|—|đến|tới)\s*(?:tháng\s*)?(?:(\d{1,2})\/(\d{4})|nay)\s*[:=]?\s*(\d[\d.,]*|mức tối đa|tối đa|trần)/gi,l=[],now=ymNow(),bad='',m,t=String(txt||'').normalize('NFC').replace(/[\u200B-\u200D\u2060\uFEFF]/g,''),w,f,e,n;
 while((m=re.exec(t))){f=m[2]+'-'+pad(Number(m[1]));e=m[3]?m[4]+'-'+pad(Number(m[3])):'';n=m[5].replace(/[.,]+$/,'');w=/^\d/.test(n)?digits(n):PEN_CAP;
  if(!ymOk(f)||(e&&!ymOk(e))||f>now||e>now||(e&&e<f)||f<'1960-01')bad=bad||'Tháng chưa đúng ở "'+m[0].trim()+'"';else if(/^\d/.test(n)&&!/^(\d+|\d{1,3}([.,]\d{3})+)$/.test(n))bad=bad||'Số tiền chưa rõ ở "'+m[0].trim()+'", ghi kiểu 8.000.000';else if(w<1e5)bad=bad||'Số tiền quá nhỏ ở "'+m[0].trim()+'", cần nhập đủ số không';else if(!/^\d/.test(m[5])&&f<'2007-01')bad=bad||'Trước 01/2007 chưa có mức tối đa, cần nhập số tiền';l.push({f:f,t:e,w:w});}
 var left=t.replace(re,'').replace(/(^|\n)\s*[-•*]\s*(?=\n|$)/g,'').replace(/đồng|vnd|vnđ|[đ;,.\s]/gi,'');if(!bad&&left)bad='Không đọc được đoạn "'+left.slice(0,30)+'"';if(!bad&&!l.length)bad='Chưa có giai đoạn nào';
 l.sort(function(a,b){return a.f<b.f?-1:a.f>b.f?1:0;});return {l:l,bad:bad};
}
function penOver(l){for(var i=1;i<l.length;i++)if((l[i-1].t||ymNow())>=l[i].f)return 'Trùng tháng: '+ymT(l[i].f)+' nằm trong giai đoạn từ '+ymT(l[i-1].f);return '';}

/* ---------- Dự báo dòng tiền ---------- */
/* 2.6: hai khoản thưởng: Tết (tháng 12–2) và khoản khác trong năm (tháng 3–11), mỗi khoản nhận lại hằng năm. Dữ liệu bản trước chỉ có bonus, bonusMonth: xếp vào khoản hợp với tháng đã chọn. */
function fcSettings(){var f=S.settings.forecast||{};var n=function(v){return Math.max(0,Number(v)||0);};var isTet=function(m){return m===12||m===1||m===2;};
 var tet=n(f.tet),tm=Number(f.tetMonth),oth=n(f.oth),om=Number(f.othMonth);
 if(f.tet==null&&f.oth==null&&n(f.bonus)>0){var m=Number(f.bonusMonth)||2;if(isTet(m)){tet=n(f.bonus);tm=m;}else{oth=n(f.bonus);om=m;}}else if(f.tetMonth==null&&Number(f.bonusMonth)===12)tm=12;
 /* 2.11: tăng lương định kỳ, khoản chi đổi mức từ một kỳ lương (ym = năm-tháng), giá cả tăng, xem tới năm nghỉ hưu */
 var ym=function(v){return /^\d{4}-(0[1-9]|1[0-2])$/.test(v||'');},cyc=Number(f.cycles)||12,by=n(f.birthY),ra=n(f.retireAge),ry=by>0&&ra>0&&by+ra>=parseYMD(todayStr()).getFullYear()?by+ra:0,rt=f.span==='retire'&&ry>0,lf=f.span==='life'&&penSet().ok;
 return {tet:tet,tetMonth:isTet(tm)?tm:1,oth:oth,othMonth:om>=3&&om<=11?om:8,cycles:cyc,span:lf?'life':rt?'retire':String(cyc),retireY:rt?ry:0,life:lf,ry:ry,birthY:by,retireAge:ra,raisePct:n(f.raisePct),raiseEvery:Math.max(1,Math.round(n(f.raiseEvery)))||1,raiseYm:ym(f.raiseYm)?f.raiseYm:'',inflPct:n(f.inflPct),
  /* 2.12: khoản chi lớn theo năm. amount theo giá hôm nay, ym = lần tới, every = mấy năm một lần (0: chỉ một lần), fundId = quỹ trả ('' là tiền dư). 2.17: date = ngày cần tiền (ym suy ra từ đó), flex = thiếu tiền thì hoãn được */
  bigs:(Array.isArray(f.bigs)?f.bigs:[]).filter(function(c){return c&&c.id&&ym(c.ym)&&n(c.amount)>0;}).map(function(c){return {id:c.id,name:String(c.name||''),amount:n(c.amount),every:Math.min(50,Math.round(n(c.every))),ym:validYMD(c.date)?bigYm(c.date):c.ym,date:validYMD(c.date)?c.date:'',flex:!!c.flex,fundId:c.fundId||''};}),
  changes:(Array.isArray(f.changes)?f.changes:[]).filter(function(c){return c&&c.id&&ym(c.ym);}).map(function(c){return {id:c.id,name:String(c.name||''),before:n(c.before),after:n(c.after),ym:c.ym,cat:c.cat||''};}).sort(function(a,b){return a.ym<b.ym?-1:a.ym>b.ym?1:0;})};}
/* Lãi thẻ một kỳ trên phần còn thiếu: trả thẻ lãi cao trước nên phần còn nợ nằm ở thẻ lãi thấp; phần vượt quá nợ hôm nay tính theo lãi bình quân. Thẻ chưa khai lãi suất dùng mức ước tính. */
function cardRates(bal){var l=cards(true).filter(function(a){return (bal[a.id]||0)<0;}).map(function(a){var r=Number(a.card&&a.card.apr)||0;return {name:a.name,debt:-bal[a.id],apr:r||CARD_APR_DEFAULT,est:!r};}).sort(function(x,y){return x.apr-y.apr;});
 var t=0,w=0;l.forEach(function(x){t+=x.debt;w+=x.debt*x.apr;});return {list:l,avg:t>0?w/t:0,main:mainCard()};}
/* Thẻ sẽ gánh phần thiếu mới: thẻ quẹt nhiều nhất trong 180 ngày qua; chưa quẹt thẻ nào thì lấy thẻ lãi cao nhất. Không có thẻ nào thì null */
function mainCard(){var td=todayStr(),lo=addDays(td,-180),w={};liveTx().forEach(function(t){if(t.type==='expense'&&t.date>lo&&t.date<=td)w[t.accountId]=(w[t.accountId]||0)+t.amount;});
 var l=cards().map(function(a){var r=Number(a.card&&a.card.apr)||0;return {name:a.name,apr:r||CARD_APR_DEFAULT,est:!r,use:w[a.id]||0};}).sort(function(x,y){return y.use-x.use||y.apr-x.apr;});return l[0]||null;}
function cardInterest(R,owe,days){var rem=owe,s=0;R.list.forEach(function(x){var u=Math.min(rem,x.debt);s+=u*x.apr;rem-=u;});s+=rem*(R.main?R.main.apr:R.avg);return Math.round(s/1200*days/30);}
/* Trừ (cut > 0) hoặc cộng thêm (cut < 0) một khoản chi đổi mức vào ngân sách: đúng nhóm của hạng mục trước, hết mới sang nhóm kia */
/* o.by (nếu có) nhớ mỗi hạng mục đã đổi bao nhiêu, cho phần chỉnh khi nghỉ hưu */
function fcBy(o,c){if(o.by&&c.cat)o.by[c.cat]=(o.by[c.cat]||0)+c.before-c.after;}
function fcCut(o,c){fcBy(o,c);var cut=c.before-c.after,lh=c.cat&&catById(c.cat)&&catAttr(catById(c.cat)).need==='LH',a=lh?'flex':'need',z=lh?'need':'flex';var over=Math.max(0,cut-o[a]);o[a]=Math.max(0,o[a]-cut);o[z]=Math.max(0,o[z]-over);return o;}
/* 2.16: mức chi thật mỗi kỳ, tính từ tối đa 6 kỳ đã xong gần nhất, không gồm chi từ quỹ. Chưa đủ 3 kỳ thì ok = false, dự báo dùng ngân sách.
   2.19: lấy mức ở giữa (trung vị) của TỔNG từng kỳ rồi chia về Thiết yếu, Linh hoạt theo tỷ lệ hai mức ở giữa riêng; cộng hai mức riêng thường ra số cao hơn thật.
   Khoản lớn, lâu lâu mới có (RARE_MIN trở lên và từ 2 lần mức ở giữa của hạng mục đó ở các kỳ khác, gặp ở dưới 3 kỳ) không lặp lại mỗi kỳ mà gom thành số trung bình (rare), chỉ cộng vào khi bật forecast.rareOn.
   kind[id]: 'k' tính mỗi kỳ, 'r' lâu lâu mới có, 'x' bỏ hẳn, 'd' đã tính riêng (khoản định kỳ từ quỹ, khoản chi lớn, khoản đang tạm dừng). Lựa chọn của người dùng (keepTx, rareTx, skipTx) luôn thắng.
   Khoản chi đã đổi mức (ví dụ học phí giảm): các kỳ trước ngày đổi được tính lại theo mức mới (shifts: các lần đổi đã khép lại) */
var RARE_MIN=3e6;
/* Đã tính riêng: đúng hạng mục và số tiền (lệch tới 10%) của khoản định kỳ trả từ quỹ hoặc đang tạm dừng; hoặc cùng tên với khoản chi lớn đã khai */
function fcCounted(t){var a=t.amount,c=catById(t.categoryId),n=c?stripVN(c.name):'';
 return recList().some(function(r){return r.kind==='expense'&&(r.fundId||r.paused)&&r.categoryId===t.categoryId&&Math.abs(a-r.amount)<=r.amount*0.1;})||!!n&&fcSettings().bigs.some(function(x){var m=stripVN(x.name);return !!m&&(m.indexOf(n)>=0||n.indexOf(m)>=0);});}
function rareKinds(ps){
 var f=S.settings.forecast||{},auto={},kind={},by={},bd=bDater(),big=[];
 if(ps.length>=4){liveTx().forEach(function(t){if(t.type!=='expense'||t.fundId||t.overFund||txNeed(t)==='NO')return;var d=bd(t);for(var i=0;i<ps.length;i++)if(d>=ps[i].from&&d<=ps[i].to){var c=t.categoryId||'none',a=by[c]||(by[c]=ps.map(function(){return 0;}));a[i]+=t.amount;if(t.amount>=RARE_MIN)big.push({t:t,c:c,i:i});return;}});
  var hits={};big=big.filter(function(x){return x.t.amount>=2*quant(by[x.c].filter(function(v,k){return k!==x.i;}),0.5);});
  big.forEach(function(x){(hits[x.c]||(hits[x.c]={}))[x.i]=1;});big.forEach(function(x){if(Object.keys(hits[x.c]).length<3)auto[x.t.id]=fcCounted(x.t)?'d':'r';});}
 /* 2.48: dấu Không thường xuyên (của khoản, hoặc của hạng mục) cũng là lâu lâu mới có; khoản tự tắt dấu thì tính mỗi kỳ. Hạng mục đang có khoản chi sẽ thay đổi là chi đều mỗi kỳ, dấu của hạng mục không tính, để khỏi trừ hai lần */
 var ch={};(Array.isArray(f.shifts)?f.shifts:[]).concat(fcSettings().changes).forEach(function(c){if(c.cat)ch[c.cat]=1;});
 if(ps.length)liveTx().forEach(function(t){if(t.type!=='expense'||t.fundId||t.overFund||txNeed(t)==='NO')return;if(t.freq==='TX'){if(auto[t.id]==='r')delete auto[t.id];return;}
  if(txFreq(t)!=='KTX'||(!t.freq&&ch[t.categoryId]))return;var d=bd(t);if(ps.some(function(p){return d>=p.from&&d<=p.to;}))auto[t.id]=fcCounted(t)?'d':'r';});
 Object.keys(auto).forEach(function(id){kind[id]=auto[id];});[['rareTx','r'],['keepTx','k'],['skipTx','x']].forEach(function(q){(Array.isArray(f[q[0]])?f[q[0]]:[]).forEach(function(id){kind[id]=q[1];});});return {auto:auto,kind:kind};
}
function realSpend(){
 var f=S.settings.forecast||{},cy=cycleAt(),pa=fullPrev(cy,12),ps=pa.slice(0,6),pb=pa.slice(6),K=rareKinds(ps),skip={},o={ok:ps.length>=3,n:ps.length,ps:ps,kind:K.kind,auto:K.auto,rare:0,rareN:0,rareOn:!!f.rareOn,cut:0,cutN:0,pa:pa};if(!ps.length)return o;
 if(pb.length){var K2=rareKinds(pb);Object.keys(K2.kind).forEach(function(id){if(!(id in K.kind)){K.kind[id]=K2.kind[id];}});Object.keys(K2.auto).forEach(function(id){K.auto[id]=K2.auto[id];});} /* 2.48: khoản lâu lâu mới có chia đều tới 12 kỳ, để khoản đóng một năm một lần không bị tính gấp đôi hay sót */
 Object.keys(K.kind).forEach(function(id){if(K.kind[id]!=='k')skip[id]=1;});
 var sk2=Object.assign({},skip);liveTx().forEach(function(t){if(t.overFund)sk2[t.id]=1;}); /* phần chi vượt quỹ là khoản bất thường, không tính vào mức chi thường */
 var cs=cycleSums(ps,0,sk2),day=function(c){return clampDay(Number(c.ym.slice(0,4)),Number(c.ym.slice(5,7)),budget().payDay);},st=fcStart(cy);
 var ch=(Array.isArray(f.shifts)?f.shifts:[]).concat(fcSettings().changes.filter(function(c){return day(c)<st;}));
 o.rows=cs.map(function(x,i){var z={need:x.TY,flex:x.LH};ch.forEach(function(c){if(dayDiff(ps[i].from,day(c))>10)fcCut(z,c);});return {from:ps[i].from,to:ps[i].to,TY:z.need,LH:z.flex,rare:0};});
 var mid=function(fn){return quant(o.rows.map(fn),0.5);},rd=function(v){return Math.round(v/1000)*1000;};
 var mt=mid(function(x){return x.TY;}),ml=mid(function(x){return x.LH;}),all=mid(function(x){return x.TY+x.LH;});o.base=rd(all);o.TY=mt+ml>0?rd(all*mt/(mt+ml)):0;o.LH=o.base-o.TY;
 var bd=bDater(),rt={TY:0,LH:0};liveTx().forEach(function(t){var k=t.type==='expense'&&!t.fundId&&!t.overFund&&skip[t.id]?K.kind[t.id]:'',n=k?txNeed(t):'NO';if(n==='NO')return;var d=bd(t);
  for(var i=0;i<pa.length;i++)if(d>=pa[i].from&&d<=pa[i].to){if(k==='r'){if(o.rows[i])o.rows[i].rare+=t.amount;rt[n==='TY'?'TY':'LH']+=t.amount;o.rareN++;}else if(i<ps.length){o.cut+=t.amount;o.cutN++;}return;}});
 var ra=rd(rt.TY/pa.length),rb=rd(rt.LH/pa.length);o.rare=ra+rb;if(o.rareOn){o.TY+=ra;o.LH+=rb;}return o;
}
function forecast(opt){return withHz(planLim(),function(){return forecastIn(opt);});}
function forecastIn(opt){
 var b=budget();var fs=fcSettings();var td=todayStr();var m=metrics();var bal=balances();var cy=cycleAt(td);var st=budgetStatus(cy);
 /* opt.noBonus: không có thưởng; opt.per: mức nạp thử của từng quỹ; opt.big: thử giảm tiền hoặc lùi ngày một khoản chi lớn; opt.span: khoảng xem khác với mức đã lưu */
 if(opt&&opt.noBonus){fs.tet=0;fs.oth=0;}if(opt&&opt.big)fs.bigs=fs.bigs.map(function(c){return c.id===opt.big.id?Object.assign({},c,opt.big.set):c;});if(opt&&opt.span){fs.span=opt.span;fs.retireY=opt.span==='retire'?fs.ry:0;fs.life=opt.span==='life'&&penSet().ok;fs.cycles=Number(opt.span)||fs.cycles;}
 var perOf=function(f){return opt&&opt.per&&opt.per[f.id]!=null?opt.per[f.id]:f.perCycle||0;};
 var L=loans().map(function(a){var Lx=a.loan||{};var li=loanInfo(a);return {a:a,bal:Math.max(0,-(bal[a.id]||0)),r:(Lx.rate||0)/1200,pay:Lx.monthly||0,day:Lx.payDay||0,next:li.next};});
 var R=cardRates(bal);var cardInt=0;var outE=0,outF=0; /* tiền dư đưa vào quỹ khẩn cấp, quỹ khác trong một kỳ */
 var interestPaid=0;
 var lim=cy.late&&addDays(td,7)>cy.to?addDays(td,7):cy.to; /* lương về trễ: các kỳ trả vay trong 7 ngày tới trả từ tiền hiện có, như phần giữ tiền */
 var payCur=function(){var s=0;L.forEach(function(x){if(!(x.pay>0)||!x.day)return;var ins=loanInstallments(x.a);ins.forEach(function(o){if(o.paid||o.date>lim||x.bal<=0)return;var it=Math.round(x.bal*x.r);var p=Math.min(x.pay,x.bal+it);x.bal=Math.max(0,x.bal-(p-it));s+=p;interestPaid+=it;});x.done={};ins.forEach(function(o){if(o.paid&&o.date>lim)x.done[o.date]=1;});var nx=ins.filter(function(o){return !o.paid&&o.date>lim;})[0];x.next=nx?nx.date:(recOccs({day:x.day,every:'month'},addDays(lim,1),addDays(lim,45))[0]||''); /* kỳ đã trả sớm sau cuối kỳ không trừ lại */});return s;}; /* các kỳ chưa trả tới cuối kỳ hiện tại, như phần giữ tiền */
 var lpay=[];var payLoans=function(from,to){var s=0;lpay=[];L.forEach(function(x){if(!(x.pay>0)||!x.day||!x.next)return;while(x.next&&x.next<=to){if(x.next>=from&&x.bal>0&&!(x.done&&x.done[x.next])){var it=Math.round(x.bal*x.r);var p=Math.min(x.pay,x.bal+it);x.bal=Math.max(0,x.bal-(p-it));s+=p;interestPaid+=it;lpay.push({id:x.a.id,date:x.next,amt:p});}x.next=nextMonthDay(x.next,x.day);}});return s;};
 var em=emergencyFund();var E=em?fundBalance(em):0,Et=emTarget(em);var emAdd=function(x){var b0=Math.max(0,E);E+=x;var u=Math.max(0,E)-b0;free-=u;outE+=u;}; /* quỹ khẩn cấp đang âm: tính như quỹ khác */
 var sinks=liveFunds().filter(function(f){return f.kind!=='emergency';}).map(function(f){return {f:f,per:perOf(f),bal:fundBalance(f),md:fundMode(f),target:f.target||0,u:fundUnk(f),aj:0};});
 /* khoản định kỳ chi từ quỹ: trừ vào quỹ khi đến hạn; quỹ thiếu thì lấy phần thiếu từ tiền dư */
 var recF=recList().filter(function(r){return !r.paused&&r.kind==='expense'&&r.amount>0&&recFund(r);});var sinkOf=function(id){return sinks.filter(function(x){return x.f.id===id;})[0]||null;};
 var lt0=liveTx(),used0=recUsed();var ooc={},openOcc=function(r,o){var k=r.id+'|'+o;return k in ooc?ooc[k]:ooc[k]=recOpen(r,o,lt0,used0);}; /* 2.44: nhớ kết quả của từng kỳ. recOpen đánh dấu giao dịch đã khớp, hỏi lại lần hai thì khoản đã trả sớm bị coi là chưa trả */
 var recAmt=function(r,o){return penAmt(PN,'r:'+r.id,o.slice(0,7),r.amount);};
 var dueList=function(from,to){var out=[];recF.forEach(function(r){var sk=sinkOf(r.fundId);if(!sk)return;recOccs(r,from,to).forEach(function(o){if(!openOcc(r,o))return;var a=recAmt(r,o);if(a>0)out.push({r:a===r.amount?r:Object.assign({},r,{amount:a}),s:sk,occ:o});});});return out.sort(function(a,b){return a.occ<b.occ?-1:a.occ>b.occ?1:0;});};
 var payDues=function(l){var sh=0,tot=0;l.forEach(function(x){tot+=x.r.amount;var u=x.r.amount-Math.max(0,x.s.bal);x.s.bal-=x.r.amount;if(u>0){sh+=u;x.short=u;x.s.bal=Math.min(0,x.s.bal+x.r.amount);}});return {sh:sh,tot:tot};}; /* quỹ thiếu bao nhiêu lấy từ tiền dư bấy nhiêu */
 var sinkAdd=function(s,x){var b0=Math.max(0,s.bal);s.bal+=x;var u=Math.max(0,s.bal)-b0;free-=u;outF+=u;s.of=(s.of||0)+u;s.got=(s.got||0)+x;}; /* nạp vào quỹ đang âm: phần bù âm không làm giảm tiền dư (tiền đó đã chi trước rồi) */
 /* 2.12: khoản chi lớn: quỹ được chọn trả trước (không để quỹ âm), phần thiếu lấy từ tiền dư. Trừ sau khoản định kỳ gắn quỹ; cùng kỳ thì theo ngày, rồi theo thứ tự đã thêm */
 var PN=penPlan(0); /* 2.47: khoản đã chỉnh cho lúc nghỉ hưu đổi theo tháng tới hạn thật; phần chưa biết trước và mức nạp quỹ đổi theo kỳ lương */
 var start=fcStart(cy),ymDay=function(ym){return clampDay(Number(ym.slice(0,4)),Number(ym.slice(5,7)),b.payDay);};
 var bigs=fs.bigs.map(function(c,i){var d=ymDay(c.ym);return {c:c,i:i,d:d,past:d<start,s:sinkOf(c.fundId),date:'',n:0,tot:0};});
 var bigOcc=function(x,lo,hi){var y0=Number(x.c.ym.slice(0,4)),m0=Number(x.c.ym.slice(5,7));for(var y=Math.max(y0,Number(lo.slice(0,4)));y<=Number(hi.slice(0,4));y++){if(!penBigOn(x.c,y-y0,PN))continue;var d=clampDay(y,m0,b.payDay);if(d>=lo&&d<=hi)return d;}return '';};
 /* Số tiền của lần tới hạn ngày d (ngày lương của kỳ); khoản lặp lại phải hoãn tới kỳ at mới trả thì theo mức lúc trả. Khoản một lần có ngày trước khi nghỉ thì không thuộc phần chỉnh, giống ở penHouse và màn Chi khi nghỉ hưu */
 var bigAmt=function(x,d,at){var m=penBigMon(x.c,Number(d.slice(0,4))-Number(x.c.ym.slice(0,4))),t=x.c.every?(at||'').slice(0,7):'';return penAmt(PN,'b:'+x.c.id,t>m?t:m,x.c.amount);};
 var bigGr=function(k){return Math.pow(1+fs.inflPct/100,k/12);};
 /* Khoản hoãn được mà quỹ của nó và tiền dư không đủ thì dời sang kỳ sau, thử lại mỗi kỳ; tới lần kế tiếp mà vẫn chưa chi thì gộp làm một.
    Quỹ đủ nhưng kỳ này đang thiếu tiền cho khoản khác (ngoài số ow đã âm từ trước, sau khi thôi nạp quỹ) thì cũng hoãn, để dành quỹ đó bù phần thiếu */
 var payBigs=function(l,g,at,ow){var o={tot:0,free:0,list:[],wait:[]},short=function(){return -(free+U-o.free)-ow>sinks.reduce(function(t,s){return t+Math.min(s.dep||0,Math.max(0,s.bal));},0);};bigs.forEach(function(x){if(x.wait&&!l.some(function(q){return q.x===x;}))l.push({x:x,d:x.wait});});l.forEach(function(q){var x=q.x;if(x.wait&&q.d!==x.wait){x.wait='';if(x.def&&!x.def.to){x.def.to=at;x.def.mg=1;}}});
  l.sort(function(x,y){return (x.x.c.flex?1:0)-(y.x.c.flex?1:0)||(x.d<y.d?-1:x.d>y.d?1:x.x.i-y.x.i);}).forEach(function(q){var x=q.x,a=Math.round(bigAmt(x,q.d,at)*g);if(!(a>0)){if(x.wait){x.wait='';if(x.def&&!x.def.to)x.def.off=at;}return;}var fb=x.s?Math.max(0,x.s.bal):0,u=Math.min(a,fb);
   if(x.c.flex&&(a-u>Math.max(0,free-o.free)||short())){if(!x.wait){x.wait=q.d;if(!x.def)x.def={date:at,to:''};}o.wait.push({name:x.c.name,amt:a,id:x.c.id,fid:x.c.fundId,fund:u,fb:fb,fn:x.s?x.s.f.name:''});return;}
   if(x.wait){if(x.def&&!x.def.to)x.def.to=at;x.wait='';}
   if(u)x.s.bal-=u;o.tot+=a;o.free+=a-u;x.n++;x.tot+=a;o.list.push({id:x.c.id,fid:x.c.fundId,name:x.c.name,amt:a,fund:u,fb:fb,free:a-u,fn:x.s?x.s.f.name:''});if(!x.date){x.date=at;x.p0=o.list[o.list.length-1];}});return o;};
 /* 2.25: thẻ trả theo hạn sao kê. free (tiền dư) vẫn trừ hết nợ thẻ ngay lúc quẹt; U: phần đã quẹt mà cuối kỳ chưa tới hạn. Tiền trong tài khoản = free + U.
    Thiếu tiền, rút quỹ, lãi thẻ xét theo tiền trong tài khoản; nạp quỹ, khoản hoãn được, trả trước khoản vay chỉ dùng tiền dư. */
 var CL=cardLots(),lots=[],U=0,p0=addDays(cy.to,1),after=function(l,d){return l.reduce(function(s,x){return s+(x.by>d?x.amt:0);},0);};
 var exL=CL.ex.map(function(x){return {a:x.a,amt:x.amt,by:x.by,due:x.due,k:x.k,hot:x.hot,ex:1};});
 var free=m.available; /* số dư dương trên thẻ không dùng trả thẻ khác được nên không tính vào tiền dư (vẫn nằm trong tài sản ròng) */var net=m.net;
 /* phần còn lại của kỳ hiện tại: chi đúng ngân sách, trả các kỳ vay tới trước ngày lương */
 var payNext=addDays(cy.to,1);
 interestPaid=0;var cp={need:b.need,flex:b.flex};fs.changes.forEach(function(c){if(clampDay(Number(c.ym.slice(0,4)),Number(c.ym.slice(5,7)),b.payDay)<fcStart(cy))fcCut(cp,c);});
 if(cp.need!==b.need||cp.flex!==b.flex)st=Object.assign({},st,{cap:Object.assign({},st.cap,{need:Math.round(cp.need*cy.factor/1000)*1000,flex:Math.round(cp.flex*cy.factor/1000)*1000})}); /* khoản đã tới ngày: phần còn lại của kỳ này cũng tính theo mức mới */
 var act=opt&&opt.real?realSpend():null;if(act&&!act.ok)act=null; /* 2.19: đường chính theo ngân sách; real: chi như mức chi thật các kỳ trước */
 var sr=spendReserve(cy,st);var rest=act?Math.max(0,Math.round(act.TY*cy.factor)-st.need,sr.floor)+Math.max(0,Math.round(act.LH*cy.factor)-st.flex):sr.need+sr.flex;var lp0=payCur();free-=rest+lp0;net-=rest+interestPaid; /* gồm cả kỳ trả vay đã quá hạn chưa ghi */
 var lo0=addDays(td,-35);if(S.settings.v2start&&S.settings.v2start>lo0)lo0=S.settings.v2start;var rs0=CL.rest>0?Math.min(1,rest/CL.rest):0,flL=CL.fl.map(function(x){return {a:x.a,amt:Math.round(x.amt*rs0),by:x.by,k:-1,lo:x.lo,hi:x.hi};}).filter(function(x){return x.by>=p0&&x.amt>0;}),hold=function(l){return l.filter(function(x){return x.by>=p0;});};lots=hold(exL).concat(flL);U=lots.reduce(function(s,x){return s+x.amt;},0);
 var due0=dueList(lo0,cy.to);var pd0=payDues(due0);free-=pd0.sh;net-=pd0.tot; /* khoản gắn quỹ đến hạn trước kỳ lương tới (kể cả quá hạn chưa ghi) */
 var big0=payBigs(bigs.filter(function(x){return x.past;}).map(function(x){return {x:x,d:x.d};}),1,td,Math.max(0,-(m.available+after(exL,cy.to))));free-=big0.free;net-=big0.tot; /* đã tới kỳ mà chưa xác nhận: trừ một lần vào phần còn lại của kỳ này */
 var free1=free,lb1={};L.forEach(function(x){lb1[x.a.id]=x.bal;});var snap=function(){return sinks.map(function(s){return {id:s.f.id,name:s.f.name,bal:s.bal,dep:0};});};
 /* điểm đầu: từ nay tới ngày lương */
 var m0=withHz(td,metrics),pre={now:1,gr:1,date:td,end:cy.to,start:m0.liquid-m0.funds,fut:(m0.liquid-m0.funds)-(m.liquid-m.funds),salary:0,bonus:0,bonusName:'',need:rest-sr.flex,flex:sr.flex,loanPay:lp0,cardL:exL.filter(function(x){return x.by<p0;}),newU:flL.reduce(function(s,x){return s+x.amt;},0),bigs:big0.list,bigFree:big0.free,wait:big0.wait,dues:due0,short:pd0.sh,outF:0,outE:0,int:0,fromE:0,fromS:0,fromL:0,skip:0,paid:[],lb:lb1,loans:L.reduce(function(s,x){return s+x.bal;},0),net:net,E:E,sinks:snap(),card:Math.max(0,-free),free:Math.max(0,free),U:U,Ue:after(exL,cy.to),cash:free+U,sh:Math.max(0,-(free+U)),prev:0};
 pre.nd=pre.sh;pre.nL=pre.uL=flL;pre.cardPay=pre.cardL.reduce(function(s,x){return s+x.amt;},0);if(act)pre.flex=Math.max(0,Math.round(act.LH*cy.factor)-st.flex),pre.need=rest-pre.flex; /* 2.23: tiền dư và nợ vay ngay trước ngày lương tới */
 var rows=[],ms={},hut=[];var dues0=due0;if(pd0.sh>0){var x0=due0.filter(function(x){return x.short;})[0];ms.short={date:x0.occ,name:x0.r.name,fund:x0.s.f.name,amt:x0.short};}if(pre.sh>=1e5)ms.neg={date:td,amt:pre.sh};if(m.card>0&&!pre.sh&&!pre.Ue){ms.card=exL.reduce(function(d,x){return x.by>d?x.by:d;},td);ms.cardNow=1;} /* nợ thẻ đang có tới hạn hết trước ngày lương và đủ tiền trả */
 var pays=[payNext];var payK=function(k){while(pays.length<=k)pays.push(payOnOrAfter(addDays(pays[pays.length-1],15)));return pays[k];};
 /* Thưởng tính theo ngày lương dự kiến của tháng thưởng: mỗi năm đúng một lần, kể cả khi lương về trễ làm lệch ngày bắt đầu kỳ */
 var bonusIn=function(m,lo,hi){for(var y=parseYMD(lo).getFullYear();y<=parseYMD(hi).getFullYear();y++){var d=clampDay(y,m,b.payDay);if(d>=lo&&d<=hi)return d;}return '';};
 /* Sau kỳ k còn phải bù ngay bao nhiêu để các khoản trong n kỳ tới không thiếu, coi như kỳ nào cũng nạp đủ mức đã đặt. flex: tính cả khoản hoãn được */
 var sPer=function(s,ym){if(!PN||ym<=PN.last)return s.per;if(s.p1==null)s.p1=penFundPer(s.f,s.per,PN);return s.p1;},sUnk=function(s,ym){return s.u?penAmt(PN,'u:'+s.f.id,ym,s.u):0;};
 var planNeed=function(s,k,n,flex){var run=Math.max(0,s.bal),mn=0;if(n>=12)recF.forEach(function(r){if(r.fundId===s.f.id)n=Math.max(n,recMonths(r));});for(var j=k+1;j<=k+n;j++){var a=payK(j),z=addDays(payK(j+1),-1);var ja=a.slice(0,7);run+=Math.max(0,sPer(s,ja))-Math.round(sUnk(s,ja)*bigGr(j));
  recF.forEach(function(r){if(r.fundId===s.f.id)recOccs(r,a,z).forEach(function(o){if(openOcc(r,o))run-=recAmt(r,o);});});if(j<=k+12)bigs.forEach(function(x){if(!(x.s===s&&(flex||!x.c.flex)))return;var d=bigOcc(x,a,z)||(j===k+1?x.wait:'');if(d)run-=Math.round(bigAmt(x,d,a)*bigGr(j));});if(run<mn)mn=run;}return -mn;};
 /* Tổng các khoản quỹ s phải trả trong 12 kỳ sau kỳ k (khoản xa hơn: thêm lần kế tiếp). 0: quỹ chưa gắn khoản nào */
 /* Lần kế tiếp sau ngày e của khoản xa: đã chỉnh thì tìm đúng lần đó, bỏ hẳn thì 0 */
 var bigFar=function(x,e){if(!PN||!PN.C.adj['b:'+x.c.id])return x.c.amount;for(var y=Number(e.slice(0,4)),i=0,d;i<=101;i++)if((d=bigOcc(x,addDays(e,1)>(y+i)+'-01-01'?addDays(e,1):(y+i)+'-01-01',(y+i)+'-12-31')))return bigAmt(x,d);return 0;};
 var sinkUse=function(s,k,hard){if(s.uk===k)return hard?s.uh:s.uv;var t=0,h=0,z=payK(k+1),e=addDays(payK(k+13),-1);recF.forEach(function(r){if(r.fundId!==s.f.id)return;var l=recOccs(r,z,e).filter(function(o){return openOcc(r,o);});if(l.length)l.forEach(function(o){t+=recAmt(r,o);});else if(recMonths(r)>12)t+=recAmt(r,recOccs(r,addDays(e,1),addMonths(e,recMonths(r)+1))[0]||e);});h=t;
  bigs.forEach(function(x){if(x.s!==s)return;var n=0,d;if(x.wait)n=Math.round(bigAmt(x,x.wait,z)*bigGr(k+1));for(var j=k+1;j<=k+12;j++)if(d=bigOcc(x,payK(j),addDays(payK(j+1),-1)))n+=Math.round(bigAmt(x,d,payK(j))*bigGr(j));n=n||((x.c.every||x.d>e)?Math.round(bigFar(x,e)*bigGr(k+12)):0);t+=n;if(!x.c.flex)h+=n;});if(t>0||s.aj)for(var j2=k+1;j2<=k+12;j2++)t+=Math.round(sUnk(s,payK(j2).slice(0,7))*bigGr(j2));s.uk=k;s.uv=t;s.uh=h;return hard?h:t;}; /* hard: chỉ khoản không hoãn được */
 var sinkHold=function(s){return s.md==='date'&&!fundLinked(s.f);}; /* quỹ có ngày cần mà chưa khai khoản nào: chưa biết thừa hay thiếu nên không lấy */
 var N=opt&&opt.n||fs.cycles;if(!(opt&&opt.n)&&fs.retireY){N=0;while(N<620&&Number(payK(N).slice(0,4))<=fs.retireY)N++;N=Math.max(1,N);}
 /* 2.39: đã khai phần Lương hưu thì hết tháng nghỉ làm là thôi lương, tới tháng nhận thì có lương hưu. life: xem tới tuổi đã chọn */
 if(PN&&!(opt&&opt.n)&&(fs.life||fs.retireY)){var pe=fs.life?PN.end:PN.A.stop;N=0;while(N<960&&payK(N).slice(0,7)<=pe)N++;N=Math.max(1,N);}
 /* Lương, chi tiêu từng kỳ. Khoản đã tới ngày mà chưa khép lại (màn Tới ngày) vẫn được tính, để dự báo không nhảy số */
 var sal=b.salary,raiseAt=fs.raisePct>0&&fs.raiseYm?ymDay(fs.raiseYm):'';var nextRaise=function(){return clampDay(Number(raiseAt.slice(0,4))+fs.raiseEvery,Number(fs.raiseYm.slice(5,7)),b.payDay);};var up=function(v){return Math.round(v*(1+fs.raisePct/100)/1000)*1000;},due=[];var noPay=function(ym){return !!PN&&(PN.inB?penWage(PN,ym,sal,1)<1:ym>PN.A.stop);}; /* 2.44: tháng ym không còn ai nhận phần lương trong ngân sách */if(raiseAt&&raiseAt<start){var rd=raiseAt;while(raiseAt<start){if(!noPay(raiseAt.slice(0,7)))sal=up(sal);raiseAt=nextRaise();}if(noPay(start.slice(0,7)))sal=b.salary;else if(sal!==b.salary)due.push({k:'raise',date:rd,from:b.salary,to:sal,next:raiseAt.slice(0,7)});}
 if(opt&&opt.noRaise)raiseAt='';
 var chg=fs.changes.map(function(c){var d=ymDay(c.ym);return {c:c,d:d,past:d<start,date:''};});chg.forEach(function(x){if(x.past)due.push({k:'chg',date:x.d,c:x.c});});var raises=[],loanEnd=[];L.forEach(function(x){x.open=x.bal>0;});
 /* 2.41: khoản đã ghi với ngày sau kỳ này: vào đúng kỳ của nó. Khoản chi thường nằm trong ngân sách của kỳ đó, chỉ trừ thêm phần vượt; lương dự báo đã tính sẵn, thưởng thì chỉ cộng phần hơn mức dự báo */
 var FT=liveTx().filter(function(t){return t.date>lim;}).concat(S.fundMoves.filter(function(x){return !x.deletedAt&&x.date>lim;})).sort(function(a,b){return a.date<b.date?-1:a.date>b.date?1:0;});
 var FG={}; /* tiền nạp quỹ đã ghi trước trong kỳ: kỳ đó chỉ nạp thêm phần còn lại của mức đặt */
 var futIn=function(end,needK,flexK,off,bonusHere){FG={};var f0=free,ty=0,lh=0,bon=0,fund=function(id,x){var s=sinkOf(id),b0;if(s){b0=Math.max(0,s.bal);s.bal+=x;free-=Math.max(0,s.bal)-b0;}else if(em&&em.id===id){b0=Math.max(0,E);E+=x;free-=Math.max(0,E)-b0;}};
  while(FT.length&&FT[0].date<=end){var t=FT.shift(),c,own;if(!t.type){fund(t.fundId,t.amount);if(t.amount>0&&!t.pairId&&t.source!=='bonus')FG[t.fundId]=(FG[t.fundId]||0)+t.amount;continue;}
   if(t.type==='expense'&&!t.fundId&&txNeed(t)!=='NO'){if(txNeed(t)==='TY')ty+=t.amount;else lh+=t.amount;continue;}
   if(t.type==='income'){c=catById(t.categoryId);if(c&&c.role==='salary'&&b.salary>0&&!off)continue;if(c&&c.role==='bonus'&&bonusHere>0){bon+=t.amount;continue;}}
   own=t.type==='borrow'||t.type==='repay'; /* nợ người khác đổi theo nên tài sản ròng không đổi */
   [t.accountId].concat(t.type==='transfer'?[t.toAccountId]:[]).forEach(function(id){var a=accById(id),v=accFlow(t,id);if(!a)return;if(LIQUID[a.type]||a.type==='credit')free+=v;if(a.type==='loan')L.forEach(function(x){if(x.a.id===id)x.bal=Math.max(0,x.bal-v);});if(a.type!=='receivable'&&!own)net+=v;});
   if(t.type==='expense'&&t.fundId)fund(t.fundId,-t.amount);}
  var ov=Math.max(0,ty-needK)+Math.max(0,lh-flexK)-Math.max(0,bon-bonusHere);free-=ov;net-=ov;return f0-free;};
 if(PN)sinks.forEach(function(s){var b=penFundBase(s.f,PN);s.aj=b.o!==b.z?1:0;});
 for(var k=0;k<N;k++){
  var p=payK(k);var end=addDays(payK(k+1),-1);outE=0;outF=0;var free0=free,cash0=free+U,sh0=Math.max(0,-cash0),Uo=U;
  var pm=p.slice(0,7),ret=!!PN&&pm>PN.first,off=!!PN&&pm>PN.A.stop,rw=function(v){return PN&&PN.inB?Math.round(penWage(PN,pm,v,1)):v;};if(noPay(pm))raiseAt=''; /* 2.44: anh nghỉ làm mà lương người kia nằm trong ngân sách thì phần đó vẫn tăng. rw: phần lương còn nhận trong mức lương v */
  while(raiseAt&&raiseAt<=end){var s1=up(sal);raises.push({date:p,from:rw(sal),to:rw(s1)});sal=s1;raiseAt=nextRaise();}
  var cap=act?{need:act.TY,flex:act.LH,by:{}}:{need:b.need,flex:b.flex,by:{}};chg.forEach(function(x){if(x.d>end)return;if(act&&x.past)return fcBy(cap,x.c);if(!x.past&&!x.date)x.date=p;fcCut(cap,x.c);});
  var gr=Math.pow(1+fs.inflPct/100,k/12),wg=sal,pn=0,lump=0;if(PN){if(pm>PN.last)cap=penSpend(PN.C,cap);wg=Math.round(penWage(PN,pm,sal,gr));[PN.cA,PN.cB].forEach(function(c){pn+=Math.round(penAt(c,pm));if(c&&c.lump>0&&c.start===pm)lump+=Math.round(c.lump);});}var inK=wg+pn+lump;var needK=Math.round(cap.need*gr),flexK=Math.round(cap.flex*gr);
  interestPaid=0;var loanPay=payLoans(p,end);free+=inK-needK-flexK-loanPay;net+=inK-needK-flexK-interestPaid;
  L.forEach(function(x){if(x.open&&x.bal<=0){x.open=false;loanEnd.push({name:x.a.name,id:x.a.id,date:p,pay:x.pay});}});
  /* thẻ: phần tới hạn trong kỳ thì trả, phần quẹt trong kỳ mà chưa tới hạn thì chuyển sang kỳ sau */
  var cardL=lots.filter(function(x){return x.by<=end;}),newL=[];lots=lots.filter(function(x){return x.by>end;});
  CL.w.forEach(function(w){var o=lots.reduce(function(s,x){return s+(x.a.id===w.a.id?x.amt:0);},0),lg=swipeLag(w.a,p,end),v=(needK+flexK)*w.r,t=lg.reduce(function(s,x){return s+x.f*v;},0),r=t>0?Math.min(1,Math.max(0,w.cap*gr-o)/t):0;lg.forEach(function(x){var y=Math.round(v*x.f*r);if(y>0)newL.push({a:w.a,amt:y,by:x.by,est:1,k:k,p:p,lo:x.lo,hi:x.hi,n:x.n,all:x.all,v:needK+flexK,w:w,cut:r<0.999});});});
  lots=lots.concat(newL);var cardPay=cardL.reduce(function(s,x){return s+x.amt;},0),newU=newL.reduce(function(s,x){return s+x.amt;},0);U=lots.reduce(function(s,x){return s+x.amt;},0);
  var blo=k===0?start:p;var tetD=fs.tet>0?bonusIn(fs.tetMonth,blo,end):'';if(off)tetD='';var tetAmt=tetD&&!(k<2&&bonusGot(tetD,fs.tet))?fs.tet:0,othD=fs.oth>0?bonusIn(fs.othMonth,blo,end):'',othAmt=othD&&!off&&!(k<2&&bonusGot(othD,fs.oth))?fs.oth:0;var bonusHere=tetAmt+othAmt,gap=inK-needK-flexK-loanPay;free+=bonusHere;net+=bonusHere;var fut=futIn(end,needK,flexK,off&&!(wg>0),bonusHere);
  /* nạp quỹ mỗi kỳ lương (ngoài các mức ngân sách): chỉ nạp khi còn tiền. Quỹ có ngày cần trước; quỹ để dành dần sau quỹ khẩn cấp, ở cuối kỳ */
  var want=0,gave=0,dep=function(s,w){var x=Math.min(w,Math.max(0,free)+Math.max(0,-s.bal)),u0=outF;want+=w;s.want=w;if(x>0){sinkAdd(s,x);s.dep=outF-u0;s.gave=x;gave+=x;}};sinks.forEach(function(s){s.dep=s.of=s.got=s.want=s.gave=0;s.pk=sPer(s,pm);});var perK=function(s){return Math.max(0,s.pk-(FG[s.f.id]||0));},emK=Math.max(0,b.emergency-(em&&FG[em.id]||0));sinks.forEach(function(s){if(s.md==='date'&&s.pk>0)dep(s,perK(s));});
  var dk=dueList(p,end);var pdk=payDues(dk);free-=pdk.sh;net-=pdk.tot;if(pdk.sh>0&&!ms.short){var xk=dk.filter(function(x){return x.short;})[0];ms.short={date:xk.occ,name:xk.r.name,fund:xk.s.f.name,amt:xk.short};}
  var bg=payBigs(bigs.map(function(x){return {x:x,d:bigOcc(x,blo,end)};}).filter(function(q){return q.d;}),gr,p,k?sh0:0);free-=bg.free;net-=bg.tot;
  /* 2.34: phần chưa biết trước: chi từ quỹ sau các khoản đã khai, quỹ còn bao nhiêu dùng bấy nhiêu (vượt quỹ thì đã nằm trong ngân sách kỳ) */
  sinks.forEach(function(s){var a=Math.min(Math.round(sUnk(s,pm)*gr),Math.max(0,s.bal));if(!(a>0))return;bg.list.push({id:'',unk:1,fid:s.f.id,name:'Chưa biết trước',amt:a,fund:a,fb:s.bal,free:0,fn:s.f.name});s.bal-=a;net-=a;});
  /* 2.16: thiếu tiền thì lần lượt: thôi nạp quỹ kỳ này, lấy phần thừa của quỹ có ngày cần, phần để cho khoản hoãn được, quỹ để dành dần, quỹ khẩn cấp, sau cùng mới thành nợ thẻ. Tiền dành cho khoản không hoãn được trong 12 kỳ tới không lấy.
     Rút quỹ chỉ bù phần thiếu mới (kể cả thẻ tới hạn mà không đủ tiền trả): phần còn thiếu cuối kỳ trước vẫn trả dần bằng tiền dư */
  if(free+U<0)sinks.forEach(function(s){var x=Math.min(s.dep,Math.max(0,s.bal),-free-U);if(x>0){s.bal-=x;s.dep-=x;s.of-=x;s.got-=x;s.gave-=x;free+=x;outF-=x;gave-=x;}});
  var ow=k?sh0:0,frS=0,frL=0,take=function(s,mx){var x=Math.min(mx,-free-U-ow);if(!(x>0))return 0;s.bal-=x;free+=x;return x;};
  if(-free-U-ow>0){var dt=sinks.filter(function(s){return s.md==='date'&&!sinkHold(s);});dt.forEach(function(s){frS+=take(s,s.bal-sinkUse(s,k));});dt.forEach(function(s){frS+=take(s,s.bal-sinkUse(s,k,1));});sinks.forEach(function(s){if(s.md==='slow')frL+=take(s,s.bal);});if(frS+frL>0){if(ms.sdraw)ms.sdraw.n++;else ms.sdraw={date:p,amt:frS+frL,n:1};}}
  var dr=E>0?Math.max(0,Math.min(E,-free-U-ow)):0;if(dr>0){E-=dr;free+=dr;if(ms.draw)ms.draw.n++;else ms.draw={date:p,amt:dr,left:E,n:1,full:!!ms.em||(Et>0&&E+dr>=Et)};}
  if(!ms.dry&&(dr>0||frS+frL>0)&&-free-U-ow>0)ms.dry={date:p,amt:-free-U-ow,ret:ret};
  var ci=0;if(free+U<0&&!ret){ci=cardInterest(R,sh0>0?-free:-free-U,dayDiff(p,addDays(end,1)));free-=ci;net-=ci;cardInt+=ci;} /* lãi thẻ trên phần còn thiếu. Kỳ trước đã thiếu thì thẻ mất miễn lãi: tính cả phần quẹt mới */
  /* thưởng: cùng thứ tự với màn Chia thưởng. Gặp khoản vay lãi trên 12% thì để dành phần đó trả vay, dự báo không tự trả trước mà tính là tiền dư */
  var eB=0,eW=em&&b.emergency>0&&(!Et||E<Et)?1:0,eG=0;
  if(free>0&&bonusHere){var pool=Math.min(bonusHere,free),give=function(s,g){var x=Math.max(0,Math.min(g,pool));pool-=x;sinkAdd(s,x);},need=function(n,fx){sinks.forEach(function(s){if(s.md==='date')give(s,planNeed(s,k,n,fx));});},giveE=function(v){var x=Math.max(0,Math.min(Math.min(v,Et)-E,pool));if(em&&x){emAdd(x);pool-=x;}},M=emMonth();
   need(3,0);giveE(M/2);need(12,0);giveE(M);var hi=L.filter(function(x){return x.r*1200>12&&x.bal>0;}).sort(function(x,y){return y.r-x.r;})[0];if(hi)pool=Math.max(0,pool-hi.bal);giveE(Et);need(12,1);sinks.forEach(function(s){if(s.md==='slow'&&s.target)give(s,s.target*gr-s.bal);});}
  eB=outE;if(eW)eW=Et?Math.max(0,Math.min(emK,Et-E)):emK;
  if(free>0&&emK>0&&(!Et||E<Et)){var xm=Math.min(emK,free,Et?Et-E:Infinity);emAdd(xm);eG=xm;}
  sinks.forEach(function(s){if(s.md==='slow'&&s.pk>0)dep(s,s.target?Math.max(0,Math.min(perK(s),Math.round(s.target*gr)-s.bal)):perK(s));});
  var skp=Math.max(0,want-gave);var sk2=sinks.reduce(function(t,s){return t+Math.max(0,s.want-s.got);},0); /* sk2: chỗ hiện ra màn hình, quỹ đã được thưởng bù đủ mức đặt thì không báo thiếu */hut.push({gap:ret?0:gap}); /* sau khi nghỉ làm thì tiêu vào tiền để dành là đúng kế hoạch, không báo hụt đều, cũng không tính lãi thẻ trên phần thiếu */
  /* 2.20: thử trả trước khoản vay (chỉ màn Kế hoạch trả nợ truyền vào), bằng tiền còn lại sau khi đã chi tiêu, trả vay và nạp quỹ của kỳ */
  var paid=[];if(opt&&opt.pre)opt.pre.forEach(function(q){if(q.k!==k)return;var x=L.filter(function(z){return z.a.id===q.id;})[0];if(!x||!(x.bal>0))return;var am=Math.min(q.amt,x.bal),d=preDate(x.a.loan,p,end),fee=Math.round(am*feeAt(x.a.loan,d)/100),pin=x.day?Math.round(am*x.r*preLag(x.a.loan,end,d)):0;
   x.bal-=am;net-=fee+pin;if(pin<0){var cut=Math.min(-pin,x.bal);x.bal-=cut;pin+=cut;} /* trả trước rồi mới tới ngày trả góp: số trả góp không đổi, phần lãi bớt được trừ vào nợ chứ không phải tiền mặt trả lại; nợ hết mà vẫn dư thì kỳ trả góp cuối nhẹ đi chừng đó */free-=am+fee+pin;paid.push({id:q.id,name:x.a.name,k:k,p:p,d:d,amt:am,fee:fee,int:pin,full:x.bal<=0});if(x.bal<=0){x.open=false;loanEnd.push({name:x.a.name,id:q.id,date:d,pay:x.pay,full:1});}});
  var loanSum=L.reduce(function(s,x){return s+x.bal;},0);
  var row={gr:gr,fut:fut,salary:inK,wage:wg,pen:pn,lump:lump,ret:ret,need:needK,flex:flexK,loanPay:loanPay,outF:outF,outE:outE,eB:eB,eW:eW,eG:eG,int:ci,fromE:dr,fromS:frS,fromL:frL,skip:skp,sk2:sk2,gap:gap,nd:Math.max(0,Math.max(0,-free-U)-sh0),end:end,cardL:cardL,cardPay:cardPay,nL:newL,uL:lots.filter(function(x){return !x.ex;}),newU:newU,U:U,Ue:lots.reduce(function(s,x){return s+(x.ex?x.amt:0);},0),cash:free+U,sh:Math.max(0,-free-U),prev:cash0,date:p,card:Math.max(0,-free),free:Math.max(0,free),E:E,loans:loanSum,net:net,bonus:bonusHere,tet:tetAmt,oth:othAmt,bonusName:tetAmt&&!othAmt?'thưởng Tết':'thưởng',dues:dk,short:pdk.sh,bigs:bg.list,bigFree:bg.free,wait:bg.wait,sinks:sinks.filter(function(s){return s.per>0||s.bal!==0||recF.some(function(r){return r.fundId===s.f.id;})||bigs.some(function(x){return x.s===s;});}).map(function(s){return {id:s.f.id,name:s.f.name,bal:s.bal,dep:s.dep,of:s.of,got:s.got,want:s.want,gave:s.gave};})};{row.lp=lpay;row.paid=paid;row.lb={};L.forEach(function(x){row.lb[x.a.id]=x.bal;});row.fb=sinks.reduce(function(t,x){return t+x.bal;},0);}rows.push(row);
  if(!ms.card&&m.card>0&&!row.Ue&&!row.sh)ms.card=exL.reduce(function(d,x){return x.by>d&&x.by>=p?x.by:d;},p);
  if(!ms.lean&&!ret&&row.card>=1e5&&!row.sh)ms.lean={date:p,amt:row.card,U:row.U};
  if(ms.draw&&ms.draw.full&&!ms.re&&E>=Et)ms.re=p;
  if(!ms.em&&Et>0&&E>=Et)ms.em=p;
  if(!ms.neg&&row.sh>=1e5)ms.neg={date:p,amt:row.sh,ret:ret};
 }
 /* Hụt đều: từ 3 kỳ liền trở lên lương không đủ chi tiêu và trả vay */
 var runOf=function(fn){for(var i=0,a=0;i<=hut.length;i++)if(i===hut.length||!fn(hut[i])){if(i-a>=3)return {i:a,n:i-a,date:rows[a].date};a=i+1;}return null;},avgOf=function(r,fn){var t=0;for(var i=r.i;i<r.i+r.n;i++)t+=fn(hut[i],rows[i]);return t/r.n;};
 var hu=runOf(function(h){return h.gap<=-1e5;});if(hu){hu.amt=avgOf(hu,function(h,r){return -h.gap/r.gr;});for(var q1=hu.i;q1<rows.length;q1++)if(rows[q1].nd>=1e5){hu.out=q1-hu.i;hu.outD=rows[q1].date;break;}}
 bigs.forEach(function(x){if(x.past&&!(x.c.date>td)&&bigAmt(x,x.d,td)>0)due.push({k:'big',date:x.c.date||x.d,c:x.c});}); /* có ngày rõ: tới đúng ngày mới hỏi */
 return {n:N,flo:{fl:CL.fl,rs:rs0,wi:CL.wi},pre:pre,pts:[pre].concat(rows),pers:opt&&opt.pre||[],hasW:CL.w.length>0,end:addDays(payK(N),-1),bigs:bigs,big0:big0,raises:raises,due:due,chg:chg,loanEnd:loanEnd,rows:rows,ms:ms,cardInt:cardInt,rates:R.list,rateM:R.main,Et:Et,E0:em?Math.max(0,fundBalance(em)):0,card0:m.card,avail0:m.available,fs:fs,b:b,cy:cy,dues0:dues0,short0:pd0.sh,sp:sinkPerCycle(),act:act,hut:hu,PN:PN};
}
/* 2.29.1: các quỹ phải trả nhiều hơn số đang có ở kỳ i, mỗi quỹ một dòng (tiền năm đó). have: quỹ có trước khi trả, need: tổng các khoản quỹ phải trả trong kỳ.
   v: phần thiếu thật, tức là tiền dư của kỳ cũng không bù nổi, phải rút quỹ, lấn vào tiền trả thẻ hoặc hoãn (cùng cách chia với fundHole); cov: phần tiền dư đã bù được.
   l: các khoản, z là phần quỹ không trả được của riêng khoản đó; w: khoản hoãn được, chỉ tính ở kỳ đầu bị hoãn */
function fcGaps(R,i){return fcShort(R,i).filter(function(y){return y.v>=1e5;});}
function fcShort(R,i){
 if(R[i].ret&&R[i].sh>=1e5)return []; /* 2.39: đã nghỉ làm mà tiền để dành đã hết thì báo chung một mốc, không báo từng quỹ mỗi kỳ */
 var q=R[i],by={},out=[],was={},add=function(id,fn,o,fb){var y=by[id];if(!y){y=by[id]={fid:id,fn:fn,have:0,need:0,v:0,w:0,l:[],b:0};out.push(y);}if(fb!=null&&!y.b){y.have+=fb;y.b=1;}if(o){y.need+=o.a;y.l.push(o);if(o.z>=5e4)y.bad=1;if(o.w)y.w++;}return y;};
 if(i)(R[i-1].wait||[]).forEach(function(x){was[x.id]=1;});
 (q.dues||[]).forEach(function(x){var z=x.short||0;add(x.s.f.id,x.s.f.name,{n:x.r.name,rid:x.r.id,a:x.r.amount,z:z,d:x.occ,must:1}).have+=x.r.amount-z;});
 (q.bigs||[]).forEach(function(x){if(x.fn)add(x.fid,x.fn,{n:x.name,id:x.id,a:x.amt,z:x.free},x.fb);});
 (q.wait||[]).forEach(function(x){if(x.fn)add(x.fid,x.fn,was[x.id]?null:{n:x.name,id:x.id,a:x.amt,z:x.amt-x.fund,w:1},x.fb);});
 var N=q.free-q.card,T=Math.max((q.fromE||0)+(q.fromS||0)+(q.fromL||0)+(q.nd||0),-N),al={};
 (q.dues||[]).filter(function(x){return x.short>0;}).map(function(x){return [x.s.f.id,x.short];}).concat((q.bigs||[]).filter(function(x){return x.free>0;}).map(function(x){return [x.fid,x.free];})).reverse().forEach(function(x){if(T>0){var v=Math.min(x[1],T);T-=v;al[x[0]]=(al[x[0]]||0)+v;}});
 return out.filter(function(y){var t=y.need-y.have,g=y.l.reduce(function(s,o){return s+(o.w?0:o.z);},0),wv=t-g;y.v=(al[y.fid]||0)+(y.w&&wv>=5e4?Math.min(wv,Math.max(1e5,wv-Math.max(0,N))):0);y.cov=Math.max(0,t-y.v);return y.bad&&t>=5e4;});
}
function fcTight(q){return q.nd>=5e4?q.ret?'chưa có tiền bù':'thành nợ thẻ, phải trả lãi':q.fromE>=5e4?'phải rút quỹ khẩn cấp':(q.fromS||0)+(q.fromL||0)>=5e4?'phải lấy từ quỹ khác':'lấn vào tiền để dành trả thẻ';}
function gapNeed(x,g){return 'Quỹ có '+mil(x.have/g)+', cần '+mil(x.need/g)+(x.l.length>1?': ':' cho ')+x.l.map(function(o){return esc(o.n)+(x.l.length>1?' '+mil(o.a/g):'')+(o.d?' ngày '+fmtDM(o.d):'');}).join(', ').replace(/(\d) (tr|tỷ)/g,'$1&nbsp;$2')+'.'+(x.cov>=5e4?' Tiền dư kỳ này chỉ bù được '+mil(x.cov/g)+'.':'');}
function gapThen(x,tight){
 var h=x.l.filter(function(o){return o.w;}),t=x.l.some(function(o){return !o.w&&o.z>=5e4;});
 return (t?'Phần thiếu '+tight+'.':'')+(h.length?(t?' ':'')+'Phải hoãn '+h.map(function(o){return esc(o.n);}).join(', ')+' tới khi đủ tiền.':'');
}
/* Quy về giá hôm nay: chia mọi số tiền của kỳ cho mức giá cả đã tăng tới kỳ đó */
function fcReal(F){var K=['start','fut','salary','wage','pen','lump','need','flex','loanPay','outF','outE','int','U','Ue','cash','sh','prev','newU','cardPay','card','free','E','loans','net','bonus','tet','oth','short','bigFree','fromE','nd','fromS','fromL','skip','sk2','eB','eW','eG'];
 var rs=F.rows.map(function(r){var o=Object.assign({},r);K.forEach(function(k){if(r[k])o[k]=r[k]/r.gr;});o.cardL=r.cardL.map(function(x){return Object.assign({},x,{amt:x.amt/r.gr});});var dv=function(l,ks){return (l||[]).map(function(x){var y=Object.assign({},x);ks.forEach(function(k){if(y[k])y[k]/=r.gr;});return y;});};o.bigs=dv(r.bigs,['amt','fund','free','fb']);o.wait=dv(r.wait,['amt','fund','fb']);o.paid=dv(r.paid,['amt','fee','int']);o.sinks=dv(r.sinks,['bal','dep','of','got','want','gave']);return o;});return Object.assign({},F,{rows:rs,pts:[F.pre].concat(rs),real:true});}
/* Phần còn lại sau khi trừ hết nợ thẻ (2.26): luôn ghi kèm số tiền trong tài khoản để khỏi tưởng là tiêu hết được */
function fcFree(v){return v<=-5e4?'thiếu '+milT(-v)+' để trả đủ thẻ':'còn dư thật '+milT(Math.max(0,v));}
function fcHasU(F){return F.pts.some(function(r){return r.U>=1e5;});}
/* 2.29.1: quỹ thiếu tiền thật (dấu đỏ) mà trước đó có kỳ không nạp đủ mức đặt. Nạp ít hơn mức đặt nhưng mọi khoản vẫn trả đủ thì không báo. Mỗi quỹ lấy kỳ thiếu đầu tiên; k0: kỳ đầu nạp không đủ */
function fcLow(F){
 var out=[],seen={};F.gp.forEach(function(l,i){l.forEach(function(x){if(seen[x.fid])return;var u=0,w=0,got=0,k0=0,a0=null;
  for(var k=1;k<=i;k++)(F.pts[k].sinks||[]).forEach(function(s){if(s.id!==x.fid)return;var d=Math.max(0,s.want-s.got);w+=s.want;got+=s.got;if(!k0&&d>=5e4){k0=k;a0=s;}});
  u=w-got;if(k0&&u>=1e5){seen[x.fid]=1;out.push({fid:x.fid,fn:x.fn,i:i,v:x.v/(F.real&&i?F.raw[i].gr:1),u:u,w:w,k0:k0,want:a0.want,got:a0.got});}});});
 return out;
}
function fcBigIc(n){var t=' '+stripVN(n)+' ';return /du lich|nghi mat|ve may bay/.test(t)?'✈️':/dien thoai|may tinh|laptop|iphone/.test(t)?'📱':/ nha | nha cua /.test(t)?'🏠':/ xe | o to /.test(t)?'🛵':'🛍️';}
/* Ghi thêm phần đã chỉnh cho lúc nghỉ hưu */
function penAdjTxt(c){var N=penPlan(0),a=N&&N.C.adj['b:'+c.id];if(!a)return '';if(!c.every)return penBigMon(c,0)<=N.last?'':a.m==='off'?', đã chọn bỏ khi nghỉ hưu':', đã chỉnh còn '+mil(a.a);return ', từ '+ymT(ymAdd(N.last,1))+(a.m==='off'?' thì bỏ':' còn '+mil(a.a)+(a.e&&a.e!==c.every&&c.every?', '+fcBigEvery(a.e).toLowerCase():''));}
function fcBigEvery(n){return n?n>1?n+' năm một lần':'Mỗi năm':'Một lần';}
/* Phần quỹ trả, phần tiền dư trả */
function fcBigSrc(x){return x.fund>0?x.free>0?esc(x.fn)+' trả '+mil(x.fund)+', tiền dư trả '+mil(x.free):esc(x.fn)+' trả đủ':x.fn?esc(x.fn)+' đã hết, tiền dư trả':'Tiền dư trả';}
/* Số ngắn trên biểu đồ: từ 1 tỷ trở lên ghi theo tỷ */
function milT(n){var a=Math.abs(Number(n)||0);return a>=999.5e6?(n<0?'−':'')+(a/1e9).toFixed(a>=9.995e9?1:2).replace('.',',').replace(/,?0+$/,'')+' tỷ':mil(n);}
function fmtMY(d){return d.slice(5,7)+'/'+d.slice(0,4);}
/* Các mốc: dùng chung cho dấu trên biểu đồ và danh sách mốc. i = kỳ xảy ra (0: từ nay tới ngày lương) */
function fcEvents(F){
 var ev=[],ms=F.ms,R=F.pts;var at=function(d){for(var i=R.length-1;i>0;i--)if(R[i].date<=d)return i;return 0;};
 var add=function(d,ic,t,s,v,c,hl){ev.push({d:d,i:at(d),ic:ic,t:t,s:s||'',v:v||'',c:c||'',n:ev.length,hl:hl||''});}; /* i: vị trí trên biểu đồ, 0 là từ nay tới ngày lương; hl: dòng tô nổi trong khung kỳ lương */
 if(F.card0>0){if(ms.card)add(ms.card,'💳','Trả xong nợ thẻ đang có',F.hasW?'Các khoản quẹt sau này vẫn trả tiếp theo sao kê':'',mil(F.card0),'inc','card');else add('','💳','Chưa trả xong nợ thẻ đang có trong thời gian đang xem','',mil(R[R.length-1].Ue+R[R.length-1].sh),'exp');}
 if(ms.lean)add(ms.lean.date,'🟡','Đang nhờ tiền thẻ chưa tới hạn','Trong tài khoản vẫn còn tiền, nhưng trừ hết phần đã quẹt '+milT(ms.lean.U/(F.real?R[at(ms.lean.date)].gr:1))+' thì âm','âm '+milT(ms.lean.amt/(F.real?R[at(ms.lean.date)].gr:1)),'exp','due');
 if(F.Et>0){if(F.E0>=F.Et)add(todayStr(),'🛟','Quỹ khẩn cấp đã đủ','',mil(F.Et),'inc');else if(ms.em)add(ms.em,'🛟','Quỹ khẩn cấp đủ mục tiêu','',mil(F.Et),'inc','E');else add('','🛟','Quỹ khẩn cấp chưa đủ trong thời gian đang xem','Mục tiêu '+mil(F.Et),mil(R[R.length-1].E));}
 loans().forEach(function(a){var L=a.loan||{};if(!(loanInfo(a).bal>0))return;if((L.feePct>0||L.feeAfter>0)&&(Number(L.feePct)||0)!==(Number(L.feeAfter)||0)&&validYMD(L.feeUntil||'')&&L.feeUntil>=todayStr()&&addDays(L.feeUntil,1)<=F.end)add(addDays(L.feeUntil,1),'🏦',esc(a.name)+': đổi phí trả trước','',(L.feePct==null?'chưa nhập':String(L.feePct).replace('.',',')+'%')+' → '+String(L.feeAfter||0).replace('.',',')+'%');});
 F.loanEnd.forEach(function(x){add(x.date,'🏦','Trả xong '+esc(x.name),x.pay>0?'Mỗi tháng nhẹ đi':'',x.pay>0?mil(x.pay):'','inc','loan');});
 F.chg.forEach(function(x){var c=x.c,dn=c.after<c.before;if(x.date)add(x.date,dn?'✂️':'🔺',esc(c.name),mil(c.before)+' → '+mil(c.after)+' mỗi kỳ',(dn?'nhẹ đi ':'nặng thêm ')+mil(Math.abs(c.before-c.after)),dn?'inc':'exp','spend');});
 var rowOf=function(l,d,id){return (R[at(d)][l]||[]).filter(function(y){return y.id===id;})[0];}; /* số của kỳ đó, đã quy về giá hôm nay nếu đang xem kiểu đó */
 F.bigs.forEach(function(x){var w0=x.def&&rowOf('wait',x.def.date,x.c.id),p0=x.date&&rowOf('bigs',x.date,x.c.id)||x.p0;if(x.def)add(x.def.date,'⏳','Hoãn '+esc(x.c.name),'Quỹ và tiền dư không đủ. '+(x.def.mg?'Tới lần kế tiếp '+fmtMY(x.def.to)+' vẫn chưa đủ, gộp làm một':x.def.off?'Tới lúc nghỉ hưu vẫn chưa đủ, và anh đã chọn bỏ khoản này':x.def.to?'Dời tới '+fmtMY(x.def.to)+' mới đủ tiền':'Chưa đủ tiền trong thời gian đang xem'),mil(w0?w0.amt:x.c.amount),'exp','big');if(!x.date)return;var c=x.c;add(x.date,fcBigIc(c.name),esc(c.name),[fcBigEvery(c.every)+penAdjTxt(c)+(x.n>1?' ('+x.n+' lần trong thời gian đang xem)':''),fcBigSrc(p0)+(x.n>1?' lần đầu':'')].join('. '),'−'+mil(p0.amt),'exp','big');});
 if(F.raises.length){var r0=F.raises[0],rz=F.raises[F.raises.length-1];add(r0.date,'📈','Tăng lương '+fcPct(F.fs.raisePct),mil(r0.from)+' → '+mil(r0.to)+(F.raises.length>1?'. '+fcEvery(F.fs.raiseEvery)+' một lần, tới '+fmtMY(rz.date)+' là '+mil(rz.to)+(F.real?' (tiền năm đó)':''):''),'+'+mil(r0.to-r0.from),'inc','salary');}
 ['tet','oth'].forEach(function(k){var l=F.raw.filter(function(r){return r[k]>0;});if(l.length)add(l[0].date,'🎁',k==='tet'?'Thưởng Tết':'Thưởng khác',l.length>1?'Nhận lại mỗi năm':'','+'+mil(l[0][k]),'inc','salary');});
 if(ms.short&&F.gp[at(ms.short.date)].some(function(x){return x.fn===ms.short.fund;}))add(ms.short.date,'⚠️',esc(ms.short.fund)+' không đủ cho '+esc(ms.short.name),'Phần thiếu lấy từ tiền dư','thiếu '+mil(ms.short.amt/(F.real?R[at(ms.short.date)].gr:1)),'exp','short');
 fcLow(F).forEach(function(y){add(F.pts[y.k0].date,'✋','Không đủ tiền nạp '+esc(y.fn),'Nạp được '+mil(y.got)+' trong '+mil(y.want)+' đang đặt. Tới '+fmtMY(F.pts[y.i].date)+' quỹ này thiếu '+mil(y.v),'','exp','outF');});
 if(ms.sdraw){var ds=R[at(ms.sdraw.date)];add(ms.sdraw.date,'🫙','Lấy tiền từ các quỹ','Phần thừa hoặc quỹ để dành, không lấy tiền của khoản sắp tới hạn'+(ms.sdraw.n>1?'. Có '+ms.sdraw.n+' kỳ phải lấy':''),'−'+mil(ds.fromS+ds.fromL),'exp','from');}
 if(ms.draw){var d0=R[at(ms.draw.date)];add(ms.draw.date,'🛟','Rút quỹ khẩn cấp','Bù phần thiếu, quỹ còn '+mil(d0.E)+(ms.draw.n>1?'. Có '+ms.draw.n+' kỳ phải rút trong thời gian đang xem':''),'−'+mil(d0.fromE),'exp','from');}
 if(ms.re)add(ms.re,'🛟','Quỹ khẩn cấp đủ lại','',mil(F.Et),'inc','E');
 if(ms.dry&&!(ms.neg&&ms.neg.date===ms.dry.date))add(ms.dry.date,'⚠️',ms.dry.ret?'Hết quỹ để bù phần thiếu':'Hết quỹ để bù, nợ thẻ tăng thêm',ms.dry.ret?'Từ đây cần có thêm tiền để dành':'Phần thiếu còn lại thành nợ thẻ, phải trả lãi','thêm '+milT(ms.dry.amt/(F.real?R[at(ms.dry.date)].gr:1)),'exp','from');
 if(ms.neg&&ms.neg.ret)add(ms.neg.date,'⚠️','Tiền để dành và các quỹ đã hết','Từ đây tiền vào không đủ chi, cần để dành thêm từ bây giờ','thiếu '+milT(R[at(ms.neg.date)].sh),'exp','cash');
 else if(ms.neg)add(ms.neg.date,'⚠️',ms.draw?'Quỹ khẩn cấp đã hết, bắt đầu thiếu tiền':'Bắt đầu thiếu tiền',ms.draw?'Phần thiếu thành nợ thẻ, phải trả lãi':'Chi nhiều hơn tiền đang có','thiếu '+milT(R[at(ms.neg.date)].sh),'exp','cash');
 if(F.PN){var PN=F.PN,pin=function(ym){return ym+'-01'<=F.end&&ym>=F.rows[0].date.slice(0,7)?clampDay(Number(ym.slice(0,4)),Number(ym.slice(5,7)),F.b.payDay):'';},who=function(x){return x===PN.A?'Anh':esc(x.name);};
  [PN.A].concat(PN.netB>0?[PN.B]:[]).forEach(function(x){var d=pin(x.stop);if(d&&d<R[R.length-1].date)add(d,'🌴',who(x)+' nghỉ làm','Kỳ lương cuối cùng, lúc '+x.age+' tuổi','','','salary');});
  [PN.cA].concat(PN.cB?[PN.cB]:[]).forEach(function(c){var d=c.amt>0?pin(c.start):'';if(!d)return;var g=F.real?R[at(d)].gr:1;add(d,'🧓',who(c.P)+' bắt đầu nhận lương hưu','Hưởng '+fcPct(c.rate)+(c.lump>0?', nhận thêm một lần '+milT(c.lump/g):''),'+'+milT(c.amt/g),'inc','salary');});}
 var z=R[R.length-1],zv=z.free-z.card;ev.push({d:z.date,i:R.length-1,ic:F.fs.span==='retire'?'🌴':'🏁',t:F.fs.life&&F.PN?'Tới '+F.PN.C.end+' tuổi, năm '+z.date.slice(0,4):F.fs.span==='retire'?'Nghỉ hưu, năm '+F.fs.retireY:'Kỳ cuối đang xem',hl:'due',s:(z.sh>=1?'Thiếu tiền '+milT(z.sh):'Trong tài khoản '+milT(z.cash)+(z.U>=5e4?', '+fcFree(zv):''))+' · Quỹ khẩn cấp '+milT(z.E)+' · Quỹ khác '+milT(fcOther(z))+(z.loans>0?' · Còn nợ vay '+milT(z.loans):''),v:'',c:zv<0?'exp':'',n:1e6,end:1});
 return ev.sort(function(a,b){return !a.d!==!b.d?(a.d?-1:1):a.d<b.d?-1:a.d>b.d?1:a.n-b.n;});
}
/* Biểu đồ có số ngay trên đường: đầu, cuối, thấp nhất, cao nhất luôn hiện; các điểm giữa hiện khi còn chỗ */
function fcHasO(F){return F.pts.some(function(r){return fcOther(r)>=1;});}
function fcOther(r){return (r.sinks||[]).reduce(function(s,x){return s+Math.max(0,x.bal);},0);}
/* Một kỳ đang chọn: số dư cuối kỳ, tiền kỳ đó đi đâu, và phần trả nợ. i = 0: từ nay tới ngày lương */
function fcInNm(r){return r.pen>0?r.wage>0?'Lương và lương hưu':'Lương hưu':r.ret&&!(r.wage>0)?'Tiền vào':'Lương';}

/* ================= Sổ Tiền 2.27: lưu kế hoạch dòng tiền, so với thực tế =================
   S.settings.plans = {list:[bản đã lưu], base:mã bản làm mốc, hide:ẩn đường trên biểu đồ, seen:kỳ đã nhắc, marks:{mã giao dịch: 1 là khoản chi lớn, 0 là không}}.
   Bản đã lưu giữ số của từng kỳ và các giả định lúc lưu, không tính lại. Số thực tế thì tính lại từ sổ mỗi lần mở. */
var PL_MAX=30,PL_CELL=45000,PL_NEAR=5e5;
/* Thứ tự cột của một kỳ (lưu dạng mảng cho gọn): bigT là cả khoản lớn và khoản định kỳ gắn quỹ, bigF là phần trả bằng tiền tài khoản; fund là nạp trừ rút; free là còn dư thật cuối kỳ (đã trừ nợ thẻ), gr là mức giá cả, FB là tiền trong các quỹ khác (từ bản 2.35) */
var PL_K=['date','end','inc','need','flex','loan','bigT','bigF','fund','int','cash','owe','free','E','gr','bigs','FB'];
function plansOf(){var p=S.settings.plans||{};return {list:Array.isArray(p.list)?p.list:[],base:p.base||'',hide:!!p.hide,seen:p.seen||'',marks:p.marks||{}};}
function planBase(){var p=plansOf();return p.list.filter(function(x){return x.id===p.base;})[0]||p.list[p.list.length-1]||null;}
function planRow(a){var o={};PL_K.forEach(function(k,i){o[k]=a[i];});if(o.FB!=null)planTot(o);return o;}
/* 2.35: so theo tổng tiền còn lại = còn dư thật + tiền trong mọi quỹ. Nạp hay rút quỹ chỉ là đổi chỗ nên không làm tổng đổi; chi thêm mà app bù bằng cách nạp quỹ ít đi thì tổng vẫn giảm */
function planTot(o){o.tot=o.free+Math.max(0,o.E)+o.FB;return o;}
/* Bản lưu trước 2.35 không có FB: lấy tiền trong quỹ lúc lưu (chỉ các dòng đã ghi trước lúc đó), cộng nạp trừ rút, trừ phần chi từ quỹ của từng kỳ */
function planRows(pl){var R=pl.rows.map(planRow);if(R.some(function(r){return r.FB==null;})){var v=planFund0(pl);R.forEach(function(r){v+=r.fund-(r.bigT-r.bigF);r.FB=v-Math.max(0,r.E);if(r.FB<0)r.FB=0;planTot(r);});}return R;}
function planFund0(pl){var fb={},at=pl.at||'',ok=function(x){return x.date<=pl.day&&!(at&&x.createdAt&&x.createdAt>at)&&(!x.deletedAt||(at&&x.deletedAt>at));};S.fundMoves.forEach(function(m){if(ok(m))fb[m.fundId]=(fb[m.fundId]||0)+m.amount;});S.transactions.forEach(function(t){if(t.type==='expense'&&t.fundId&&ok(t))fb[t.fundId]=(fb[t.fundId]||0)-t.amount;});
 return S.funds.reduce(function(t,f){return t+Math.max(0,fb[f.id]||0);},0);}
function planPack(r){var rd=Math.round,sum=function(l,k){return (l||[]).reduce(function(t,x){return t+(x[k]||0);},0);};
 var dueT=(r.dues||[]).reduce(function(t,x){return t+x.r.amount;},0);
 return [r.date,r.end,rd(r.salary+r.bonus),rd(r.need),rd(r.flex),rd(r.loanPay),rd(sum(r.bigs,'amt')+dueT),rd((r.bigFree||0)+(r.short||0)),rd(r.outF+r.outE-r.fromS-r.fromL-r.fromE),rd(r.int),rd(r.cash),rd(r.U),rd(r.free-r.card),rd(r.E),Math.round(r.gr*1e4)/1e4,
  (r.bigs||[]).map(function(x){return [x.name,rd(x.amt),x.fn||''];}).concat((r.dues||[]).map(function(x){return [x.r.name,rd(x.r.amount),x.s.f.name];})),
  rd((r.sinks||[]).reduce(function(t,x){return t+Math.max(0,x.bal);},0)+S.funds.reduce(function(t,f){return t+(f.archived?Math.max(0,fundBalance(f)):0);},0))];}
/* Chụp lại dự báo hôm nay. Không gồm phần thử trả trước khoản vay của màn Kế hoạch trả nợ */
/* 2.30: giữ số tới hết năm nghỉ hưu; chưa đặt năm sinh, tuổi nghỉ thì 10 năm. Bản lưu từ trước chỉ có 60 kỳ */
function planFc(){return forecast({span:fcSettings().ry?'retire':'120'});}
function planEnd(x){return x.rows[x.rows.length-1][0];}
function planTo(x){return fmtMY(planEnd(x));}
function planOk(x){return !!(x&&x.id&&validYMD(x.day)&&x.A&&Array.isArray(x.rows)&&x.rows.length>1&&x.rows.length<700&&x.rows.every(function(r){return Array.isArray(r)&&r.length>=15&&validYMD(r[0])&&validYMD(r[1])&&r.slice(2,15).every(function(v){return typeof v==='number'&&isFinite(v);});}));}
/* Ghép kỳ của kế hoạch với kỳ thật: theo thứ tự thời gian, lệch tối đa 10 ngày (lương về sớm, trễ), mỗi kỳ thật chỉ ghép một lần. Chỉ lấy kỳ đã xong */
function planPairs(pl){var td=todayStr(),st=cycleStarts().starts,used={},out=[],R=planRows(pl);
 R.forEach(function(r,i){if(!i||r.date>td)return;var best='',d0=11;st.forEach(function(x){var d=Math.abs(dayDiff(x,r.date));if(!used[x]&&d<d0){d0=d;best=x;}});
  if(!best){if(r.end<td)out.push({r:r,i:i,no:'Chưa thấy khoản lương nào quanh ngày '+fmtD(r.date)+' nên chưa so được.'});return;}
  used[best]=1;r.p0=R[i-1];var cy=cycleAt(best);if(cy.to>=td||cy.late){out.push({r:r,i:i,cy:cy,run:1});return;}
  if(dayDiff(cy.from,cy.to)+1>45){out.push({r:r,i:i,cy:cy,no:'Kỳ này dài '+(dayDiff(cy.from,cy.to)+1)+' ngày, có thể thiếu một lần ghi lương, nên chưa so được.'});return;}
  out.push({r:r,i:i,cy:cy});});return out;}
/* Tiền tại cuối ngày d: trong tài khoản (trừ phần của quỹ), nợ thẻ, và phần còn dư thật. Cùng cách tính với metrics() */
function moneyAt(d){var o={liquid:0,owe:0,funds:0,neg:0};S.accounts.forEach(function(a){if(!LIQUID[a.type]&&a.type!=='credit')return;var b=balanceAt(a,d);if(LIQUID[a.type])o.liquid+=b;else if(b<0)o.owe-=b;});
 var fb={};S.fundMoves.forEach(function(m){if(!m.deletedAt&&m.date<=d)fb[m.fundId]=(fb[m.fundId]||0)+m.amount;});liveTx().forEach(function(t){if(t.type==='expense'&&t.fundId&&t.date<=d)fb[t.fundId]=(fb[t.fundId]||0)-t.amount;});
 S.funds.forEach(function(f){var v=fb[f.id]||0;if(v>0)o.funds+=v;else o.neg-=v;});o.cash=o.liquid-o.funds;o.free=o.cash-o.owe;var em=emergencyFund();o.E=em?Math.max(0,fb[em.id]||0):0;o.FB=o.funds-o.E;o.tot=o.free+o.funds;return o;}
/* Khoản chi trả từ tiền tài khoản mà là khoản chi lớn của kế hoạch: người dùng tự chọn thì theo lựa chọn; chưa chọn thì nhận khi vượt quỹ, hoặc ghi chú, sự kiện, hạng mục trùng tên và số tiền từ 10% dự kiến */
function planIsBig(t,r,marks){if(marks[t.id]!=null)return !!marks[t.id];if(t.overFund)return true;var tx=[t.note,t.event,(catById(t.categoryId)||{}).name].map(function(v){return ' '+stripVN(noParen(v||''))+' ';});
 return (r.bigs||[]).some(function(b){var n=stripVN(noParen(b[0]));return n.length>=3&&t.amount>=b[1]*0.1&&tx.some(function(v){return v.indexOf(' '+n+' ')>=0;});});}
function planActual(cy,r){var marks=plansOf().marks,bd=bDater(),o={inc:0,need:0,flex:0,loan:0,bigT:0,bigF:0,fund:0,shIn:0,shOut:0,groups:{},bigTx:[]};
 liveTx().forEach(function(t){var inD=t.date>=cy.from&&t.date<=cy.to;
  if(t.type==='income'){var ia=accById(t.accountId);if(inD&&ia&&(LIQUID[ia.type]||ia.type==='credit'))o.inc+=t.amount;return;}
  if(t.type==='transfer'){var to=accById(t.toAccountId),fr=accById(t.accountId);if(inD&&to&&to.type==='loan'&&!(fr&&fr.type==='loan'))o.loan+=t.amount;return;}
  if(t.type!=='expense')return;if(t.fundId){if(inD){o.bigT+=t.amount;o.bigTx.push(t);}return;}
  var d=bd(t);if(d<cy.from||d>cy.to){if(inD)o.shOut+=t.amount;return;}if(!inD)o.shIn+=t.amount;var n=txNeed(t);if(n==='NO'){o.loan+=t.amount;return;}
  if(planIsBig(t,r,marks)){o.bigT+=t.amount;o.bigF+=t.amount;o.bigTx.push(t);return;}
  if(n==='TY')o.need+=t.amount;else{o.flex+=t.amount;var g=txGroup(t);o.groups[g]=(o.groups[g]||0)+t.amount;}});
 S.fundMoves.forEach(function(m){if(!m.deletedAt&&m.date>=cy.from&&m.date<=cy.to)o.fund+=m.amount;});
 var z=moneyAt(cy.to),a=moneyAt(addDays(cy.from,-1));o.cash=z.cash;o.owe=z.owe;o.free=z.free;o.E=z.E;o.FB=z.FB;o.tot=z.tot;o.tot0=a.tot;
 var ng=z.neg-a.neg;if(ng>0)o.bigF+=ng;else o.fund+=ng; /* quỹ bị chi quá số đang có: phần quá lấy từ tiền tài khoản; nạp bù phần âm thì tiền còn dư không giảm thêm */
 return o;}
/* So một kỳ. why: từng nguyên nhân làm số để dư trong kỳ khác kế hoạch (dương: làm dư nhiều hơn); cộng lại luôn đúng bằng d. Tính trên tổng tiền còn lại (đã trừ nợ thẻ, gồm cả quỹ) nên quẹt thẻ chưa trả hay nạp quỹ ít đi đều không làm kỳ đó trông như dư */
function planCmp(pl,q){var r=q.r,p0=r.p0,a=planActual(q.cy,r),o={r:r,a:a,cy:q.cy,P:r.tot-p0.tot,A:a.tot-a.tot0,p0:p0.tot};o.d=o.A-o.P;o.carry=a.tot0-p0.tot;
 var W=[['inc',a.inc-r.inc,'thu nhập'],['need',r.need-a.need,'thiết yếu'],['flex',r.flex-a.flex,'linh hoạt'],['loan',r.loan-a.loan,'trả nợ vay'],['big',r.bigT-a.bigT,'khoản chi lớn, chi từ quỹ'],['sh',a.shIn-a.shOut,'khoản tính sang kỳ khác']],s=0;W.forEach(function(x){s+=x[1];});W.push(['oth',o.d-s,'khoản khác']);
 var pg=gFold(pl.A.groups),G=GROUPS.map(function(g){var cap=pg[g[0]]||0;return {k:g[0],n:quickShort(g[1]),p:cap*r.gr,a:a.groups[g[0]]||0};}),gs=G.reduce(function(t,g){return t+g.p;},0);if(gs>r.flex)G.forEach(function(g){g.p*=r.flex/gs;});o.G=G;
 o.oP=-r.int;o.sh=a.shIn-a.shOut;o.oA=o.A-(a.inc-a.need-a.flex-a.loan-a.bigT+o.sh); /* khoản khác, để bảng cộng trừ ra đúng Để dư trong kỳ */
 o.why=W.map(function(x){return {k:x[0],v:Math.round(x[1]),n:x[2]};});
 o.say=planSay(o);return o;}
function planSay(o){var d=o.d;if(Math.abs(d)<PL_NEAR)return {t:'Sát kế hoạch',c:'inc',s:Math.abs(d)<5e4?'':'Lệch '+mil(Math.abs(d))+'.'};
 var up=d>0,l=o.why.filter(function(x){return up?x.v>=1e5:x.v<=-1e5;}).sort(function(a,b){return Math.abs(b.v)-Math.abs(a.v);}),tot=l.reduce(function(t,x){return t+Math.abs(x.v);},0);
 var nm=function(x){var m=x.v<0;if(x.k==='inc')return 'thu nhập '+(m?'ít hơn':'nhiều hơn');if(x.k==='loan')return (m?'trả nợ vay nhiều hơn':'trả nợ vay ít hơn');if(x.k==='oth'||x.k==='sh')return x.n;if(x.k==='big')return 'khoản chi lớn';if(x.k==='need')return 'thiết yếu';
  var g=o.G.map(function(z){return {n:z.n,v:z.p-z.a,k:z.k};}).filter(function(z){return m?z.v<0:z.v>0;}).sort(function(a,b){return Math.abs(b.v)-Math.abs(a.v);})[0];return g&&g.k!=='khac'&&Math.abs(g.v)>=Math.abs(x.v)*0.5?g.n:'linh hoạt';};
 var why=!l.length||!tot?'':Math.abs(l[0].v)>=tot*0.5?'chủ yếu do '+nm(l[0]):l.length>1&&Math.abs(l[0].v)+Math.abs(l[1].v)>=tot*0.75?'do '+nm(l[0])+' và '+nm(l[1]):'do nhiều khoản';
 return {t:'Để dư '+(up?'nhiều hơn':'ít hơn')+' kế hoạch '+mil(Math.abs(d))+(why?', '+why:''),c:up?'inc':'exp',s:''};}
function planTitle(pl){return pl.name||'Kế hoạch '+fmtD(pl.day);}
var PL_NM={need:'thiết yếu',flex:'linh hoạt',bigT:'khoản chi lớn',int:'lãi thẻ',start:'phần đã lệch tới lúc này',oth:'khoản khác',c0:'phần lệch có sẵn từ trước',no:'các kỳ chưa so được',run:'kỳ đang chạy'};
function planRangeSay(o){var d=o.d,t=fmtMY(o.R[o.M].date),fc=o.k0>=0&&o.k0<=o.M;if(d==null)return {t:'Chưa tính được số ở '+t,c:''};
 if(Math.abs(d)<PL_NEAR)return {t:(fc?'Tới ':'Hết ')+t+', '+(fc?'dự báo hiện tại vẫn sát kế hoạch':'tổng tiền còn lại sát kế hoạch'),c:'inc'};
 var up=d>0,big=o.W.reduce(function(v,z){return z[0]!=='int'&&z[1]*d>0?Math.max(v,Math.abs(z[1])):v;},0),l=o.W.filter(function(x){return (x[0]!=='int'||big<Math.abs(d)*.3)&&(up?x[1]>=1e5:x[1]<=-1e5);}).sort(function(a,b){return Math.abs(b[1])-Math.abs(a[1]);}),tot=l.reduce(function(v,x){return v+Math.abs(x[1]);},0),nm=function(x){var m=x[1]<0;return x[0]==='inc'?'thu nhập '+(m?'ít hơn':'nhiều hơn'):x[0]==='loan'?'trả nợ vay '+(m?'nhiều hơn':'ít hơn'):PL_NM[x[0]];};
 var why=!l.length?'':Math.abs(l[0][1])>=tot*0.5?'chủ yếu do '+nm(l[0]):Math.abs(l[0][1])+Math.abs(l[1][1])>=tot*0.75?'do '+nm(l[0])+' và '+nm(l[1]):'do nhiều khoản';
 return {t:(fc?'Tới ':'Hết ')+t+', '+'tổng tiền còn lại '+(up?'nhiều hơn':'ít hơn')+' kế hoạch '+milT(Math.abs(d))+(why?', '+why:''),c:up?'inc':'exp'};}
function plSg(v){v=Math.abs(v)<5e4?0:v;return v?(v>0?'+':'−')+mil(Math.abs(v)):'0';}
/* Tổng tiền còn lại đang nằm ở đâu */
function planWhere(tr,p,a){return tr('Ngoài quỹ (còn dư thật)',p.free,a.free,1,' sub')+tr('Quỹ khẩn cấp',Math.max(0,p.E),Math.max(0,a.E),1,' sub')+tr('Các quỹ khác',p.FB,a.FB,1,' sub');}
/* Mỗi bản một dòng ở tab CaiDat; ô của Google Sheet chứa tối đa 50.000 ký tự */
/* Một ô Google Sheet chứa tối đa 50.000 ký tự: bản dài thì chia ra nhiều ô, mỗi ô có số thứ tự và mã bản ở đầu, dấu hết ở cuối để dán lại ghép đúng */
function planCells(x){var j=JSON.stringify(x),P=[],i=0,e,c;if(j.length<=PL_CELL)return [j];
 while(i<j.length){e=Math.min(j.length,i+PL_CELL);c=j.charCodeAt(e-1);if(e<j.length&&c>=0xD800&&c<=0xDBFF)e--;P.push(j.slice(i,e));i=e;}
 return P.map(function(t,k){return '[[ô '+(k+1)+'/'+P.length+' '+x.id+']]'+t+'[[hết]]';});}
/* Đọc nội dung dán từ Sheet: một ô, hoặc nhiều ô (không cần đúng thứ tự). Trả về {x: bản} hoặc {miss: các ô còn thiếu} */
function planParse(t){var un=function(v){return v.replace(/""/g,'"');},by={},id='',n=0,re=/("?)\[\[ô (\d+)\/(\d+) ([^\]\s]+)\]\]([\s\S]*?)\[\[hết\]\]/g,m,i,a=[],miss=[];
 while((m=re.exec(t))){if(id&&m[4]!==id)return {two:1};id=m[4];n=Number(m[3]);by[m[2]]=m[1]?un(m[5]):m[5];}
 if(id){for(i=1;i<=n;i++){if(by[i]==null)miss.push(i);else a.push(by[i]);}if(miss.length)return {miss:miss,n:n};t=a.join('');}
 else{t=t.trim();if(/^".*"$/.test(t)&&/""/.test(t))t=un(t.slice(1,-1));}
 try{return {x:JSON.parse(t)};}catch(e){return {};}}
function planSheet(add){var b=planBase();plansOf().list.forEach(function(x){var n='Kế hoạch đã lưu: '+planTitle(x)+(b===x?' (đang dùng để so)':''),P=planCells(x);P.forEach(function(c,i){add(n+(P.length>1?' (ô '+(i+1)+'/'+P.length+')':''),c);});});
 if(b)planPairs(b).filter(function(q){return q.cy&&!q.run&&!q.no;}).slice(-12).forEach(function(q){var c=planCmp(b,q);add('So với kế hoạch: kỳ '+fmtD(q.cy.from)+' – '+fmtD(q.cy.to),c.say.t+'; để dư kế hoạch '+Math.round(c.P)+', thực tế '+Math.round(c.A)+'; '+c.why.filter(function(w){return w.v;}).map(function(w){return w.n+' '+(w.v>0?'+':'')+w.v;}).join(', '));});}
function fcPct(v){return String(v).replace('.',',')+'%';}
function fcEvery(n){return n>1?n+' năm':'Mỗi năm';}
function ymText(ym){return Number(ym.slice(5,7))+'/'+ym.slice(0,4);}
function fcMonths(l){return l.map(function(i){return [String(i),'Kỳ lương tháng '+i];});}
var FCM=[1,2,3,4,5,6,7,8,9,10,11,12];
function fcYears(v){var y=parseYMD(todayStr()).getFullYear(),o=[];for(var i=Math.min(y,Number(v)||y);i<=y+40;i++)o.push([String(i),String(i)]);return o;}
/* Kỳ lương tới: tháng sớm nhất chọn được cho lần tăng lương, khoản thay đổi */
function fcNextYm(){return fcStart(cycleAt(todayStr())).slice(0,7);}
function fcStart(cy){return cy.late?addDays(cy.from,cy.planDays):addDays(cy.to,1);}

/* ---------- Kế hoạch trả nợ: thẻ và trả trước khoản vay ---------- */
/* Trả đều tới hết, trả trước một lần vào ngày prepayAt. Kỳ có lần trả trước tính lãi theo ngày: trước ngày đó tính trên cả dư nợ, sau đó chỉ tính phần còn lại. left: còn nợ sau LOAN_MAX tháng */
var LOAN_MAX=600;
function loanSim(bal,r,pay,from,prepayAt,prepayAmt,pd){
 var interest=0,months=0,b=bal,d=from,pv=pd?prevMonthDay(from,pd):addMonths(from,-1),pre=!prepayAt;
 if(!(pay>0))return {interest:Infinity,months:0,left:bal};
 for(var i=0;i<LOAN_MAX&&b>0;i++){var it=b*r;if(!pre&&d>=prepayAt){var am=Math.min(prepayAmt,b);it-=am*r*Math.max(0,Math.min(1,dayDiff(prepayAt,d)/dayDiff(pv,d)));b-=am;pre=true;}
  it=Math.round(it);if(b<=0){interest+=it;break;}if(pay<=Math.min(it,Math.round(b*r)))return {interest:Infinity,months:Infinity,left:b};interest+=it;b=Math.max(0,b+it-pay);months++;pv=d;d=pd?nextMonthDay(d,pd):addMonths(d,1);}
 return {interest:interest,months:months,left:Math.round(b)};
}
function feeAt(L,date){var after=validYMD(L.feeUntil||'')&&date>L.feeUntil;return Math.max(0,Number(after?L.feeAfter:L.feePct)||0);} /* feeUntil: ngày cuối còn tính phí cũ */
function prepayCompare(a,amount){
 var L=a.loan||{};var li=loanInfo(a);var bal=li.bal;var r=(L.rate||0)/1200;if(!(bal>0)||!(r>0)||!(L.monthly>0))return null;
 var full=!!L.fullOnly;var x=full?bal:Math.min(amount,bal);var start=li.next&&li.next>=todayStr()?li.next:(L.payDay?(payDayIn(todayStr(),L.payDay)>=todayStr()?payDayIn(todayStr(),L.payDay):nextMonthDay(todayStr(),L.payDay)):addMonths(todayStr(),1));
 var pd=L.payDay||0;var base=loanSim(bal,r,L.monthly,start,'',0,pd);var now=loanSim(bal,r,L.monthly,start,todayStr(),x,pd);var feeNow=Math.round(x*feeAt(L,todayStr())/100);
 if(!isFinite(base.interest)){var lo=0,mn=Math.ceil(bal/1e5);while(!full&&mn-lo>1){var q=(lo+mn)>>1;if(isFinite(loanSim(bal,r,L.monthly,start,todayStr(),Math.min(bal,q*1e5),pd).interest))mn=q;else lo=q;}mn=Math.min(bal,mn*1e5);
  return {a:a,bad:true,x:x,full:full,feeNow:feeNow,ok:isFinite(now.interest),leftNow:now.left,monthsNow:now.months,min:mn,minFee:Math.round(mn*feeAt(L,todayStr())/100)}; /* trả hằng tháng chưa đủ lãi: không so được số lợi, chỉ nói trả trước thì ra sao. min: trả trước ít nhất chừng này thì nợ mới bắt đầu giảm */}
 var o={a:a,full:full,x:x,feeNow:feeNow,saveNow:Math.round(base.interest-now.interest),monthsLess:base.left>0?0:base.months-now.months,left:base.left,leftNow:now.left,monthsNow:now.months};
 if(validYMD(L.feeUntil||'')&&L.feeUntil>=todayStr()&&feeAt(L,addDays(L.feeUntil,1))!==feeAt(L,todayStr())){var w=addDays(L.feeUntil,1);var bw=balAtDate(bal,r,L.monthly,start,w,pd);var xw=full?bw:Math.min(x,bw);var later=loanSim(bal,r,L.monthly,start,w,xw,pd);
  if(bw>0)o.wait={date:w,x:xw,fee:Math.round(xw*feeAt(L,w)/100),save:Math.round(base.interest-later.interest),cost:Math.max(0,Math.round(later.interest-now.interest))};} /* cost: tiền lãi phải trả thêm trong những ngày chờ */
 o.netNow=o.saveNow-o.feeNow;if(o.wait)o.wait.net=o.wait.save-o.wait.fee;
 return o;
}
function balAtDate(bal,r,pay,from,to,pd){var b=bal,d=from;for(var i=0;i<600&&d<to&&b>0;i++){b=Math.max(0,b+Math.round(b*r)-pay);d=pd?nextMonthDay(d,pd):addMonths(d,1);}return Math.round(b);}
/* Tổng Thiết yếu, Linh hoạt (không gồm chi từ quỹ) của từng kỳ trong danh sách, theo kỳ áp dụng; tail = n: chỉ n ngày cuối mỗi kỳ, theo ngày chi thật */
function cycleSums(ps,tail,skip){var bd=bDater();var o=ps.map(function(p){var lo=tail?addDays(p.to,1-tail):p.from;return {lo:lo<p.from?p.from:lo,hi:p.to,TY:0,LH:0};});
 liveTx().forEach(function(t){if(t.type!=='expense'||t.fundId||(skip&&(skip[t.id]||skip[t.linkedId])))return;var n=txNeed(t);if(n==='NO')return;var d=tail?t.date:bd(t);for(var i=0;i<o.length;i++)if(d>=o[i].lo&&d<=o[i].hi){o[i][n==='TY'?'TY':'LH']+=t.amount;return;}});return o;}
/* Các kỳ đủ ngày, đủ dữ liệu trước kỳ cy */
function fullPrev(cy,n){var first=liveTx().reduce(function(m,t){return t.type==='expense'&&(!m||t.date<m)?t.date:m;},null);return prevCycles(cy,n).filter(function(p){return first&&fullCy(p,first)&&p.from>=first&&!(p.factor<1);});}
/* Phân vị q của một dãy số (nội suy) */
function quant(a,q){if(!a.length)return 0;var s=a.slice().sort(function(x,y){return x-y;});var i=(s.length-1)*q,k=Math.floor(i);return k+1<s.length?s[k]+(s[k+1]-s[k])*(i-k):s[k];}
/* Thiết yếu tối thiểu cần giữ tới ngày lương khi đã chi gần hết hoặc vượt trần: mức 3/4 số kỳ trước không vượt trong đúng số ngày cuối kỳ như vậy (tối đa 12 kỳ).
   Không vượt trần chia đều theo ngày; chưa đủ 3 kỳ để so thì lấy luôn mức chia đều này. Lương về trễ: tính cho 7 ngày tới. */
function needFloor(cy,st){var n=cy.late?7:cy.daysLeft+1;var even=st.cap.need*Math.min(1,n/Math.max(1,cy.planDays));var ps=fullPrev(cy,12);var v=ps.length<3?even:Math.min(even,quant(cycleSums(ps,n).map(function(x){return x.TY;}),0.75));
 return Math.round(v/1000)*1000;}
function spendReserve(cy,st){var left=Math.max(0,st.cap.need-st.need),fl=st.need>=0.9*st.cap.need?needFloor(cy,st):0; /* chỉ khi đã chi từ 90% trần: đầu kỳ phần trần còn lại đã đủ, khoản lớn (biếu, học phí) thường trả ngay sau lương */return {need:Math.max(left,fl),floor:fl>left?fl:0,flex:Math.max(0,st.cap.flex-st.flex)};}
/* Các kỳ trả vay chưa trả có hạn tới ngày lim (kể cả quá hạn) */
function loanDues(lim){return withHz(lim>todayStr()?lim:todayStr(),function(){return loanDuesIn(lim);});}
function loanDuesIn(lim){var out=[];loans().forEach(function(a){var li=loanInfo(a);if(!(li.bal>0))return;var owe=li.bal;var rr=(li.rate||0)/1200;loanInstallments(a).forEach(function(o){if(o.paid||o.date>lim||owe<=0)return;var it=Math.round(owe*rr);var p=Math.min(li.monthly,owe+it);out.push({a:a,date:o.date,amt:p});owe-=p-it;});});return out.sort(function(x,y){return x.date<y.date?-1:x.date>y.date?1:0;});}
/* Tiền cần giữ lại tới ngày lương: phần chi tiêu tới ngày lương (ngân sách còn lại, Thiết yếu không thấp hơn mức tối thiểu) + các kỳ trả vay tới trước ngày lương */
function cycleReserveParts(){
 var cy=cycleAt();var st=budgetStatus(cy);var sr=spendReserve(cy,st);
 var lim=cy.late?(addDays(todayStr(),7)>cy.to?addDays(todayStr(),7):cy.to):cy.to; /* lương về trễ: giữ luôn các kỳ trả vay đến hạn trong 7 ngày tới */
 return {spend:sr.need+sr.flex,floor:sr.floor,loan:loanDues(lim).reduce(function(s,x){return s+x.amt;},0)}; /* trả vay: các kỳ chưa trả tới cuối kỳ (lương trễ: tới 7 ngày tới), kể cả kỳ quá hạn */
}
function cycleReserve(){var r=cycleReserveParts();return r.spend+r.loan;}
var CARD_APR_DEFAULT=35; /* %/năm, dùng khi thẻ chưa khai lãi suất (ước tính thận trọng) */
/* Ngày nghỉ lễ. TET: từ 2026, mỗi năm 8 số: tháng ngày của mùng 1 Tết, rồi của Giỗ Tổ (10/3 âm). Lịch nghỉ từng năm do nhà nước công bố có thể xê dịch nên lấy rộng ra:
   Tết từ 2 ngày trước tới 5 ngày sau mùng 1, Quốc khánh cả ngày 1/9 và 3/9. 27/7 và 24/11 là ngày nghỉ theo Luật 52/2026/QH16. Lễ rơi vào cuối tuần thì nghỉ bù ngày làm việc kế tiếp */
var TET='02170426 02060416 01260404 02130423 02020412 01230401 02110419 01310409 02190428 02080417 01280406 02150424 02040413 01240403 02120420 02010410 01220429 02100419 01300407 02170426 02060415 01260404 02140422 02020411 01230401 02110420 02010409 02180428 02080417 01280406 02150424 02040413 01240402 02120421 02020410'.split(' '),OFFD={};
function weekEnd(d){var w=parseYMD(d).getDay();return w===0||w===6;}
/* Năm đã có thông báo nghỉ chính thức: [ngày đầu, ngày cuối nghỉ Tết so với mùng 1]; Quốc khánh nghỉ 2/9 và 3/9. Năm chưa có thông báo thì tính rộng hơn để nhắc sớm chứ không nhắc trễ */
var OFF_FIX={2027:[-2,4]};
function offDays(y){
 if(OFFD[y])return OFFD[y];var o={},t=TET[y-2026],F=OFF_FIX[y],D=function(x){return y+'-'+x.slice(0,2)+'-'+x.slice(2);},l=['0101','0430','0501','0727','0902','0903','1124'];
 if(t){l.push(t.slice(4));for(var i=F?F[0]:-2;i<=(F?F[1]:5);i++)o[addDays(D(t.slice(0,4)),i)]=1;}
 l=l.sort().map(D);l.forEach(function(d){o[d]=1;});if(!F)o[D('0901')]=1;l.forEach(function(d){if(!weekEnd(d))return;while(weekEnd(d)||o[d])d=addDays(d,1);o[d]=1;});return OFFD[y]=o;
}
function dayOff(d){return weekEnd(d)||!!offDays(Number(d.slice(0,4)))[d];}
/* Hạn nội bộ: sớm hơn hạn ngân hàng 2 ngày làm việc, bỏ qua cuối tuần và ngày lễ (tránh chuyển khoản liên ngân hàng ghi có chậm) */
function payByRaw(due){var d=due,n=0;for(var i=0;i<30&&n<2;i++){d=addDays(d,-1);if(!dayOff(d))n++;}return d;}
function payByDate(due){var d=payByRaw(due);return d<todayStr()?todayStr():d;}
/* Kế hoạch trả thẻ (gồm cả thẻ đã ẩn mà còn nợ), sau khi chừa chi tiêu, trả vay, khoản tới hạn trước ngày lương mà quỹ không đủ:
   1. trả đủ mức tối thiểu của mọi thẻ (tránh phí chậm trả, nợ xấu), hạn gần trước. Chưa có số của ngân hàng thì ước tính MIN_PCT% dư nợ sao kê;
   2. trả phần quá hạn đang chịu lãi, lãi suất cao trước;
   3. trả ĐỦ dư nợ sao kê chưa tới hạn để giữ miễn lãi, nếu trả đủ được trước hạn (kể cả nhờ chi tiêu tới ngày lương bằng chính thẻ đó để dùng phần tiền giữ cho chi tiêu); kỳ có hạn sau ngày lương thì để trả bằng lương;
   4. tiền còn lại trả bớt sao kê không trả đủ được, lãi suất cao trước;
   5. phần chưa lên sao kê: không trả sớm, chỉ nhắc hạn. */
var MIN_PCT=5;
/* Khoản định kỳ chi từ quỹ, khoản chi lớn đã rõ ngày: phần quỹ không đủ phải lấy từ tiền ngoài quỹ. Trả về hàm (từ, tới), gọi lần lượt theo thời gian vì có nhớ quỹ còn bao nhiêu; từ '' là gồm cả kỳ quá hạn chưa ghi */
function fundShortFn(){var td=todayStr(),lim=planLim();
 var lt=liveTx(),used=recUsed(),fb={};var rec=recList().filter(function(r){return !r.paused&&r.kind==='expense'&&r.amount>0&&recFund(r);});
 return function(from,to){var l=[],sh=0;if(!from){from=addDays(td,-35);if(S.settings.v2start&&S.settings.v2start>from)from=S.settings.v2start;}rec.forEach(function(r){recOccs(r,from,to).forEach(function(d){if(recOpen(r,d,lt,used))l.push({r:r,d:d});});});
  fcSettings().bigs.forEach(function(c){if(c.date&&!c.flex&&c.date>=td&&c.date>=from&&c.date<=to)l.push({r:{fundId:c.fundId,amount:c.amount},d:c.date});}); /* khoản chi lớn đã rõ ngày, không hoãn được */
  l.sort(function(x,y){return x.d<y.d?-1:x.d>y.d?1:0;}).forEach(function(x){var f=recFund(x.r);if(!f){sh+=x.r.amount;return;}if(fb[f.id]==null)fb[f.id]=fundFree(f,to<lim?to:lim); /* tính cả khoản nạp ghi trước tới ngày lương: tiền nạp đó đã trừ khỏi tiền ngoài quỹ rồi, coi quỹ thiếu nữa là trừ hai lần. Khoản nạp ghi cho kỳ sau thì chưa trừ vào đâu cả, nên không tính, kẻo tưởng quỹ đủ */var u=Math.max(0,x.r.amount-Math.max(0,fb[f.id]));fb[f.id]-=x.r.amount;if(u>0){sh+=u;fb[f.id]=Math.min(0,fb[f.id]+x.r.amount);}});return sh;};
}
function cardPlan(){return withHz(planLim(),cardPlanIn);}
function cardPlanIn(){
 var m=metrics();var rp=cycleReserveParts();var reserve=rp.spend+rp.loan;
 var cy=cycleAt();var t=todayStr();var payday=cy.late?addDays(t,7):addDays(cy.to,1);var short=fundShortFn()('',addDays(payday,-1)),cash0=Math.max(0,m.liquid-m.funds-reserve-short);
 var list=[];
 cards(true).forEach(function(a){var debt=cardDebtNow(a);if(a.archived&&!(debt>0))return;var ready=cardReady(a);var st=ready?cardStatus(a):null;var c=a.card||{};
  var apr=Number(c.apr)||0;var x={a:a,debt:debt,st:st,apr:apr||CARD_APR_DEFAULT,aprEst:!apr,minLeft:0,dueLeft:0,overLeft:0,paid:0,steps:[]};
  if(st&&!st.none&&st.left>0){var left=Math.min(st.left,debt);x.minLeft=Math.min(left,st.minLeft||0);if(st.daysLeft<0)x.overLeft=left;else x.dueLeft=left;
   if(!(st.min>0)){x.minLeft=Math.min(left,Math.max(0,Math.ceil(st.owed*MIN_PCT/100/1000)*1000-st.paid));x.minEst=x.minLeft>0;}}
  x.unbilled=Math.max(0,debt-x.overLeft-x.dueLeft);
  if(ready)x.parts=unbilledParts(a,x.unbilled);
  if(debt>0||x.dueLeft||x.overLeft)list.push(x);});
 var base=Math.max(0,m.liquid-m.funds-rp.loan-short);var cash=cash0,shiftLeft=Math.max(0,Math.min(base,rp.spend)),shift0=shiftLeft,steps=[]; /* shiftLeft: phần tiền giữ cho chi tiêu thật sự có trong tài khoản */
 var afterPay=function(x){return payByDate(x.st.due)>=payday;}; /* hạn nội bộ rơi vào hoặc sau ngày lương: trả bằng lương */
 var spendMin=0,spendFull=0;
 var give=function(x,amt,kind,why){amt=Math.round(amt);if(amt<=0)return;steps.push({a:x.a,amount:amt,kind:kind,why:why});x.paid+=amt;};
 var fullWhy=function(x,q){var keep=Math.round(x.st.owed*x.apr/100*Math.max(30,dayDiff(addDays(x.st.stmt,-15),payday))/365); /* lãi tránh được nếu trả đủ: tính từ giữa kỳ sao kê tới ngày lương */
  return 'Trả đủ sao kê '+fmtDM(x.st.stmt)+' để giữ miễn lãi, '+dueTxt(x.st.due)+(q>0?' (đỡ khoảng '+grp(keep)+' tiền lãi) · gồm '+grp(q)+' lấy từ tiền giữ cho chi tiêu':'');};
 /* hạn mức còn lại của thẻ sau khi trả đủ: đủ để quẹt phần chi tiêu chuyển sang. Thẻ đã ẩn thì không quẹt nữa */
 var limOf=function(x){return x.a.archived?0:x.a.card&&x.a.card.limit>0?Math.max(0,x.a.card.limit-(x.debt-(x.minPaid||0)-x.dueLeft)):Infinity;};
 /* 1. tối thiểu */
 list.filter(function(x){if(x.minLeft>0&&!x.overLeft&&afterPay(x)){x.minLater=true;return false;}return x.minLeft>0;}).sort(function(p,q){return p.st.due<q.st.due?-1:1;}).forEach(function(x){
  var p=Math.min(cash,x.minLeft);cash-=p;var q=Math.min(shiftLeft,x.minLeft-p);shiftLeft-=q;spendMin+=q;p+=q;x.minPaid=p; /* tối thiểu quan trọng hơn chi tiêu: thiếu thì lấy cả tiền giữ cho chi tiêu */
  x.minShift=q;if(x.overLeft)x.overLeft-=p;else{x.dueLeft-=p;if(p>0&&!x.dueLeft){x.full=true;give(x,p,'full','');x.fullStep=steps[steps.length-1];x.lim=limOf(x);x.shift=0;x.cashFull=p-q;return;}} /* mức tối thiểu bằng cả sao kê: trả vậy là đủ */
  if(p>0)give(x,p,'min','Trả tối thiểu '+(x.minEst?'khoảng '+grp(x.minLeft)+' (ước tính '+MIN_PCT+'% vì chưa nhập số của ngân hàng)':'còn thiếu '+grp(x.minLeft))+' để khỏi phí chậm trả, nợ xấu, '+dueTxt(x.st.due)+(q?' · gồm '+grp(q)+' lấy từ tiền giữ cho chi tiêu':'')+(p<x.minLeft?' · còn thiếu '+grp(x.minLeft-p):''));
  if(p<x.minLeft)x.minShort=x.minLeft-p;});
 /* 2. phần quá hạn đang chịu lãi. 4. sao kê không trả đủ được trước hạn: cùng cách trả bớt */
 var byApr=function(p,q){return (q.apr-p.apr)||(p.st.due<q.st.due?-1:1);},part=function(k,why){list.filter(function(x){return x[k]>0&&(k==='overLeft'||x.cantFull);}).sort(byApr).forEach(function(x){var p=Math.min(cash,x[k]);cash-=p;x[k]-=p;
  var old=k==='overLeft'&&steps.filter(function(z){return z.a===x.a&&z.kind==='interest';})[0];if(p>0&&old){old.amount+=p;x.paid+=p;return;} /* có thêm tiền thì cộng vào bước đã có của thẻ đó */
  if(p>0)give(x,p,'interest',why+' ('+(x.aprEst?'lãi ước tính ':'lãi ')+String(x.apr).replace('.',',')+'%/năm)');});};
 part('overLeft','Trả phần quá hạn đang chịu lãi');
 /* 3. trả đủ sao kê chưa tới hạn */
 var merge=function(x){for(var i=steps.length-1;i>=0;i--)if(steps[i].a===x.a&&steps[i].kind==='min'){var v=steps[i].amount;steps.splice(i,1);x.paid-=v;return v;}return 0;}; /* gộp bước tối thiểu vào bước trả đủ của cùng thẻ */
 /* thẻ đã trả đủ bằng tiền rảnh mà còn hạn mức thì đổi sang dùng tiền giữ cho chi tiêu, nhường tiền rảnh cho thẻ đã ẩn hoặc hết hạn mức */
 var room=function(x){return x.fullStep?Math.max(0,Math.min(x.cashFull,x.lim-x.shift-(x.minShift||0))):0;},yieldCash=function(v){list.forEach(function(x){var t=Math.min(v,shiftLeft,room(x));if(!(t>0))return;v-=t;x.cashFull-=t;x.shift+=t;shiftLeft-=t;spendFull+=t;cash+=t;});};
 list.filter(function(x){return x.dueLeft>0;}).sort(byApr).forEach(function(x){
  var need=x.dueLeft;
  if(afterPay(x)){x.later='due';return;} /* hạn sau ngày lương: để trả bằng lương, giữ tiền cho phần đang chịu lãi */
  x.lim=limOf(x);
  var lm=Math.max(0,x.lim-(x.minShift||0)),v=need-cash-lm;if(v>0&&cash+shiftLeft>=need&&list.reduce(function(s,y){return s+room(y);},0)>=v)yieldCash(v);
  var c=Math.min(cash,need);if(need-c<=Math.min(shiftLeft,lm)){x.shift=need-c;x.cashFull=c+(x.minPaid||0)-(x.minShift||0);cash-=c;shiftLeft-=x.shift;spendFull+=x.shift;x.full=true;x.dueLeft=0;give(x,need+merge(x),'full','');x.fullStep=steps[steps.length-1];return;}
  x.cantFull=true;});
 yieldCash(list.reduce(function(s,x){return s+x.overLeft+(x.cantFull?x.dueLeft:0);},0)-cash); /* phần quá hạn và thẻ không trả đủ được thì cũng trả bớt được nhiều hơn */
 list.forEach(function(x){if(x.fullStep)x.fullStep.why=fullWhy(x,x.shift+(x.minShift||0));});
 part('overLeft','Trả phần quá hạn đang chịu lãi');
 part('dueLeft','Trả bớt sao kê không trả đủ được trước hạn');
 var lack=list.reduce(function(s,x){return s+x.overLeft+(x.cantFull?x.dueLeft:0);},0);
 return {cash:cash0,reserve:reserve,short:short,lack:lack,minLack:list.reduce(function(s,x){return s+(x.minShort||0);},0),spendRes:rp.spend,floor:rp.floor,loanRes:rp.loan,spendUsed:spendMin+spendFull,spendMin:spendMin,spendFull:spendFull,left:cash,payday:payday,list:list,steps:steps,
  remain:list.reduce(function(s,x){return s+Math.max(0,x.debt-x.paid);},0)};
}
/* Tiền chừa cho nợ thẻ còn miễn lãi, chia theo ngày tới hạn (hạn nội bộ):
   - tới hạn trước ngày lương: chừa đủ từ tiền đang có;
   - tới hạn sau ngày lương: gộp mọi thẻ theo từng kỳ lương, lấy tiền dư các kỳ đó trả lần lượt (dư thì chuyển sang kỳ sau), chỉ chừa phần thiếu.
   Tiền dư một kỳ = lương − trả vay − ngân sách − khoản định kỳ chi từ quỹ mà quỹ không đủ. Không trừ khoản nạp quỹ: trả thẻ trước rồi mới nạp quỹ. */
/* Chia phần còn được chi tới ngày lương cho từng hạng mục: v = mã hạng mục → số tiền (tròn nghìn), own = có mức riêng, cut = mức riêng bị thu nhỏ. hs: {near, all} = mục ngân sách → hạng mục → số đã chi ở các kỳ trước.
   Hạng mục có mức riêng: mức còn lại (đã vượt thì 0), thu nhỏ theo tỷ lệ nếu cộng lại quá phần còn của mục. Phần còn lại của mục chia cho các hạng mục không có mức riêng theo số đã chi các kỳ trước.
   Hạng mục mặc định chi từ quỹ không tính mức riêng vì không dùng ngân sách này. */
function leftByCat(cy,st,hs){
 var sr=spendReserve(cy,st),left={},own={},v={},cut={},spent={};Object.keys(st.cats).forEach(function(k){if(k!=='NO')Object.keys(st.cats[k]).forEach(function(id){spent[id]=(spent[id]||0)+st.cats[k][id];});});
 Object.keys(st.cap.items).forEach(function(id){var c=catById(id),k=catSec(c);if(k==='NO'||catFund(c))return;own[id]=1;(left[k]||(left[k]={}))[id]=Math.max(0,st.cap.items[id]-(spent[id]||0));});
 var sum=function(o){return Object.keys(o||{}).reduce(function(s,k){return s+o[k];},0);},add=function(id,x){if(x>0)v[id]=(v[id]||0)+x;};
 var share=function(x,secs){if(!(x>0))return;[[hs.near,1],[hs.all,1],[hs.near,0],[hs.all,0]].some(function(q){var w={};secs.forEach(function(k){var h=q[0][k]||{};Object.keys(h).forEach(function(id){var c=catById(id);if((q[1]&&own[id])||(c&&(c.archived||catFund(c))))return;w[id]=(w[id]||0)+h[id];});});var tw=sum(w);if(!(tw>0))return false;Object.keys(w).forEach(function(id){add(id,x*w[id]/tw);});return true;});};
 var fill=function(x,k){var l=left[k]||{},t=sum(l),f=t>x?x/t:1;Object.keys(l).forEach(function(id){add(id,l[id]*f);if(f<0.999)cut[id]=1;});share(x-t*f,[k]);};
 if(sr.floor){var keep=own;own={};share(sr.need,['TY']);own=keep;Object.keys(left.TY||{}).forEach(function(id){delete own[id];});}else fill(sr.need,'TY'); /* Thiết yếu đã chi gần hết trần: mức tối thiểu lấy theo các kỳ trước nên chia hết theo các kỳ trước */
 var gl={};GROUPS.forEach(function(g){var k=g[0],cap=st.cap.groups[k]||0;gl[k]=cap>0?Math.max(0,cap-(st.groups[k]||0)):sum(left[k]);});
 var tg=sum(gl),fg=tg>sr.flex?sr.flex/tg:1;Object.keys(gl).forEach(function(k){fill(gl[k]*fg,k);});share(sr.flex-tg*fg,GROUPS.map(function(g){return g[0];}));
 Object.keys(v).forEach(function(id){v[id]=Math.floor(v[id]/1000+1e-6)*1000;});return {v:v,own:own,cut:cut};
}
/* Phần ngân sách còn lại thường quẹt thẻ, tới hạn sau ngày lương: cộng từng hạng mục (còn được chi × tỷ lệ hay quẹt thẻ).
   Tỷ lệ của hạng mục = trung vị các kỳ có chi hạng mục đó trong tối đa 6 kỳ trước, tròn 1%; chi ở dưới 2 kỳ thì lấy tỷ lệ chung ở phân vị 1/4. Chưa đủ 3 kỳ thì không ước tính.
   Chia cho từng thẻ theo mức hạng mục đó đã dùng, rồi chia đều theo ngày để biết rơi vào sao kê nào. Bỏ thẻ quá hạn, chưa khai ngày sao kê hoặc hạn mức; chỉ quẹt tới 85% hạn mức. Phần của thẻ bị bỏ không dồn sang thẻ khác.
   out.info: số liệu để hiện chi tiết: ps (các kỳ đã so), rows (từng hạng mục), qr (tỷ lệ chung), skip (phần không tính và lý do). Tổng rows − tổng skip = tổng out. */
function cardFloat(P){
 var td=todayStr(),cy=cycleAt(td),n=dayDiff(td,P.payday),ps=fullPrev(cy,6),out=[];if(ps.length<3||!(n>0)||!(P.spendRes>0))return out;
 var w={},wc={},hs={near:{},all:{}},pc={},sum=ps.map(function(p){return {lo:p.from,hi:p.to,near:addDays(p.to,1-n),card:0,all:0};});
 var inc=function(o,k,x){o[k]=(o[k]||0)+x;};
 liveTx().forEach(function(t){if(t.type!=='expense'||t.fundId||txNeed(t)==='NO')return;for(var i=0;i<sum.length;i++){var p=sum[i];if(t.date<p.lo||t.date>p.hi)continue;
  var a=accById(t.accountId),id=t.categoryId||'none',k=txSec(t),q=pc[id]||(pc[id]={}),e=q[i]||(q[i]={card:0,all:0});p.all+=t.amount;e.all+=t.amount;inc(hs.all[k]||(hs.all[k]={}),id,t.amount);if(t.date>=p.near)inc(hs.near[k]||(hs.near[k]={}),id,t.amount);
  if(a&&a.type==='credit'){p.card+=t.amount;e.card+=t.amount;inc(w,a.id,t.amount);inc(wc[id]||(wc[id]={}),a.id,t.amount);}return;}});
 var r100=function(x){return Math.round(x*100)/100;},qr=r100(quant(sum.map(function(x){return x.all>0?x.card/x.all:0;}),0.25)),lb=leftByCat(cy,budgetStatus(cy),hs),left=lb.v,info=out.info={ps:sum,qr:qr,rows:[],skip:[]};
 var per={};Object.keys(left).forEach(function(id){if(!(left[id]>0))return;var q=pc[id]||{},l=Object.keys(q).map(function(i){return q[i].all>0?q[i].card/q[i].all:0;}),few=l.length<2,r=few?qr:r100(quant(l,0.5)),amt=Math.round(left[id]*r);
  info.rows.push({id:id,left:left[id],r:r,few:few,amt:amt,own:!!lb.own[id],cut:!!lb.cut[id]});if(!(amt>0))return;
  var u=wc[id]||w,tu=Object.keys(u).reduce(function(s,k){return s+u[k];},0);Object.keys(u).forEach(function(k){inc(per,k,amt*u[k]/tu);});});
 info.rows.sort(function(x,y){return y.amt-x.amt||y.left-x.left;});
 var skip=function(a,v,why){v=Math.round(v);if(v>0)info.skip.push({name:a.name,amt:v,why:why});};
 cards(true).forEach(function(a){if(!per[a.id])return;var c=a.card||{},sh=per[a.id];if(a.archived)return skip(a,sh,'thẻ đã ẩn');if(!cardReady(a))return skip(a,sh,'chưa khai ngày sao kê');if(!(c.limit>0))return skip(a,sh,'chưa khai hạn mức');
  var debt=cardDebtNow(a),st=cardStatus(a);if(!st.none&&debt>0&&st.left>0&&st.daysLeft<0)return skip(a,sh,'thẻ đang quá hạn');
  var amt=Math.min(sh,Math.max(0,c.limit*0.85-debt));skip(a,sh-amt,'vượt 85% hạn mức');if(!(amt>0))return;
  var base=stmtBase(a),first=base>td||st.actual&&st.calc===td?addDays(base,1):td,by={},lo={},hi={},pre=0; /* hôm nay là ngày sao kê mà chưa có số ngân hàng: khoản quẹt hôm nay vẫn vào sao kê này */for(var i=0;i<n;i++){var d=addDays(td,i);var k=payByDate(dueOf(c,nextStmt(c,d<first?first:d)));if(k>=P.payday){by[k]=(by[k]||0)+1;if(!lo[k])lo[k]=d;hi[k]=d;}else pre++;}skip(a,amt*pre/n,'phải trả trước ngày lương');
  Object.keys(by).forEach(function(k){var v=Math.round(amt*by[k]/n);if(v>0)out.push({a:a,amt:v,by:k,lo:lo[k],hi:hi[k]});});});
 var tot=function(l){return l.reduce(function(s,x){return s+x.amt;},0);},big=out.reduce(function(m,x){return !m||x.amt>m.amt?x:m;},null);if(big)big.amt+=tot(info.rows)-tot(info.skip)-tot(out); /* lệch vài đồng do làm tròn: dồn vào khoản lớn nhất để cộng tay khớp */
 return out;
}
/* 2.22: các khoản thưởng đã khai ở Dự báo, dự kiến nhận trong khoảng ngày (theo ngày lương của tháng thưởng, mỗi năm một lần). Đã ghi nhận thưởng từ nửa số đó trong 45 ngày trước thì coi như đã về, không tính nữa */
function bonusGot(d,amt){var lo=addDays(d,-45),s=0;liveTx().forEach(function(t){if(t.type!=='income'||t.date<lo||t.date>todayStr())return;var c=catById(t.categoryId);if(c&&c.role==='bonus')s+=t.amount;});return s>=amt/2;}
function bonusDue(from,to){
 var fs=fcSettings(),pd=budget().payDay,o=[];[[fs.tet,fs.tetMonth,'thưởng Tết'],[fs.oth,fs.othMonth,'thưởng']].forEach(function(q){if(!(q[0]>0))return;for(var y=Number(from.slice(0,4));y<=Number(to.slice(0,4));y++){var d=clampDay(y,q[1],pd);if(d>=from&&d<=to&&!bonusGot(d,q[0]))o.push({n:q[2],amt:q[0],d:d});}});return o;
}
/* Nợ thẻ đang có, chia theo ngày phải trả (by: hạn nội bộ, '' khi chưa khai ngày sao kê). hot: đã quá hạn; k: i trả góp, u chưa lên sao kê */
function cardOwed(){var o=[];cards(true).forEach(function(a){var debt=cardDebtNow(a);if(!(debt>0))return;if(!cardReady(a))return o.push({a:a,amt:debt,by:'',due:''});
 var st=cardStatus(a),left=st.none?0:Math.min(st.left,debt);if(left>0)o.push({a:a,amt:left,by:payByDate(st.due),due:st.due,hot:st.daysLeft<0});
 unbilledParts(a,debt-left).forEach(function(x,i){o.push({a:a,amt:x.amt,by:payByDate(x.due),due:x.due,k:i?'i':'u'});});});return o;}
/* 2.25: lịch trả thẻ dùng chung cho Dự báo và Kế hoạch trả nợ. ex: nợ đang có; fl: phần còn được chi kỳ này thường quẹt thẻ, tới hạn sau ngày lương; w: mỗi thẻ thường gánh bao nhiêu phần chi tiêu một kỳ (tối đa 6 kỳ trước, chưa đủ 3 kỳ thì không ước tính).
   Chỉ nhớ trong một lần chạy liền mạch vì Dự báo gọi lại nhiều lần với cùng số liệu */
var CLOTS=null;
function cardLots(){return withHz(planLim(),cardLotsIn);}
function cardLotsIn(){
 if(CLOTS)return CLOTS;var P=cardPlan(),fl=budget().salary>0?cardFloat(P):[],o={ex:cardOwed(),fl:fl,rest:P.spendRes,w:[],wi:null},ps=fullPrev(cycleAt(),6);
 if(ps.length>=3){var c=ps.map(function(){return {all:0,card:0};}),by={},tc=0;liveTx().forEach(function(t){if(t.type!=='expense'||t.fundId||txNeed(t)==='NO')return;for(var i=0;i<ps.length;i++)if(t.date>=ps[i].from&&t.date<=ps[i].to){c[i].all+=t.amount;var a=accById(t.accountId);if(a&&a.type==='credit'){c[i].card+=t.amount;by[a.id]=(by[a.id]||0)+t.amount;tc+=t.amount;}return;}});
  var q=quant(c.map(function(x){return x.all>0?x.card/x.all:0;}),0.5);o.wi={q:q,ps:ps.map(function(p,i){return {lo:p.from,hi:p.to,all:c[i].all,card:c[i].card};})};if(tc>0&&q>0)readyCards().forEach(function(a){var st=cardStatus(a);if(!by[a.id]||!(a.card.limit>0)||(!st.none&&st.left>0&&st.daysLeft<0&&cardDebtNow(a)>0))return;o.w.push({a:a,r:q*by[a.id]/tc,sh:by[a.id]/tc,cap:a.card.limit*0.85});});}
 CLOTS=o;Promise.resolve().then(function(){CLOTS=null;});return o;
}
/* Quẹt đều từ ngày p tới end bằng thẻ a: phần tới hạn sau end, theo ngày phải trả. Tính theo từng kỳ sao kê cho nhanh */
function swipeLag(a,p,end){var n=dayDiff(p,end)+1,o=[],d=p;for(var g=0;g<12&&d<=end;g++){var s=nextStmt(a.card,d),z=s<end?s:end,by=payByDate(dueOf(a.card,s));if(by>end)o.push({by:by,f:(dayDiff(d,z)+1)/n,lo:d,hi:z,n:dayDiff(d,z)+1,all:n});d=addDays(z,1);}return o;}
/* bonus: cộng thưởng đã khai vào đúng kỳ lương nhận thưởng (chỉ giúp trả các khoản tới hạn từ kỳ đó về sau) */
function cardSetAside(P,bonus){return withHz(planLim(),function(){return cardSetAsideIn(P,bonus);});}
function cardSetAsideIn(P,bonus){
 var m=metrics(),b=budget(),td=todayStr(),cy=cycleAt();var o={hot:0,hotL:[],before:0,after:0,beforeL:[],cycles:[],later:0,noDate:false,fl:0,flLater:0,bonus:[]};
 var after=o.afterL=[];var put=function(a,amt,due,k){if(!(amt>0))return;var by=due?payByDate(due):'';if(by&&by>=P.payday){o.after+=amt;after.push({a:a,amt:amt,by:by,due:due,k:k});}else{if(!due)o.noDate=true;o.before+=amt;o.beforeL.push({a:a,amt:amt,by:by,due:due,k:k});}};
 cardOwed().forEach(function(x){if(x.hot){o.hot+=x.amt;o.hotL.push(x);}else put(x.a,x.amt,x.due,x.k);});
 var fundShort=fundShortFn();
 o.short=fundShort('',addDays(P.payday,-1));
 var fl=b.salary>0?cardFloat(P):[];o.fl=fl.reduce(function(s,x){return s+x.amt;},0);o.flList=fl;o.flInfo=fl.info; /* phần sẽ quẹt thẻ, tới hạn sau ngày lương */
 if(after.length||fl.length){
  if(!(b.salary>0))o.later=o.after; /* chưa khai lương: không ước tính được, chừa đủ */
  else{var maxBy=function(x,y){return y.by>x?y.by:x;};var last0=after.reduce(maxBy,''),last=fl.reduce(maxBy,last0),runF=0;var dues=function(to){return loanDues(to).reduce(function(s,x){return s+x.amt;},0);};
   var from=P.payday,paid=dues(addDays(from,-1)),run=0,far=addDays(td,395),loan0=0;
   for(var k=0;k<62&&from<=last;k++){var next=payOnOrAfter(addDays(from,15));if(k===0&&cy.late)next=payOnOrAfter(addDays(cy.to,15));if(next<=from)next=addDays(from,30);var to=addDays(next,-1);
    var loan;if(to<=far){var all=dues(to);loan=all-paid;paid=all;loan0=loan;}else loan=loan0; /* lịch vay chỉ có 400 ngày tới: xa hơn lấy như kỳ trước */var sh=fundShort(from,to);
    var inCy=function(s,x){return s+(x.by>=from&&x.by<=to?x.amt:0);};var card=after.reduce(inCy,0),flC=fl.reduce(inCy,0);fl.forEach(function(x){if(x.by>=from&&x.by<=to)x.pay=from;});var bo=bonus?bonusDue(from,to):[];o.bonus=o.bonus.concat(bo);var spare=b.salary-loan-b.need-b.flex-sh+bo.reduce(function(s,x){return s+x.amt;},0);
    run+=spare-card;runF+=spare-card-flC;if(from<=last0)o.later=Math.max(o.later,-run);o.flLater=Math.max(o.flLater,-runF);o.cycles.push({from:from,loan:loan,short:sh,spare:spare,card:card,fl:flC,own:from<=last0});from=next;}}}
 var mt=withHz(td,metrics);o.cash=mt.liquid-mt.funds;o.fut=o.cash-(m.liquid-m.funds);o.set=o.before+o.later;o.max=Math.round(o.cash-o.fut-P.spendRes-P.loanRes-o.hot-o.short-o.set);
 /* Bị hụt và có phần thường quẹt thẻ: tách tiền mặt tới ngày lương (pre) và kết quả khi tính cả thẻ phải trả ở các kỳ sau (net). Các kỳ sau coi như không quẹt tiếp để khỏi che phần thiếu. */
 o.split=o.max<=-1e5&&o.fl>=1e5;if(o.split){o.pre=Math.round(o.cash-o.fut-P.spendRes+o.fl-P.loanRes-o.hot-o.short-o.before);o.net=Math.round(o.pre-o.flLater);}
 return o;
}
/* Bảng tiền ở đầu trang Kế hoạch trả nợ: tiền đang có trừ mọi khoản phải lo tới ngày lương, kèm kết luận */
var dnTr=function(v){return mil(Math.floor(v/1e5)*1e5);},upTr=function(v){return mil(Math.ceil(v/1e5)*1e5);};
function splitText(P,o){
 var d=fmtDM(P.payday),lim=spendCap(P,o.pre,o.net,o.fl),use=' Nếu quẹt thẻ khoảng '+mil(Math.round(o.fl/1e5)*1e5)+' như các kỳ trước';
 var t=use+(o.pre<=-1e5?' thì tới ngày lương '+d+' vẫn hụt khoảng '+upTr(-o.pre)+' tiền mặt.':o.pre<1e5?' thì vừa đủ tiền tới ngày lương '+d+'.':' thì đủ tiền tới ngày lương '+d+', còn khoảng '+dnTr(o.pre)+'.');
 if(o.net>-1e5)return t+' Số còn lại cộng với lương các kỳ sau '+(o.net<0?'gần đủ':'đủ')+' trả tiền thẻ.';
 return t+(o.flLater>0?(o.pre<=-1e5?' Tính cả':' Nhưng tính cả')+' tiền thẻ phải trả ở các kỳ lương sau thì thiếu khoảng '+upTr(-o.net)+'.':'')+(lim>=1e5?' Muốn khỏi thiếu, từ nay tới ngày lương chi khoảng '+dnTr(lim)+' thay vì '+mil(P.spendRes)+', kể cả quẹt thẻ.':' Tiền đang có không đủ trả nợ, kể cả khi chưa chi tiêu gì.');
}

/* ---------- 2.20: trả trước khoản vay theo dự báo dòng tiền ---------- */
var PRE_WIN=24,PRE_ACT=12,PRE_MIN=1e7; /* số kỳ sau khi trả phải vẫn đủ tiền; số kỳ tới mà app khuyên làm; số trả bớt nhỏ nhất */
/* Ngày phí trả trước giảm, nếu còn ở phía trước */
function feeDrop(L){return validYMD(L.feeUntil||'')&&L.feeUntil>=todayStr()&&(Number(L.feeAfter)||0)<(Number(L.feePct)||0)?addDays(L.feeUntil,1):'';}
/* Ngày trả trong kỳ lương p tới end: ngày lương, hoặc ngày phí giảm nếu rơi vào giữa kỳ */
function preDate(L,p,end){var w=feeDrop(L);var t=todayStr();return w&&w>p&&w<=end?w:p<t?t:p;}
/* Dự báo tính lãi trọn tháng ở mỗi ngày trả góp. Trả trước ngày d thì phần lãi lệch so với ngày trả góp gần nhất trong kỳ, tính bằng số tháng: dương là từ ngày đó tới d vẫn chịu lãi, âm là trả sớm hơn ngày đó nên được bớt */
function preLag(L,end,d){if(!(L.payDay>0))return 0;var l=payDayIn(end,L.payDay);if(l>end)l=prevMonthDay(end,L.payDay);return d>=l?dayDiff(l,d)/dayDiff(l,nextMonthDay(l,L.payDay)):-Math.min(1,dayDiff(d,l)/dayDiff(prevMonthDay(l,L.payDay),l));}
/* Tổng tiền phải đưa cho ngân hàng ở một lần trả trước: gốc, phí, lãi những ngày lẻ */
function paySum(q){return q.amt+q.fee+(q.int||0);}
/* Khoản vay tính được: có lãi, có ngày trả, số trả mỗi tháng nhiều hơn tiền lãi */
function preLoans(){return loans().filter(function(a){var L=a.loan||{},i=loanInfo(a);return i.bal>0&&L.rate>0&&L.payDay>0&&L.monthly>Math.round(i.bal*L.rate/1200);}).sort(function(x,y){return y.loan.rate-x.loan.rate;});}
/* Tiền phải giữ lại sau khi trả khoản a ở kỳ i: một kỳ Thiết yếu + phần quỹ khẩn cấp còn thiếu (1 tháng nếu vay lãi trên 12%, còn lại đủ mục tiêu), như thứ tự chia thưởng */
function preFloor(R,a,i){var M=emMonth(),T=R.Et||3*M,r=R.rows[i];return r.need+Math.max(0,(a.loan.rate>12?Math.min(M,T):T)-r.E);}
/* Số tiền dùng được ở kỳ k mà các kỳ trong PRE_WIN kỳ sau vẫn còn đủ phần phải giữ */
function preRoom(R,a,k){var v=Infinity;for(var i=k;i<R.rows.length&&i<=k+PRE_WIN;i++)v=Math.min(v,R.rows[i].free-R.rows[i].card-preFloor(R,a,i));return v;}
/* F (có trả trước) so với R (không trả): không kỳ nào xấu đi */
function preSafe(F,R,a,k){var ho=function(z){return z.wait.reduce(function(t,x){return t+x.amt;},0);};for(var i=k;i<R.rows.length&&i<=k+PRE_WIN;i++){var f=F.rows[i],r=R.rows[i];
  if(f.card>r.card+1||f.sh>r.sh+1||f.fromE>r.fromE+1||f.fromS+f.fromL>r.fromS+r.fromL+1||f.skip>r.skip+1||f.short>r.short+1||f.E<r.E-1||f.fb<r.fb-1||ho(f)>ho(r)+1||f.free<Math.min(r.free,preFloor(F,a,i))-1)return false;}return true;}
/* Thử trả khoản a ở kỳ k trên nền R (đã có các lần trả pre). max: không trả quá số này. Trả về null nếu không đủ tiền hoặc không có lợi */
function preTry(run,R,pre,a,k,max){
 var r=R.rows[k],bal=r.lb[a.id],L=a.loan;if(!(bal>0))return null;var end=addDays(R.rows[k+1].date,-1),pd=preDate(L,r.date,end),fr=1+feeAt(L,pd)/100+Math.max(0,preLag(L,end,pd))*L.rate/1200,last=R.rows.length-1;
 var go=function(x){var p=pre.concat([{k:k,id:a.id,amt:x}]),F=run(p);if(!preSafe(F,R,a,k))return null;var g=F.rows[last].net-R.rows[last].net;return g>1e5?{F:F,pre:p,pay:F.rows[k].paid.filter(function(q){return q.id===a.id;})[0],gain:g}:null;};
 if(!(max<bal)&&r.free-r.card-preFloor(R,a,k)>=bal*fr){var t=go(bal);if(t)return t;} /* trả hết thì các kỳ sau khỏi trả góp nên phải chạy thử mới biết đủ hay không */
 if(L.fullOnly)return null;var x=Math.floor(Math.min(bal,max==null?Infinity:max,preRoom(R,a,k)/fr)/1e6)*1e6;return x>=PRE_MIN?go(x):null;
}
/* Một cách dùng tiền dư. c.hold: để dành cho khoản này trước; c.once: trả bớt khoản khác một lần rồi mới để dành; c.wait: chờ tới ngày giảm phí */
/* z: lần trả đầu đã chọn, các lần sau xét từ kỳ kế tiếp */
function preRun(run,R0,ls,H,c,z){
 var R=z?z.F:R0,pre=z?z.pre:[],pays=z?[z.pay]:[],done={};if(z&&z.pay.full)done[z.pay.id]=1;
 for(var k=z?z.pay.k+1:0;k<H;k++)ls.forEach(function(a){if(done[a.id])return;
  if(c.hold&&a!==c.hold&&!done[c.hold.id]&&!(c.once&&!pays.length))return;
  var w=c.wait?feeDrop(a.loan):'';if(w&&addDays(R.rows[k+1].date,-1)<w)return;
  var t=preTry(run,R,pre,a,k);if(!t)return;R=t.F;pre=t.pre;pays.push(t.pay);if(t.pay.full)done[a.id]=1;});
 return {c:c,pays:pays,F:R,gain:R.rows[R.rows.length-1].net-R0.rows[R0.rows.length-1].net};
}
function prepayPlan(){
 var ls=preLoans();if(!(budget().salary>0)||!ls.length)return {ls:ls};
 var H=Math.min(120,ls.reduce(function(m,a){return Math.max(m,loanInfo(a).months||0);},0)+1),N=H+PRE_WIN;
 var run=function(pre){return forecast({n:N,pre:pre});},runR=function(pre){return forecast({n:N,pre:pre,real:1});};
 var R0=run([]),X0=runR([]);if(!X0.act)X0=null;
 var part=ls.filter(function(a){return !a.loan.fullOnly;}),drop=ls.some(function(a){return feeDrop(a.loan);}),cs=[{}];if(drop)cs.push({wait:1});
 if(ls.length>1)ls.filter(function(a){return a.loan.fullOnly;}).forEach(function(a){cs.push({hold:a});if(part.length)cs.push({hold:a,once:1});if(drop)cs.push({hold:a,wait:1});});
 var seen={},st=cs.map(function(c){return preRun(run,R0,ls,H,c);}).filter(function(x){var key=x.pays.map(function(q){return q.id+q.k+':'+q.amt;}).join();if(!x.pays.length||seen[key])return false;seen[key]=1;return true;}).sort(function(x,y){return y.gain-x.gain;});
 var o={ls:ls,R:R0,X:X0,st:st,best:st[0]||null,H:H};if(!o.best)return o;
 /* Lần trả đầu tiên phải đủ tiền cả khi chi như các kỳ gần đây: xét từng cách từ lợi nhất, lấy cách đầu tiên có kỳ trả được trong PRE_ACT kỳ tới, khuyên theo số nhỏ hơn */
 var by=function(id){return ls.filter(function(z){return z.id===id;})[0];},set=function(x){o.best=x;o.first=x.pays[0];o.a=by(o.first.id);o.bud=o.first.amt;},u=null;set(o.best);o.real=0;
 if(!X0)u=o.first.k<PRE_ACT?preTry(run,R0,[],o.a,o.first.k,o.bud):null;
 else st.some(function(x){var q=x.pays[0],a=by(q.id);if(q.k>=PRE_ACT){set(x);return true;} /* chờ lâu hơn mà lợi hơn thì không ép trả sớm theo cách kém lợi */for(var k=q.k;k<PRE_ACT;k++){var t=preTry(runR,X0,[],a,k,q.amt),v=t&&preTry(run,R0,[],a,k,t.pay.amt);if(v&&v.pay.amt<t.pay.amt){var y=preTry(runR,X0,[],a,k,v.pay.amt);if(!y||y.pay.amt<v.pay.amt)v=null;} /* số nhỏ hơn cũng phải đủ khi chi như các kỳ gần đây */if(v){u=v;set(x);o.real=t.pay.amt;return true;}}return false;});
 if(u){var end=function(Z){var e=Z.loanEnd.filter(function(e){return e.id===o.a.id;})[0];var pd=o.a.loan.payDay;if(e){if(e.full)return e;var t=payDayIn(e.date,pd);return {date:t<e.date?nextMonthDay(e.date,pd):t};} /* loanEnd ghi ngày đầu kỳ lương: đổi ra đúng ngày trả góp */var z=Z.rows[Z.rows.length-1],nx=payDayIn(z.end,pd);if(nx<=z.end)nx=nextMonthDay(z.end,pd);var s=loanSim(z.lb[o.a.id],o.a.loan.rate/1200,o.a.loan.monthly,nx,'',0,pd);if(s.left>0||!isFinite(s.months))return null;for(var i=1;i<s.months;i++)nx=nextMonthDay(nx,pd);return {date:nx,far:1};} /* chưa hết nợ trong khoảng đã chạy: tính tiếp theo lịch trả đều */,e0=end(R0),e1=end(u.F);o.pay=u.pay;o.far=!e0||!!e0.far;o.gain=u.gain;o.plan=u.pay.k===o.first.k&&u.pay.amt===o.first.amt?o.best:preRun(run,R0,ls,H,o.best.c,u);o.less=e0&&e1?Math.max(0,Math.round(dayDiff(e1.date,e0.date)/30.44)):0;}
 if(!o.pay&&o.first.k>=PRE_ACT)o.plan=o.best; /* 2.23: biểu đồ theo đúng lời khuyên; chưa nên trả trước thì không vẽ lần trả nào */
 return o;
}
function preName(c,ls){var n=function(a){return esc(a.name);},f=ls.filter(function(a){return !a.loan.fullOnly;}).map(n).join(', '),z=c.wait?', chờ tới ngày giảm phí':'';
 if(c.hold)return (c.once?'Trả bớt '+f+' một lần, rồi để dành cho '+n(c.hold):'Để dành cho '+n(c.hold)+' trước')+z;
 return c.wait?'Chờ tới ngày giảm phí rồi mới trả':ls.length>1?'Đủ tiền lúc nào trả lúc đó, '+n(ls[0])+' trước':'Đủ tiền lúc nào trả lúc đó';}

/* ---------- 2.23: Kế hoạch trả nợ bằng biểu đồ thời gian ---------- */
/* Gom số liệu cho cả ba biểu đồ từ một lần chạy dự báo F (có các lần trả trước của cách đang khuyên, hoặc không có lần nào).
   2.25: các cột là đúng các kỳ của Dự báo dòng tiền: Có để trả nợ − phải trả = tiền trong tài khoản cuối kỳ */
function dpData(P,o,PP){
 var F=PP.plan?PP.plan.F:PP.R,cy=cycleAt(),lim=cy.late&&addDays(todayStr(),7)>cy.to?addDays(todayStr(),7):cy.to,p0=F.rows[0].date;
 var li=function(x){return {t:'c',id:x.a.id,name:x.a.name,date:x.by,amt:x.amt,est:x.est,s:x.hot?'Đã quá hạn, đang bị tính lãi'+(x.due?', hạn ngân hàng '+fmtDM(x.due):''):x.est?'Ước tính phần sẽ quẹt':!x.by?'Chưa khai ngày sao kê':(x.k==='i'?'Trả góp':x.k==='u'?'Chưa lên sao kê':x.due?'Sao kê':'Ước tính phần sẽ quẹt')+(!x.hot&&x.due?', '+dueTxt(x.due):''),exp:!!x.hot};};
 /* phần sẽ quẹt của cùng một thẻ trong một kỳ gộp thành một dòng */
 var grpC=function(l){var by={},out=[];l.forEach(function(x){if(x.due||x.ex)return out.push(li(x));var k=x.a.id;if(!by[k])out.push(by[k]=li(Object.assign({},x,{est:1})));else{by[k].amt+=x.amt;if(x.by<by[k].date)by[k].date=x.by;}});return out;};
 var sum=function(l){return l.reduce(function(s,x){return s+x.amt;},0);},byDate=function(a,b){return a.date<b.date?-1:a.date>b.date?1:0;};
 var cols=F.pts.map(function(r,k){var ln=k?r.lp.map(function(x){return {t:'l',id:x.id,name:accName(x.id),date:x.date,amt:x.amt,s:'Trả góp hằng tháng'};}):loanDues(lim).map(function(x){var ot=x.date<todayStr();return {t:'l',id:x.a.id,name:x.a.name,date:x.date,amt:x.amt,s:ot?'Quá hạn':'Trả góp hằng tháng',exp:ot};});
  var L=grpC(r.cardL).concat(ln).sort(byDate),must=sum(L),opt=r.paid.reduce(function(s,q){return s+paySum(q);},0),draw=r.fromE+r.fromS+r.fromL,have=r.cash+must+opt-draw;
  return {from:k?r.date:'',to:r.end,L:L,must:must,opt:opt,paid:r.paid,have:have,left:r.cash,U:r.U,draw:draw,short:Math.max(0,must-have),lb:r.lb,card:r.Ue+r.sh,r:k?r:null};});
 var ls=loans().filter(function(a){return F.pre.lb[a.id]>0||loanInfo(a).bal>0;}),C=['var(--c1)','var(--c3)','var(--c4)','var(--c5)','var(--c7)'],co={};ls.forEach(function(a,i){co[a.id]=C[i]||'var(--c-other)';});
 var base=PP.R.pts.map(function(r){return sum(ls.map(function(a){return {amt:r.lb[a.id]};}))+r.Ue+r.sh;});
 var tot=cols.map(function(c){return sum(ls.map(function(a){return {amt:c.lb[a.id]};}))+c.card;}),lt=cols.map(function(c){return sum(ls.map(function(a){return {amt:c.lb[a.id]};}));});
 var endOf=function(v){for(var i=0;i<v.length;i++)if(v[i]<1)return i;return -1;},lb=PP.R.rows.map(function(r){return sum(ls.map(function(a){return {amt:r.lb[a.id]};}));});
 var D={till:cy.late?'khi lương về':'ngày lương '+fmtDM(p0),P:P,o:o,PP:PP,F:F,cols:cols,ls:ls,co:co,base:base,tot:tot,e:endOf(lt),e0:endOf([base[0]-cols[0].card].concat(lb)),i1:0,i2:0,own:ls.filter(function(a){return PP.ls.indexOf(a)>=0;})};
 D.n2=Math.min(cols.length-1,D.e0>=0?Math.max(D.e0,D.e):cols.length-1);
 D.own.sort(function(x,y){return (y.loan.fullOnly?1:0)-(x.loan.fullOnly?1:0);});return D;
}
var dpM=function(v){var x=Math.round(v/1e5)/10;return grp(Math.abs(Math.trunc(x)))+(x%1?','+Math.round(Math.abs(x%1)*10):'')+' tr';}; /* luôn giữ một số lẻ để cộng trừ tay khớp */
/* Khung chung của biểu đồ 2 và 3 */
function dpGeo(n,mx){var W=340,H=196,l=34,r=10,b=H-24,t=16,st=[1,2,2.5,5,10],u=Math.pow(10,Math.floor(Math.log10(mx/4||1))),s=st.map(function(x){return x*u;}).filter(function(x){return x*4>=mx*0.999;})[0]||mx/4,top=s*4;return {W:W,H:H,b:b,n:n,X:function(i){return l+(n?i/n:0)*(W-l-r);},Y:function(v){return b-Math.max(0,Math.min(v,top))/top*(b-t);},l:l,r:r,s:s,t:t};}
/* Biểu đồ 2: nợ còn lại */
function dpMarks(D){
 var m=[],full={};if(D.PP.plan)D.PP.plan.pays.forEach(function(q,j){if(q.full)full[q.id]=1;if(j<2||q.full)m.push({k:q.k+1,t:(q.full?'Tất toán ':'Trả trước '+mil(q.amt)+' cho ')+esc(q.name),s:(q.full?'Cần '+mil(paySum(q))+' một lần':'Tự chọn')+(q.fee?', '+(q.full?'gồm ':'')+'phí '+mil(q.fee):''),d:q.d!==q.p?fmtD(q.d):fmtMY(q.p),o:q.d});});
 D.own.forEach(function(a){var w=feeDrop(a.loan),k;if(!w)return;for(k=0;k<D.cols.length-1&&D.cols[k].to<w;k++);if(!(D.cols[k].lb[a.id]>0)&&!(k&&D.cols[k-1].lb[a.id]>0))return;var f=feeAt(a.loan,w);m.push({k:k,t:esc(a.name)+(f?' giảm phí còn '+String(f).replace('.',',')+'%':' hết phí trả trước'),s:a.loan.fullOnly?'Trước ngày này tất toán phải chịu phí '+String(feeAt(a.loan,todayStr())).replace('.',',')+'%':'Hiện nay '+String(feeAt(a.loan,todayStr())).replace('.',',')+'%',d:fmtD(w),o:w});});
 D.ls.forEach(function(a){if(full[a.id])return;for(var k=0;k<D.cols.length;k++)if(!(D.cols[k].lb[a.id]>0)){m.push({k:k,t:'Trả hết '+esc(a.name),s:'Theo lịch trả hằng tháng',d:D.cols[k].from?fmtMY(D.cols[k].from):fmtDM(D.cols[1].from)});return;}});
 m.sort(function(x,y){return x.k-y.k||(x.o&&y.o?(x.o<y.o?-1:1):x.o?-1:y.o?1:0);});var z=m.filter(function(x){return x.k===D.e;}).pop();if(z&&D.e>=0){z.t+=', hết nợ vay';if(D.PP.plan&&D.e0>D.e)z.s+='. Sớm hơn '+(D.e0-D.e)+' tháng so với không trả trước ('+fmtMY(D.cols[D.e0].from)+')';}
 return m;
}
/* Biểu đồ 3: tiền dư dùng được so với số cần để tất toán khoản a. use: tiền dư (đã trừ hết nợ thẻ) − phần phải giữ lại, trước khi tất toán */
function dpSettle(D,a){
 var R=D.F.rows,v=[],z=-1,o={a:a,at:-1};
 for(var k=0;k<R.length;k++){var r=R[k],q=r.paid.filter(function(x){return x.id===a.id&&x.full;})[0],end=D.cols[k+1].to,pd=preDate(a.loan,r.date,end),fr=1+feeAt(a.loan,pd)/100+Math.max(0,preLag(a.loan,end,pd))*a.loan.rate/1200,need=q?paySum(q):r.lb[a.id]*fr;if(!q&&!(r.lb[a.id]>0))break;
  v.push({k:k+1,need:need,use:Math.max(0,r.free-r.card+(q?paySum(q):0)-preFloor(D.F,a,k)),keep:preFloor(D.F,a,k)});if(q){o.at=v.length-1;break;}}
 o.v=v;o.i=o.at>=0?o.at:0;var w=feeDrop(a.loan);if(w)v.forEach(function(x,i){if(D.cols[x.k].from<=w&&D.cols[x.k].to>=w){o.fee=i;o.i=i;}});return o;
}

/* ---------- Ảnh chụp trạng thái cho tab CaiDat (Claude đọc để nhắc hạn, viết báo cáo) ---------- */
function sheetSettings(){
 var b=budget();var cy=cycleAt();var m=metrics();var o=[];var bal=balances();
 var add=function(k,v){o.push([k,v==null?'':v]);};
 add('Phiên bản app',APP_VERSION);add('Đồng bộ lúc',nowIso());add('Bắt đầu dùng 2.0',S.settings.v2start||'');
 add('Lương mỗi kỳ',b.salary);add('Ngày lương',b.payDay);add('Ngân sách trả nợ',b.debt);add('Ngân sách thiết yếu',b.need);add('Ngân sách linh hoạt',b.flex);add('Đưa vào quỹ khẩn cấp mỗi kỳ',b.emergency);add('Giai đoạn',payPhase()==='payoff'?'Trả nợ thẻ quá hạn':'Tích quỹ');(function(){var r=fundRoom(),g=payGap(),u=realSpend();if(r.soft!=null)add('Có thể nạp quỹ hôm nay',r.soft);add('Đủ tiền tới ngày lương',!g?'chưa tính được':g.lv===2?'không, thiếu '+g.short:g.lv===1?'đủ nhờ quẹt thẻ, kỳ sau thiếu '+g.short:'đủ');if(g&&g.no)add('Trông vào thưởng đã khai',bonusText(g.bonus)+' ngày '+fmtD(g.bonus[0].d)+'; không có thưởng thì thiếu '+g.no.short+', chi tối đa '+g.no.max);(function(){var q=flexReal(budgetStatus());add('Còn được tiêu linh hoạt theo tiền thật',Math.round(q.left)+(q.cut?'; ngân sách còn '+q.bud+', cần bớt '+q.cut+' vì '+q.why:''));})();if(u.ok)add('Mức chi thật mỗi kỳ (đường xám ở dự báo)','thiết yếu '+u.TY+'; linh hoạt '+u.LH+'; từ '+u.n+' kỳ; '+(u.rareOn?'đã gồm ':'chưa gồm ')+u.rare+' mỗi kỳ cho '+u.rareN+' khoản lớn lâu lâu mới có');})();
 GROUPS.forEach(function(g){add('Trần linh hoạt: '+g[1],b.groups[g[0]]||0);});
 add('Tiền các tài khoản',Math.round(m.liquid));add('Nợ thẻ',Math.round(m.card));add('Tiền trong quỹ',Math.round(m.funds));add('Tiền khả dụng thật',Math.round(m.available));add('Tài sản ròng',Math.round(m.net));
 var cyc=function(label,c){var st=budgetStatus(c);add(label+': từ',c.from);add(label+': tới',c.to);add(label+': số ngày',c.days);
  add(label+': thiết yếu đã chi / trần',Math.round(st.need)+' / '+st.cap.need);add(label+': linh hoạt đã chi / trần',Math.round(st.flex)+' / '+st.cap.flex);
  GROUPS.forEach(function(g){add(label+': '+g[1]+' đã chi / trần',Math.round(st.groups[g[0]]||0)+' / '+(st.cap.groups[g[0]]||0));});
  add(label+': trả nợ vay đã trả / theo lịch',Math.round(st.debt)+' / '+st.cap.debt);add(label+': chi từ quỹ',Math.round(st.fund));if(st.over)add(label+': phần vượt quỹ đã tính vào ngân sách',Math.round(st.over));};
 cyc('Kỳ hiện tại',cy);var prv=cycleAt(addDays(cy.from,-1)),hasPrev=prv.from<cy.from&&!preV2(prv);if(hasPrev)cyc('Kỳ trước',cycleAt(addDays(cy.from,-1)));
 (function(){var st=budgetStatus(cy);var A=budgetAlerts(st);add('Kỳ hiện tại: tiến độ ngày',A.pi.day+' / '+A.pi.total);add('Kỳ hiện tại: cảnh báo',A.list.length?A.list.map(function(a){return a.label+' '+(a.level===2?'vượt trần':a.level===3?'vượt, đang bù từ nhóm khác':'chú ý')+' '+Math.round(a.spent)+' / '+a.cap;}).join('; '):'không');
  if(st.shiftIn||st.shiftOut||st.pending)add('Kỳ hiện tại: khoản tính theo kỳ áp dụng','từ kỳ khác '+Math.round(st.shiftIn)+'; sang kỳ khác '+Math.round(st.shiftOut)+'; chờ kỳ sau '+Math.round(st.pending));
  if(hasPrev){var p=cycleAt(addDays(cy.from,-1));var ps=budgetStatus(p);var sn=closingFor(p);var res=cyResult(ps,sn);add('Kỳ trước: kết quả thiết yếu + linh hoạt',(res<0?'vượt ':'dư ')+Math.abs(res)+'; chi bằng thẻ tín dụng '+Math.round(ps.card));add('Kỳ trước: đã chốt',sn?(sn.closedDay||sn.closedAt.slice(0,10))+' (kết quả lúc chốt '+(sn.result<0?'vượt ':'dư ')+Math.abs(sn.result)+')':'chưa');}
  if(hasPrev)trendSuggest(cycleAt(addDays(cy.from,-1))).forEach(function(x){add('Gợi ý trần: '+x.label,x.up?'nên tăng hoặc xem lại khoản chi':'có thể hạ');});})();
 (function(){var st=budgetStatus(cy);var U=usualSpend(cy).v;var sp={};Object.keys(st.cats).forEach(function(sc){Object.keys(st.cats[sc]).forEach(function(k){sp[k]=(sp[k]||0)+st.cats[sc][k];});});
  Object.keys(b.items).forEach(function(id){var c=catById(id);if(!c)return;add('Được chi: '+catPath(id),'kỳ hiện tại đã chi '+Math.round(sp[id]||0)+' / được chi '+(st.cap.items[id]||0)+'; thường chi '+(U[id]||0)+'/kỳ; nhóm '+(NEED_LABEL[catAttr(c).need]||'')+(catAttr(c).need==='LH'?' · '+(GROUP_LABEL[catAttr(c).group]||'Còn lại'):''));});
  S.funds.forEach(function(f){if(f.accountId&&!f.archived)add('Quỹ gắn tài khoản: '+f.name,accName(f.accountId)+'; số dư quỹ '+Math.round(fundBalance(f))+'; số dư tài khoản '+Math.round(bal[f.accountId]||0));});
  S.categories.forEach(function(c){if(c.kind==='expense'&&!c.archived&&c.fundId&&fundById(c.fundId))add('Mặc định chi từ quỹ: '+catPath(c.id),fundName(c.fundId));});})();
 planSheet(add);
 cards().forEach(function(a){var debt=Math.round(-(bal[a.id]||0));var s=cardReady(a)?cardStatus(a):null;var c=a.card||{};
  add('Thẻ: '+a.name,(debt<0?'có dư '+(-debt):'dư nợ hiện tại '+debt)+(s?(s.none?'; chưa có kỳ sao kê cần trả; kỳ sao kê tới '+s.stmt+', hạn '+s.due:'; sao kê '+s.stmt+'; hạn trả '+s.due+'; dư nợ sao kê '+Math.round(s.owed)+(s.actual?' (theo sao kê ngân hàng)':' (app tự tính)')+'; đã trả '+Math.round(s.paid)+'; còn phải trả '+Math.round(s.left)+(s.min?'; tối thiểu '+Math.round(s.min)+', còn thiếu tối thiểu '+Math.round(s.minLeft):'')+(s.left>0&&s.daysLeft<0?'; QUÁ HẠN':'')):'; chưa khai ngày sao kê')+(c.apr?'; lãi suất '+c.apr+'%/năm':''));});
 (function(){var dl=recDue();var FR=recFundRun(dl);dl.forEach(function(x,ix){var fi=FR[ix];add('Sắp đến hạn: '+(x.loan?'Trả '+x.loan.name:x.r.name),x.occ+'; '+(x.amount?Math.round(x.amount):'tùy kỳ')+'; '+recWhen(x.occ)+(fi?'; chi từ quỹ '+fi.f.name+' (quỹ còn '+Math.round(fi.bal)+(fi.short?', thiếu '+Math.round(fi.short):'')+')':''));});})();
 recList().forEach(function(r){var nx=recNext(r);var rf=r.kind==='expense'?recFund(r):null;add('Định kỳ: '+r.name,(r.amount?r.amount:'tùy kỳ')+'; '+(r.every==='cycle'?'mỗi '+recMonths(r)+' tháng, hạn '+(r.due||''):r.every==='year'?'ngày '+r.day+'/'+r.month+' hằng năm':'ngày '+r.day+' hằng tháng')+'; '+(r.kind==='transfer'?'chuyển tới '+accName(r.toAccountId):catPath(r.categoryId))+'; từ '+accName(r.accountId)+(rf?'; chi từ quỹ '+rf.name:'')+'; nhắc trước '+recLead(r)+' ngày'+(nx&&!r.paused?'; lần tới '+nx:'')+(r.paused?'; tạm dừng':''));});
 liveFunds().forEach(function(f){var z=fundState(f),o=fundNeeds(f);add('Quỹ: '+f.name,FUND_KIND[fundMode(f)].toLowerCase()+'; số dư '+Math.round(fundBalance(f))+(f.target?'; mức tối đa hoặc mục tiêu '+f.target:'')+(f.perCycle>0?'; nạp mỗi kỳ lương '+f.perCycle:'')+(fundUnk(f)?'; chưa biết trước ước tính mỗi kỳ '+fundUnk(f):'')+(o?'; cần nạp ngay '+Math.round(o.now)+'; cần nạp mỗi kỳ '+o.per+(o.two?' trong '+o.atK+' kỳ tới, sau đó nạp đều '+fundEven(o):'')+'; phải chi 12 tháng tới '+Math.round(o.near)+(o.tot>o.near?'; khoản xa hơn '+Math.round(o.tot-o.near):'')+'; thừa '+Math.round(o.extra)+'; khoản tới '+o.first.n+' '+o.first.d+' '+Math.round(o.first.a):'')+'; trạng thái: '+z.t);});
 fcSettings().bigs.forEach(function(c){add('Khoản chi lớn: '+c.name,Math.round(c.amount)+'; '+(c.date||'kỳ lương '+c.ym)+'; '+fcBigEvery(c.every).toLowerCase()+(c.fundId&&fundById(c.fundId)?'; từ quỹ '+fundName(c.fundId):'; từ tiền dư')+(c.flex?'; hoãn được':''));});
 return o;
}

/* ---------- Khác, hạng mục (2.0) ---------- */
function entryAutoFund(){if(!E||E.id||E.type!=='expense'||E.fundPicked)return;if(E.fundId&&!E.fundAuto)return;var f=catFund(catById(E.categoryId))||fundOfAccount(E.accountId);E.fundId=f||null;E.fundAuto=f?1:0;}

/* ---------- Sự kiện ---------- */
function eSig(){return JSON.stringify(E,function(k,v){return (k==='recRef'||k==='_saving'||k==='pinAmt')?undefined:v;});}
/* 2.2.1: theo dõi một lần chạm ngay trên phần tử bắt đầu chạm, để vẫn nhận được khi màn hình vẽ lại giữa chừng */
function trackTouch(tg,mv,end,passive){var done=false;var m=function(e){if(!done)mv(e);};var f=function(e){if(done)return;done=true;tg.removeEventListener('touchmove',m,passive?{passive:true}:{passive:false});tg.removeEventListener('touchend',f);tg.removeEventListener('touchcancel',f);end(e.type==='touchcancel');};
 tg.addEventListener('touchmove',m,passive?{passive:true}:{passive:false});tg.addEventListener('touchend',f,{passive:true});tg.addEventListener('touchcancel',f,{passive:true});return function(){f({type:'touchcancel'});};}
