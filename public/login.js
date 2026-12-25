export function loginIdentity(value){
 const raw=String(value||'').trim().toLowerCase();
 if(!/^[a-z0-9][a-z0-9._-]{0,62}$/.test(raw))throw Error('Identifiant invalide. Utilisez lettres, chiffres, points, tirets ou underscores.');
 return raw;
}
