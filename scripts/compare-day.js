#!/usr/bin/env node
// 比對工具：判斷 inbox/<日期>/ 的老大訊息與轉貼，是否已收錄在網站（data/entries.js）
// 方法：訊息的 4 字片段有多少比例出現在既有內容（當天 ±1 天）裡 → 覆蓋率
// 用法：node scripts/compare-day.js <素材資料夾> <日期> [--min 12] [--show uncovered|all]
'use strict';

const fs = require('fs');
const path = require('path');

const COVERED = 0.5, PARTIAL = 0.25;

function norm(s) {
  return s.replace(/[\s\u3000，。、！？：；「」『』（）()【】《》…~～\-—・•·,.!?:;"'`*#🌟▶▼‼️\[\]]/g, '').toLowerCase();
}
function grams(s, n = 4) {
  const out = new Set();
  for (let i = 0; i + n <= s.length; i++) out.add(s.slice(i, i + n));
  return out;
}
function coverage(msg, hay) {
  const g = grams(norm(msg));
  if (!g.size) return 0;
  let hit = 0;
  for (const x of g) if (hay.has(x)) hit++;
  return hit / g.size;
}

function existingText(date) {
  global.window = {};
  require(path.join(__dirname, '..', 'data', 'entries.js'));
  const d0 = new Date(date + 'T00:00:00Z');
  const near = new Set([-1, 0, 1].map(k => new Date(d0.getTime() + k * 864e5).toISOString().slice(0, 10)));
  return window.ENTRIES.filter(e => near.has(e.date)).map(e => JSON.stringify(e)).join('\n')
    .replace(/\\n/g, '\n');
}

// 讀切檔輸出：[時間] 內容（多行）
function readMsgs(file, relay) {
  if (!fs.existsSync(file)) return [];
  const txt = fs.readFileSync(file, 'utf8').replace(/^# 當天 Live.*\n/, '');
  const re = relay ? /^\[(\d\d:\d\d)\] <([^>]*)>\n/m : /^\[(\d\d:\d\d)\] /m;
  const parts = txt.split(relay ? /\n(?=\[\d\d:\d\d\] <)/ : /\n(?=\[\d\d:\d\d\] )/);
  return parts.filter(p => re.test(p)).map(p => {
    const m = p.match(re);
    return { time: m[1], who: relay ? m[2] : '老大', text: p.slice(m[0].length).trim() };
  });
}

function main() {
  const args = process.argv.slice(2);
  const [dir, date] = args;
  if (!dir || !date) { console.log('用法：node scripts/compare-day.js <素材資料夾> <日期> [--min 12] [--show uncovered|all] [--json out.json]'); process.exit(1); }
  const opt = k => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : null; };
  const min = +(opt('min') || 12), show = opt('show') || 'uncovered';
  const hay = grams(norm(existingText(date)));
  const rows = [];
  for (const [file, relay] of [['老大.txt', false], ['轉貼候選.txt', true]]) {
    for (const m of readMsgs(path.join(dir, date, file), relay)) {
      if (norm(m.text).length < min) continue;
      const c = hay.size ? coverage(m.text, hay) : 0;
      rows.push({ ...m, src: relay ? '轉貼' : '老大', cov: +c.toFixed(2),
        status: c >= COVERED ? '已收錄' : c >= PARTIAL ? '部分' : '未收錄' });
    }
  }
  const cnt = s => rows.filter(r => r.status === s).length;
  console.log(`■ ${date}  既有內容${hay.size ? '' : '：無'}｜共 ${rows.length} 則（≥${min} 字）：已收錄 ${cnt('已收錄')}、部分 ${cnt('部分')}、未收錄 ${cnt('未收錄')}`);
  for (const r of rows) {
    if (show === 'uncovered' && r.status === '已收錄') continue;
    console.log(`[${r.time}] ${r.src}${r.src === '轉貼' ? '<' + r.who + '>' : ''} ${r.status} ${r.cov}｜${r.text.replace(/\n/g, ' ⏎ ')}`);
  }
  if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify(rows, null, 1));
}
main();
