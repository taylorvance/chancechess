import console from 'node:console';
import process from 'node:process';
import { readFile, writeFile } from 'node:fs/promises';
import { URL } from 'node:url';
import {
  downloadEngine,
  readEnginePin,
  updateEngineSource,
} from './engine-assets.mjs';

const current = await readEnginePin();
const args = process.argv.slice(2);
if (args.length > 1) {
  throw new Error('Usage: npm run engine:update -- [full-commit-sha]');
}
const revision = args[0] ?? current.revision;
const sourcePath = new URL('../public/engine/SOURCE.md', import.meta.url);
const source = await readFile(sourcePath, 'utf8');
const result = await downloadEngine(revision, current);
const updatedSource = updateEngineSource(source, result.pin);
for (const [name, bytes] of Object.entries(result.files)) {
  await writeFile(new URL('../public/engine/' + name, import.meta.url), bytes);
}
await writeFile(
  new URL('./engine-pin.json', import.meta.url),
  JSON.stringify(result.pin, null, 2) + '\n',
);
await writeFile(sourcePath, updatedSource);
console.log(`Engine pinned to ${revision}.`);
if (revision !== current.revision) {
  console.log(
    'Review the source changes and update SOURCE.md due diligence, then run npm run verify and npm run smoke before committing.',
  );
}
