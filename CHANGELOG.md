# Changelog

All notable changes to this project are documented here. This project adheres to [Semantic Versioning](https://semver.org/).

## [0.3.0]

### Added

- `googleConsentMode` option: tells Google's tags (gtag.js, Google Tag Manager)
  what the visitor granted, in Consent Mode v2. You map each Google consent type
  to one of your categories:

  ```ts
  googleConsentMode: {
    types: {
      analytics_storage: "analytics",
      ad_storage: "marketing",
      ad_user_data: "marketing",
      ad_personalization: "marketing",
    },
  }
  ```

  - On `init()` the mapped types are pushed to `dataLayer` as `consent default`,
    denied unless their category is `required`, then as `consent update` when a
    saved choice exists. Categories pre-ticked with `default` send nothing until saved.
  - Every save (`acceptAll`, `rejectAll`, `save`, the banner) pushes a
    `consent update` **before** the `cc:*` events and `onChange`, so a listener
    that loads a Google tag finds consent already set. `reset()` pushes an update
    denying everything but `required` categories.
  - Commands are pushed as `Arguments` objects, which is what gtag.js reads; an
    array pushed by hand is silently ignored, the usual way this goes wrong.
  - Optional `waitForUpdate` (milliseconds, sent with the defaults only) and
    `dataLayerName` (default `dataLayer`).
  - A mapping to a category id that doesn't exist throws at `init()`.
- `googleConsentSignals(types, state)` export, the same mapping as a pure function.

Backward compatible: without `googleConsentMode` nothing touches `window` or the
data layer. Loading the tags themselves stays the consumer's job.

## [0.2.0]

### Added

- Per-category `default?: boolean` flag. When set on a **non-required** category, the
  preferences toggle renders **pre-ticked but still editable** on first visit, and the
  category counts as granted if the user saves without changing it.
  - `required` takes precedence over `default` (a `required` category is always on with a
    disabled toggle).
  - `default` only affects the first-visit / no-saved-record state (and `reset()`). A
    returning user's saved choice is never overridden.
  - "Reject all" ignores `default` and turns the category off.

Backward compatible: `default` is optional and falsy by default, so existing consumers
see no behavior change.

> **Compliance note:** Pre-ticked non-essential consent is generally invalid under
> GDPR/ePrivacy (CJEU, *Planet49*, C-673/17). Use `default: true` deliberately and only
> where you have a lawful basis.

## [0.1.3]

- Initial release: GDPR-friendly cookie consent banner.
