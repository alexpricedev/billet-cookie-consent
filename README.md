# @alexpricedev/billet-cookie-consent

GDPR-friendly cookie consent banner. Vanilla DOM, zero dependencies, scoped CSS tokens. Framework-agnostic — designed to drop into Billet but works anywhere.

## For AI agents

- **Package**: `@alexpricedev/billet-cookie-consent`
- **Install**: `bun add @alexpricedev/billet-cookie-consent`
- **Peer deps**: none
- **Bundle side effects**: appends one `<div data-cc-root>` to `<body>` on `init()`; writes one cookie (default name `cc_consent`)
- **Server runtime**: any (`./server` export is a pure function over a Cookie header string)
- **Wiring**: 3 client steps + 1 optional server step — see [Wire up in 3 steps](#wire-up-in-3-steps)
- **Verify install**: `bun test` in the consumer should still pass; `document.querySelector('[data-cc-root]')` returns a node after init

## Install

```bash
bun add @alexpricedev/billet-cookie-consent
# or: npm install / pnpm add / yarn add
```

## Wire up in 3 steps

### 1. Import the CSS once

In your global stylesheet (e.g. `src/client/style.css`):

```css
@import "@alexpricedev/billet-cookie-consent/styles.css";
```

### 2. Initialize the banner on the client

Create or extend a file that runs on every page (e.g. `src/client/pages/_consent.ts` for Billet, or your existing client entry):

```ts
import { CookieConsent } from "@alexpricedev/billet-cookie-consent";

const consent = CookieConsent.init({
  categories: [
    { id: "necessary", label: "Strictly necessary", required: true,
      description: "Required for the site to function. Always on." },
    { id: "analytics", label: "Analytics",
      description: "Helps us understand how the site is used." },
    { id: "marketing", label: "Marketing",
      description: "Used to personalize ads and content." },
  ],
  policyUrl: "/privacy",
});

if (consent.has("analytics")) loadAnalytics();
document.addEventListener("cc:consent-granted", (e) => {
  if (e.detail.category === "analytics") loadAnalytics();
});

function loadAnalytics(): void {
  // Replace with your analytics loader. Idempotent: only run once.
}
```

Wire that file into your client entry. In Billet, register it in `src/client/main.ts`:

```ts
import "./pages/_consent";
```

### 3. (Optional) Server-side gating

To avoid sending analytics `<script>` tags to users who haven't opted in, read the cookie in your request handler and pass the consent state to your template.

```ts
import { parseConsent } from "@alexpricedev/billet-cookie-consent/server";

const consent = parseConsent(req.headers.get("cookie"));
// consent?.state.analytics === true | false
```

In a Billet view controller, thread it into the template:

```tsx
import { parseConsent } from "@alexpricedev/billet-cookie-consent/server";

export const home = {
  index(req: Request): Response {
    const consent = parseConsent(req.headers.get("cookie"));
    return render(<Home analytics={consent?.state.analytics === true} />);
  },
};
```

Then in `Layout` (or the page template):

```tsx
{props.analytics && <script src="https://plausible.io/js/script.js" defer />}
```

## Decision table

When wiring this up, you'll need to pick values. Sensible defaults are listed; change only when the listed condition applies.

| Option | Default | Change when |
|---|---|---|
| `cookieName` | `cc_consent` | Your app already uses this name for something else |
| `cookieMaxAgeDays` | `365` | Your jurisdiction requires a shorter re-prompt window |
| `cookieSameSite` | `Lax` | You serve this widget on a third-party origin (use `None` + `secure: true`) |
| `cookieSecure` | `true` on HTTPS, else `false` | You need to test on plain HTTP and want to force one or the other |
| `position` | `bottom` | Host UI has a fixed bottom bar — use `top`, `bottom-left`, or `bottom-right` |
| `policyUrl` | _none_ | You have a privacy policy page (recommended for GDPR compliance) |
| `categories` | _required, no default_ | Always supply. Minimum: `[{ id: "necessary", label: "Necessary", required: true }]` |
| `texts` | English defaults | You need a different language or wording |
| `autoShow` | `true` | You want to gate rendering on additional logic before showing the banner |

## Theming

All design tokens are CSS custom properties scoped to `[data-cc-root]`. To theme, override them on the same selector (or any ancestor):

```css
[data-cc-root] {
  --cc-bg:        var(--color-surface);
  --cc-fg:        var(--color-text);
  --cc-primary:   var(--color-primary);
  --cc-primary-fg:#ffffff;
  --cc-font:      var(--font-main);
  --cc-radius:    8px;
}
```

The package never reads from host token names (`--color-*` etc) — you opt in by mapping your tokens to ours. Nothing leaks out of `[data-cc-root]`.

Available tokens: `--cc-bg`, `--cc-fg`, `--cc-muted`, `--cc-primary`, `--cc-primary-fg`, `--cc-surface`, `--cc-border`, `--cc-radius`, `--cc-radius-sm`, `--cc-font`, `--cc-shadow`, `--cc-z`, `--cc-gap`, `--cc-pad`, `--cc-max-w`.

## API reference

### `CookieConsent.init(config): ConsentController`

Renders the banner if no valid cookie is present, otherwise stays silent. Throws if called twice — call `controller.destroy()` first if you need to re-init.

**Side effects**: appends `<div data-cc-root>` to `<body>`; reads `document.cookie`.

### `controller.has(category): boolean`

True iff the category is currently granted. Required categories are always `true` once a record exists.

### `controller.get(): ConsentMap`

Returns a copy of the current consent map: `{ [categoryId]: boolean }`.

### `controller.record(): ConsentRecord | null`

Returns the full stored record (`{ v, ts, cats }`) or `null` if the user hasn't decided yet.

### `controller.acceptAll()` / `controller.rejectAll()`

Persist all-on / all-off (required categories stay on). Dismisses banner and modal. Fires events.

### `controller.save(state: ConsentMap)`

Persist a specific consent map. Required categories are forced on. Fires events.

### `controller.show()`

Open the preferences modal. Use this for "Manage cookies" links in your footer.

### `controller.reset()`

Clear the cookie and re-show the banner. For testing or "withdraw consent" flows.

### `controller.destroy()`

Remove DOM, allow `init()` to be called again. Useful for HMR.

### `parseConsent(cookieHeaderOrJar, opts?)` (server)

```ts
import { parseConsent } from "@alexpricedev/billet-cookie-consent/server";

parseConsent(req.headers.get("cookie"));         // → { state, record } | null
parseConsent({ cc_consent: "..." });             // accepts pre-parsed jar
parseConsent(header, { cookieName: "custom" }); // override cookie name
```

Pure function. Returns `null` on missing/malformed/wrong-version cookie.

### `hasConsent(cookieHeaderOrJar, category, opts?)` (server)

Convenience boolean check: `hasConsent(req.headers.get("cookie"), "analytics")`.

## Events

Dispatched on `document` as `CustomEvent`:

| Event | Detail |
|---|---|
| `cc:consent-changed` | `{ state: ConsentMap, record: ConsentRecord }` — fires on every save |
| `cc:consent-granted` | `{ category: string }` — fires once per newly-granted category |
| `cc:consent-revoked` | `{ category: string }` — fires once per newly-revoked category |

```ts
document.addEventListener("cc:consent-granted", (e) => {
  if (e.detail.category === "analytics") loadAnalytics();
});
```

## Cookie format

The cookie value is URL-encoded JSON:

```json
{ "v": 1, "ts": 1736899200000, "cats": { "necessary": true, "analytics": false } }
```

- `v` is the schema version. Future versions invalidate older cookies (user is re-prompted).
- `ts` is the decision timestamp in unix ms.
- `cats` maps every configured category id to a boolean.

If the configured category set ever drifts from the stored set (you add a new category), the cookie is treated as stale and the banner re-prompts.

## Common pitfalls

- **Do not** set `HttpOnly` on the consent cookie. The client must read it to know whether to load gated scripts.
- **Do not** call `CookieConsent.init()` more than once per page — it throws. Use `controller.destroy()` first if you must.
- **Do not** assume `parseConsent` returning `null` means "no consent". It means "no decision yet" — treat it the same as all-off but consider whether to re-prompt.
- **The package never sets analytics cookies for you.** It only stores the user's choice. You are responsible for conditionally loading your own analytics/marketing scripts.
- **Required categories are forced on** at write time. If a user toggles `necessary` off in dev tools, the next save re-enables it.

## Verifying the install

After wiring up, run in your host project:

```bash
bun test            # your existing tests still pass
bun run check       # your existing lint/typecheck still passes
```

Then in the browser (or via a headless browser tool):

1. Hard-reload — banner appears.
2. Click "Reject all" — banner disappears; `document.cookie` contains `cc_consent=…`.
3. Reload — no banner.
4. Run `document.querySelector('[data-cc-root]')` — returns a node.
5. Open preferences via your footer link — modal appears, ESC closes it.

## Development

```bash
bun install
bun test            # 60+ tests, ~99% line coverage
bun run typecheck   # tsc --noEmit, strict mode
```

## License

MIT © Alex Price
