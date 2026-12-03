# Scroll-to-latest ticker

Gives the chat's floating scroll-to-bottom button a running state that matches OpenAI Codex:
while the session runs, the circle widens into a pill of three waving dots; hovering narrows it
back to the arrow so the click target stays obvious.

## Install

Installs straight from source — plain JavaScript, no build step and no npm package. In the plugin
page, **Add plugin**, and give the repository `https://github.com/ChrisGanbare/dsh-tobottom-pulse`,
then **Enable now**. Or from a shell:

```sh
dsh plugin --profile <profile> add github:ChrisGanbare/dsh-tobottom-pulse
```

A fresh client module generation needs one app restart the first time; a later update of the
same bundle reloads on its own.

## How it works

The bundle ships no UI of its own. Its Client module injects one stylesheet and targets the
control the Chat already renders:

| Signal | Source |
|---|---|
| the button | `button[class*="_toBottom"]` inside the Chat frame |
| session running | `[data-chat-running]:not([data-holding])` in the same frame |
| stylesheet teardown | `ctx.effect` removes the `<style>` when the bundle unloads |

Class names are CSS-module hashes, so selectors use their stable suffix rather than a full name.
No request, no session data, no DOM structure of its own.

## Behavior

- Running, pointer away: 42 px pill, three 4 px dots, 1 s wave, 100 ms phase shift.
- Running, hover: narrows to the 34 px circle and shows the chevron again.
- Not running: unchanged shipped control.
- `prefers-reduced-motion: reduce`: dots visible but still, no width transition.
- Touch and pen (`hover: none`): the dots stay, since nothing can hover the control.

## Limitations

- Depends on the shipped DOM: the `_toBottom` / `_toBottomSlot` class suffixes and the
  `data-chat-running` / `data-holding` attributes. A DSH release that renames them disables the
  effect silently; the button itself keeps working.
- Style-only; it cannot add the three dots next to other elements or move the control.
- Turning the bundle off removes the stylesheet immediately.
