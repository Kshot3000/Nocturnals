// Local, read-only wallet inventory. This is not a server-side ownership proof.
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
export async function connectWallet(wallet){
 if(wallet.chain==='cardano'){
  const api=await wallet.w.enable();
  if(await api.getNetworkId()!==1)throw Error('Switch your Cardano wallet to mainnet');
  return {chain:wallet.chain,api,name:wallet.name};
 }
 if(wallet.chain==='midnight'){
  const api=await wallet.w.connect('mainnet');
  const config=await api.getConfiguration();
  if(config.networkId!=='mainnet')throw Error('Switch your Midnight wallet to mainnet');
  return {chain:wallet.chain,api,name:wallet.name};
 }
 throw Error('Unsupported wallet');
}
export async function readInventory(session,registry){
 const {chain,api}=session,results=[];
 if(chain==='cardano'){
  if(await api.getNetworkId()!==1)throw Error('Switch your Cardano wallet to mainnet');
  const balance=decodeCardanoBalance(await api.getBalance());
  for(const a of registry.assets)if(a.chain==='cardano'&&a.network==='mainnet'&&balance.get(a.policyId+a.assetNameHex)===1n)results.push(a);
 }else if(chain==='midnight'){
  const status=await api.getConnectionStatus();
  if(status.status!=='connected'||status.networkId!=='mainnet')throw Error('Reconnect your Midnight mainnet wallet');
  const shielded=await api.getShieldedBalances(),unshielded=await api.getUnshieldedBalances();
  for(const a of registry.assets)if(a.chain==='midnight'&&a.network==='mainnet'&&BigInt((a.shielded?shielded:unshielded)[a.color]??0)===1n)results.push(a);
 }else throw Error('Unsupported wallet');
 return results;
}
export async function inventory(wallet,registry){return readInventory(await connectWallet(wallet),registry);}
