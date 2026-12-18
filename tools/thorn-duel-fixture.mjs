import assert from 'node:assert/strict';
import {starter} from '../engine.js';
import {encodeDeck} from '../deck-code.js';

// Change only randomness; deck rules, presentation and turn resolution still
// run through the shipping hotseat controls.
export function seedThornDuel(){
  Math.random=()=>0;
  const animate=Element.prototype.animate;
  window.brambleWipes=[];
  Element.prototype.animate=function(frames,options){
    if(this.matches('.feel-ascend-old')){
      const art=this.querySelector('.card-atlas-tile');
      window.brambleWipes.push(art?.style.backgroundPosition);
    }
    return animate.call(this,frames,options);
  };
}

export async function playThornDuel(page,cards){
  await page.locator('#mode').selectOption('hotseat');
  const ids=starter(cards,'Bloodmoon').map(c=>c.id);
  ids[0]='WH-019';
  ids[ids.length-1]='WH-020';
  await page.locator('#deckCode').fill(encodeDeck(cards,'Bloodmoon',ids));
  await page.locator('#deckImport').click();
  await page.locator('#deckApply').click();
  await page.locator('#startBtn').click();
  const portraits=await page.locator('#table .stage-god-art').evaluateAll(nodes=>nodes.map(el=>{
    const css=getComputedStyle(el),box=el.getBoundingClientRect();
    return {opacity:css.opacity,mask:css.maskImage,width:box.width};
  }));
  assert.equal(portraits.length,2);
  assert.ok(portraits.every(p=>p.opacity==='1'&&p.mask==='none'&&p.width>=56),'both gods must remain readable');
  assert.equal(await page.locator('#playerRail [data-hud=health]').textContent(),'30');
  assert.equal(await page.locator('#enemyRail [data-hud=health]').textContent(),'30');

  const moon=page.locator('#moonLabel');
  assert.equal(await moon.textContent(),'1/1');
  await page.locator('#hand').getByRole('button',{name:/^Thistlefang · Bloodmoon/}).click();
  await page.getByRole('button',{name:/^Place Thistlefang in slot 1/}).click();
  assert.equal(await moon.textContent(),'0/1');

  const slot=page.locator('#playerLine .slot.filled');
  const assertCard=async(name,health)=>{
    const face=slot.locator('.nc-unit');
    await face.waitFor();
    assert.equal(await face.locator('.nc-uname').textContent(),name);
    assert.equal(await face.locator('.nc-atk .nc-val').textContent(),'2');
    assert.equal(await face.locator('.nc-hp .nc-val').textContent(),health);
    assert.equal(await face.locator('.nc-uname').isVisible(),true);
    const frame=await face.evaluate(el=>{
      const box=el.getBoundingClientRect();
      return {ratio:box.width/box.height,corner:parseFloat(getComputedStyle(el).borderTopLeftRadius),rim:getComputedStyle(el.querySelector('.nc-rim')).display};
    });
    assert.equal(frame.corner,6);
    assert.notEqual(frame.rim,'none');
    assert.ok(frame.ratio>.70&&frame.ratio<.82,'played unit must keep its miniature card frame');
  };
  await assertCard('Thistlefang','1');
  const before=await slot.getAttribute('data-unit');
  await page.locator('#endTurnBtn').click();
  await page.locator('#endTurnBtn').click();
  await page.locator('#hand').getByRole('button',{name:/^Briartooth Stalker · Bloodmoon/}).click();
  const ascend=page.getByRole('button',{name:/^Ascend slot 1/});
  const cost=Number((await ascend.textContent()).match(/(\d+)\s*☾/)?.[1]);
  const beforeMoon=Number((await moon.textContent()).split('/')[0]);
  assert.ok(Number.isInteger(cost)&&cost>0);
  await ascend.click();
  assert.equal(Number((await moon.textContent()).split('/')[0]),beforeMoon-cost);
  await assertCard('Briartooth Stalker','2');
  assert.equal(await slot.getAttribute('data-unit'),before);
  await page.waitForFunction(()=>window.brambleWipes.length>0);
  assert.deepEqual(await page.evaluate(()=>window.brambleWipes),['0% 66.6667%']);
  assert.deepEqual(await slot.locator('.nc-art:not(.feel-ascend-old) .card-atlas-tile').evaluate(el=>
    [el.style.backgroundImage.includes('witching-hour-02.webp'),el.style.backgroundPosition]),[true,'50% 66.6667%']);
  await slot.locator('.feel-ascend-old').waitFor({state:'detached'});
}
