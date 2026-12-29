const fs=require('fs');const base=process.env.NM;const acorn=require(base+'/acorn'),es=require(base+'/eslint-scope');
const html=fs.readFileSync('/home/user/sotien/index.html','utf8');const a=html.indexOf('<script>')+8,b=html.lastIndexOf('</script>');const src=html.slice(a,b);
const ast=acorn.parse(src,{ecmaVersion:2022,ranges:true,locations:true});
const sm=es.analyze(ast,{ecmaVersion:2022,sourceType:'script'});
const iife=ast.body[0].expression.callee,body=iife.body.body,scope=sm.acquire(iife);
const own={};const stm=[];
body.forEach((n,i)=>{const names=n.type==='FunctionDeclaration'?[n.id.name]:n.type==='VariableDeclaration'?n.declarations.map(d=>d.id.name):[];stm.push({i,n,names,deps:new Set(),glob:new Set(),writes:new Set()});names.forEach(x=>own[x]=(own[x]||[]).concat(i));});
const at=r=>stm.find(s=>s.n.range[0]<=r[0]&&r[1]<=s.n.range[1]);
scope.variables.forEach(v=>v.references.forEach(r=>{const s=at(r.identifier.range);if(!s||s.names.includes(v.name)&&s.n.type==='FunctionDeclaration')return;s.deps.add(v.name);if(r.isWrite()&&!s.names.includes(v.name))s.writes.add(v.name);}));
sm.globalScope.through.forEach(r=>{const s=at(r.identifier.range);if(s)s.glob.add(r.identifier.name);});
module.exports={src,html,a,b,body,stm,own};
if(require.main===module){
const gl={};stm.forEach(s=>s.glob.forEach(g=>gl[g]=(gl[g]||0)+1));console.log('stmts',stm.length,'dup',Object.keys(own).filter(k=>own[k].length>1));console.log(gl);
const other=stm.filter(s=>!s.names.length);console.log('khác',other.map(s=>s.n.loc.start.line+':'+src.slice(s.n.range[0],s.n.range[0]+60).replace(/\n/g,' ')));
}
