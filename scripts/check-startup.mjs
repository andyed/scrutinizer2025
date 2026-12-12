#!/usr/bin/env node
/**
 * Real-window packaged startup regression gate. Requires a desktop and GPU.
 * npm run check:startup -- --app=path/to/Scrutinizer.exe [--json=report.json]
 * A Mac .app is also accepted. Each case uses a temporary profile.
 * The debugger only observes readiness; it never shows windows or closes the
 * splash. This catches the hidden parent missed by the renderer-only gates.
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const flags = Object.fromEntries(process.argv.slice(2).map(arg => {
    const match = arg.match(/^--([^=]+)(?:=(.*))?$/);
    if (!match) throw new Error(`unknown argument: ${arg}`);
    return [match[1], match[2] ?? true];
}));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
// Fresh profiles compile the full WebGL shader on first launch. Check the
// usable browser window separately from that potentially slower GPU warmup.
const WINDOW_DEADLINE_MS = 10000;
const HUD_DEADLINE_MS = 60000;

async function freePort() {
    const server = net.createServer();
    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
    });
    const port = server.address().port;
    await new Promise(resolve => server.close(resolve));
    return port;
}

async function connect(port) {
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`, {
        signal: AbortSignal.timeout(1000)
    })).json();
    const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
        const timer = setTimeout(() => { ws.close(); reject(new Error('debugger connection timed out')); }, 2000);
        ws.onopen = () => { clearTimeout(timer); resolve(); };
        ws.onerror = () => { clearTimeout(timer); reject(new Error('debugger connection failed')); };
    });
    let id = 0;
    const pending = new Map();
    ws.onmessage = event => {
        const message = JSON.parse(event.data);
        const request = pending.get(message.id);
        if (!request) return;
        pending.delete(message.id);
        clearTimeout(request.timer);
        if (message.error) request.reject(new Error(message.error.message));
        else request.resolve(message.result);
    };
    ws.onclose = () => {
        for (const request of pending.values()) {
            clearTimeout(request.timer);
            request.reject(new Error('debugger disconnected'));
        }
        pending.clear();
    };
    return {
        close: () => ws.close(),
        async evaluate(expression) {
            const result = await new Promise((resolve, reject) => {
                const requestId = ++id;
                const timer = setTimeout(() => {
                    pending.delete(requestId);
                    reject(new Error('debugger evaluation timed out'));
                }, 2500);
                pending.set(requestId, { resolve, reject, timer });
                ws.send(JSON.stringify({ id: requestId, method: 'Runtime.evaluate',
                    params: { expression, awaitPromise: true, returnByValue: true } }));
            });
            if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
            return result.result.value;
        }
    };
}

const observation = `(() => {
    const e = process.mainModule.require('electron');
    const windows = e.BrowserWindow.getAllWindows();
    const win = windows.find(w => w.scrutinizerView);
    return {
        version: e.app.getVersion(),
        visible: !!win && win.isVisible(),
        toolbarReady: !!win && win.toolbarReady,
        hudReady: !!win && win.hudReady,
        hudVisible: !!win && !!win.scrutinizerHud && win.scrutinizerHud.isVisible(),
        splashPresent: windows.some(w => w.webContents.getURL().endsWith('/renderer/splash.html')),
        contentUrl: win ? win.scrutinizerView.webContents.getURL() : null,
        loading: !!win && win.scrutinizerView.webContents.isLoading(),
        studyMode: !!win && win.studyMode
    };
})()`;

async function runCase(name, binary, appArgs, pendingUrl) {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'scrutinizer-startup-'));
    const logPath = path.join(profile, 'app.log');
    const localUrl = pathToFileURL(path.join(ROOT, 'tests/fixtures/scroll/encoded-page.html')).href;
    fs.writeFileSync(path.join(profile, 'settings.json'), JSON.stringify({
        showWelcomePopup: false,
        startPage: name === 'pending' ? pendingUrl : localUrl,
        windowBounds: { x: 40, y: 40, width: 1280, height: 860 },
        _radiusClampMigrated: true,
        _foveaDegMigrated: true
    }));
    const args = [...appArgs, `--user-data-dir=${profile}`, `--inspect=127.0.0.1:${await freePort()}`];
    const port = Number(args.at(-1).split(':').at(-1));
    if (name === 'study') {
        const query = new URLSearchParams({ session_id: 'startup-check', participant_id: 'test',
            't1.url': pendingUrl, 't1.task_id': 'startup', 't1.instructions': 'Startup test only.',
            't2.url': pendingUrl, 't2.task_id': 'second', 't2.instructions': 'Second startup fixture.' });
        args.push(`--study-link=scrutinizer://v1/session/start?${query}`);
    }
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.TEST_MODE;
    const log = fs.openSync(logPath, 'w');
    const child = spawn(binary, args, { cwd: ROOT, env, stdio: ['ignore', log, log] });
    fs.closeSync(log);
    let spawnError;
    child.once('error', error => { spawnError = error; });
    const exited = new Promise(resolve => child.once('exit', resolve));
    let debuggerConnection;
    let state;
    const started = Date.now();
    let passed = false;
    let error;
    let observationError;
    let windowVisibleMs;
    let readyMs;
    try {
        while (Date.now() - started < HUD_DEADLINE_MS) {
            if (spawnError) throw spawnError;
            if (child.exitCode !== null) throw new Error(`app exited (${child.exitCode})`);
            try { debuggerConnection ||= await connect(port); } catch { await sleep(200); continue; }
            // The Node inspector is available before Electron has initialized
            // its main module. Retry while that startup context is changing.
            try { state = await debuggerConnection.evaluate(observation); }
            catch (e) { observationError = e.message; await sleep(100); continue; }
            if (state.visible && windowVisibleMs === undefined) windowVisibleMs = Date.now() - started;
            if (windowVisibleMs === undefined && Date.now() - started > WINDOW_DEADLINE_MS) {
                throw new Error(`browser window remained hidden: ${JSON.stringify(state)}`);
            }
            if (state.visible && state.toolbarReady && state.hudReady && state.hudVisible && !state.splashPresent) {
                if (name === 'study' && !state.studyMode) throw new Error('study link did not open study mode');
                // The pending HTTP request never responds. Startup must not wait for it.
                if (name === 'pending' && !state.loading) { await sleep(100); continue; }
                passed = true;
                readyMs = Date.now() - started;
                break;
            }
            await sleep(100);
        }
        if (!passed) throw new Error(`startup deadline exceeded: ${JSON.stringify(state)}${state ? '' : `; ${observationError}`}`);
    } catch (e) {
        error = e.message;
    } finally {
        // A graceful Electron quit closes renderer/GPU children as well. Killing
        // only the main process on Windows can leave them holding the package.
        if (debuggerConnection) {
            try {
                await debuggerConnection.evaluate("setTimeout(() => process.mainModule.require('electron').app.quit(), 100); true");
            } catch {}
            debuggerConnection.close();
            await Promise.race([exited, sleep(3000)]);
        }
        if (!spawnError && child.exitCode === null) {
            if (process.platform === 'win32') {
                const killer = spawn('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
                await new Promise(resolve => { killer.once('error', resolve); killer.once('exit', resolve); });
            } else {
                child.kill();
            }
            await Promise.race([exited, sleep(3000)]);
            if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
        }
    }
    const result = { name, passed, windowVisibleMs, readyMs, elapsedMs: Date.now() - started, state, error, logPath };
    console.log(`${passed ? 'PASS' : 'FAIL'} startup ${name}: ${JSON.stringify(result)}`);
    return result;
}

async function main() {
    let binary;
    const appArgs = [];
    if (!flags.app) throw new Error('--app requires the built executable or .app to test');
    if (flags.app) {
        if (flags.app === true) throw new Error('--app requires an executable or .app path');
        if (String(flags.app).toLowerCase().endsWith('.app')) {
            binary = require('./lib/packaged-app').packagedApp(String(flags.app)).binary;
        } else {
            binary = path.resolve(String(flags.app));
            if (!fs.statSync(binary).isFile()) throw new Error(`app executable missing: ${binary}`);
        }
    }
    const server = http.createServer(() => {}); // Deliberately never complete the page load.
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const pendingUrl = `http://127.0.0.1:${server.address().port}/pending`;
    const cases = flags.case ? [String(flags.case)] : ['local', 'pending', 'study'];
    const results = [];
    try {
        for (const name of cases) {
            if (!['local', 'pending', 'study'].includes(name)) throw new Error(`unknown case: ${name}`);
            results.push(await runCase(name, binary, appArgs, pendingUrl));
        }
    } finally {
        server.closeAllConnections();
        server.close();
    }
    if (flags.json) fs.writeFileSync(String(flags.json), JSON.stringify({ binary, results }, null, 2));
    process.exitCode = results.every(result => result.passed) ? 0 : 1;
}
main().catch(error => { console.error(error); process.exitCode = 2; });
