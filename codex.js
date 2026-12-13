import {supported,cardPatron} from './engine.js';

export function findCards(cards,{query='',domain='',type='',status='',line=''}={}) {
  const terms=query.trim().toLowerCase().split(/\s+/);
  return cards.filter(c=>{
    if(line) return c.line===line;
    if(domain && c.domain!==domain || type && c.type!==type) return false;
    if(status && Boolean(supported(c))!==(status==='duel')) return false;
    const text=[c.id,c.name,c.domain,c.type,c.text,c.flavour,c.rarity,c.set,c.line,c.form,
      cardPatron(c)?.name,...(c.keywords||[]),...(c.elements||[])].join(' ').toLowerCase();
    return terms.every(term=>text.includes(term));
  });
}
