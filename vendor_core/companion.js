/* vendor_core/companion.js — 低頻：浮動角色（原 script 10，原樣搬移；window.frierenBoss/frierenScreen 介面不變） */
/* FRIEREN-JS-START */
(function(){
  var el = document.getElementById("frieren");
  var boyEl = document.getElementById("boy");
  var hugEl = document.getElementById("hug-pop");
  if(!el) return;
  var bubble = document.getElementById("frieren-bubble");
  var btn = document.getElementById("frieren-btn");
  var boyBubble = document.getElementById("boy-bubble");
  var boyBtn = document.getElementById("boy-btn");
  var reduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  function size(){ return window.innerWidth <= 560 ? {w:64, h:76} : {w:76, h:88}; }
  function hugSize(){ return window.innerWidth <= 560 ? 112 : 132; }
  function clampPos(p){
    var s = size(), vw = window.innerWidth, vh = window.innerHeight;
    p.x = Math.max(6, Math.min(p.x, Math.max(6, vw - s.w - 6)));
    p.y = Math.max(60, Math.min(p.y, Math.max(60, vh - s.h - 92)));
    return p;
  }
  function makeCompanion(root, x, y, speedMin, speedMax){
    return { el: root, flip: root ? root.querySelector(".fr-flip") : null,
      pos: clampPos({x:x, y:y}), target: null, speed: 0, seeking: null,
      speedMin: speedMin, speedMax: speedMax, pauseUntil: 0 };
  }
  /* reduced-motion 靜止停靠：左右下角（clampPos 下界留 92px，不壓下一題按鈕列），不永久壓作答區角落（DV19-D2） */
  var parkY = window.innerHeight - size().h - 92;
  var fri = makeCompanion(el, reduced ? window.innerWidth - size().w - 6 : window.innerWidth - 92, reduced ? parkY : 88, 62, 96);
  var boy = boyEl ? makeCompanion(boyEl, reduced ? 6 : 14, reduced ? parkY : Math.round(window.innerHeight * 0.58), 84, 128) : null;
  var bossMode = false;
  var hugging = false, hugCenter = null, hugTimer = null;
  var cooldownUntil = 0, armed = true;
  function apply(c){
    if(!c || !c.el) return;
    c.el.style.transform = "translate3d(" + Math.round(c.pos.x) + "px," + Math.round(c.pos.y) + "px,0)";
  }
  function center(c){ var s = size(); return {x: c.pos.x + s.w/2, y: c.pos.y + s.h/2}; }
  function distBetween(a, b){ var ca = center(a), cb = center(b); var dx = ca.x - cb.x, dy = ca.y - cb.y; return Math.sqrt(dx*dx + dy*dy); }
  function setTarget(c, tx, ty){
    c.target = clampPos({x: tx, y: ty});
    c.speed = c.speedMin + Math.random() * (c.speedMax - c.speedMin);
    var dx = c.target.x - c.pos.x;
    if(c.flip && dx < -8) c.flip.style.transform = "scaleX(-1)";
    else if(c.flip && dx > 8) c.flip.style.transform = "scaleX(1)";
  }
  function pickTarget(c, other){
    var s = size(), vw = window.innerWidth, vh = window.innerHeight;
    /* Occasionally run straight to the other one so the two actually
       meet now and then; never while cooling down after a hug. */
    if(other && armed && performance.now() > cooldownUntil && Math.random() < 0.3){
      c.seeking = other;
      c.speed = c.speedMax;
      c.target = {x: other.pos.x, y: other.pos.y};
      return;
    }
    var t = null;
    for(var i = 0; i < 8; i++){
      t = { x: 6 + Math.random() * Math.max(40, vw - s.w - 12),
            y: 64 + Math.random() * Math.max(40, vh - s.h - 160) };
      var dx = t.x - c.pos.x, dy = t.y - c.pos.y;
      if(dx*dx + dy*dy > 180*180) break;
    }
    setTarget(c, t.x, t.y);
  }
  function spin(){
    el.classList.remove("happy"); void el.offsetWidth; el.classList.add("happy");
    setTimeout(function(){ el.classList.remove("happy"); }, 1050);
  }
  function stepCompanion(c, other, dt, now, isFri){
    if(!c) return;
    if(now < c.pauseUntil) return;
    if(c.seeking){
      if(!armed || now <= cooldownUntil){ c.seeking = null; c.target = null; }
      else c.target = {x: c.seeking.pos.x, y: c.seeking.pos.y};
    }
    if(!c.target) pickTarget(c, other);
    var dx = c.target.x - c.pos.x, dy = c.target.y - c.pos.y;
    var dist = Math.sqrt(dx*dx + dy*dy);
    var move = c.speed * dt / 1000;
    if(dist <= Math.max(move, 2)){
      c.pos.x = c.target.x; c.pos.y = c.target.y; c.target = null; c.seeking = null;
      c.pauseUntil = now + (Math.random() < 0.28 ? (1200 + Math.random()*1800) : (150 + Math.random()*350));
      if(isFri && Math.random() < 0.12 && !reduced) spin();
    } else {
      c.pos.x += dx / dist * move;
      c.pos.y += dy / dist * move;
      if(c.flip && dx < -8) c.flip.style.transform = "scaleX(-1)";
      else if(c.flip && dx > 8) c.flip.style.transform = "scaleX(1)";
    }
    apply(c);
  }
  function placeHug(){
    if(!hugEl || !hugCenter) return;
    var hs = hugSize();
    var x = Math.max(4, Math.min(hugCenter.x - hs/2, Math.max(4, window.innerWidth - hs - 4)));
    var y = Math.max(56, Math.min(hugCenter.y - hs/2, Math.max(56, window.innerHeight - hs - 84)));
    hugEl.style.transform = "translate3d(" + Math.round(x) + "px," + Math.round(y) + "px,0)";
  }
  function startHug(now){
    hugging = true;
    var ca = center(fri), cb = center(boy);
    hugCenter = {x: (ca.x + cb.x) / 2, y: (ca.y + cb.y) / 2};
    placeHug();
    el.classList.add("hugging");
    if(boyEl) boyEl.classList.add("hugging");
    if(hugEl){ hugEl.classList.remove("show"); void hugEl.offsetWidth; hugEl.classList.add("show"); }
    if(typeof tone === "function"){ tone(1318, .18, 0, "sine"); tone(1760, .26, .12, "sine"); }
    hugTimer = setTimeout(endHug, 1000);
  }
  function endHug(){
    hugging = false;
    if(hugEl) hugEl.classList.remove("show");
    el.classList.remove("hugging");
    if(boyEl) boyEl.classList.remove("hugging");
    var s = size();
    var ang = Math.random() * Math.PI * 2;
    var ux = Math.cos(ang), uy = Math.sin(ang);
    var cx = hugCenter ? hugCenter.x : window.innerWidth/2;
    var cy = hugCenter ? hugCenter.y : window.innerHeight/2;
    fri.pos = clampPos({x: cx + ux*72 - s.w/2, y: cy + uy*72 - s.h/2});
    if(boy) boy.pos = clampPos({x: cx - ux*72 - s.w/2, y: cy - uy*72 - s.h/2});
    apply(fri); apply(boy);
    fri.pauseUntil = 0; fri.seeking = null;
    if(boy){ boy.pauseUntil = 0; boy.seeking = null; }
    setTarget(fri, cx + ux*340 - s.w/2, cy + uy*340 - s.h/2);
    if(boy) setTarget(boy, cx - ux*340 - s.w/2, cy - uy*340 - s.h/2);
    cooldownUntil = performance.now() + 5000;
    armed = false;
  }
  var lastTs = null;
  function frame(ts){
    requestAnimationFrame(frame);
    if(lastTs == null){ lastTs = ts; return; }
    var dt = Math.min(50, ts - lastTs);
    lastTs = ts;
    if(hugging) return;
    stepCompanion(fri, boy, dt, ts, true);
    stepCompanion(boy, fri, dt, ts, false);
    if(boy){
      var d = distBetween(fri, boy);
      if(!armed && d > 170) armed = true;
      if(armed && ts > cooldownUntil && d < size().w * 0.8) startHug(ts);
    }
  }
  function restart(){
    if(reduced) return;
    fri.target = null; fri.pauseUntil = 0;
    if(boy){ boy.target = null; boy.pauseUntil = 0; }
  }
  var LINES = ["加油！", "這題不難，先找關鍵字。", "慢慢來，我陪你飛一段。", "先看題目問什麼，再回頭找線索。", "這一題，穩穩地答。", "文言文先抓主語和動詞。"];
  var BOSS_LINES = ["魔王要來了，我來助陣！", "別怕，魔王題也是一題一題拆。", "魔王就在前面，一起上！"];
  var BOY_LINES = ["我來陪你闖關！", "一起往北走吧！", "這一題交給你，我掩護！", "跑慢一點，等等我——"];
  function pick(arr){ return arr[Math.floor(Math.random()*arr.length)]; }
  function makeSay(bub){
    var t = null;
    return function(text, hold){
      if(!bub) return;
      bub.textContent = text;
      bub.classList.add("show");
      if(t) clearTimeout(t);
      t = setTimeout(function(){ bub.classList.remove("show"); }, hold || 2300);
    };
  }
  var say = makeSay(bubble);
  var sayBoy = makeSay(boyBubble);
  function bossSoon(){
    try{ return (typeof S !== "undefined" && S && typeof isBossStage === "function" && (isBossStage() || S.stage % 10 === 9)); }catch(e){ return false; }
  }
  if(btn) btn.addEventListener("click", function(){
    el.classList.remove("waving"); void el.offsetWidth; el.classList.add("waving");
    setTimeout(function(){ el.classList.remove("waving"); }, 1000);
    if(typeof tone === "function"){ tone(1568, .16, 0, "sine"); tone(2093, .22, .1, "sine"); }
    say((bossMode || bossSoon()) ? pick(BOSS_LINES) : pick(LINES));
  });
  if(boyBtn && boyEl) boyBtn.addEventListener("click", function(){
    boyEl.classList.remove("jumping"); void boyEl.offsetWidth; boyEl.classList.add("jumping");
    setTimeout(function(){ boyEl.classList.remove("jumping"); }, 700);
    if(typeof tone === "function"){ tone(1046, .16, 0, "sine"); tone(1318, .22, .1, "sine"); }
    sayBoy((bossMode || bossSoon()) ? "魔王交給我擋，你專心答題！" : pick(BOY_LINES));
  });
  window.frierenReact = function(kind){
    if(kind === "happy"){
      if(!reduced) spin();
      if(Math.random() < 0.45) say(pick(["答對了！", "好厲害！", "就是這樣，繼續飛！"]));
    } else {
      el.classList.remove("sad"); void el.offsetWidth; el.classList.add("sad");
      setTimeout(function(){ el.classList.remove("sad"); }, 1550);
      if(Math.random() < 0.35) say(pick(["沒關係，下一題再來。", "先把解析看完，再出發。"]));
    }
  };
  window.frierenBoss = function(on, intro){
    bossMode = !!on;
    if(bossMode && intro) say("魔王要來了，我來助陣！", 2800);
    restart();
  };
  window.frierenScreen = function(id){
    /* 戰鬥/作答畫面：角色不吃點擊（pointer-events 由 .no-touch 控制）且退出 Tab 順序，
       隨機遊走壓到選項時點擊直達選項；首頁等其他畫面保留招呼互動（DV19-D1） */
    var noTouch = (id === "screen-game");
    el.classList.toggle("no-touch", noTouch);
    if(boyEl) boyEl.classList.toggle("no-touch", noTouch);
    if(btn) btn.tabIndex = noTouch ? -1 : 0;
    if(boyBtn) boyBtn.tabIndex = noTouch ? -1 : 0;
    restart();
  };
  window.addEventListener("resize", function(){
    if(reduced){ /* 停靠位置隨視窗尺寸重算，維持左右下角 */
      fri.pos = clampPos({x: window.innerWidth - size().w - 6, y: window.innerHeight - size().h - 92});
      if(boy) boy.pos = clampPos({x: 6, y: window.innerHeight - size().h - 92});
    } else {
      fri.pos = clampPos(fri.pos);
      if(boy) boy.pos = clampPos(boy.pos);
    }
    apply(fri); apply(boy);
    if(hugging) placeHug();
  });
  apply(fri); apply(boy);
  if(!reduced) requestAnimationFrame(frame);
})();
/* FRIEREN-JS-END */
