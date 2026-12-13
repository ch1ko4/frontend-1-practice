import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PAGE_URL = process.env.BOOKING_PAGE_URL || 'http://127.0.0.1:4173';
const DEBUGGING_PORT = 9334;

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function waitForDebuggingEndpoint() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${DEBUGGING_PORT}/json/version`);
      if (response.ok) return;
    } catch {}
    await delay(100);
  }
  throw new Error('Chrome DevTools endpoint did not start');
}

async function createPageTarget() {
  const response = await fetch(
    `http://127.0.0.1:${DEBUGGING_PORT}/json/new?${encodeURIComponent('about:blank')}`,
    { method: 'PUT' },
  );
  return response.json();
}

function createCdpClient(webSocketUrl) {
  const socket = new WebSocket(webSocketUrl);
  const pending = new Map();
  const eventListeners = new Map();
  let id = 0;

  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      message.error ? reject(new Error(message.error.message)) : resolve(message.result);
      return;
    }
    (eventListeners.get(message.method) || []).forEach((listener) => listener(message.params));
  });

  return {
    ready: new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    }),
    send(method, params = {}) {
      id += 1;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
    on(method, listener) {
      const listeners = eventListeners.get(method) || [];
      listeners.push(listener);
      eventListeners.set(method, listeners);
    },
    close() {
      socket.close();
    },
  };
}

async function evaluate(client, expression) {
  const result = await client.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (result.exceptionDetails) {
    const description = result.exceptionDetails.exception?.description
      || result.exceptionDetails.text;
    throw new Error(description);
  }
  return result.result.value;
}

async function waitForInterface(client, browserErrors) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const isReady = await evaluate(
      client,
      `Boolean(document.querySelector('[data-calendar-title]'))`,
    );
    if (isReady) return;
    await delay(100);
  }
  const pageState = await evaluate(client, `({
    url: location.href,
    title: document.title,
    body: document.body?.innerHTML.slice(0, 300)
  })`);
  throw new Error(`React interface did not render: ${JSON.stringify({ pageState, browserErrors })}`);
}

async function main() {
  assert.equal(fs.existsSync(CHROME_PATH), true, `Chrome not found: ${CHROME_PATH}`);
  const profileDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'frontend3-chrome-'));
  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    `--remote-debugging-port=${DEBUGGING_PORT}`,
    `--user-data-dir=${profileDirectory}`,
    'about:blank',
  ], { stdio: 'ignore' });

  let client;
  const browserErrors = [];

  try {
    await waitForDebuggingEndpoint();
    const target = await createPageTarget();
    client = createCdpClient(target.webSocketDebuggerUrl);
    await client.ready;
    await client.send('Page.enable');
    await client.send('Runtime.enable');
    client.on('Runtime.exceptionThrown', (event) => {
      browserErrors.push(
        event.exceptionDetails.exception?.description || event.exceptionDetails.text,
      );
    });
    client.on('Runtime.consoleAPICalled', (event) => {
      if (event.type === 'error' || event.type === 'warning') browserErrors.push(event.type);
    });
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await client.send('Page.navigate', { url: PAGE_URL });
    await waitForInterface(client, browserErrors);

    const initial = await evaluate(client, `(() => ({
      width: document.documentElement.scrollWidth,
      month: document.querySelector('[data-calendar-title]').textContent,
      day: document.querySelector('.day.is-selected').dataset.day,
      slots: document.querySelectorAll('[data-time]').length,
      summary: document.querySelector('[data-booking-summary]').textContent,
      nextDisabled: document.querySelector('[data-next]').disabled
    }))()`);
    assert.deepEqual(initial, {
      width: 390,
      month: 'Декабрь 2026',
      day: '13',
      slots: 8,
      summary: 'Выбранные дата и время: Воскресенье, 13 декабря 2026 года — время не выбрано',
      nextDisabled: true,
    });

    const afterTime = await evaluate(client, `(() => {
      document.querySelector('[data-time="16:00"]').click();
      return new Promise((resolve) => requestAnimationFrame(() => resolve({
        selected: document.querySelector('.time-slot.is-selected').dataset.time,
        summary: document.querySelector('[data-booking-summary]').textContent,
        nextDisabled: document.querySelector('[data-next]').disabled
      })));
    })()`);
    assert.deepEqual(afterTime, {
      selected: '16:00',
      summary: 'Выбранные дата и время: Воскресенье, 13 декабря 2026 года — 16:00',
      nextDisabled: false,
    });

    const afterDay = await evaluate(client, `(() => {
      document.querySelector('[data-day="14"]').click();
      return new Promise((resolve) => requestAnimationFrame(() => resolve({
        day: document.querySelector('.day.is-selected').dataset.day,
        selectedTimes: document.querySelectorAll('.time-slot.is-selected').length,
        occupied: Array.from(document.querySelectorAll('[data-time]:disabled'), (slot) => slot.dataset.time),
        summary: document.querySelector('[data-booking-summary]').textContent
      })));
    })()`);
    assert.deepEqual(afterDay, {
      day: '14',
      selectedTimes: 0,
      occupied: ['12:00', '15:00'],
      summary: 'Выбранные дата и время: Понедельник, 14 декабря 2026 года — время не выбрано',
    });

    const navigation = await evaluate(client, `(() => {
      const next = document.querySelector('[data-next-month]');
      const previous = document.querySelector('[data-previous-month]');
      next.click();
      return new Promise((resolve) => requestAnimationFrame(() => {
        const january = document.querySelector('[data-calendar-title]').textContent;
        previous.click();
        requestAnimationFrame(() => resolve({
          january,
          december: document.querySelector('[data-calendar-title]').textContent,
          currentMonthDays: document.querySelectorAll('.calendar-days button').length
        }));
      }));
    })()`);
    assert.deepEqual(navigation, {
      january: 'Январь 2027',
      december: 'Декабрь 2026',
      currentMonthDays: 31,
    });

    assert.deepEqual(browserErrors, []);
    const screenshot = await client.send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false,
    });
    const screenshotPath = path.join(os.tmpdir(), 'frontend3-mobile-cdp.png');
    fs.writeFileSync(screenshotPath, screenshot.data, 'base64');
    console.log(`Browser QA passed: 3 scenarios, responsive width, no React console errors. Screenshot: ${screenshotPath}`);
  } finally {
    client?.close();
    chrome.kill();
    await delay(150);
    fs.rmSync(profileDirectory, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
