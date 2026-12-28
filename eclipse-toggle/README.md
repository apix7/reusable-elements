# Eclipse toggle

A reusable light and dark mode switch for modern browsers. One JavaScript file draws the entire scene using Canvas 2D and CSS. No video, images, fonts, network requests, frameworks or runtime dependencies.

## Add it to a website

Copy [eclipse-toggle.js](./eclipse-toggle.js) into your public assets. In the downloadable bundle, use the copy in `site/`. Load it once, then place the element wherever you need it.

```html
<script defer src="/ui/eclipse-toggle.js"></script>
<eclipse-toggle sync style="width: 112px"></eclipse-toggle>
```

The switch has a transparent surround. Set its width and let the height follow automatically. Its default width is 96 CSS pixels. Avoid clipping overflow immediately around the pill if you want the stars to extend beyond it.

With `sync`, the switch sets `data-theme="light"` or `data-theme="dark"` on `<html>` and remembers the choice under `eclipse-theme` in local storage when available. It reads the root theme, saved choice and system preference in that order. Multiple synced switches follow each other.

### A header with a matching sky

```html
<style>
  eclipse-toggle:not([scene]) {
    display: inline-block;
    width: 112px;
    aspect-ratio: 912 / 431;
    vertical-align: middle;
  }
  header { background: var(--eclipse-sky, #e0e0e0) }
  html[data-theme="dark"] { color-scheme: dark }
</style>
<header>
  <eclipse-toggle sync sky></eclipse-toggle>
</header>
```

The sizing rule reserves space while the script loads. The optional `sky` attribute with `sync` animates the CSS variable `--eclipse-sky` on the root. Use the variable only on surfaces you want to follow the animation. Your other site colours stay under your control.

### A full scene

```html
<eclipse-toggle scene sync></eclipse-toggle>
```

The scene fills its container with daylight and stars. Its default aspect ratio is 4∶3. Set both width and height to fit another shape. Only the pill responds to input.

### Existing theme stores

Leave off `sync` for local control. Listen to the bubbling `change` event for user choices and set the boolean `dark` property for app-driven updates.

```js
await customElements.whenDefined('eclipse-toggle')
const control = document.querySelector('eclipse-toggle')
control.dark = document.documentElement.classList.contains('dark')
control.addEventListener('change', ({detail}) => {
  document.documentElement.classList.toggle('dark', detail.dark)
})
```

The read-only `theme` property returns `light` or `dark`. The boolean properties `dark` and `disabled` reflect their HTML attributes. Programmatic updates are silent. Set `label` to the accessible name in your site's language, for example `label="حالت تاریک"`. The default is “Dark mode”.

The switch accepts clicks, touch, horizontal drags, Space, Enter and the left and right arrow keys. Drag the moon towards the sun to draw the stars inward. Slow down to follow a single star, pause to hold its position or drag back to retrace its path. Releasing the moon finishes the motion from the same position.

Reduced motion skips the slide and keeps the stars still. For a one-time demo, use `scene demo` without `sync`. Any input takes control.

## Motion and light

The same stars form the moving field and the night sky. Distant stars drift slowly. Nearer stars accelerate towards the centre of the sun, curve near its rim and pass behind it at different times. Each star's position follows the moon, so reversing a drag retraces the same path.

The glow shifts towards blue for motion towards the viewer and red for motion away. The effect is exaggerated for small screens. The moon and sun's overlap controls the eclipse lighting.

Each trail follows the path its star just travelled. A slow drag leaves a short glimmer. A quick sweep stretches the light into a tapered arc. When you pause, the stars stop immediately and the trails fade over about a tenth of a second.

## Examples and testing

Open [index.html](./index.html) for the interactive scene or [compact.html](./compact.html) for the smaller switch. Both work offline.

Run `node pack.mjs` from the component source folder to build self-contained examples in `dist/`. Open `Try-Eclipse.html` to drag the moon, `Motion.html` for a daylight-to-night round trip or `Header.html` for the smaller switch.

For optional browser checks, install `playwright-core` and set `CHROME_PATH` to a Chromium executable. Run `node check.mjs` against the source or set `ECLIPSE_DEMO` to an assembled site folder. The checks compare starlight at simulated 30, 60 and 120 Hz and with uneven frame intervals. They also cover star paths, colour shifts, one-pixel drags, pauses and reversals, the moon's size, scrolling, keyboard and touch input, theme sync, reduced motion and offline operation.
