import type { Category, ConsentMap, Position, Texts } from "./types";

export const DEFAULT_TEXTS: Texts = {
  bannerTitle: "We use cookies",
  bannerBody:
    "We use cookies to make this site work and, with your permission, to measure usage. You can change your choice anytime.",
  acceptAll: "Accept all",
  rejectAll: "Reject all",
  preferences: "Preferences",
  savePreferences: "Save preferences",
  closeLabel: "Close",
  policyLinkLabel: "Privacy policy",
  preferencesTitle: "Cookie preferences",
};

export interface BannerHandlers {
  onAcceptAll: () => void;
  onRejectAll: () => void;
  onSavePreferences: (state: ConsentMap) => void;
  onOpenPreferences: () => void;
  onClosePreferences: () => void;
}

export interface BannerOptions {
  categories: Category[];
  texts: Texts;
  position: Position;
  policyUrl?: string;
  current: ConsentMap;
  handlers: BannerHandlers;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export class Banner {
  private root: HTMLDivElement;
  private bannerEl: HTMLElement | null = null;
  private modalEl: HTMLElement | null = null;
  private lastFocus: HTMLElement | null = null;
  private opts: BannerOptions;
  private keydownHandler: ((e: KeyboardEvent) => void) | null = null;

  constructor(opts: BannerOptions) {
    this.opts = opts;
    this.root = el("div");
    this.root.setAttribute("data-cc-root", "");
    this.root.setAttribute("data-cc-position", opts.position);
  }

  mount(): void {
    if (!this.root.isConnected && typeof document !== "undefined") {
      document.body.appendChild(this.root);
    }
  }

  unmount(): void {
    this.bannerEl?.remove();
    this.bannerEl = null;
    this.modalEl?.remove();
    this.modalEl = null;
    this.detachKeyHandler();
    if (this.root.isConnected) this.root.remove();
  }

  showBanner(): void {
    this.mount();
    this.bannerEl?.remove();
    const wrap = el("div", "cc-banner");
    wrap.setAttribute("role", "region");
    wrap.setAttribute("aria-label", this.opts.texts.bannerTitle);

    const title = el("h2", "cc-banner__title", this.opts.texts.bannerTitle);
    const body = el("p", "cc-banner__body", this.opts.texts.bannerBody);

    const actions = el("div", "cc-banner__actions");
    const reject = el("button", "cc-button cc-button--ghost", this.opts.texts.rejectAll);
    reject.type = "button";
    reject.addEventListener("click", () => this.opts.handlers.onRejectAll());

    const prefs = el("button", "cc-button cc-button--ghost", this.opts.texts.preferences);
    prefs.type = "button";
    prefs.addEventListener("click", () => this.opts.handlers.onOpenPreferences());

    const accept = el("button", "cc-button cc-button--primary", this.opts.texts.acceptAll);
    accept.type = "button";
    accept.addEventListener("click", () => this.opts.handlers.onAcceptAll());

    actions.append(reject, prefs, accept);
    wrap.append(title, body);
    if (this.opts.policyUrl) {
      const link = el("a", "cc-banner__link", this.opts.texts.policyLinkLabel);
      link.href = this.opts.policyUrl;
      link.rel = "noopener";
      wrap.append(link);
    }
    wrap.append(actions);

    this.bannerEl = wrap;
    this.root.appendChild(wrap);
  }

  hideBanner(): void {
    this.bannerEl?.remove();
    this.bannerEl = null;
  }

  showPreferences(current: ConsentMap): void {
    this.mount();
    this.modalEl?.remove();
    this.lastFocus = (document.activeElement as HTMLElement | null) ?? null;

    const overlay = el("div", "cc-overlay");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "cc-modal-title");

    const modal = el("div", "cc-modal");
    const header = el("div", "cc-modal__header");
    const title = el("h2", "cc-modal__title", this.opts.texts.preferencesTitle);
    title.id = "cc-modal-title";
    const close = el("button", "cc-modal__close");
    close.type = "button";
    close.setAttribute("aria-label", this.opts.texts.closeLabel);
    close.textContent = "×";
    close.addEventListener("click", () => this.opts.handlers.onClosePreferences());
    header.append(title, close);

    const list = el("div", "cc-modal__list");
    const inputs = new Map<string, HTMLInputElement>();

    for (const cat of this.opts.categories) {
      const row = el("label", "cc-row");
      const meta = el("div", "cc-row__meta");
      const name = el("div", "cc-row__name", cat.label);
      meta.appendChild(name);
      if (cat.description) {
        meta.appendChild(el("div", "cc-row__desc", cat.description));
      }
      const input = el("input", "cc-row__toggle");
      input.type = "checkbox";
      input.checked = cat.required === true ? true : current[cat.id] === true;
      input.disabled = cat.required === true;
      input.setAttribute("data-cc-cat", cat.id);
      inputs.set(cat.id, input);
      row.append(input, meta);
      list.appendChild(row);
    }

    const actions = el("div", "cc-modal__actions");
    const reject = el("button", "cc-button cc-button--ghost", this.opts.texts.rejectAll);
    reject.type = "button";
    reject.addEventListener("click", () => this.opts.handlers.onRejectAll());

    const accept = el("button", "cc-button cc-button--ghost", this.opts.texts.acceptAll);
    accept.type = "button";
    accept.addEventListener("click", () => this.opts.handlers.onAcceptAll());

    const save = el("button", "cc-button cc-button--primary", this.opts.texts.savePreferences);
    save.type = "button";
    save.addEventListener("click", () => {
      const next: ConsentMap = {};
      for (const [id, input] of inputs) next[id] = input.checked;
      this.opts.handlers.onSavePreferences(next);
    });

    actions.append(reject, accept, save);
    modal.append(header, list, actions);
    overlay.appendChild(modal);
    this.modalEl = overlay;
    this.root.appendChild(overlay);

    this.attachKeyHandler(overlay);
    queueMicrotask(() => {
      const first = modal.querySelector<HTMLElement>(
        'input:not([disabled]), button, [tabindex]:not([tabindex="-1"])',
      );
      first?.focus();
    });
  }

  hidePreferences(): void {
    this.detachKeyHandler();
    this.modalEl?.remove();
    this.modalEl = null;
    this.lastFocus?.focus();
    this.lastFocus = null;
  }

  private attachKeyHandler(overlay: HTMLElement): void {
    this.keydownHandler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        this.opts.handlers.onClosePreferences();
        return;
      }
      if (e.key !== "Tab") return;
      const focusables = overlay.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!first || !last) return;
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", this.keydownHandler);
  }

  private detachKeyHandler(): void {
    if (this.keydownHandler) {
      document.removeEventListener("keydown", this.keydownHandler);
      this.keydownHandler = null;
    }
  }
}
