/* so bản cũ và bản ghép: tập câu lệnh, thứ tự trong từng file, chú thích, khởi tạo lúc nạp */
const fs=require('fs'),acorn=require(process.env.NM+'/acorn'),es=require(process.env.NM+'/eslint-scope');
const lay=f=>{const h=fs.readFileSync(f,'utf8'),a=h.indexOf('<script>')+8,b=h.lastIndexOf('</script>');const src=h.slice(a,b),cm=[];const ast=acorn.parse(src,{ecmaVersion:2022,ranges:true,locations:true,onComment:(bl,t)=>cm.push(t.trim())});const it=ast.body[0].expression.callee;
 const sm=es.analyze(ast,{ecmaVersion:2022,sourceType:'script'}),sc=sm.acquire(it);return {h,src,ngoai:h.slice(0,a)+h.slice(b),cm,sc,sm,st:it.body.body.map(n=>({n,t:src.slice(...n.range)}))};};
const A=lay('/tmp/cu245/index.html'),B=lay('/home/user/sotien/index.html');
const s=x=>x.st.map(q=>q.t).sort().join('\u0000');console.log('số câu lệnh',A.st.length,B.st.length,'trùng khít',s(A)===s(B));
console.log('ngoài mã trùng',A.ngoai===B.ngoai);
const names=x=>x.sc.variables.filter(v=>v.name!=='arguments').map(v=>v.name).sort().join();console.log('tên trùng',names(A)===names(B),'có khai báo đôi',B.sc.variables.filter(v=>v.defs.length>1).map(v=>v.name));
const gl=x=>[...new Set(x.sm.globalScope.through.map(r=>r.identifier.name))].sort().join();console.log('biến ngoài trùng',gl(A)===gl(B));
const refs=x=>x.sc.variables.map(v=>v.name+':'+v.references.length).sort().join();console.log('số lần dùng mỗi tên trùng',refs(A)===refs(B));
const ca=new Set(A.cm),cb=new Set(B.cm);console.log('chú thích mất',[...ca].filter(c=>!cb.has(c)).length,'thêm',[...cb].filter(c=>!ca.has(c)).map(c=>c.slice(0,50)));
/* câu lệnh chạy ngay (không phải khai báo hàm): thứ tự tương đối có đổi không và đọc gì lúc nạp */
const now=x=>x.st.filter(q=>q.n.type!=='FunctionDeclaration');const na=now(A).map(q=>q.t),nb=now(B).map(q=>q.t);console.log('câu chạy ngay',na.length);
const pos=new Map(na.map((t,i)=>[t,i]));let doi=0;for(let i=1;i<nb.length;i++)if(pos.get(nb[i])<pos.get(nb[i-1]))doi++;console.log('chỗ gãy thứ tự (chỗ nối file)',doi);
/* đọc trực tiếp lúc nạp: tham chiếu không nằm trong hàm con; gọi hàm thì đi theo */
const X=B,decl={};X.st.forEach((q,i)=>{(q.n.type==='FunctionDeclaration'?[q.n.id.name]:q.n.type==='VariableDeclaration'?q.n.declarations.map(d=>d.id.name):[]).forEach(n=>decl[n]=i);});
let loi=[];const nap=new Set();
X.st.forEach((q,i)=>{if(q.n.type==='FunctionDeclaration')return;const seen=new Set();const go=(sc,inFn)=>{sc.references.forEach(r=>{const v=r.resolved;if(!v||v.scope!==X.sc)return;if(r.identifier.range[0]<q.n.range[0]&&!inFn||r.identifier.range[1]>q.n.range[1]&&!inFn)return;hit(v.name);});};
 const hit=n=>{if(seen.has(n))return;seen.add(n);const d=X.st[decl[n]];if(d&&d.n.type==='FunctionDeclaration'){const f=X.sm.acquire(d.n);const walk=s=>{go(s,true);s.childScopes.forEach(walk);};walk(f);}else if(d&&decl[n]>i&&!q.n.declarations?.some(z=>z.id.name===n))loi.push([i,q.t.slice(0,40),n]);};
 go(X.sc,false);});
/* chỉ xét gọi ngay: lọc bỏ câu chỉ gán hàm */
console.log('đọc biến khai báo phía sau lúc nạp (có thể)',loi.slice(0,20));
