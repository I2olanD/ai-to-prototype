# DOM Contract v1

The canonical attribute schema for prototype.js variant discovery.

## Container (required)

```html
<div data-aitp-variants>
  <!-- 2-9 variant children -->
</div>
```

| Attribute | Required | Type | Description |
|-----------|----------|------|-------------|
| `data-aitp-variants` | Yes | - | Marks a variant group container |

## Variant (required per child)

```html
<div data-aitp-variant="1" data-aitp-label="Minimal">
  <!-- fully self-contained HTML/CSS -->
</div>
```

| Attribute | Required | Type | Description |
|-----------|----------|------|-------------|
| `data-aitp-variant` | Yes | integer (1-based) | Variant index |
| `data-aitp-label` | Yes | string | Descriptive design-direction name shown in prototype |
| `data-aitp-description` | No | string | Longer description (tooltip) |

## Jigs (optional, per variant)

```html
<div data-aitp-variant="1" data-aitp-label="Rise In" data-aitp-jigs="--v1-dur --v1-ease --v1-accent --v1-gap">
  <style>
    [data-aitp-variant="1"] { --v1-dur: 480ms; --v1-ease: cubic-bezier(0.2, 0.8, 0.2, 1); --v1-accent: #4f46e5; --v1-gap: 16px; }
    .v1-card { animation: v1-rise var(--v1-dur) var(--v1-ease) both; border-color: var(--v1-accent); }
  </style>
  ...
</div>
```

| Attribute | Required | Type | Description |
|-----------|----------|------|-------------|
| `data-aitp-jigs` | No | custom-property names, separated by spaces or commas | Exposes these CSS custom properties as live controls in the toolbar's **Jigs** panel |

- Names must match `--[A-Za-z0-9_-]+`; anything else is ignored.
- Declare each property **on the variant element or an ancestor**. The runtime writes adjusted values as inline custom properties on the variant element, and a declaration on a descendant would override them.
- The control is picked from the property's current value: a slider for `ms`/`s` times, `px`/`rem`/`em`/`%` lengths, and unitless numbers; a color picker for opaque hex/`rgb()` colors; presets plus free text for easings; free text for anything else.

## Configuration (optional, on container)

| Attribute | Default | Values | Description |
|-----------|---------|--------|-------------|
| `data-aitp-transition` | `"crossfade"` | `crossfade`, `slide`, `none` | Transition style |
| `data-aitp-theme` | `"auto"` | `light`, `dark`, `auto` | Picker toolbar theme |
| `data-aitp-branding` | `"true"` | `true`, `false` | Show ai-to-prototype branding |
| `data-aitp-position` | `"bottom-center"` | `bottom-center`, `bottom-left`, `bottom-right`, `top-center` | Toolbar position |

## Runtime (managed by prototype.js)

| Attribute | Description |
|-----------|-------------|
| `data-aitp-active` | Set on the currently visible variant |
| `data-aitp-dock` | Set on the fixed toolbar dock appended to `<body>` (one per toolbar position) |

## Runtime behavior

- **Initial variant.** `?aitp=<n>` in the page URL opens the variant whose `data-aitp-variant` is `n`, in every group that has one. Otherwise the variant last selected in this browser session is restored, matched by `data-aitp-label` and stored in `sessionStorage` per page path and group. Otherwise variant 1 is shown.
- **Group identity.** A non-empty `data-aitp-variants="<id>"` value names the group for persistence. Without it, the group's position among the page's containers is used. Give groups explicit ids when a page has several and their order may change.
- **Multiple groups.** Toolbars that share a `data-aitp-position` stack in one dock instead of overlapping.
- **Late and re-rendered markup.** Containers are picked up whenever they appear, including inside larger inserted subtrees. A container whose variant children are replaced (HMR, re-render) is re-initialised on its restored selection. Toolbars of removed containers are removed.
- **Screenshots.** `?aitp-toolbar=off` applies the selection (and any tuned jig values) without mounting toolbars, so automated screenshots show the variant unobstructed.
- **Jigs.** The **Jigs** toolbar button appears only while the active variant declares `data-aitp-jigs`. Adjusted values persist for the session per variant label. **Reset** restores the authored values. **Copy** yields `--name: value;` declarations. **Replay** restarts the variant's CSS animations, and the speed control (1×, 0.5×, 0.25×) also slows hover and click transitions inside the variant.
- **Transitions.** `crossfade` fades, `slide` fades and shifts 16px in the direction of travel, and `none` swaps instantly. Both animated transitions fall back to an instant swap under `prefers-reduced-motion: reduce`.

## Script Tag

The `prototype.min.js` script ships with the `prototype` skill at `scripts/prototype.min.js`. Copy it into the project's static directory as `aitp-prototype.min.js` and load it from the page's own origin.

```html
<script src="/aitp-prototype.min.js"></script>
```

Always placed AFTER all variant containers.

## Complete Example

> This example shows the variant DOM structure only. The enclosing HTML page (DOCTYPE, head, body) is defined by the `/prototype` skill.

```html
<div data-aitp-variants>
  <div data-aitp-variant="1" data-aitp-label="Minimal">
    <style>.v1 { padding: 80px; text-align: center; }</style>
    <section class="v1">...</section>
  </div>
  <div data-aitp-variant="2" data-aitp-label="Card Grid">
    <style>.v2 { display: grid; gap: 24px; }</style>
    <section class="v2">...</section>
  </div>
  <div data-aitp-variant="3" data-aitp-label="Split Layout">
    <style>.v3 { display: grid; grid-template-columns: 1fr 1fr; }</style>
    <section class="v3">...</section>
  </div>
  <div data-aitp-variant="4" data-aitp-label="Glassmorphism">
    <style>.v4 { backdrop-filter: blur(20px); }</style>
    <section class="v4">...</section>
  </div>
</div>
<script src="/aitp-prototype.min.js"></script>
```

## Rules

1. Each variant MUST be fully self-contained: its styling must not depend on, or leak into, another variant. With plain CSS, put it inline or in a scoped `<style>` tag within the variant div. With utility classes (Tailwind), CSS modules, or framework-scoped styles (Vue `scoped`, Svelte, Astro), the framework-native approach already satisfies this rule.
2. Class names a variant introduces in a `<style>` tag MUST be prefixed per variant (e.g., `.v1-`, `.v2-`) to avoid conflicts. Utility classes and module-scoped class names are exempt.
3. Labels MUST be descriptive design-direction names (e.g., "Minimal", "Card Grid"), not ordinal labels
4. The prototype.min.js script tag MUST be the last element, after all variants
5. Multiple `data-aitp-variants` containers on one page work independently
6. Variant content MUST be presentational HTML and scoped CSS only — no `<script>` tags, `<iframe>`, `<object>`, `<embed>`, or inline event handlers (`onclick`, `onerror`, etc.)
7. `data-aitp-label`, `data-aitp-description`, and `data-aitp-jigs` MUST be static, developer-authored strings — never populated from untrusted input or runtime variables
