# Manifest And Layouts

## Minimal Manifest

```json
{
  "Author": "You",
  "Name": "My Plugin",
  "Description": "Short description",
  "Icon": "icon.svg",
  "Version": "1.0.0",
  "Category": "System",
  "CategoryIcon": "icon.svg",
  "CodePath": "app.js",
  "Type": "JavaScript",
  "PrivateAPI": true,
  "UUID": "com.ulanzi.ulanzistudio.myplugin",
  "Actions": [
    {
      "Name": "My Action",
      "Icon": "icon.svg",
      "UUID": "com.ulanzi.ulanzistudio.myplugin.action",
      "Controllers": ["Encoder"],
      "PropertyInspectorPath": "property-inspector/inspector.html",
      "States": [
        { "Image": "icon.svg", "Name": "My Action" }
      ],
      "Encoder": {
        "layout": "encoder-layout-quiet.json"
      }
    }
  ],
  "OS": [
    { "Platform": "windows", "MinimumVersion": "10" }
  ],
  "Software": {
    "MinVersion": "2.1.0"
  },
  "Inspect": "--inspect=127.0.0.1:9229"
}
```

## UUID Rules

Ulanzi's SDK distinguishes main service vs action by UUID segment count:

- Main plugin UUID: exactly 4 segments, such as `com.ulanzi.ulanzistudio.monitorbrightness`.
- Action UUID: more than 4 segments, such as `com.ulanzi.ulanzistudio.monitorbrightness.control`.

If this is wrong, the plugin may connect but events, settings, or Property Inspector routing can behave strangely.

## Version Compatibility

`Version` is not just display metadata. Ulanzi profile files store each assigned action with `Plugin.Version`, and existing action instances may stop routing events if the installed plugin's `manifest.json` version no longer matches the stored profile version.

For in-place updates to a live plugin, keep `Version` stable unless you intentionally want users to re-add actions or you also migrate the profile data. A common failure mode after an accidental bump is:

- the main service logs `connected`
- no `add`, `sendToPlugin`, `dialrotate`, or `dialdown` events arrive
- the Property Inspector stays on a loading state such as "detecting..."

Fix by restoring `manifest.json` `Version` to match the profile's stored `Plugin.Version`, then restart Ulanzi Studio.

## Controllers

- `["Keypad"]`: normal buttons.
- `["Encoder"]`: D200X knobs/encoders.
- `["Keypad", "Encoder"]`: both.

For knob-only tools, prefer `["Encoder"]` so the action does not appear usable on normal keys.

## Devices

Use sparingly:

- `[]` or omitted: all compatible devices.
- `["D200X"]`: only D200X.
- `["~Dial"]`: exclude Dial.

## States

`States` supplies default icon assets and optional names. `setStateIcon(context, state, text)` uses the numeric state index and optional overlay text.

Avoid updating state text on every knob detent unless the user needs it. State updates can cause Ulanzi Studio to redraw previews and may interact with small-window behavior.

## Encoder Layouts

D200X encoder slots use a 126 x 140 layout canvas. The full small-window encoder area is 458 x 196.

Preset layouts:

- `$UA1`: icon + text.
- `$UA2`: text + text.

Special keys:

- `key: "icon"` maps to normal action icon behavior.
- `key: "title"` maps to normal action title behavior.

Custom layout example to hide both:

```json
{
  "id": "quiet",
  "items": [
    {
      "type": "pixmap",
      "key": "icon",
      "background": "transparent",
      "enabled": false,
      "rect": [13, 0, 100, 100],
      "zOrder": 0,
      "value": "icon.svg"
    },
    {
      "type": "text",
      "key": "title",
      "background": "transparent",
      "enabled": false,
      "rect": [0, 105, 126, 35],
      "zOrder": 1,
      "alignment": "center",
      "color": "#dfdfdf",
      "font": { "size": 7 },
      "text": ""
    }
  ]
}
```

This does not stop Ulanzi Studio from switching to encoder preview, but it prevents visible icon/title content from being rendered.

## Manifest Change Rule

Restart Ulanzi Studio after changing:

- `manifest.json`
- `Encoder.layout`
- action UUIDs
- icon paths
- `CodePath`

Hot reload is unreliable for these fields.
