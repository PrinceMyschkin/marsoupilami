// MARSOUPILAMI · ui/info-panel.js
// Left info panel: Summary and Full Physics HTML from the current light / structure state.
import { fmt } from '../util.js';
import { G } from '../geometry/dome-shape.js';
import { PILLOW, PIPE_D, pathFactor } from '../physics/optics.js';
import { LUM_EFF, P, PAR_PER_W } from '../physics/mars-environment.js';
import { params, state } from '../state.js';
import { dli } from '../physics/light-transport.js';
import { WHITE_DUV_TOL, mixColour } from '../physics/colour.js';
import { LED_CH, LED_MAX, dliLedAuto, ledAddPerWatt, ledMix620, ledSplit } from '../physics/leds.js';
import { anchors, tetherCount } from '../geometry/tethers.js';
import { cells } from '../geometry/pillows.js';
import { PLATFORM_R, platformGroup } from '../geometry/platform.js';
import { closestEarthPlace, isaAltitude } from '../physics/shielding.js';

function applyInfoModeChrome(){
  document.getElementById('info').classList.toggle('is-summary', state.infoMode==='summary');
  for (const b of document.querySelectorAll('#infoToggle [data-mode]')){
    const on = b.dataset.mode === state.infoMode;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  }
}
const _solCache = new Map();
function cachedSol(key, fn){
  if (_solCache.has(key)) return _solCache.get(key);
  if (_solCache.size > 256) _solCache.clear();
  const v = fn(); _solCache.set(key, v); return v;
}
let _lastInfoHTML = '';
// Numbers and text of the info panel; called at the end of updateLight() with its per-update values.
function renderInfoPanel({ L, elev, az, I, w, bag, tm, fracDir }){
  const luxOut = I.glob*LUM_EFF, parOut = I.glob*PAR_PER_W;
  const tY = (fracDir*w.direct.Y + (1-fracDir)*w.diffuse.Y)*bag, tPAR = (fracDir*w.direct.par + (1-fracDir)*w.diffuse.par)*bag;
  const waterKPa = L*PILLOW.depth*P.rho*P.g/1000, dp = P.pin - P.pout, net = dp - waterKPa;
  const perTether = net*G.cell*G.cell, perBundle = perTether*25;
  const hh = Math.floor(params.time), mm = Math.floor((params.time-hh)*60);
  const bar = (v,c)=>`<span class="bar-track"><span class="bar" style="width:${Math.max(0,Math.min(100,v*100)).toFixed(1)}%;background:${c}"></span></span>`;
  // Sol integrals do not depend on the time of day or exposure: cache them so scrubbing / ▶ animate is cheap.
  const solKey = [L, params.lat, params.decl, params.tau, params.tunnels, params.perfOpen, state.stats.fF, state.stats.fP, state.stats.fM, state.stats.pipeLen].join('|');
  const dOut = cachedSol('out|'+[params.lat, params.decl, params.tau].join('|'), () => dli(L,true));
  const dIn = cachedSol('in|'+solKey, () => dli(L,false));

  let tunHTML = '';
  if (params.tunnels){
    const tT = fracDir*tm.kDir + (1-fracDir)*tm.kDif;
    const tYw = tm.keep*tY + tT, tPw = tm.keep*tPAR + tT;
    const sv0 = { fF:state.stats.fF, fP:state.stats.fP, fM:state.stats.fM }; Object.assign(state.stats, { fF:0, fP:0, fM:0 }); const dNo = dli(L,false); Object.assign(state.stats, sv0);
    tunHTML = `<h2><span>Light Tunnels</span><span class="h2-meta">${state.stats.tunnels} × Ø ${PIPE_D} m</span></h2><table>
     <tr><td>Spacing / funnel width</td><td class="v">${state.stats.S} m / ${state.stats.w} m (${fmt(100*tm.fF)}% roof)</td></tr>
     <tr><td>Concentration / acceptance θ<sub>a</sub></td><td class="v">${fmt(tm.C,0)}× / ±${fmt(tm.thA*180/Math.PI,1)}°</td></tr>
     <tr><td>Pipe transmission (direct / sky)</td><td class="v">${fmt(100*tm.tpDir,0)}% / ${fmt(100*tm.tpDif,0)}%</td></tr>
     <tr><td>Illuminance (without → with)</td><td class="v">${fmt(luxOut*tY/1000,1)} → ${fmt(luxOut*tYw/1000,1)} klx</td></tr>
     <tr><td>Solar PAR / DLI (without → with)</td><td class="v">${fmt(parOut*tPAR)} → ${fmt(parOut*tPw)} µmol · ${fmt(dNo,1)} → ${fmt(dIn,1)} mol</td></tr>
    </table>`;
  }

  const marsCol = P.pout*1000/P.g/10, earthCol = P.atm*1000/9.80665/10;   // g/cm²
  const waterCol = L*PILLOW.depth*100;                                     // 1 m water = 100 g/cm²
  const sh = { marsCol, earthCol, total: waterCol + marsCol };
  sh.alt = isaAltitude(sh.total/earthCol); sh.altMars = isaAltitude(marsCol/earthCol);
  const place = sh.total < sh.earthCol ? closestEarthPlace(sh.alt) : null;

  const parIn = (params.tunnels ? (tm.keep*tPAR + (fracDir*tm.kDir + (1-fracDir)*tm.kDif)) : tPAR) * parOut;
  const luxIn = (params.tunnels ? (tm.keep*tY + (fracDir*tm.kDir + (1-fracDir)*tm.kDif)) : tY) * luxOut;
  const { f: mixF, w620, w660 } = ledSplit(params.ledW);
  const add = ledAddPerWatt();
  const ledPar = w620*LED_CH[620].umol + w660*LED_CH[660].umol;
  const ledLux = w620*LED_CH[620].lm + w660*LED_CH[660].lm;
  const elecWm2 = w620/LED_CH[620].eta + w660/LED_CH[660].eta;
  const ledDLI = params.ledAuto ? cachedSol('led|'+solKey+'|'+ledMix620()+'|'+params.pillows, dliLedAuto) : ledPar * params.ledHours * 3600 / 1e6;
  const canopyA = state.stats.canopyA ?? (cells.length*G.cell*G.cell);
  const sunR = state.ledAutoState.rgb.r, sunG = state.ledAutoState.rgb.g, sunB = state.ledAutoState.rgb.b;
  const sunSum = sunR+sunG+sunB, addR = add.r*params.ledW, addG = add.g*params.ledW, addB = add.b*params.ledW;
  const mixSum = sunSum + addR + addG + addB;
  const colSun = sunSum>0 ? mixColour(state.ledAutoState.rgb, 0) : null;
  const colMix = sunSum>0 || params.ledW>0 ? mixColour(state.ledAutoState.rgb, params.ledW) : null;
  const cctStr = c => c ? `${fmt(Math.round(c.CCT/100)*100,0)} K` : '–';
  const duvNote = colMix && Math.abs(colMix.Duv) >= WHITE_DUV_TOL ? ` · Duv ${colMix.Duv>=0?'+':'−'}${fmt(Math.abs(colMix.Duv),3)}` : '';
  const autoNeed = state.ledAutoState.raw, autoClamp = params.ledAuto && state.ledAutoState.clamped;
  const waterPath = L*PILLOW.depth*pathFactor(Math.PI/2-Math.max(elev,0.01));
  const ledKw = elecWm2*canopyA/1000;

  const ledHTML = `<h2><span>Grow LEDs</span><span class="h2-meta">620 / 660 nm · ${fmt(100*mixF,0)}/${fmt(100*(1-mixF),0)}%</span></h2><table>
     <tr class="hi"><td>Optical / canopy power</td><td class="v">${fmt(params.ledW,1)} W/m²${params.ledAuto ? ' (auto)' : ''} · ${fmt(ledKw,0)} kW</td></tr>
     <tr><td>White balance (sun → mix)</td><td class="v">${cctStr(colSun)} → ${cctStr(colMix)}${duvNote}</td></tr>
     <tr><td>Combined lux / PAR</td><td class="v">${fmt((luxIn+ledLux)/1000,1)} klx · ${fmt(parIn+ledPar)} µmol/m²/s</td></tr>
     <tr class="hi"><td>Combined DLI (${params.ledAuto ? 'auto' : fmt(params.ledHours,1)+' h'})</td><td class="v">${fmt(dIn,1)} + ${fmt(ledDLI,1)} = ${fmt(dIn+ledDLI,1)} mol/m²</td></tr>
     ${autoClamp ? `<tr><td colspan="2" class="warn">Clamped at ${LED_MAX} W/m² (Duv = 0 needs ${autoNeed > 10*LED_MAX ? '>'+fmt(10*LED_MAX,0) : fmt(autoNeed,0)} W/m²).</td></tr>` : ''}
    </table>`;

  const fullHTML = `
  <h1>MARSOUPILAMI</h1>
  <div class="sub">Martian Overpressure Utility Pillow &amp; Laminated Membrane Infrastructure</div>
  <h2><span>Geometry</span><span class="h2-meta">Ø ${fmt(2*G.R)} m × ${fmt(G.H,1)} m · r<sub>arc</sub> ${fmt(G.rho,1)} m</span></h2><table>
   <tr><td>Footprint / flat plateau</td><td class="v">Ø ${fmt(2*G.R)} m · Ø ${fmt(2*G.Rp)} m</td></tr>
   <tr><td>Membrane / crest height</td><td class="v">${fmt(G.H,1)} m · ${fmt(G.H+G.bulge,2)} m</td></tr>
   <tr><td>Enclosed volume / air mass</td><td class="v">${fmt(state.stats.volume/1000,0)}k m³ · ${fmt(Math.max(0, state.stats.volume - (state.stats.water||0))*1.025/1000,0)} t</td></tr>
   <tr><td>Tethers / anchor footings</td><td class="v">${fmt(state.stats.nTethers ?? tetherCount())} · ${anchors.length} (${fmt(G.anchor)} m)</td></tr>
   <tr><td>Water pillows (${L} × ${G.layerH} m)</td><td class="v">${fmt(state.stats.pillowCount)} · ${fmt(state.stats.water)} t</td></tr>
   <tr><td>Clear headroom</td><td class="v">${state.stats.waterBottom>0.3 ? fmt(state.stats.waterBottom,1)+' m' : '<span class="warn">0 m</span>'}</td></tr>
   ${platformGroup.visible ? `<tr><td>Upper deck / hanging pool</td><td class="v">Ø ${fmt(2*PLATFORM_R,0)} m at ${fmt(platformGroup.userData.deckY,1)} m · ${fmt((platformGroup.userData.poolKg||0)/1000,1)} t</td></tr>` : ''}
   ${L>state.stats.maxFit ? `<tr><td colspan="2" class="warn">Clamped at ground (max ${state.stats.maxFit} layers fit; physics uses ${L}).</td></tr>` : ''}
  </table>
  <h2><span>Pressure Balance</span><span class="h2-meta">0.85 atm</span></h2><table>
   <tr><td>Internal overpressure</td><td class="v">${fmt(dp,1)} kPa</td></tr>
   <tr><td>Water weight (${fmt(L*PILLOW.depth,1)} m eq.)</td><td class="v">${fmt(waterKPa,1)} kPa · ${fmt(100*waterKPa/dp,0)}%</td></tr>
   <tr class="hi"><td>Net tether tension</td><td class="v">${fmt(net,1)} kPa</td></tr>
   <tr><td>Force per tether / bundle</td><td class="v">${fmt(perTether,0)} kN · ${fmt(perBundle/1000,1)} MN</td></tr>
   <tr><td>Ballast / balance depth</td><td class="v">${fmt(perBundle*1000/P.g/1000,0)} t · ${fmt(dp*1000/(P.rho*P.g),1)} m</td></tr>
  </table>
  <h2><span>Radiation Shielding</span><span class="h2-meta">${fmt(sh.total,0)} g/cm²</span></h2><table>
   <tr class="hi"><td>Overhead column</td><td class="v">${fmt(sh.total,0)} g/cm² · ${fmt(100*sh.total/sh.earthCol,0)}% Earth</td></tr>
   <tr class="hi"><td>Equivalent Earth altitude</td><td class="v">${sh.total>=sh.earthCol ? '≤ sea level · ×'+fmt(sh.total/sh.earthCol,2) : (sh.alt>47 ? '> 47 km' : fmt(sh.alt,1)+' km'+(place ? ' · '+place.name : ''))}</td></tr>
   <tr><td>Unshielded Mars surface</td><td class="v">${fmt(sh.altMars,1)} km · ~230 mSv/yr</td></tr>
   <tr><td>Sea-level parity water</td><td class="v">${fmt((sh.earthCol-sh.marsCol)/100,1)} m · ${fmt((sh.earthCol-sh.marsCol)/100/PILLOW.depth,0)} layers</td></tr>
  </table>
  <h2><span>Daylight</span><span class="h2-meta">${String(hh).padStart(2,'0')}:${String(mm).padStart(2,'0')} LTST · ${fmt(Math.abs(params.lat),1)}°${params.lat < 0 ? 'S' : 'N'} · τ ${fmt(params.tau,2)}</span></h2><table>
   <tr><td>Sun elevation / azimuth</td><td class="v">${fmt(elev*180/Math.PI,1)}° · ${fmt(az,0)}°</td></tr>
   <tr><td>Surface irradiance</td><td class="v">${fmt(I.glob)} W/m² · ${fmt(100*I.glob/1000)}% Earth</td></tr>
   <tr><td>Direct RGB (${fmt(waterPath,1)} m path)</td><td class="v">${fmt(100*w.direct.r,0)} / ${fmt(100*w.direct.g,0)} / ${fmt(100*w.direct.b,0)}%</td></tr>
   <tr class="bars-row"><td colspan="2"><div class="rgb-trio">
     <span><i>R</i>${bar(w.direct.r,'#e04040')}</span>
     <span><i>G</i>${bar(w.direct.g,'#40c040')}</span>
     <span><i>B</i>${bar(w.direct.b,'#4070ff')}</span>
   </div></td></tr>
   <tr><td>Solar lux (out → in)</td><td class="v">${fmt(luxOut/1000,1)} → ${fmt(luxOut*tY/1000,1)} klx · ${fmt(100*tY,0)}%</td></tr>
   <tr><td>Solar PAR / DLI (out → in)</td><td class="v">${fmt(parOut*tPAR)} µmol · ${fmt(dOut,1)} → ${fmt(dIn,1)} mol</td></tr>
  </table>
  ${ledHTML}
  ${tunHTML}
  <div class="src">After Casey Handmer · Pope &amp; Fry (1997) water optics · δ-Eddington dust · ISA 1976 · Curiosity RAD.</div>`;

  const domeLine = `Dome: Ø ${fmt(2*G.R)} m · ${fmt(L*G.layerH,0)} m water sky · ${state.stats.waterBottom>0.3 ? fmt(state.stats.waterBottom,0)+' m clear' : '0 m clear'}`;
  const forcesLine = `Forces: ${fmt(dp,1)} kPa air ↑ = ${fmt(waterKPa,1)} kPa water ↓ + ${fmt(net,1)} kPa tethers ↓`;
  let shieldLine;
  if (sh.total >= sh.earthCol){
    shieldLine = `Shielding: ${fmt(sh.total,0)} g/cm² ≈ Earth at sea level or deeper`;
  } else {
    const altStr = sh.alt>47 ? '> 47 km' : `${fmt(sh.alt,1)} km`;
    shieldLine = `Shielding: ${fmt(sh.total,0)} g/cm² ≈ Earth at ${altStr} altitude${place ? ' ('+place.name+')' : ''}`;
  }
  const luxTot = luxIn + ledLux;
  let tint;
  if (luxTot < 5 || mixSum <= 1e-9 || !colMix) tint = 'night';
  else if (Math.abs(colMix.Duv) < WHITE_DUV_TOL) tint = `white (${fmt(Math.round(colMix.CCT/100)*100,0)} K)`;
  else if (colMix.Duv < 0) tint = 'pink tint';
  else tint = 'blue-green tint';
  let lightSrc = '';
  if (params.ledW > 0 && luxIn > 0.5) lightSrc = ' · Sun + 620/660 nm LEDs';
  else if (params.ledW > 0) lightSrc = ' · 620/660 nm LEDs';
  const lightLine = `Light: ${fmt(luxTot/1000,1)} klx ${tint}${lightSrc}`;
  const dliTot = dIn + ledDLI;
  let botanyLine = `Botany: DLI ${fmt(dliTot,1)} mol/m²/sol`;
  if (params.ledW > 0) botanyLine += ` · ${fmt(elecWm2*canopyA/1000,0)} kW LED power`;
  const mixR = mixSum>0 ? (sunR+addR)/mixSum : 0, mixG = mixSum>0 ? (sunG+addG)/mixSum : 0, mixB = mixSum>0 ? (sunB+addB)/mixSum : 0;
  const mixMax = Math.max(mixR, mixG, mixB, 1e-9);
  const summaryHTML = `
  <div class="s-line">${domeLine}</div>
  <div class="s-line">${forcesLine}</div>
  <div class="s-line">${shieldLine}</div>
  <div class="s-line">${lightLine}</div>
  <div class="s-line">${botanyLine}</div>
  <div class="s-bars">
    <div class="cap">Interior colour</div>
    <table>
      <tr><td>R ${bar(mixR/mixMax,'#e04040')}</td><td class="v">${fmt(100*mixR,0)}%</td></tr>
      <tr><td>G ${bar(mixG/mixMax,'#40c040')}</td><td class="v">${fmt(100*mixG,0)}%</td></tr>
      <tr><td>B ${bar(mixB/mixMax,'#4070ff')}</td><td class="v">${fmt(100*mixB,0)}%</td></tr>
    </table>
  </div>`;
  window.__summary = { dome:domeLine, forces:forcesLine, shielding:shieldLine, light:lightLine, botany:botanyLine, mix:{r:mixR,g:mixG,b:mixB} };
  applyInfoModeChrome();
  const html = state.infoMode==='summary' ? summaryHTML : fullHTML;
  if (html !== _lastInfoHTML){ _lastInfoHTML = html; document.getElementById('infoBody').innerHTML = html; }
}

export { applyInfoModeChrome, renderInfoPanel };
