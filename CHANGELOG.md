# Changelog

All notable changes to this project are documented here. This project adheres to [Semantic Versioning](https://semver.org/).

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
