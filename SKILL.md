---
name: ulanzi-studio-plugin-dev
description: Build, modify, debug, and stabilize Ulanzi Studio / Ulanzi Deck plugins, including Node main services, Property Inspector pages, manifest.json, D200X encoder/knob actions, custom encoder layouts, settings persistence, helper executables, and WebSocket protocol work. Use when Codex needs to create or repair Ulanzi Studio plugins without relying on the official SDK or demo.
---

# Ulanzi Studio Plugin Development

Use this skill to build Ulanzi Studio plugins from first principles. Prefer the bundled template and protocol notes over the official SDK or demo unless the user explicitly asks to match them.

## Quick Workflow

1. Locate the live plugin directory:
   `C:\Users\<user>\AppData\Roaming\Ulanzi\UlanziDeck\Plugins\<plugin>.ulanziPlugin`
2. Work in a writable project copy first, then copy tested files into the live plugin directory.
3. Read or create `manifest.json`. Validate UUID segment counts before writing code.
4. Implement a long-running Node main service for real work and a lightweight Property Inspector for configuration.
5. Treat every action instance as independent. Key state by `context`, not by action UUID.
6. Save settings immediately from the Property Inspector with `setSettings`; also notify the main service with `sendToPlugin`.
7. Add process-level and WebSocket-level logging before debugging behavior. Ulanzi logs are often sparse or binary.
8. Run static checks: `node --check app.js`, parse all JSON, and manually restart Ulanzi Studio after manifest/layout changes.

## Use The Bundled Template

For new plugins, copy `assets/plugin-template/` and edit:

- `manifest.json`: plugin/action metadata.
- `app.js`: SDK-free Node WebSocket main service.
- `property-inspector/inspector.html`: SDK-free configuration page.
- `encoder-layout-quiet.json`: optional D200X quiet encoder preview layout.

The template uses the `ws` package for the Node main service and browser-native `WebSocket` for the Property Inspector. It does not require `plugin-common-node`, `libs/js/ulanziApi.js`, or official demo code.

## References

Read only what is needed:

- `references/protocol-and-architecture.md`: WebSocket protocol, context encoding, lifecycle, settings, and message shapes.
- `references/manifest-and-layouts.md`: manifest schema, UUID rules, encoder layouts, and the pure-background/rotary-preview workaround.
- `references/debugging-and-pitfalls.md`: known Ulanzi Studio failure modes and fixes discovered from real plugin development.

## Critical Rules

- Plugin main UUID must have exactly 4 dot-separated segments, e.g. `com.ulanzi.ulanzistudio.monitorbrightness`.
- Action UUID must have more than 4 segments, e.g. `com.ulanzi.ulanzistudio.monitorbrightness.control`.
- Treat `manifest.json` `Version` as an action compatibility key, not cosmetic metadata. Existing profile entries store `Plugin.Version`; changing it during an in-place update can make old action instances stop receiving `add`, `sendToPlugin`, and encoder events.
- Use `"Controllers": ["Encoder"]` for knob-only actions.
- Use `context = uuid + "___" + key + "___" + actionid` to address a specific dragged instance.
- Never store per-knob state globally by action UUID; multiple knobs can use the same action with different settings.
- D200X encoders support press/release events through `dialdown` and `dialup`, in addition to rotation through `dialrotate`.
- Wrap all async event handlers. Unhandled `error` events or rejected promises can kill the Node plugin process.
- Listen for WebSocket `close` and `error`; reconnect and keep the process alive.
- Do not rely on Ulanzi preserving Property Inspector DOM state. It is destroyed when the selected control changes.
- Do not use Ulanzi profile slot order as a stable device ID. If controlling hardware, derive stable IDs from hardware paths/EDID/device metadata.

## D200X Encoder Preview Trick

Ulanzi Studio may force the small window to switch from pure background to rotary/encoder preview after any knob rotation. This is host behavior and also affects built-in actions.

Mitigation: define a custom encoder layout and disable the special `icon` and `title` layout items. The host may still switch preview mode, but it has nothing visible to render.

```json
"Encoder": {
  "layout": "encoder-layout-quiet.json"
}
```

Use the bundled `assets/plugin-template/encoder-layout-quiet.json` as the starting point.

## Validation Checklist

- `manifest.json` parses and UUIDs are valid.
- `node --check app.js` passes.
- Property Inspector fields save immediately and survive switching to another control and back.
- Main service receives `sendToPlugin` payloads and maintains a per-context cache.
- Knob left/right events call the intended operation once per detent.
- Knob press actions, if used, are handled through `dialdown`/`dialup` and keep any toggle cache per `context`.
- No unhandled exception, unhandled rejection, or WebSocket error appears in the plugin debug log.
- Existing dragged actions still route events after manifest edits; if not, compare profile `Plugin.Version` with `manifest.json` `Version`.
- After restarting Ulanzi Studio, existing settings still map to the correct target.
- If using encoder layouts, restart Ulanzi Studio before judging the result.
