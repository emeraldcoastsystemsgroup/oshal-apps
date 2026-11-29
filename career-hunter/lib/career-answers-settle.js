/** CHANGE LOG
 * 1 | maintainer@emeraldcoastsystemsgroup.com | Career 1.79.1 (the owner, 2026-11-28, watching Answers to review list 29 questions, many his record answers: "there should be a screen for me to fill this information out ... dynamically generated when identified ... don't work around the [app]"): what the person's own Saved answers and record answer one question Answers to review lists, for one job waiting on it, before the question is shown as theirs. Saved answers first, as at approval (career-apply-packet answers: a saved answer under its own id and the ids it also answers, matched against the ids the run looks this question up by), never the answer Answers to review kept for this very question (that is the person's own decision, which refresh gives back or they reopened); then the record rules (career-apply-record-rules settle) on that job's person view (career-apply-record-person). A check that a person is human, a month card and anything the rules leave to the person are never settled. Pure; names no person.
 * 2 | maintainer@emeraldcoastsystemsgroup.com | Career 1.80.3 (the owner's Answers to review, 2026-11-28). A saved answer also answers a question in other words that fold to the same (sameWords: case, punctuation and accents aside, "U.S.", "US", "USA" and "United States" alike, and a few words that change nothing, a, an, the, please, currently, presently, legally, kindly), never one that differs in any other word, so "Are you authorized to work in the U.S.?" takes the answer kept for "Are you currently authorized to work in the United States?" and an Eastern-hours question never takes a Pacific one; it is said with the rule saved-answer-same-words. A choice of a list of check boxes takes its list's answer (the job's lists, career-apply-record-groups settleAll, handed in by the caller) before the record rules, with the list it stood in.
 * 3 | maintainer@emeraldcoastsystemsgroup.com | Career 1.80.9: an answer from the record carries the rule's own words for where it came from when the rule gives them (why: a pay answer says which range the employer lists it came from, career-apply-salary.js), at most 400 characters, for Answers to review to show.
 */
'use strict';
const rules=require('./career-apply-record-rules'),kinds=require('./career-answers-kinds');
const MAX_ANSWER=2000,MAX_WHY=400;
const fold=value=>String(value??'').trim().toLowerCase();
/** Words that change nothing in a question: an article, please, and when the question is asked. */
const FILLER=new Set(['a','an','the','please','currently','presently','legally','kindly']);
/** Folded words already worked out, so comparing every saved answer with every question stays cheap; cleared past 5,000. */
const folded=new Map();
/** @description A question's words as sameWords compares them: folded, the United States one word, filler words left out. @param {string} text @returns {string} */
function canonical(text){
 const raw=String(text??'');if(folded.has(raw))return folded.get(raw);
 if(folded.size>5000)folded.clear();
 const words=kinds.norm(raw).replace(/\b(u s a|u s|usa|united states of america|united states)\b/g,'us').split(' ').filter(word=>word&&!FILLER.has(word)).join(' ');
 folded.set(raw,words);return words;
}
/**
 * @description Whether two questions are the same question in other words: their words, once folded (canonical), are the same
 * and say at least three words. @param {string} a @param {string} b @returns {boolean}
 */
function sameWords(a,b){const x=canonical(a);return x.split(' ').length>=3&&x===canonical(b);}

/** @description Every id the run may look a question up by: those its cards named, then those its words take. @param {object} question @returns {string[]} */
const idsOf=question=>[...new Set([...(question.ids||[]),...kinds.idsFor(question.text,question.options)])];
/**
 * @description The answer Saved answers give this question at approval: one kept under an id the run looks it up by, else one
 * kept for the same question in other words (sameWords). A list question takes it only when it is one of the choices the
 * employer listed. @param {object} question The question as Answers to review keeps it. @param {object[]} saved Saved answers' list (career-apply-answers read).
 * @returns {{value:string,rule:string,source:string}|null}
 */
function fromSaved(question,saved){
 const ids=new Set(idsOf(question)),list=(Array.isArray(saved)?saved:[]).filter(item=>item?.key!==question.key&&typeof item?.value==='string'&&item.value.trim());
 let rule='saved-answer',found=list.find(item=>[item.id,...(Array.isArray(item.also)?item.also:[])].some(id=>ids.has(id)));
 if(!found){found=list.find(item=>sameWords(item.text,question.text));rule='saved-answer-same-words';}
 if(!found)return null;
 const value=question.options.length?question.options.find(option=>fold(option)===fold(found.value)):found.value.trim();
 return value?{value:value.slice(0,MAX_ANSWER),rule,source:'saved'}:null;
}
/**
 * @description The answer the person's record gives this question for one job: the rules' option as the employer wrote it,
 * or their words for a box, with the rule's own words for where it came from when it gives them (why: a pay answer names the
 * range it came from). @param {object} question @param {object} person That job's person view. @returns {{value:string,rule:string,source:string,why?:string}|null}
 */
function fromRecord(question,person){
 const result=rules.settle(question.text,question.options,person);if(!rules.answered(result))return null;
 const value=Number.isInteger(result.option)?question.options[result.option]:result.answer;
 const words=typeof value==='string'?value.trim().slice(0,MAX_ANSWER):'';
 const why=typeof result.why==='string'?result.why.trim().slice(0,MAX_WHY):'';
 return words?{value:words,rule:String(result.rule||''),source:'record',...(why?{why}:{})}:null;
}
/**
 * @description The answer a choice of a list of check boxes takes as its list does (Yes ticks it, No leaves it), from the job's
 * lists settled once (career-apply-record-groups settleAll). @param {object} question @param {Map<string,object>|null} lists
 * @returns {{value:string,rule:string,source:string,lists:string[][]}|null}
 */
function fromList(question,lists){
 const found=lists?.get(rules.norm(question.text));
 return found?{value:found.answer,rule:found.rule,source:'record',lists:found.lists||[found.group]}:null;
}
/**
 * @description What the person's Saved answers or record answer one question with for one job, or null when only they can.
 * @param {object} question The question as Answers to review keeps it. @param {object|null} person That job's person view.
 * @param {object[]} saved Saved answers' list. @param {Map<string,object>|null} [lists] That job's lists of check boxes, settled.
 * @returns {{value:string,rule:string,source:string}|null}
 */
function settle(question,person,saved,lists=null){
 if(question.kind==='check'||question.kind==='month')return null;
 return fromSaved(question,saved)||(person?fromList(question,lists)||fromRecord(question,person):null);
}
module.exports={settle,fromSaved,fromRecord,fromList,idsOf,sameWords,canonical};
