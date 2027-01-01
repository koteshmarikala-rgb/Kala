// Known holes in the packages KALA uses, from the npm registry. A serious one in anything the website uses fails the check.
import { spawnSync } from 'node:child_process';

const out = spawnSync('pnpm', ['audit', '--prod', '--audit-level', 'high', '--json'], { encoding: 'utf8', maxBuffer: 1e8 }).stdout;
const { advisories } = JSON.parse(out);
if (!advisories) throw new Error('The registry gave no answer: ' + out.slice(0, 300));
let bad = 0;
for (const a of Object.values(advisories)) {
  const paths = a.findings.flatMap((f) => f.paths), web = paths.filter((p) => !p.startsWith('apps__mobile'));
  if (!['high', 'critical'].includes(a.severity)) continue;
  console.log(`${web.length ? 'WEBSITE' : 'phone app'} ${a.severity}: ${a.module_name} ${a.vulnerable_versions}, ${a.title} (${(web[0] ?? paths[0])})`);
  if (web.length) bad++;
}
process.exit(bad ? 1 : 0);
