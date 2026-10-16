#!/usr/bin/env node
import { spawn } from 'node:child_process';

const TARGET_URL = 'http://localhost:8091/index.html';
const DEBUG_PORT = 9200 + Math.floor(Math.random() * 700);

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function run() {
  console.log('スライドビルダー 一括自動検証スクリプトを開始します...');

  // 1. Chromium をヘッドレスモードで起動
  const browserProc = spawn('chromium-browser', [
    '--headless=new',
    `--remote-debugging-port=${DEBUG_PORT}`,
    '--no-sandbox',
    '--disable-gpu',
    '--disable-software-rasterizer',
    'about:blank'
  ], { stdio: 'ignore' });

  const cleanup = () => {
    try {
      browserProc.kill();
    } catch (_) {}
  };

  process.on('exit', cleanup);
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);

  // 2. デバッグポートの待機
  let wsUrl = null;
  for (let i = 0; i < 30; i++) {
    await sleep(200);
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
      if (res.ok) {
        const data = await res.json();
        wsUrl = data.webSocketDebuggerUrl;
        break;
      }
    } catch (_) {}
  }

  if (!wsUrl) {
    console.error('エラー: Chromiumのデバッグポートに接続できませんでした。');
    cleanup();
    process.exit(1);
  }

  // 3. WebSocket 接続
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  let messageId = 0;
  const send = (method, params = {}) => {
    const id = ++messageId;
    return new Promise((resolve, reject) => {
      const handler = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.id === id) {
          ws.removeEventListener('message', handler);
          if (msg.error) reject(new Error(msg.error.message));
          else resolve(msg.result);
        }
      };
      ws.addEventListener('message', handler);
      ws.send(JSON.stringify({ id, method, params }));
    });
  };

  // 4. ページを作成してナビゲート
  const { targetId } = await send('Target.createTarget', { url: TARGET_URL });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });

  const sendSession = (method, params = {}) => {
    const id = ++messageId;
    return new Promise((resolve, reject) => {
      const handler = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.id === id) {
          ws.removeEventListener('message', handler);
          if (msg.error) reject(new Error(msg.error.message));
          else resolve(msg.result);
        }
      };
      ws.addEventListener('message', handler);
      ws.send(JSON.stringify({ id, sessionId, method, params }));
    });
  };

  await sendSession('Runtime.enable');
  await sendSession('Page.enable');

  // ロード完了待機
  await sleep(1500);

  // 5. アプリケーションの初期化完了を確認してテスト実行
  const evalResult = await sendSession('Runtime.evaluate', {
    expression: `
      (async () => {
        for (let i = 0; i < 50; i++) {
          if (window.slideBuilder && window.slideBuilder.runSelfTest) {
            return window.slideBuilder.runSelfTest();
          }
          await new Promise(r => setTimeout(r, 100));
        }
        return [{ name: '初期化待機', passed: false, detail: 'slideBuilderが初期化されませんでした' }];
      })()
    `,
    awaitPromise: true,
    returnByValue: true
  });

  cleanup();

  const results = evalResult?.result?.value || [];
  console.log('\n--- 検証結果レポート ---');
  let allPassed = true;

  results.forEach((r, idx) => {
    const mark = r.passed ? '[PASS]' : '[FAIL]';
    console.log(`${mark} テスト${idx + 1}: ${r.name} (${r.detail})`);
    if (!r.passed) allPassed = false;
  });

  console.log('------------------------');
  if (allPassed && results.length > 0) {
    console.log(`全 ${results.length} 項目 すべて合格しました。\n`);
    process.exit(0);
  } else {
    console.error(`一部のテストに失敗しました。\n`);
    process.exit(1);
  }
}

run().catch(err => {
  console.error('実行時エラー:', err);
  process.exit(1);
});
