import WebSocket from 'ws';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const PLUGIN_UUID = 'com.ulanzi.ulanzistudio.example';
const DEFAULT_SETTINGS = { value: 5 };
const RECONNECT_DELAY_MS = 1000;

const pluginPath = path.dirname(fileURLToPath(import.meta.url));
const instances = new Map();

let ws = null;
let address = '127.0.0.1';
let port = 3906;
let reconnectTimer = null;

function log(message) {
  try {
    fs.appendFileSync(path.join(pluginPath, 'plugin-debug.log'), `[${new Date().toISOString()}] ${message}\n`, 'utf8');
  } catch {
    // Logging must never break the plugin.
  }
}

function encodeContext(message) {
  return `${message.uuid}___${message.key}___${message.actionid}`;
}

function decodeContext(context) {
  const [uuid, key, actionid] = String(context || '').split('___');
  return { uuid, key, actionid };
}

function normalizeSettings(settings = {}) {
  const value = Number.parseInt(settings.value, 10);
  return { value: Number.isFinite(value) ? Math.max(1, Math.min(100, value)) : DEFAULT_SETTINGS.value };
}

function stateFor(context) {
  if (!instances.has(context)) instances.set(context, { ...DEFAULT_SETTINGS });
  return instances.get(context);
}

function applySettings(context, settings) {
  instances.set(context, { ...stateFor(context), ...normalizeSettings(settings) });
}

function send(cmd, params = {}) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ cmd, uuid: PLUGIN_UUID, ...params }));
}

function sendToContext(cmd, context, params = {}) {
  const target = decodeContext(context);
  send(cmd, { ...target, ...params });
}

function setSettings(settings, context) {
  sendToContext('setSettings', context, { settings });
}

function getSettings(context) {
  sendToContext('getSettings', context);
}

function sendToPropertyInspector(payload, context) {
  sendToContext('sendToPropertyInspector', context, { payload });
}

function setStateIcon(context, state = 0, text = '') {
  const target = decodeContext(context);
  send('state', {
    param: {
      statelist: [
        {
          ...target,
          type: 0,
          state,
          textData: text,
          showtext: Boolean(text),
        },
      ],
    },
  });
}

function showAlert(context) {
  sendToContext('showAlert', context);
}

function safeHandler(name, fn) {
  return (message) => {
    Promise.resolve()
      .then(() => fn(message))
      .catch((error) => log(`${name} failed: ${error?.stack || error?.message || String(error)}`));
  };
}

const handlers = {
  add: safeHandler('add', (message) => {
    const context = message.context;
    applySettings(context, message.param);
    getSettings(context);
    sendToPropertyInspector({ action: 'settings', settings: stateFor(context) }, context);
  }),

  didReceiveSettings: safeHandler('didReceiveSettings', (message) => {
    applySettings(message.context, message.settings);
  }),

  sendToPlugin: safeHandler('sendToPlugin', (message) => {
    const payload = message.payload || {};
    if (payload.action === 'settingsChanged') {
      applySettings(message.context, payload.settings);
      setSettings(stateFor(message.context), message.context);
    }
  }),

  dialrotate: safeHandler('dialrotate', (message) => {
    const direction = message.rotateEvent === 'left' || message.rotateEvent === 'hold-left' ? -1 : 1;
    const settings = stateFor(message.context);
    log(`rotate ${direction}, value=${settings.value}, context=${message.context}`);
    setStateIcon(message.context, 0);
  }),

  dialdown: safeHandler('dialdown', (message) => {
    const settings = stateFor(message.context);
    log(`press value=${settings.value}, context=${message.context}`);
  }),

  dialup: safeHandler('dialup', (message) => {
    log(`release context=${message.context}`);
  }),

  clear: safeHandler('clear', (message) => {
    if (!Array.isArray(message.param)) return;
    for (const item of message.param) {
      if (item.context) instances.delete(item.context);
    }
  }),
};

function handleMessage(raw) {
  const message = JSON.parse(raw);
  if (!message || (typeof message.code !== 'undefined' && message.cmdType !== 'REQUEST')) return;

  if (message.cmd === 'clear' && Array.isArray(message.param)) {
    for (const item of message.param) item.context = encodeContext(item);
  } else if (message.uuid && message.key && message.actionid) {
    message.context = encodeContext(message);
  }

  if (message.cmd && handlers[message.cmd]) handlers[message.cmd](message);
}

function connect(reason = 'startup') {
  const [, , argvAddress, argvPort] = process.argv;
  address = argvAddress || address;
  port = Number.parseInt(argvPort, 10) || port;

  log(`connect: ${reason} ws://${address}:${port}`);
  if (ws) ws.close();

  ws = new WebSocket(`ws://${address}:${port}`);
  ws.on('open', () => {
    log('websocket open');
    ws.send(JSON.stringify({ code: 0, cmd: 'connected', uuid: PLUGIN_UUID }));
  });
  ws.on('message', (data) => handleMessage(data.toString()));
  ws.on('error', (error) => {
    log(`websocket error: ${error?.message || String(error)}`);
    scheduleReconnect('error');
  });
  ws.on('close', () => {
    log('websocket close');
    scheduleReconnect('close');
  });
}

function scheduleReconnect(reason) {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connect(reason);
  }, RECONNECT_DELAY_MS);
}

process.on('uncaughtException', (error) => log(`uncaughtException: ${error?.stack || error?.message || String(error)}`));
process.on('unhandledRejection', (reason) => log(`unhandledRejection: ${reason?.stack || reason?.message || String(reason)}`));
process.on('exit', (code) => log(`exit: ${code}`));

connect();
setInterval(() => {}, 60000);
