/** CHANGE LOG
 * 1 | maintainer@emeraldcoastsystemsgroup.com | Career 1.80.8 (the owner, 2026-11-28: "i dont know why so many of these jobs didnt submit.. litterealy there was the zone 5 technology job.. i didnt have to update anything but a yes or no question that was somthing that should have been on file"): POST /apply-settle, the answer the signed-in person's own record gives a question their assisted application run meets, asked by the kernel's own run while the form is open, before it raises the card (the route this package declares as applyCardSettle). Only the kernel's run is answered (its x-oshal-trigger mark; a browser's request carries none and is refused before anything is read), and only for one of the person's own runs being filled in now: its attempt, its job, and a card whose id is the one the kernel derives from that run and the question's id. The answer is career-answers-settle settle() over that job's person view (career-apply-record-person forJob, the view the packet's record answers are built from) and Saved answers, every one of them counting (the person's own answers in Answers to review too; a written or pay answer only for the jobs it was given for, career-apply-written forJob): the option's exact words for a list, the words for a box, {status:'none'} for anything the record does not answer, a check that a person is human and a month card (it fills the record). An answer is kept in Answers to review as answered automatically from the record (career-answers-review answeredLive), so the person sees and can change it, and in the question bank (career-apply-question-bank remember), so the next approval's packet carries it. Logged: the run, the attempt, the question's id, the status and the rule, never an answer.
 */
'use strict';
const runs=require('./career-apply-runs'),answers=require('./career-apply-answers'),kinds=require('./career-answers-kinds');
const settleOf=require('./career-answers-settle'),review=require('./career-answers-review'),questionBank=require('./career-apply-question-bank');
const recordPerson=require('./career-apply-record-person'),codes=require('./career-apply-codes'),{cardId}=require('./career-apply-sync');
const written=require('./career-apply-written');

const ID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,QUESTION=/^question:[a-f0-9]{64}$/,CARD=/^apply-[a-f0-9]{32}$/;
const BODY=['intentId','attempt','postingId','submissionId','card'],CARD_KEYS=['id','question','questionId','kind','options','multiple','required','slot'];
const MAX_QUESTION=2000,MAX_OPTIONS=100,MAX_OPTION=300;
/** The kernel's whole answer when the record has none: its closed shape takes nothing more. */
const NONE=Object.freeze({status:'none'});
/** A rule's name as the kernel takes one: 1 to 64 lower-case letters, digits and dashes. */
const RULE=/^[a-z0-9-]{1,64}$/;
const plain=value=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim():'';

/**
 * @description The card the kernel's run asks about, read in its closed shape: its id, question, question id, field
 * kind, options, whether several may be chosen and its slot. @param {*} card @returns {object|null}
 */
function cardOf(card){
 if(!card||typeof card!=='object'||Array.isArray(card)||Object.keys(card).some(key=>!CARD_KEYS.includes(key)))return null;
 const text=plain(card.question),options=Array.isArray(card.options)?card.options:null;
 if(!text||text.length>MAX_QUESTION||!options||options.length>MAX_OPTIONS||!options.every(option=>typeof option==='string'&&plain(option)&&option.length<=MAX_OPTION))return null;
 if(!CARD.test(card.id||'')||!QUESTION.test(card.questionId||'')||(card.kind!==undefined&&!kinds.KINDS.includes(card.kind)))return null;
 return {id:card.id,text,questionId:card.questionId,kind:card.kind||'',options:options.map(plain),slot:typeof card.slot==='string'&&card.slot?card.slot:null};
}
/**
 * @description What the kernel's run asks, checked against the person's own store: one of their runs being filled in
 * now, of this attempt and this job, and a card whose id the kernel derives from that run and the question's id.
 * @param {string} dir The person's own store. @param {object} body The request. @param {number} now
 * @returns {{run:object,card:object}|{why:string}}
 */
function asked(dir,body,now){
 if(!body||typeof body!=='object'||Object.keys(body).some(key=>!BODY.includes(key))||!ID.test(body.intentId||'')||!Number.isSafeInteger(body.attempt)||body.attempt<1||!Number.isSafeInteger(body.postingId))return {why:'shape'};
 const card=cardOf(body.card);if(!card)return {why:'shape'};
 let run;try{run=runs.get(dir,body.intentId);}catch{return {why:'not-his'};}
 if(!codes.ACTIVE.has(run.status)||run.attempts.at(-1)?.n!==body.attempt||!(Date.parse(run.expiresAt)>now)||run.postingId!==body.postingId)return {why:'not-now'};
 if(cardId(run.id,card.questionId)!==card.id)return {why:'not-its-card'};
 return {run,card};
}
/**
 * @description The answer the person's own record gives the card's question for this job, or none: Saved answers first
 * (every one the job may carry, the person's own answers in Answers to review too, since this is a question of a run and
 * no entry of Answers to review; a written or pay answer only for the jobs it was given for), then the record's rules
 * (career-answers-settle settle). A check that a person is human, a month
 * card and a card with a slot are never answered. @param {string} sub @param {string} dir @param {object} run @param {object} card
 * @param {{profile:Function,posting:Function,home:Function}} deps What forJob reads with. @returns {Promise<object|null>} {value, rule, source}
 */
async function fromRecord(sub,dir,run,card,deps){
 const kind=kinds.kindOf(card.text,card.options);
 if(card.slot||kind==='check'||kind==='month')return null;
 const question={key:null,text:card.text,options:card.options,ids:[card.questionId],kind};
 const person=await recordPerson.forJob(sub,dir,run.postingId,deps);
 // A written or pay answer only for the jobs it was given for, as every approval's packet (career-apply-written forJob).
 return settleOf.settle(question,person,written.forJob(answers.read(dir),run.postingId));
}
/**
 * @description POST /apply-settle's answer: {status:'answered', value, rule} when the person's record or Saved answers
 * answer the card's question, else {status:'none'}. An answer is kept answered automatically in Answers to review and in
 * the question bank before it is given. @param {string} sub The signed-in person. @param {string} dir Their own store.
 * @param {object} body {intentId, attempt, postingId, submissionId, card}. @param {object} deps {profile, posting, home,
 * log}: what forJob reads with, and where the outcome is noted. @param {number} [now] @returns {Promise<object>}
 */
async function answer(sub,dir,body,deps,now=Date.now()){
 const log=typeof deps?.log==='function'?deps.log:()=>{},found=asked(dir,body,now);
 if(!found.run){log({status:'none',why:found.why});return NONE;}
 const {run,card}=found,noted=(status,rule='')=>log({run:run.id,attempt:body.attempt,questionId:card.questionId,status,rule});
 const settled=await fromRecord(sub,dir,run,card,deps);
 if(!settled){noted('none');return NONE;}
 const rule=RULE.test(settled.rule||'')?settled.rule:settled.source==='saved'?'saved-answer':'record';
 // Kept where the person sees and changes it before it is given; a review that cannot keep it gives no answer.
 await review.answeredLive(dir,{text:card.text,options:card.options,ids:[card.questionId]},{...settled,rule},now);
 try{questionBank.remember(dir,[{id:card.questionId,text:card.text,options:card.options,type:card.kind}],run.postingId,run.company);}
 catch(error){(deps.logError||(()=>{}))(error,'a question answered from the record was not kept for the next approval');}
 noted('answered',rule);
 return {status:'answered',value:settled.value,rule};
}
module.exports={answer,asked,cardOf,fromRecord,NONE};
