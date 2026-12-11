// Offline metadata generator only. No signing, submission, or network calls.
import fs from 'node:fs';
const [policyId,cardId,serial,image]=process.argv.slice(2);
if(!/^[0-9a-f]{56}$/.test(policyId||'')||!/^FN-\d{3}$/.test(cardId||'')||!/^\d{6}$/.test(serial||'')||!/^ipfs:\/\/[a-zA-Z0-9]{20,}$/.test(image||''))throw Error('Usage: node tools/cardano-metadata.mjs POLICY_ID FN-033 000001 ipfs://CID');
if(serial==='000000')throw Error('Serial zero is reserved');
const card=JSON.parse(fs.readFileSync(new URL('../data/first-night.json',import.meta.url))).cards.find(c=>c.id===cardId);if(!card)throw Error('Unknown card');
const name='NOCT-'+cardId+'-'+serial;
const chunks=(s)=>{const out=[];let part='';for(const ch of s){if(Buffer.byteLength(part+ch)>64){out.push(part);part='';}part+=ch;}if(part)out.push(part);return out.length===1?out[0]:out;};
console.log(JSON.stringify({721:{[policyId]:{[name]:{name:chunks(card.name),image:chunks(image),mediaType:'image/webp',cardId,serial,set:card.set,rarity:card.rarity,domain:card.domain,description:chunks(card.flavour)}},version:'1.0'}},null,2));
