const crypto = require('crypto');
const repo = require('path').join(__dirname, '..', '..');
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
const cuenta = { type: 'service_account', project_id: 'comunicaciones-ff4ae', private_key_id: 'abc123', private_key: pem,
  client_email: 'firebase-adminsdk-x@comunicaciones-ff4ae.iam.gserviceaccount.com', client_id: '1234', auth_uri: 'https://accounts.google.com/o/oauth2/auth',
  token_uri: 'https://oauth2.googleapis.com/token', universe_domain: 'googleapis.com' };
const original = JSON.stringify(cuenta, null, 2);            // así viene el archivo que descarga Firebase
const casos = {
  'archivo tal cual (con saltos de línea y espacios)': original,
  'clave privada con saltos de línea REALES': original.replace(/\\n/g, '\n'),
  'saltos de línea de Windows (CRLF)': original.replace(/\n/g, '\r\n'),
  'clave con saltos reales + CRLF': original.replace(/\\n/g, '\n').replace(/\n/g, '\r\n'),
  'comillas curvas (Word/Notas)': original.replace(/"/g, (m, i) => (i % 2 ? '“' : '”')),
  'envuelto en comillas simples': "'" + original + "'",
  'pegado como línea NOMBRE=valor': 'FIREBASE_SERVICE_ACCOUNT=' + JSON.stringify(cuenta),
  'con BOM y espacios alrededor': '﻿  \n' + original + '\n  ',
  'JSON escapado dos veces': JSON.stringify(JSON.stringify(cuenta)),
  'en base64': Buffer.from(original).toString('base64'),
  'en una sola línea': JSON.stringify(cuenta),
  'tabulaciones en la clave': original.replace(/\\n/g, '\n\t'),
  'texto extra antes/después': 'Aquí está:\n' + original + '\nfin',
  'falta la coma final / JSON roto pero con datos': original.replace('"client_id"', '"client_id" ').replace(/,\n  "auth_uri"/, '\n  "auth_uri"'),
};
const malos = {
  'vacío': '   ',
  'solo una parte (sin clave)': original.slice(0, 120),
  'clave cortada a la mitad': original.slice(0, original.indexOf('-----END') - 300) + '-----END PRIVATE KEY-----\\n", "client_email": "a@b.com"}',
};
const verificar = () => {
  delete require.cache[require.resolve(repo + '/api/_lib/google')];
  const g = require(repo + '/api/_lib/google');
  const sa = g.leerCuentaServicio();
  const [h, c, s] = g.firmarJWT(sa, 'x').split('.');
  const ok = crypto.createVerify('RSA-SHA256').update(h + '.' + c).verify(publicKey, Buffer.from(s, 'base64url'));
  if (!ok || sa.project_id !== cuenta.project_id || sa.client_email !== cuenta.client_email) throw new Error('datos incorrectos');
};
let fallas = 0;
for (const [n, v] of Object.entries(casos)) { process.env.FIREBASE_SERVICE_ACCOUNT = v; try { verificar(); console.log('PASS ' + n); } catch (e) { fallas++; console.log('FAIL ' + n + ' -> ' + e.message); } }
for (const [n, v] of Object.entries(malos)) { process.env.FIREBASE_SERVICE_ACCOUNT = v; try { verificar(); fallas++; console.log('FAIL (debió rechazar) ' + n); } catch (e) { const fuga = /PRIVATE KEY|MII/.test(e.message); if (fuga) fallas++; console.log((fuga ? 'FAIL ' : 'PASS ') + 'rechaza "' + n + '" con mensaje claro -> ' + e.message); } }
process.exit(fallas ? 1 : 0);
