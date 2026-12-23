#!/usr/bin/env node
// LINE 匯出檔切檔工具：把一份群組聊天記錄 .txt 依日期切成 inbox/<日期>/ 素材
// 只做機械式切分（不用 AI）：老大的訊息、其他成員的轉貼候選（直播／重點整理）
// 用法：
//   node scripts/import-line.js speakers <檔案>                       列出每個暱稱的訊息數
//   node scripts/import-line.js split <檔案> --from 2026-11-18 [--to 2026-12-18] [--boss 名字,名字] [--out inbox]
//   node scripts/import-line.js verify <檔案> --from ... [--to ...] [--boss ...] [--out inbox]   重新解析並核對輸出筆數
'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULT_BOSS = ['5499阿布吧啦波波利利巴阿拉瓜巴凡'];
// 轉貼候選：其他成員的長訊息，且開頭提到老大／直播／語音（同學轉貼老大直播、語音的整理）
const RELAY_HEAD = /老大|阿布|書僮|直播|語音|逐字|重點整理|複習小學堂|教學筆記/;
const RELAY_EXCLUDE = /^邀請你一起加入/;
const RELAY_MIN_LEN = 40;   // 開頭有提到老大／語音的轉貼，40 字以上就算
const LONG_LEN = 100;       // 其他長訊息（列入「未選長訊息」讓使用者掃）
const RELAY_HEAD_LEN = 120;
const SYSTEM_SUFFIX = /(已收回訊息|加入聊天|離開聊天|結束了Live|開始了Live|強制退出社群。|已將.*)$/;

function die(msg) { console.error('✖ ' + msg); process.exit(1); }

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[++i];
    else out._.push(argv[i]);
  }
  return out;
}

// 解析：回傳 [{date, time, speaker, text, system}]
// LINE 格式：日期行「2026.12.18 星期五」；訊息行「HH:MM 暱稱 內容」；多行訊息的後續行沒有時間
function parse(file) {
  const lines = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
  const msgs = [];
  let date = null, cur = null;
  const dateRe = /^(\d{4})\.(\d{2})\.(\d{2}) 星期.$/;
  const msgRe = /^(\d{2}:\d{2}) (.*)$/;
  for (const line of lines) {
    const d = line.match(dateRe);
    if (d) { date = `${d[1]}-${d[2]}-${d[3]}`; cur = null; continue; }
    const m = date && line.match(msgRe);
    if (m) {
      const rest = m[2];
      const sp = rest.indexOf(' ');
      if (sp < 0) {
        // 沒有空白：系統訊息（收回、加入、離開、Live 結束…）
        cur = { date, time: m[1], speaker: rest.replace(SYSTEM_SUFFIX, ''), text: rest, system: true };
      } else {
        cur = { date, time: m[1], speaker: rest.slice(0, sp), text: rest.slice(sp + 1), system: false };
      }
      msgs.push(cur);
      continue;
    }
    if (cur && !cur.system) cur.text += '\n' + line;
  }
  for (const x of msgs) x.text = x.text.replace(/\n+$/, '');
  return msgs;
}

function inRange(m, a) {
  return (!a.from || m.date >= a.from) && (!a.to || m.date <= a.to);
}

function bossSet(a) { return new Set(a.boss ? a.boss.split(',') : DEFAULT_BOSS); }

function isLong(m) { return !m.system && m.text.length >= LONG_LEN; }

function isRelayCandidate(m) {
  if (m.system || m.text.length < RELAY_MIN_LEN) return false;
  const t = m.text.replace(/^"/, '');
  return !RELAY_EXCLUDE.test(t) && RELAY_HEAD.test(t.slice(0, RELAY_HEAD_LEN));
}

function fmt(m) { return `[${m.time}] ${m.text}`; }

function split(a) {
  const msgs = parse(a._[1]).filter(m => inRange(m, a));
  const boss = bossSet(a);
  const outDir = a.out || path.join(__dirname, '..', 'inbox');
  const byDate = new Map();
  for (const m of msgs) {
    if (!byDate.has(m.date)) byDate.set(m.date, { boss: [], relay: [], live: [], other: [] });
    const g = byDate.get(m.date);
    if (m.system) { if (boss.has(m.speaker) && /Live/.test(m.text)) g.live.push(m); continue; }
    if (boss.has(m.speaker)) g.boss.push(m);
    else if (isRelayCandidate(m)) g.relay.push(m);
    else if (isLong(m)) g.other.push(m);
  }
  let days = 0;
  for (const [date, g] of [...byDate].sort()) {
    if (!g.boss.length && !g.relay.length) continue;
    const dir = path.join(outDir, date);
    fs.mkdirSync(dir, { recursive: true });
    const head = g.live.length ? `# 當天 Live 紀錄：${g.live.map(x => x.time + ' ' + x.text).join('；')}\n` : '';
    fs.writeFileSync(path.join(dir, '老大.txt'), head + g.boss.map(fmt).join('\n') + '\n');
    // 轉貼候選保留暱稱前的編號以便對照原檔，但網站上不會出現暱稱
    fs.writeFileSync(path.join(dir, '轉貼候選.txt'),
      g.relay.map(m => `[${m.time}] <${m.speaker}>\n${m.text}`).join('\n\n') + '\n');
    // 沒選上的長訊息：只列第一行，讓使用者掃有沒有漏抓
    fs.writeFileSync(path.join(dir, '未選長訊息.txt'),
      g.other.map(m => `[${m.time}] <${m.speaker}> ${m.text.replace(/^"/, '').split('\n')[0].slice(0, 60)}（${m.text.length} 字）`).join('\n') + '\n');
    days++;
    console.log(`${date}  老大 ${String(g.boss.length).padStart(4)} 則  轉貼候選 ${String(g.relay.length).padStart(3)} 則${g.live.length ? '  Live' : ''}`);
  }
  console.log(`✔ 輸出 ${days} 天到 ${outDir}`);
}

function speakers(a) {
  const c = new Map();
  for (const m of parse(a._[1]).filter(m => inRange(m, a))) if (!m.system) c.set(m.speaker, (c.get(m.speaker) || 0) + 1);
  for (const [k, v] of [...c].sort((x, y) => y[1] - x[1]).slice(0, +(a.top || 40))) console.log(String(v).padStart(7), k);
}

// 核對：輸出檔裡老大的訊息數與內容，和直接解析原檔的結果一致
function verify(a) {
  const boss = bossSet(a);
  const outDir = a.out || path.join(__dirname, '..', 'inbox');
  const msgs = parse(a._[1]).filter(m => inRange(m, a) && !m.system && boss.has(m.speaker));
  const want = new Map();
  for (const m of msgs) want.set(m.date, (want.get(m.date) || '') + fmt(m) + '\n');
  let bad = 0;
  for (const [date, txt] of want) {
    const f = path.join(outDir, date, '老大.txt');
    const got = fs.existsSync(f) ? fs.readFileSync(f, 'utf8').replace(/^# 當天 Live.*\n/, '') : '';
    if (got !== txt) { bad++; console.log('✖ 不一致', date); }
  }
  // 原檔裡以老大暱稱開頭的訊息行數（獨立於解析器的計數）
  const rawCount = fs.readFileSync(a._[1], 'utf8').split(/\r?\n/)
    .filter(l => /^\d{2}:\d{2} /.test(l) && [...boss].some(b => l.slice(6).startsWith(b + ' '))).length;
  console.log(`原檔老大訊息行（全期間）：${rawCount}；本次範圍解析：${msgs.length} 則，${want.size} 天；不一致 ${bad} 天`);
  if (bad) process.exit(1);
}

module.exports = { parse, isRelayCandidate };
if (require.main !== module) return;

const a = parseArgs(process.argv.slice(2));
const cmd = a._[0];
if (cmd === 'speakers' && a._[1]) speakers(a);
else if (cmd === 'split' && a._[1]) split(a);
else if (cmd === 'verify' && a._[1]) verify(a);
else {
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 8).join('\n'));
  if (cmd) die('參數不足');
}

