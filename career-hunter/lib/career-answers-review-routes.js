/** CHANGE LOG
 * 1 | maintainer@emeraldcoastsystemsgroup.com | Career 1.79.0, Answers to review (design career-self-improving-applications-2026-11-27 part 4): the routes, every one the signed-in person's own, mounted on the assisted application's router. GET /answers-to-review-ui is the page; GET /answers-to-review reads what it shows and changes nothing (lib/career-answers-review.js view). POST /answers-to-review/refresh takes the waiting cards the person's own page read from the kernel (none from the career-answers-review schedule), keeps what their jobs wait on, gives an answered question back to the jobs that stopped on it again (the same question at another employer), with Answer written questions without my review on uses each ready draft, and asks Career's specialist for the drafts still missing: one background engine run (answers-draft, jobhunter/written_answers.py) whose every model call goes through the Career worker rail on the Career bot with its cost on the person, never while another Career run of theirs holds their store. POST /answers-to-review/approve keeps the person's answer (Approve, Edit then Approve, Write my own) in Saved answers and puts every job that stopped on it back in Fill in several, each approved again with its packet as it is now (a run paused on the question is replaced, as nothing was submitted; a job already in line there is back as it is; a job whose documents are stale goes to Generate again first, as an approval into Fill in several does); a job still waiting on its card is answered by the page in the person's own session (answerCards), since the kernel takes a card's answer only there. /skip and /reopen set a question aside and put it back.
 * 2 | maintainer@emeraldcoastsystemsgroup.com | Career 1.79.1: every read of Answers to review and every refresh offers each question to the person's Saved answers and record first, with each waiting job's person view (parts.persons, career-apply-record-person forJobs), so only what nothing they recorded answers is open. A job whose every question they settle goes back in Fill in several exactly as an approval here puts jobs back (putBack, in the room the refresh has left), after each question the record answered is kept in the question bank under the ids its cards named so the new approval's packet carries the answer; each job that went back is counted on those questions, and a card still waiting is answered by the page in the person's own session.
 * 3 | maintainer@emeraldcoastsystemsgroup.com | Career 1.80.3: a job the record answers is kept in the question bank with its employer (keepForApproval), so a list of check boxes it stopped on is answered the way its list was at that employer on the next approval.
 * 4 | maintainer@emeraldcoastsystemsgroup.com | The put-back honours the employer limit (the owner, 2026-11-29: his answer to one employer's consent question at 01:14 UTC put three of its jobs back while a fourth there was already applied, his limit 2; his answer to another employer's question at 01:58 put two of its jobs back beside a third sent there; nothing counted their employer). putBack approves a job again only while its employer has fewer applications than the person allows, counting those sent, the queue's jobs waiting and started there and the ones this put-back sends back first (career-employer-limit forPutBack); one past it is not put back, its paused run stays as it is, and it is refused with code employer_limit and the words naming the jobs that fill the limit, which the page shows as "Not put back: <job> (<words>)". Such a refusal builds no packet, so it takes none of the room a press or a refresh has. The jobs it puts back are marked as Answers to review's in the queue (by answers-to-review), so Fill in several holds them to the limit at their start too.
 */
'use strict';
const crypto=require('node:crypto');
const {createChildLogger}=require('@/shared/logger');
const queue=require('./career-submission-queue'),drafts=require('./career-application-draft'),packet=require('./career-apply-packet'),runs=require('./career-apply-runs');
const answers=require('./career-apply-answers'),batch=require('./career-apply-batch'),batchRoutes=require('./career-apply-batch-routes'),didnt=require('./career-didnt-go-through'),review=require('./career-answers-review');
const regenRoutes=require('./career-regenerate-routes'),questionBank=require('./career-apply-question-bank'),employerLimit=require('./career-employer-limit');
const {runCareerCliAsync}=require('../routes/career-engine-dispatch');
const {nativeEngineRunStatus,tryAcquireRun,releaseRun}=require('../routes/career-engine-runner');
const {createCareerToolFileHandler}=require('../routes/career-surface-routes');
const logger=createChildLogger({module:'career-answers-review-routes'});
/** The most jobs one press or refresh puts back in Fill in several (each is approved again, inside the kernel's 60 seconds a
 * package call has); the rest go back at the next refresh. */
const MOST_BACK=10;
const REPLACED='Put back in Fill in several with your answer. Nothing was submitted.';
const known=error=>error instanceof queue.SubmissionError||error instanceof drafts.DraftError;

/**
 * @description Whether a Career run of the person's holds their store now: the kernel's own runs on the native kernel,
 * else the runner's user-store lease (career-board-routes careerRunInFlight's rule). A status that cannot be read is busy.
 * @param {string} sub @returns {Promise<boolean>}
 */
async function engineBusy(sub){
 let status;
 try{status=await nativeEngineRunStatus();}catch(error){logger.error({err:error},'career run status unavailable for drafting');return true;}
 if(status)return status.runs.length>0;
 const lease=tryAcquireRun(sub,'user-store');if(lease.status!=='ok')return true;
 releaseRun(lease);return false;
}
/**
 * @description Ask Career's specialist to draft these questions: one background engine run (answers-draft) that writes
 * answer-drafts.json. Nothing starts while another run of the person's holds their store; the next refresh asks again.
 * @param {object} ctx @param {string} sub @param {string} dir @param {object[]} wanted [{key, text, postingId}] @returns {Promise<object|null>}
 */
async function startDrafts(ctx,sub,dir,wanted){
 if(!wanted.length)return null;
 if(await engineBusy(sub))return {started:false,busy:true};
 const request=crypto.randomUUID(),env={CH_ANSWER_DRAFTS:JSON.stringify({request,questions:wanted})};
 let started;
 try{started=await runCareerCliAsync(ctx.pool,sub,['answers-draft'],env);}
 catch(error){logger.error({err:error},'answer drafts not started');return {started:false};}
 if(!started?.started){logger.info({limitReason:started?.limitReason||null},'answer drafts waiting for the person\'s store');return {started:false,busy:true};}
 await review.markAsked(dir,wanted.map(item=>item.key),request);
 logger.info({questions:wanted.length},'answer drafts asked');
 return {started:true,request};
}
/** @description Replace a run of this job that paused (its attempt ended, nothing submitted) so a new approval can hold the job. */
function replacePaused(dir,postingId,now=Date.now()){
 for(const run of Object.values(runs.read(dir).runs))
  if(run.postingId===postingId&&run.status==='paused'&&Date.parse(run.expiresAt)>now)runs.update(dir,run.id,{status:'stopped',reason:REPLACED});
}
/** @description Whether a refusal cost a packet's build: every one but the employer limit's, which is decided first. */
const costly=item=>item.code!==employerLimit.CODE;
/**
 * @description The jobs one put-back approves again, in order, each within its employer's limit (career-employer-limit
 * forPutBack): a job whose employer already has as many applications as the person allows, counting those sent, the
 * queue's jobs waiting and started there and the jobs this put-back sends back first, is refused with the words naming
 * them, and its paused run stays as it is. At most `most` packets are built; a job the limit holds back builds none.
 * @returns {Promise<{jobs:object[],refused:object[]}>} jobs [{postingId, packetDigest}]; refused [{postingId, code, why}].
 */
async function withinLimit(sub,dir,state,ids,parts,most){
 const jobs=[],refused=[];if(!ids.length)return {jobs,refused};
 const limit=employerLimit.forPutBack(state,{applied:employerLimit.applied(sub),setting:employerLimit.settingOf(dir)});
 for(const postingId of ids){
  if(jobs.length+refused.filter(costly).length>=most)break;
  try{
   const row=parts.postingRow(sub,postingId),job={postingId,title:row?.title||'',company:row?.company||''},why=limit.why(job);
   if(why){refused.push({postingId,code:employerLimit.CODE,why});continue;}
   const built=packet.build(await parts.material(sub,postingId));replacePaused(dir,postingId);jobs.push({postingId,packetDigest:built.packetDigest});limit.add(job);
  }catch(error){if(!known(error))throw error;refused.push({postingId,code:error.code||'refused',why:error.message});}
 }
 return {jobs,refused};
}
/**
 * @description Put jobs back in Fill in several, each approved again with its packet as it is now (the answer just kept
 * is in it), each within its employer's limit (withinLimit). A job already in line or on the computer there is back as it
 * is; a job that cannot be approved, or whose employer's limit is filled, says why and the others go on. The queue keeps
 * them as Answers to review's (by answers-to-review). @returns {Promise<{back:number[],refused:object[]}>}
 */
async function putBack(sub,dir,ids,parts,most=MOST_BACK){
 const state=batch.read(dir),inLine=new Set(batch.open(state).map(entry=>entry.postingId)),wanted=[...new Set(ids)];
 const {jobs,refused}=await withinLimit(sub,dir,state,wanted.filter(id=>!inLine.has(id)),parts,most),held=refused.filter(item=>!costly(item)).length;
 if(held)logger.info({held},'jobs past their employer limit were not put back');
 const already=wanted.filter(id=>inLine.has(id));
 if(!jobs.length)return {back:already,refused};
 // The queue's own approval, with the queue's own helpers: a job whose documents are stale goes to Generate again first.
 const answer=await batchRoutes.approveJobs(dir,sub,{jobs,approved:true},{approve:parts.approve,posting:id=>parts.postingRow(sub,id),
  regenerate:list=>regenRoutes.queueJobs(sub,dir,{jobs:list,confirmed:true})},{by:batch.BY.putBack});
 const out=new Map(answer.refused.map(item=>[item.postingId,item]));
 return {back:[...already,...jobs.map(job=>job.postingId).filter(id=>!out.has(id)||out.get(id).code==='already_queued')],
  refused:[...refused,...answer.refused.filter(item=>item.code!=='already_queued')]};
}
/**
 * @description Carry out one answer: the jobs that stopped on it go back in Fill in several, and the cards still waiting are
 * said back for the page to answer (it picks the card's own option with these words, or types them in its box).
 * @param {object} item {kind, value, jobs} @returns {Promise<object>}
 */
async function carryOut(sub,dir,item,parts,most=MOST_BACK){
 const ended=item.jobs.filter(job=>!job.live).map(job=>job.postingId),waiting=item.jobs.filter(job=>job.live&&job.card);
 const {back,refused}=ended.length&&most>0?await putBack(sub,dir,ended,parts,most):{back:[],refused:[]};
 await review.noteBack(dir,item.key,back);
 return {back,refused,answerCards:waiting.map(job=>({card:job.card,value:item.value,postingId:job.postingId}))};
}
/**
 * @description Keep each question the record answered for a job in the question bank under the ids its cards named, so
 * whichever approval of that job comes next (a put-back, an approval here, Go on) carries the record's answer in its packet
 * (career-apply-question-bank answersFor). One that cannot be kept is logged; the job then asks again, as before.
 * @param {string} dir @param {object[]} remember [{postingId, items}] from review.refresh. @returns {void}
 */
function keepForApproval(dir,remember){
 for(const item of remember){
  try{questionBank.remember(dir,item.items,item.postingId,item.employer);}
  catch(error){logger.error({err:error,postingId:item.postingId},'a question the record answers was not kept for the next approval');}
 }
}
/**
 * @description Put back in Fill in several the jobs the person's record and Saved answers settle, as an approval on this
 * page puts jobs back (putBack). Each job that went back is counted on each question it went back on (noteBack), so a form
 * that keeps asking makes it the person's. @param {object[]} settled [{postingId, keys}] from review.refresh.
 * @returns {Promise<{back:number[],refused:object[],answerCards:object[]}>}
 */
async function settleBack(sub,dir,settled,parts,most){
 if(!settled.length||most<=0)return {back:[],refused:[],answerCards:[]};
 const {back,refused}=await putBack(sub,dir,settled.map(item=>item.postingId),parts,most),keys=new Map();
 for(const item of settled)if(back.includes(item.postingId))for(const key of item.keys)keys.set(key,[...(keys.get(key)||[]),item.postingId]);
 for(const [key,jobs] of keys)await review.noteBack(dir,key,jobs);
 if(back.length)logger.info({back:back.length,refused:refused.length},'jobs the record answers put back in Fill in several');
 return {back,refused,answerCards:[]};
}
/** @description Merge what several answers did. @param {object[]} done @returns {{back:number[],refused:object[],answerCards:object[]}} */
function merged(done){return {back:[...new Set(done.flatMap(one=>one.back))],refused:done.flatMap(one=>one.refused),answerCards:done.flatMap(one=>one.answerCards)};}
/** @description The person's job rows by posting id. @param {string} sub @returns {Function} */
const rowsFor=sub=>ids=>didnt.jobRows(sub,ids);
/** @description Each job's person view, for what the record answers (parts.persons). @returns {{persons:Function}} */
const recordFor=(sub,dir,parts)=>({persons:ids=>parts.persons(sub,dir,ids)});
/** @description Whether Answer written questions without my review is on; off when Saved answers cannot be read. */
function autoOn(dir){try{return answers.read(dir).written.auto;}catch(error){logger.error({err:error},'saved answers unreadable; written questions wait for review');return false;}}
/**
 * @description POST /answers-to-review/refresh: learn, give answers back, use ready drafts when the switch is on, ask for the
 * drafts still missing. @param {object} body {cards?} The waiting cards the person's page read. @returns {Promise<object>}
 */
async function refresh(ctx,sub,dir,body,parts){
 if(Object.keys(body).some(key=>key!=='cards')||body.cards!==undefined&&(!Array.isArray(body.cards)||body.cards.length>50))
  review.fail('invalid_request','Send only the waiting question cards your page read.',400);
 const rowsOf=rowsFor(sub),record=recordFor(sub,dir,parts),learned=await review.refresh(dir,body.cards||[],rowsOf,{auto:autoOn(dir),deps:record}),done=[];
 keepForApproval(dir,learned.remember);
 let room=MOST_BACK;
 for(const item of learned.work){
  try{const did=await carryOut(sub,dir,item,parts,room);room-=did.back.length+did.refused.filter(costly).length;done.push(did);}
  catch(error){logger.error({err:error,kind:item.kind},'an answer was kept but its jobs were not put back');done.push({back:[],refused:[],answerCards:[]});}
 }
 // The jobs whose every question the record and Saved answers settle go back the same way, in the room left.
 try{done.push(await settleBack(sub,dir,learned.settled,parts,room));}
 catch(error){logger.error({err:error},'jobs the record answers were not put back');}
 done.push({back:[],refused:[],answerCards:learned.answerCards});
 const drafting=await startDrafts(ctx,sub,dir,learned.draftable);
 return {...await review.view(dir,rowsOf,record),...merged(done),drafting:drafting?.started===true};
}
/** @description POST /answers-to-review/approve: keep the person's answer and put every job that stopped on it back. @returns {Promise<object>} */
async function approve(sub,dir,body,parts){
 const decision=review.checkDecision(body),rowsOf=rowsFor(sub),item=await review.decide(dir,decision,rowsOf);
 const done=await carryOut(sub,dir,item,parts);
 logger.info({kind:item.kind,how:item.how,back:done.back.length,refused:done.refused.length,cards:done.answerCards.length},'answer to review approved');
 return {...await review.view(dir,rowsOf,recordFor(sub,dir,parts)),...done,kept:item.kind!=='check'};
}
/**
 * @description Mount Answers to review on the assisted application's router. @param {import('express').Router} router
 * @param {Function} run The router's own signed-in wrapper. @param {object} parts {ctx, approve, material, postingRow, persons}
 * @returns {void}
 */
function register(router,run,parts){
 const {ctx}=parts,one=body=>{if(Object.keys(body||{}).join()!=='key'||!/^k:[a-f0-9]{32}$/.test(body.key))review.fail('invalid_request','Name one question.',400);return body.key;};
 const shown=(sub,dir)=>review.view(dir,rowsFor(sub),recordFor(sub,dir,parts));
 router.get('/answers-to-review-ui',createCareerToolFileHandler('career-answers-review.html'));
 router.get('/answers-to-review',run(async(_req,res,sub,dir)=>res.json(await shown(sub,dir))));
 router.post('/answers-to-review/refresh',run(async(req,res,sub,dir)=>res.json(await refresh(ctx,sub,dir,req.body||{},parts))));
 router.post('/answers-to-review/approve',run(async(req,res,sub,dir)=>res.json(await approve(sub,dir,req.body||{},parts))));
 router.post('/answers-to-review/skip',run(async(req,res,sub,dir)=>{await review.setState(dir,one(req.body),'skipped',rowsFor(sub));res.json(await shown(sub,dir));}));
 router.post('/answers-to-review/reopen',run(async(req,res,sub,dir)=>{await review.setState(dir,one(req.body),'open',rowsFor(sub));res.json(await shown(sub,dir));}));
}
module.exports={register,refresh,approve,putBack,settleBack,engineBusy,startDrafts};
