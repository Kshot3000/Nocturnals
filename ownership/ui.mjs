import {walletOptions,inventory} from './wallets.mjs';
import {revenueConfig} from '../payments/validate.mjs';
const $=id=>document.getElementById(id);
let options=[];
function discover(){options=walletOptions();$('walletPicker').replaceChildren();for(const [i,w] of options.entries()){const o=document.createElement('option');o.value=i;o.textContent=w.chain+' · '+w.name;$('walletPicker').append(o);}$('walletConnect').disabled=!options.length;$('walletStatus').textContent=options.length?'Choose your wallet to read your collection.':'No supported browser wallet detected. Native builds play offline; use a wallet-enabled browser for collection access.';}
$('walletScan').onclick=discover;
$('walletConnect').onclick=async()=>{const w=options[Number($('walletPicker').value)];if(!w)return;$('walletConnect').disabled=true;try{const registry=await fetch('./ownership/registry.json').then(r=>{if(!r.ok)throw Error('Registry unavailable');return r.json();});const owned=await inventory(w,registry);$('walletStatus').textContent=registry.assets.length?owned.length+' recognized collectibles in this wallet (local view).':'Wallet read succeeded. No Nocturnals mainnet assets have been registered yet.';}catch(e){$('walletStatus').textContent='Wallet read failed: '+(e?.message||'connection rejected');}finally{$('walletConnect').disabled=false;}};
discover();
try{const config=revenueConfig(await fetch('./payments/config.json').then(r=>r.json()));$('revenueAddress').textContent=config.revenueAddress;$('midnightRevenueAddress').textContent=config.midnight.revenueAddress;}catch{$('revenueAddress').textContent='Revenue configuration unavailable';$('midnightRevenueAddress').textContent='Revenue configuration unavailable';}
