const fs=require('fs');const P=require('./pt.js'),{stm,own,src,html,a,b,body}=P;
const DOM=new Set(['document','window','navigator','indexedDB','setTimeout','clearTimeout','fetch','XLSX','getComputedStyle','visualViewport','FileReader','matchMedia','MutationObserver','setInterval','Blob','File','URL','Event','Uint8Array','TextEncoder']);
const htm=n=>{let r=false;const go=x=>{if(r||!x||typeof x!=='object')return;if(Array.isArray(x))return x.forEach(go);if(x.type==='Literal'&&typeof x.value==='string'&&/<\/?[a-z]/.test(x.value))return r=true;for(const k in x)if(k!=='range'&&k!=='loc')go(x[k]);};go(n);return r;};
const bad=new Map();stm.forEach(s=>{const g=[...s.glob].filter(x=>DOM.has(x));if(s.n.directive)bad.set(s.i,'dir');else if(g.length)bad.set(s.i,'dom:'+g);else if(htm(s.n))bad.set(s.i,'html');else if(s.names.some(n=>['UI','GS_CODE','LOGOS'].includes(n)))bad.set(s.i,'chọn');});
const lan=()=>{let ch=true;while(ch){ch=false;stm.forEach(s=>{if(bad.has(s.i))return;for(const d of s.deps)if((own[d]||[]).some(i=>bad.has(i))){bad.set(s.i,'←'+d);ch=true;return;}});}};
lan();
/* khối theo dòng: các câu lệnh chung dòng đi cùng nhau */
const L=src.split('\n');const kh=[];stm.forEach(s=>{const l0=s.n.loc.start.line,l1=s.n.loc.end.line,k=kh[kh.length-1];if(k&&l0<=k.l1){k.l1=Math.max(k.l1,l1);k.s.push(s);}else kh.push({l0,l1,s:[s]});});
for(let ch=true;ch;){ch=false;
 kh.forEach(k=>{if(k.s.some(s=>bad.has(s.i)))k.s.forEach(s=>{if(!bad.has(s.i)){bad.set(s.i,'chung dòng');ch=true;}});});
 /* biến chỉ giao diện dùng thì để lại giao diện */
 kh.forEach(k=>{if(k.s.some(s=>bad.has(s.i))||!k.s.every(s=>s.n.type==='VariableDeclaration'))return;const ns=k.s.flatMap(s=>s.names);if(!ns.some(n=>stm.some(s=>!k.s.includes(s)&&!bad.has(s.i)&&s.deps.has(n)))&&!k.s.some(s=>s.n.declarations.some(d=>d.init&&/Function/.test(d.init.type)))){k.s.forEach(s=>bad.set(s.i,'chỉ UI dùng'));ch=true;}});
 const n=bad.size;lan();if(bad.size!==n)ch=true;}
module.exports={P,bad,kh,L};
if(require.main===module){const good=stm.filter(s=>!bad.has(s.i));console.log('tốt',good.length,'/',stm.length,'chữ',good.reduce((x,s)=>x+s.n.range[1]-s.n.range[0],0));
const by={};bad.forEach((v,i)=>{(by[v]=by[v]||[]).push(...stm[i].names);});['chung dòng','chỉ UI dùng','chọn'].forEach(k=>console.log(k,(by[k]||[]).join(' ')));Object.keys(by).filter(k=>k[0]==='←').forEach(k=>console.log(k,by[k].join(' ')));
console.log('forecast',!bad.has(own.forecast[0]));
const gn=new Set(good.flatMap(s=>s.names)),w={};stm.forEach(s=>{if(bad.has(s.i))s.writes.forEach(v=>{if(gn.has(v))(w[v]=w[v]||[]).push(s.names[0]||s.i)});});console.log('UI ghi',w);}
