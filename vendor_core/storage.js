/* vendor_core/storage.js — 低頻：經驗值/XP 計算＋存檔/讀檔/匯出匯入/破關紀錄（原 script 9 對應段，原樣搬移）。
   SYS 紅線：SAVE_KEYS/REC_KEY、存檔 JSON 格式、validateSave 規則、XP 科目與上限全部不變，舊單檔版存檔可直接匯入。
   SUBJECTS、STAGE1 設定、CAT_SUBJECT 預設值與 subjects.json 相同，app.js 載入 subjects.json 後以其為準覆寫。 */
/* ================= 科目經驗值系統（架構先行） =================
   五類經驗：國文／英文／數學／理化／社會。打贏一隻小怪 +1 該類經驗。
   八科皆已開放：國文、英文、數學各看自己一類；化學／生物／物理共用理化經驗、歷史／地理共用社會經驗（對應見 CAT_SUBJECT）。
   第一關規則：魔王莫爾加（第 10 題）的挑戰條件看該區科目經驗（STAGE1_BOSS_REQ 各類 10 分，分開計算）；
   第一關該科經驗上限 10 分，滿了不再累積，打過莫爾加（bossesDown>=1）後解除第一關上限、前往第二關繼續累積
   （第二關起各區共用同一套累積規則：上限解除、打贏小怪 +1 該科經驗）。第一關頭銜：九級魔法使。 */
var SUBJECTS = [
  {key:"chinese", name:"國文", cap:10, live:true},
  {key:"english", name:"英文", cap:10, live:true},
  {key:"math",    name:"數學", cap:10, live:true},
  {key:"science", name:"理化", cap:10, live:true},
  {key:"social",  name:"社會", cap:10, live:true}
];
var STAGE1_TITLE = "九級魔法使";
var STAGE1_BOSS_STAGE = 10;                 /* 第一關魔王所在題號（莫爾加） */
var STAGE1_BOSS_REQ = {chinese:10, english:10, science:10, math:10, social:10}; /* 第一關魔王挑戰條件：國文區看國文經驗、英文區看英文經驗，兩區分開計算 */
/* 測試模式（首頁最下方開關）：開啟時第一關魔王門檻降為 1 分，且每一關只打 1 隻小怪
   就直接跳該關魔王（快速打魔王，全破只要 5 隻小怪＋5 位魔王、共 10 題）；
   狀態只存在記憶體裡，不寫入任何存檔，每次重新打開遊戲都回到關閉。 */
var testMode = false;
var CAT_SUBJECT = {wen:"chinese", ti:"chinese", zi:"chinese", yue:"chinese", phr:"english", ten:"english", gra:"english", mat:"science", rxn:"science", acid:"science", org:"science", bcel:"science", bphy:"science", bgen:"science", beco:"science", htw:"social", hcn:"social", hwd:"social", hmo:"social", gphy:"social", gtw:"social", gcn:"social", gwd:"social", pmec:"science", pene:"science", pwav:"science", pele:"science", mnum:"math", malg:"math", mgeo:"math", mfun:"math"};
function defaultExp(){ var o = {}; SUBJECTS.forEach(function(s){ o[s.key] = 0; }); return o; }
function sanitizeExp(d){
  var o = defaultExp();
  if(d && typeof d==="object" && !Array.isArray(d)){
    SUBJECTS.forEach(function(s){
      var v = d[s.key];
      if(typeof v==="number" && isFinite(v)) o[s.key] = Math.max(0, Math.min(999, Math.floor(v)));
    });
  }
  return o;
}
function subjectOfCat(cat){ return Object.prototype.hasOwnProperty.call(CAT_SUBJECT, cat) ? CAT_SUBJECT[cat] : "chinese"; }
function subjectName(key){ for(var i=0;i<SUBJECTS.length;i++) if(SUBJECTS[i].key===key) return SUBJECTS[i].name; return key; }
function stage1Cleared(){ return !!S && (S.bossesDown||0) >= 1; }
/* ================= 魔法使等級（帳號累積） =================
   一開始就是九級魔法使；每打過一位魔王升一級：莫爾加→八級、蒼炎赤龍→七級、賽琳娜→六級、維克多→五級；
   打過幻鏡之影（破關）→四級——目前只有五關，四級就是最高。
   等級以「歷來打過的最高關卡數」（mageBest）為準：存在歷史紀錄裡，也跟著闖關存檔與匯出／匯入 .json 一起帶著，
   開新局不會歸零；打過魔王的當下就寫入，就算這一局後來倒下，等級也保留。 */
var MAGE_BY_BEST = ["九級魔法使","八級魔法使","七級魔法使","六級魔法使","五級魔法使","四級魔法使"];
function mageLevelName(best){
  var b = (typeof best==="number" && isFinite(best)) ? Math.max(0, Math.min(5, Math.floor(best))) : 0;
  return MAGE_BY_BEST[b];
}
function mageBestNow(){ var r = loadRecords(); return Math.max(r.mageBest||0, S ? (S.bossesDown||0) : 0); }
/* 打過新的魔王時，把累積最高關卡寫進歷史紀錄（只升不降）；有升級回傳 true */
function syncMageBest(){
  if(!S) return false;
  var rec = loadRecords();
  if((S.bossesDown||0) > (rec.mageBest||0)){ rec.mageBest = S.bossesDown; saveRecords(rec); return true; }
  return false;
}
/* 目前可累積上限：第一關未過前每科以第一關上限 10 計；打過第一關魔王後解除（第二關起上限之後再定） */
function expCap(key){ return stage1Cleared() ? 999 : 10; }
function addExp(key, n){
  if(!S || !S.exp) return 0;
  var before = S.exp[key] || 0;
  var gain = Math.max(0, Math.min(expCap(key) - before, n)); /* exp 已高於 cap 時 gain=0，不得倒扣（DV1-04） */
  S.exp[key] = before + gain;
  return gain;
}
/* 第一關魔王挑戰門檻（第 10 題莫爾加）：回傳 {ok, have, need, missing}。
   門檻以「目前這一局的科目」查 STAGE1_BOSS_REQ：國文區看國文經驗、英文區看英文經驗，兩區分開計算。 */
function bossGate(){
  var key = runExpKey();
  var need = testMode ? 1 : ((typeof STAGE1_BOSS_REQ[key] === "number") ? STAGE1_BOSS_REQ[key] : 10);
  var have = (S && S.exp) ? (S.exp[key]||0) : 0;
  return {ok:have >= need, have:have, need:need, missing:Math.max(0, need - have), key:key};
}
function gateApplies(){ return !!S && S.stage === STAGE1_BOSS_STAGE && !stage1Cleared(); }
/* 小怪題答完後的下一題題號：一般模式照順序 +1；測試模式直接跳到該關魔王的題號
   （第 1／11／21／31／41 題的小怪答完 → 跳第 10／20／30／40／50 題魔王），
   所以測試模式全破只要 5 隻小怪＋5 位魔王、共 10 題。魔王題答完後仍照舊 stage+1 回到下一關第一隻小怪。 */
function nextStageAfterMinion(){
  if(testMode && S) return (Math.floor(S.stage/10)+1)*10;
  return S ? S.stage+1 : 1;
}
/* 經驗顯示：有進行中的一局用該局經驗；首頁未開局時讀存檔裡的經驗，沒有存檔就全 0 */
function displayExp(){
  var o = defaultExp();
  if(typeof DATA_READY === "undefined" || !DATA_READY) return o;
  if(typeof loadSaveData === "function"){
    SUBJ_KEYS.forEach(function(k){
      var d = loadSaveData(k);
      if(d){ var ek = confOf(k).expKey; o[ek] = Math.max(o[ek]||0, sanitizeExp(d.exp)[ek]||0); }
    });
  }
  if(S && S.exp){ var es = sanitizeExp(S.exp); o[runExpKey()] = es[runExpKey()]; }
  return o;
}
function displayBossesDown(){
  if(S) return S.bossesDown || 0;
  var m = 0;
  if(typeof loadSaveData === "function"){
    SUBJ_KEYS.forEach(function(k){ var d = loadSaveData(k); if(d) m = Math.max(m, d.bossesDown||0); });
  }
  return m;
}
function renderExpBars(){
  if(typeof DATA_READY === "undefined" || !DATA_READY) return;
  var exp = displayExp(), cleared = displayBossesDown() >= 1;
  var html = '<span class="exp-chip title-chip"><b>' + (cleared ? "" : "第一關 · ") + STAGE1_TITLE + '</b>' + (cleared ? '<em>第一關完成</em>' : '') + '</span>'
    + SUBJECTS.map(function(s){
        var v = exp[s.key] || 0;
        if(!s.live) return '<span class="exp-chip locked"><b>' + s.name + '</b><span class="exp-val">' + v + '／' + s.cap + '</span><em>待開放</em></span>';
        if(!cleared) return '<span class="exp-chip"><b>' + s.name + '</b><span class="exp-val">' + v + '／' + s.cap + '</span></span>';
        return '<span class="exp-chip"><b>' + s.name + '</b><span class="exp-val">' + v + '</span><em>第一關達標</em></span>';
      }).join("");
  Array.prototype.forEach.call(document.querySelectorAll("[data-expbar]"), function(el){ el.innerHTML = html; });
}

/* ================= 存檔系統 =================
   進行中的一局存進 localStorage（每答完一題自動存），內容只記題目 ID 清單與戰況；
   另可匯出成 .json 帶走、再匯入還原（換裝置／換瀏覽器時用）。
   結算成績（最高分／破關次數）另外存一份，破關或結算後不跟著進行中存檔一起清掉。 */
var SAVE_KEY = "guowen-chuangguan-save-v1";
var REC_KEY = "guowen-chuangguan-records-v1";
/* 八科的進行中存檔分開存放、互不覆蓋；歷史紀錄（魔法使等級）各區共用同一份 */
var SAVE_KEYS = { chinese:SAVE_KEY, english:"guowen-chuangguan-save-en-v1", chem:"guowen-chuangguan-save-chem-v1", bio:"guowen-chuangguan-save-bio-v1", his:"guowen-chuangguan-save-his-v1", geo:"guowen-chuangguan-save-geo-v1", phy:"guowen-chuangguan-save-phy-v1", math:"guowen-chuangguan-save-math-v1" };
function saveKeyFor(subj){ return SAVE_KEYS[validSubject(subj)]; }
/* 有些瀏覽器／App 內嵌頁面會擋 localStorage（寫入直接丟例外），存檔就會看起來「存不了、讀不到」。
   因此多一層記憶體鏡像：同一頁面工作階段內，自動儲存、繼續闖關、匯出／匯入照常能用；
   persistOK=false 時另外提醒玩家改用匯出 .json 把進度帶走。 */
var memStore = {};
var persistOK = true;
try{ localStorage.setItem("__gw_probe__", "1"); localStorage.removeItem("__gw_probe__"); }catch(e){ persistOK = false; }
function storeSet(k, v){
  memStore[k] = v;
  try{ localStorage.setItem(k, v); persistOK = true; }catch(e){ persistOK = false; }
  return true;
}
function storeGet(k){
  try{ var v = localStorage.getItem(k); if(v != null) return v; }catch(e){}
  return (k in memStore) ? memStore[k] : null;
}
function storeDel(k){ delete memStore[k]; try{ localStorage.removeItem(k); }catch(e){} }
function pad2(n){ return (n<10 ? "0" : "") + n; }
function timeStr(ts){ var d = new Date(ts); return (d.getMonth()+1) + "/" + d.getDate() + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes()); }

function snapshotSave(){
  if(!S) return null;
  /* 練習戰進行中存檔時，存成「回到魔王門前」的旅程狀態：練習題不屬於 50 題題組，不寫進存檔題目欄位。
     例外：練習戰答錯死亡（hearts<=0）若照舊寫 journey+hearts=0，會被 validateSave 判無效、重載遺失進度（DV5-D1）；
     改寫成合法的 answered 死亡狀態：以目前題號的題組題目選項、chosenIdx 指向錯選項、hearts=0，
     重載後走「看結算」正常結算（分數/經驗/錯題皆保留），存檔格式與 key 不變。 */
  var practicing = !!S.practice;
  var deathSave = practicing && S.hearts <= 0 && S.phase === "answered";
  var deathCurrent = null;
  if(deathSave && S.deck && S.deck[S.stage-1] && S.deck[S.stage-1].q){
    var dq = S.deck[S.stage-1].q;
    var dTexts = [dq.correct, dq.wrong[0], dq.wrong[1], dq.wrong[2]];
    deathCurrent = {options:dTexts.map(function(t, oi){ return {text:t, isCorrect:oi===0, reason:dq.reasons[oi]}; })};
  } else deathSave = false;
  return {
    app:"guowen-chuangguan", v:1, subject:validSubject(S.subject),
    startedAt:S.startedAt || Date.now(), savedAt:Date.now(),
    deck:S.deck.map(function(e){ return {id:e.q.id, boss:!!e.boss, bossIdx:(e.boss && e.bossIdx!=null) ? e.bossIdx : -1}; }),
    stage:S.stage, hearts:S.hearts, score:S.score, correct:S.correct, wrong:S.wrong,
    streak:S.streak, bestStreak:S.bestStreak, bossesDown:S.bossesDown, bossAttempt:S.bossAttempt,
    exp:sanitizeExp(S.exp),
    mageBest:mageBestNow(),
    stageStartAt:(typeof S.stageStartAt==="number" && S.stageStartAt>0) ? S.stageStartAt : (S.startedAt || Date.now()),
    bossTimes:(function(bt){ var o = {}; if(bt && typeof bt==="object"){ for(var k in bt){ if(/^[1-5]$/.test(k) && typeof bt[k]==="number" && isFinite(bt[k])) o[k] = Math.max(0, bt[k]); } } return o; })(S.bossTimes),
    totalMs:(typeof S.totalMs==="number" && isFinite(S.totalMs)) ? Math.max(0, S.totalMs) : 0,
    clearsList:sanitizeClears(loadRecords().clearsList),
    wrongCatsRun:S.wrongCatsRun || {},
    wrongCats:sanitizeWrongCats(loadRecords().wrongCats),
    wrongFails:loadRecords().wrongFails || 0,
    startMageBest:(typeof S.startMageBest==="number" ? S.startMageBest : null),
    wrongList:S.wrongList, phase:deathSave ? "answered" : (practicing ? "journey" : (S.phase || "journey")),
    retest:(!practicing && S.retest) ? { idx:S.retest.idx, queue:S.retest.queue.map(function(e){
      return {stage:e.stage, q:e.q, answer:e.answer, chosen:e.chosen, explain:e.explain, options:e.options, tag:e.tag, cat:e.cat};
    }) } : null,
    minionIdx:S.previewMinion ? minionsFor(S.subject).indexOf(S.previewMinion) : -1,
    battleMinionIdx:S.battleMinion ? minionsFor(S.subject).indexOf(S.battleMinion) : -1,
    enSpeech:S.enSpeech || null, enSpeechKey:S.enSpeechKey || null,
    current:deathSave ? deathCurrent
      : ((!practicing && S.current && (S.phase==="battle" || S.phase==="answered"))
      ? {options:S.current.options.map(function(o){ return {text:o.text, isCorrect:!!o.isCorrect, reason:o.reason}; })}
      : null),
    chosenIdx:deathSave ? 1 : (practicing ? -1 : (S.chosenIdx==null ? -1 : S.chosenIdx)),
    lastPts:(typeof S.lastPts==="number" && isFinite(S.lastPts)) ? Math.max(0, Math.min(1000, Math.floor(S.lastPts))) : 0, lastHealed:!!S.lastHealed
  };
}
function saveGame(manual){
  var data = snapshotSave(); if(!data) return false;
  var ok = storeSet(saveKeyFor(S.subject), JSON.stringify(data));
  var note = $("save-note");
  if(note) note.textContent = !ok ? "儲存失敗：這個瀏覽器不允許寫入存檔"
    : ((manual ? "已儲存" : "已自動儲存") + " · " + timeStr(data.savedAt) + (persistOK ? "" : "（此瀏覽器無法長期保存，離開前請先匯出存檔）"));
  updateSaveUI();
  return ok;
}
function clearSave(subj){ storeDel(saveKeyFor(subj || runSubject())); updateSaveUI(); }

function isIntIn(v, lo, hi){ return typeof v==="number" && isFinite(v) && Math.floor(v)===v && v>=lo && v<=hi; }
/* 存檔格式驗證：匯入與讀取共用。題目 ID 必須都在 600 題題庫內、比例與魔王位置正確、題號與分數合理 */
function validateSave(d){
  function bad(msg){ return {ok:false, err:msg}; }
  if(!d || typeof d!=="object" || Array.isArray(d)) return bad("檔案內容不是存檔資料。");
  if(d.app!=="guowen-chuangguan" || d.v!==1) return bad("這不是「一段追憶之旅」的存檔，或版本不符。");
  if(!Array.isArray(d.deck) || d.deck.length!==50) return bad("題目清單不是 50 題。");
  if(d.subject != null && SUBJ_KEYS.indexOf(d.subject) < 0) return bad("存檔科目不正確。"); /* __proto__/constructor/toString 等一律拒絕（DV11-01）；缺 subject 的舊存檔仍照舊視為國文 */
  if(typeof DATA_READY === "undefined" || !DATA_READY) return bad("題庫尚未載入完成，請稍後再試。");
  var vSubj = validSubject(d.subject);
  var vConf = confOf(vSubj);
  if(!vConf || !vConf.cats || !vConf.plan || !vConf.bosses) return bad("題庫尚未載入完成，請稍後再試。");
  var counts = {}, seen = {};
  vConf.cats.forEach(function(c){ counts[c] = 0; });
  for(var i=0;i<50;i++){
    var e = d.deck[i];
    if(!e || typeof e.id!=="string" || !Object.prototype.hasOwnProperty.call(Q_BY_ID, e.id)) return bad("第 " + (i+1) + " 題的題目 ID 不在題庫裡。");
    if(seen[e.id]) return bad("題目清單裡有重複的題目。");
    seen[e.id] = true;
    if(!(Q_BY_ID[e.id].cat in counts)) return bad("第 " + (i+1) + " 題的題目類別不屬於這個科目。");
    counts[Q_BY_ID[e.id].cat]++;
    var shouldBoss = (i%10===9);
    if(!!e.boss !== shouldBoss) return bad("第 " + (i+1) + " 題的魔王標記不正確。");
    if(shouldBoss){
      if(e.bossIdx !== Math.floor(i/10)) return bad("第 " + (i+1) + " 題的魔王編號不正確。");
      if(Q_BY_ID[e.id].cat !== vConf.bosses[e.bossIdx].cat) return bad("第 " + (i+1) + " 題的魔王題類別不正確。");
    }
  }
  var expect = {};
  vConf.cats.forEach(function(c){ expect[c] = 0; });
  vConf.plan.forEach(function(pl){ vConf.cats.forEach(function(c){ expect[c] += (pl[c]||0); }); });
  vConf.bosses.forEach(function(b){ expect[b.cat]++; });
  for(var ec=0; ec<vConf.cats.length; ec++){
    var cc = vConf.cats[ec];
    if(counts[cc] !== expect[cc]) return bad("題型比例不正確（" + vConf.name + "區應為 " + vConf.cats.map(function(c){ return catInfo(c).name + " " + expect[c]; }).join("、") + "）。");
  }
  if(!isIntIn(d.stage, 1, 50)) return bad("目前題號不合理。");
  if(!isIntIn(d.hearts, 0, MAX_HEARTS)) return bad("愛心數不合理。");
  if(d.hearts<1 && d.phase!=="answered") return bad("愛心數不合理。");
  if(!isIntIn(d.score, 0, 9750) || d.score%10!==0) return bad("分數不合理。");
  if(!isIntIn(d.correct, 0, 50) || !isIntIn(d.wrong, 0, 100) || !isIntIn(d.streak, 0, 50)
     || !isIntIn(d.bestStreak, 0, 50) || !isIntIn(d.bossesDown, 0, 5) || !isIntIn(d.bossAttempt, 0, 100)) return bad("戰績數字不合理。");
  /* 經驗值：舊存檔沒有這個欄位也接受（視為全 0）；有就必須是五科各自 0–999 的整數 */
  if(d.exp != null){
    if(typeof d.exp!=="object" || Array.isArray(d.exp)) return bad("經驗值格式不正確。");
    for(var si=0; si<SUBJECTS.length; si++){
      var ev = d.exp[SUBJECTS[si].key];
      if(ev != null && !isIntIn(ev, 0, 999)) return bad("經驗值數字不合理。");
    }
  }
  /* 魔法使等級（歷來打過的最高關卡數）：舊存檔沒有這個欄位也接受；有就必須是 0–5 的整數 */
  if(d.mageBest != null && !isIntIn(d.mageBest, 0, 5)) return bad("魔法使等級資料不合理。");
  /* 本局開始前的累積最高等級（結算升級判斷用）：舊存檔沒有這個欄位也接受；有就必須是 0–5 的整數 */
  if(d.startMageBest != null && !isIntIn(d.startMageBest, 0, 5)) return bad("魔法使等級資料不合理。");
  /* 背景計時欄位：舊存檔沒有也接受；有就必須是合理的時間數字 */
  if(d.stageStartAt != null && (typeof d.stageStartAt!=="number" || !(d.stageStartAt>0))) return bad("計時資料不合理。");
  if(d.totalMs != null && (typeof d.totalMs!=="number" || !(d.totalMs>=0))) return bad("計時資料不合理。");
  if(d.bossTimes != null){
    if(typeof d.bossTimes!=="object" || Array.isArray(d.bossTimes)) return bad("計時資料不合理。");
    for(var bk in d.bossTimes){
      if(!/^[1-5]$/.test(bk)) return bad("計時資料不合理。");
      var bv = d.bossTimes[bk];
      if(typeof bv!=="number" || !(bv>=0)) return bad("計時資料不合理。");
    }
  }
  /* 破關紀錄清單：舊存檔沒有也接受；有就必須是陣列（內容在還原時逐筆清理） */
  if(d.clearsList != null && !Array.isArray(d.clearsList)) return bad("破關紀錄格式不正確。");
  if(d.wrongCats != null && (typeof d.wrongCats!=="object" || Array.isArray(d.wrongCats))) return bad("累計錯誤種類格式不正確。");
  if(d.wrongCatsRun != null && (typeof d.wrongCatsRun!=="object" || Array.isArray(d.wrongCatsRun))) return bad("本局錯誤種類格式不正確。");
  if(d.wrongFails != null && !(typeof d.wrongFails==="number" && isFinite(d.wrongFails) && d.wrongFails>=0)) return bad("累計錯誤種類格式不正確。");
  if(typeof d.startedAt!=="number" || !(d.startedAt>0)) return bad("開始時間不正確。");
  if(d.phase!=="journey" && d.phase!=="battle" && d.phase!=="answered") return bad("存檔階段不正確。");
  if(d.lastPts != null && !isIntIn(d.lastPts, 0, 1000)) return bad("得分紀錄不合理。"); /* lastPts 會拼進 innerHTML，必須是數字（DV11-02 儲存型 XSS） */
  if(d.lastHealed != null && typeof d.lastHealed!=="boolean") return bad("存檔紀錄不合理。");
  if(!Array.isArray(d.wrongList)) return bad("錯題清單格式不正確。");
  for(var w=0; w<d.wrongList.length; w++){
    var it = d.wrongList[w];
    if(!it || typeof it.stage!=="string" || typeof it.q!=="string" || typeof it.answer!=="string"
       || typeof it.chosen!=="string" || typeof it.explain!=="string") return bad("錯題清單格式不正確。");
    if(!Array.isArray(it.options) || it.options.length!==4) return bad("錯題清單格式不正確。");
    for(var o=0;o<4;o++){
      var op = it.options[o];
      if(!op || typeof op.text!=="string" || typeof op.reason!=="string" || typeof op.isCorrect!=="boolean") return bad("錯題清單格式不正確。");
    }
  }
  /* 錯題重考進度：舊存檔沒有這個欄位也接受；有就必須是完整的重考題列，且階段要在戰鬥中 */
  if(d.retest != null){
    if(typeof d.retest!=="object" || Array.isArray(d.retest)) return bad("錯題重考進度格式不正確。");
    if(!Array.isArray(d.retest.queue) || !d.retest.queue.length) return bad("錯題重考進度格式不正確。");
    if(!isIntIn(d.retest.idx, 0, d.retest.queue.length-1)) return bad("錯題重考進度不正確。");
    for(var rq=0; rq<d.retest.queue.length; rq++){
      var qe = d.retest.queue[rq];
      if(!qe || typeof qe.stage!=="string" || typeof qe.q!=="string" || typeof qe.answer!=="string"
         || typeof qe.chosen!=="string" || typeof qe.explain!=="string") return bad("錯題重考題目格式不正確。");
      if(!Array.isArray(qe.options) || qe.options.length!==4) return bad("錯題重考題目格式不正確。");
      for(var qo=0; qo<4; qo++){
        var qop = qe.options[qo];
        if(!qop || typeof qop.text!=="string" || typeof qop.reason!=="string" || typeof qop.isCorrect!=="boolean") return bad("錯題重考題目格式不正確。");
      }
    }
    if(d.phase!=="battle" && d.phase!=="answered") return bad("錯題重考進度與存檔階段對不上。");
  }
  if(d.phase==="battle" || d.phase==="answered"){
    if(!d.current || !Array.isArray(d.current.options) || d.current.options.length!==4) return bad("目前題目的選項資料不完整。");
    var bankTexts;
    if(d.retest){
      /* 重考中的題目不在 50 題題組裡，改跟重考題列的當前題目核對選項 */
      bankTexts = d.retest.queue[d.retest.idx].options.map(function(x){ return x && x.text; }).slice().sort().join("\n");
    } else {
      var q = Q_BY_ID[d.deck[d.stage-1].id];
      bankTexts = [q.correct, q.wrong[0], q.wrong[1], q.wrong[2]].slice().sort().join("\n");
    }
    var saveTexts = d.current.options.map(function(x){ return x && x.text; }).slice().sort().join("\n");
    var nCorrect = 0;
    for(var k=0;k<4;k++){
      var oo = d.current.options[k];
      if(!oo || typeof oo.text!=="string" || typeof oo.reason!=="string" || typeof oo.isCorrect!=="boolean") return bad("目前題目的選項格式不正確。");
      if(oo.isCorrect) nCorrect++;
    }
    if(saveTexts!==bankTexts || nCorrect!==1) return bad("目前題目的選項與題庫對不上。");
    if(d.phase==="answered" && !isIntIn(d.chosenIdx, 0, 3)) return bad("作答紀錄不完整。");
  }
  return {ok:true};
}
function loadSaveData(subj){
  var raw = storeGet(saveKeyFor(subj || (S ? runSubject() : homeSubject))); if(!raw) return null;
  try{ var d = JSON.parse(raw); return validateSave(d).ok ? d : null; }catch(e){ return null; }
}

/* ---- 歷史紀錄（最高分／破關次數／破關紀錄清單） ---- */
/* 破關紀錄：每次全破關記一筆 {at 日期時間, totalMs 總時間, correct 答對題數, total 題數（一般模式 50、測試模式實際答題數 10）,
   acc 答對率, subject 科目}。存在歷史紀錄裡，也會寫進進行中存檔與匯出的 .json，匯入時合併回來；
   開新局不會清除，只有在首頁「破關紀錄」裡按「清除紀錄」並確認後才會清空。 */
function sanitizeClears(list){
  if(!Array.isArray(list)) return [];
  var out = [];
  for(var i=0;i<list.length && out.length<200;i++){
    var e = list[i];
    if(!e || typeof e!=="object" || Array.isArray(e)) continue;
    if(typeof e.at!=="number" || !(e.at>0)) continue;
    out.push({ at:Math.floor(e.at),
      totalMs:(typeof e.totalMs==="number" && isFinite(e.totalMs) && e.totalMs>=0) ? Math.floor(e.totalMs) : 0,
      correct:isIntIn(e.correct, 0, 50) ? e.correct : 0,
      total:isIntIn(e.total, 1, 50) ? e.total : 50,
      acc:isIntIn(e.acc, 0, 100) ? e.acc : 0,
      subject:validSubject(e.subject) });
  }
  return out;
}
/* ---- 累計錯誤種類 ----
   只在闖關失敗（血量耗盡進結算）時，把該局全部答錯題目依「科目＋分類」累計進歷史紀錄；
   通關成功不記錄。魔王重戰、練習戰答錯都算（各答錯一次計一次）；錯題重考不重複計。
   格式 rec.wrongCats = {科目key:{分類cat:次數}}，rec.wrongFails = 已記錄的失敗局數。
   跟著歷史紀錄存 localStorage，匯出／匯入 .json 一併帶著（匯入時逐格取較大值，不重複累加）。 */
function sanitizeWrongCats(d){
  var out = {};
  if(!d || typeof d!=="object" || Array.isArray(d)) return out;
  SUBJ_KEYS.forEach(function(k){
    var sub = d[k];
    if(!sub || typeof sub!=="object" || Array.isArray(sub)) return;
    var cf = (typeof ALL_CONFS!=="undefined") ? ALL_CONFS[k] : null;
    if(!cf || !cf.cats) return;
    var o = {};
    cf.cats.forEach(function(c){
      var v = sub[c];
      if(typeof v==="number" && isFinite(v) && v>0) o[c] = Math.min(99999, Math.floor(v));
    });
    if(Object.keys(o).length) out[k] = o;
  });
  return out;
}
function wrongCatsTotal(wc){
  var t = 0;
  SUBJ_KEYS.forEach(function(k){ var sub = (wc||{})[k] || {}; var cf = (typeof ALL_CONFS!=="undefined") ? ALL_CONFS[k] : null; if(cf && cf.cats) cf.cats.forEach(function(c){ t += sub[c]||0; }); });
  return t;
}
function wrongCatTableHTML(wc, added, addedSubj){
  var html = '<table class="wrongcat-table"><thead><tr><th>科目</th><th>分類（錯誤種類）</th>'
    + (added ? '<th class="num">本次新增</th>' : '') + '<th class="num">累計錯誤</th></tr></thead><tbody>';
  SUBJ_KEYS.forEach(function(k){
    var conf = confOf(k), sub = (wc||{})[k] || {};
    var rows = conf.cats.map(function(c, i){ return {c:c, i:i, n:sub[c]||0, add:(added && k===addedSubj) ? (added[c]||0) : 0}; })
      .sort(function(a,b){ return b.n - a.n || a.i - b.i; });
    var subjTotal = rows.reduce(function(t,r){ return t + r.n; }, 0);
    html += '<tr class="wc-subj"><td colspan="2">' + esc(conf.name) + '（共 ' + conf.cats.length + ' 類）</td>'
      + (added ? '<td class="num">' + (k===addedSubj ? rows.reduce(function(t,r){ return t+r.add; },0) : 0) + '</td>' : '')
      + '<td class="num">' + subjTotal + '</td></tr>';
    rows.forEach(function(r){
      html += '<tr' + (r.n>0 && r.n===rows[0].n ? ' class="wc-hot"' : '') + '><td>' + esc(conf.name) + '</td><td>' + esc(catInfo(r.c).name) + '</td>'
        + (added ? '<td class="num">' + (r.add ? '<span class="wc-add">+' + r.add + '</span>' : '0') + '</td>' : '')
        + '<td class="num">' + r.n + '</td></tr>';
    });
  });
  return html + '</tbody></table>';
}
function renderWrongCatPanel(){
  var box = $("wrongcat-list"); if(!box) return;
  var rec = loadRecords(), total = wrongCatsTotal(rec.wrongCats);
  var emp = $("wrongcat-empty"), clrBtn = $("btn-clear-wrongcats");
  if(emp) emp.textContent = total
    ? "已記錄 " + (rec.wrongFails||0) + " 次闖關失敗，累計答錯 " + total + " 題（只計失敗的局，通關不記錄）。各科分類如下，次數高的排前面："
    : "還沒有累計紀錄。每次闖關失敗（血量耗盡結算）時，該局答錯題目的科目與分類會累計到這張表；通關成功不記錄。";
  if(clrBtn) clrBtn.disabled = !total;
  box.innerHTML = wrongCatTableHTML(rec.wrongCats, null, null);
}
function loadRecords(){
  var raw = storeGet(REC_KEY);
  if(raw){
    try{
      var r = JSON.parse(raw);
      if(r && typeof r==="object") return { best:r.best|0, clears:r.clears|0, games:r.games|0,
        mageBest:(isIntIn(r.mageBest, 0, 5) ? r.mageBest : 0),
        clearsList:sanitizeClears(r.clearsList),
        wrongCats:sanitizeWrongCats(r.wrongCats),
        wrongFails:(typeof r.wrongFails==="number" && isFinite(r.wrongFails) && r.wrongFails>0) ? Math.floor(r.wrongFails) : 0,
        lastScore:(typeof r.lastScore==="number" ? r.lastScore : null), lastVictory:!!r.lastVictory,
        lastStage:r.lastStage|0, lastAt:r.lastAt|0 };
    }catch(e){}
  }
  return {best:0, clears:0, games:0, mageBest:0, clearsList:[], wrongCats:{}, wrongFails:0, lastScore:null, lastVictory:false, lastStage:0, lastAt:0};
}
function saveRecords(r){ storeSet(REC_KEY, JSON.stringify(r)); }
/* 匯入存檔時把檔案裡帶著的歷史紀錄合併回來：數字只升不降，破關紀錄清單取聯集（以日期+總時間+答對數+科目去重） */
function mergeImportedRecords(rin){
  if(!rin || typeof rin!=="object" || Array.isArray(rin)) return;
  var rec = loadRecords(), changed = false;
  if(typeof rin.best==="number" && isFinite(rin.best) && Math.floor(rin.best) > rec.best){ rec.best = Math.floor(rin.best); changed = true; }
  if(typeof rin.clears==="number" && isFinite(rin.clears) && Math.floor(rin.clears) > rec.clears){ rec.clears = Math.floor(rin.clears); changed = true; }
  if(typeof rin.games==="number" && isFinite(rin.games) && Math.floor(rin.games) > rec.games){ rec.games = Math.floor(rin.games); changed = true; }
  if(isIntIn(rin.mageBest, 0, 5) && rin.mageBest > (rec.mageBest||0)){ rec.mageBest = rin.mageBest; changed = true; }
  var add = sanitizeClears(rin.clearsList);
  if(add.length){
    if(!Array.isArray(rec.clearsList)) rec.clearsList = [];
    var seen = {};
    rec.clearsList.forEach(function(e){ seen[e.at+"|"+e.totalMs+"|"+e.correct+"|"+e.subject] = true; });
    add.forEach(function(e){
      var k = e.at+"|"+e.totalMs+"|"+e.correct+"|"+e.subject;
      if(!seen[k]){ rec.clearsList.push(e); seen[k] = true; changed = true; }
    });
    rec.clearsList.sort(function(a,b){ return a.at - b.at; });
  }
  var addWc = sanitizeWrongCats(rin.wrongCats);
  SUBJ_KEYS.forEach(function(k){
    if(!addWc[k]) return;
    if(!rec.wrongCats) rec.wrongCats = {};
    if(!rec.wrongCats[k]) rec.wrongCats[k] = {};
    confOf(k).cats.forEach(function(c){
      if((addWc[k][c]||0) > (rec.wrongCats[k][c]||0)){ rec.wrongCats[k][c] = addWc[k][c]; changed = true; }
    });
  });
  if(typeof rin.wrongFails==="number" && isFinite(rin.wrongFails) && Math.floor(rin.wrongFails) > (rec.wrongFails||0)){ rec.wrongFails = Math.floor(rin.wrongFails); changed = true; }
  if(changed) saveRecords(rec);
}

/* ---- 首頁存檔區 ---- */
function setSaveMsg(msg, isErr){
  var el = $("save-msg"); if(!el) return;
  el.textContent = msg || "";
  el.className = "save-msg" + (msg ? (isErr ? " err" : " ok") : "");
}
function updateSaveUI(){
  if(typeof DATA_READY === "undefined" || !DATA_READY) return; /* 載入前不碰 confOf/validateSave（DV1-01） */
  var saves = {}, rec = loadRecords(), anySave = false;
  SUBJ_KEYS.forEach(function(k){
    saves[k] = loadSaveData(k);
    if(saves[k]) anySave = true;
    var btn = $(CONT_BTNS[k]);
    if(btn){
      btn.classList.toggle("hidden", !saves[k]);
      if(saves[k]) btn.textContent = "繼續" + confOf(k).name + "闖關（第 " + saves[k].stage + " 題 · " + saves[k].score + " 分 · ♥×" + saves[k].hearts + "）";
    }
  });
  var dSel = saves[homeSubject];
  var info = $("continue-info");
  if(info) info.textContent = dSel ? ("存檔時間 " + timeStr(dSel.savedAt || dSel.startedAt)) : "";
  var startBtn = $("btn-start");
  if(startBtn){
    startBtn.textContent = dSel ? "重新開始（會清除此區存檔）" : "開始挑戰（50 題）";
    startBtn.classList.toggle("ghost", !!dSel);
  }
  function saveLine(label, d, expKey, expName){
    if(!d) return label + "：目前沒有進行中的存檔。";
    return label + "：<b>第 " + d.stage + " 題 / 50</b> · 分數 <b>" + d.score + "</b> · 愛心 <b>♥×" + d.hearts + "</b> · 已打倒魔王 <b>" + d.bossesDown + " / 5</b> · " + expName + "經驗 <b>" + sanitizeExp(d.exp)[expKey] + " 分</b>"
      + (d.retest ? " · <b>錯題重考中（第 " + (d.retest.idx+1) + " 題 / 共 " + d.retest.queue.length + " 題，錯題還剩 " + d.wrongList.length + " 題）</b>" : "")
      + " · 最後儲存 " + timeStr(d.savedAt || d.startedAt) + "。";
  }
  var st = $("save-status");
  if(st) st.innerHTML = SUBJ_KEYS.map(function(k){ var c = confOf(k); return saveLine(c.name + "區", saves[k], c.expKey, subjectName(c.expKey)); }).join("<br>")
    + (!anySave ? "<br>開始闖關後，每答完一題都會自動儲存，關掉瀏覽器再回來也能繼續。" : "")
    + (persistOK ? "" : "<br>注意：這個瀏覽器不允許長期保存存檔，關閉頁面後自動儲存會消失；離開前請先按「匯出存檔（.json）」把進度帶走，之後再用「匯入存檔」帶回來。");
  var ex = $("btn-export"); if(ex) ex.disabled = !anySave && !wrongCatsTotal(rec.wrongCats);
  var rl = $("records-line");
  if(rl){
    if(rec.games>0){
      rl.classList.remove("hidden");
      rl.innerHTML = "歷史紀錄：最高分 <b>" + rec.best + "</b> 分 · 破關 <b>" + rec.clears + "</b> 次 · 共完成 <b>" + rec.games + "</b> 局"
        + (rec.lastScore!=null ? "（最近一局 " + rec.lastScore + " 分，" + (rec.lastVictory ? "成功破關" : "到第 " + rec.lastStage + " 題") + "）" : "") + "。";
    } else rl.classList.add("hidden");
  }
  var ml = $("mage-line");
  if(ml){
    var mb = rec.mageBest||0;
    ml.innerHTML = "魔法使等級：<b>" + mageLevelName(mb) + "</b>"
      + (mb >= 5 ? "（已破關，四級是目前最高等級）"
        : mb > 0 ? "（已打過第 " + mb + " 關魔王；再打過下一位魔王就能升到" + mageLevelName(mb+1) + "）"
        : "（打過第一關魔王莫爾加，就升到八級魔法使）")
      + " · 累積破關 <b>" + rec.clears + "</b> 次。等級是累積的，開新局不會歸零，也會跟著存檔匯出／匯入。";
  }
  var rb = $("btn-records");
  if(rb) rb.textContent = "破關紀錄" + (rec.clearsList && rec.clearsList.length ? "（" + rec.clearsList.length + " 筆）" : "");
  var wb = $("btn-wrongcats");
  if(wb){ var wt = wrongCatsTotal(rec.wrongCats); wb.textContent = "累計錯誤種類" + (wt ? "（累計 " + wt + " 題）" : ""); }
  renderExpBars();
}

/* ---- 破關紀錄面板（首頁） ---- */
function renderClearList(){
  var box = $("clear-list"); if(!box) return;
  var rec = loadRecords();
  var list = (rec.clearsList || []).slice().sort(function(a,b){ return b.at - a.at; });
  var emp = $("clear-empty"), clrBtn = $("btn-clear-records");
  if(!list.length){
    box.innerHTML = "";
    if(emp) emp.textContent = "還沒有破關紀錄。打贏第 50 題的幻鏡之影、完成破關後，這裡會記下當天的日期、花費的總時間、答對率和答對題數。";
    if(clrBtn) clrBtn.disabled = true;
    return;
  }
  if(emp) emp.textContent = "共 " + list.length + " 次破關，最新的一次在最上面：";
  if(clrBtn) clrBtn.disabled = false;
  box.innerHTML = list.map(function(e){
    return '<div class="clear-item"><span class="ci-date">' + dateStr(e.at) + " · " + (confOf(e.subject).name + "區") + '破關</span>'
      + '<span class="ci-meta">總時間 <b>' + fmtDur(e.totalMs) + '</b> · 答對率 <b>' + e.acc + '%</b> · 答對 <b>' + e.correct + "／" + e.total + ' 題</b></span></div>';
  }).join("");
}

/* ---- 確認框（頁面內建，不用瀏覽器彈窗） ---- */
var modalCb = null;
function openConfirm(text, cb){
  $("modal-text").textContent = text;
  modalCb = cb;
  $("modal").classList.remove("hidden");
  $("modal-ok").focus();
}
function closeModal(){ $("modal").classList.add("hidden"); modalCb = null; }

/* ---- 讀檔還原 ---- */
function restoreFromSave(d){
  if(typeof invalidatePendingAnswer === "function") invalidatePendingAnswer(); /* 讀取/匯入還原使舊作答 timer 失效，不得結算到還原後的狀態 */
  /* 魔法使等級是帳號累積：繼續闖關／匯入時，把存檔帶著的最高關卡併進歷史紀錄（只升不降，不會把等級蓋低） */
  if(typeof d.mageBest==="number"){
    var mrec = loadRecords();
    if(d.mageBest > (mrec.mageBest||0)){ mrec.mageBest = d.mageBest; saveRecords(mrec); }
  }
  /* 破關紀錄跟著存檔走：存檔裡帶著的清單合併進歷史紀錄（取聯集，不覆蓋本機已有的紀錄） */
  if(Array.isArray(d.clearsList) && d.clearsList.length) mergeImportedRecords({clearsList:d.clearsList});
  if(d.wrongCats) mergeImportedRecords({wrongCats:d.wrongCats, wrongFails:d.wrongFails});
  var usedIds = {};
  d.deck.forEach(function(e){ usedIds[e.id] = true; });
  /* 魔王重戰時換題用：沿用存檔裡已抽出的題目，不再重複抽到 */
  var pick = function(cat, diff){
    var pool = confOf(d.subject).bank[cat], avail = [], any = [];
    for(var i=0;i<pool.length;i++){
      if(usedIds[pool[i].id]) continue;
      any.push(pool[i]);
      if(!diff || pool[i].diff===diff) avail.push(pool[i]);
    }
    var src = avail.length ? avail : (any.length ? any : pool.slice());
    var q = src[Math.floor(Math.random()*src.length)];
    usedIds[q.id] = true;
    return q;
  };
  S = { deck:d.deck.map(function(e){
          var en = {q:Q_BY_ID[e.id], boss:!!e.boss};
          if(e.boss) en.bossIdx = e.bossIdx;
          return en;
        }),
        pick:pick, subject:validSubject(d.subject), stage:d.stage, hearts:d.hearts, score:d.score, correct:d.correct, wrong:d.wrong,
        streak:d.streak, bestStreak:d.bestStreak, bossesDown:d.bossesDown, wrongList:d.wrongList,
        exp:sanitizeExp(d.exp), practice:false, retest:null,
        wrongCatsRun:(function(wr){ var o = {}; if(wr && typeof wr==="object" && !Array.isArray(wr)){ confOf(d.subject).cats.forEach(function(c){ var v = wr[c]; if(typeof v==="number" && isFinite(v) && v>0) o[c] = Math.floor(v); }); } return o; })(d.wrongCatsRun),
        bossAttempt:d.bossAttempt, answered:false, current:null, nextAction:null, gainHeart:false,
        bossIntroStage:0, journeyKey:-1,
        previewMinion:(d.minionIdx>=0 && minionsFor(d.subject)[d.minionIdx]) ? minionsFor(d.subject)[d.minionIdx] : null,
        battleMinion:(d.battleMinionIdx>=0 && minionsFor(d.subject)[d.battleMinionIdx]) ? minionsFor(d.subject)[d.battleMinionIdx] : null,
        enSpeech:(d.enSpeech && (d.enSpeech.kind==="tense" && typeof d.enSpeech.taunt==="string" || d.enSpeech.kind==="vocab" && Array.isArray(d.enSpeech.vocab) && d.enSpeech.vocab.length>=6)) ? d.enSpeech : null,
        enSpeechKey:(typeof d.enSpeechKey==="string" ? d.enSpeechKey : null), enSpeechSeq:0,
        startedAt:d.startedAt,
        stageStartAt:(typeof d.stageStartAt==="number" && d.stageStartAt>0) ? d.stageStartAt : d.startedAt,
        bossTimes:(function(bt){ var o = {}; if(bt && typeof bt==="object" && !Array.isArray(bt)){ for(var k in bt){ if(/^[1-5]$/.test(k) && typeof bt[k]==="number" && bt[k]>=0) o[k] = bt[k]; } } return o; })(d.bossTimes),
        totalMs:(typeof d.totalMs==="number" && d.totalMs>=0) ? d.totalMs : 0,
        phase:d.phase, chosenIdx:(d.chosenIdx==null ? -1 : d.chosenIdx),
        /* 結算升級判斷的基準：優先用存檔裡記錄的本局起始等級；舊存檔沒有這個欄位時，
           退回用還原當下的歷史紀錄（上方已先把存檔的 mageBest 併入紀錄，只升不降） */
        startMageBest:(isIntIn(d.startMageBest, 0, 5) ? d.startMageBest : (loadRecords().mageBest||0)),
        lastPts:isIntIn(d.lastPts, 0, 1000) ? d.lastPts : 0, lastHealed:!!d.lastHealed };
  /* 錯題重考進行中的存檔：先還原重考題列，題列項目盡量連回錯題清單裡的同一個物件，
     這樣重考答對移除錯題時能直接對上；連不上的（例如已答對移除的那題）就用存檔副本 */
  if(d.retest && Array.isArray(d.retest.queue) && d.retest.queue.length){
    var rqueue = d.retest.queue.map(function(qe){
      for(var wi=0; wi<S.wrongList.length; wi++){
        var we = S.wrongList[wi];
        if(we.q===qe.q && we.answer===qe.answer && we.stage===qe.stage) return we;
      }
      return qe;
    });
    S.retest = { queue:rqueue, idx:d.retest.idx };
  }
  if((d.phase==="battle" || d.phase==="answered") && d.current){
    if(S.retest){
      var re = S.retest.queue[S.retest.idx];
      S.current = { q:re.q, answer:re.answer, explain:re.explain, tag:re.tag || "錯題重考", cat:re.cat || confOf(d.subject).cats[0],
                    options:d.current.options.map(function(o){ return {text:o.text, isCorrect:o.isCorrect, reason:o.reason}; }),
                    boss:false, bossObj:null, retest:true, retestEntry:re };
    } else {
      var entry = curEntry(), raw = entry.q;
      S.current = { q:raw.q, answer:raw.correct, explain:raw.explain, tag:raw.tag, cat:raw.cat,
                    options:d.current.options.map(function(o){ return {text:o.text, isCorrect:o.isCorrect, reason:o.reason}; }),
                    boss:entry.boss, bossObj:entry.boss ? confOf(d.subject).bosses[entry.bossIdx] : null };
    }
  }
}
/* 讀檔後把「上一題的回饋」照存檔數字重建（答對／答錯的結算文字與 resolveAnswer 同一套寫法） */
function buildFb(right){
  var cur = S.current, verdict = "", text = "";
  var safePts = (typeof S.lastPts==="number" && isFinite(S.lastPts)) ? Math.floor(S.lastPts) : 0; /* 即使繞過 validateSave 也不把未驗證值拼進 innerHTML */
  if(cur.retest){
    if(right) return {verdict:"重考答對了！這題學會了", text:"<span class='answer-line'>這題已從錯題清單移除（錯題還剩 " + S.wrongList.length + " 題）。</span> " + esc(cur.explain)};
    return {verdict:"重考答錯了，先記下來", text:"<span class='answer-line'>正解是「" + esc(cur.answer) + "」。</span> " + esc(cur.explain) + " 這題留在錯題清單裡，下一個魔王關後再重考（錯題還剩 " + S.wrongList.length + " 題）。重考不扣血、不計分。"};
  }
  if(right){
    if(cur.boss){
      verdict = S.stage===50 ? "幻鏡之影被擊破了！" : cur.bossObj.name + " 倒下了！";
      text = "<span class='answer-line'>+" + safePts + " 分" + (S.lastHealed ? "，回 1 滴血（♥×" + S.hearts + "）" : "，血量已滿") + "。</span> " + esc(cur.explain);
      if(S.bossTimes && S.bossTimes[S.bossesDown]!=null){
        text += " <span class='answer-line'>" + STAGE_NAMES[S.bossesDown-1] + "用時 " + fmtDur(S.bossTimes[S.bossesDown]) + "。</span>";
        if(S.stage>=TOTAL_Q && S.totalMs) text += " <span class='answer-line'>全程總時間 " + fmtDur(S.totalMs) + "。</span>";
      }
    } else {
      verdict = "擊倒了！";
      text = "<span class='answer-line'>+" + safePts + " 分" + (S.streak>=3 ? "，連對 " + S.streak + " 題！" : "") + "（目前" + subjectName(subjectOfCat(cur.cat)) + "經驗 " + ((S.exp&&S.exp[subjectOfCat(cur.cat)])||0) + (stage1Cleared() ? "" : "／10") + "）</span> " + esc(cur.explain);
    }
  } else if(S.hearts<=0){
    verdict = "血量耗盡，倒下了……";
    text = "<span class='answer-line'>正解是「" + esc(cur.answer) + "」。</span> " + esc(cur.explain);
  } else if(cur.boss){
    verdict = "魔王還站著！扣 1 滴血";
    text = "<span class='answer-line'>正解是「" + esc(cur.answer) + "」。</span> " + esc(cur.explain) + " 魔王不會讓你跳關，換一題再戰（剩 ♥×" + S.hearts + "）。";
  } else {
    verdict = "被反擊了！扣 1 滴血";
    text = "<span class='answer-line'>正解是「" + esc(cur.answer) + "」。</span> " + esc(cur.explain) + "（剩 ♥×" + S.hearts + "）";
  }
  return {verdict:verdict, text:text};
}
function applyAnsweredState(){
  var cur = S.current, i = S.chosenIdx, right = cur.options[i].isCorrect;
  S.answered = true;
  S._settledCurrent = cur; /* 還原的已結算題不得再被 resolveAnswer 重複結算 */
  Array.prototype.forEach.call(document.querySelectorAll(".opt"), function(btn, idx){
    btn.disabled = true;
    if(cur.options[idx].isCorrect) btn.classList.add("correct");
    else if(idx===i) btn.classList.add("wrong");
    else btn.classList.add("dim");
  });
  $("monster").classList.add(right ? "hit" : "attack");
  var fb = buildFb(right);
  var fbel = $("feedback");
  fbel.className = "feedback show " + (right ? "good" : "bad");
  $("fb-verdict").textContent = fb.verdict;
  $("fb-text").innerHTML = fb.text;
  $("fb-reasons").innerHTML = reasonsHTML(cur);
  S.nextAction = makeNextAction(right);
  $("btn-next").textContent = S.nextAction.label;
  $("next-row").classList.remove("hidden");
  renderHUD();
}
function resumeSave(d){
  restoreFromSave(d);
  if((S.phase==="battle" || S.phase==="answered") && S.current){
    S.journeyKey = journeyKeyNow();
    renderBattle();
    if(S.phase==="answered") applyAnsweredState();
    else if(isIntIn(S.chosenIdx, 0, 3)) answer(S.chosenIdx); /* 延遲內重載/離開前已作答：自動結算原選擇，不得改答（DV4-01） */
  } else {
    enterJourney();
  }
}
