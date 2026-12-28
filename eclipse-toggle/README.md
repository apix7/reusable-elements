# Eclipse Toggle

A reusable light and dark mode switch for modern browsers. One JavaScript file draws the entire scene using Canvas 2D and CSS. No video, images, fonts, network requests, frameworks or runtime dependencies.

## Choose an animation

Open [gallery.html](./gallery.html) locally to compare any two versions. Both menus list the seven versions in the order they were made. Try **Play both** to compare the timing or drag either switch by hand. Choose **Scene** or **Compact** and use **Copy HTML**. Put the script from **View JS** beside the page you paste into. The self-contained gallery has **Download JS** instead.

| Var | Motion | Standalone script | Working page |
| --- | --- | --- | --- |
| 1 | Spark burst | [var-1.js](./variants/var-1.js) | [Var 1 example](./examples/var-1.html) |
| 2 | Inward sparks | [var-2.js](./variants/var-2.js) | [Var 2 example](./examples/var-2.html) |
| 3 | Falling stars | [var-3.js](./variants/var-3.js) | [Var 3 example](./examples/var-3.html) |
| 4 | Black hole | [var-4.js](./variants/var-4.js) | [Var 4 example](./examples/var-4.html) |
| 5 | Star warp | [var-5.js](./variants/var-5.js) | [Var 5 example](./examples/var-5.html) |
| 6 | Centered pull | [var-6.js](./variants/var-6.js) | [Var 6 example](./examples/var-6.html) |
| 7 | Depth and trails | [eclipse-toggle.js](./eclipse-toggle.js) | [Var 7 example](./examples/var-7.html) |

Var 7 is the current version. Vars 1–6 preserve their original motion and timing, including the outward burst in Var 1 and the ring that stays visible in Var 4. All seven register the same `<eclipse-toggle>` element, so choose one script per page. The gallery runs the two selections in separate frames.

## Add it to a website

Copy the script you chose into your public assets. For example, put Var 7 in `/ui/`, load it once and place a switch wherever you need it.

```html
<script defer src="/ui/eclipse-toggle.js"></script>
<eclipse-toggle sync style="width: 112px"></eclipse-toggle>
```

For Var 2, put [var-2.js](./variants/var-2.js) in the same folder and change the script source to `/ui/var-2.js`. The element and its attributes work the same way in every version.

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

The switch accepts clicks, touch, horizontal drags, Space, Enter and the left and right arrow keys. In Var 7, drag the moon towards the sun to draw the stars inward. Slow down to follow a single star, pause to hold its position or drag back to retrace its path. Releasing the moon finishes the motion from the same position.

Reduced motion skips the slide and keeps the stars still. For a one-time demo, use `scene demo` without `sync`. Any input takes control.

## Motion and light in Var 7

The same stars form the moving field and the night sky. Distant stars drift slowly. Nearer stars accelerate towards the centre of the sun, curve near its rim and pass behind it at different times. Each star's position follows the moon, so reversing a drag retraces the same path.

The glow shifts towards blue for motion towards the viewer and red for motion away. The effect is exaggerated for small screens. The moon and sun's overlap controls the eclipse lighting.

Each trail follows the path its star just travelled. A slow drag leaves a short glimmer. A quick sweep stretches the light into a tapered arc. When you pause, the stars stop immediately and the trails fade over about a tenth of a second.

## Examples and testing

Open [index.html](./index.html) for the current interactive scene or [compact.html](./compact.html) for a switch in a header. The seven example pages above each play their own animation once. All examples work offline.

Run `node pack.mjs` from the component source folder to build self-contained pages in `dist/`. Open `Variations.html` for the comparison gallery, `Var-1.html` through `Var-7.html` for individual demos, or `Header.html` for the current compact switch. The `site/` subfolder keeps the scripts separate so you can copy just the one you need.

To regenerate the animated README previews, run `node render-previews.mjs` with `playwright-core`, Chromium and FFmpeg with the `libwebp_anim` encoder installed. Set `CHROME_PATH` to the Chromium executable. The renderer steps through both directions of each example at 30 frames per second and saves a looping WebP in `previews/`. The component never loads these files.

For browser checks, run `node check.mjs` with the same Chromium setup. The checks cover all seven example pages, the comparison gallery and clipboard fallback. They also test Var 7's star paths and exposure at 30, 60 and 120 Hz, one-pixel drags, reversals, keyboard and touch input, theme sync, reduced motion and offline operation.

To check the packaged files and compare each gallery download against its source, run these commands from the component directory.

```sh
node pack.mjs
ECLIPSE_DEMO=dist/site ECLIPSE_GALLERY=dist/Variations.html node check.mjs
```
