#!/usr/bin/env node
// Counts the lines of code of every project shown on the page and writes lines.json.
//
//   node tools/count-lines.mjs            count and write lines.json
//   node tools/count-lines.mjs --survey   also print, per project, the languages and the largest files
//
// What is counted: for each repository's default branch as it is on GitHub, the files git tracks
// that are source code (by extension, see LANGUAGES), minus vendored, minified and generated files.
// In those, every line that is neither blank nor only a comment.
//
// A project can adjust this in projects.json:
//   "lines": { "exclude": ["paintings/*/index.html"], "include": { "paintings/*/score.txt": "Score" } }
// "exclude" leaves files out (here: pages a build script generates). "include" counts files the rules
// would miss, under the language name given (here: hand-written scores); in those, every non-blank
// line counts. In the patterns, * stands for anything inside one folder name and ** for anything at all.
//
// Needs git and Node 20+. No dependencies. A GITHUB_TOKEN in the environment is used if present.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const survey = process.argv.includes('--survey');
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'projects.json'), 'utf8'));
const owner = cfg.owner;

// extension -> [language, comment style]
const C = 'c', HASH = 'hash', HTML = 'html';
const LANGUAGES = {
  ts: ['TypeScript', C], tsx: ['TypeScript', C], mts: ['TypeScript', C],
  js: ['JavaScript', C], mjs: ['JavaScript', C], cjs: ['JavaScript', C], jsx: ['JavaScript', C],
  html: ['HTML', HTML], htm: ['HTML', HTML],
  css: ['CSS', C], scss: ['CSS', C],
  glsl: ['GLSL', C], vert: ['GLSL', C], frag: ['GLSL', C], wgsl: ['WGSL', C],
  py: ['Python', HASH], rs: ['Rust', C], go: ['Go', C],
  c: ['C', C], h: ['C', C], cpp: ['C++', C], hpp: ['C++', C], cc: ['C++', C],
  java: ['Java', C], kt: ['Kotlin', C], swift: ['Swift', C], cs: ['C#', C],
  sh: ['Shell', HASH], bash: ['Shell', HASH], ps1: ['PowerShell', HASH],
  bat: ['Batch', 'bat'], cmd: ['Batch', 'bat'],
};

const SKIP_PATH = /(^|\/)(node_modules|vendor|vendors|third_party|third-party|dist|build|out|coverage|\.cache|\.git|\.github|\.claude)\//;
const SKIP_NAME = /(\.min\.[a-z]+$)|(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$|\.d\.ts$/;
const LONG_LINE = 1000;     // a longer line is data, not code; it is not counted
const DENSE_FILE = 200;     // mean characters per counted line above which a file is taken as minified or generated

async function listRepos() {
  const names = new Map(Object.keys(cfg.projects || {}).map(n => [n.toLowerCase(), n]));
  try {
    const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'count-lines' };
    if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    for (let page = 1; page <= 5; page++) {
      const r = await fetch(`https://api.github.com/users/${owner}/repos?per_page=100&page=${page}`, { headers });
      if (!r.ok) throw new Error('GitHub API ' + r.status);
      const batch = await r.json();
      for (const x of batch) {
        const key = x.name.toLowerCase();
        if (names.has(key)) names.set(key, x.name);            // the repository's own spelling
        else if (x.has_pages && key !== `${owner}.github.io`.toLowerCase()) names.set(key, x.name);
      }
      if (batch.length < 100) break;
    }
  } catch (e) {
    console.warn(`could not list repositories (${e.message}); counting the ones in projects.json only`);
  }
  const hidden = new Set((cfg.hide || []).map(s => s.toLowerCase()));
  return [...names].filter(([k]) => !hidden.has(k) && !(cfg.projects?.[names.get(k)]?.hidden)).map(([, n]) => n);
}

function countFile(text, style) {
  let code = 0, chars = 0, inBlock = false;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line.length > LONG_LINE) continue;
    if (style === C || style === HTML) {
      const open = style === C ? '/*' : '<!--', close = style === C ? '*/' : '-->';
      if (inBlock) { if (line.includes(close)) inBlock = false; continue; }
      if (line.startsWith(open)) { if (!line.includes(close, open.length)) inBlock = true; continue; }
      if (style === C && line.startsWith('//')) continue;
    } else if (style === HASH) {
      if (line.startsWith('#')) continue;
    } else if (style === 'bat') {
      if (/^(rem\b|::)/i.test(line)) continue;
    }
    code++; chars += line.length;
  }
  return { code, mean: code ? chars / code : 0 };
}

function glob(pattern) {
  const re = pattern.replace(/[.+^${}()|[\]\\?]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*');
  return new RegExp('^' + re + '$');
}

function countRepo(dir, opts = {}) {
  const exclude = (opts.exclude || []).map(glob);
  const include = Object.entries(opts.include || {}).map(([p, name]) => [glob(p), name]);
  const files = execFileSync('git', ['-C', dir, 'ls-files', '-z'], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\0').filter(Boolean);
  const languages = {}, counted = [], skipped = [];
  for (const f of files) {
    const forced = include.find(([re]) => re.test(f));
    const ext = (f.match(/\.([A-Za-z0-9]+)$/) || [])[1]?.toLowerCase();
    const lang = forced ? [forced[1], 'none'] : LANGUAGES[ext];
    if (!lang) continue;
    if (exclude.some(re => re.test(f))) { skipped.push([f, 'excluded in projects.json']); continue; }
    if (!forced && (SKIP_PATH.test(f) || SKIP_NAME.test(f))) { skipped.push([f, 'vendored or built']); continue; }
    const buf = fs.readFileSync(path.join(dir, f));
    if (buf.includes(0)) continue;
    const { code, mean } = countFile(buf.toString('utf8'), lang[1]);
    if (!forced && mean > DENSE_FILE) { skipped.push([f, `dense (${Math.round(mean)} chars a line)`]); continue; }
    if (!code) continue;
    languages[lang[0]] = (languages[lang[0]] || 0) + code;
    counted.push([f, code]);
  }
  const lines = counted.reduce((s, [, n]) => s + n, 0);
  return { lines, files: counted.length, languages, counted, skipped };
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'count-lines-'));
const out = {};
try {
  for (const name of await listRepos()) {
    const dir = path.join(tmp, name);
    try {
      execFileSync('git', ['clone', '--quiet', '--depth', '1', `https://github.com/${owner}/${name}.git`, dir], { stdio: ['ignore', 'ignore', 'pipe'] });
    } catch (e) {
      console.warn(`${name}: could not clone, left out (${String(e.stderr || e.message).trim().split('\n').pop()})`);
      continue;
    }
    const r = countRepo(dir, cfg.projects?.[name]?.lines);
    const languages = Object.fromEntries(Object.entries(r.languages).sort((a, b) => b[1] - a[1]));
    out[name] = { lines: r.lines, files: r.files, languages };
    console.log(`${name.padEnd(28)} ${String(r.lines).padStart(8)} lines in ${r.files} files`);
    if (survey) {
      console.log('   ' + Object.entries(languages).map(([l, n]) => `${l} ${n}`).join(' · '));
      for (const [f, n] of r.counted.sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(`   ${String(n).padStart(7)}  ${f}`);
      for (const [f, why] of r.skipped.slice(0, 14)) console.log(`      skipped  ${f}  (${why})`);
      if (r.skipped.length > 14) console.log(`      ... and ${r.skipped.length - 14} more skipped`);
    }
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
}

if (!Object.keys(out).length) { console.error('nothing counted; lines.json left as it was'); process.exit(1); }
const total = Object.values(out).reduce((s, p) => s + p.lines, 0);
const file = path.join(root, 'lines.json');
const body = { counted: 'lines that are neither blank nor only a comment, in tracked source files; vendored, minified and generated files left out', total, projects: out };
// the date only changes when a number does, so a scheduled run that finds nothing new changes nothing
let previous = null;
try { previous = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
const same = previous && JSON.stringify({ ...previous, updated: undefined }) === JSON.stringify({ ...body, updated: undefined });
const result = { updated: same ? previous.updated : new Date().toISOString().slice(0, 10), ...body };
fs.writeFileSync(file, JSON.stringify(result, null, 2) + '\n');
console.log(`${'total'.padEnd(28)} ${String(total).padStart(8)} lines${same ? ' (no change)' : ''}`);
