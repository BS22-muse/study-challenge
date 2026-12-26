/* vendor_core/whiteboard.js — 低頻：小白板＋數學幾何示意圖（原 script 12，原樣搬移；掛接 window.renderBattle，須在 app.js 之後載入） */
/* ===== 小白板（物理、數學）＋數學幾何示意圖 ===== */
(function(){
  var tool = "pencil", drawing = false, last = null, wbQid = null, sized = false, activePointerId = null, restoreGen = 0;
  function $(id){ return document.getElementById(id); }
  var canvas = $("wb-canvas"), panel = $("wb-panel"), toggle = $("wb-toggle");
  function sizeCanvas(){
    var w = canvas.clientWidth || 320, h = 300, dpr = window.devicePixelRatio || 1;
    var keep = null;
    if(sized && canvas.width) { try{ keep = canvas.toDataURL(); }catch(e){} }
    canvas.width = Math.round(w*dpr); canvas.height = Math.round(h*dpr);
    var ctx = canvas.getContext("2d"); ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    if(keep){ var gen = restoreGen; var img = new Image(); img.onload = function(){ if(gen === restoreGen) ctx.drawImage(img,0,0,w,h); }; img.src = keep; } /* 全清後舊還原不得復活筆跡（D4） */
    sized = true;
  }
  function clearBoard(){ restoreGen++; var ctx = canvas.getContext("2d"); ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0,0,canvas.width,canvas.height); ctx.restore(); }
  function setTool(t){ tool = t; $("wb-pencil").className = t==="pencil" ? "wb-on" : ""; $("wb-eraser").className = t==="eraser" ? "wb-on" : ""; }
  function pos(e){ var r = canvas.getBoundingClientRect(); return {x:e.clientX-r.left, y:e.clientY-r.top}; }
  function start(e){
    if(drawing) return; /* 多指：只接受第一指，第二指/掌觸不得劫持筆跡（D2） */
    e.preventDefault(); drawing = true; activePointerId = (e.pointerId != null ? e.pointerId : null); last = pos(e);
    try{ if(canvas.setPointerCapture && e.pointerId != null) canvas.setPointerCapture(e.pointerId); }catch(err){} /* 劃出畫布仍續畫（D3） */
    move(e);
  }
  function move(e){
    if(!drawing) return;
    if(activePointerId != null && e.pointerId !== activePointerId) return;
    if(e.buttons === 0){ end(e); return; } /* 已放開（無 capture 時）不得續畫 */
    e.preventDefault();
    var p = pos(e), ctx = canvas.getContext("2d");
    ctx.globalCompositeOperation = tool==="eraser" ? "destination-out" : "source-over";
    ctx.strokeStyle = "#222"; ctx.lineWidth = tool==="eraser" ? 20 : 2.6;
    ctx.beginPath(); ctx.moveTo(last.x,last.y); ctx.lineTo(p.x,p.y); ctx.stroke();
    last = p;
  }
  function end(e){
    if(activePointerId != null && e && e.pointerId != null && e.pointerId !== activePointerId) return; /* 第二指放開不得結束第一指（D2） */
    drawing = false; last = null; activePointerId = null;
  }
  if(canvas){
    canvas.addEventListener("pointerdown", start);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    /* 不以 pointerleave 結束：setPointerCapture 後劃出邊界仍可續畫，up/cancel 才結束（D3） */
    canvas.addEventListener("touchstart", function(e){ e.preventDefault(); }, {passive:false});
    canvas.addEventListener("touchmove", function(e){ e.preventDefault(); }, {passive:false});
  }
  if(toggle) toggle.addEventListener("click", function(){
    panel.classList.toggle("hidden");
    if(!panel.classList.contains("hidden")) sizeCanvas();
  });
  $("wb-pencil").addEventListener("click", function(){ setTool("pencil"); });
  $("wb-eraser").addEventListener("click", function(){ setTool("eraser"); });
  $("wb-clear").addEventListener("click", clearBoard);
  $("wb-close").addEventListener("click", function(){ panel.classList.add("hidden"); });
  var resizeTimer = null;
  if(window.addEventListener) window.addEventListener("resize", function(){
    if(!panel || panel.classList.contains("hidden")) return; /* 開啟中旋轉/縮放：重設尺寸並還原筆跡（D5） */
    clearTimeout(resizeTimer); resizeTimer = setTimeout(sizeCanvas, 150);
  });

  /* 幾何示意圖：依考點畫通用圖形（非比例，數值以題幹為準） */
  function svgWrap(inner){ return '<svg viewBox="0 0 200 140" role="img" aria-label="幾何示意圖">'+inner+'</svg><figcaption>示意圖（非比例，數值以題幹為準）</figcaption>'; }
  var ST = 'fill="none" stroke="#f5c451" stroke-width="2.4"';
  var TX = 'fill="#e8e2d0" font-size="13" font-family="sans-serif"';
  function tri(labels){ return svgWrap('<polygon points="100,18 30,118 172,118" '+ST+'/><text x="94" y="14" '+TX+'>A</text><text x="16" y="128" '+TX+'>B</text><text x="174" y="128" '+TX+'>C</text>'+(labels||'')); }
  function circ(extra){ return svgWrap('<circle cx="100" cy="70" r="52" '+ST+'/><circle cx="100" cy="70" r="2.6" fill="#f5c451"/><text x="104" y="66" '+TX+'>O</text>'+(extra||'')); }
  function geoSVG(q){
    var tag = q.tag || "", t = q.q || "";
    if(/圓周角|圓內接/.test(tag)) return circ('<polygon points="100,18 48,104 156,100" '+ST+'/><text x="94" y="14" '+TX+'>A</text><text x="34" y="114" '+TX+'>B</text><text x="158" y="112" '+TX+'>C</text>');
    if(/扇形/.test(tag)) return circ('<path d="M100,70 L100,18 A52,52 0 0 1 146,96 Z" fill="rgba(245,196,81,.25)" stroke="#f5c451" stroke-width="2.4"/>');
    if(/圓柱/.test(tag)) return svgWrap('<ellipse cx="100" cy="34" rx="52" ry="15" '+ST+'/><path d="M48,34 L48,106 A52,15 0 0 0 152,106 L152,34" '+ST+'/><ellipse cx="100" cy="106" rx="52" ry="15" fill="none" stroke="#f5c451" stroke-dasharray="4 3"/>'); /* 須在 /圓/ 之前，否則圓柱體積被圓分支攔截（D1） */
    if(/圓/.test(tag)) return circ('<line x1="100" y1="70" x2="140" y2="38" stroke="#f5c451" stroke-width="2"/><text x="118" y="46" '+TX+'>r</text>');
    if(/梯形/.test(tag)) return svgWrap('<polygon points="62,32 138,32 170,112 30,112" '+ST+'/><line x1="62" y1="32" x2="62" y2="112" stroke="#f5c451" stroke-dasharray="4 3"/><text x="48" y="76" '+TX+'>高</text>');
    if(/平行四邊形/.test(tag)) return svgWrap('<polygon points="58,32 168,32 142,112 32,112" '+ST+'/><line x1="58" y1="32" x2="58" y2="112" stroke="#f5c451" stroke-dasharray="4 3"/><text x="40" y="76" '+TX+'>高</text>');
    if(/菱形/.test(tag)) return svgWrap('<polygon points="100,16 166,70 100,124 34,70" '+ST+'/><line x1="100" y1="16" x2="100" y2="124" stroke="#f5c451" stroke-dasharray="4 3"/><line x1="34" y1="70" x2="166" y2="70" stroke="#f5c451" stroke-dasharray="4 3"/>');
    if(/平行線/.test(tag)) return svgWrap('<line x1="20" y1="42" x2="180" y2="42" stroke="#f5c451" stroke-width="2.4"/><line x1="20" y1="100" x2="180" y2="100" stroke="#f5c451" stroke-width="2.4"/><line x1="64" y1="126" x2="136" y2="16" stroke="#e8e2d0" stroke-width="2.4"/><text x="88" y="38" '+TX+'>∠1</text><text x="108" y="116" '+TX+'>∠2</text>');
    if(/坐標/.test(tag)) return svgWrap('<line x1="20" y1="112" x2="186" y2="112" stroke="#e8e2d0" stroke-width="1.8"/><line x1="44" y1="128" x2="44" y2="12" stroke="#e8e2d0" stroke-width="1.8"/><circle cx="122" cy="48" r="4" fill="#f5c451"/><line x1="122" y1="48" x2="122" y2="112" stroke="#f5c451" stroke-dasharray="4 3"/><line x1="44" y1="48" x2="122" y2="48" stroke="#f5c451" stroke-dasharray="4 3"/><text x="128" y="44" '+TX+'>P</text><text x="182" y="126" '+TX+'>x</text><text x="30" y="20" '+TX+'>y</text>');
    if(/體積/.test(tag)) return svgWrap('<polygon points="46,52 126,52 126,116 46,116" '+ST+'/><polygon points="46,52 74,28 154,28 126,52" '+ST+'/><polygon points="126,52 154,28 154,92 126,116" '+ST+'/>');
    if(/多邊形|正多邊形/.test(tag)) return svgWrap('<polygon points="100,14 156,52 136,118 64,118 44,52" '+ST+'/>');
    if(/勾股/.test(tag)) return svgWrap('<polygon points="44,20 44,116 168,116" '+ST+'/><polyline points="44,98 62,98 62,116" fill="none" stroke="#f5c451" stroke-width="2"/><text x="30" y="72" '+TX+'>a</text><text x="100" y="132" '+TX+'>b</text><text x="112" y="62" '+TX+'>c</text>');
    if(/角度|補角|餘角/.test(tag) || /∠/.test(t)) return svgWrap('<line x1="30" y1="112" x2="178" y2="112" stroke="#f5c451" stroke-width="2.4"/><line x1="104" y1="112" x2="150" y2="30" stroke="#e8e2d0" stroke-width="2.4"/><path d="M74,112 A30,30 0 0 1 92,86" fill="none" stroke="#f5c451" stroke-width="2"/><text x="66" y="104" '+TX+'>∠A</text><text x="118" y="104" '+TX+'>∠B</text>');
    if(/三角形|相似|全等|等腰|外角|內角/.test(tag)) return tri();
    return tri();
  }

  /* 掛進 renderBattle：顯示/隱藏白板按鈕、換題清空、幾何圖 */
  var origRender = window.renderBattle;
  if(typeof origRender === "function"){
    window.renderBattle = function(){
      origRender.apply(this, arguments);
      try{
        var subj = (typeof S!=="undefined" && S) ? S.subject : "";
        var showWb = (subj==="phy" || subj==="math");
        toggle.classList.toggle("hidden", !showWb);
        var qid = S.current ? (S.current.id || S.current.q) : null;
        if(qid !== wbQid){ wbQid = qid; if(sized) clearBoard(); panel.classList.add("hidden"); }
        var fig = $("geo-fig");
        if(S.current && S.current.cat==="mgeo"){ fig.innerHTML = geoSVG(S.current); fig.classList.remove("hidden"); }
        else { fig.innerHTML = ""; fig.classList.add("hidden"); }
      }catch(e){}
    };
  }
})();
