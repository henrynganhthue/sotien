const fs=require('fs'),acorn=require(process.env.NM+'/acorn');const {P,bad,kh,L}=require('./chia.js'),{src,html,a,b,body,stm}=P;
const R='/home/user/sotien/';fs.mkdirSync(R+'src',{recursive:true});
const files={tinh:[],logo:[],gd:[]};let muc=null,truoc=3; /* dòng 1: rỗng, 2: (function(){, 3: 'use strict' */
const where=k=>k.s.some(s=>s.n.directive)?null:k.s.some(s=>s.names.includes('LOGOS'))?'logo':k.s.some(s=>s.names.includes('GS_CODE'))?'gs':k.s.some(s=>bad.has(s.i))?'gd':'tinh';
const cat=t=>{ /* tách phần chú thích giữa hai khối thành từng mẩu; mẩu đầu mục thì nhớ lại để chép cho file kia */
 const out=[];let i=0;const re=/\/\*[\s\S]*?\*\//g;let m,p=0;while((m=re.exec(t))){out.push({t:t.slice(p,m.index+m[0].length)});p=m.index+m[0].length;}if(t.slice(p).trim())throw new Error('lạ: '+t.slice(p));return out.map(o=>({t:o.t.replace(/^\n+/,''),dau:/^\s*\/\* ?(-{4,}|={4,})/.test(o.t)}));};
let last=3;const daco={};
kh.forEach(k=>{const w=where(k);const gap=L.slice(last,k.l0-1).join('\n');last=k.l1;if(!w)return;const g=gap.trim()?cat(gap):[];
 g.forEach(o=>{if(o.dau){muc=o.t;Object.keys(files).forEach(f=>daco[f]=false);}});
 if(w==='gs'){files.gd.push("var GS_CODE='@@Code.gs@@'; /* ghep.js thay bằng nội dung Code.gs */");return;}
 const o=files[w];if(muc&&!daco[w]){o.push('\n'+muc);daco[w]=true;}g.forEach(x=>{if(!x.dau)o.push(x.t);});o.push(L.slice(k.l0-1,k.l1).join('\n'));});
const duoi=L.slice(last).join('\n');console.log('đuôi',JSON.stringify(duoi));
const D={tinh:'/* SỔ TIỀN: phần tính toán. Không đụng màn hình, không tạo HTML, không gọi hàm giao diện (bài thử tests/dot6.js bắt lỗi này).\n   Dùng chung phạm vi với src/giao-dien.js sau khi ghep.js ghép vào index.html; chạy riêng được trong Node (tests/tinh-node.js). */',logo:'/* SỔ TIỀN: hình logo ngân hàng, ví */',gd:'/* SỔ TIỀN: phần giao diện, lưu dữ liệu, đồng bộ */'};
fs.writeFileSync(R+'src/tinh.js',D.tinh+'\n'+files.tinh.join('\n')+'\n');fs.writeFileSync(R+'src/logo.js',D.logo+'\n'+files.logo.join('\n').replace(/^\n+/,'')+'\n');fs.writeFileSync(R+'src/giao-dien.js',D.gd+'\n'+files.gd.join('\n')+'\n');
fs.writeFileSync(R+'src/khung.html',html.slice(0,a)+'\n@@MA@@\n'+html.slice(b));
