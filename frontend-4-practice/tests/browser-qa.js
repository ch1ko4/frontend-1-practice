import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PAGE_URL = process.env.BOOKING_PAGE_URL || 'http://127.0.0.1:4174';
const CHROME_PATH = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9335;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function connect(url) {
  const socket = new WebSocket(url);
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const task = pending.get(message.id);
      if (!task) return;
      pending.delete(message.id);
      if (message.error) task.reject(new Error(message.error.message));
      else task.resolve(message.result);
    } else {
      (listeners.get(message.method) || []).forEach((fn) => fn(message.params));
    }
  });
  return {
    ready: new Promise((resolve) => socket.addEventListener('open', resolve, { once: true })),
    send(method, params = {}) {
      return new Promise((resolve, reject) => {
        id += 1;
        pending.set(id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
    on(name, fn) { listeners.set(name, [...(listeners.get(name) || []), fn]); },
    close() { socket.close(); },
  };
}

async function evaluate(client, expression) {
  const result = await client.send('Runtime.evaluate', {
    expression, awaitPromise: true, returnByValue: true,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  }
  return result.result.value;
}

// Перехват существует только в тестовом Chrome; исходники сервера не меняются.
const interception = `(() => {
  const nativeFetch = window.fetch.bind(window);
  const mode = new URL(location.href).searchParams.get('qa');
  window.__qa = { requests: [], plans: [] };
  window.fetch = async (input, options) => {
    const url = String(input);
    window.__qa.requests.push(url);
    if (url === '/api/today' && mode) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      if (mode === 'today500') return new Response('{}', { status: 500 });
      if (mode === 'todayNetwork') throw new TypeError('Test network failure');
      if (mode === 'todayJson') return new Response('invalid json');
      return new Response(JSON.stringify({ today: '2028-02-27' }));
    }
    if (url.startsWith('/api/slots')) {
      const plan = window.__qa.plans.shift();
      if (plan) {
        await new Promise((resolve) => setTimeout(resolve, plan.delay || 0));
        if (plan.error) throw new TypeError('Test obsolete error');
        const date = plan.date || new URL(url, location.href).searchParams.get('date');
        return new Response(JSON.stringify({ date, slots: [{ time: plan.time, available: true }] }));
      }
      if (mode === 'slots500') return new Response('{}', { status: 500 });
      if (mode === 'slotsNetwork') throw new TypeError('Test network failure');
      if (mode === 'slotsJson') return new Response('invalid json');
      if (mode === 'empty') return new Response(JSON.stringify({
        date: new URL(url, location.href).searchParams.get('date'), slots: [],
      }));
    }
    return nativeFetch(input, options);
  };
})()`;

async function runScenarios() {
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const find = (selector) => document.querySelector(selector);
  const wait = async (predicate) => {
    for (let i = 0; i < 100; i += 1) {
      if (predicate()) return;
      await pause(40);
    }
    throw new Error('Timeout: ' + predicate.toString());
  };
  const click = async (selector) => {
    check(find(selector), 'Missing: ' + selector);
    find(selector).click();
    await pause(40);
  };
  const mode = new URL(location.href).searchParams.get('qa');

  if (mode?.startsWith('today')) {
    await wait(() => find('[role="alert"]'));
    check(!find('[data-calendar-title]'), 'Calendar must not appear on today failure');
    check(!window.__qa.requests.some((url) => url.startsWith('/api/slots')), 'Slots requested before today');
    check(!document.body.textContent.includes('Загрузка...'), 'Today loading did not finish');
    return mode;
  }
  if (mode?.startsWith('slots')) {
    await wait(() => find('[role="alert"]'));
    check(find('[data-calendar-title]'), 'Calendar disappeared on slots failure');
    check(!find('[data-time]'), 'Stale slots remain');
    check(!document.body.textContent.includes('Загрузка слотов...'), 'Slots loading did not finish');
    return mode;
  }
  if (mode === 'empty') {
    await wait(() => document.body.textContent.includes('Нет доступного времени.'));
    check(!document.body.textContent.includes('Загрузка слотов...'), 'Empty result treated as loading');
    return mode;
  }

  if (!mode) {
    await wait(() => find('[role="status"]'));
    check(find('[role="status"]').textContent === 'Загрузка...', 'No initial loading');
    await wait(() => find('[data-calendar-title]'));
    check(document.body.textContent.includes('Загрузка слотов...'), 'No slots loading');
    await wait(() => find('[data-time]'));
    check(window.__qa.requests.filter((url) => url === '/api/today').length === 2, 'Unexpected today requests in StrictMode');
    check(window.__qa.requests.filter((url) => url.startsWith('/api/slots')).length === 1, 'Duplicate initial slots requests');
    const serverToday = await (await fetch('/api/today')).json();
    check(Number(find('.day.is-selected').textContent) === Number(serverToday.today.slice(-2)), 'Default day does not match server');
    check(document.querySelectorAll('[data-time]').length === 8, 'Wrong slot count');
    check(document.documentElement.scrollWidth === innerWidth, 'Horizontal overflow');
    const count = window.__qa.requests.length;
    await click('[data-time="16:00"]');
    check(find('[data-booking-summary]').textContent.includes('16:00'), 'Time missing from panel');
    check(window.__qa.requests.length === count, 'Time selection triggered request');
    return 'real server: initial loading, HTTP requests, time selection, mobile width';
  }

  await wait(() => find('[data-time]'));
  check(find('[data-day="26"]').disabled, 'Past date not disabled against server date');
  check(!find('[data-day="27"]').disabled, 'Server today disabled');
  await click('[data-time="16:00"]');
  await click('[data-day="28"]');
  check(!find('[data-time]'), 'Old slots selectable while loading');
  check(document.body.textContent.includes('Загрузка слотов...'), 'Missing slots loading');
  check(!find('[data-booking-summary]').textContent.includes('16:00'), 'Time not reset');
  await wait(() => find('[data-time]'));
  check(find('[data-time="12:00"]').disabled, 'Even day availability incorrect');
  await click('[data-time="12:00"]');
  check(!find('.time-slot.is-selected'), 'Occupied slot selected');
  await click('[data-time="10:00"]');
  check(find('[data-booking-summary]').textContent.includes('28 февраля 2028'), 'Wrong summary date');
  const count = window.__qa.requests.length;
  await click('[data-next-month]');
  await click('[data-previous-month]');
  check(document.querySelectorAll('.calendar-days button').length === 29, 'Leap February has wrong days');
  check(window.__qa.requests.length === count, 'Month browsing triggered redundant requests');
  for (let i = 0; i < 11; i += 1) await click('[data-next-month]');
  check(find('[data-calendar-title]').textContent === 'Январь 2029', 'Year rollover failed');
  for (let i = 0; i < 11; i += 1) await click('[data-previous-month]');
  check(find('[data-calendar-title]').textContent === 'Февраль 2028', 'Reverse navigation failed');

  window.__qa.plans = [{ delay: 500, time: '10:00' }, { delay: 60, time: '17:00' }];
  await click('[data-day="27"]');
  await click('[data-day="29"]');
  await wait(() => find('[data-time="17:00"]'));
  await pause(550);
  check(find('[data-time="17:00"]') && !find('[data-time="10:00"]'), 'Stale success overwrote B');

  window.__qa.plans = [{ delay: 150, error: true }, { delay: 500, time: '15:00' }];
  await click('[data-day="27"]');
  await click('[data-day="28"]');
  await pause(220);
  check(document.body.textContent.includes('Загрузка слотов...'), 'Obsolete finally ended current loading');
  check(!find('[role="alert"]'), 'Obsolete error shown');
  await wait(() => find('[data-time="15:00"]'));

  window.__qa.plans = [
    { delay: 650, time: '10:00' }, { delay: 120, error: true }, { delay: 200, time: '13:00' },
  ];
  await click('[data-day="27"]');
  await click('[data-day="29"]');
  await click('[data-day="27"]');
  await wait(() => find('[data-time="13:00"]'));
  await pause(700);
  check(find('[data-time="13:00"]') && !find('[role="alert"]'), 'A-B-A race failed');

  window.__qa.plans = [{ date: '2028-03-01', time: '10:00' }];
  await click('[data-day="28"]');
  await wait(() => find('[role="alert"]'));
  check(!find('[data-time]'), 'Mismatched date accepted');
  await click('[data-day="29"]');
  await wait(() => find('[data-time]'));
  check(!find('[role="alert"]'), 'Error not cleared on next date');
  return 'day change, server date, leap year, navigation, stale success/error/finally, A-B-A, recovery';
}

async function main() {
  assert.ok(fs.existsSync(CHROME_PATH), 'Chrome not found');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'frontend4-qa-'));
  const chrome = spawn(CHROME_PATH, [
    '--headless=new', '--disable-gpu', '--no-first-run',
    `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, 'about:blank',
  ], { stdio: 'ignore' });
  let client;
  try {
    for (let i = 0; i < 50; i += 1) {
      try { if ((await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok) break; } catch {}
      await delay(100);
    }
    const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
    client = connect(target.webSocketDebuggerUrl);
    await client.ready;
    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Network.enable');
    const errors = [];
    const network = [];
    client.on('Runtime.exceptionThrown', ({ exceptionDetails }) => errors.push(exceptionDetails));
    client.on('Runtime.consoleAPICalled', ({ type }) => {
      if (type === 'error' || type === 'warning') errors.push(type);
    });
    client.on('Network.responseReceived', ({ response }) => {
      if (response.url.includes('/api/')) network.push({ url: response.url, status: response.status });
    });
    await client.send('Page.addScriptToEvaluateOnNewDocument', { source: interception });
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: 390, height: 844, deviceScaleFactor: 1, mobile: true,
    });
    for (const mode of ['', 'fixture', 'today500', 'todayNetwork', 'todayJson', 'slots500', 'slotsNetwork', 'slotsJson', 'empty']) {
      await client.send('Page.navigate', { url: PAGE_URL + (mode ? `?qa=${mode}` : '') });
      await delay(120);
      console.log(await evaluate(client, `(${runScenarios.toString()})()`));
    }
    assert.ok(network.some(({ url, status }) => url.endsWith('/api/today') && status === 200));
    assert.ok(network.some(({ url, status }) => url.includes('/api/slots?date=') && status === 200));
    assert.deepEqual(errors, [], 'React warnings or unhandled exceptions');
    if (process.env.BOOKING_BASELINE_URL) {
      const measurements = `Array.from(document.querySelectorAll('.site-header,.booking-progress,.title-row,.calendar-card,.time-card,.booking-summary,.site-footer,.day,.time-slot'), (element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return [element.className, rect.x, rect.y, rect.width, rect.height, style.fontFamily, style.fontSize, style.backgroundColor, style.color];
      })`;
      for (const width of [390, 768, 1280]) {
        await client.send('Emulation.setDeviceMetricsOverride', {
          width, height: 900, deviceScaleFactor: 1, mobile: width === 390,
        });
        const results = [];
        for (const url of [process.env.BOOKING_BASELINE_URL, PAGE_URL]) {
          await client.send('Page.navigate', { url });
          for (let i = 0; i < 100; i += 1) {
            await delay(50);
            if (await evaluate(client, `Boolean(document.querySelector('[data-time]'))`)) break;
          }
          results.push(await evaluate(client, measurements));
        }
        assert.deepEqual(results[1], results[0], `Layout differs from practice 3 at ${width}px`);
      }
      const screenshot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
      const screenshotPath = path.join(os.tmpdir(), 'frontend4-desktop.png');
      fs.writeFileSync(screenshotPath, screenshot.data, 'base64');
      console.log(`Layout matches practice 3 at 390, 768, 1280px. Screenshot: ${screenshotPath}`);
    }
    console.log(`Browser QA passed; ${network.length} real API responses observed by Network.`);
  } finally {
    client?.close();
    chrome.kill();
    await delay(300);
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
