// Dans l'émulateur, sur la version finale : écran de connexion, appareil photo et partage du CSV (les 2 points propres à Android)
import { execSync } from 'node:child_process';
import assert from 'node:assert';
const APP = 'app.whatupload.mobile', adb = c => execSync('adb ' + c, { encoding: 'utf8' }), pause = ms => new Promise(ok => setTimeout(ok, ms));
async function jusqua(quoi, f) { let v; for (let i = 0; i < 30; i++) { try { if (v = await f()) return console.log('OK', quoi), v; } catch (e) { v = e.message; } await pause(1500); } console.log(`::error::${quoi} : ${v}`); console.log('::error::' + adb('logcat -d -t 400').split('\n').filter(l => /AndroidRuntime|Capacitor|chromium/.test(l)).slice(-12).join('|')); process.exit(1); }

adb('install -r android/app/build/outputs/apk/release/app-release.apk');
adb(`shell pm grant ${APP} android.permission.CAMERA`);
adb(`shell am start -W -n ${APP}/.MainActivity`);
const page = await jusqua('page ouverte', async () => { adb(`forward tcp:9222 localabstract:webview_devtools_remote_${adb('shell pidof ' + APP).trim()}`); return (await (await fetch('http://localhost:9222/json')).json()).find(p => p.type === 'page'); });
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(ok => { ws.onopen = ok; });
let n = 0;
const js = expression => new Promise((ok, ko) => { const id = ++n; const f = e => { const m = JSON.parse(e.data); if (m.id !== id) return; ws.removeEventListener('message', f); m.result.exceptionDetails ? ko(new Error(JSON.stringify(m.result.exceptionDetails.exception))) : ok(m.result.result.value); }; ws.addEventListener('message', f); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true, userGesture: true } })); });

await jusqua('écran de connexion', () => js(`!!$('connecter').offsetHeight && !$('q').offsetHeight`));
assert(await js(`isSecureContext && !!crypto.randomUUID && !![].with && Capacitor.getPlatform() === 'android'`));
await js(`garder({ id: 'essai', jeton: 'x', relance: 'x', fin: Date.now() + 1e9 }); ouvrir(CARTES[0]); 1`);
await jusqua('appareil photo', () => js(`$('video').videoWidth`));
await js(`history.back(); liste.push({ l: ligne(CARTES[0], '', 5), c: CARTES[0], v: '', cote: null }); sauver(); $('telecharger').click(); 1`);
await jusqua('fenêtre de partage du CSV', () => /(Resolver|Chooser)\w*Activity/.test(adb('shell dumpsys activity activities').split('\n').filter(l => /ResumedActivity/.test(l)).join()));
process.exit();
