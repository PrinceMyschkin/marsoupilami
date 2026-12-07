// MARSOUPILAMI · ui/gui.js
// lil-gui control panel and the camera preset switch.
import GUI from 'lil-gui';
import { debounce } from '../util.js';
import { H_MAX, H_MIN } from '../geometry/dome-shape.js';
import { params, state } from '../state.js';
import { MAXL } from '../geometry/pillows.js';
import { updateLight } from '../render/lighting.js';
import { rebuild } from '../geometry/build.js';
import { VIEWS, applyCamera } from './camera-views.js';
import { rebuildHeight, withLoading } from './loading.js';

function setView(name){
  const v = applyCamera(name); if (!v) return;
  if (!params.cutEighth) params.cutaway = v.cut;
  gui?.controllersRecursive().forEach(c=>c.updateDisplay());
  rebuild();
}
const rebuildLayers = debounce(() => withLoading('rebuild', [['Hanging water pillows', 0.5, rebuild]]), 250);
const gui = new GUI({ title: 'Controls' });
gui.add(params, 'view', Object.keys(VIEWS).filter(k => k !== 'funnel')).name('Camera').onChange(setView);
gui.add(params, 'height', H_MIN, H_MAX, 0.5).name('Dome height (m)').onChange(rebuildHeight);
gui.add(params, 'layers', 0, MAXL, 1).name('Water layers').onChange(rebuildLayers);
const cTime = gui.add(params, 'time', 0, 24, 0.05).decimals(1).name('Solar time (h)').onChange(updateLight);
let animT = null, cPlay = null;
cPlay = gui.add({
  play(){
    if (animT){ clearInterval(animT); animT = null; cPlay.name('▶ Animate sol'); }
    else {
      cPlay.name('⏸ Pause sol');
      animT = setInterval(() => { params.time = (params.time + 0.05) % 24; cTime.updateDisplay(); updateLight(); }, 50);
    }
  }
}, 'play').name('▶ Animate sol');
gui.add(params, 'cutaway').name('Cutaway').onChange(() => {
  if (!params.cutaway) params.cutEighth = false;
  gui.controllersRecursive().forEach(c=>c.updateDisplay());
  rebuild();
});
gui.add(params, 'labels').name('Labels').onChange(rebuild);

const fS = gui.addFolder('Mars & Sky').close();
fS.add(params, 'tau', 0.2, 11, 0.05).decimals(2).name('Dust depth τ').onChange(updateLight);
fS.add(params, 'lat', -60, 60, 0.1).decimals(1).name('Latitude (°N)').onChange(updateLight);
fS.add(params, 'decl', -25.2, 25.2, 0.1).decimals(1).name('Solar decl. (°)').onChange(updateLight);
fS.add(params, 'pathLights', ['auto','on','off']).name('Night lights').onChange(updateLight);
fS.add(params, 'exposure', 0.2, 4, 0.05).decimals(2).name('Exposure').onChange(updateLight);

const fL = gui.addFolder('Grow LEDs').close();
let cLedHours = null;
const syncLedLocks = () => {
  if (params.ledAuto){ state.cLedW.disable(); cLedHours?.disable(); }
  else { state.cLedW.enable(); cLedHours?.enable(); }
};
fL.add(params, 'ledAuto').name('Auto white balance').onChange(() => { syncLedLocks(); updateLight(); });
state.cLedW = fL.add(params, 'ledW', 0, 100, 1).decimals(1).name('Power (W/m²)').onChange(() => { if (!params.ledAuto) updateLight(); });
fL.add(params, 'ledMix620', 0, 1, 0.01).decimals(2).name('620 nm share').onChange(updateLight);
cLedHours = fL.add(params, 'ledHours', 0, 24, 0.5).decimals(1).name('Photoperiod (h)').onChange(updateLight);
syncLedLocks();

const fV = gui.addFolder('Scene').close();
fV.add(params, 'cutEighth').name('1/8 sector cut').onChange(() => {
  if (params.cutEighth) params.cutaway = true;
  gui.controllersRecursive().forEach(c=>c.updateDisplay());
  rebuild();
});
fV.add(params, 'pillows').name('Water pillows').onChange(rebuild);
fV.add(params, 'membrane').name('Membrane').onChange(rebuild);
fV.add(params, 'tethers').name('Tethers').onChange(rebuild);
fV.add(params, 'platform').name('Upper deck (>25 m)').onChange(rebuild);

const fT = gui.addFolder('Light Tunnels');
fT.add(params, 'tunnels').name('Enable tunnels').onChange(() => rebuildLayers());
fT.add(params, 'tunnelSpacing', 6, 18, 4).name('Spacing (m)').onChange(() => rebuildLayers());
fT.add(params, 'funnelCover', 10, 100, 1).name('Funnel cover (%)').onChange(() => rebuildLayers());
fT.add(params, 'perfOpen', 0, 60, 1).name('Perforation (%)').onChange(updateLight);
if (!params.tunnels) fT.hide();   // available via ?tunnels=1

export { gui, rebuildLayers };
