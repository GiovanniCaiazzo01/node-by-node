import { hashPassword, verifyPassword } from './password.mjs';
const password = 'a long example passphrase';
const saved = await hashPassword(password);
console.log('Record uses scrypt:', saved.startsWith('scrypt-v1$'));
console.log('Correct password accepted:', await verifyPassword(password, saved));
console.log('Wrong password rejected:', !(await verifyPassword('a different example passphrase', saved)));
// Never print a real password or stored password verifier to logs.
