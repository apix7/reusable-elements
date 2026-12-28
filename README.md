<div align="center">
  <sub>REUSABLE ELEMENTS &nbsp; / &nbsp; 01</sub>
  <h1>Eclipse Toggle</h1>
  <p>Drag the moon across the sun to switch from day to night.</p>
  <p>
    <a href="https://github.com/apix7/reusable-elements/archive/refs/heads/main.zip"><strong>Download ZIP</strong></a> &nbsp;·&nbsp;
    <a href="#motion-gallery">Motion gallery</a> &nbsp;·&nbsp;
    <a href="#use-it-on-your-site">Installation</a> &nbsp;·&nbsp;
    <a href="./eclipse-toggle/README.md">Component guide</a>
  </p>
  <a href="./eclipse-toggle/previews/var-7.webp"><img src="./eclipse-toggle/previews/var-7.webp" width="640" alt="The moon slides over the sun. Near stars streak inward while distant stars drift. The trails reverse as daylight returns."></a>
  <h3>Var 7 · Depth and trails</h3>
  <p>Slowly drag the moon to watch distant stars drift. Flick it to stretch the nearer stars into arcs.</p>
  <a href="./eclipse-toggle/eclipse-toggle.js">JavaScript</a> &nbsp;·&nbsp; <a href="./eclipse-toggle/examples/var-7.html">HTML example</a>
</div>

## Motion gallery

Follow the switch from the first spark burst in Var 1 to the layered star field in Var 7. Each animation runs the original code from that stage.

**Compare any two versions** by unpacking the [ZIP](https://github.com/apix7/reusable-elements/archive/refs/heads/main.zip) and opening [`eclipse-toggle/gallery.html`](./eclipse-toggle/gallery.html) in your browser. Pick a version on each side, press **Play both** or drag either moon. Switch to **Compact** to try them at header size.

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <a href="./eclipse-toggle/previews/var-1.webp"><img src="./eclipse-toggle/previews/var-1.webp" width="100%" alt="A spiral of warm sparks flies out from the eclipse and fades into the night sky."></a>
      <h3>Var 1 · Spark burst</h3>
      <p>Orange sparks burst outward and spiral past the moon.</p>
      <a href="./eclipse-toggle/variants/var-1.js">JavaScript</a> &nbsp;·&nbsp; <a href="./eclipse-toggle/examples/var-1.html">HTML example</a>
    </td>
    <td width="50%" align="center" valign="top">
      <a href="./eclipse-toggle/previews/var-2.webp"><img src="./eclipse-toggle/previews/var-2.webp" width="100%" alt="Tiny colored sparks trace spirals into the sun and back out again."></a>
      <h3>Var 2 · Inward sparks</h3>
      <p>Dragging the moon pulls sparks inward. Pausing freezes them in place.</p>
      <a href="./eclipse-toggle/variants/var-2.js">JavaScript</a> &nbsp;·&nbsp; <a href="./eclipse-toggle/examples/var-2.html">HTML example</a>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <a href="./eclipse-toggle/previews/var-3.webp"><img src="./eclipse-toggle/previews/var-3.webp" width="100%" alt="Bright stars streak along inclined paths toward the sun, shifting from cool blue to warm red as the moon returns."></a>
      <h3>Var 3 · Falling stars</h3>
      <p>The stars fall along tilted paths and leave blue and red streaks.</p>
      <a href="./eclipse-toggle/variants/var-3.js">JavaScript</a> &nbsp;·&nbsp; <a href="./eclipse-toggle/examples/var-3.html">HTML example</a>
    </td>
    <td width="50%" align="center" valign="top">
      <a href="./eclipse-toggle/previews/var-4.webp"><img src="./eclipse-toggle/previews/var-4.webp" width="100%" alt="An amber and blue disk of starlight wraps around the eclipsed sun and unwinds as the moon moves back."></a>
      <h3>Var 4 · Black hole</h3>
      <p>A blue and amber ring forms around the moon and stays there through the night.</p>
      <a href="./eclipse-toggle/variants/var-4.js">JavaScript</a> &nbsp;·&nbsp; <a href="./eclipse-toggle/examples/var-4.html">HTML example</a>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <a href="./eclipse-toggle/previews/var-5.webp"><img src="./eclipse-toggle/previews/var-5.webp" width="100%" alt="Stars sweep in arcs past the moon and fade to points of light at totality."></a>
      <h3>Var 5 · Star warp</h3>
      <p>Only the moving stars bend. Their trails fade as the moon comes to rest.</p>
      <a href="./eclipse-toggle/variants/var-5.js">JavaScript</a> &nbsp;·&nbsp; <a href="./eclipse-toggle/examples/var-5.html">HTML example</a>
    </td>
    <td width="50%" align="center" valign="top">
      <a href="./eclipse-toggle/previews/var-6.webp"><img src="./eclipse-toggle/previews/var-6.webp" width="100%" alt="Stars converge from opposite directions on the same center and retrace their paths when the eclipse opens."></a>
      <h3>Var 6 · Centered pull</h3>
      <p>Stars on both sides head toward the sun from the first movement, then curve near the rim.</p>
      <a href="./eclipse-toggle/variants/var-6.js">JavaScript</a> &nbsp;·&nbsp; <a href="./eclipse-toggle/examples/var-6.html">HTML example</a>
    </td>
  </tr>
</table>

## Use it on your site

Each version is a standalone Web Component. In the gallery, use **View JS** to find the script you like. Copy that file beside your page and use **Copy HTML** for the matching markup. Load one version per page because they all register `<eclipse-toggle>`.

### Var 7 · Depth and trails

Copy [eclipse-toggle.js](./eclipse-toggle/eclipse-toggle.js) next to your HTML file. This example adds a compact theme switch and makes the page colors follow it.

```html
<script defer src="./eclipse-toggle.js"></script>
<style>
  html { color-scheme: light }
  html[data-theme="dark"] { color-scheme: dark }
  body { background: Canvas; color: CanvasText }
</style>

<eclipse-toggle sync style="width: 112px"></eclipse-toggle>
```

<details>
<summary><strong>Copy the HTML for Var 1–6</strong></summary>

Keep the same CSS and use the script and switch for your chosen version.

**Var 1 · Spark burst**

```html
<script defer src="./var-1.js"></script>
<eclipse-toggle sync></eclipse-toggle>
```

**Var 2 · Inward sparks**

```html
<script defer src="./var-2.js"></script>
<eclipse-toggle sync></eclipse-toggle>
```

**Var 3 · Falling stars**

```html
<script defer src="./var-3.js"></script>
<eclipse-toggle sync></eclipse-toggle>
```

**Var 4 · Black hole**

```html
<script defer src="./var-4.js"></script>
<eclipse-toggle sync></eclipse-toggle>
```

**Var 5 · Star warp**

```html
<script defer src="./var-5.js"></script>
<eclipse-toggle sync></eclipse-toggle>
```

**Var 6 · Centered pull**

```html
<script defer src="./var-6.js"></script>
<eclipse-toggle sync></eclipse-toggle>
```

</details>

### Full scene

Add `scene` to any version for the surrounding sky. The switch fills its parent and keeps a 4∶3 frame by default.

```html
<eclipse-toggle scene sync></eclipse-toggle>
```

- **`sync`** sets `data-theme` on `<html>` and remembers the choice. Leave it off to control your own theme store.
- **`scene demo`** plays one round trip without changing the page theme. Use it without `sync`.
- **Keyboard and touch** work in every version. The switch respects reduced motion.

The browser draws the moon, sun and stars with Canvas and CSS. The animated WebPs above are documentation only. The switch runs offline with one JavaScript file.

[Theme integration, events and styling](./eclipse-toggle/README.md) &nbsp;·&nbsp; [Preview renderer](./eclipse-toggle/render-previews.mjs)
