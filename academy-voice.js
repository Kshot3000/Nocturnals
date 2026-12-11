// Local instructional narration; no network speech services or wallet data.
export function createAcademyVoice(root=globalThis,onStatus=()=>{}){
 const native=root.NocturnalsAcademyVoice;
 const synth=root.speechSynthesis,Utterance=root.SpeechSynthesisUtterance;
 let enabled=false,last='',serial=0,current=null;
 const supported=!!(native?.postMessage||(synth&&Utterance));
 const report=(text)=>onStatus(text);
 if(native?.postMessage)native.onmessage=e=>{if(enabled&&typeof e.data==='string')report(e.data);};
 function stop(){serial++;last='';current=null;try{if(native?.postMessage)native.postMessage(JSON.stringify({type:'stop'}));else synth?.cancel();}catch{}}
 function setEnabled(value){enabled=!!value&&supported;if(!enabled){stop();report(supported?'Voice off · written guide remains available.':'Voice unavailable · follow the written guide.');}else report('Voice on · local narration.');return enabled;}
 function speak(lesson,{force=false}={}){
  if(!enabled||!lesson)return false;
  const text=[lesson.title,lesson.hint].filter(Boolean).join('. ').replace(/☾/g,' Moonlight ').trim().slice(0,800);
  if(!text||(!force&&text===last))return false;
  stop();last=text;const id=serial;
  if(native?.postMessage){try{native.postMessage(JSON.stringify({type:'speak',text}));report('Narrating lesson…');return true;}catch{report('Native voice unavailable · read the guide.');return false;}}
  try{
   const voices=synth.getVoices().filter(v=>v.localService===true&&/^en(?:-|$)/i.test(v.lang));
   if(!voices.length){report('No local English voice found · install a voice or read the guide.');last='';return false;}
   const u=new Utterance(text);current=u;u.voice=voices.find(v=>/^en-US$/i.test(v.lang))||voices[0];u.lang=u.voice.lang;u.rate=.92;u.pitch=.94;
   u.onstart=()=>{if(id===serial)report('Narrating lesson…');};u.onend=()=>{if(id===serial){current=null;report('Voice on · replay any time.');}};
   u.onerror=()=>{if(id===serial){current=null;last='';report('Voice unavailable · replay or read the guide.');}};
   synth.speak(u);return true;
  }catch{last='';report('Voice unavailable · follow the written guide.');return false;}
 }
 return {supported,setEnabled,speak,stop,get enabled(){return enabled;}};
}
