const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PAGE_URL = process.env.BOOKING_PAGE_URL || 'http://127.0.0.1:8000';
const DEBUGGING_PORT = 9333;

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function waitForDebuggingEndpoint() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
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
  if (!response.ok) throw new Error(`Cannot create browser target: ${response.status}`);
  return response.json();
}

function createCdpClient(webSocketUrl) {
  const socket = new WebSocket(webSocketUrl);
  const pending = new Map();
  const eventWaiters = new Map();
  let id = 0;

  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      message.error ? reject(new Error(message.error.message)) : resolve(message.result);
      return;
    }

    const waiters = eventWaiters.get(message.method) || [];
    eventWaiters.delete(message.method);
    waiters.forEach((resolve) => resolve(message.params));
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
    waitFor(method) {
      return new Promise((resolve) => {
        const waiters = eventWaiters.get(method) || [];
        waiters.push(resolve);
        eventWaiters.set(method, waiters);
      });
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
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
}

async function main() {
  assert.equal(fs.existsSync(CHROME_PATH), true, `Chrome not found: ${CHROME_PATH}`);
  const profileDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'frontend2-chrome-'));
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
  try {
    await waitForDebuggingEndpoint();
    const target = await createPageTarget();
    client = createCdpClient(target.webSocketDebuggerUrl);
    await client.ready;
    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await client.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `{
        const RealDate = Date;
        const fixedNow = new RealDate('2026-11-19T12:00:00+03:00').getTime();
        globalThis.Date = class extends RealDate {
          constructor(...args) {
            super(...(args.length ? args : [fixedNow]));
          }
          static now() { return fixedNow; }
        };
      }`,
    });

    const loaded = client.waitFor('Page.loadEventFired');
    await client.send('Page.navigate', { url: PAGE_URL });
    await loaded;

    const initial = await evaluate(client, `(() => ({
      innerWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      monthTitle: document.querySelector('[data-calendar-title]').textContent,
      selectedDay: document.querySelector('.day.is-selected').dataset.day,
      summary: document.querySelector('[data-booking-summary]').textContent,
      nextDisabled: document.querySelector('[data-next]').disabled,
      occupiedCount: document.querySelectorAll('[data-time]:disabled').length
    }))()`);
    assert.deepEqual(initial, {
      innerWidth: 390,
      documentWidth: 390,
      monthTitle: 'Ноябрь 2026',
      selectedDay: '19',
      summary: 'Выбранные дата и время: Четверг, 19 ноября 2026 года — время не выбрано',
      nextDisabled: true,
      occupiedCount: 2,
    });

    const afterTime = await evaluate(client, `(() => {
      document.querySelector('[data-time="16:00"]').click();
      return {
        selectedTime: document.querySelector('.time-slot.is-selected').dataset.time,
        nextDisabled: document.querySelector('[data-next]').disabled,
        summary: document.querySelector('[data-booking-summary]').textContent
      };
    })()`);
    assert.deepEqual(afterTime, {
      selectedTime: '16:00',
      nextDisabled: false,
      summary: 'Выбранные дата и время: Четверг, 19 ноября 2026 года — 16:00',
    });

    const afterDate = await evaluate(client, `(() => {
      document.querySelector('[data-day="20"]').click();
      return {
        selectedDay: document.querySelector('.day.is-selected').dataset.day,
        selectedTimeCount: document.querySelectorAll('.time-slot.is-selected').length,
        nextDisabled: document.querySelector('[data-next]').disabled,
        occupied: Array.from(document.querySelectorAll('[data-time]:disabled'), (item) => item.dataset.time)
      };
    })()`);
    assert.deepEqual(afterDate, {
      selectedDay: '20',
      selectedTimeCount: 0,
      nextDisabled: true,
      occupied: ['12:00', '15:00'],
    });

    const afterContinue = await evaluate(client, `(() => {
      document.querySelector('[data-time="12:00"]').click();
      const selectedAfterOccupiedClick = document.querySelectorAll('.time-slot.is-selected').length;
      document.querySelector('[data-time="16:00"]').click();
      document.querySelector('[data-next]').click();
      return {
        selectedAfterOccupiedClick,
        selectedTime: document.querySelector('.time-slot.is-selected').dataset.time,
        summary: document.querySelector('[data-booking-summary]').textContent
      };
    })()`);
    assert.deepEqual(afterContinue, {
      selectedAfterOccupiedClick: 0,
      selectedTime: '16:00',
      summary: 'Запись готова: Пятница, 20 ноября 2026 года — 16:00',
    });

    const monthTransitions = await evaluate(client, `(() => {
      const title = document.querySelector('[data-calendar-title]');
      const next = document.querySelector('[data-next-month]');
      const previous = document.querySelector('[data-previous-month]');
      next.click();
      const december = title.textContent;
      next.click();
      const january = title.textContent;
      previous.click();
      const backToDecember = title.textContent;
      return { december, january, backToDecember };
    })()`);
    assert.deepEqual(monthTransitions, {
      december: 'Декабрь 2026',
      january: 'Январь 2027',
      backToDecember: 'Декабрь 2026',
    });

    const screenshot = await client.send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false,
    });
    const screenshotPath = path.join(os.tmpdir(), 'frontend2-mobile-cdp.png');
    fs.writeFileSync(screenshotPath, screenshot.data, 'base64');
    console.log(`Browser QA passed. Mobile screenshot: ${screenshotPath}`);
  } finally {
    client?.close();
    chrome.kill();
    await delay(100);
    fs.rmSync(profileDirectory, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
