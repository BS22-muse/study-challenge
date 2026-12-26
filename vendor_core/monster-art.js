/* vendor_core/monster-art.js — 低頻：手繪 SVG 怪物/魔王備援圖（原 script 8，原樣搬移） */
function monsterSVG(kind, c, boss){
  var aura = boss ? '<circle cx="100" cy="96" r="86" fill="none" stroke="#f5c451" stroke-width="2" stroke-dasharray="6 9" opacity=".75"/><circle cx="100" cy="96" r="74" fill="'+c+'" opacity=".16"/>' : '';
  var shadow = '<ellipse cx="100" cy="178" rx="56" ry="11" fill="rgba(0,0,0,.4)"/>';
  var eyes = function(x1,x2,y,r,glow){ return '<circle cx="'+x1+'" cy="'+y+'" r="'+r+'" fill="#fff"/><circle cx="'+x2+'" cy="'+y+'" r="'+r+'" fill="#fff"/><circle cx="'+x1+'" cy="'+y+'" r="'+(r*.52)+'" fill="'+(glow||'#1a2338')+'"/><circle cx="'+x2+'" cy="'+y+'" r="'+(r*.52)+'" fill="'+(glow||'#1a2338')+'"/>'; };
  var body = '';
  if(kind==="slime"){
    body = '<path d="M100 34 C142 34 168 82 168 124 C168 158 140 174 100 174 C60 174 32 158 32 124 C32 82 58 34 100 34Z" fill="'+c+'"/>'
      + '<ellipse cx="72" cy="72" rx="20" ry="12" fill="#fff" opacity=".45" transform="rotate(-24 72 72)"/>'
      + eyes(78,122,112,11) + '<path d="M88 138 Q100 148 112 138" stroke="#1a2338" stroke-width="5" fill="none" stroke-linecap="round"/>'
      + '<circle cx="58" cy="132" r="8" fill="#ffa8c5" opacity=".8"/><circle cx="142" cy="132" r="8" fill="#ffa8c5" opacity=".8"/>';
  } else if(kind==="goblin" || kind==="imp"){
    var horns = kind==="imp"
      ? '<path d="M62 52 Q48 22 30 16 Q44 44 52 62Z" fill="#5f3dc4"/><path d="M138 52 Q152 22 170 16 Q156 44 148 62Z" fill="#5f3dc4"/>'
      : '<path d="M58 78 L14 58 L44 104Z" fill="'+c+'"/><path d="M142 78 L186 58 L156 104Z" fill="'+c+'"/>';
    body = horns
      + '<path d="M64 150 Q100 132 136 150 L146 178 L54 178Z" fill="#5b4326"/>'
      + '<circle cx="100" cy="98" r="52" fill="'+c+'"/>'
      + '<path d="M62 82 L88 92 M138 82 L112 92" stroke="#1a2338" stroke-width="6" stroke-linecap="round"/>'
      + eyes(80,120,104,9,'#b3272d')
      + '<path d="M76 132 Q100 146 124 132 L118 146 L108 136 L100 148 L92 136 L82 146Z" fill="#fff"/>';
  } else if(kind==="mimic"){
    body = '<path d="M34 92 Q100 30 166 92 L166 106 L34 106Z" fill="#8a5a2b"/>'
      + '<rect x="34" y="106" width="132" height="66" rx="8" fill="#a06a33"/>'
      + '<rect x="34" y="106" width="132" height="14" fill="#5b4326"/>'
      + '<path d="M44 106 L56 128 L68 106 L80 128 L92 106 L104 128 L116 106 L128 128 L140 106 L152 128 L160 106Z" fill="#fff"/>'
      + '<path d="M84 140 Q100 172 122 146 Q104 138 84 140Z" fill="#e64980"/>'
      + eyes(72,128,76,10,'#b3272d')
      + '<rect x="90" y="122" width="20" height="26" rx="4" fill="#f5c451"/>';
  } else if(kind==="bat"){
    body = '<path d="M78 96 Q34 60 12 84 Q30 96 24 118 Q48 108 58 130 Q70 112 82 118Z" fill="'+c+'"/>'
      + '<path d="M122 96 Q166 60 188 84 Q170 96 176 118 Q152 108 142 130 Q130 112 118 118Z" fill="'+c+'"/>'
      + '<path d="M76 62 L66 30 L92 48Z" fill="'+c+'"/><path d="M124 62 L134 30 L108 48Z" fill="'+c+'"/>'
      + '<ellipse cx="100" cy="112" rx="36" ry="46" fill="'+c+'"/>'
      + '<ellipse cx="100" cy="130" rx="20" ry="26" fill="#fff" opacity=".28"/>'
      + eyes(86,114,100,8,'#e03131')
      + '<path d="M88 124 L94 138 L100 126 L106 138 L112 124Z" fill="#fff"/>';
  } else if(kind==="mushroom"){
    body = '<path d="M70 108 L64 168 Q100 182 136 168 L130 108Z" fill="#f1e3c8"/>'
      + '<path d="M100 26 C150 26 176 66 176 96 Q100 116 24 96 C24 66 50 26 100 26Z" fill="'+c+'"/>'
      + '<circle cx="66" cy="64" r="13" fill="#fff" opacity=".9"/><circle cx="124" cy="50" r="10" fill="#fff" opacity=".9"/><circle cx="146" cy="82" r="8" fill="#fff" opacity=".9"/>'
      + eyes(84,116,136,8) + '<path d="M90 154 Q100 160 110 154" stroke="#1a2338" stroke-width="4" fill="none" stroke-linecap="round"/>';
  } else if(kind==="skeleton"){
    body = '<path d="M70 138 L130 138 M74 154 L126 154 M80 170 L120 170" stroke="#e9ecef" stroke-width="8" stroke-linecap="round"/>'
      + '<path d="M100 28 C140 28 158 58 158 92 C158 116 146 128 132 134 L132 152 L68 152 L68 134 C54 128 42 116 42 92 C42 58 60 28 100 28Z" fill="#f1f3f5"/>'
      + '<circle cx="76" cy="92" r="15" fill="#1a2338"/><circle cx="124" cy="92" r="15" fill="#1a2338"/>'
      + '<circle cx="76" cy="92" r="5" fill="#f5c451"/><circle cx="124" cy="92" r="5" fill="#f5c451"/>'
      + '<path d="M100 104 L92 122 L108 122Z" fill="#1a2338"/>'
      + '<path d="M78 140 L78 152 M92 140 L92 152 M108 140 L108 152 M122 140 L122 152" stroke="#adb5bd" stroke-width="4"/>';
  } else if(kind==="ghost"){
    body = '<path d="M100 30 C142 30 160 66 160 104 L160 168 L138 150 L118 168 L100 150 L82 168 L62 150 L40 168 L40 104 C40 66 58 30 100 30Z" fill="'+c+'" opacity=".94"/>'
      + '<ellipse cx="72" cy="66" rx="16" ry="10" fill="#fff" opacity=".55" transform="rotate(-22 72 66)"/>'
      + eyes(78,122,96,10) + '<ellipse cx="100" cy="124" rx="10" ry="14" fill="#1a2338"/>'
      + '<circle cx="58" cy="118" r="8" fill="#ffa8c5" opacity=".85"/><circle cx="142" cy="118" r="8" fill="#ffa8c5" opacity=".85"/>';
  } else if(kind==="wolf"){
    body = '<path d="M56 66 L44 18 L88 44Z" fill="'+c+'"/><path d="M144 66 L156 18 L112 44Z" fill="'+c+'"/>'
      + '<path d="M100 38 C142 38 160 72 154 108 L128 158 Q100 176 72 158 L46 108 C40 72 58 38 100 38Z" fill="'+c+'"/>'
      + '<path d="M72 122 Q100 108 128 122 L116 158 Q100 168 84 158Z" fill="#e7eefb"/>'
      + '<ellipse cx="100" cy="132" rx="13" ry="9" fill="#1a2338"/>'
      + '<path d="M84 152 L92 164 L100 154 L108 164 L116 152Z" fill="#fff"/>'
      + eyes(74,126,92,9,'#e8590c')
      + '<path d="M58 76 L86 86 M142 76 L114 86" stroke="#1a2338" stroke-width="6" stroke-linecap="round"/>';
  } else if(kind==="spider"){
    var legs='';
    for(var i=0;i<4;i++){ var y=92+i*20;
      legs += '<path d="M66 '+y+' Q30 '+(y-16)+' 16 '+(y+22)+'" stroke="'+c+'" stroke-width="9" fill="none" stroke-linecap="round"/>'
            + '<path d="M134 '+y+' Q170 '+(y-16)+' 184 '+(y+22)+'" stroke="'+c+'" stroke-width="9" fill="none" stroke-linecap="round"/>';
    }
    body = legs + '<ellipse cx="100" cy="128" rx="44" ry="42" fill="'+c+'"/><circle cx="100" cy="82" r="30" fill="'+c+'"/>'
      + '<circle cx="88" cy="78" r="7" fill="#ff8787"/><circle cx="112" cy="78" r="7" fill="#ff8787"/>'
      + '<circle cx="76" cy="92" r="5" fill="#ff8787"/><circle cx="124" cy="92" r="5" fill="#ff8787"/>'
      + '<path d="M84 100 L92 116 L100 102 L108 116 L116 100Z" fill="#fff"/>';
  } else if(kind==="golem"){
    body = '<path d="M52 118 L148 118 L162 176 L38 176Z" fill="'+c+'"/>'
      + '<path d="M62 44 L138 44 L150 112 L50 112Z" fill="'+c+'"/>'
      + '<path d="M62 44 L100 70 L138 44 L150 112 L100 92 L50 112Z" fill="#fff" opacity=".16"/>'
      + '<rect x="66" y="76" width="22" height="10" rx="5" fill="#ffd43b"/><rect x="112" y="76" width="22" height="10" rx="5" fill="#ffd43b"/>'
      + '<path d="M78 100 L122 100" stroke="#1a2338" stroke-width="7" stroke-linecap="round"/>'
      + '<path d="M84 128 L96 148 L88 166 M122 124 L112 144" stroke="#1a2338" stroke-width="4" fill="none" opacity=".5"/>';
  } else if(kind==="owl"){
    body = '<path d="M58 52 L48 18 L84 38Z" fill="'+c+'"/><path d="M142 52 L152 18 L116 38Z" fill="'+c+'"/>'
      + '<ellipse cx="100" cy="108" rx="56" ry="68" fill="'+c+'"/>'
      + '<ellipse cx="100" cy="138" rx="34" ry="36" fill="#fff" opacity=".85"/>'
      + '<circle cx="78" cy="88" r="19" fill="#fff"/><circle cx="122" cy="88" r="19" fill="#fff"/>'
      + '<circle cx="78" cy="88" r="9" fill="#1a2338"/><circle cx="122" cy="88" r="9" fill="#1a2338"/>'
      + '<path d="M100 102 L88 114 L112 114Z" fill="#f08c00"/>'
      + '<path d="M46 108 Q30 140 48 162 M154 108 Q170 140 152 162" stroke="'+c+'" stroke-width="13" fill="none" stroke-linecap="round"/>';
  } else if(kind==="elder"){
    body = '<path d="M156 40 L168 176" stroke="#8a5a2b" stroke-width="8" stroke-linecap="round"/>'
      + '<circle cx="154" cy="34" r="17" fill="#74c0fc"/><circle cx="154" cy="34" r="26" fill="#74c0fc" opacity=".25"/>'
      + '<path d="M100 22 C140 22 152 62 150 96 L162 178 L38 178 L50 96 C48 62 60 22 100 22Z" fill="'+c+'"/>'
      + '<path d="M100 40 C126 40 136 64 134 92 Q100 108 66 92 C64 64 74 40 100 40Z" fill="#f1e3c8"/>'
      + '<path d="M72 96 Q100 150 128 96 L122 160 Q100 176 78 160Z" fill="#e9ecef"/>'
      + eyes(84,116,78,7,'#b3272d')
      + '<path d="M64 62 Q100 34 136 62 L128 44 Q100 28 72 44Z" fill="#1a2338" opacity=".35"/>';
  } else { /* demon boss */
    body = '<path d="M66 108 Q18 78 8 34 Q44 44 58 78 Q44 66 30 68 Q52 92 70 96Z" fill="'+c+'" opacity=".85"/>'
      + '<path d="M134 108 Q182 78 192 34 Q156 44 142 78 Q156 66 170 68 Q148 92 130 96Z" fill="'+c+'" opacity=".85"/>'
      + '<path d="M64 54 Q44 14 18 8 Q40 40 48 66Z" fill="#e9ecef"/><path d="M136 54 Q156 14 182 8 Q160 40 152 66Z" fill="#e9ecef"/>'
      + '<path d="M62 146 Q100 128 138 146 L150 178 L50 178Z" fill="#1a2338"/>'
      + '<circle cx="100" cy="96" r="54" fill="'+c+'"/>'
      + '<path d="M100 42 L112 62 L100 76 L88 62Z" fill="#f5c451"/>'
      + '<path d="M58 80 L88 92 M142 80 L112 92" stroke="#1a2338" stroke-width="7" stroke-linecap="round"/>'
      + eyes(78,122,104,10,'#ffd43b')
      + '<path d="M72 134 Q100 150 128 134 L120 152 L108 140 L100 154 L92 140 L80 152Z" fill="#fff"/>';
  }
  return '<svg viewBox="0 0 200 200" role="img" aria-label="怪物">'+aura+shadow+body+'</svg>';
}
function heartSVG(lost, gain){
  return '<svg class="heart'+(lost?' lost':'')+(gain?' gain':'')+'" viewBox="0 0 32 30" aria-hidden="true">'
    + '<path d="M16 28 C6 20 2 14.5 2 9.5 C2 4.8 5.6 2 9.5 2 C12.4 2 14.9 3.6 16 5.6 C17.1 3.6 19.6 2 22.5 2 C26.4 2 30 4.8 30 9.5 C30 14.5 26 20 16 28Z" fill="#e03131" stroke="#a61e1e" stroke-width="1.6"/>'
    + '<ellipse cx="10" cy="9" rx="3.4" ry="2.2" fill="#fff" opacity=".55" transform="rotate(-24 10 9)"/></svg>';
}

/* ================= 五大魔王立繪（手繪 SVG 備援） ================= */
function bossSVG(id){
  var P = {
  aura:
    '<svg viewBox="0 0 200 200" role="img" aria-label="賽琳娜">'
    + '<path d="M64 46 Q42 14 18 12 Q38 38 50 60Z" fill="#33243f"/><path d="M136 46 Q158 14 182 12 Q162 38 150 60Z" fill="#33243f"/>'
    + '<path d="M100 16 C58 16 44 52 46 92 C47 126 40 156 30 184 L58 184 C54 152 56 128 58 106 L142 106 C144 128 146 152 142 184 L170 184 C160 156 153 126 154 92 C156 52 142 16 100 16Z" fill="#e79ec0"/>'
    + '<path d="M52 70 C50 110 52 148 46 178 M148 70 C150 110 148 148 154 178" stroke="#c96b9c" stroke-width="3" fill="none" opacity=".7"/>'
    + '<ellipse cx="100" cy="86" rx="40" ry="44" fill="#f6ddc8"/>'
    + '<path d="M60 84 C58 48 76 33 100 33 C124 33 142 48 140 84 C130 62 118 53 100 53 C82 53 70 62 60 84Z" fill="#eda9c6"/>'
    + '<path d="M60 78 C54 110 56 142 62 170 L77 170 C71 140 71 108 75 84Z" fill="#e79ec0"/><path d="M140 78 C146 110 144 142 138 170 L123 170 C129 140 129 108 125 84Z" fill="#e79ec0"/>'
    + '<path d="M67 83 Q79 78 91 83 M109 83 Q121 78 133 83" stroke="#2a2138" stroke-width="2.6" fill="none" stroke-linecap="round"/>'
    + '<ellipse cx="79" cy="90" rx="5.6" ry="7.6" fill="#7b2d8b"/><ellipse cx="121" cy="90" rx="5.6" ry="7.6" fill="#7b2d8b"/>'
    + '<circle cx="81" cy="87" r="2" fill="#fff"/><circle cx="123" cy="87" r="2" fill="#fff"/>'
    + '<path d="M70 74 Q79 70 88 74 M112 74 Q121 70 130 74" stroke="#8a4a6b" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
    + '<path d="M92 116 Q100 121 109 115" stroke="#2a2138" stroke-width="2.6" fill="none" stroke-linecap="round"/>'
    + '<circle cx="65" cy="106" r="5.5" fill="#f2a0b5" opacity=".6"/><circle cx="135" cy="106" r="5.5" fill="#f2a0b5" opacity=".6"/>'
    + '<path d="M66 148 Q100 134 134 148 L146 188 L54 188Z" fill="#3c2349"/>'
    + '<path d="M82 143 L100 163 L118 143 L109 137 L100 148 L91 137Z" fill="#f3e9d2"/>'
    + '<path d="M100 163 L100 186" stroke="#f5c451" stroke-width="3"/>'
    + '<circle cx="158" cy="76" r="12" fill="#f5c451" opacity=".22"/>'
    + '<g stroke="#d99a06" stroke-width="3.4" fill="none" stroke-linecap="round"><path d="M158 84 L158 148"/><path d="M134 96 L182 96"/></g>'
    + '<circle cx="158" cy="78" r="5.5" fill="#f5c451"/>'
    + '<path d="M140 96 L134 112 M140 96 L146 112" stroke="#d99a06" stroke-width="2"/><path d="M176 96 L170 118 M176 96 L182 118" stroke="#d99a06" stroke-width="2"/>'
    + '<path d="M126 112 Q140 123 154 112 Q140 118 126 112Z" fill="#f5c451"/><path d="M162 118 Q176 129 190 118 Q176 124 162 118Z" fill="#f5c451"/>'
    + '</svg>',
  qual:
    '<svg viewBox="0 0 200 200" role="img" aria-label="莫爾加">'
    + '<path d="M66 42 Q54 18 38 14 Q50 34 55 50Z" fill="#4a4038"/><path d="M134 42 Q146 18 162 14 Q150 34 145 50Z" fill="#4a4038"/>'
    + '<path d="M100 14 C60 14 46 48 48 88 L50 152 L150 152 L152 88 C154 48 140 14 100 14Z" fill="#c9cfd8"/>'
    + '<ellipse cx="100" cy="84" rx="40" ry="44" fill="#eecfae"/>'
    + '<path d="M62 78 C62 46 78 32 100 32 C122 32 138 46 138 78 C128 58 116 50 100 50 C84 50 72 58 62 78Z" fill="#dfe4ea"/>'
    + '<path d="M72 64 Q85 60 95 64 M105 64 Q115 60 128 64" stroke="#c9a173" stroke-width="2.2" fill="none"/>'
    + '<path d="M65 76 L93 81 M107 81 L135 76" stroke="#eef1f5" stroke-width="5.5" stroke-linecap="round"/>'
    + '<ellipse cx="79" cy="89" rx="5.6" ry="4.6" fill="#8a5a1d"/><ellipse cx="121" cy="89" rx="5.6" ry="4.6" fill="#8a5a1d"/>'
    + '<path d="M71 84 Q79 81 87 84 M113 84 Q121 81 129 84" stroke="#2a2138" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
    + '<path d="M100 90 L96 104 Q100 108 105 104" stroke="#c9a173" stroke-width="2.4" fill="none"/>'
    + '<path d="M63 102 Q65 162 100 180 Q135 162 137 102 Q121 130 100 130 Q79 130 63 102Z" fill="#dfe4ea"/>'
    + '<path d="M83 110 Q100 101 117 110 Q109 121 100 119 Q91 121 83 110Z" fill="#f2f5f8"/>'
    + '<path d="M84 140 Q92 162 100 172 M116 140 Q108 162 100 172" stroke="#b9c2cd" stroke-width="2.4" fill="none"/>'
    + '<path d="M58 148 Q100 136 142 148 L152 188 L48 188Z" fill="#17171f"/>'
    + '<path d="M78 144 L100 157 L122 144 L122 130 L100 141 L78 130Z" fill="#26262f"/>'
    + '<path d="M48 156 Q100 190 152 156" stroke="#9aa3b2" stroke-width="5" fill="none" stroke-dasharray="7 5"/>'
    + '<path d="M52 170 Q100 198 148 170" stroke="#7d8798" stroke-width="5" fill="none" stroke-dasharray="7 5"/>'
    + '<path d="M60 134 Q52 160 56 188" stroke="#9aa3b2" stroke-width="5" fill="none" stroke-dasharray="7 5"/>'
    + '<rect x="93" y="172" width="14" height="12" rx="2.5" fill="#6b7280"/><path d="M96.5 172 v-4.5 a3.5 3.5 0 0 1 7 0 v4.5" stroke="#6b7280" stroke-width="2.6" fill="none"/>'
    + '<circle cx="100" cy="178" r="1.8" fill="#2a2f38"/>'
    + '</svg>',
  revolte:
    '<svg viewBox="0 0 200 200" role="img" aria-label="維克多">'
    + '<path d="M100 18 C63 18 49 47 51 84 L53 132 L71 132 C65 97 67 70 75 50 L125 50 C133 70 135 97 129 132 L147 132 L149 84 C151 47 137 18 100 18Z" fill="#ecc964"/>'
    + '<path d="M98 20 C114 6 140 9 150 25 C135 20 120 25 110 36 C117 27 109 17 98 20Z" fill="#f2d67c"/>'
    + '<ellipse cx="100" cy="86" rx="39" ry="43" fill="#f6ddc8"/>'
    + '<path d="M61 81 C60 49 78 35 102 35 C126 35 141 51 139 81 C132 57 117 47 95 47 C77 47 68 60 61 81Z" fill="#f2d67c"/>'
    + '<path d="M67 85 L91 82 M109 82 L133 85" stroke="#2a2138" stroke-width="3" stroke-linecap="round"/>'
    + '<ellipse cx="79" cy="91" rx="5.6" ry="7.2" fill="#a31621"/><ellipse cx="121" cy="91" rx="5.6" ry="7.2" fill="#a31621"/>'
    + '<circle cx="81" cy="88" r="1.8" fill="#fff"/><circle cx="123" cy="88" r="1.8" fill="#fff"/>'
    + '<path d="M68 73 Q79 68 90 72 M110 70 Q122 66 132 71" stroke="#8a6a1d" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
    + '<path d="M100 92 L97 106 Q100 109 104 106" stroke="#d8a97e" stroke-width="2.2" fill="none"/>'
    + '<path d="M91 118 Q102 125 113 116" stroke="#2a2138" stroke-width="2.6" fill="none" stroke-linecap="round"/>'
    + '<circle cx="142" cy="103" r="2.7" fill="#f5c451"/>'
    + '<path d="M64 148 Q100 136 136 148 L148 188 L52 188Z" fill="#33262e"/>'
    + '<path d="M87 143 L100 159 L113 143 L113 188 L87 188Z" fill="#f4efe6"/>'
    + '<path d="M93 144 L100 153 L107 144 L105 168 L100 177 L95 168Z" fill="#b3272d"/><circle cx="100" cy="159" r="3.4" fill="#7b1d22"/>'
    + '<path d="M63 149 L85 141 M137 149 L115 141" stroke="#d99a06" stroke-width="3" stroke-linecap="round"/>'
    + '<path d="M166 108 C142 92 118 104 94 92 M168 120 C144 120 126 132 104 126 M163 98 C148 78 126 76 108 64" stroke="#d6455b" stroke-width="2.2" fill="none" opacity=".85"/>'
    + '<circle cx="94" cy="92" r="2.8" fill="#d6455b"/><circle cx="104" cy="126" r="2.8" fill="#d6455b"/><circle cx="108" cy="64" r="2.8" fill="#d6455b"/>'
    + '<circle cx="169" cy="118" r="8.5" fill="#f6ddc8"/><path d="M162 110 L158 100 M168 108 L166 97 M175 111 L176 100" stroke="#f6ddc8" stroke-width="4" stroke-linecap="round"/>'
    + '</svg>',
  lugner:
    '<svg viewBox="0 0 200 200" role="img" aria-label="蒼炎赤龍">'
    + '<path d="M96 80 Q42 28 12 32 Q44 50 38 80 Q62 66 80 88Z" fill="#a61e1e"/>'
    + '<path d="M120 76 Q158 24 190 30 Q160 48 168 78 Q144 62 128 84Z" fill="#a61e1e"/>'
    + '<path d="M74 152 Q36 162 20 134 Q46 132 60 142Z" fill="#8c1d24"/>'
    + '<ellipse cx="102" cy="124" rx="35" ry="44" fill="#c92a2a"/>'
    + '<ellipse cx="102" cy="136" rx="19" ry="31" fill="#f1e3c8"/>'
    + '<path d="M84 88 L94 72 L100 90 L108 70 L114 90 L124 74 L126 94" fill="#e8590c"/>'
    + '<path d="M100 88 Q102 58 126 48 L154 56 L136 70 Q126 84 120 98Z" fill="#c92a2a"/>'
    + '<path d="M126 50 L116 30 L134 42Z" fill="#e9ecef"/>'
    + '<circle cx="133" cy="58" r="3.6" fill="#74c0fc"/>'
    + '<path d="M136 70 L154 62 L142 78Z" fill="#8c1d24"/>'
    + '<path d="M152 60 Q182 74 190 106 Q170 96 162 82 Q168 106 152 120 Q147 88 152 60Z" fill="#4dabf7" opacity=".92"/>'
    + '<path d="M156 72 Q172 84 176 102 Q164 94 160 84 Q162 100 154 108 Q152 88 156 72Z" fill="#d0ebff"/>'
    + '<path d="M74 158 L66 182 L86 182 L88 162Z" fill="#a61e1e"/><path d="M118 162 L120 182 L140 182 L132 158Z" fill="#a61e1e"/>'
    + '</svg>',
  fake:
    '<svg viewBox="0 0 200 200" role="img" aria-label="幻鏡之影">'
    + '<path d="M100 14 C58 14 44 50 46 94 L48 182 L152 182 L154 94 C156 50 142 14 100 14Z" fill="#e6eaee"/>'
    + '<path d="M52 82 C38 118 36 150 42 184 L63 184 C57 148 59 114 65 88Z" fill="#edf0f3"/><path d="M148 82 C162 118 164 150 158 184 L137 184 C143 148 141 114 135 88Z" fill="#edf0f3"/>'
    + '<circle cx="55" cy="84" r="3.6" fill="#5e6a75"/><circle cx="145" cy="84" r="3.6" fill="#5e6a75"/>'
    + '<path d="M59 86 L31 70 L49 105Z" fill="#f0d7c2"/><path d="M141 86 L169 70 L151 105Z" fill="#f0d7c2"/>'
    + '<circle cx="37" cy="99" r="2.8" fill="#8c2430"/><circle cx="163" cy="99" r="2.8" fill="#8c2430"/>'
    + '<ellipse cx="100" cy="88" rx="41" ry="45" fill="#f3e3d3"/>'
    + '<path d="M59 85 C58 47 76 32 100 32 C124 32 142 47 141 85 C132 61 120 52 100 52 C80 52 68 61 59 85Z" fill="#f4f7f9"/>'
    + '<path d="M67 75 L91 75 M109 75 L133 75" stroke="#5a6a72" stroke-width="3.2" stroke-linecap="round"/>'
    + '<path d="M66 84 Q79 80 92 84 M108 84 Q121 80 134 84" stroke="#43536b" stroke-width="2.8" fill="none" stroke-linecap="round"/>'
    + '<ellipse cx="79" cy="94" rx="6" ry="8.6" fill="#2c5c3a"/><ellipse cx="121" cy="94" rx="6" ry="8.6" fill="#2c5c3a"/>'
    + '<circle cx="80.5" cy="91" r="1.1" fill="#dfe9df"/><circle cx="122.5" cy="91" r="1.1" fill="#dfe9df"/>'
    + '<path d="M100 96 L97 108 Q100 110 103 108" stroke="#d8b28e" stroke-width="2.2" fill="none"/>'
    + '<path d="M93 121 L107 121" stroke="#7a4a3a" stroke-width="2.8" stroke-linecap="round"/>'
    + '<path d="M64 148 Q100 136 136 148 L148 188 L52 188Z" fill="#eceeed"/>'
    + '<path d="M91 141 L100 152 L109 141 L105 139 L100 144 L95 139Z" fill="#26343c"/>'
    + '<path d="M83 143 L100 165 L117 143" stroke="#b08a2e" stroke-width="3" fill="none"/>'
    + '<path d="M56 176 Q100 186 144 176" stroke="#b08a2e" stroke-width="2.6" fill="none"/>'
    + '<line x1="33" y1="182" x2="47" y2="88" stroke="#6e4f30" stroke-width="4.6" stroke-linecap="round"/>'
    + '<circle cx="48" cy="79" r="8.8" fill="none" stroke="#b08a2e" stroke-width="3.4"/><circle cx="48" cy="79" r="3.4" fill="#8c2430"/>'
    + '<g stroke="#aeb9c4" stroke-width="1.7" fill="none" opacity=".85"><path d="M152 26 L139 56 L148 78 L137 106"/><path d="M139 56 L121 64"/><path d="M148 78 L164 89"/><path d="M36 148 L55 135 L64 150"/></g>'
    + '</svg>'
  };
  return P[id] || P.aura;
}

/* 魔王照片在玩家環境載入失敗時（例如內嵌瀏覽器或離線檔擋圖），改用內建手繪圖頂替，不要出現破圖 */
window.bossImgFallback = function(img, id){
  var holder = document.createElement("span");
  holder.innerHTML = bossSVG(id);
  if(img.parentNode && holder.firstChild) img.parentNode.replaceChild(holder.firstChild, img);
};
function bossArtHTML(boss, imgCls, wrapCls){
  var inner = boss.img ? '<img class="'+imgCls+'" src="'+boss.img+'" alt="'+boss.name+'立繪" style="object-position:'+(boss.pos||"center 16%")+'" onerror="bossImgFallback(this,\''+boss.id+'\')">' : bossSVG(boss.id);
  return '<div class="'+wrapCls+'" style="background:radial-gradient(220px 150px at 50% 110%,rgba(245,196,81,.28),transparent 70%),linear-gradient(180deg,#1b2a52,#131f3a)">'+inner+'</div>';
}
