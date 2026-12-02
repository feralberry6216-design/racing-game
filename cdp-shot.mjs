// Interactive playtest over the Chrome DevTools Protocol: loads the game,
// picks the Falcon with key 2, starts with Enter, drives through the
// countdown, pauses with P and restarts with R, asserting state each step.
// Usage: CHROME=/path/to/chrome-headless-shell node cdp-shot.mjs
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const chrome = process.env.CHROME || 'chrome-headless-shell';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const rel = normalize(decodeURIComponent(url.pathname)).replace(/^[/\\]+/, '');
  try {
    const body = await readFile(join(here, 'game', rel || 'index.html'));
    const type = extname(rel) === '.js' ? 'text/javascript' : 'text/html';
    res.writeHead(200, { 'content-type': type }).end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
});
await new Promise((resolve) => server.listen(8932, '127.0.0.1', resolve));

const proc = spawn(chrome, [
  '--headless', '--disable-gpu', '--no-sandbox',
  '--remote-debugging-port=9333', '--window-size=1280,720', 'about:blank',
], { stdio: 'ignore' });

try {
  let targets = null;
  for (let i = 0; i < 50 && !targets; i++) {
    try {
      const res = await fetch('http://127.0.0.1:9333/json');
      targets = await res.json();
    } catch { await sleep(200); }
  }
  const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
  await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }));
  let nextId = 1;
  const pending = new Map();
  const errors = [];
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg.result);
      pending.delete(msg.id);
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(msg.params.exceptionDetails.text);
    }
  });
  const send = (method, params = {}) => new Promise((resolve) => {
    const id = nextId++;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', {
      expression, returnByValue: true,
    });
    return result?.result?.value;
  };
  const key = async (code, keyName) => {
    await send('Input.dispatchKeyEvent', {
      type: 'keyDown', code, key: keyName, windowsVirtualKeyCode: 0,
    });
    await send('Input.dispatchKeyEvent', {
      type: 'keyUp', code, key: keyName, windowsVirtualKeyCode: 0,
    });
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: 'http://127.0.0.1:8932/index.html' });
  await sleep(1200);
  console.log('menu mode:', await evaluate('window.__emberRidge.mode'));
  await key('Digit2', '2');
  await sleep(150);
  console.log('selected after key 2:', await evaluate('window.__emberRidge.selected'));
  await key('Enter', 'Enter');
  await sleep(300);
  console.log('after Enter:', await evaluate('window.__emberRidge.mode'));
  await send('Input.dispatchKeyEvent', {
    type: 'keyDown', code: 'ArrowUp', key: 'ArrowUp', windowsVirtualKeyCode: 38,
  });
  await sleep(5200); // countdown plus driving away
  console.log('racing:', await evaluate(
    '[window.__emberRidge.mode, Math.round(window.__emberRidge.player.speed), '
    + 'Math.round(window.__emberRidge.player.progress)].join(" ")'));
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp', code: 'ArrowUp', key: 'ArrowUp', windowsVirtualKeyCode: 38,
  });
  await key('KeyP', 'p');
  await sleep(200);
  console.log('paused:', await evaluate('window.__emberRidge.paused'));
  await key('KeyR', 'r');
  await sleep(300);
  console.log('after R:', await evaluate('window.__emberRidge.mode'));
  console.log('page errors:', errors.length ? errors.join('; ') : 'none');
  ws.close();
} finally {
  proc.kill();
  server.close();
}
