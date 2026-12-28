# Reusable elements

Standalone web components for any site that can load JavaScript. Each component lives in its own folder and uses native browser APIs.

## Eclipse Toggle

Drag a cratered moon across the sun to switch between light and dark themes. Stars move towards the centre of the sun and their trails curve gently near its edge. Drag back to send them along the same paths in reverse.

Copy [eclipse-toggle.js](./eclipse-toggle/eclipse-toggle.js) into your site's `/ui/` directory and add the following markup.

```html
<script defer src="/ui/eclipse-toggle.js"></script>
<eclipse-toggle sync style="width: 112px"></eclipse-toggle>
```

With `sync`, the switch remembers the choice and sets `data-theme` on the root element. Use that attribute in your site's CSS.

```css
html { color-scheme: light }
html[data-theme="dark"] { color-scheme: dark }
body { background: Canvas; color: CanvasText }
```

Open [index.html](./eclipse-toggle/index.html) locally to try the full scene or [compact.html](./eclipse-toggle/compact.html) for the header version. The animation uses Canvas and CSS. All artwork is generated locally and runs offline.

See the [component guide](./eclipse-toggle/README.md) for existing theme stores, accessibility, styling, standalone examples and browser tests.
