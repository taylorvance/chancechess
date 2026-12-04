import { rmSync } from 'node:fs';
import { URL } from 'node:url';
for (const path of [
  'node_modules',
  'dist',
  'coverage',
  '.vite',
  '.eslintcache',
]) {
  rmSync(new URL(`../${path}`, import.meta.url), {
    recursive: true,
    force: true,
  });
}
