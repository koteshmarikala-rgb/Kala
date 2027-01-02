// Packs the preview into one HTML page: the app in a browser, with sample people. Phones use the real builds instead.
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = 'dist-demo';
rmSync(out, { recursive: true, force: true });
execSync(`npx expo export --platform web --output-dir ${out}/site`, { stdio: 'inherit', env: { ...process.env, EXPO_NO_TELEMETRY: '1' } });
const files = readdirSync(`${out}/site`, { recursive: true }).map(String);
const js = files.filter((f) => f.endsWith('.js'));
if (js.length !== 1) throw new Error(`Expected one script, found ${js.length}.`);
const code = readFileSync(join(out, 'site', js[0]), 'utf8').replaceAll('</script', '<\\/script');
// A page on its own can't fetch the typeface, so it's written into the page.
const fonts = files.filter((f) => f.endsWith('.ttf')).map((f) => `@font-face{font-family:${/(?:Manrope|TiroTelugu)_\d+[A-Za-z]+/.exec(f)[0]};src:url(data:font/ttf;base64,${readFileSync(join(out, 'site', f)).toString('base64')})}`).join('');
// Sample photos and clips, and who made them.
const data = (f) => `data:${{ jpg: 'image/jpeg', mp4: 'video/mp4', webm: 'video/webm' }[f.split('.').at(-1)]};base64,${readFileSync(join('preview', f)).toString('base64')}`;
const photos = Object.fromEntries(readdirSync('preview').filter((f) => /\.(jpg|mp4|webm)$/.test(f)).map((f) => [f.replace('.jpg', ''), data(f)]));
const credits = [...readFileSync('preview/CREDITS.md', 'utf8').matchAll(/^- \S+: (.+), (https:\S+)$/gm)].map(([, words, url]) => [words, url]);
if (credits.length < readdirSync('preview').filter((f) => f.endsWith('.jpg')).length) throw new Error('Every photo and clip needs a credit.');
writeFileSync(join(out, 'index.html'), `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>KALA app preview</title><meta name="claude:search" content="A preview of the KALA phone app that people can tap through, with sample people and sample art. Walks through a first visit and a second one, as someone who makes things and as someone who looks. Nothing in it is sent or saved.">
<style>${fonts}html{height:100%;background:#2a2444}body{height:100%;margin:0;overflow:hidden;transform:translateZ(0)}#root{display:flex;height:100%}input,textarea{outline:none}@media(min-width:600px){html{display:grid;place-items:center}body{width:400px;height:min(860px,96vh);border-radius:36px;box-shadow:0 20px 60px rgba(32,32,31,.3)}}</style></head>
<body><div id="root"></div><script>window.KALA_PHOTOS=${JSON.stringify(photos)};window.KALA_CREDITS=${JSON.stringify(credits).replaceAll('<', '\\u003c')}</script><script>${code}</script></body></html>`);
console.log(`${out}/index.html`);
