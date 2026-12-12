import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const privateDir = path.join(rootDir, 'private');
const keyFile = path.join(privateDir, 'encryption-key.txt');
const videosFile = path.join(privateDir, 'videos.json');
const coursesFile = path.join(privateDir, 'courses.json');
const playlistFile = path.join(privateDir, 'playlist.json');
const outFile = path.join(rootDir, 'public', 'data', 'portal-data.enc.json');

if (!fs.existsSync(privateDir)) {
  fs.mkdirSync(privateDir, { recursive: true });
}

let keyBase64 = '';
if (fs.existsSync(keyFile)) {
  keyBase64 = fs.readFileSync(keyFile, 'utf8').trim();
}
if (!keyBase64) {
  keyBase64 = crypto.randomBytes(32).toString('base64');
  fs.writeFileSync(keyFile, `${keyBase64}\n`, 'utf8');
  console.log(`Generated new encryption key: ${keyFile}`);
}

const key = Buffer.from(keyBase64, 'base64');
if (key.length !== 32) {
  throw new Error(`Invalid key length: expected 32 bytes, got ${key.length}`);
}

const videos = JSON.parse(fs.readFileSync(videosFile, 'utf8'));
const courses = JSON.parse(fs.readFileSync(coursesFile, 'utf8'));
const playlist = fs.existsSync(playlistFile)
  ? JSON.parse(fs.readFileSync(playlistFile, 'utf8'))
  : { playlistId: '', playlistUrl: '' };

const bundle = {
  videos,
  courses,
  playlistId: playlist.playlistId || '',
  playlistUrl: playlist.playlistUrl || '',
};

const plaintext = Buffer.from(JSON.stringify(bundle), 'utf8');
const iv = crypto.randomBytes(12);
const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
const authTag = cipher.getAuthTag();
// Web Crypto API expects ciphertext || authTag
const combined = Buffer.concat([encrypted, authTag]);

const payload = {
  v: 1,
  alg: 'AES-256-GCM',
  iv: iv.toString('base64'),
  data: combined.toString('base64'),
};

fs.writeFileSync(outFile, `${JSON.stringify(payload)}\n`, 'utf8');
console.log(
  `Encrypted ${videos.length} videos and ${courses.length} courses -> ${outFile}`,
);
