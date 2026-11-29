/** CHANGE LOG
 * 2 | maintainer@emeraldcoastsystemsgroup.com | Lane APPLY-I: a run also records who pressed Submit (submittedBy: you or career) and whether Career pressed it once without the employer's confirmation being seen (pressedByCareer).
 * 1 | maintainer@emeraldcoastsystemsgroup.com | 1.70.0 (Fill it in on my Chrome, design APPLY-ORBIT 4.7 and 5.1): the person's own record of each assisted application, apply-runs.json beside the submission queue. One approval binds one job's exact packet for 24 hours; it may start again (Go on) while it lasts, because it never submits, and each start is its own attempt with its own frozen input file (apply-<id>-<attempt>.json) and request digest over the same approved task. A job holds one run at a time; a changed packet needs that run stopped or ended first. Nothing here starts work: the routes publish the input before any kernel call.
 * 3 | maintainer@emeraldcoastsystemsgroup.com | 1.76.12 (the PointClickCare check run, 2026-11-26): the kernel refused the start (the Lever rules of 1.76.10 named a slot it does not take), the run stayed approved, its ticket had ended so Stop was refused, and for a day no corrected approval of that job could be made (run_conflict). An approval that never started is now replaced by a newer approval of other documents and marked stopped; one that started still holds the job.
 * 4 | maintainer@emeraldcoastsystemsgroup.com | A run also records bankedAttempts, the attempts whose end Career read for the answers the person kept on their question cards (career-apply-sync.js banks them itself), so each attempt is read for them once.
 * 5 | maintainer@emeraldcoastsystemsgroup.com | Career 1.80.0, Apply for me: an approval may say who made it and why (approve's {by, again}): by 'apply-for-me' when the person's Apply for me setting approved it, kept as approvedBy on the run and on its approved event, the job's history; again 'answers' when the same packet was approved again before its first start with the answers the person's Saved answers and record give now. A person's own press records neither, as before.
 * 6 | maintainer@emeraldcoastsystemsgroup.com | The owner's live data, 2026-11-28: runs Career paused at its five-minute wait for the person ("Paused: Career waited 5 minutes for you to answer its question. Nothing was submitted. Press Go on to start again.") held their jobs until expiresAt, up to a day, with their tickets ended and nothing to stop; after the documents revision moved to 2 every newer approval of those jobs (Apply for me's, with fresh documents) was refused run_conflict, and Go on would have resumed the stale documents. A newer approval of other documents now replaces a holding run that is not on the computer and pressed no Submit (REPLACED: approved, as before, and paused), marking it stopped with its reason and the newer run's id (replacedBy, on the run and on its stopped event), the newer run naming the one it replaced (replaces). Queued, running, waiting and ready (filled, waiting for the person's own Submit) are on the computer and still refuse it with run_conflict, as does any run that pressed Submit.
 */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const queue=require('./career-submission-queue');
const FILE='apply-runs.json',MAX_RUNS=500,MAX_BYTES=4*1024*1024,MAX_INPUT=1024*1024,MAX_ATTEMPTS=12,DAY=24*60*60*1000;
const ID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,HASH=/^[a-f0-9]{64}$/;
const STATUSES=new Set(['approved','queued','running','waiting','ready','submitted','not_seen','paused','stopped','failed']);
/** A run that holds its job: another approval of different documents waits until it ends, or replaces it (REPLACED). */
const HOLDING=new Set(['approved','queued','running','waiting','ready','paused']);
/**
 * The holding runs a newer approval of other documents replaces, with the reason each is stopped with: none of them is on
 * the computer. Approved: it never started, or its start was refused (its ticket may have ended, so it cannot be stopped).
 * Paused: its last attempt ended at Career's wait for the person and nothing was submitted; Go on would start the old
 * documents again. Queued, running, waiting and ready (filled, waiting for the person's own Submit) are on the computer and
 * hold the job until they end or are stopped.
 */
const REPLACED={approved:'Replaced by a newer approval before it started. Nothing was submitted.',paused:'Replaced by a newer approval while it was paused. Nothing was submitted.'};
/** Whether Submit was pressed in this run, by the person or by Career: such a run is never replaced, whatever it says now. */
const pressedSubmit=run=>Boolean(run.submittedAt||run.submittedBy||run.pressedByCareer||run.confirmationFile);
/** @description Whether a newer approval of other documents replaces this holding run. @param {object} run @returns {boolean} */
const replaceable=run=>Object.hasOwn(REPLACED,run.status)&&!pressedSubmit(run);
const PATCH=['status','reason','nativeTicketId','live','keptCards','bankedAttempts','receiptFile','pictures','confirmationFile','confirmationSha256','confirmationText','submittedAt','changes','attemptWork','submittedBy','pressedByCareer'];
const fail=(code,message,status=409)=>{throw new queue.SubmissionError(code,message,status);};

/**
 * @description The person's assisted application records. @param {string} dir Their own store. @returns {{version:number,runs:object}}
 */
function read(dir){
 const file=path.join(dir,FILE);let stat;
 try{stat=fs.lstatSync(file);}catch(error){if(error.code==='ENOENT')return {version:1,runs:{}};throw error;}
 if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||stat.size>MAX_BYTES)fail('runs_unavailable','Assisted application records are unavailable.',503);
 const data=JSON.parse(fs.readFileSync(file,'utf8'));
 if(data?.version!==1||!data.runs||typeof data.runs!=='object'||Array.isArray(data.runs)||Object.entries(data.runs).some(([id,run])=>!ID.test(id)||run?.id!==id
   ||!STATUSES.has(run.status)||!HASH.test(run.packetDigest||'')||!Number.isSafeInteger(run.postingId)||!Array.isArray(run.attempts)||!Array.isArray(run.events)))
  fail('runs_invalid','Assisted application records need repair.',503);
 return data;
}
function write(dir,state){
 const bytes=JSON.stringify(state)+'\n';if(Buffer.byteLength(bytes)>MAX_BYTES)fail('runs_full','Assisted application history is full.');
 const file=path.join(dir,FILE),temp=file+'.'+crypto.randomUUID()+'.tmp';
 try{fs.writeFileSync(temp,bytes,{mode:0o600,flag:'wx'});const fd=fs.openSync(temp,'r');try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}fs.renameSync(temp,file);}
 finally{try{fs.unlinkSync(temp);}catch(error){if(error.code!=='ENOENT')throw error;}}
}
/** @description One run, or a 404. @param {string} dir @param {string} id @returns {object} */
function get(dir,id){const run=ID.test(id||'')&&read(dir).runs[id];if(!run)fail('run_not_found','This assisted application was not found.',404);return run;}
function mutate(dir,id,change,now=Date.now()){
 const state=read(dir),run=ID.test(id||'')&&state.runs[id];if(!run)fail('run_not_found','This assisted application was not found.',404);
 const before=run.status;change(run);run.updatedAt=new Date(now).toISOString();
 if(run.status!==before){run.events.push({at:run.updatedAt,kind:run.status});run.events=run.events.slice(-60);}
 write(dir,state);return run;
}
/** Who an approval may name besides the person's own press: their Apply for me setting. */
const BY=new Set(['apply-for-me']),AGAIN=new Set(['answers']);
/**
 * @description Stop a holding run that a newer approval replaces, with its reason, and record the event: the run and its
 * stopped event name the newer run (replacedBy), so the job's history says what replaced it. @param {object} run
 * @param {string} by The newer run's id. @param {string} at When. @returns {void}
 */
function replace(run,by,at){
 const reason=REPLACED[run.status];
 Object.assign(run,{status:'stopped',live:null,reason,replacedBy:by,updatedAt:at});
 run.events.push({at,kind:'stopped',replacedBy:by});run.events=run.events.slice(-60);
}
/**
 * @description Record one approval of one job's exact packet. The same packet approved again is the same run. A different
 * packet replaces a run that holds the job while none of it is on the computer and no Submit was pressed (REPLACED:
 * approved or paused), and is refused while one is (queued, running, waiting or ready). @param {string} dir
 * @param {object} built career-apply-packet build() output. @param {{title:string,company:string}} posting @param {number} [now]
 * @param {{by?:string,again?:string}} [how] by: 'apply-for-me' when the person's Apply for me setting approved it; again:
 * 'answers' when the same packet is approved again with the person's answers as they are now. Both are kept on the run and
 * on its approved event, the job's history. @returns {{run:object,deduped:boolean}} A run that replaced another names it (replaces).
 */
function approve(dir,built,posting,now=Date.now(),{by,again}={}){
 if(by!==undefined&&!BY.has(by)||again!==undefined&&!AGAIN.has(again))fail('invalid_run_update','Unsupported approval.');
 const state=read(dir),postingId=built.task.postingId;
 const holding=Object.values(state.runs).find(run=>run.postingId===postingId&&HOLDING.has(run.status)&&Date.parse(run.expiresAt)>now);
 if(holding&&holding.packetDigest===built.packetDigest)return {run:holding,deduped:true};
 if(holding&&!replaceable(holding))fail('run_conflict','Career is already filling in this job’s form with other documents. Stop it before approving these.');
 if(Object.keys(state.runs).length>=MAX_RUNS)fail('runs_full','Assisted application history is full.');
 const id=crypto.randomUUID(),at=new Date(now).toISOString();
 if(holding)replace(holding,id,at);
 state.runs[id]={id,postingId,url:built.task.url,origin:new URL(built.task.url).origin,site:built.site.id,title:String(posting.title||'').slice(0,300),
  company:String(posting.company||'').slice(0,300),packetDigest:built.packetDigest,status:'approved',reason:'',approvedAt:at,createdAt:at,updatedAt:at,
  expiresAt:new Date(now+DAY).toISOString(),attempts:[],nativeTicketId:null,links:built.links,keptCards:[],...(holding?{replaces:holding.id}:{}),
  ...(by?{approvedBy:by}:{}),...(again?{approvedAgain:again}:{}),events:[{at,kind:'approved',...(by?{by}:{}),...(again?{again}:{})}]};
 write(dir,state);return {run:state.runs[id],deduped:false};
}
const inputFile=(dir,id,n)=>path.join(dir,'apply-'+id+'-'+n+'.json');
/**
 * @description Publish one attempt's frozen input before anything starts it. @param {string} dir @param {string} id
 * @param {object} input career-apply-packet input() output. @returns {object} The run.
 */
function publish(dir,id,input){
 const n=input.attempt,name=inputFile(dir,id,n),bytes=JSON.stringify(input);
 if(Buffer.byteLength(bytes)>MAX_INPUT)fail('packet_too_large','These documents are too large to send to your computer (1 MB in all).');
 return mutate(dir,id,run=>{
  if(run.attempts.some(attempt=>attempt.n===n))return;
  if(n!==run.attempts.length+1||n>MAX_ATTEMPTS)fail('attempt_out_of_order','This application cannot start again now.');
  const temp=name+'.'+crypto.randomUUID()+'.tmp';
  try{fs.writeFileSync(temp,bytes,{mode:0o600,flag:'wx'});fs.renameSync(temp,name);}finally{try{fs.unlinkSync(temp);}catch(error){if(error.code!=='ENOENT')throw error;}}
  run.attempts.push({n,requestDigest:input.requestDigest,workId:null,startedAt:null});
 });
}
/**
 * @description One attempt's input exactly as approved, refused when the file or its digest changed.
 * @param {string} dir @param {string} id @param {number} n @returns {object} The input.
 */
function snapshot(dir,id,n){
 const run=get(dir,id),attempt=run.attempts.find(item=>item.n===n),name=inputFile(dir,id,n);
 let stat;try{stat=fs.lstatSync(name);}catch{fail('input_unavailable','The approved input is unavailable.');}
 if(!attempt||!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||stat.size>MAX_INPUT)fail('input_unavailable','The approved input is unavailable.');
 const input=JSON.parse(fs.readFileSync(name,'utf8')),{requestDigest,...bound}=input;
 if(input.intentId!==id||input.attempt!==n||requestDigest!==attempt.requestDigest||queue.jsonDigest(bound)!==requestDigest)fail('input_changed','The approved input changed.');
 return input;
}
/**
 * @description Change what Career knows about a run. Only the listed fields; a run that ended stays ended.
 * @param {string} dir @param {string} id @param {object} patch @param {number} [now] @returns {object} The run.
 */
function update(dir,id,patch,now=Date.now()){
 if(Object.keys(patch).some(key=>!PATCH.includes(key)))fail('invalid_run_update','Unsupported assisted application update.');
 if(patch.status&&!STATUSES.has(patch.status))fail('invalid_run_update','Unsupported assisted application state.');
 return mutate(dir,id,run=>{
  if(['submitted','stopped'].includes(run.status)&&patch.status&&patch.status!==run.status)fail('run_finished','This application has ended.');
  if(patch.nativeTicketId&&(!ID.test(patch.nativeTicketId)||run.nativeTicketId&&run.nativeTicketId!==patch.nativeTicketId))fail('native_binding_changed','The application’s ticket changed.');
  const {attemptWork,...rest}=patch;
  if(attemptWork){const attempt=run.attempts.find(item=>item.n===attemptWork.n);if(!attempt||attempt.workId&&attempt.workId!==attemptWork.workId||!ID.test(attemptWork.workId||''))
   fail('native_binding_changed','The application’s work reference changed.');attempt.workId=attemptWork.workId;attempt.startedAt=attempt.startedAt||new Date(now).toISOString();}
  Object.assign(run,rest);
 },now);
}
/** @description A run as its owner's pages read it: no request digests and no input. @param {object} run @returns {object} */
function publicRun(run){
 const {links,attempts,...rest}=run;
 return {...rest,attempt:attempts.length,attemptsStarted:attempts.filter(item=>item.workId).length,expired:Date.parse(run.expiresAt)<=Date.now()};
}
module.exports={HOLDING,REPLACED,read,get,approve,publish,snapshot,update,publicRun};
