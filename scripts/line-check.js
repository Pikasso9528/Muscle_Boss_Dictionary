#!/usr/bin/env node
// LINE 補登預覽檢查：JSON 可解析、quote 逐行出現在原文、沒有 summary、列出剩餘的括號註記
// 用法：node scripts/line-check.js <工作資料夾>
'use strict';
const fs = require('fs');
const path = require('path');
const W = process.argv[2] && path.resolve(process.argv[2]);
if (!W || !fs.existsSync(path.join(W, 'preview'))) { console.log('用法：node scripts/line-check.js <工作資料夾>'); process.exit(1); }
let items = 0, points = 0, bad = 0;
const titles = new Map();  // 同一天多個檔案都寫了 title：合併時後者會蓋掉前者，只能留一個
// 成員暱稱：從 inbox/line/raw/ 的匯出檔收集工作資料夾期間的發言者（去掉編號前綴），網站公開，條目裡不能出現
const names = new Set();
const rawDir = process.env.LC_RAW || path.join(__dirname, '..', 'inbox', 'line', 'raw');
const [f0, f1] = path.basename(W).split('_');
if (fs.existsSync(rawDir) && f0) {
  const { parse } = require('./import-line.js');
  for (const rf of fs.readdirSync(rawDir).filter(x => x.endsWith('.txt')))
    for (const m of parse(path.join(rawDir, rf))) if (!m.system && m.date >= f0 && (!f1 || m.date <= f1)) names.add(m.speaker.replace(/^\d+_/, ''));
}
const BOSS = /阿布|書僮|老大/;
for (const n of [...names]) if (BOSS.test(n) || (/^[\x00-\x7f]+$/.test(n) ? n.length < 4 : n.length < 2) || /^[\d_]+$/.test(n)) names.delete(n);
const ann = [];
for (const f of fs.readdirSync(path.join(W, 'preview')).filter(f => f.endsWith('.json')).sort()) {
  let j;
  try { j = JSON.parse(fs.readFileSync(path.join(W, 'preview', f), 'utf8')); }
  catch (e) { bad++; console.log('✖ JSON 無法解析', f, e.message); continue; }
  if (j.title) titles.set(j.date, [...(titles.get(j.date) || []), f]);
  const src = (f.split('__from-')[1] || '').replace('.json', '');
  const rawFile = path.join(W, 'split', src, '老大.txt');
  const raw = fs.existsSync(rawFile) ? fs.readFileSync(rawFile, 'utf8') : '';
  if (!raw) { bad++; console.log('✖ 找不到原文', rawFile); }
  for (const k of ['group', 'live', 'review']) for (const it of j[k] || []) {
    items++; points += (it.points || []).length;
    if (it.summary) { bad++; console.log('✖ 不該有 summary', f, it.title); }
    if (it.quote) for (const l of it.quote.split('\n'))
      if (l.trim() && !raw.includes(l.trim())) { bad++; console.log('✖ quote 不在原文', f, JSON.stringify(l)); }
    const text = [it.title, ...(it.points || [])].join('\n');
    for (const n of names) if (text.includes(n)) console.log('⚠ 可能含成員暱稱', f, it.title, '→', n);
    for (const p of it.points || []) { const m = p.match(/（(原文|應指|推測|判斷)[^）]*）/); if (m) ann.push(`${j.date} ${it.title}｜${m[0]}`); }
  }
}
// 網站（git HEAD）還沒有的日期，必須有一個檔案寫 title，否則 add.js 會擋下來
const dates = new Set();
for (const f of fs.readdirSync(path.join(W, 'preview')).filter(f => f.endsWith('.json'))) {
  try { dates.add(JSON.parse(fs.readFileSync(path.join(W, 'preview', f), 'utf8')).date); } catch (e) {}
}
try {
  const src = require('child_process').execSync('git show HEAD:data/entries.js', { cwd: path.join(__dirname, '..'), encoding: 'utf8', maxBuffer: 1 << 28 });
  const win = {}; new Function('window', src)(win);
  const have = new Set(win.ENTRIES.map(e => e.date));
  for (const d of [...dates].sort()) if (!have.has(d) && !titles.has(d)) { bad++; console.log('✖ 新日期沒有 title', d); }
} catch (e) { console.log('（略過新日期 title 檢查：', e.message, '）'); }
for (const [d, fs] of titles) if (fs.length > 1) console.log('⚠ 同一天有多個 title（只留一個）', d, fs.join('、'));
console.log(`條目 ${items}、要點 ${points}、錯誤 ${bad}、括號註記 ${ann.length}`);
ann.forEach(a => console.log('  ・' + a));
process.exit(bad ? 1 : 0);
