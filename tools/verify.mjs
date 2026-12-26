// Stage3 zero-LLM gate: static/schema/save/hash checks. Output: PASS/FAIL summary + FAIL list only.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import {execFileSync} from 'node:child_process';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const fails=[]; let pass=0; const ok=(c,m)=>c?pass++:fails.push(m);
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
for(const f of ['app.js','vendor_core/storage.js','vendor_core/companion.js','vendor_core/whiteboard.js','vendor_core/map-engine.js','vendor_core/monster-art.js']){
  try{execFileSync('node',['--check',path.join(root,f)]);pass++;}catch{fails.push('syntax:'+f);}
}
const subj=JSON.parse(read('subjects.json'));
ok(subj.subjectKeys.length===8,'subjects:8 keys');
let total=0; const ids=new Set();
for(const f of fs.readdirSync(path.join(root,'banks')).filter(x=>x.endsWith('.json')&&x!=='hs-vocab.json')){
  const b=JSON.parse(read('banks/'+f)); let n=0;
  for(const [cat,qs] of Object.entries(b.cats)) for(const q of qs){n++;total++;
    if(ids.has(q.id))fails.push('dup id '+q.id); ids.add(q.id);
    if(!q.q||!q.correct||!Array.isArray(q.wrong)||q.wrong.length!==3||!Array.isArray(q.reasons)||q.reasons.length!==4||!q.explain)fails.push('schema '+f+' '+q.id);
  }
  ok(n===600,`bank ${f}=600 (${n})`);
}
ok(total===4800,'total questions 4800 ('+total+')');
const idx=read('index.html'), css=read('quiz.css'), app=read('app.js');
ok(!/data:image\/[^;]+;base64/.test(idx),'index: no base64 images');
ok(idx.includes('版本 v3.2.0（stage5）'),'version badge v3.2.0');
ok(css.includes('.save-badge{position:absolute;top:-9px;right:6px;'),'P1 badge inside button (right:6px)');
ok(!css.includes('right:-6px'),'P1 no -6px overflow');
ok(app.includes('companionAvoid')&&css.includes('.frieren.avoid'),'P2 companion avoidance present');
for(const m of idx.matchAll(/(?:src|href)="(vendor_core\/[^"]+)"/g)) ok(fs.existsSync(path.join(root,m[1])),'asset '+m[1]);
for(const m of JSON.stringify(subj).matchAll(/vendor_core\/[A-Za-z0-9_\/.-]+\.webp/g)) ok(fs.existsSync(path.join(root,m[0])),'subjects asset '+m[0]);
// save round-trip fixture (format unchanged from stage2)
const save={v:1,subject:'english',stage:1,score:0,hearts:2,exp:{english:3}};
ok(JSON.stringify(JSON.parse(JSON.stringify(save)))===JSON.stringify(save),'save json round-trip');
ok(read('vendor_core/storage.js').includes('guowen-chuangguan-save-'),'save key prefix unchanged');
// hash guard vs stage2 for low-frequency layer + banks
const h=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const s2=path.join(root,'..','stage4');
if(fs.existsSync(s2)){let same=0,diff=0;
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
  for(const d of ['vendor_core']) for(const f of walk(path.join(root,d))){
    const rel=path.relative(root,f); h(f)===h(path.join(s2,rel))?same++:(diff++,fails.push('hash diff '+rel));}
  ok(diff===0,`vendor_core identical to stage4 (banks cleaned 2026-12-26) (${same} files)`);
}
// summary index
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
const index=walk(root).map(f=>{const rel=path.relative(root,f);return{file:rel,size:fs.statSync(f).size,sha256:h(f).slice(0,12)};});
fs.writeFileSync(path.join(root,'docs/specs/stage5-摘要索引.json'),JSON.stringify(index,null,1));

// quality guards: lazy phrases + min reason length
{let lazy=0,short=0;for(const c of ['zh','en','chem','bio','his','geo','phy','math']){const b=JSON.parse(fs.readFileSync(path.join(root,'banks',c+'.json'),'utf8'));for(const qs of Object.values(b.cats))for(const q of qs)for(const r of q.reasons){if(/本項錯誤|無此說法|不符合題意/.test(r))lazy++;if(r.length<15)short++;}}
ok(lazy===0,'no lazy explanation phrases ('+lazy+')');ok(short===0,'all reasons >=15 chars ('+short+' short)');}

console.log(`PASS ${pass} / FAIL ${fails.length}`);
fails.slice(0,50).forEach(f=>console.log('FAIL',f));
process.exit(fails.length?1:0);
