import assert from 'node:assert/strict';
import {createAcademyVoice} from '../academy-voice.js';
const spoken=[],status=[];let cancelled=0;
class Utterance{constructor(t){this.text=t;}}
const root={SpeechSynthesisUtterance:Utterance,speechSynthesis:{getVoices:()=>[{lang:'en-US',localService:false},{lang:'en-GB',localService:true}],speak:u=>spoken.push(u),cancel:()=>cancelled++}};
const guide=createAcademyVoice(root,x=>status.push(x)),lesson={title:'Summon',hint:'Choose a monster.'};
assert.equal(guide.speak(lesson),false);
assert.equal(guide.setEnabled(true),true);assert.ok(guide.speak(lesson));assert.equal(spoken[0].voice.lang,'en-GB');
assert.equal(guide.speak(lesson),false);assert.ok(guide.speak(lesson,{force:true}));assert.equal(spoken.length,2);
assert.ok(cancelled>=2);guide.setEnabled(false);assert.equal(guide.speak(lesson),false);
const unavailable=createAcademyVoice({},()=>{});assert.equal(unavailable.setEnabled(true),false);
const remoteOnly=createAcademyVoice({...root,speechSynthesis:{...root.speechSynthesis,getVoices:()=>[{lang:'en-US',localService:false}]}},()=>{});remoteOnly.setEnabled(true);assert.equal(remoteOnly.speak(lesson),false);
const messages=[];const bridge={postMessage:m=>messages.push(JSON.parse(m))};const android=createAcademyVoice({NocturnalsAcademyVoice:bridge},()=>{});android.setEnabled(true);assert.ok(android.speak(lesson));assert.equal(messages.at(-1).type,'speak');android.stop();assert.equal(messages.at(-1).type,'stop');
console.log('Academy narration: local voice, replay, mute, duplicate suppression and native message fixtures passed');
