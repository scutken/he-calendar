import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const calRoot = path.resolve(__dirname, '..');
const sourceRoot = path.resolve(calRoot, '..', 'he-theme');
const targetRoot = path.join(calRoot, 'vendor', 'he-theme');

if (!fs.existsSync(sourceRoot)) {
  console.error(`[he-calendar] Source @heshe/theme not found at ${sourceRoot}`);
  process.exit(1);
}

fs.rmSync(targetRoot, { recursive: true, force: true });
fs.mkdirSync(targetRoot, { recursive: true });

fs.copyFileSync(path.join(sourceRoot, 'package.json'), path.join(targetRoot, 'package.json'));
fs.cpSync(path.join(sourceRoot, 'src'), path.join(targetRoot, 'src'), { recursive: true });
fs.cpSync(path.join(sourceRoot, 'dist'), path.join(targetRoot, 'dist'), { recursive: true });
fs.cpSync(path.join(sourceRoot, 'types'), path.join(targetRoot, 'types'), { recursive: true });

console.log('[he-calendar] Synced @heshe/theme into vendor/he-theme');
