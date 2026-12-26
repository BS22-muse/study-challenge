/* vendor_core/map-engine.js — 低頻：闖關地圖渲染/路線/鏡頭 follow（原 script 11，圖改 vendor_core/assets/ 路徑；window.updateJourneyMap/journeyToStage 介面不變） */
/* MAP-JS-START */
(function(){
  var ANCH = [[1,38,88.5],[5,43,81],[10,47,75.5],[15,50.5,65],[20,57,58],[25,51,50.5],[30,45,45.5],[35,48.5,39],[40,52.5,34.5],[45,47.5,23],[49,48.3,16],[50,48.8,14]];
  function nodePos(stage){
    for(var k=0;k<ANCH.length-1;k++){
      var a=ANCH[k], b=ANCH[k+1];
      if(stage>=a[0] && stage<=b[0]){
        var t=(stage-a[0])/(b[0]-a[0]);
        var x=a[1]+(b[1]-a[1])*t, y=a[2]+(b[2]-a[2])*t;
        if(stage!==a[0] && stage!==b[0]){ x += (((stage*37)%7)-3)*0.5; y += (((stage*53)%5)-2)*0.45; }
        return {x:x, y:y};
      }
    }
    return {x:40, y:10.5};
  }
  var STOPS = {
    1:{label:"晨曦王都", title:"旅途起點 · 晨曦王都／南部邊境", desc:"從這裡出發，沿著地圖上的虛線一路向北：50 題、五位魔王，終點是古王陵墓。"},
    10:{label:"莫爾加", title:"第 10 題魔王 蝕影賢者 莫爾加 · 峽谷遺跡", desc:"羊角面具、紫色魔法陣，北上之路第一道關卡的守門人。"},
    20:{label:"裂谷", title:"第 20 題魔王 蒼炎赤龍 · 裂谷", desc:"赤龍盤踞在峭壁上，噴吐蒼藍火焰，山道從牠的翼下穿過。"},
    30:{label:"賽琳娜", title:"第 30 題魔王 裁決之衡 賽琳娜 · 古城遺跡", desc:"金色天秤高舉，在斷柱殘垣之間裁決每一個答案。"},
    40:{label:"維克多", title:"第 40 題魔王 猩紅使者 維克多 · 北方小鎮", desc:"月夜的石板街上，猩紅魔法如緞帶纏繞在他的指尖。"},
    50:{label:"古王陵墓", title:"第 50 題最終魔王 幻鏡之影 · 古王陵墓", desc:"旅途最北端的陵墓深處，鏡影法師等著最後的挑戰者。"}
  };
  function buildMap(el, isGame){
    if(!el) return null;
    var pts = [];
    for(var s=1;s<=50;s++) pts.push(nodePos(s));
    var line = pts.map(function(p){ return (p.x*11.79).toFixed(1)+","+(p.y*6.63).toFixed(1); }).join(" ");
    var inner = document.createElement("div");
    inner.className = "jmap-inner";
    inner.innerHTML = '<img class="jmap-img" src="vendor_core/assets/map-parchment.webp" alt="羊皮紙闖關地圖：從南部的晨曦王都出發，沿虛線一路向北，經過五位魔王，抵達最北端的古王陵墓">'
      + '<svg class="jmap-path" viewBox="0 0 1179 663" preserveAspectRatio="none" aria-hidden="true">'
      + '<polyline points="'+line+'" fill="none" stroke="rgba(26,21,16,.62)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>'
      + '<polyline points="'+line+'" fill="none" stroke="rgba(45,212,191,.85)" stroke-width="5" stroke-dasharray="0.1 11" stroke-linecap="round" vector-effect="non-scaling-stroke"/>'
      + '<polyline class="jm-done" points="" fill="none" stroke="#f5c451" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';
    var pop = document.createElement("div");
    pop.className = "jmap-pop";
    pop.innerHTML = '<button class="pop-close" aria-label="關閉說明">×</button><b></b><p></p>';
    el.appendChild(pop);
    function showStop(stage){
      var st = STOPS[stage]; if(!st) return;
      pop.querySelector("b").textContent = st.title;
      pop.querySelector("p").textContent = st.desc;
      pop.classList.add("show");
    }
    pop.querySelector(".pop-close").addEventListener("click", function(){ pop.classList.remove("show"); });
    pts.forEach(function(p, idx){
      var d = document.createElement("div");
      d.className = "jmap-node" + ((idx+1)%10===0 ? " boss" : "");
      d.style.left = p.x+"%"; d.style.top = p.y+"%";
      d.title = "第 " + (idx+1) + " 題" + ((idx+1)%10===0 ? " · 魔王戰" : "");
      var stp = STOPS[idx+1];
      if(stp){
        d.classList.add("clickable");
        d.title = stp.title + "（點一下看說明）";
        d.addEventListener("click", function(){ showStop(idx+1); });
        var lab = document.createElement("div");
        lab.className = "jmap-label" + ((idx+1)%10===0 ? " bosslab" : "");
        lab.style.left = p.x+"%"; lab.style.top = p.y+"%";
        lab.textContent = stp.label;
        lab.addEventListener("click", function(){ showStop(idx+1); });
        inner.appendChild(lab);
      }
      inner.appendChild(d);
    });
    var marker = document.createElement("div");
    marker.className = "jmap-marker";
    marker.innerHTML = '<img src="vendor_core/assets/frieren.webp" alt="Q 版小芙莉蓮站在目前的闖關位置">';
    inner.appendChild(marker);
    el.appendChild(inner);
    return {el:el, inner:inner, pts:pts, nodes:inner.querySelectorAll(".jmap-node"), done:inner.querySelector(".jm-done"), marker:marker, game:!!isGame, stage:1};
  }
  function follow(m){
    var W = m.el.clientWidth, H = m.el.clientHeight;
    if(!W || !H){
      if((m._retry||0) < 40){ m._retry = (m._retry||0)+1; requestAnimationFrame(function(){ follow(m); }); }
      return;
    }
    m._retry = 0;
    var innerH = W * 663 / 1179;
    var nodeY = m.pts[m.stage-1].y / 100 * innerH;
    var top = Math.max(H - innerH, Math.min(0, H/2 - nodeY));
    m.inner.style.transform = "translateY(" + top.toFixed(1) + "px)";
  }
  function setStage(m, stage){
    if(!m) return;
    m.stage = stage;
    for(var i=0;i<m.nodes.length;i++){
      m.nodes[i].classList.toggle("done", i+1 < stage);
      m.nodes[i].classList.toggle("now", i+1 === stage);
    }
    var pts = [];
    for(var s=1;s<=stage;s++){ var p=m.pts[s-1]; pts.push((p.x*11.79).toFixed(1)+","+(p.y*6.63).toFixed(1)); }
    m.done.setAttribute("points", pts.join(" "));
    var cur = m.pts[stage-1];
    m.marker.style.left = cur.x+"%";
    m.marker.style.top = cur.y+"%";
    if(m.game) follow(m);
  }
  var home = buildMap(document.getElementById("jmap-home"), false);
  var game = buildMap(document.getElementById("jmap-game"), true);
  var journey = buildMap(document.getElementById("jmap-journey"), false);
  setStage(home, 1);
  setStage(game, 1);
  setStage(journey, 1);
  window.updateJourneyMap = function(stage){ setStage(game, stage); setStage(journey, stage); };
  window.journeyToStage = function(stage){ setStage(journey, stage); };
  window.addEventListener("resize", function(){ if(game) follow(game); });
})();
/* MAP-JS-END */
