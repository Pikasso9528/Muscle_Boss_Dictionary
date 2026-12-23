---
name: line-backfill
description: 從 LINE 群組匯出的聊天記錄 .txt，一次補登一個月的老大教學到老大教學字典：切檔、平行萃取、獨立查核、修正、審核頁、依使用者意見上線。當使用者說「補登一個月」「往前補一個月」「LINE 匯出檔」「line-backfill」「用聊天記錄補」時使用。
---

# LINE 聊天記錄補登（一次一個月）

一個月約有 3,000 則老大訊息、十萬字素材，一個對話放不下，所以用代理分工：**5 個萃取 → 3 個查核 → 1 個修正**，主對話只負責切檔、檢查、審核頁和上線。

老大的帳號（2.0 群）：`5499阿布吧啦波波利利巴阿拉瓜巴凡`。5499 阿布＝肌肉書僮＝老大，是同一個人。

## 不變的規則
- **只收老大的教學**：盤勢、總經、產業、個股、技術、心態、操作。閒聊、客服、工具開通、公告、PDF 檔名都不收。
- **同學轉貼**：只收明確是老大的直播、語音整理、複習小學堂。同學自己的看法、新聞、券商報告都不收。網站是公開的，不放同學的名字。
- **不公開**：老大個人的持股部位、持有成本、買賣價位（使用者在 2026-12 的審核中決定不公開）；老大收回或要求不外傳的訊息；涉及司法調查、對上市公司未證實的推測。
- **不重複**：網站已有的意思（當天 ±1 天）不再收。舊條目寫「老大」的，也是同一個人。
- **上線前一定要給使用者審核**，看過最終版、明確說要上線，才能 commit 和 push。
- 不要 Read `data/entries.js`；查網站內容用 `node scripts/add.js show <日期>`。

## 檔案位置
- 匯出檔：`inbox/line/raw/<檔名>.txt`（inbox 不上傳 GitHub）
- 工作資料夾 `{WORK}`：`inbox/line/<起日>_<迄日>/`，例如 `inbox/line/2026-10-18_2026-11-17/`。底下會有：
  - `split/`：每天一個資料夾，內含 `老大.txt`、`轉貼候選.txt`、`未選長訊息.txt`
  - `preview/`、`reports/`、`verify/`
  - `doubts.json`、`resolved.json`
  - `review/index.html`
- 代理說明：本資料夾的 `extract-brief.md`、`verify-brief.md`、`fix-brief.md`。裡面有 `{WORK}`（工作資料夾）、`{ROOT}`（repo 根目錄）、`{SCRATCH}`（網站暫存副本的路徑前綴，例如 `/tmp/mbd-scratch`）三個占位符。先用絕對路徑把它們全部替換，存到 `{WORK}/briefs/`，再交給代理：
  `for b in extract verify fix; do sed -e "s#{WORK}#$W#g" -e "s#{ROOT}#$PWD#g" -e "s#{SCRATCH}#/tmp/mbd-scratch#g" .claude/skills/line-backfill/$b-brief.md > $W/briefs/$b-brief.md; done`（`W` 為工作資料夾的絕對路徑）
- 工具：
  - `scripts/import-line.js`：切檔與核對
  - `scripts/compare-day.js`：與網站既有內容比對
  - `scripts/line-check.js`：檢查預覽（JSON、原話逐行在原文、沒有 summary、列出括號註記、同一天重複的 title、網站沒有的新日期缺 title；並用匯出檔的發言者名單警告條目裡出現成員暱稱）
  - `scripts/line-review.js`：產生審核頁

## 步驟

### 0. 決定範圍
- 一次一個月。「往前補一個月」是指：從目前已補登的最早日期往前推一個月。可以用 `node scripts/add.js show` 檢查邊界附近的日期，或查 log.txt 裡「LINE 群組補登」那幾行。
- 先 `git pull`，確認在最新版上作業。
- 匯出檔要涵蓋這個範圍。2.0 群的匯出檔從 2024-09-15 開始，更早的要從舊群組另外匯出。2026-12-18 之後老大在 3.0 群，帳號可能不同。

### 1. 切檔（不用 AI）
```bash
node scripts/import-line.js speakers inbox/line/raw/<檔>.txt --from <起> --to <迄>   # 第一次或換群組時：確認老大的帳號
node scripts/import-line.js split  inbox/line/raw/<檔>.txt --from <起> --to <迄> --out {WORK}/split [--boss 帳號1,帳號2]
node scripts/import-line.js verify inbox/line/raw/<檔>.txt --from <起> --to <迄> --out {WORK}/split [--boss ...]
```
`verify` 必須顯示「不一致 0 天」。split 的輸出有每天老大的訊息數，下一步分批時會用到。

### 2. 平行萃取（5 個代理，背景執行）
- 照老大的訊息數，把日期切成 5 批，每批的訊息量盡量相近（一批約 300–700 則）。
- 每個代理的指示：「先完整閱讀 `<填好路徑的 extract-brief.md>`，照規則執行。批次名 batchN，負責素材日期：…。用繁體中文。」
- 代理會產出：
  - `preview/<歸屬日期>__from-<素材日期>.json`
  - `reports/<素材日期>.md`
- 全部完成後執行 `node scripts/line-check.js {WORK}`，錯誤必須是 0。

### 3. 獨立查核（3 個代理，背景執行）
用 `verify-brief.md`，把日期分成 3 段，分給沒參與萃取的新代理。整天略過的日期也要交給它們，判斷略過得合不合理。結果寫在 `verify/v1.md`～`v3.md`。

### 4. 修正（1 個代理）
- 先備份：`cp -r {WORK}/preview {WORK}/preview-before-fix`。
- 用 `fix-brief.md` 交給一個代理。它會修改預覽檔、產出 `doubts.json`（要問使用者的事項，最多 15 筆）和 `verify/fix-log.md`。
- 完成後自己再跑一次 `line-check.js`，然後在暫存副本裡試合併：
```bash
mkdir -p /tmp/mbd-final && git archive HEAD | tar -x -C /tmp/mbd-final && cp scripts/*.js /tmp/mbd-final/scripts/
cd /tmp/mbd-final && node scripts/add.js add {WORK}/preview/*.json   # 不能有 ⚠；再跑一次，entries.js 要完全不變
```

### 5. 審核頁
- 審核頁一個月一份：`node scripts/line-review.js {WORK} --from <起> --to <迄>`，輸出到 `{WORK}/review/<起>_<迄>/index.html`。頁面只收這個範圍內的日期與待確認事項；若有補查到其他月份的內容，另外產生一份，加 `--key <起>_<迄>-recap`，避免和主月份頁的填寫內容混在一起。
- 在 claude.ai 上建成 artifact，或讓使用者在本機打開。artifact 標題格式為「老大教學字典補登審核 2026/09/18-2026/10/17」（日期含年份），補查頁在標題後加「補查」。
- 連續補登多個月時，把每個月的狀態和審核頁位置記在 `inbox/line/STATE.md`，中途停下也能接續。
- 頁面上方是待確認事項，每項都有輸入框；每則條目可以標「刪除」或寫修改意見。最後按「複製審核意見」，使用者把文字貼回對話。

### 6. 依審核意見修改
- **預覽條目**：直接修改 `preview/*.json`。整則刪除就從陣列移除；整個檔案刪光了，就把檔案移到 `{WORK}/removed/`。括號註記都要改成正式文字。
- **網站既有內容的修正**：先記下來，等第 7 步上線時再做。做法如下：
  - 改字：在 `data/entries.js` 用 Python 字串取代，取代前先 `assert s.count(舊字)==1`。不要 Read 整個檔案，先用 grep 找出位置。
  - 移除整則：`node scripts/add.js remove-day <日期> "<標題>"`。
- 把處理結果寫成 `resolved.json`，格式和 doubts.json 相同，內容寫「做了什麼」。
- 在每份受影響的 report 最後補一行「審核後：…」。
- `node scripts/line-review.js {WORK} --from <起> --to <迄> --final` 產生最終版，更新審核頁，請使用者確認是否上線。

### 7. 上線（使用者明確同意後）
1. 在 repo 上執行網站既有內容的修正和 `remove-day`。
2. `node scripts/add.js add {WORK}/preview/*.json`，再跑 `node --check data/entries.js`。
3. 手動修正的部分（不是透過 add.js 做的）要附加到 log.txt，類別用 `[內容]`，寫一句摘要，細節縮排 4 格。add.js 自己寫的紀錄不要動。
4. 先確認遠端沒有新的提交（`git fetch`、`git status`），再 commit。commit 訊息寫：「補登 <起>–<迄> 群組教學（LINE 匯出檔）：新增 N 則…」，然後 push。
5. 確認 GitHub Actions 的 pages build 成功，請使用者打開網站看一下。

## 經驗
- 老大一個月約 3,000 則訊息，教學大概只佔兩到三成。很多天整天都在講工具開通或客服，可以整天略過，報告要寫明原因。
- 同學每天、每週貼的「重點整理」常常沒提到老大，舊版切檔條件會漏抓（已在 2026-12-22 修正）。這些摘要只用來找漏網的老大發言，找不到老大原文出處的就不收。
- 同學的直播整理常是 AI 格式的長文：T1/T2/T3 分級、證偽點這類模板段落不收，只收老大的論點。
- 查核最常抓到的問題：
  - 把老大回覆別人的話放錯脈絡。
  - 把回憶寫成當天的事。
  - 和網站既有內容重複。
  - 錯字被當成人名或數字，例如 7414 是諧音「去死一死」。
- 老大常貼「第一線／法人研究摘要」，有時是他自己改寫的，裡面常藏防外流的字，他也公告過切勿轉傳：這類一律當成別人的報告不收，只留他自己的評語。來自公司員工的數字（投片量等）可能涉及內線，也不收。
- 網站既有內容如果被查出錯誤或找不到出處，只列進 doubts 讓使用者決定，不要自己改。
