// Corrections vérifiées sur des fiches publiques portant le code exact.
// Ce petit registre n'est pas une base exhaustive.
export const known = {
  '3606000537699':{name:'CeraVe Nettoyant Hydratant — 355 ml (12 fl oz)',brand:'CeraVe',source:'Target / BarcodeSpider',url:'https://www.target.com/p/-/A-13977968'},
  '3606000537361':{name:'CeraVe Crème Hydratante avec pompe — 539 g (19 oz)',brand:'CeraVe',source:'Precios HN / eBay',url:'https://www.ebay.com/p/14036349729'},
  '6118000180913':{name:'CEDOL 400 mg/20 mg — 20 comprimés',brand:'Synthemedic',source:'Guide médicaments remboursables Maroc',url:'https://mamt.ma/biblio/Med.pdf#page=47',review:true},
  '1210000900005':{name:'Pure Encapsulations Vitamine C — 90 gélules',brand:'Pure Encapsulations',source:'VIDAL / Easypara',url:'https://www.vidal.fr/parapharmacie/pure-encapsulations-vitamine-c-gel-266329.html'},
  '3455540004532':{name:'Santarome Sublimes Cheveux Anti-Chute — 30 comprimés',brand:'Santarome Bio',source:'VIDAL / Parapharma Maroc',url:'https://www.vidal.fr/parapharmacie/santarome-keractifs-anti-chute-cp-247829.html'}
};
export const demoCodes=new Set(['123456789012','0123456789012','1234567890128','0000000000000','00000000','000000000000']);
export function validGTIN(code){
 if(!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(code))return false;
 const nums=[...code].map(Number),check=nums.pop();
 return (10-nums.reverse().reduce((sum,n,i)=>sum+n*(i%2===0?3:1),0)%10)%10===check
}
