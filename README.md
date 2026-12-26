# 一段追憶之旅 — stage2 拆分版

單檔 HTML 依「變動頻率」拆分：高頻（題庫、文案、主流程）放外層，低頻（核心、圖片、存檔、地圖）進 'vendor_core/'。
stage2 內容：鏡頭鎖定（作答／解析期間不自動捲動、地圖不動，明確推進才瞬時定位並推進地圖）＋首頁 CTA 收斂（單一主繼續按鈕＋科目卡存檔徽章）。
拆分規格見 'docs/specs/PM-拆檔Spec.md'，驗證結果見 'docs/specs/DV-驗證報告.md'；stage2 的 40 DV 彙總見 'docs/specs/DV40-彙總報告.md'。

## 怎麼玩（靜態伺服器）

~~~bash
cd stage2
python3 -m http.server 8000
# 瀏覽器開 http://localhost:8000/
~~~

或把整個資料夾部署到 GitHub Pages 等靜態主機。
直接雙擊 'index.html'（file://）瀏覽器會擋 'fetch' 本機 JSON，畫面會顯示啟動說明——這是預期行為，理由與取捨見 PM Spec 第 3 節。
要離線傳檔給朋友玩，請使用原單檔離線 HTML 版。

## 結構（高頻外層 / 低頻資料夾）

- 外層：'index.html'（骨架）、'subjects.json'（科目/魔王/文案）、'banks/*.json'（8 科題庫＋英文單字表）、'app.js'（主流程）、'quiz.css'（版面）
- 'vendor_core/'：'assets/*.webp'（圖）、'base.css'、'map-engine.js'、'storage.js'（存檔/XP，格式與舊版相容）、'monster-art.js'、'companion.js'、'whiteboard.js'
- 'docs/specs/'：PM Spec、DE 變更清單、DV 驗證報告
