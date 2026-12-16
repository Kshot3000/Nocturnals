import {walletOptions,connectWallet,readInventory} from './wallets.mjs';
import {revenueConfig} from '../payments/validate.mjs';
const $=id=>document.getElementById(id);
const sections=['cardano','midnight'].map(chain=>{
 const picker=$(chain+'Picker'),connect=$(chain+'Connect'),refresh=$(chain+'Refresh'),disconnect=$(chain+'Disconnect'),status=$(chain+'Status');
 let options=[],session=null,busy=false;
 function render(){
  picker.disabled=busy||!!session||!options.length;
  connect.disabled=busy||!!session||!options.length;
  refresh.disabled=busy||!session;disconnect.disabled=busy||!session;
 }
 function discover(){
  if(busy||session)return;
  options=walletOptions().filter(w=>w.chain===chain);picker.replaceChildren();
  for(const [i,w] of options.entries()){const o=document.createElement('option');o.value=String(i);o.textContent=w.lace?'Lace Wallet':w.name;picker.append(o);}
  status.textContent=options.length?'Ready to connect.':'No compatible wallet detected. Open the game in a wallet-enabled browser, then scan again.';
  render();
 }
 async function collection(){
  const registry=await fetch('./ownership/registry.json').then(r=>{if(!r.ok)throw Error('Registry unavailable');return r.json();});
  const owned=await readInventory(session,registry);
  status.textContent='Connected to '+session.name+' · '+session.network+' test network. '+(registry.assets.some(a=>a.chain===chain&&a.network===session.network)?owned.length+' recognized test-network collectibles (local view).':'No Nocturnals test-network collectibles registered yet.');
 }
 async function run(action){
  if(busy)return;busy=true;render();
  try{await action();}catch(e){session=null;status.textContent='Connection or collection read failed. Reconnect and check the wallet test-network settings (Preprod/Preview).';}finally{busy=false;render();}
 }
 connect.onclick=()=>run(async()=>{const w=options[Number(picker.value)];if(!w)return;status.textContent='Approve the connection in your wallet…';session=await connectWallet(w);await collection();});
 refresh.onclick=()=>run(collection);
 disconnect.onclick=()=>{session=null;status.textContent='Connection forgotten in Nocturnals. Revoke site access in Lace settings if desired.';render();};
 render();return {discover};
});
function discover(){for(const s of sections)s.discover();}
$('walletScan').onclick=discover;discover();
// Browser extensions may inject after the module is evaluated.
window.addEventListener('load',()=>discover(),{once:true});
try{const config=revenueConfig(await fetch('./payments/config.json').then(r=>r.json()));$('revenueAddress').textContent=config.revenueAddress;$('midnightRevenueAddress').textContent=config.midnight.revenueAddress;}catch{$('revenueAddress').textContent='Revenue configuration unavailable';$('midnightRevenueAddress').textContent='Revenue configuration unavailable';}
