#!/usr/bin/env node
// LINE 補登審核頁產生器：讀 <工作資料夾>/preview/*.json、reports/*.md、doubts.json（或 --final 時讀 resolved.json），輸出 <工作資料夾>/review/index.html
// 用法：node scripts/line-review.js <工作資料夾> [--final] [--from YYYY-MM-DD --to YYYY-MM-DD] [--key 名稱]
// 有 --from/--to 時只收該範圍的日期與待確認事項（date 空白的事項算在範圍內），輸出到 review/<from>_<to>/index.html
// 「網站新日期」以 git HEAD 版的 data/entries.js 判斷（合併前後都準）
'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const W = process.argv[2] && path.resolve(process.argv[2]);
if (!W || !fs.existsSync(path.join(W, 'preview'))) { console.log('用法：node scripts/line-review.js <工作資料夾> [--final]'); process.exit(1); }
const FINAL = process.argv.includes('--final');
const opt = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : null; };
const FROM = opt('from'), TO = opt('to');
const inRange = d => (!FROM || d >= FROM) && (!TO || d <= TO);

const days = {};
const day = d => (days[d] ||= { date: d, items: [], reports: [], title: '' });
for (const f of fs.readdirSync(path.join(W, 'preview')).filter(f => f.endsWith('.json')).sort()) {
  const j = JSON.parse(fs.readFileSync(path.join(W, 'preview', f), 'utf8'));
  const src = (f.split('__from-')[1] || j.date).replace('.json', '');
  const d = day(j.date);
  if (j.title) d.title = j.title;
  for (const [k, label] of [['group', '群組'], ['live', '直播'], ['review', '複習']])
    for (const it of j[k] || []) d.items.push({ kind: label, src, ...it });
}
if (fs.existsSync(path.join(W, 'reports')))
  for (const f of fs.readdirSync(path.join(W, 'reports')).filter(f => f.endsWith('.md')).sort())
    day(f.replace('.md', '')).reports.push(fs.readFileSync(path.join(W, 'reports', f), 'utf8').replace(/^#.*\n/, '').trim());
const pick = FINAL ? 'resolved.json' : 'doubts.json';
const doubts = (fs.existsSync(path.join(W, pick)) ? JSON.parse(fs.readFileSync(path.join(W, pick), 'utf8')) : [])
  .filter(x => x.date ? inRange(x.date) : (!FROM || path.basename(W).startsWith(FROM)));  // 未標日期的事項只放在該工作資料夾的主月份頁

const src = execSync('git show HEAD:data/entries.js', { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
const ctx = { window: {} };
new Function('window', src)(ctx.window);
const existing = new Set(ctx.window.ENTRIES.map(e => e.date));

const list = Object.values(days).filter(d => inRange(d.date)).sort((a, b) => a.date.localeCompare(b.date))
  .map(d => ({ ...d, isNew: !existing.has(d.date) && d.items.length > 0 }));
const ymd = s => s.replace(/-/g, '/');
// 標題日期含年份
const r0 = FROM || (list[0] || {}).date, r1 = TO || (list[list.length - 1] || {}).date;
const range = r0 ? `${ymd(r0)}–${ymd(r1)}` : '';
const data = { final: FINAL, batch: opt('key') || path.basename(W), range, days: list, doubts,
  built: new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' }) };
const tpl = fs.readFileSync(path.join(ROOT, '.claude/skills/line-backfill/review-template.html'), 'utf8');
const OUT = FROM || TO ? path.join(W, 'review', `${FROM || ''}_${TO || ''}`) : path.join(W, 'review');
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'index.html'),
  tpl.replace('/*DATA*/null', JSON.stringify(data).replace(/</g, '\\u003c')));
console.log(`✔ ${path.join(OUT, 'index.html')}：${list.length} 天、${list.reduce((s, d) => s + d.items.length, 0)} 則、${FINAL ? '已處理' : '待確認'} ${doubts.length} 項`);
