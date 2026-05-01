# Debugging And Pitfalls

## Logs

Ulanzi Studio logs may be missing, old, compressed, or binary-like. Add plugin-local logging:

```js
fs.appendFileSync(path.join(pluginPath, "plugin-debug.log"), line, "utf8");
```

Log:

- process start
- WebSocket connect/close/error
- every `add`, `didReceiveSettings`, `sendToPlugin`
- helper command start/end/error
- uncaught exceptions and unhandled rejections

## Process Dies After A Few Seconds

Likely causes:

- no listener for WebSocket `error`
- unhandled promise rejection in an async event handler
- WebSocket closed and no reconnect/keepalive exists

Fix:

- wrap event handlers in `Promise.resolve(...).catch(log)`
- add `onError`, `onClose`, reconnect, and `setInterval(() => {}, 60000)`
- write plugin-local logs before using Ulanzi logs

## Settings Disappear When Switching Controls

The Property Inspector DOM is destroyed and recreated. Fix:

- on connect: `getSettings`
- on `add` and `didReceiveSettings`: refill UI
- on every field change: `setSettings`
- send the same settings to the main service with `sendToPlugin`
- normalize settings in both places

Do not wait for a submit button unless the UI explicitly has one.

## Settings Save But Knob Does Nothing

Check:

- `Controllers` includes `"Encoder"`
- action UUID matches manifest and Property Inspector connection UUID
- existing profile entries store the same `Plugin.Version` as the current manifest `Version`
- main service caches settings by `context`
- `dialrotate` or left/right wrapper receives events
- target settings exist for that exact `context`

## Main Connects But Existing Actions Do Not Route

If the plugin debug log shows `connected` but there are no `add`, `sendToPlugin`, `dialrotate`, or `dialdown` events, inspect the Ulanzi profile JSON. Existing action instances include a `Plugin` object with `Name`, `UUID`, and `Version`.

If `Plugin.Version` in the profile differs from `manifest.json` `Version`, Ulanzi can treat the old instances as incompatible. The Property Inspector may sit forever on a loading state because the main service never receives its request.

Fixes:

- restore `manifest.json` `Version` to match the profile version for in-place updates
- or ask the user to remove and re-add the action after a deliberate version bump
- restart Ulanzi Studio after the manifest change

## Wrong Hardware Target After Restart

Do not use UI order, array index, or profile slot order as a stable hardware ID. Use stable hardware metadata:

- Windows monitor device path
- EDID/manufacturer/model/serial when available
- display config target path
- fallback labels only for display, not identity

If IDs change because the algorithm changed, ask the user to reselect once and then save the new stable ID.

## Rapid Encoder Events Jump Backwards

Long hardware calls can finish out of order. Use an optimistic queued target:

1. Keep `current`, `pendingTarget`, and `settingBrightness` per context.
2. On each detent, compute target from local `current`, clamp it, and update local display immediately.
3. Send only the latest pending target to hardware.
4. Ignore stale helper results if a newer target exists.

## DDC/CI Or Helper Calls Are Slow

For Windows display control:

- keep the plugin Node process lightweight
- move Win32/WMI calls into a helper executable
- call helper with `execFile`, not shell command strings
- use timeouts
- release physical monitor handles after each operation
- retry `list` briefly because DDC/CI can be transient

## Small Window Pure Background Gets Replaced By Encoder Icons

This is Ulanzi Studio host behavior. Built-in encoder actions can trigger it too.

Bad workaround:

- making the action `States.Image` transparent can break discoverability and sometimes routing.

Good workaround:

- keep normal action icons in `States`
- set `Encoder.layout` to a custom JSON layout
- disable `icon` and `title` items in that layout
- avoid passing text to `setStateIcon` on each detent

## Generic PnP Monitor Names

For Windows monitor plugins, DDC physical monitor descriptions often return `Generic PnP Monitor`. To get user-facing names, query display configuration APIs and map display paths to friendly names. Do not use friendly names as IDs because duplicate models are common.

## Live Plugin Deployment

Develop in a workspace copy. Copy only tested files to:

```text
C:\Users\<user>\AppData\Roaming\Ulanzi\UlanziDeck\Plugins\<plugin>.ulanziPlugin
```

Restart Ulanzi Studio after changes to manifest, layout JSON, icons, helper binaries, or package dependencies.
