# Protocol And Architecture

## Runtime Model

Ulanzi Studio launches plugin code and acts as a WebSocket bridge. A robust plugin has two sides:

- **Main service**: a long-running Node process. It handles device events, slow work, OS/helper calls, icon/state updates, and logs.
- **Property Inspector**: an HTML page loaded when a user selects an action instance. It owns UI only and may be destroyed at any time.

The Property Inspector must not be the source of truth. Persist settings with `setSettings` and keep a main-service cache keyed by `context`.

## WebSocket Connection

Default host: `ws://127.0.0.1:3906`.

Node main services are launched with optional args:

```text
node app.js <address> <port> <language>
```

Property Inspector pages receive equivalent values in URL query params:

```text
?address=127.0.0.1&port=3906&uuid=...&key=...&actionid=...&controller=Encoder
```

On open, send:

```json
{
  "code": 0,
  "cmd": "connected",
  "uuid": "com.ulanzi.ulanzistudio.plugin",
  "key": "optional-key",
  "actionid": "optional-actionid"
}
```

For a main-service UUID, Ulanzi expects a 4-segment UUID. For action/client pages, use the action UUID.

## Context

The official SDK encodes a target action instance as:

```js
context = `${uuid}___${key}___${actionid}`;
```

Decode by splitting on `___`. Include decoded `uuid`, `key`, and `actionid` in outbound messages to target a specific dragged action instance.

## Incoming Events

Common `cmd` values:

- `add`: action was added or restored; `param` contains saved settings.
- `clear`: action removed; `param` is an array, each item can be context-encoded.
- `run`: normal key run.
- `keydown`, `keyup`: key press/release.
- `dialdown`, `dialup`, `dialrotate`: encoder press/release/rotate.
- `paramfromapp`: host/configuration changed params.
- `paramfromplugin`: Property Inspector sent params.
- `sendToPlugin`: Property Inspector sent a transient payload.
- `didReceiveSettings`: response after `getSettings` or `setSettings`.
- `close`, `error`: WebSocket lifecycle events.

For `dialrotate`, `rotateEvent` is usually:

```text
left | right | hold-left | hold-right
```

Some SDK wrappers expose convenience handlers like `onDialRotateLeft`, but the raw event is still `dialrotate`.

For D200X knobs, `dialdown` fires when the encoder is pressed and `dialup` fires on release. Use these for press actions such as mute/toggle behavior. Keep any press-toggle cache per `context`, because the same action can be assigned to multiple knobs with different targets.

## Outbound Commands

Send objects with `cmd`, target fields, and command-specific payload:

```js
{
  cmd,
  uuid,
  key,
  actionid,
  ...params
}
```

Useful commands:

- `setSettings`: `{ settings }`
- `getSettings`: target only
- `sendToPropertyInspector`: `{ payload }`
- `state`: `{ param: { statelist: [{ uuid, key, actionid, type: 0, state, textData, showtext }] } }`
- `showAlert`: target only
- `logMessage`: `{ message, level }`

## Settings Pattern

Property Inspector:

1. On connect, call `getSettings`.
2. On `add` or `didReceiveSettings`, fill UI from settings.
3. On every `input`/`change`, call `setSettings(settings)` and `sendToPlugin({ action: "settingsChanged", settings })`.

Main service:

1. On `add`, normalize `message.param` and cache it by `context`.
2. On `didReceiveSettings` and `paramfromplugin`, merge settings into the cache.
3. On `sendToPlugin/settingsChanged`, merge and persist with `setSettings(settings, context)`.

## Node Main Service Stability

Always add:

```js
process.on("uncaughtException", log);
process.on("unhandledRejection", log);
api.on("error", logAndReconnect);
api.on("close", reconnect);
setInterval(() => {}, 60000);
```

Node `EventEmitter` treats an unhandled `error` event specially. If no `error` listener exists, the process can exit.
