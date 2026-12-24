import fs from 'node:fs/promises';
const path=process.argv[2]||'scan-integrity.json';
const log=JSON.parse(await fs.readFile(path,'utf8'));
const families={Bailey:['Operations and business support','Projects and programs','Inventory and purchasing','Customer operations','Marketing execution','Employer coverage'],Morgan:['Communications and editorial','Social and digital content','Video and creative production','Local employers','Big Five publishers','Publishing boards']};
const sources={Bailey:['Indeed','Glassdoor','LinkedIn','Direct employers','Public employers','Universities'],Morgan:['Indeed','Glassdoor','LinkedIn','Vat19','SIUE','WashU','SLU','UMSL','STLCC','Penguin Random House','HarperCollins','Simon & Schuster','Hachette','Macmillan','Publishers Marketplace','Shelf Awareness','Publishers Weekly JobZone','Bookjobs']};
const errors=[],warnings=[],ids=new Set();
function requireOk(ok,message){if(!ok)errors.push(message)}
requireOk(log.schema_version===1&&Array.isArray(log.runs),'Expected schema_version 1 and runs array');
for(const run of log.runs||[]){
 requireOk(run.id&&!ids.has(run.id),'Missing or duplicate run ID');ids.add(run.id);
 requireOk(/^\d{4}-\d{2}-\d{2}$/.test(run.date||''),'Invalid run date');
 requireOk(['partial','complete'].includes(run.status),'Run status must be partial or complete');
 for(const name of Object.keys(families)){
  const r=run.candidates?.[name],prefix=run.id+' / '+name;
  requireOk(!!r,prefix+': missing candidate record');if(!r)continue;
  for(const k of ['new_assessed','independent_additions','family_additions','qualified_additions','conditional_additions','rechecked','verified','unverified','closed'])
   requireOk(Number.isInteger(r[k])&&r[k]>=0,prefix+': invalid '+k);
  requireOk(r.rechecked===r.verified+r.unverified+r.closed,prefix+': recheck outcomes do not reconcile');
  requireOk(r.independent_additions+r.family_additions===r.qualified_additions+r.conditional_additions,prefix+': additions do not reconcile');
  requireOk(Array.isArray(r.assessments)&&r.assessments.length===r.new_assessed,prefix+': distinct screened openings do not reconcile');
  const unique=new Set();
  for(const a of r.assessments||[]){
   const key=[a.company,a.title,a.source].join('|');
   requireOk(!unique.has(key),prefix+': duplicate screened opening');unique.add(key);
   requireOk(a.company&&a.title&&a.outcome&&a.reason&&/^https:\/\//.test(a.source||''),prefix+': incomplete assessment evidence');
  }
  if(run.status==='partial'){warnings.push(prefix+': partial coverage; cannot claim completeness');continue}
  requireOk(r.second_pass===true,prefix+': second discovery pass not recorded');
  requireOk(Number.isInteger(r.query_count)&&r.query_count>0,prefix+': missing measured query count');
  for(const family of families[name]){
   const c=r.coverage?.find(x=>x.family===family);
   requireOk(c?.status==='success'&&c.evidence&&c.queries?.length&&c.sources?.length,prefix+': missing successful evidence for '+family);
  }
  const checked=(r.coverage||[]).flatMap(x=>x.sources||[]);
  for(const source of sources[name])requireOk(checked.some(x=>x.name===source&&x.status==='success'&&x.evidence&&/^https:\/\//.test(x.url||'')),prefix+': required source not successfully checked: '+source);
 }
}
if(errors.length){console.error(errors.join('\n'));process.exitCode=1}else console.log('Counts and screening evidence validated for '+log.runs.length+' run(s).');
for(const w of warnings)console.warn(w);
