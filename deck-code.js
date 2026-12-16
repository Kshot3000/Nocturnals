// Shareable deck codes for the Deck Forge.
// Format: NM1-<Domain>-<ID>x<copies>.<ID>x<copies>...-<check>
// IDs are written without the dash (FN-049 -> FN049) and sorted, so the same
// deck always yields the same code. <check> is 4 hex digits of FNV-1a over the
// body, which catches typos and truncated pastes before validation runs.
import {domains,validateDeck} from './engine.js';

const VERSION='NM1';
function checksum(text){
 let h=0x811c9dc5;
 for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}
 return (h&0xffff).toString(16).padStart(4,'0').toUpperCase();
}
const compact=id=>id.replace('-','');
const expand=token=>{const m=/^([A-Z]{2})(\d{3})$/.exec(token);return m?m[1]+'-'+m[2]:null;};

export function encodeDeck(cards,domain,ids){
 validateDeck(cards,domain,ids);
 const counts=new Map();
 for(const id of ids)counts.set(id,(counts.get(id)||0)+1);
 const entries=[...counts].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([id,n])=>compact(id)+'x'+n).join('.');
 return VERSION+'-'+domain+'-'+entries+'-'+checksum(VERSION+'-'+domain+'-'+entries.toUpperCase());
}

export function decodeDeck(cards,code){
 if(typeof code!=='string'||!code.trim())throw Error('Paste a deck code first');
 const text=code.replace(/\s+/g,'');
 // A legal 30-slot code is well under 300 characters; refuse huge pastes
 // before expanding entries, so a hostile code cannot stall the tab.
 if(text.length>512)throw Error('Deck code is too long to be a 30-slot deck');
 const parts=text.split('-');
 if(parts.length!==4||parts[0].toUpperCase()!==VERSION)throw Error('Not a Nocturnals deck code (expected NM1-...)');
 const [,domainRaw,entries,check]=parts;
 const domain=domains.find(d=>d.toLowerCase()===domainRaw.toLowerCase());
 if(!domain)throw Error('Unknown patron domain: '+domainRaw);
 const body=VERSION+'-'+domain+'-'+entries.toUpperCase();
 if(checksum(body)!==check.toUpperCase())throw Error('Deck code checksum does not match. Check for typos or a partial paste.');
 const ids=[];
 for(const entry of entries.toUpperCase().split('.')){
  const m=/^([A-Z]{2}\d{3})X([1-9]\d?)$/.exec(entry);
  const id=m&&expand(m[1]);
  if(!id)throw Error('Unreadable deck entry: '+entry);
  for(let i=0;i<Number(m[2]);i++)ids.push(id);
 }
 validateDeck(cards,domain,ids);
 return {domain,ids};
}
