/* app.js — 高頻：主流程（組卷、答題結算、首頁/戰鬥/結算渲染、地圖鏡頭鎖定呼叫、事件）
   資料來源：subjects.json（科目/魔王/文案）＋ banks/*.json（題庫），啟動時 fetch 載入後組裝全域資料。
   file:// 下瀏覽器會擋 fetch 本機 JSON：載入失敗時顯示啟動說明橫幅（見 subjects.json 的 offline 說明），不白屏。 */
var ALL_CONFS = {}, SUBJ_KEYS = ["chinese","english","chem","bio","his","geo","phy","math"], START_STOP = null; /* 預填與 subjects.json 相同的科目 key，讓 fetch 完成前的事件綁定有效；載入後仍以 subjects.json 為準覆寫 */
var BLOCK_PLAN = null, BLOCK_PLAN_EN = null, BLOCK_PLAN_CHEM = null;
var BOSSES = [], BOSSES_EN = [], MINIONS = [], EN_MINIONS = [], GENERIC_MINIONS = [], ARENA_BGS = [];
var CATS = {}, ECATS = {}, CCATS = {}, BCATS = {}, HCATS = {}, GCATS = {}, PCATS = {}, MCATS = {};
var CAT_INFO = {}, ECAT_INFO = {}, CCAT_INFO = {}, BCAT_INFO = {}, HCAT_INFO = {}, GCAT_INFO = {}, PCAT_INFO = {}, MCAT_INFO = {};
var Q_BY_ID = {};
var HS_VOCAB_RAW = "", HS_VOCAB = [], HS_VOCAB_EASY = [], HS_VOCAB_HARD = [], hsVocabSeen = {};
var HERO_ZH_SUB = "", HERO_EN_SUB = "", HERO_CHEM_SUB = "";
var MIX_ZH_LEAD = "", MIX_CHEM_LEAD = "", MIX_EN_LEAD = "";
var EXP_ZH_NOTE = "", EXP_CHEM_NOTE = "", EXP_EN_NOTE = "";
var DATA_READY = false;
function reasonFor(q, optText, isCorrect, origIdx){ return q.reasons[origIdx]; }

function plan4(cats){
  var rows=[[3,2,2,2],[2,3,2,2],[2,2,3,2],[2,2,2,3],[2,2,2,3]];
  return rows.map(function(r,bi){ var o={boss:bi}; cats.forEach(function(c,i){ o[c]=r[i]; }); return o; });
}
function bosses4(cats,taunts){
  var bc=[cats[0],cats[1],cats[2],cats[3],cats[0]];
  return BOSSES.map(function(b,i){ var c={}; for(var k in b) c[k]=b[k]; c.cat=bc[i]; c.taunt=taunts[i]; return c; });
}
function validSubject(x){ return SUBJ_KEYS.indexOf(x) >= 0 ? x : "chinese"; } /* 白名單：__proto__/constructor/toString 等繼承屬性不得當合法科目（DV11-01） */
function confOf(subj){
  var c = ALL_CONFS[validSubject(subj)];
  if(!c.bank){ if(c.key==="english"){ c.bank = ECATS; c.info = ECAT_INFO; } else if(c.key==="chem"){ c.bank = CCATS; c.info = CCAT_INFO; } else { c.bank = CATS; c.info = CAT_INFO; } }
  if(!c.plan) c.plan = (c.key==="english") ? BLOCK_PLAN_EN : (c.key==="chem" ? BLOCK_PLAN_CHEM : BLOCK_PLAN);
  return c;
}
function catInfo(cat){ return CAT_INFO[cat] || ECAT_INFO[cat] || CCAT_INFO[cat] || BCAT_INFO[cat] || HCAT_INFO[cat] || GCAT_INFO[cat] || PCAT_INFO[cat] || MCAT_INFO[cat] || {name:cat}; }
function runSubject(){ return S ? validSubject(S.subject) : "chinese"; }
function runExpKey(){ return confOf(runSubject()).expKey; }
function minionsFor(subj){ /* C2：國文用國文小怪、英文用英文小怪、其餘六科用中性版 genericMinions（缺欄位時退回 MINIONS 不崩） */
  if(subj==="english") return EN_MINIONS;
  if(subj==="chinese") return MINIONS;
  return GENERIC_MINIONS.length ? GENERIC_MINIONS : MINIONS;
}

/* ================= 遊戲引擎 ================= */
var $ = function(id){ return document.getElementById(id); };
var MAX_HEARTS = 5, TOTAL_Q = 50;
var S = null;
/* 鏡頭狀態機（stage2 Spec §2）：IDLE 非戰鬥畫面 / ANSWERING 作答中（含小白板檢視）/
   REVIEWING 已作答鎖定（特效、結算、逐選項解析閱讀）/ ADVANCING 明確推進的瞬時轉移。
   ANSWERING 與 REVIEWING 期間程式捲動 0 次、地圖 transform/marker/路線不動；
   僅 ADVANCING 落地可一次瞬時定位到頂並推進地圖。不進存檔、不進 S。 */
var cameraState = "IDLE";
/* 離開二段確認重置（DV4-S2-01）：quitArmed/quitTimer 宣告在檔案後段（var 提升），
   本函數只在使用者推進（runNextAction/startStage/startPractice 守衛通過後）時被呼叫，
   那時宣告早已執行；重置文字/樣式/timer，避免 armed 狀態跨題殘留到下一題。 */
function resetQuitArmed(){
  quitArmed = false;
  if(quitTimer) clearTimeout(quitTimer);
  quitTimer = null;
  var b = $("btn-quit");
  if(b){ b.textContent = "離開"; b.classList.remove("danger"); }
}
var soundOn = true;
var audioCtx = null;

function shuffle(a){ a=a.slice(); for(var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=a[i];a[i]=a[j];a[j]=t; } return a; }
function esc(s){ return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;"); }
function show(id){
  ["screen-start","screen-chapter","screen-journey","screen-game","screen-end"].forEach(function(x){ $(x).classList.toggle("hidden", x!==id); });
  if(id==="screen-start") updateSaveUI();
  renderExpBars();
  if(window.frierenScreen) frierenScreen(id);
  /* ADVANCING 落地唯一定位點：瞬時到頂（不用 smooth 長滑行，Spec §2.3-2）；
     screen-game 的 ANSWERING/REVIEWING 由 renderBattle 落地設定，不在此誤判還原的已結算題 */
  window.scrollTo(0,0);
  if(id!=="screen-game") cameraState = "IDLE";
}
function tone(freq, dur, delay, type){
  if(!soundOn) return;
  try{
    if(!audioCtx) audioCtx = new (window.AudioContext||window.webkitAudioContext)();
    if(audioCtx.state==="suspended") audioCtx.resume();
    var t = audioCtx.currentTime + (delay||0);
    var o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type||"sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(.16,t); g.gain.exponentialRampToValueAtTime(.001,t+dur);
    o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t+dur);
  }catch(e){}
}
function sfx(name){
  if(name==="correct"){ tone(660,.14,0,"triangle"); tone(880,.18,.09,"triangle"); tone(1320,.22,.18,"triangle"); }
  else if(name==="wrong"){ tone(220,.25,0,"sawtooth"); tone(155,.32,.1,"sawtooth"); }
  else if(name==="boss"){ tone(196,.4,0,"sawtooth"); tone(196,.4,.45,"sawtooth"); tone(262,.55,.9,"sawtooth"); }
  else if(name==="heal"){ tone(880,.16,0,"sine"); tone(1175,.2,.12,"sine"); tone(1568,.3,.24,"sine"); }
  else if(name==="win"){ [523,659,784,1047,1319].forEach(function(f,i){ tone(f,.3,i*.14,"triangle"); }); }
  else if(name==="lose"){ [392,330,262,196].forEach(function(f,i){ tone(f,.34,i*.17,"triangle"); }); }
}

/* ---- 首頁 ---- */
var homeSubject = "chinese";
function buildStart(){
  if(!DATA_READY) return; /* 載入完成前不碰 ALL_CONFS，避免 confOf 讀 undefined.bank（DV1-01） */
  /* 科目卡已選狀態同步（含 aria-pressed，DV30/39）：boot 首次 buildStart 也正確，
     不只靠 index.html 初始屬性或 setHomeSubject 切換路徑。 */
  SUBJ_KEYS.forEach(function(k){ var b = $(SUBJ_BTNS[k]); if(b){ b.classList.toggle("sel", homeSubject===k); b.setAttribute("aria-pressed", homeSubject===k ? "true" : "false"); } });
  var conf = confOf(homeSubject), bank = conf.bank, info = conf.info;
  $("hero-title").textContent = "一段追憶之旅";
  var _tx = {chinese:[HERO_ZH_SUB,MIX_ZH_LEAD,EXP_ZH_NOTE], english:[HERO_EN_SUB,MIX_EN_LEAD,EXP_EN_NOTE], chem:[HERO_CHEM_SUB,MIX_CHEM_LEAD,EXP_CHEM_NOTE]}[homeSubject] || [conf.hero, conf.mix, conf.expNote];
  $("hero-sub").textContent = _tx[0];
  $("mix-lead").textContent = _tx[1];
  var enote = $("exp-note"); if(enote) enote.innerHTML = _tx[2] + (testMode ? ' <b class="tm-on">測試模式開啟中：第一關魔王門檻改為 1 分。</b>' : '');
  var mg = $("mix-grid");
  mg.classList.toggle("mix-en", homeSubject==="english");
  mg.innerHTML = conf.cats.map(function(k){
    var ci = info[k];
    return '<div class="mix-card'+(ci.per>=15?' hot':'')+'"><div class="pct">'+ci.pct+'</div><h3>'+ci.name+' · 每局 '+ci.per+' 題</h3><p>'+ci.desc+'</p><div class="mix-bar"><i style="width:'+ci.per*2+'%"></i></div><p style="margin-top:8px">題庫共 '+bank[k].length+' 題</p></div>';
  }).join("");
  $("boss-roster").innerHTML = conf.bosses.map(function(b){
    return '<div class="boss-card'+(b.id==="fake"?' final':'')+'">'+bossArtHTML(b,'boss-img','boss-art5')
      + '<div class="boss-txt"><div class="boss-when">第 '+b.stage+' 題 · 魔王戰</div>'
      + '<div class="name">'+esc(b.name)+'</div><div class="title">'+esc(b.title)+'</div>'
      + '<div class="boss-place-line">出沒地點：'+(b.place ? esc(b.place) : '待確認')+'</div>'
      + (b.stage===STAGE1_BOSS_STAGE ? '<div class="boss-place-line">挑戰條件：'+(subjectName(conf.expKey) + '經驗 ')+(testMode ? '1' : '10')+' 分'+(testMode ? '（測試模式）' : '')+' · 第一關頭銜：九級魔法使</div>' : '')
      + '</div></div>';
  }).join("");
  /* C1 彩蛋卡依科更新：缺 egg 欄位時 fallback 中性文案，不得殘留上一科 */
  var egg = (conf.egg && conf.egg.name && conf.egg.desc) ? conf.egg
    : {name:"寶箱怪", desc:"闖關途中會隨機現身的寶箱書，答對才放你走。"};
  var eggName = $("egg-name"), eggDesc = $("egg-desc");
  if(eggName) eggName.textContent = egg.name;
  if(eggDesc) eggDesc.textContent = egg.desc;
  if(conf.foot){
    $("bank-foot").textContent = conf.foot;
  } else if(homeSubject==="chem"){
    var ctotal = CCATS.mat.length + CCATS.rxn.length + CCATS.acid.length + CCATS.org.length;
    $("bank-foot").textContent = "化學題庫共 " + ctotal + " 題：物質與原子 " + CCATS.mat.length + " 題、化學反應與計量 " + CCATS.rxn.length + " 題、酸鹼鹽 " + CCATS.acid.length + " 題、氧化還原・電化學・有機 " + CCATS.org.length + " 題，難、易各半（難 300 題、易 300 題）。範圍嚴格限國中八、九年級理化化學部分，不含高中化學（平衡常數、氧化數計算、體積莫耳濃度等），題目皆為自創，不使用會考原題。每題附解析與四個選項的逐項理由。";
  } else if(homeSubject==="english"){
    var etotal = ECATS.phr.length + ECATS.ten.length + ECATS.gra.length;
    $("bank-foot").textContent = "英文題庫共 " + etotal + " 題：片語 " + ECATS.phr.length + " 題、時態 " + ECATS.ten.length + " 題、文法 " + ECATS.gra.length + " 題，難、易各半。題型仿國中會考英文設計，取材自雪薇英文與國中英文文法解惑的範圍：國中 1200 單字、可數名詞、現在完成式、被動語態等，題目皆為自創，不使用會考原題。每題附解析與四個選項的逐項理由。";
  } else {
    var total = CATS.wen.length + CATS.zi.length + CATS.ti.length + CATS.yue.length;
    $("bank-foot").textContent = "題庫共 " + total + " 題：文言文 " + CATS.wen.length + " 題、題詞・對聯 " + CATS.ti.length + " 題、字音字形與成語 " + CATS.zi.length + " 題、白話文閱讀測驗 " + CATS.yue.length + " 題。題型仿 111 年教育會考國文設計（字音字形、詞語成語、文言字義句意與斷句、現代文閱讀與推論、圖表題、題組閱讀、對聯題詞場合判斷、修辭判斷），題目與素材皆為自創，不使用會考原題。每題附解析與四個選項的逐項理由。";
  }
}
var SUBJ_BTNS = {chinese:"subj-zh", english:"subj-en", chem:"subj-chem", bio:"subj-bio", his:"subj-his", geo:"subj-geo", phy:"subj-phy", math:"subj-math"};
var CONT_BTNS = {chinese:"btn-continue", english:"btn-continue-en", chem:"btn-continue-chem", bio:"btn-continue-bio", his:"btn-continue-his", geo:"btn-continue-geo", phy:"btn-continue-phy", math:"btn-continue-math"};
function setHomeSubject(subj){
  /* 首頁隱藏（遊戲中）時科目卡 dispatch 忽略（DV25 D3）：不得切科、更不得
     invalidatePendingAnswer 弄掉進行中的作答。boot/buildStart 不經此函數，
     首頁正常路徑 screen-start 可見，不受影響。 */
  var ss = $("screen-start");
  if(ss && ss.classList.contains("hidden")) return;
  invalidatePendingAnswer(); /* 切科使舊作答 timer 失效，不得跨科結算（DV4-03） */
  homeSubject = validSubject(subj);
  SUBJ_KEYS.forEach(function(k){ var b = $(SUBJ_BTNS[k]); if(b){ b.classList.toggle("sel", homeSubject===k); b.setAttribute("aria-pressed", homeSubject===k ? "true" : "false"); } });
  if(!DATA_READY) return; /* 先記下選擇，載入完成後 boot 的 buildStart 會套用（DV14-D1） */
  buildStart();
  updateSaveUI();
}
/* ---- 首頁 CTA 收斂（stage2 Spec §3）：單一主按鈕＋科目卡存檔徽章 ----
   updateSaveUI 在 vendor_core/storage.js（本輪不改），app.js 載入在其後，故外層包裝：
   先呼叫原函數（8 顆舊繼續按鈕文字/btn-start/save-status 明細照常產生），再 syncHomeCTA 做呈現收斂。
   sync 讀舊按鈕 hidden/文字判定存檔（不重讀存檔、與 vendor 判定永遠一致）。
   舊按鈕保留 DOM/id，僅在包裝成功後加 cta-compact class 以 CSS 隱藏（漸進增強：
   app.js 載入失敗時舊按鈕牆仍可用；sync 單次失敗移除 class，舊牆立刻回來）。 */
function ensureSaveBadges(){
  SUBJ_KEYS.forEach(function(k){
    var b = $(SUBJ_BTNS[k]); if(!b) return;
    var badge = null;
    for(var i=0;i<b.childNodes.length;i++){
      var n = b.childNodes[i];
      if(n.nodeType===1 && n.classList && n.classList.contains("save-badge")) badge = n;
    }
    if(!badge){
      badge = document.createElement("span");
      badge.className = "save-badge hidden";
      badge.setAttribute("aria-hidden","true");
      b.appendChild(badge);
    }
  });
}
function syncHomeCTA(){
  var main = $("btn-continue-main");
  if(!DATA_READY){ if(main){ main.classList.add("hidden"); main.textContent = ""; } return; }
  ensureSaveBadges();
  var info = {}; /* k -> {has, stage, text}，取自 vendor 剛寫好的舊按鈕 */
  SUBJ_KEYS.forEach(function(k){
    var btn = $(CONT_BTNS[k]);
    var has = !!(btn && !btn.classList.contains("hidden"));
    var m = has ? /第\s*(\d+)\s*題/.exec(btn.textContent || "") : null;
    info[k] = {has:has, stage:m ? parseInt(m[1],10) : null, text:has ? btn.textContent : ""};
    var sb = $(SUBJ_BTNS[k]);
    if(sb){
      for(var i=0;i<sb.childNodes.length;i++){
        var n = sb.childNodes[i];
        if(n.nodeType===1 && n.classList && n.classList.contains("save-badge")){
          n.textContent = has && info[k].stage!=null ? ("第 " + info[k].stage + " 題") : "";
          /* 空徽章不顯示（DV30/38）：有存檔但解析不到題號時也不留空膠囊 */
          n.classList.toggle("hidden", !(has && info[k].stage!=null));
        }
      }
      if(has) sb.setAttribute("aria-label", confOf(k).name + "，有存檔" + (info[k].stage!=null ? "，第 " + info[k].stage + " 題" : ""));
      else if(sb.removeAttribute) sb.removeAttribute("aria-label");
    }
  });
  var sel = info[homeSubject] || {has:false};
  if(main){
    if(sel.has){ main.textContent = sel.text; main.classList.remove("hidden"); main.disabled = false; }
    else { main.classList.add("hidden"); main.textContent = ""; } /* 隱藏時清文字，不殘留上一科存檔字樣（DV14 O1） */
  }
  var others = SUBJ_KEYS.filter(function(k){ return k!==homeSubject && info[k].has; });
  var cinfo = $("continue-info");
  if(cinfo && !sel.has){
    cinfo.textContent = others.length
      ? (confOf(homeSubject).name + "尚無存檔；" + others.map(function(k){ return confOf(k).name; }).join("、") + "有進行中存檔，點上方科目即可繼續")
      : "";
  } /* sel.has 時 continue-info 已由 vendor 寫存檔時間，不覆寫 */
  /* save-status 摘要：所選科目一行＋其餘有存檔科目一行摘要，完整明細收進 details（資訊不遺失） */
  var st = $("save-status");
  var anySave = SUBJ_KEYS.some(function(k){ return info[k].has; });
  if(st && anySave){
    var lines = String(st.innerHTML || "").split("<br>");
    var detailLines = lines.slice(0, SUBJ_KEYS.length);
    var extraLines = lines.slice(SUBJ_KEYS.length).filter(function(x){ return x; });
    var selIdx = SUBJ_KEYS.indexOf(homeSubject);
    var html = detailLines[selIdx] || "";
    if(others.length){
      html += "<br>其他進行中存檔：" + others.map(function(k){
        return esc(confOf(k).name) + (info[k].stage!=null ? "第 " + info[k].stage + " 題" : "");
      }).join("、") + "（點上方科目卡切換後即可繼續）。";
    }
    html += '<details class="save-details"><summary>查看各科存檔明細</summary>' + detailLines.join("<br>") + "</details>";
    if(extraLines.length) html += extraLines.join("<br>");
    st.innerHTML = html;
  } /* 無存檔時維持 vendor 現況文案 */
  document.documentElement.classList.add("cta-compact");
}
(function installHomeCTA(){
  if(typeof updateSaveUI !== "function") return;
  var origUpdateSaveUI = updateSaveUI;
  updateSaveUI = function(){
    origUpdateSaveUI(); /* 原函數先跑，例外不吞 */
    try{ syncHomeCTA(); }
    catch(e){
      /* 呈現層失敗不得讓主 CTA 與舊按鈕同時消失：撤下收斂 class，舊按鈕牆回來 */
      document.documentElement.classList.remove("cta-compact");
      var main = $("btn-continue-main"); if(main) main.classList.add("hidden");
    }
  };
  var main = $("btn-continue-main");
  if(main) main.addEventListener("click", function(){
    if(!DATA_READY) return; /* 載入前守門，同舊繼續按鈕 */
    var ss = $("screen-start");
    if(ss && ss.classList.contains("hidden")) return; /* 首頁隱藏（遊戲中）dispatch 忽略（DV25 D1） */
    var btn = $(CONT_BTNS[homeSubject]);
    if(!btn || btn.classList.contains("hidden")){ updateSaveUI(); return; } /* 存檔剛被清除的競態：只刷新不動作 */
    cameraState = "ADVANCING"; /* 明確推進：委派既有繼續路徑（守門/損壞訊息/resumeSave 全沿用） */
    btn.click();
    if(!$("screen-start").classList.contains("hidden")) cameraState = "IDLE"; /* 未能進入（如存檔損壞）留在首頁 */
  });
})();

/* 測試模式開關 UI：只切換記憶體裡的 testMode，不寫入存檔；切換後重繪首頁文字（經驗說明、魔王名單挑戰條件） */
function renderTestMode(){
  var btn = $("btn-testmode"), st = $("testmode-status");
  if(btn){
    btn.textContent = testMode ? "關閉測試模式" : "開啟測試模式";
    btn.classList.toggle("tm-on-btn", testMode);
  }
  if(st){
    st.innerHTML = testMode
      ? '<b class="tm-on">測試模式開啟中</b>——每一關打完 <b>1 隻小怪</b>就直接挑戰該關魔王，全破只要 5 隻小怪＋5 位魔王、共 <b>10 題</b>；第一關魔王門檻同時降為 <b>1 分</b>，打贏第一隻小怪就能挑戰莫爾加。'
      : '測試模式目前<b>關閉</b>：第一關魔王莫爾加需要該科經驗 <b>10 分</b>才能挑戰。';
  }
  buildStart();
}

/* ---- 組卷：五段 ×（9 題＋魔王題） ---- */
/* 每關 10 題的難題數（含魔王題）：第 1 關 2 題遞增到第 5 關 10 題（全難）。
   魔王題一律出難題，占該關難題配額的 1 題，其餘分配在 9 題小怪題裡。 */
var STAGE_HARD = [2, 4, 6, 8, 10];
function buildDeck(subject){
  var conf = confOf(subject);
  var used = {};
  conf.cats.forEach(function(c){ used[c] = {}; });
  function pick(cat, diff){
    var pool = conf.bank[cat];
    var avail = [], fallback = [];
    for(var i=0;i<pool.length;i++){
      if(used[cat][i]) continue;
      if(!diff || pool[i].diff===diff) avail.push(i); else fallback.push(i);
    }
    var src = avail.length ? avail : fallback;
    var idx = src[Math.floor(Math.random()*src.length)];
    used[cat][idx] = true;
    return pool[idx];
  }
  var deck = [];
  conf.plan.forEach(function(plan, bi){
    /* 先把這一關 9 個小怪題的類別欄位洗牌，前 (STAGE_HARD[bi]-1) 個欄位出難題，其餘出易題 */
    var slots = [];
    conf.cats.forEach(function(cat){
      for(var n=0;n<plan[cat];n++) slots.push(cat);
    });
    slots = shuffle(slots);
    var hardLeft = STAGE_HARD[bi] - 1;
    var normals = slots.map(function(cat){
      var diff = "easy";
      if(hardLeft > 0){ diff = "hard"; hardLeft--; }
      return pick(cat, diff);
    });
    normals = shuffle(normals);
    normals.forEach(function(q){ deck.push({q:q, boss:false}); });
    var b = conf.bosses[plan.boss];
    deck.push({q:pick(b.cat, "hard"), boss:true, bossIdx:plan.boss});
  });
  return {deck:deck, pick:pick};
}

/* ---- 開局 ---- */
function startRun(subject){
  if(!DATA_READY) return; /* 載入前/載入失敗不開局、也不清存檔（DV20-D1） */
  cameraState = "ADVANCING";
  invalidatePendingAnswer(); /* 重開使舊作答 timer 失效 */
  var built = buildDeck(subject);
  S = { deck:built.deck, pick:built.pick, subject:validSubject(subject), stage:1, hearts:3, score:0,
        correct:0, wrong:0, streak:0, bestStreak:0, bossesDown:0,
        startMageBest:(loadRecords().mageBest||0),
        wrongList:[], wrongCatsRun:{}, bossAttempt:0, answered:false, current:null, nextAction:null,
        gainHeart:false, bossIntroStage:0, journeyKey:-1, previewMinion:null,
        exp:defaultExp(), practice:false, retest:null,
        startedAt:Date.now(), stageStartAt:Date.now(), bossTimes:{}, totalMs:0,
        phase:"journey", chosenIdx:-1, lastPts:0, lastHealed:false, battleMinion:null };
  enterJourney();
}
function curEntry(){ return S.deck[S.stage-1]; }
function isBossStage(){ return S.stage % 10 === 0; }
function bossOfStage(){ return confOf(runSubject()).bosses[S.stage/10 - 1]; }

function showBossIntro(){
  var b = bossOfStage();
  S.bossIntroStage = S.stage;
  $("ch-kicker").textContent = "第 " + S.stage + " 題 · 魔王戰" + (b.id==="fake" ? " · 最終決戰" : "");
  $("ch-title").textContent = b.name;
  $("ch-desc").textContent = "前 " + (S.stage-1) + " 題過關斬將，現在擋在面前的是" + b.title + "。魔王題是「" + catInfo(b.cat).name + "」的綜合陷阱題（" + (b.id==="fake" ? 1000 : 500) + " 分），答對回 1 滴血；答錯扣 1 滴血並換一題再戰，不會跳關。目前血量 ♥×" + S.hearts + "、分數 " + S.score + "。"
    + (S.stage===STAGE1_BOSS_STAGE ? " 第一關挑戰條件：" + subjectName(runExpKey()) + "經驗需滿 " + bossGate().need + " 分（目前 " + ((S.exp&&S.exp[runExpKey()])||0) + " 分）" + (testMode ? "——測試模式開啟中，門檻已降為 1 分" : "") + "，第一關頭銜「" + STAGE1_TITLE + "」。" : "");
  $("ch-boss-visual").innerHTML = bossArtHTML(b,'boss-thumb','boss-thumb-wrap');
  $("ch-boss-name").textContent = b.name;
  $("ch-boss-sub").textContent = b.taunt;
  sfx("boss");
  if(window.frierenBoss) frierenBoss(true, true);
  cameraState = "ADVANCING";
  show("screen-chapter");
}

/* 小怪圖：10 隻去背新圖；圖片載入失敗時退回內建手繪造型，不出現破圖 */
function minionArtHTML(m, cls){
  if(m && m.img) return '<img class="'+cls+'" src="'+m.img+'" alt="'+esc(m.name)+'" onerror="minionImgFallback(this,\''+(m.kind||"slime")+'\',\''+(m.color||"#4dabf7")+'\')">';
  return monsterSVG(m ? m.kind : "slime", m ? m.color : "#4dabf7", false);
}
window.minionImgFallback = function(img, kind, color){
  var holder = document.createElement("span");
  holder.innerHTML = monsterSVG(kind, color, false);
  if(img.parentNode && holder.firstChild) img.parentNode.replaceChild(holder.firstChild, img);
};

/* ---- 旅程：先在地圖上移動到該點，秀出怪物小圖，點「迎敵」才開戰 ---- */
function journeyKeyNow(){ return S.stage*100 + S.bossAttempt; }
function enterJourney(){
  if(!S) return;
  cameraState = "ADVANCING"; /* 明確推進：show 落地 IDLE，定位只捲一次 */
  S.nextAction = null; /* 進旅程後舊的「下一題」動作不得再被觸發（DV5-D3） */
  if(S.stage > TOTAL_Q) S.stage = TOTAL_Q;
  if(S.stage < 1) S.stage = 1;
  S.journeyKey = journeyKeyNow();
  var boss = isBossStage();
  var b = boss ? bossOfStage() : null;
  if(!boss && !S.previewMinion){ var pml = minionsFor(S.subject); S.previewMinion = pml[Math.floor(Math.random()*pml.length)]; }
  var m = boss ? null : S.previewMinion;
  if(S.subject==="english") ensureEnSpeech("j"+S.stage+"-"+S.bossAttempt, m);
  var placeName = "", placeFull = "", placeDesc = "";
  if(boss){ placeName = b.place; placeFull = b.placeFull; placeDesc = b.placeDesc; }
  else if(S.stage===1){ placeName = START_STOP.name; placeFull = START_STOP.placeFull; placeDesc = START_STOP.placeDesc; }
  $("jv-kicker").textContent = "第 " + S.stage + " 題" + (boss ? (S.stage===50 ? " · 最終魔王戰" : " · 魔王戰") : " · 小怪戰") + (placeName ? " · " + placeName : "");
  $("jv-title").textContent = boss ? ("魔王守關：" + b.name) : (S.stage===1 ? "從晨曦王都出發" : "抵達第 " + S.stage + " 站");
  if(boss){
    $("jv-visual").innerHTML = bossArtHTML(b,'jv-thumb','jv-thumb-wrap');
    $("jv-name").textContent = b.name;
    $("jv-sub").textContent = b.title;
    $("jv-place").textContent = placeFull ? ("出沒地點：" + placeFull) : "出沒地點：待確認";
    $("jv-taunt").textContent = S.subject==="english" ? enSpeechText() : (S.bossAttempt>0 ? "「還沒倒下嗎？那就再接一題。」" : b.taunt);
    $("jv-desc").textContent = (placeDesc ? placeDesc + " " : "") + "魔王題是「" + catInfo(b.cat).name + "」的綜合陷阱題（" + (S.stage===50 ? 1000 : 500) + " 分），答對回 1 滴血；答錯扣 1 滴血並換一題再戰，不會跳關。目前血量 ♥×" + S.hearts + "、分數 " + S.score + "。";
    sfx("boss");
  } else {
    $("jv-visual").innerHTML = '<span class="jv-thumb-wrap">' + minionArtHTML(m, "jv-thumb minion-thumb") + '</span>';
    $("jv-name").textContent = m.name;
    $("jv-sub").textContent = m.title;
    $("jv-place").textContent = placeFull ? ("目前位置：" + placeFull) : "";
    $("jv-taunt").textContent = S.subject==="english" ? enSpeechText() : m.taunt;
    $("jv-desc").textContent = placeDesc ? placeDesc : "小芙莉蓮已經飛到這一站——先看清楚擋路的是誰，準備好再點「迎敵」開戰。";
  }
  $("btn-fight").textContent = boss ? (S.stage===50 ? "迎敵 · 最終決戰" : "迎敵 · 魔王戰") : "迎敵";
  /* 第一關魔王門檻：該科經驗未達 STAGE1_BOSS_REQ 時不能挑戰莫爾加，先打練習小怪補該科經驗 */
  if(boss && gateApplies()){
    var gate = bossGate();
    if(!gate.ok){
      $("jv-title").textContent = "魔王守關：" + b.name + "（經驗不足，尚未解鎖）";
      $("jv-desc").textContent = "第一關魔王莫爾加需要" + subjectName(gate.key) + "經驗 " + gate.need + " 分才能挑戰（第一關頭銜：" + STAGE1_TITLE + "）。你目前的" + subjectName(gate.key) + "經驗是 " + gate.have + "／" + gate.need + "，還差 " + gate.missing + " 分——其他科目的經驗不列入這個科目的第一關挑戰條件。先點下方按鈕挑戰練習小怪：每打贏一隻 +1 " + subjectName(gate.key) + "經驗（練習戰不計入 50 題進度、不計分，答錯一樣扣 1 滴血），補滿 " + gate.need + " 分就能回來迎戰魔王。";
      $("jv-taunt").textContent = "「經驗未滿，也想挑戰我？先去把" + subjectName(gate.key) + "經驗練滿再來。」";
      $("btn-fight").textContent = "挑戰練習小怪（" + subjectName(gate.key) + " " + gate.have + "／" + gate.need + " · 還差 " + gate.missing + " 分）";
    } else {
      $("jv-desc").textContent += " " + subjectName(gate.key) + "經驗已達 " + gate.have + "／" + gate.need + "，第一關挑戰條件達成，可以迎戰魔王！";
    }
    if(testMode) $("jv-desc").textContent += " 【測試模式開啟中：第一關魔王門檻 1 分】";
  }
  renderExpBars();
  if(window.frierenBoss) frierenBoss(boss, boss);
  show("screen-journey");
  if(window.journeyToStage){
    var st = S.stage;
    setTimeout(function(){ journeyToStage(st); }, 80);
  }
  S.phase = "journey";
  saveGame(false);
  /* 不再尾端重複定位捲動：show("screen-journey") 已瞬時定位一次（Spec S2 刪除） */
}

/* ---- 出題 ---- */
function startStage(){
  /* 守衛 return 不動 cameraState（DV1/4/5/7/24/25/28）：handler 不再預設 ADVANCING，
     連點/dispatch 時 ANSWERING/REVIEWING 原樣保留，renderHUD 地圖閘門不被繞過；
     enterJourney 分支由 enterJourney→show 落地 IDLE。 */
  if(!S) return;
  if(S.phase === "battle" || S.phase === "answered") return; /* 已在戰鬥中：迎敵連點/隱藏按鈕 dispatch 不得重洗選項或重置作答（DV4-04） */
  if(S.journeyKey !== journeyKeyNow()){ enterJourney(); return; }
  /* 第一關魔王門檻未達標時，不進魔王戰，退回門前提示還差幾分 */
  if(isBossStage() && gateApplies() && !bossGate().ok){ enterJourney(); return; }
  cameraState = "ADVANCING"; /* 守衛通過才進 ADVANCING；renderBattle 落地 ANSWERING */
  resetQuitArmed();
  S.practice = false;
  S.answered = false; S.nextAction = null; S.chosenIdx = -1; S.lastPts = 0; S.lastHealed = false;
  var entry = curEntry();
  var raw = entry.q;
  var order = shuffle([0,1,2,3]);
  var origTexts = [raw.correct, raw.wrong[0], raw.wrong[1], raw.wrong[2]];
  var opts = order.map(function(oi){
    return { text:origTexts[oi], isCorrect:oi===0, reason:reasonFor(raw, origTexts[oi], oi===0, oi) };
  });
  S.current = { q:raw.q, answer:raw.correct, explain:raw.explain, tag:raw.tag, cat:raw.cat,
                options:opts, boss:entry.boss, bossObj:entry.boss ? confOf(runSubject()).bosses[entry.bossIdx] : null };
  if(entry.boss){ S.battleMinion = null; }
  else { var bml = minionsFor(S.subject); S.battleMinion = S.previewMinion || bml[Math.floor(Math.random()*bml.length)]; S.previewMinion = null; }
  if(S.subject==="english") ensureEnSpeech("j"+S.stage+"-"+S.bossAttempt, entry.boss ? null : S.battleMinion);
  S.phase = "battle";
  renderBattle();
  saveGame(false);
}
/* ---- 練習戰：第一關門前補經驗用，不計入 50 題進度、不計分；答對 +1 該科經驗（國文區加國文、英文區加英文），答錯扣 1 滴血 ---- */
function startPractice(){
  /* 同 startStage：守衛 return 不動 cameraState，守衛通過才進 ADVANCING */
  if(!S) return;
  if(S.phase === "battle") return; /* 練習戰進行中不得重抽題（迎敵連點防護） */
  if(S.phase === "answered" && !S.practice) return; /* 只有練習戰結算後的「再戰一隻」可由 answered 進練習 */
  cameraState = "ADVANCING";
  resetQuitArmed();
  S.practice = true;
  S.answered = false; S.nextAction = null; S.chosenIdx = -1; S.lastPts = 0; S.lastHealed = false;
  var cats = confOf(runSubject()).cats;
  var raw = S.pick(cats[Math.floor(Math.random()*cats.length)]);
  var order = shuffle([0,1,2,3]);
  var origTexts = [raw.correct, raw.wrong[0], raw.wrong[1], raw.wrong[2]];
  var opts = order.map(function(oi){
    return { text:origTexts[oi], isCorrect:oi===0, reason:reasonFor(raw, origTexts[oi], oi===0, oi) };
  });
  S.current = { q:raw.q, answer:raw.correct, explain:raw.explain, tag:raw.tag, cat:raw.cat,
                options:opts, boss:false, bossObj:null, practice:true };
  S.battleMinion = minionsFor(S.subject)[Math.floor(Math.random()*minionsFor(S.subject).length)];
  if(S.subject==="english") ensureEnSpeech("practice"+(++S.enSpeechSeq||(S.enSpeechSeq=1)), S.battleMinion, true);
  S.phase = "battle";
  renderBattle();
  saveGame(false);
}
/* ================= 戰鬥背景：依題號區段隨機切換 =================
   10 張場景分五個區段、每區 2 張，越後面的區段場景越險峻；
   每進一場小怪戰（含練習戰）就從所在區段隨機抽 1 張，同一區段內每題都重新隨機。
   魔王戰不抽背景：魔王圖自帶場景，直接放大填滿戰鬥區（見 renderBattle）。 */
function arenaSegIdx(stage){
  var st = stage || 1;
  if(st < 1) st = 1;
  if(st > 50) st = 50;
  return Math.ceil(st / 10) - 1;
}
function pickArenaBg(){
  var seg = arenaSegIdx(S ? S.stage : 1);
  var list = ARENA_BGS[seg];
  var pick = list[Math.floor(Math.random() * list.length)];
  var img = $("arena-bg");
  if(img){
    img.src = pick.src;
    img.alt = "戰鬥背景（第 " + (seg * 10 + 1) + "–" + ((seg + 1) * 10) + " 題）：" + pick.alt;
  }
  /* 順手預載同區段另外一張，下一題切換時不閃白 */
  for(var i = 0; i < list.length; i++){ var pre = new Image(); pre.src = list[i].src; }
}
/* 把 S.current 畫成戰鬥畫面（開局與讀檔共用；讀檔時照存檔的選項順序還原，不重抽、不重排） */
function renderBattle(){
  cameraState = "ADVANCING"; /* 推進落地中：renderHUD 可把地圖更新到新 stage，show 可瞬時定位一次 */
  var entry = curEntry();
  var opts = S.current.options;
  var mEl = $("monster");
  var practice = !!(S.current && S.current.practice);
  var retest = !!(S.current && S.current.retest);
  var boss = entry.boss && !practice && !retest;
  /* 魔王圖自帶場景背景，魔王戰不疊隨機背景圖；小怪戰（含練習戰、錯題重考）才抽同區段背景 */
  var bgImg = $("arena-bg");
  if(bgImg) bgImg.style.visibility = boss ? "hidden" : "";
  if(!boss) pickArenaBg();
  mEl.className = "monster" + (boss ? " boss" : "");
  $("arena").classList.toggle("boss-mode", boss);
  if(window.frierenBoss) frierenBoss(boss, false);
  $("boss-banner").classList.toggle("hidden", !boss);
  $("boss-banner").textContent = (boss && S.stage===50) ? "最 終 魔 王 戰" : "魔 王 戰";
  if(boss){
    var b = S.current.bossObj;
    mEl.innerHTML = b.img ? '<img class="portrait" src="'+b.img+'" alt="'+esc(b.name)+'立繪" style="object-position:'+(b.pos||"center 16%")+'" onerror="bossImgFallback(this,\''+b.id+'\')">' : bossSVG(b.id);
    $("m-name").textContent = b.name;
    $("m-title").textContent = b.title;
    $("m-taunt").textContent = S.subject==="english" ? enSpeechText() : (S.bossAttempt>0 ? "「還沒倒下嗎？那就再接一題。」" : b.taunt);
  } else {
    var m = S.battleMinion || minionsFor(S.subject)[Math.floor(Math.random()*minionsFor(S.subject).length)];
    S.battleMinion = m;
    mEl.innerHTML = minionArtHTML(m, "minion-img");
    $("m-name").textContent = m.name;
    $("m-title").textContent = m.title;
    $("m-taunt").textContent = S.subject==="english" ? enSpeechText() : m.taunt;
  }

  /* 英文：講話泡泡（單字卡/時態卡）就是台詞本體，m-taunt 不重複顯示同一段 */
  $("m-taunt").style.display = S.subject==="english" ? "none" : "";
  $("q-tag").textContent = "考點：" + S.current.tag;
  var diff = $("q-diff");
  diff.textContent = retest ? ("魔王關後錯題重考 · 第 " + (S.retest.idx+1) + " 題 / 共 " + S.retest.queue.length + " 題")
    : practice ? ("練習戰 · " + catInfo(S.current.cat).name + "（不計入 50 題進度）")
    : catInfo(S.current.cat).name + " · 第 " + S.stage + " 題 / 共 50 題" + (boss ? " · 魔王題" : "");
  diff.className = "chip" + (boss ? " diff-boss" : "");
  $("q-points").textContent = retest ? ("錯題還剩 " + S.wrongList.length + " 題 · 純複習：不計分 · 答錯不扣血")
    : practice ? ("答對 +1 " + subjectName(subjectOfCat(S.current.cat)) + "經驗 · 不計分")
    : boss ? (S.stage===50 ? "1000 分 · 回 1 滴血" : "500 分 · 回 1 滴血") : "100 分" + (S.streak>=2 ? " · 連對加成中" : "");
  $("q-text").innerHTML = esc(S.current.q).replace(/____/g,'<span class="blank">＿＿＿＿</span>');
  var letters = ["A","B","C","D"];
  $("q-options").innerHTML = opts.map(function(o,i){
    return '<button class="opt" data-i="'+i+'"><span class="letter">'+letters[i]+'</span><span>'+esc(o.text)+'</span></button>';
  }).join("");
  Array.prototype.forEach.call(document.querySelectorAll(".opt"), function(btn){
    btn.addEventListener("click", function(){ answer(parseInt(btn.getAttribute("data-i"),10)); });
  });
  $("fx").className = "fx";
  $("magic-fx").className = "magic-fx";
  var msh = $("monster-shield"); if(msh) msh.classList.remove("show");
  $("feedback").className = "feedback";
  $("next-row").classList.add("hidden");
  renderHUD();
  show("screen-game");
  /* 落地定狀態：還原已結算題（phase answered / answered）進 REVIEWING，其餘 ANSWERING；
     之後解析閱讀/小白板檢視期間程式捲動 0 次、地圖零觸碰 */
  cameraState = (S.answered || S.phase==="answered") ? "REVIEWING" : "ANSWERING";
}


/* ================= 高中英文單字 3000（難易各 1500） =================
   範圍：台灣高中英文參考字彙（大考中心 Level 1–6，學測常用 4500 字範圍內選 3000）
   分級：easy＝基礎常用（約 Level 1–3），hard＝進階（約 Level 4–6）
   格式：單字|詞性|中文|例句|例句翻譯|e/h */
function pickHsVocab(){
  var stage = (typeof S!=="undefined" && S && S.stage) ? S.stage : 1;
  var pool = stage<=20 ? HS_VOCAB_EASY : (stage<=30 ? HS_VOCAB : HS_VOCAB_HARD);
  for(var t=0;t<60;t++){
    var v = pool[Math.floor(Math.random()*pool.length)];
    if(!hsVocabSeen[v[0]]){ hsVocabSeen[v[0]]=1; return v; }
  }
  hsVocabSeen = {};
  var v2 = pool[Math.floor(Math.random()*pool.length)];
  hsVocabSeen[v2[0]]=1; return v2;
}
/* 英文講話泡泡：每題隨機二選一（高中單字／時態解析台詞，約 50/50），
   在迎戰小卡時就決定並固定，戰鬥與擊敗後顯示同一段，不因 renderHUD/答題重抽。 */
function ensureEnSpeech(key, minion, force){
  if(!S) return null;
  if(!force && S.enSpeech && S.enSpeechKey===key) return S.enSpeech;
  var kind = Math.random()<0.5 ? "vocab" : "tense";
  if(kind==="vocab"){
    S.enSpeech = {kind:"vocab", vocab:pickHsVocab()};
  } else {
    var taunt = (minion && minion.taunt) ? minion.taunt
      : EN_MINIONS[Math.floor(Math.random()*EN_MINIONS.length)].taunt;
    S.enSpeech = {kind:"tense", taunt:taunt};
  }
  S.enSpeechKey = key;
  return S.enSpeech;
}
function enSpeechText(){
  if(!S || !S.enSpeech) return "";
  if(S.enSpeech.kind==="tense") return S.enSpeech.taunt;
  var v = S.enSpeech.vocab;
  return "「高中單字・" + (v[5]==="e" ? "基礎" : "進階") + "：" + v[0] + " (" + v[1] + ") " + v[2] + " — " + v[3] + " " + v[4] + "」";
}
function renderHsVocab(){
  var card = document.getElementById("hs-vocab-card");
  if(!card) return;
  var isEn = (typeof S!=="undefined" && S && S.subject==="english");
  card.classList.toggle("hidden", !isEn);
  var arenaEl = document.getElementById("arena");
  if(arenaEl) arenaEl.classList.toggle("has-vocab", isEn);
  if(!isEn) return;
  if(!S.enSpeech) ensureEnSpeech("j"+S.stage+"-"+S.bossAttempt, S.battleMinion || S.previewMinion);
  if(S.enSpeech.kind==="tense"){
    document.getElementById("hs-vocab-level").textContent = "時態解析";
    document.getElementById("hs-vocab-word").textContent = "";
    document.getElementById("hs-vocab-pos").textContent = "";
    document.getElementById("hs-vocab-zh").textContent = "";
    document.getElementById("hs-vocab-ex").textContent = S.enSpeech.taunt;
    document.getElementById("hs-vocab-exzh").textContent = "";
    return;
  }
  var v = S.enSpeech.vocab;
  document.getElementById("hs-vocab-word").textContent = v[0];
  document.getElementById("hs-vocab-pos").textContent = v[1];
  document.getElementById("hs-vocab-level").textContent = v[5]==="e" ? "高中單字・基礎" : "高中單字・進階";
  document.getElementById("hs-vocab-zh").textContent = v[2];
  document.getElementById("hs-vocab-ex").textContent = v[3];
  document.getElementById("hs-vocab-exzh").textContent = v[4];
}

function renderHUD(){
  var boss = isBossStage();
  var practice = !!(S.current && S.current.practice);
  var retest = !!(S.retest && S.current && S.current.retest);
  $("hud-chapter").textContent = retest ? "魔王關後錯題重考" : practice ? ("練習戰 · 補" + subjectName(runExpKey()) + "經驗（魔王門前）") : boss ? "魔王戰 · " + bossOfStage().name : "第 " + Math.ceil(S.stage/10) + " 段 · 小怪戰";
  $("hud-stage").textContent = retest ? ("重考第 " + (S.retest.idx+1) + " 題 / 共 " + S.retest.queue.length + " 題") : practice ? "練習戰" : "第 " + S.stage + " 題 / 50";
  var hearts = "";
  for(var i=0;i<MAX_HEARTS;i++) hearts += heartSVG(i>=S.hearts, S.gainHeart && i===S.hearts-1);
  $("hud-hearts").innerHTML = hearts;
  $("hud-hearts").setAttribute("aria-label","血量 "+S.hearts+" 滴");
  S.gainHeart = false;
  $("hud-score").textContent = S.score;
  $("hud-streak").textContent = S.streak;
  $("progress-fill").style.width = ((S.stage-1)/TOTAL_Q*100) + "%";
  $("progress-left").textContent = confOf(runSubject()).progressLeft;
  $("progress-right").textContent = "魔王：" + (confOf(runSubject()).bosses || BOSSES).map(function(b){ return b.name; }).join(" → "); /* C5：取所選科魔王，不再固定國文 BOSSES */
  renderExpBars();
  /* ANSWERING/REVIEWING 地圖閘門（Spec §2.2）：作答與解析期間跳過地圖呼叫，
     transform/marker/路線零觸碰；地圖只在 ADVANCING 落地（renderBattle）更新到新 stage。
     S.phase==="answered" 視同 REVIEWING 雙保險（ADVANCING 落地還原已結算題時允許更新一次） */
  var mapLocked = cameraState==="REVIEWING" || cameraState==="ANSWERING" || (cameraState!=="ADVANCING" && S.phase==="answered");
  if(window.updateJourneyMap && !mapLocked) updateJourneyMap(S.stage);
  renderHsVocab();
}

function showFx(kind){
  var fx = $("fx");
  fx.className = "fx";
  void fx.offsetWidth;
  if(kind==="attack"){
    $("fx-char").textContent = "破";
    $("fx-label").textContent = "筆鋒出鞘，答對了！";
    fx.className = "fx show-attack";
  } else {
    $("fx-char").textContent = "守";
    $("fx-label").textContent = "怪物擋下了這一擊！";
    fx.className = "fx show-defense";
  }
}
var MAGIC_DELAY = 950;
function showMagic(kind){
  var mf = $("magic-fx");
  mf.className = "magic-fx";
  var sh = $("monster-shield");
  if(sh) sh.classList.remove("show");
  if(kind === "defense"){
    /* 防禦魔法：六角形蜂巢盾直接罩在怪物／魔王圖案上，不蓋整個畫面 */
    if(sh){ void sh.offsetWidth; sh.classList.add("show"); }
    return;
  }
  void mf.offsetWidth;
  mf.className = "magic-fx show-" + kind;
}
/* ---- 怪物死亡動畫：把怪物圖案複製成左右兩半（各自裁切一半），中間先亮起裂痕，
   兩半再往左右裂開、下沉並淡出消失，代表怪物死亡；播完沿用原本的回饋與下一題流程 ---- */
function monsterDie(){
  var mEl = $("monster");
  if(!mEl) return;
  var content = "";
  for(var i=0;i<mEl.childNodes.length;i++){
    var n = mEl.childNodes[i];
    if(n.nodeType===1 && !(n.classList && n.classList.contains("monster-death"))) content += n.outerHTML;
  }
  if(!content){ mEl.classList.add("hit"); return; }
  var layer = document.createElement("div");
  layer.className = "monster-death";
  layer.setAttribute("aria-hidden","true");
  layer.innerHTML = '<div class="md-half md-left"><div class="md-inner">' + content + '</div></div>'
    + '<div class="md-half md-right"><div class="md-inner">' + content + '</div></div>'
    + '<div class="md-crack"></div>';
  mEl.classList.add("dying");
  mEl.appendChild(layer);
}
/* ---- 背景計時：開局就記 startedAt，每一關（10 題段落）開始時記 stageStartAt，
   不必顯示在畫面上；打贏魔王時換算該關用時，全破關再換算總時間 ---- */
var STAGE_NAMES = ["第一關","第二關","第三關","第四關","第五關"];
function fmtDur(ms){
  var s = Math.max(0, Math.round((typeof ms==="number" && isFinite(ms) ? ms : 0)/1000));
  var h = Math.floor(s/3600), m = Math.floor((s%3600)/60), sec = s%60;
  if(h>0) return h + " 小時 " + pad2(m) + " 分 " + pad2(sec) + " 秒";
  if(m>0) return m + " 分 " + pad2(sec) + " 秒";
  return sec + " 秒";
}
function dateStr(ts){
  var d = new Date(ts);
  return d.getFullYear() + "/" + (d.getMonth()+1) + "/" + d.getDate() + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
}
function reasonsHTML(cur){
  var letters = ["A","B","C","D"];
  return '<div class="r-title">逐選項解析（每個選項為什麼對／為什麼錯）</div>' + cur.options.map(function(o,i){
    return '<div class="reason '+(o.isCorrect?'ok':'no')+'"><span class="r-letter">'+letters[i]+'</span><span><span class="r-mark">'+(o.isCorrect?'✓ 正確':'✗ 錯誤')+'</span>　<b>'+esc(o.text)+'</b><br>'+esc(o.reason)+'</span></div>';
  }).join("");
}

/* ---- 作答延遲競態防護（DV4-01/02/03、DV5-D2、DV7-1） ----
   950ms 特效延遲內離開/讀取/切科/重開，舊 timer 不得撤銷答錯、雙重結算或跨科結算：
   (1) timer 帶世代號，離開/讀取/切科/重開/還原時世代+1 使舊 timer 失效；
   (2) 離開/讀取前先同步結算 pending 作答（flush），不讓已看見防禦盾的答錯被撤銷；
   (3) 作答當下先把 chosenIdx 存進既有存檔欄位（phase 仍 battle），重載後繼續闖關會
       自動結算該選擇，不需改存檔格式；結算以 current 物件身分冪等，同題只結算一次。 */
var answerGen = 0, pendingAnswer = null;
function invalidatePendingAnswer(){ answerGen++; pendingAnswer = null; }
function flushPendingAnswer(){
  if(!pendingAnswer) return;
  if(S && S === pendingAnswer.state && !$("screen-game").classList.contains("hidden")){
    resolveAnswer(pendingAnswer.idx, pendingAnswer.gen);
  } else invalidatePendingAnswer();
}
function runNextAction(){
  if(!S || !S.nextAction) return;
  resetQuitArmed(); /* 推進到下一題：離開 armed 不跨題殘留（DV4-S2-01） */
  cameraState = "ADVANCING"; /* 按下一題/Enter 明確推進：落地可瞬時定位一次＋地圖推進 */
  var fn = S.nextAction.fn;
  S.nextAction = null; /* 執行前先清除，連點/重複 dispatch 不跳題（DV4-04、DV7-2） */
  fn();
}
/* ---- 作答：先播芙莉蓮魔法特效（攻擊／防禦），再接原本的答題動畫 ---- */
function answer(i){
  if(!S || S.answered || !S.current || !S.current.options[i]) return;
  cameraState = "REVIEWING"; /* 點選項當下立即進 REVIEWING，不等 950ms 結算（Spec §2.1） */
  S.answered = true;
  S.chosenIdx = i;
  var gen = ++answerGen;
  pendingAnswer = {gen:gen, idx:i, state:S, current:S.current};
  saveGame(false); /* 先落盤已作答選擇（既有 chosenIdx 欄位），延遲內重載/離開不得撤銷 */
  var rightNow = S.current.options[i].isCorrect;
  Array.prototype.forEach.call(document.querySelectorAll(".opt"), function(b){ b.disabled = true; });
  showMagic(rightNow ? "attack" : "defense");
  /* P0（Spec §2.3-1）：REVIEWING 禁止自動捲動——不再把競技場捲回視線（舊 S3 整段移除）。
     怪物離屏時回饋由選項正誤色、verdict 文字與音效承擔，皆在玩家當下視線區；
     震動/光效等局部特效保留。 */
  var magicDelay = (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) ? 300 : MAGIC_DELAY;
  setTimeout(function(){ resolveAnswer(i, gen); }, magicDelay);
}
/* 答完一題後的下一步（即時結算與讀檔還原共用同一套規則） */
function nextLabel(){
  if(testMode && S && !isBossStage()) return "迎戰魔王 →";
  return (S.stage===9||S.stage===19||S.stage===29||S.stage===39||S.stage===49) ? "迎戰魔王 →" : "下一題";
}
function makeNextAction(right){
  var cur = S.current;
  if(cur.retest){
    var rt = S.retest;
    if(rt && rt.idx + 1 < rt.queue.length){
      return {label:"下一題重考（第 " + (rt.idx+2) + " 題 / 共 " + rt.queue.length + " 題）→", fn:function(){ S.retest.idx++; loadRetestQuestion(); }};
    }
    return {label: S.stage>=TOTAL_Q ? "重考完成，看結算 →" : "重考完成，繼續闖關 →", fn:function(){ finishRetest(); }};
  }
  if(cur.practice){
    if(right){
      if(bossGate().ok) return {label:"前往魔王門前 →", fn:function(){ S.practice = false; S.current = null; enterJourney(); }};
      return {label:"再戰一隻練習小怪（還差 " + bossGate().missing + " 分）", fn:function(){ startPractice(); }};
    }
    if(S.hearts<=0) return {label:"看結算", fn:function(){ endRun(false); }};
    return {label:"再戰一隻練習小怪", fn:function(){ startPractice(); }};
  }
  if(right){
    if(cur.boss){
      /* 打贏魔王後：錯題清單不是空的，先進「魔王關後錯題重考」，重考完才往下一關走 */
      if(S.wrongList.length) return {label:"魔王關後錯題重考（" + S.wrongList.length + " 題）→", fn:function(){ startRetest(); }};
      if(S.stage>=TOTAL_Q) return {label:"看結算", fn:function(){ endRun(true); }};
      return {label:"前往第 " + (S.stage+1) + " 題", fn:function(){ S.stage++; S.bossAttempt=0; S.stageStartAt=Date.now(); enterJourney(); }};
    }
    return {label:nextLabel(), fn:function(){ S.stage = nextStageAfterMinion(); enterJourney(); }};
  }
  if(S.hearts<=0) return {label:"看結算", fn:function(){ endRun(false); }};
  if(cur.boss) return {label:"再次挑戰魔王", fn:function(){
    S.bossAttempt++;
    var b = bossOfStage();
    S.deck[S.stage-1] = {q:S.pick(b.cat, "hard"), boss:true, bossIdx:S.stage/10-1};
    enterJourney();
  }};
  return {label:nextLabel(), fn:function(){ S.stage = nextStageAfterMinion(); enterJourney(); }};
}
/* ================= 魔王關後錯題重考 =================
   打贏魔王（第 10／20／30／40／50 題）後，若錯題清單不是空的，先把清單裡的題目
   逐題重考一次：原題目、原選項、原解析，選項順序重新打亂。
   答對 → 從錯題清單移除；答錯 → 留在清單，下一個魔王關後再重考。
   重考不計入 50 題進度、不計分、不扣血，純複習；清單是空的就直接往下一關走。 */
function startRetest(){
  if(!S) return;
  if(!S.wrongList.length){ finishRetest(); return; }
  S.retest = { queue:S.wrongList.slice(), idx:0 };
  loadRetestQuestion();
}
function loadRetestQuestion(){
  var rt = S.retest; if(!rt) return;
  cameraState = "ADVANCING";
  var entry = rt.queue[rt.idx];
  S.answered = false; S.nextAction = null; S.chosenIdx = -1; S.lastPts = 0; S.lastHealed = false;
  var opts = shuffle(entry.options.map(function(o){ return {text:o.text, isCorrect:!!o.isCorrect, reason:o.reason}; }));
  S.current = { q:entry.q, answer:entry.answer, explain:entry.explain, tag:entry.tag || "錯題重考", cat:entry.cat || "wen",
                options:opts, boss:false, bossObj:null, retest:true, retestEntry:entry };
  S.battleMinion = minionsFor(S.subject)[Math.floor(Math.random()*minionsFor(S.subject).length)];
  if(S.subject==="english") ensureEnSpeech("retest"+(++S.enSpeechSeq||(S.enSpeechSeq=1)), S.battleMinion, true);
  S.phase = "battle";
  renderBattle();
  saveGame(false);
}
function finishRetest(){
  cameraState = "ADVANCING";
  var wasFinal = S.stage >= TOTAL_Q;
  S.retest = null; S.current = null;
  if(wasFinal){ endRun(true); return; }
  S.stage++; S.bossAttempt = 0; S.stageStartAt = Date.now(); enterJourney();
}
/* 重考答對時把該題移出錯題清單：先找同一個物件，讀檔還原後改以題目內容比對 */
function removeWrongEntry(entry){
  if(!entry) return;
  var i = S.wrongList.indexOf(entry);
  if(i < 0){
    for(var k=0; k<S.wrongList.length; k++){
      var w = S.wrongList[k];
      if(w.q===entry.q && w.answer===entry.answer && w.stage===entry.stage){ i = k; break; }
    }
  }
  if(i >= 0) S.wrongList.splice(i, 1);
}
function resolveAnswer(i, gen){
  if(gen != null && gen !== answerGen) return; /* 舊世代 timer：已離開/讀取/切科/重開，不得結算到新狀態 */
  if(!S || !S.current || !S.current.options[i]) return;
  if(S._settledCurrent === S.current) return; /* 冪等：同一題只結算一次 */
  if($("screen-game").classList.contains("hidden")) return;
  S._settledCurrent = S.current;
  cameraState = "REVIEWING"; /* 結算/解析閱讀期間零捲動、地圖零觸碰 */
  S.answered = true;
  if(pendingAnswer && pendingAnswer.current === S.current) pendingAnswer = null;
  if(gen == null) answerGen++; /* 直接結算（非 timer 路徑）也要使 pending timer 失效 */
  var cur = S.current;
  var chosenOpt = cur.options[i];
  var right = chosenOpt.isCorrect;
  if(window.frierenReact) frierenReact(right ? "happy" : "sad");
  var btns = document.querySelectorAll(".opt");
  Array.prototype.forEach.call(btns, function(btn, idx){
    btn.disabled = true;
    if(cur.options[idx].isCorrect) btn.classList.add("correct");
    else if(idx===i) btn.classList.add("wrong");
    else btn.classList.add("dim");
  });
  var mEl = $("monster"), verdict = "", text = "";
  if(cur.retest){
    /* 錯題重考：不計分、不動連對、不扣血；答對移出錯題清單，答錯留著下個魔王關後再考 */
    if(right){
      removeWrongEntry(cur.retestEntry);
      showFx("attack");
      var rslash = $("slash"); rslash.classList.remove("show"); void rslash.offsetWidth; rslash.classList.add("show");
      monsterDie();
      sfx("correct");
      verdict = "重考答對了！這題學會了";
      text = "<span class='answer-line'>這題已從錯題清單移除（錯題還剩 " + S.wrongList.length + " 題）。</span> " + esc(cur.explain);
    } else {
      showFx("defense");
      mEl.classList.add("attack");
      sfx("wrong");
      verdict = "重考答錯了，先記下來";
      text = "<span class='answer-line'>正解是「" + esc(cur.answer) + "」。</span> " + esc(cur.explain) + " 這題留在錯題清單裡，下一個魔王關後再重考（錯題還剩 " + S.wrongList.length + " 題）。重考不扣血、不計分。";
    }
  } else if(right){
    if(!cur.practice){ S.correct++; S.streak++; S.bestStreak = Math.max(S.bestStreak, S.streak); }
    var pts = cur.practice ? 0 : cur.boss ? (S.stage===50 ? 1000 : 500) : 100 + Math.min((S.streak-1)*10, 50);
    S.score += pts;
    S.lastPts = pts; S.lastHealed = false;
    showFx("attack");
    var slash = $("slash"); slash.classList.remove("show"); void slash.offsetWidth; slash.classList.add("show");
    monsterDie();
    if(cur.practice){
      var pKey = subjectOfCat(cur.cat), pGain = addExp(pKey, 1), pGate = bossGate();
      sfx("correct");
      verdict = "練習小怪倒下了！";
      text = "<span class='answer-line'>" + subjectName(pKey) + "經驗 +" + pGain + "（目前 " + (S.exp[pKey]||0) + "／" + pGate.need + "）</span> " + esc(cur.explain)
        + (pGate.ok ? " 經驗已達標，回到魔王門前就能挑戰莫爾加！" : " 還差 " + pGate.missing + " 分才能挑戰莫爾加，再打贏 " + pGate.missing + " 隻練習小怪就夠了。");
    } else if(cur.boss){
      S.bossesDown++;
      var mageUp = syncMageBest();
      /* 背景計時結算：這一關（10 題段落）從 stageStartAt 到現在的用時；最終魔王再加全程總時間 */
      var nowT = Date.now();
      if(!S.bossTimes) S.bossTimes = {};
      var stageMs = Math.max(0, nowT - (S.stageStartAt || S.startedAt || nowT)); /* 未來 stageStartAt（時鐘回撥/偽造）不得寫出負 bossTimes 使自家存檔失效（DV1-02） */
      S.bossTimes[S.bossesDown] = stageMs;
      var timeNote = " <span class='answer-line'>" + STAGE_NAMES[S.bossesDown-1] + "用時 " + fmtDur(stageMs) + "。</span>";
      if(S.stage>=TOTAL_Q){
        S.totalMs = Math.max(0, nowT - (S.startedAt || nowT));
        timeNote += " <span class='answer-line'>全程總時間 " + fmtDur(S.totalMs) + "。</span>";
      }
      var healed = S.hearts < MAX_HEARTS;
      S.lastHealed = healed;
      if(healed){ S.hearts++; S.gainHeart = true; }
      var hf = $("heal-float");
      hf.textContent = healed ? "♥ +1" : "血量已滿";
      hf.classList.remove("show"); void hf.offsetWidth; hf.classList.add("show");
      sfx("heal");
      verdict = S.stage===50 ? "幻鏡之影被擊破了！" : cur.bossObj.name + " 倒下了！";
      text = "<span class='answer-line'>+"+pts+" 分" + (healed ? "，回 1 滴血（♥×"+S.hearts+"）" : "，血量已滿") + "。</span> " + esc(cur.explain)
        + (mageUp ? " <span class='answer-line'>魔法使等級升級了！現在是「" + mageLevelName(S.bossesDown) + "」。</span>" : "")
        + timeNote;
    } else {
      sfx("correct");
      var mKey = subjectOfCat(cur.cat), mGain = addExp(mKey, 1), mVal = S.exp[mKey]||0;
      var expNote = stage1Cleared()
        ? "，" + subjectName(mKey) + "經驗 +" + mGain + "（目前 " + mVal + "）"
        : (mGain > 0 ? "，" + subjectName(mKey) + "經驗 +1（" + mVal + "／10）" : "，" + subjectName(mKey) + "經驗已達第一關上限（10／10）");
      verdict = ["擊倒了！","命中要害！","漂亮的一擊！","怪物倒下了！"][Math.floor(Math.random()*4)];
      text = "<span class='answer-line'>+"+pts+" 分" + (S.streak>=3 ? "，連對 "+S.streak+" 題！" : "") + expNote + "</span> " + esc(cur.explain);
    }
  } else {
    S.wrong++; S.streak = 0; S.hearts--;
    if(!S.wrongCatsRun) S.wrongCatsRun = {};
    S.wrongCatsRun[cur.cat] = (S.wrongCatsRun[cur.cat]||0) + 1;
    S.wrongList.push({ stage:cur.practice ? "練習戰（不計入 50 題進度）（"+catInfo(cur.cat).name+"）" : "第 "+S.stage+" 題"+(cur.boss ? "（魔王戰・"+cur.bossObj.name+"）" : "")+"（"+catInfo(cur.cat).name+"）",
                       q:cur.q, answer:cur.answer, chosen:chosenOpt.text, explain:cur.explain, options:cur.options, tag:cur.tag, cat:cur.cat });
    showFx("defense");
    mEl.classList.add("attack");
    document.body.classList.add("hurt");
    setTimeout(function(){ document.body.classList.remove("hurt"); }, 520);
    sfx("wrong");
    if(S.hearts<=0){
      verdict = "血量耗盡，倒下了……";
      text = "<span class='answer-line'>正解是「"+esc(cur.answer)+"」。</span> " + esc(cur.explain);
    } else if(cur.boss){
      verdict = "魔王還站著！扣 1 滴血";
      text = "<span class='answer-line'>正解是「"+esc(cur.answer)+"」。</span> " + esc(cur.explain) + " 魔王不會讓你跳關，換一題再戰（剩 ♥×"+S.hearts+"）。";
    } else if(cur.practice){
      verdict = "練習戰失利！扣 1 滴血";
      text = "<span class='answer-line'>正解是「"+esc(cur.answer)+"」。</span> " + esc(cur.explain) + " 這是練習戰，" + subjectName(subjectOfCat(cur.cat)) + "經驗不增不減（目前 " + ((S.exp&&S.exp[subjectOfCat(cur.cat)])||0) + " 分），再戰一隻補回來（剩 ♥×"+S.hearts+"）。";
    } else {
      verdict = "被反擊了！扣 1 滴血";
      text = "<span class='answer-line'>正解是「"+esc(cur.answer)+"」。</span> " + esc(cur.explain) + "（剩 ♥×"+S.hearts+"）";
    }
  }
  S.chosenIdx = i;
  S.phase = "answered";
  S.nextAction = makeNextAction(right);
  var fb = $("feedback");
  fb.className = "feedback show " + (right ? "good" : "bad");
  $("fb-verdict").textContent = verdict;
  $("fb-text").innerHTML = text;
  $("fb-reasons").innerHTML = reasonsHTML(cur);
  $("btn-next").textContent = S.nextAction.label;
  $("next-row").classList.remove("hidden");
  renderHUD();
  saveGame(false);
  $("btn-next").focus({preventScroll:true});
}

/* ---- 結算 ---- */
function renderReview(){
  if(S.wrongList.length){
    $("review").innerHTML = "<h3>錯題複習（"+S.wrongList.length+" 題）</h3>" + S.wrongList.map(function(w){
      return '<div class="review-item"><div class="rq">'+esc(w.stage)+'：'+esc(w.q)+'</div>'
        + '<div>你選了 <span class="rw">'+esc(w.chosen)+'</span>，正解是 <span class="ra">'+esc(w.answer)+'</span></div>'
        + '<div class="re">'+esc(w.explain)+'</div>'
        + '<div class="reasons">' + w.options.map(function(o,i){
            var letters=["A","B","C","D"];
            return '<div class="reason '+(o.isCorrect?'ok':'no')+'"><span class="r-letter">'+letters[i]+'</span><span><span class="r-mark">'+(o.isCorrect?'✓ 正確':'✗ 錯誤')+'</span>　<b>'+esc(o.text)+'</b><br>'+esc(o.reason)+'</span></div>';
          }).join("") + '</div></div>';
    }).join("");
  } else {
    $("review").innerHTML = "<h3>錯題複習</h3><p class='rank-line'>全對，沒有錯題。完美的旅程！</p>";
  }
}
function endRun(victory){
  if(!S || S._ended) return;
  cameraState = "ADVANCING";
  S._ended = true;
  S.nextAction = null;
  var total = S.correct + S.wrong;
  var acc = total ? Math.round(S.correct/total*100) : 0;
  /* 本局題數：一般模式 50 題；測試模式一局只答 10 題（5 隻小怪＋5 位魔王），
     結算畫面與破關紀錄的題數、答對率都照實際答題數算，不跟一般模式的 50 題混淆 */
  var runLen = testMode ? 10 : TOTAL_Q;
  $("end-kicker").textContent = "結算 · 一局 " + runLen + " 題";
  if(victory){
    $("end-title").textContent = runLen + " 題全制霸！";
    $("end-desc").textContent = confOf(S.subject).endDesc || (S.subject==="english" ? "幻鏡之影的鏡面碎了一地。你用片語、時態和文法，一路打穿五位魔王——這趟旅程，值得在會考考卷上記一功。" : (S.subject==="chem" ? "幻鏡之影的鏡面碎了一地。你用物質與原子、反應計量、酸鹼鹽和氧化還原，一路打穿五位魔王——這趟旅程，值得在會考考卷上記一功。" : "幻鏡之影的鏡面碎了一地。你用文言文、題詞對聯、字音成語和閱讀理解，一路打穿五位魔王——這趟旅程，值得在會考考卷上記一功。"));
    sfx("win");
  } else {
    $("end-title").textContent = "在第 " + S.stage + " 題倒下了";
    $("end-desc").textContent = "旅程在第 " + S.stage + " 題暫停，已經打倒 " + S.bossesDown + " 位魔王。看看下面的錯題複習——每題都附四個選項的逐項理由，補好那幾招再出發。";
    sfx("lose");
  }
  $("end-victory").classList.toggle("hidden", !victory);
  $("st-stage").textContent = testMode ? (total + " / " + runLen) : (S.stage + " / 50");
  $("st-score").textContent = S.score;
  $("st-acc").textContent = acc + "%";
  $("st-boss").textContent = S.bossesDown + " / 5";
  var rank;
  var _rc = confOf(S.subject);
  if(_rc.apprentice){
    if(victory && acc>=90) rank = "稱號：<b>會考" + _rc.name + "狀元</b>——連幻鏡之影都分不清真假了。";
    else if(victory) rank = "稱號：<b>大魔法使</b>——五位魔王全數擊破，" + runLen + " 題全數走完。";
    else if(S.bossesDown>=4) rank = "稱號：<b>" + _rc.name + "榜眼</b>——只差最後的幻鏡之影，先看錯題複習補細節。";
    else if(S.bossesDown>=2) rank = "稱號：<b>" + _rc.name + "探花</b>——" + _rc.mid;
    else if(S.bossesDown>=1) rank = "稱號：<b>" + _rc.name + "舉人</b>——第一位魔王過了，後面的段落節奏要穩住。";
    else rank = "稱號：<b>" + _rc.apprentice + "</b>——先看錯題複習，把每題四個選項的理由讀完再出發。";
  }
  else if(S.subject==="chem"){
    if(victory && acc>=90) rank = "稱號：<b>會考化學狀元</b>——連幻鏡之影都分不清真假了。";
    else if(victory) rank = "稱號：<b>大魔法使</b>——五位魔王全數擊破，" + runLen + " 題全數走完。";
    else if(S.bossesDown>=4) rank = "稱號：<b>化學榜眼</b>——只差最後的幻鏡之影，先看錯題複習補細節。";
    else if(S.bossesDown>=2) rank = "稱號：<b>化學探花</b>——中段魔王最考驗酸鹼鹽與反應計量，把概念再練穩。";
    else if(S.bossesDown>=1) rank = "稱號：<b>化學舉人</b>——第一位魔王過了，後面的段落節奏要穩住。";
    else rank = "稱號：<b>見習煉金學徒</b>——先看錯題複習，把每題四個選項的理由讀完再出發。";
  }
  else if(S.subject==="english"){
    if(victory && acc>=90) rank = "稱號：<b>會考英文狀元</b>——連幻鏡之影都分不清真假了。";
    else if(victory) rank = "稱號：<b>大魔法使</b>——五位魔王全數擊破，" + runLen + " 題全數走完。";
    else if(S.bossesDown>=4) rank = "稱號：<b>英文榜眼</b>——只差最後的幻鏡之影，先看錯題複習補細節。";
    else if(S.bossesDown>=2) rank = "稱號：<b>英文探花</b>——中段魔王最考驗被動語態與關係代名詞，把時態變化再練穩。";
    else if(S.bossesDown>=1) rank = "稱號：<b>英文舉人</b>——第一位魔王過了，後面的段落節奏要穩住。";
    else rank = "稱號：<b>見習語法學徒</b>——先看錯題複習，把每題四個選項的理由讀完再出發。";
  }
  else if(victory && acc>=90) rank = "稱號：<b>會考國文狀元</b>——連幻鏡之影都分不清真假了。";
  else if(victory) rank = "稱號：<b>大魔法使</b>——五位魔王全數擊破，" + runLen + " 題全數走完。";
  else if(S.bossesDown>=4) rank = "稱號：<b>國文榜眼</b>——只差最後的幻鏡之影，先看錯題複習補細節。";
  else if(S.bossesDown>=2) rank = "稱號：<b>國文探花</b>——中段魔王最考驗題詞對聯，把平仄與場合再練穩。";
  else if(S.bossesDown>=1) rank = "稱號：<b>國文舉人</b>——第一位魔王過了，後面的段落節奏要穩住。";
  else rank = "稱號：<b>見習書生</b>——先看錯題複習，把每題四個選項的理由讀完再出發。";
  rank += "（答對 "+S.correct+" 題、答錯 "+S.wrong+" 題，最高連對 "+S.bestStreak+" 題，剩餘血量 ♥×"+Math.max(S.hearts,0)+"）";
  $("end-rank").innerHTML = rank;
  renderReview();
  /* 結算後：把成績記進歷史紀錄（最高分／破關次數），並清除進行中的存檔；錯題複習仍留在本頁 */
  var rec = loadRecords();
  /* 累計錯誤種類：只在闖關失敗時記錄該局全部答錯的分類；通關成功不記錄 */
  var addedWrongCats = null;
  if(!victory){
    addedWrongCats = {};
    var runCats = S.wrongCatsRun;
    if(!runCats || !Object.keys(runCats).length){
      /* 舊存檔沒有本局分類計數時，退回用錯題清單估算 */
      runCats = {};
      S.wrongList.forEach(function(w){ if(w.cat) runCats[w.cat] = (runCats[w.cat]||0) + 1; });
    }
    var subjKey = validSubject(S.subject);
    if(!rec.wrongCats) rec.wrongCats = {};
    if(!rec.wrongCats[subjKey]) rec.wrongCats[subjKey] = {};
    confOf(subjKey).cats.forEach(function(c){
      var n = runCats[c]||0;
      if(n>0){ rec.wrongCats[subjKey][c] = (rec.wrongCats[subjKey][c]||0) + n; addedWrongCats[c] = n; }
    });
    rec.wrongFails = (rec.wrongFails||0) + 1;
  }
  rec.games += 1;
  rec.lastScore = S.score; rec.lastVictory = victory; rec.lastStage = S.stage; rec.lastAt = Date.now();
  if(S.score > rec.best) rec.best = S.score;
  if(victory){
    rec.clears += 1;
    /* 全破關：記一筆破關紀錄（日期、總時間、答對率、答對題數／本局實際題數），跟著歷史紀錄與存檔一起保存；
       測試模式只答 10 題就記 10，一般模式照舊記 50 */
    if(!Array.isArray(rec.clearsList)) rec.clearsList = [];
    rec.clearsList.push({ at:Date.now(),
      totalMs:(S.totalMs || (Date.now() - (S.startedAt || Date.now()))),
      correct:S.correct, total:(testMode ? total : TOTAL_Q), acc:acc,
      subject:validSubject(S.subject) });
  }
  /* 升級判斷要跟「本局開始前」的累積最高等級（S.startMageBest）比，不能跟這裡剛讀到的 rec.mageBest 比：
     打贏魔王的當下 syncMageBest() 已把新等級寫進紀錄，若拿結算當下的紀錄當基準，升級永遠不會成立。 */
  var prevMageBest = (typeof S.startMageBest==="number") ? S.startMageBest : (rec.mageBest||0);
  if((S.bossesDown||0) > (rec.mageBest||0)) rec.mageBest = S.bossesDown;
  var mageLeveled = (S.bossesDown||0) > prevMageBest;
  saveRecords(rec);
  var ew = $("end-wrongcats");
  if(ew){
    ew.innerHTML = victory ? ""
      : '<h3 style="margin:20px 0 4px">累計錯誤種類（本次失敗已記錄）</h3>'
        + '<p class="rank-line" style="margin-top:0">這一局答錯的種類已累計進下表（已記錄 ' + (rec.wrongFails||0) + ' 次失敗、累計答錯 ' + wrongCatsTotal(rec.wrongCats) + ' 題）；通關成功的局不記錄。首頁「累計錯誤種類」也能隨時查看。</p>'
        + '<div class="wrongcat-wrap">' + wrongCatTableHTML(rec.wrongCats, addedWrongCats, validSubject(S.subject)) + '</div>';
  }
  var em = $("end-mage");
  if(em){
    em.innerHTML = "魔法使等級：<b>" + mageLevelName(rec.mageBest) + "</b>"
      + (mageLeveled ? "　<b style=\"color:#f5c451\">升級了！</b>（這一局打過了第 " + S.bossesDown + " 關魔王）"
        : (rec.mageBest||0) >= 5 ? "（四級是目前最高等級）"
        : (rec.mageBest||0) > 0 ? "（歷來最高：打過第 " + rec.mageBest + " 關魔王）"
        : "（打過第一關魔王莫爾加，就能升到八級魔法使）");
  }
  var et = $("end-time");
  if(et){
    if(victory){
      var tparts = [];
      for(var tbi=1; tbi<=5; tbi++){ if(S.bossTimes && S.bossTimes[tbi]!=null) tparts.push(STAGE_NAMES[tbi-1] + " " + fmtDur(S.bossTimes[tbi])); }
      var totMs = S.totalMs || (Date.now() - (S.startedAt || Date.now()));
      et.innerHTML = "破關用時：" + (tparts.length ? tparts.join(" · ") + " · " : "") + "<b>總時間 " + fmtDur(totMs) + "</b>（這一筆已記進首頁的破關紀錄）";
      et.classList.remove("hidden");
    } else et.classList.add("hidden");
  }
  clearSave();
  if(window.frierenBoss) frierenBoss(false, false);
  if(window.frierenReact) frierenReact(victory ? "happy" : "sad");
  show("screen-end");
}

/* ---- 事件 ---- */
$("btn-start").addEventListener("click", function(){
  if(!DATA_READY) return; /* 載入前點擊安全忽略，絕不先 clearSave 再拋錯（DV20-D1） */
  var ss = $("screen-start");
  if(ss && ss.classList.contains("hidden")) return; /* 首頁隱藏（遊戲中）dispatch 忽略（DV25 同型；handler 在外層 app.js，vendor 只寫文字/ghost） */
  invalidatePendingAnswer();
  var d = loadSaveData(homeSubject);
  if(d){
    openConfirm("重新開始會清除" + confOf(homeSubject).name + "區目前的闖關存檔（第 " + d.stage + " 題的進度、分數與錯題紀錄都會刪除），確定要重新開始嗎？", function(){
      clearSave(homeSubject);
      startRun(homeSubject);
    });
  } else startRun(homeSubject);
});
SUBJ_KEYS.forEach(function(k){
  var sb2 = $(SUBJ_BTNS[k]);
  if(sb2) sb2.addEventListener("click", function(){ setHomeSubject(k); });
  var cb2 = $(CONT_BTNS[k]);
  if(cb2) cb2.addEventListener("click", function(){
    if(!DATA_READY) return;
    var ss = $("screen-start");
    if(ss && ss.classList.contains("hidden")) return; /* 首頁隱藏 dispatch 忽略；btn-continue-main 委派時首頁可見，不受影響 */
    invalidatePendingAnswer();
    var d = loadSaveData(k);
    if(!d){ updateSaveUI(); setSaveMsg(confOf(k).name + "區存檔讀不到或已損壞，無法繼續。", true); return; }
    resumeSave(d);
  });
});
$("btn-save-now").addEventListener("click", function(){ saveGame(true); });
$("btn-load-now").addEventListener("click", function(){
  flushPendingAnswer(); /* 延遲內讀取：先結算 pending 作答，讀回的是已結算存檔，不得重答刷分（DV7-1） */
  var d = loadSaveData(runSubject()), note = $("save-note");
  if(!d){ if(note) note.textContent = "目前沒有存檔可讀取"; return; }
  cameraState = "ADVANCING"; /* 明確讀取進度：落地可定位一次，還原已結算題再進 REVIEWING */
  resumeSave(d);
  if(note) note.textContent = "已讀取存檔 · " + timeStr(d.savedAt || d.startedAt);
});
$("btn-save-end").addEventListener("click", function(){
  var rec = loadRecords();
  saveRecords(rec);
  updateSaveUI();
  $("end-save-note").textContent = "已儲存：本局成績已記錄進歷史紀錄（最高分 " + rec.best + " 分 · 破關 " + rec.clears + " 次 · 魔法使等級 " + mageLevelName(rec.mageBest||0) + "）。";
});
$("btn-export").addEventListener("click", function(){
  if(!DATA_READY){ setSaveMsg("題庫還在載入中，載入完成後才能匯出存檔。", true); return; }
  var allSaves = {}, hasSave = false;
  SUBJ_KEYS.forEach(function(k){ allSaves[k] = loadSaveData(k); if(allSaves[k]) hasSave = true; });
  if(!hasSave && !wrongCatsTotal(loadRecords().wrongCats)){ setSaveMsg("目前沒有進行中的存檔可以匯出。", true); return; }
  var now = new Date();
  var name = "yiduan-zhuiyi-save-" + now.getFullYear() + pad2(now.getMonth()+1) + pad2(now.getDate()) + "-" + pad2(now.getHours()) + pad2(now.getMinutes()) + pad2(now.getSeconds()) + ".json"; /* C7 檔名中性化；payload app 識別值不改（相容） */
  var payload = {app:"guowen-chuangguan", v:2, exportedAt:Date.now(), saves:allSaves, records:loadRecords()};
  var blob = new Blob([JSON.stringify(payload)], {type:"application/json"});
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
  setSaveMsg("存檔已匯出（" + name + "）。檔案內含各科（國文、英文、化學、生物、歷史、地理、物理、數學）的進行中進度，以及破關紀錄、魔法使等級與累計錯誤種類；把這個檔案帶到其他裝置，再用「匯入存檔」讀回就能接著玩。", false);
});
$("btn-import").addEventListener("click", function(){
  var f = $("file-import"); f.value = ""; f.click();
});
$("file-import").addEventListener("change", function(){
  var file = this.files && this.files[0];
  if(!file) return;
  var reader = new FileReader();
  reader.onload = function(){
   try{
    if(!DATA_READY){ setSaveMsg("匯入失敗：題庫還在載入中，請等載入完成後再匯入。現有進度沒有被更動。", true); return; }
    invalidatePendingAnswer();
    var d;
    try{ d = JSON.parse(String(reader.result)); }
    catch(e){ setSaveMsg("匯入失敗：這個檔案不是有效的 JSON 存檔。現有進度沒有被更動。", true); return; }
    if(d && d.v===2 && d.saves && typeof d.saves==="object" && !Array.isArray(d.saves)){
      var imp = {}, impKeys = [];
      SUBJ_KEYS.forEach(function(k){ if(d.saves[k]){ imp[k] = d.saves[k]; impKeys.push(k); } });
      if(!impKeys.length){
        if(d.records && wrongCatsTotal(sanitizeWrongCats(d.records.wrongCats))){
          mergeImportedRecords(d.records); updateSaveUI();
          setSaveMsg("匯入成功！已帶回累計錯誤種類（累計 " + wrongCatsTotal(loadRecords().wrongCats) + " 題）。", false);
          return;
        }
        setSaveMsg("匯入失敗：檔案裡沒有任何一區的存檔。現有進度沒有被更動。", true); return;
      }
      for(var ii=0; ii<impKeys.length; ii++){
        var vv = validateSave(imp[impKeys[ii]]);
        if(!vv.ok){ setSaveMsg("匯入失敗（" + confOf(impKeys[ii]).name + "區）：" + vv.err + "現有進度沒有被更動。", true); return; }
      }
      var doImport2 = function(){
        impKeys.forEach(function(k){ storeSet(saveKeyFor(k), JSON.stringify(imp[k])); });
        if(d.records) mergeImportedRecords(d.records);
        updateSaveUI();
        var parts = impKeys.map(function(k){ return confOf(k).name + "區第 " + imp[k].stage + " 題"; });
        setSaveMsg("匯入成功！已回到存檔進度：" + parts.join("、") + "。" + (persistOK ? "" : "（此瀏覽器無法長期保存這份存檔，離開前請再匯出一次備份。）"), false);
        resumeSave(imp[homeSubject] || imp[impKeys[0]]);
      };
      var conflict2 = impKeys.some(function(k){ var ex = loadSaveData(k); return ex && ex.startedAt !== imp[k].startedAt; });
      if(conflict2) openConfirm("目前已有進行中的存檔，匯入這份存檔會覆蓋相同科目的進度。要繼續匯入嗎？", doImport2);
      else doImport2();
      return;
    }
    var v = validateSave(d);
    if(!v.ok){ setSaveMsg("匯入失敗：" + v.err + "現有進度沒有被更動。", true); return; }
    var doImport = function(){
      storeSet(saveKeyFor(d.subject), JSON.stringify(d));
      updateSaveUI();
      setSaveMsg("匯入成功！已回到存檔進度：第 " + d.stage + " 題 · " + d.score + " 分。" + (persistOK ? "" : "（此瀏覽器無法長期保存這份存檔，離開前請再匯出一次備份。）"), false);
      resumeSave(d);
    };
    var existing = loadSaveData(d.subject);
    if(existing && existing.startedAt !== d.startedAt){
      openConfirm("目前" + confOf(d.subject).name + "區已有一份進行中的存檔（第 " + existing.stage + " 題），匯入這份存檔會覆蓋它。要繼續匯入嗎？", doImport);
    } else doImport();
   }catch(e){ setSaveMsg("匯入失敗：檔案內容不正確，無法匯入。", true); } /* validateSave 等任何例外都要有訊息，不得無聲崩潰（DV11-01） */
  };
  reader.onerror = function(){ setSaveMsg("匯入失敗：讀不到這個檔案。現有進度沒有被更動。", true); };
  reader.readAsText(file);
});
$("btn-records").addEventListener("click", function(){
  renderClearList();
  var p = $("clear-panel");
  p.classList.remove("hidden");
  p.scrollIntoView({behavior:"smooth", block:"start"});
});
$("btn-clear-close").addEventListener("click", function(){ $("clear-panel").classList.add("hidden"); });
$("btn-wrongcats").addEventListener("click", function(){
  renderWrongCatPanel();
  var p = $("wrongcat-panel");
  p.classList.remove("hidden");
  p.scrollIntoView({behavior:"smooth", block:"start"});
});
$("btn-wrongcats-close").addEventListener("click", function(){ $("wrongcat-panel").classList.add("hidden"); });
$("btn-clear-wrongcats").addEventListener("click", function(){
  var rec = loadRecords();
  if(!wrongCatsTotal(rec.wrongCats)) return;
  openConfirm("確定要清除累計錯誤種類嗎？目前已記錄 " + (rec.wrongFails||0) + " 次失敗、累計答錯 " + wrongCatsTotal(rec.wrongCats) + " 題，清除後無法復原（破關紀錄、魔法使等級和進行中存檔不會受影響）。", function(){
    var r2 = loadRecords();
    r2.wrongCats = {}; r2.wrongFails = 0;
    saveRecords(r2);
    renderWrongCatPanel();
    updateSaveUI();
    setSaveMsg("累計錯誤種類已清除。", false);
  });
});
$("btn-testmode").addEventListener("click", function(){
  testMode = !testMode;
  renderTestMode();
});
$("btn-clear-records").addEventListener("click", function(){
  var rec = loadRecords();
  if(!rec.clearsList || !rec.clearsList.length) return;
  openConfirm("確定要清除全部 " + rec.clearsList.length + " 筆破關紀錄嗎？清除後無法復原（魔法使等級、最高分和累積破關次數不會受影響）。", function(){
    var r2 = loadRecords();
    r2.clearsList = [];
    saveRecords(r2);
    renderClearList();
    updateSaveUI();
    setSaveMsg("破關紀錄已清除。", false);
  });
});
$("modal-ok").addEventListener("click", function(){
  var cb = modalCb;
  closeModal();
  if(cb) cb();
});
$("modal-cancel").addEventListener("click", closeModal);
$("modal").addEventListener("click", function(e){ if(e.target===this) closeModal(); });
$("btn-chapter-go").addEventListener("click", function(){ startStage(); }); /* 不預設 ADVANCING：守衛通過後 startStage/renderBattle 才設（DV40-1） */
$("btn-chapter-skip").addEventListener("click", function(){ invalidatePendingAnswer(); cameraState = "ADVANCING"; show("screen-start"); });
$("btn-fight").addEventListener("click", function(){
  /* 不預設 ADVANCING（DV40-1）：守衛 return 時狀態不得卡死在 ADVANCING；
     正常迎敵由 startStage/startPractice 守衛通過後設 ADVANCING、renderBattle 落地 ANSWERING */
  /* 第一關魔王門前：國文未滿 10 分按鈕是「挑戰練習小怪」，達標後才是魔王戰 */
  if(S && isBossStage() && gateApplies() && !bossGate().ok){ startPractice(); return; }
  startStage();
});
$("btn-journey-home").addEventListener("click", function(){ invalidatePendingAnswer(); cameraState = "ADVANCING"; show("screen-start"); });
$("btn-next").addEventListener("click", function(){ runNextAction(); });
$("btn-again").addEventListener("click", function(){ if(!DATA_READY) return; startRun(S && S.subject ? S.subject : homeSubject); }); /* 不預設 ADVANCING：startRun 在 DATA_READY 守衛通過後才設、enterJourney 落地 IDLE；無局/DATA 未就緒 dispatch 不殘留狀態 */
$("btn-home").addEventListener("click", function(){ invalidatePendingAnswer(); S = null; cameraState = "ADVANCING"; show("screen-start"); });
$("btn-sound").addEventListener("click", function(){
  soundOn = !soundOn;
  this.textContent = "音效：" + (soundOn ? "開" : "關");
  if(soundOn) sfx("correct");
});
var quitArmed = false, quitTimer = null;
$("btn-quit").addEventListener("click", function(){
  if(!quitArmed){
    quitArmed = true; this.textContent = "確定離開？"; this.classList.add("danger");
    var btn = this;
    quitTimer = setTimeout(function(){ quitArmed=false; btn.textContent="離開"; btn.classList.remove("danger"); }, 2600);
  } else {
    clearTimeout(quitTimer); quitArmed = false;
    this.textContent = "離開"; this.classList.remove("danger");
    flushPendingAnswer(); /* 延遲內離開：先結算作答再回首頁，答錯不得被撤銷（DV4-01） */
    cameraState = "ADVANCING"; /* 明確離開：show 瞬時定位一次 */
    show("screen-start");
  }
});
document.addEventListener("keydown", function(e){
  if($("screen-game").classList.contains("hidden") || !S) return;
  var k = String(e.key || "").toLowerCase();
  if(!S.answered){
    /* 修飾鍵/組字中不作答（DV39 P2）：Ctrl+A 全選、IME 組字等不得誤觸選項 */
    if(e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    var map = {a:0,b:1,c:2,d:3,"1":0,"2":1,"3":2,"4":3};
    if(k in map) answer(map[k]);
  } else if(k==="enter"){
    /* REVIEWING 只認 Enter 推進（kbd-hint 亦只寫 Enter，DV16/26/39）：
       Space 不再推進——焦點在按鈕時放行原生啟用、焦點在 body 時可捲動解析；
       Enter 焦點在 btn-next 時原生 click 已推進（不攔截，避免雙重），
       焦點在其他按鈕/元素（小白板、音效、離開…）時放行原生啟用不劫持；
       僅焦點在 body（無焦點元素）時才由本 handler 推進恰一次。 */
    var ae = document.activeElement;
    if(!ae || ae === document.body || ae === document.documentElement){
      e.preventDefault(); runNextAction();
    }
  }
});

/* ---- 資料載入與啟動（拆分版新增；原單檔版在此直接 buildStart(); updateSaveUI();） ---- */
function setDataButtonsEnabled(enabled){
  var ids = ["btn-start", "btn-continue-main"]; /* 主 CTA 與開始/科目同列 DATA_READY 守門 */
  SUBJ_KEYS.forEach(function(k){ ids.push(SUBJ_BTNS[k]); ids.push(CONT_BTNS[k]); });
  ids.forEach(function(id){ var b = $(id); if(b) b.disabled = !enabled; });
}
function showLoadError(err){
  var d = document.createElement("div");
  d.id = "load-error";
  d.setAttribute("role", "alert");
  d.style.cssText = "position:sticky;top:0;z-index:999;background:#b3272d;color:#fff;padding:14px 18px;font-size:1rem;line-height:1.6;border-radius:0 0 14px 14px";
  d.innerHTML = "<b>題庫載入失敗，遊戲還不能開始。</b><br>" +
    "拆分版的題庫與科目設定是外部 JSON 檔案，瀏覽器在 <b>file://</b>（直接雙擊 index.html）下會擋下讀取。" +
    "請改用靜態伺服器開啟：在本資料夾執行 <b>python3 -m http.server 8000</b>，再用瀏覽器開 <b>http://localhost:8000/</b>；" +
    "或把整個資料夾部署到 GitHub Pages 等靜態主機。要離線傳檔給朋友玩，請使用原單檔離線 HTML 版。" +
    (err && err.message ? "<br><small>錯誤：" + String(err.message).replace(/</g, "&lt;") + "</small>" : "");
  document.body.insertBefore(d, document.body.firstChild);
  setDataButtonsEnabled(false); /* 載入失敗維持停用：開始/科目/繼續皆不可點（DV1-01） */
}
function loadJSON(url){
  return fetch(url).then(function(r){ if(!r.ok) throw new Error(url + " HTTP " + r.status); return r.json(); });
}
function applyLoadedData(subj, banks, hsVocab){
  SUBJ_KEYS = subj.subjectKeys;
  START_STOP = subj.startStop;
  SUBJECTS = subj.expSubjects;
  STAGE1_TITLE = subj.stage1.title; STAGE1_BOSS_STAGE = subj.stage1.bossStage; STAGE1_BOSS_REQ = subj.stage1.bossReq;
  CAT_SUBJECT = subj.catSubject;
  MINIONS = subj.minions; EN_MINIONS = subj.enMinions; GENERIC_MINIONS = Array.isArray(subj.genericMinions) ? subj.genericMinions : []; ARENA_BGS = subj.arenaBgs;
  HERO_ZH_SUB = subj.texts.HERO_ZH_SUB; HERO_EN_SUB = subj.texts.HERO_EN_SUB; HERO_CHEM_SUB = subj.texts.HERO_CHEM_SUB;
  MIX_ZH_LEAD = subj.texts.MIX_ZH_LEAD; MIX_CHEM_LEAD = subj.texts.MIX_CHEM_LEAD; MIX_EN_LEAD = subj.texts.MIX_EN_LEAD;
  EXP_ZH_NOTE = subj.texts.EXP_ZH_NOTE; EXP_CHEM_NOTE = subj.texts.EXP_CHEM_NOTE; EXP_EN_NOTE = subj.texts.EXP_EN_NOTE;
  var bankByKey = {};
  banks.forEach(function(b){ bankByKey[b.subject] = b; });
  ALL_CONFS = {};
  subj.subjects.forEach(function(c){
    var b = bankByKey[c.key];
    if(!b) throw new Error("缺少題庫：" + c.key);
    c.bank = b.cats; c.info = b.info;
    ALL_CONFS[c.key] = c;
  });
  BLOCK_PLAN = ALL_CONFS.chinese.plan; BLOCK_PLAN_EN = ALL_CONFS.english.plan; BLOCK_PLAN_CHEM = ALL_CONFS.chem.plan;
  BOSSES = ALL_CONFS.chinese.bosses; BOSSES_EN = ALL_CONFS.english.bosses;
  CATS = bankByKey.chinese.cats; CAT_INFO = bankByKey.chinese.info;
  ECATS = bankByKey.english.cats; ECAT_INFO = bankByKey.english.info;
  CCATS = bankByKey.chem.cats; CCAT_INFO = bankByKey.chem.info;
  BCATS = bankByKey.bio.cats; BCAT_INFO = bankByKey.bio.info;
  HCATS = bankByKey.his.cats; HCAT_INFO = bankByKey.his.info;
  GCATS = bankByKey.geo.cats; GCAT_INFO = bankByKey.geo.info;
  PCATS = bankByKey.phy.cats; PCAT_INFO = bankByKey.phy.info;
  MCATS = bankByKey.math.cats; MCAT_INFO = bankByKey.math.info;
  Q_BY_ID = {};
  banks.forEach(function(b){
    Object.keys(b.cats).forEach(function(cat){
      b.cats[cat].forEach(function(q){ Q_BY_ID[q.id] = q; });
    });
  });
  HS_VOCAB_RAW = hsVocab.raw;
  HS_VOCAB = HS_VOCAB_RAW.split("\n").map(function(l){ return l.split("|"); });
  HS_VOCAB_EASY = HS_VOCAB.filter(function(v){ return v[5]==="e"; });
  HS_VOCAB_HARD = HS_VOCAB.filter(function(v){ return v[5]==="h"; });
  DATA_READY = true;
  setDataButtonsEnabled(true);
}
(function boot(){
  var bankFiles = ["banks/zh.json","banks/en.json","banks/chem.json","banks/bio.json","banks/his.json","banks/geo.json","banks/phy.json","banks/math.json"];
  Promise.all([loadJSON("subjects.json")].concat(bankFiles.map(loadJSON)).concat([loadJSON("banks/hs-vocab.json")]))
    .then(function(all){
      applyLoadedData(all[0], all.slice(1, 9), all[9]);
      buildStart();
      updateSaveUI();
    })
    .catch(showLoadError);
})();

/* stage3 P2: Q版浮動角色避讓答題區/解析卡（外層邏輯，不動 vendor_core） */
(function companionAvoid(){
  var els=[document.getElementById("frieren"),document.getElementById("boy")].filter(Boolean);
  if(!els.length) return;
  function overlap(a,b){return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;}
  setInterval(function(){
    var zones=["q-options","review","wb-panel","hero-title"].map(function(id){return document.getElementById(id);}).concat([document.querySelector(".subj-picker")]).filter(function(z){return z&&z.offsetParent!==null;});
    if(!zones.length){els.forEach(function(e){e.classList.remove("avoid");});return;}
    els.forEach(function(e){
      var r=e.getBoundingClientRect();
      e.classList.toggle("avoid",zones.some(function(z){return overlap(r,z.getBoundingClientRect());}));
    });
  },400);
})();

/* stage5: 頂部下拉選單切換面板 */
(function stage5Menu(){
  var menu=document.getElementById("stage5-menu"); if(!menu) return;
  menu.addEventListener("click",function(e){
    var b=e.target.closest("[data-panel]"); if(!b) return;
    var panel=document.getElementById(b.getAttribute("data-panel")); if(!panel) return;
    var willOpen=!panel.classList.contains("open");
    document.querySelectorAll(".menu-panel.open").forEach(function(x){x.classList.remove("open");});
    if(willOpen){panel.classList.add("open");panel.scrollIntoView({behavior:"smooth",block:"start"});var act=b.getAttribute("data-action");if(act){var t=document.getElementById(act);if(t)setTimeout(function(){t.click();},350);}}
    menu.removeAttribute("open");
  });
})();

/* stage5.1: BS 進場點擊進入 + 地圖折疊展開 */
(function bsEntry(){
  var e=document.getElementById("bs-entry");
  if(e){e.addEventListener("click",function(){e.classList.add("gone");});e.addEventListener("keydown",function(ev){if(ev.key==="Enter"||ev.key===" "){e.classList.add("gone");}});}
  var jm=document.getElementById("jmap-game");
  if(jm){jm.addEventListener("click",function(){jm.classList.toggle("expanded");});}
})();
