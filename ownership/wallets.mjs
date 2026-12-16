// Local, read-only wallet inventory. Test networks only — no mainnet, no signing, no transactions.
// This is not a server-side ownership proof. Kyle gate 2026-12-15 (issue #13): Cardano Preprod/Preview,
// Midnight Preview. CIP-142 names the exact Cardano test network when the wallet exposes it.
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
export function decodeCardanoBalance(input){
 if(typeof input!=='string'||input.length%2||input.length>2000000||!/^[0-9a-f]+$/i.test(input))throw Error('Invalid CBOR value');
 const data=Uint8Array.from(input.match(/../g),s=>parseInt(s,16));let i=0;
 function read(){if(i>=data.length)throw Error('Truncated CBOR');return data[i++];}
 function head(){const b=read(),type=b>>5,a=b&31;let n=BigInt(a);if(a>=24){if(a>27)throw Error('Unsupported CBOR length');n=0n;for(let j=0;j<2**(a-24);j++)n=(n<<8n)|BigInt(read());}return [type,n];}
 function expect(type){const [t,n]=head();if(t!==type)throw Error('Unexpected CBOR type');return n;}
 function bytes(n){const len=Number(expect(2));if(len>n||i+len>data.length)throw Error('Invalid asset bytes');const v=data.slice(i,i+len);i+=len;return v;}
 const [type,n]=head(),out=new Map();
 if(type===0){if(i!==data.length)throw Error('Trailing CBOR');return out;}
 if(type!==4||n!==2n)throw Error('Unsupported Cardano value');expect(0);
 const policies=expect(5);if(policies>10000n)throw Error('Too many policies');
 for(let p=0n;p<policies;p++){const policy=bytes(28);if(policy.length!==28)throw Error('Invalid policy');const count=expect(5);if(count>10000n)throw Error('Too many assets');for(let a=0n;a<count;a++){const name=bytes(32),quantity=expect(0),key=hex(policy)+hex(name);if(out.has(key))throw Error('Duplicate asset');out.set(key,quantity);}}
 if(i!==data.length)throw Error('Trailing CBOR');return out;
}
export function walletOptions(root=globalThis){
 const options=[...Object.entries(root.cardano||{}).filter(([,w])=>typeof w?.enable==='function').map(([id,w])=>({chain:'cardano',id,name:w.name||id,lace:id.toLowerCase()==='lace',w})),...Object.entries(root.midnight||{}).filter(([,w])=>typeof w?.connect==='function'&&/^4\./.test(w.apiVersion||'')).map(([id,w])=>({chain:'midnight',id,name:w.name||id,lace:w.rdns==='io.lace.wallet',w}))];
 return options.sort((a,b)=>Number(b.lace)-Number(a.lace));
}
// CIP-142 network magic (https://cips.cardano.org/cip/CIP-0142): mainnet 764824073, Preprod 1, Preview 2.
// CIP-30 getNetworkId() alone only separates mainnet(1) from testnet(0); CIP-142 (implemented by Lace)
// names the exact test network. Wallets without it stay on the generic 'testnet' class.
export const CARDANO_MAGIC={mainnet:764824073,preprod:1,preview:2};
// Midnight DApp Connector v4 network ids. Only 'mainnet' is connector-standard; Lace and the SDK use
// 'preview'/'preprod' (docs.midnight.network). Preview is the Nocturnals target.
export const MIDNIGHT_TESTNETS=['preview','preprod'];
export const CARDANO_TESTNETS=['preprod','preview','testnet'];
// The wallet's current Cardano test network, checked on connect and on every read:
// CIP-30 must say testnet, and a CIP-142 magic, when exposed, must name Preprod or
// Preview exactly — mainnet and unknown/custom magics are refused, never guessed.
async function cardanoNetwork(api){
 if(await api.getNetworkId()!==0)throw Error('Nocturnals is test-network only. Switch your Cardano wallet to Testnet (Preprod or Preview) in its settings.');
 if(api.cip142&&typeof api.cip142.getNetworkMagic==='function'){
  let magic;try{magic=await api.cip142.getNetworkMagic();}catch(e){return 'testnet';}
  if(magic===CARDANO_MAGIC.preprod)return 'preprod';
  if(magic===CARDANO_MAGIC.preview)return 'preview';
  throw Error('Nocturnals is test-network only. Your Cardano wallet reports network magic '+magic+'; switch it to Preprod or Preview.');
 }
 return 'testnet';
}
export async function connectWallet(wallet,target){
 if(wallet.chain==='cardano'){
  let api;try{api=await wallet.w.enable({extensions:[{cip:142}]});}catch(e){api=await wallet.w.enable();}
  const network=await cardanoNetwork(api);
  if(target&&target!=='testnet'&&network!==target)throw Error('Your Cardano wallet is on '+network+'; Nocturnals targets '+target+' test networks.');
  return {chain:wallet.chain,api,name:wallet.name,network};
 }
 if(wallet.chain==='midnight'){
  const net=target||'preview';
  if(!MIDNIGHT_TESTNETS.includes(net))throw Error('Unsupported Midnight network: '+net);
  const api=await wallet.w.connect(net);
  const config=await api.getConfiguration();
  if(config.networkId!==net)throw Error('Nocturnals is test-network only. Switch your Midnight wallet to '+net+' (your wallet reports '+config.networkId+').');
  return {chain:wallet.chain,api,name:wallet.name,network:config.networkId};
 }
 throw Error('Unsupported wallet');
}
export async function readInventory(session,registry){
 const {chain,api,network}=session,results=[];
 if(chain==='cardano'){
  // Re-check the live network, not just the session label: a wallet switched
  // Preprod<->Preview since connect must reconnect, and assets match the exact
  // network only (a generic 'testnet' wallet cannot prove Preprod vs Preview,
  // so it matches testnet-tagged assets only).
  const current=await cardanoNetwork(api);
  if(current!=='testnet'&&network&&network!=='testnet'&&current!==network)throw Error('Reconnect your Cardano '+network+' wallet (it now reports '+current+')');
  const effective=current!=='testnet'?current:network||'testnet';
  if(!CARDANO_TESTNETS.includes(effective))throw Error('Nocturnals is test-network only. Reconnect your Cardano wallet on Preprod or Preview.');
  const balance=decodeCardanoBalance(await api.getBalance());
  for(const a of registry.assets)if(a.chain==='cardano'&&a.network===effective&&balance.get(a.policyId+a.assetNameHex)===1n)results.push(a);
 }else if(chain==='midnight'){
  if(!MIDNIGHT_TESTNETS.includes(network))throw Error('Nocturnals is test-network only. Reconnect your Midnight wallet on Preview.');
  const status=await api.getConnectionStatus();
  if(status.status!=='connected'||status.networkId!==network)throw Error('Reconnect your Midnight '+network+' wallet');
  const shielded=await api.getShieldedBalances(),unshielded=await api.getUnshieldedBalances();
  for(const a of registry.assets)if(a.chain==='midnight'&&a.network===network&&BigInt((a.shielded?shielded:unshielded)[a.color]??0)===1n)results.push(a);
 }else throw Error('Unsupported wallet');
 return results;
}
export async function inventory(wallet,registry,target){return readInventory(await connectWallet(wallet,target),registry);}
