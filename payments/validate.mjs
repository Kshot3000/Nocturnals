// Validate a Cardano mainnet Shelley payment address (Bech32 checksum, network and type).
const alphabet='qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const generators=[0x3b6a57b2,0x26508e6d,0x1ea119fa,0x3d4233dd,0x2a1462b3];
export function isMainnetPaymentAddress(s){
 if(typeof s!=='string'||!s.startsWith('addr1')||s!==s.toLowerCase())return false;
 const hrp='addr',values=[...s.slice(5)].map(c=>alphabet.indexOf(c));if(values.length<7||values.includes(-1))return false;
 let chk=1;for(const v of [...hrp].map(c=>c.charCodeAt(0)>>5).concat([0],[...hrp].map(c=>c.charCodeAt(0)&31),values)){const top=chk>>>25;chk=((chk&0x1ffffff)<<5)^v;for(let i=0;i<5;i++)if((top>>>i)&1)chk^=generators[i];}
 if(chk!==1)return false;
 let acc=0,bits=0;const bytes=[];for(const v of values.slice(0,-6)){acc=(acc<<5)|v;bits+=5;if(bits>=8){bits-=8;bytes.push((acc>>>bits)&255);}}
 if(bits>=5||(acc&((1<<bits)-1))!==0)return false;
 const type=bytes[0]>>>4,network=bytes[0]&15;
 return network===1&&((type<=3&&bytes.length===57)||((type===6||type===7)&&bytes.length===29));
}
// Midnight mainnet unshielded payment address: Bech32m, exactly 32 payload bytes.
export function isMidnightMainnetPaymentAddress(s){
 const hrp='mn_addr';if(typeof s!=='string'||s!==s.toLowerCase()||!s.startsWith(hrp+'1'))return false;
 const values=[...s.slice(hrp.length+1)].map(c=>alphabet.indexOf(c));if(values.length!==58||values.includes(-1))return false;
 let chk=1;for(const v of [...hrp].map(c=>c.charCodeAt(0)>>5).concat([0],[...hrp].map(c=>c.charCodeAt(0)&31),values)){const top=chk>>>25;chk=((chk&0x1ffffff)<<5)^v;for(let i=0;i<5;i++)if((top>>>i)&1)chk^=generators[i];}
 return (chk>>>0)===0x2bc830a3 && (values[51]&15)===0;
}
export const USDCX_CARDANO='1f3aec8bfe7ea4fe14c5f121e2a92e301afe414147860d557cac7e345553444378';
export function revenueConfig(config){
 if(config.network!=='mainnet'||!isMainnetPaymentAddress(config.revenueAddress))throw Error('Invalid revenue address');
 // USDCx: Circle xReserve on Cardano. Policy + asset name "USDCx" verified to
 // hash to Circle's published fingerprint asset1e7eewpjw8ua3f2gpfx7y34ww9vjl63hayn80kl.
 if(config.currencies?.ADA?.assetId!=='lovelace'||config.currencies?.NIGHT?.assetId!=='0691b2fecca1ac4f53cb6dfb00b7013e561d1f34403b957cbb5af1fa4e49474854'||config.currencies?.USDCx?.assetId!==USDCX_CARDANO||Object.keys(config.currencies).length!==3)throw Error('Only ADA, authentic Cardano NIGHT and authentic USDCx are accepted');
 if(config.midnight?.network!=='mainnet'||config.midnight?.currency!=='NIGHT'||config.midnight?.checkoutEnabled!==false)throw Error('Midnight checkout is not verified');
 if(!isMidnightMainnetPaymentAddress(config.midnight.revenueAddress))throw Error('Invalid Midnight mainnet treasury address');
 // Packs and NFTs are DUSK-only (Kyle, 17 Dec 2026): no ADA, NIGHT or USDCx pack price may exist.
 if(JSON.stringify(config).includes('packPriceAtomic')||config.packs?.currency!=='DUSK'||config.nfts?.currency!=='DUSK')throw Error('Packs and NFTs are bought only with DUSK');
 // Marketplace trade fee is DUSK on Midnight (Kyle, 17 Dec 2026, issue #62); rate unset, marketplace disabled.
 const m=config.marketplace;if(m?.enabled!==false||m?.feeCurrency!=='DUSK'||m?.feeChain!=='midnight'||!(m?.tradeFeeBps===null||(Number.isInteger(m?.tradeFeeBps)&&m.tradeFeeBps>0&&m.tradeFeeBps<=1000)))throw Error('Marketplace stays disabled; trade fee is DUSK on Midnight, at most 10%');
 if(config.checkoutEnabled!==false)throw Error('Checkout requires independently verified fulfillment and explicit activation');
 return Object.freeze({...config});
}
