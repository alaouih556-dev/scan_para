// Simple staff usernames map to internal, non-deliverable email aliases.
// Existing real email accounts remain supported.
export function loginIdentity(value){
 const raw=String(value||'').trim().toLowerCase();
 if(raw.includes('@'))return raw;
 if(!/^[a-z0-9][a-z0-9._-]{0,62}$/.test(raw))throw Error('Identifiant invalide. Utilisez lettres, chiffres, points, tirets ou underscores.');
 return raw+'@paramazar.example';
}
