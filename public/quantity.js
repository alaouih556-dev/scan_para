// The entered target is relative to the quantity displayed when the editor opened.
// Preserve counting operations committed by other agents during the edit.
export function quantityDelta(initial,raw){
 const before=Number(initial),value=String(raw).trim();
 if(!/^\d+$/.test(value))throw Error('Saisissez un nombre entier positif ou zéro.');
 const target=Number(value);
 if(!Number.isSafeInteger(before)||before<0||!Number.isSafeInteger(target)||target>999999)throw Error('Quantité invalide (0 à 999 999).');
 const delta=target-before;
 if(Math.abs(delta)>999999)throw Error('Variation trop importante.');
 return delta;
}
