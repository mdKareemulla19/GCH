/*!
 * Golden Cake House — Interactive Site Controller
 * Handles theme switching, navigation & smooth scroll, persistent cart,
 * menu filtering/search, carousels, WhatsApp checkout & quote inquiries.
 * Designed to run cleanly over both HTTP and file:// URLs.
 */
(function () {
  "use strict";

  const WHATSAPP_NUMBER = "919177729579";
  const STORAGE_KEY = "gch_site_state_v1";
  const WIN_NAME_PREFIX = "GCH_STATE:";
  const TOAST_DURATION_MS = 3200;

  /* ------------------------------------------------------------------------
   * 1. Persistent Store (localStorage + window.name sync for file:// safety)
   * --------------------------------------------------------------------- */
  const Store = {
    _memory: null,

    _readLocal() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" ? parsed : null;
      } catch (_) {
        return null;
      }
    },

    _readWindowName() {
      try {
        if (typeof window.name !== "string" || !window.name.startsWith(WIN_NAME_PREFIX)) {
          return null;
        }
        const parsed = JSON.parse(window.name.slice(WIN_NAME_PREFIX.length));
        return parsed && typeof parsed === "object" ? parsed : null;
      } catch (_) {
        return null;
      }
    },

    read() {
      const local = this._readLocal();
      const win = this._readWindowName();
      let best = this._memory || { theme: "dark", cart: [], updatedAt: 0 };

      if (local && (local.updatedAt || 0) >= (best.updatedAt || 0)) {
        best = local;
      }
      if (win && (win.updatedAt || 0) > (best.updatedAt || 0)) {
        best = win;
      }

      const state = {
        theme: best.theme === "light" ? "light" : "dark",
        cart: Array.isArray(best.cart) ? best.cart : [],
        updatedAt: Number(best.updatedAt) || 0,
      };
      this._memory = state;
      return state;
    },

    write(partial) {
      const prev = this.read();
      const next = {
        theme: partial.theme !== undefined ? partial.theme : prev.theme,
        cart: partial.cart !== undefined ? partial.cart : prev.cart,
        updatedAt: Date.now(),
      };
      this._memory = next;
      const serialized = JSON.stringify(next);
      try {
        window.localStorage.setItem(STORAGE_KEY, serialized);
      } catch (_) {
        // Ignore storage quota / strict file:// restrictions
      }
      try {
        window.name = WIN_NAME_PREFIX + serialized;
      } catch (_) {
        // Ignore
      }
      return next;
    },
  };

  /* ------------------------------------------------------------------------
   * 2. Helpers & SVG Icons
   * --------------------------------------------------------------------- */
  const qs = (sel, root = document) => root.querySelector(sel);
  const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function makeThumb(imgEl) {
    if (!imgEl || !imgEl.src) return "";
    try {
      if (imgEl.complete && imgEl.naturalWidth > 0) {
        const size = 96;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        const vw = imgEl.naturalWidth;
        const vh = imgEl.naturalHeight;
        const side = Math.min(vw, vh);
        const sx = (vw - side) / 2;
        const sy = (vh - side) / 2;
        ctx.drawImage(imgEl, sx, sy, side, side, 0, 0, size, size);
        return canvas.toDataURL("image/jpeg", 0.78);
      }
    } catch (_) {
      // Fallback if image cannot be drawn
    }
    return imgEl.src.length < 40000 ? imgEl.src : "";
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatINR(amount) {
    return "₹" + Number(amount || 0).toLocaleString("en-IN");
  }

  function buildWhatsAppUrl(message) {
    return "https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent(message);
  }

  function openWhatsApp(message) {
    const url = buildWhatsAppUrl(message);
    let opened = false;
    try {
      const win = window.open(url, "_blank", "noopener,noreferrer");
      opened = Boolean(win);
    } catch (_) {
      opened = false;
    }
    return { url, opened };
  }

  const ICONS = {
    sun: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-sun h-3.5 w-3.5 text-black" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2"></path><path d="M12 20v2"></path><path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path><path d="M2 12h2"></path><path d="M20 12h2"></path><path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path></svg>',
    moon: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-moon h-3.5 w-3.5 text-black" aria-hidden="true"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"></path></svg>',
    plus: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-plus h-3.5 w-3.5" aria-hidden="true"><path d="M5 12h14"></path><path d="M12 5v14"></path></svg>',
    trash: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4" aria-hidden="true"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path></svg>',
    bag: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-shopping-bag h-8 w-8" aria-hidden="true"><path d="M16 10a4 4 0 0 1-8 0"></path><path d="M3.103 6.034h17.794"></path><path d="M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z"></path></svg>',
    whatsapp: '<svg viewBox="0 0 32 32" class="h-4 w-4" fill="currentColor" aria-hidden="true"><path d="M19.11 17.21c-.3-.15-1.77-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51-.17-.01-.37-.01-.57-.01s-.52.07-.79.37c-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.62.71.23 1.35.2 1.86.12.57-.08 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.13-.27-.2-.57-.35z"></path><path d="M26.81 5.19A14.86 14.86 0 0 0 16.02 0C7.78 0 1.08 6.69 1.08 14.93c0 2.63.69 5.2 2.01 7.46L0 32l9.81-3.05a14.92 14.92 0 0 0 6.21 1.34h.01c8.24 0 14.94-6.69 14.94-14.93 0-3.99-1.55-7.74-4.36-10.55zm-10.79 22.97h-.01a12.4 12.4 0 0 1-5.62-1.43l-.4-.24-5.83 1.81 1.85-5.68-.26-.41a12.36 12.36 0 0 1-1.9-6.59c0-6.85 5.58-12.42 12.43-12.42 3.32 0 6.44 1.29 8.79 3.64a12.34 12.34 0 0 1 3.64 8.79c0 6.85-5.57 12.43-12.69 12.43z"></path></svg>',
    close: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-5 w-5" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>',
  };

  /* ------------------------------------------------------------------------
   * 3. Toast Notification Manager
   * --------------------------------------------------------------------- */
  const Toast = {
    _container: null,

    _ensureContainer() {
      if (this._container) return this._container;
      const el = document.createElement("div");
      el.className = "gch-toast-stack";
      el.setAttribute("aria-live", "polite");
      el.setAttribute("role", "status");
      document.body.appendChild(el);
      this._container = el;
      return el;
    },

    show(message, options = {}) {
      const stack = this._ensureContainer();
      const toast = document.createElement("div");
      toast.className = "gch-toast";
      if (options.type) toast.setAttribute("data-type", options.type);

      const textSpan = document.createElement("span");
      textSpan.textContent = message;
      toast.appendChild(textSpan);

      if (options.actionLabel && typeof options.onAction === "function") {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "gch-toast-action";
        btn.textContent = options.actionLabel;
        btn.addEventListener("click", () => {
          options.onAction();
          toast.remove();
        });
        toast.appendChild(btn);
      }

      stack.appendChild(toast);
      window.setTimeout(() => {
        toast.style.opacity = "0";
        toast.style.transform = "translateY(8px)";
        toast.style.transition = "opacity 0.2s ease, transform 0.2s ease";
        window.setTimeout(() => toast.remove(), 220);
      }, options.duration || TOAST_DURATION_MS);
    },
  };

  /* ------------------------------------------------------------------------
   * 4. Theme Controller (Dark / Day Light Mode)
   * --------------------------------------------------------------------- */
  const Theme = {
    apply(theme) {
      const isLight = theme === "light";
      const html = document.documentElement;
      html.classList.toggle("light", isLight);
      html.classList.toggle("dark", !isLight);

      const btn = qs("[data-gch-theme-toggle]") || qs('button[aria-label*="mode"]');
      if (btn) {
        btn.setAttribute("aria-label", isLight ? "Switch to dark mode" : "Switch to light mode");
        btn.setAttribute("title", isLight ? "Dark mode" : "Light mode");

        const knob = qs("span.rounded-full", btn);
        if (knob) {
          knob.classList.toggle("left-1", !isLight);
          knob.classList.toggle("left-8", isLight);
          knob.innerHTML = isLight ? ICONS.sun : ICONS.moon;
        }

        const sunTrack = qs("svg.lucide-sun.absolute", btn);
        const moonTrack = qs("svg.lucide-moon.absolute", btn);
        if (sunTrack) {
          sunTrack.classList.toggle("opacity-40", !isLight);
          sunTrack.classList.toggle("text-primary", !isLight);
          sunTrack.classList.toggle("opacity-0", isLight);
        }
        if (moonTrack) {
          moonTrack.classList.toggle("opacity-40", isLight);
          moonTrack.classList.toggle("text-primary", isLight);
          moonTrack.classList.toggle("opacity-0", !isLight);
        }
      }

      const mobileThemeBtn = qs("[data-gch-mobile-theme]");
      if (mobileThemeBtn) {
        mobileThemeBtn.textContent = isLight ? "Switch to Dark Mode" : "Switch to Day Mode";
      }
    },

    toggle() {
      const current = Store.read().theme;
      const next = current === "light" ? "dark" : "light";
      Store.write({ theme: next });
      this.apply(next);
    },

    init() {
      this.apply(Store.read().theme);
      const btn = qs("[data-gch-theme-toggle]") || qs('button[aria-label*="mode"]');
      if (btn) {
        btn.addEventListener("click", () => this.toggle());
      }
    },
  };

  /* ------------------------------------------------------------------------
   * 5. Cart Controller & Off-Canvas Drawer
   * --------------------------------------------------------------------- */
  const Cart = {
    _drawer: null,
    _backdrop: null,
    _lastFocused: null,

    getItems() {
      return Store.read().cart;
    },

    getTotalQty() {
      return this.getItems().reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
    },

    getSubtotal() {
      return this.getItems().reduce(
        (sum, item) => sum + (Number(item.price) || 0) * (Number(item.qty) || 0),
        0
      );
    },

    getQty(id) {
      const found = this.getItems().find((i) => i.id === id);
      return found ? Number(found.qty) || 0 : 0;
    },

    addItem(item) {
      const items = [...this.getItems()];
      const idx = items.findIndex((i) => i.id === item.id);
      if (idx >= 0) {
        items[idx] = { ...items[idx], qty: (Number(items[idx].qty) || 0) + 1 };
      } else {
        items.push({
          id: item.id,
          name: item.name,
          price: Number(item.price) || 0,
          image: item.image || "",
          category: item.category || "",
          qty: 1,
        });
      }
      Store.write({ cart: items });
      this.syncUI();
      Toast.show(`Added ${item.name} to cart`, {
        actionLabel: "View Cart",
        onAction: () => this.openDrawer(),
      });
    },

    setQty(id, qty) {
      let items = [...this.getItems()];
      if (qty <= 0) {
        items = items.filter((i) => i.id !== id);
      } else {
        items = items.map((i) => (i.id === id ? { ...i, qty } : i));
      }
      Store.write({ cart: items });
      this.syncUI();
    },

    clear() {
      Store.write({ cart: [] });
      this.syncUI();
    },

    buildWhatsAppOrderMessage(details) {
      const items = this.getItems();
      const lines = ["*New Order — Golden Cake House*"];
      if (items.length > 0) {
        lines.push("", "*Items:*");
        items.forEach((item, idx) => {
          lines.push(
            `${idx + 1}. ${item.name} × ${item.qty} = ${formatINR(item.price * item.qty)}`
          );
        });
        lines.push("", `*Subtotal:* ${formatINR(this.getSubtotal())}`);
      }
      if (details) {
        lines.push("", "*Delivery / Contact Details:*");
        if (details.name) lines.push(`Name: ${details.name}`);
        if (details.phone) lines.push(`Phone: ${details.phone}`);
        if (details.address) lines.push(`Address: ${details.address}`);
        if (details.date) lines.push(`Delivery Date: ${details.date}`);
        if (details.instructions) lines.push(`Notes: ${details.instructions}`);
      }
      lines.push("", "Please confirm availability and total. Thank you!");
      return lines.join("\n");
    },

    openDrawer() {
      if (!this._drawer) return;
      if (typeof Navigation !== "undefined" && Navigation.closeMobileDrawer) {
        Navigation.closeMobileDrawer();
      }
      this._lastFocused = document.activeElement;
      this._drawer.classList.add("is-open");
      this._drawer.classList.remove("translate-x-full");
      this._drawer.setAttribute("aria-hidden", "false");
      this._drawer.removeAttribute("inert");
      if (this._backdrop) {
        this._backdrop.classList.add("is-open");
      }
      document.body.style.overflow = "hidden";
      const closeBtn = qs('button[aria-label="Close cart"]', this._drawer);
      if (closeBtn) closeBtn.focus();
    },

    closeDrawer() {
      if (!this._drawer) return;
      this._drawer.classList.remove("is-open");
      this._drawer.classList.add("translate-x-full");
      this._drawer.setAttribute("aria-hidden", "true");
      this._drawer.setAttribute("inert", "");
      if (this._backdrop) {
        this._backdrop.classList.remove("is-open");
      }
      document.body.style.overflow = "";
      if (this._lastFocused && typeof this._lastFocused.focus === "function") {
        this._lastFocused.focus();
      }
    },

    _renderHeaderBadge() {
      const total = this.getTotalQty();
      const cartBtn = qs('header button[aria-label*="Cart"]');
      if (!cartBtn) return;

      cartBtn.setAttribute(
        "aria-label",
        `Cart with ${total} ${total === 1 ? "item" : "items"}`
      );
      let badge = qs("[data-cart-badge]", cartBtn);
      if (!badge) {
        badge = document.createElement("span");
        badge.className = "gch-cart-badge";
        badge.setAttribute("data-cart-badge", "true");
        cartBtn.appendChild(badge);
      }
      if (total > 0) {
        badge.textContent = String(total);
        badge.hidden = false;
      } else {
        badge.textContent = "0";
        badge.hidden = true;
      }
    },

    _renderDrawer() {
      if (!this._drawer) return;
      const items = this.getItems();
      const totalQty = this.getTotalQty();
      const subtotal = this.getSubtotal();

      const countHeading = qs("h3", this._drawer);
      if (countHeading) {
        countHeading.textContent = `${totalQty} ${totalQty === 1 ? "Item" : "Items"}`;
      }

      const body = qs("[data-gch-cart-body]", this._drawer) || this._drawer.children[1];
      if (!body) return;

      let footer = qs("[data-gch-cart-footer]", this._drawer);

      if (items.length === 0) {
        const isMenuPage = /menu\.html$/i.test(window.location.pathname);
        body.innerHTML = `
          <div class="h-full flex flex-col items-center justify-center text-center py-16">
            <div class="h-20 w-20 rounded-full glass grid place-items-center text-primary mb-5">${ICONS.bag}</div>
            <h4 class="font-serif text-xl">Your cart is empty</h4>
            <p class="text-foreground/60 text-sm mt-2 max-w-xs">Add something sweet (or savory) from our menu to begin your order.</p>
            <a href="menu.html" data-gch-browse-menu class="mt-6 inline-flex items-center px-6 py-3 rounded-full bg-gradient-gold text-black text-xs font-semibold uppercase tracking-widest shadow-gold">Browse Menu</a>
          </div>
        `;
        if (isMenuPage) {
          const browseLink = qs("[data-gch-browse-menu]", body);
          if (browseLink) {
            browseLink.addEventListener("click", (e) => {
              e.preventDefault();
              this.closeDrawer();
            });
          }
        }
        if (footer) footer.remove();
        return;
      }

      body.innerHTML = items
        .map(
          (item) => `
          <div class="flex items-center gap-3.5 p-3.5 rounded-2xl glass border border-border/50" data-cart-row="${escapeHtml(item.id)}">
            ${
              item.image
                ? `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" class="h-16 w-16 rounded-xl object-cover shrink-0">`
                : `<div class="h-16 w-16 rounded-xl bg-primary/10 grid place-items-center text-primary shrink-0">${ICONS.bag}</div>`
            }
            <div class="flex-1 min-w-0">
              <div class="font-serif text-sm text-foreground truncate">${escapeHtml(item.name)}</div>
              <div class="text-xs text-primary mt-0.5">${formatINR(item.price)} each</div>
              <div class="flex items-center gap-2 mt-2">
                <button type="button" data-cart-dec="${escapeHtml(item.id)}" aria-label="Decrease quantity of ${escapeHtml(item.name)}" class="h-7 w-7 rounded-full glass grid place-items-center text-xs font-bold hover:border-primary transition">−</button>
                <span class="text-xs font-semibold tabular-nums min-w-[20px] text-center">${item.qty}</span>
                <button type="button" data-cart-inc="${escapeHtml(item.id)}" aria-label="Increase quantity of ${escapeHtml(item.name)}" class="h-7 w-7 rounded-full glass grid place-items-center text-xs font-bold hover:border-primary transition">+</button>
              </div>
            </div>
            <div class="flex flex-col items-end justify-between self-stretch">
              <button type="button" data-cart-remove="${escapeHtml(item.id)}" aria-label="Remove ${escapeHtml(item.name)}" class="text-foreground/40 hover:text-destructive transition p-1">${ICONS.trash}</button>
              <div class="font-serif text-sm text-gradient-gold">${formatINR(item.price * item.qty)}</div>
            </div>
          </div>
        `
        )
        .join("");

      if (!footer) {
        footer = document.createElement("div");
        footer.setAttribute("data-gch-cart-footer", "true");
        footer.className = "p-5 border-t border-border/40 space-y-3 bg-background/60 backdrop-blur-xl";
        this._drawer.appendChild(footer);
      }

      footer.innerHTML = `
        <div class="flex items-center justify-between">
          <span class="text-xs uppercase tracking-[0.2em] text-foreground/60">Subtotal</span>
          <span class="font-serif text-2xl text-gradient-gold">${formatINR(subtotal)}</span>
        </div>
        <div class="grid grid-cols-[auto_1fr] gap-2.5">
          <button type="button" data-cart-clear class="px-4 py-3 rounded-full glass text-xs uppercase tracking-widest text-foreground/75 hover:text-destructive transition">Clear</button>
          <a href="order.html" class="inline-flex items-center justify-center px-5 py-3 rounded-full bg-gradient-gold text-black text-xs font-semibold uppercase tracking-widest shadow-gold hover:scale-[1.02] transition">Order Now →</a>
        </div>
        <button type="button" data-cart-wa class="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#25D366] text-white text-xs font-semibold uppercase tracking-widest shadow-lg hover:scale-[1.01] transition">
          ${ICONS.whatsapp} Quick Checkout on WhatsApp
        </button>
      `;
    },

    _renderCardButtons() {
      qsa("[data-gch-item]").forEach((card) => {
        const id = card.getAttribute("data-item-id");
        const slot = qs("[data-gch-action-slot]", card);
        if (!id || !slot) return;
        const qty = this.getQty(id);

        if (qty <= 0) {
          slot.innerHTML = `
            <button type="button" data-gch-add class="shrink-0 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-gradient-gold text-black text-[11px] font-semibold uppercase tracking-widest shadow-gold hover:scale-105 transition-transform">
              ${ICONS.plus} Add
            </button>
          `;
        } else {
          slot.innerHTML = `
            <div class="gch-qty-stepper" role="group" aria-label="Quantity for ${escapeHtml(card.getAttribute("data-item-name") || "item")}">
              <button type="button" class="gch-qty-btn" data-gch-card-dec aria-label="Decrease quantity">−</button>
              <span class="gch-qty-value">${qty}</span>
              <button type="button" class="gch-qty-btn" data-gch-card-inc aria-label="Increase quantity">+</button>
            </div>
          `;
        }
      });
    },

    _renderOrderPage() {
      const container = qs("#gch-order-cart");
      if (!container) return;
      const items = this.getItems();
      const subtotal = this.getSubtotal();

      if (items.length === 0) {
        container.innerHTML = `
          <h2 class="font-serif text-2xl">Your Cart</h2>
          <div class="text-center py-12">
            <div class="mx-auto h-16 w-16 rounded-full glass grid place-items-center text-primary mb-4">${ICONS.bag}</div>
            <p class="font-serif text-xl">Your cart is empty</p>
            <p class="text-xs text-foreground/60 mt-2 max-w-xs mx-auto">Add items from our menu, or describe a custom cake in Delivery Details to enquire directly on WhatsApp.</p>
            <a href="menu.html" class="inline-flex mt-5 px-6 py-3 rounded-full bg-gradient-gold text-black text-xs font-semibold uppercase tracking-widest shadow-gold">Browse Menu</a>
          </div>
        `;
        return;
      }

      container.innerHTML = `
        <div class="flex items-center justify-between gap-4">
          <h2 class="font-serif text-2xl">Your Cart (${this.getTotalQty()})</h2>
          <button type="button" data-cart-clear class="text-xs uppercase tracking-[0.2em] text-foreground/60 hover:text-destructive transition">Clear Cart</button>
        </div>
        <div class="space-y-3">
          ${items
            .map(
              (item) => `
              <div class="flex items-center gap-3.5 p-3.5 rounded-2xl bg-background/50 border border-border/50">
                ${
                  item.image
                    ? `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" class="h-16 w-16 rounded-xl object-cover shrink-0">`
                    : `<div class="h-16 w-16 rounded-xl bg-primary/10 grid place-items-center text-primary shrink-0">${ICONS.bag}</div>`
                }
                <div class="flex-1 min-w-0">
                  <div class="font-serif text-base text-foreground truncate">${escapeHtml(item.name)}</div>
                  <div class="text-xs text-foreground/60 mt-0.5">${formatINR(item.price)} each</div>
                  <div class="flex items-center gap-2 mt-2">
                    <button type="button" data-cart-dec="${escapeHtml(item.id)}" aria-label="Decrease quantity" class="h-7 w-7 rounded-full glass grid place-items-center text-xs font-bold hover:border-primary transition">−</button>
                    <span class="text-xs font-semibold tabular-nums min-w-[20px] text-center">${item.qty}</span>
                    <button type="button" data-cart-inc="${escapeHtml(item.id)}" aria-label="Increase quantity" class="h-7 w-7 rounded-full glass grid place-items-center text-xs font-bold hover:border-primary transition">+</button>
                  </div>
                </div>
                <div class="flex flex-col items-end justify-between self-stretch">
                  <button type="button" data-cart-remove="${escapeHtml(item.id)}" aria-label="Remove item" class="text-foreground/40 hover:text-destructive transition p-1">${ICONS.trash}</button>
                  <div class="font-serif text-base text-gradient-gold">${formatINR(item.price * item.qty)}</div>
                </div>
              </div>
            `
            )
            .join("")}
        </div>
        <div class="pt-4 border-t border-border/40 space-y-2">
          <div class="flex items-center justify-between text-sm text-foreground/70">
            <span>Items Subtotal</span>
            <span class="font-serif text-xl text-gradient-gold">${formatINR(subtotal)}</span>
          </div>
          <p class="text-xs text-foreground/55">Delivery fee (if applicable) will be confirmed with our bakery team on WhatsApp.</p>
          <a href="menu.html" class="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.2em] text-primary hover:underline pt-1">+ Add more items</a>
        </div>
      `;
    },

    syncUI() {
      this._renderHeaderBadge();
      this._renderDrawer();
      this._renderCardButtons();
      this._renderOrderPage();
    },

    _readCardData(card) {
      const img = qs("img", card);
      return {
        id: card.getAttribute("data-item-id"),
        name: card.getAttribute("data-item-name") || "Bakery Item",
        price: Number(card.getAttribute("data-item-price")) || 0,
        category: card.getAttribute("data-item-category") || "",
        image: makeThumb(img),
      };
    },

    init() {
      this._drawer = qs("aside[data-gch-cart-drawer]") || qs("aside");
      if (this._drawer) {
        this._drawer.setAttribute("data-gch-cart-drawer", "true");
        this._drawer.setAttribute("inert", "");
        this._backdrop = this._drawer.previousElementSibling;
        if (this._backdrop) {
          this._backdrop.classList.add("gch-cart-backdrop");
          this._backdrop.addEventListener("click", () => this.closeDrawer());
        }
        const closeBtn = qs('button[aria-label="Close cart"]', this._drawer);
        if (closeBtn) {
          closeBtn.addEventListener("click", () => this.closeDrawer());
        }
      }

      const cartBtn = qs('header button[aria-label*="Cart"]');
      if (cartBtn) {
        cartBtn.addEventListener("click", () => this.openDrawer());
      }

      // Global delegated events for cart & menu card actions
      document.addEventListener("click", (e) => {
        const addBtn = e.target.closest("[data-gch-add]");
        if (addBtn) {
          const card = addBtn.closest("[data-gch-item]");
          if (card) this.addItem(this._readCardData(card));
          return;
        }

        const cardInc = e.target.closest("[data-gch-card-inc]");
        if (cardInc) {
          const card = cardInc.closest("[data-gch-item]");
          if (card) {
            const data = this._readCardData(card);
            this.setQty(data.id, this.getQty(data.id) + 1);
          }
          return;
        }

        const cardDec = e.target.closest("[data-gch-card-dec]");
        if (cardDec) {
          const card = cardDec.closest("[data-gch-item]");
          if (card) {
            const data = this._readCardData(card);
            this.setQty(data.id, this.getQty(data.id) - 1);
          }
          return;
        }

        const decBtn = e.target.closest("[data-cart-dec]");
        if (decBtn) {
          const id = decBtn.getAttribute("data-cart-dec");
          this.setQty(id, this.getQty(id) - 1);
          return;
        }

        const incBtn = e.target.closest("[data-cart-inc]");
        if (incBtn) {
          const id = incBtn.getAttribute("data-cart-inc");
          this.setQty(id, this.getQty(id) + 1);
          return;
        }

        const removeBtn = e.target.closest("[data-cart-remove]");
        if (removeBtn) {
          const id = removeBtn.getAttribute("data-cart-remove");
          this.setQty(id, 0);
          return;
        }

        if (e.target.closest("[data-cart-clear]")) {
          this.clear();
          Toast.show("Cart cleared");
          return;
        }

        if (e.target.closest("[data-cart-wa]")) {
          const { url, opened } = openWhatsApp(this.buildWhatsAppOrderMessage());
          if (!opened) {
            window.open(url, "_blank");
          }
          return;
        }

        const variantBtn = e.target.closest("[data-gch-variant]");
        if (variantBtn) {
          const card = variantBtn.closest("[data-gch-item]");
          if (!card) return;
          const group = variantBtn.closest(".gch-variant-group");
          qsa("[data-gch-variant]", group).forEach((b) => b.classList.remove("is-active"));
          variantBtn.classList.add("is-active");

          const newId = variantBtn.getAttribute("data-variant-id");
          const newName = variantBtn.getAttribute("data-variant-name");
          const newPrice = variantBtn.getAttribute("data-variant-price");
          card.setAttribute("data-item-id", newId);
          card.setAttribute("data-item-name", newName);
          card.setAttribute("data-item-price", newPrice);

          const priceEl = qs("[data-gch-price-display]", card);
          if (priceEl) {
            priceEl.textContent = formatINR(newPrice);
          }

          const waLink = qs('a[href*="wa.me"]', card);
          if (waLink) {
            waLink.href = buildWhatsAppUrl(
              `Hi Golden Cake House! I'd like to order: ${newName} (${formatINR(newPrice)})`
            );
          }
          this._renderCardButtons();
        }
      });

      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && this._drawer && this._drawer.classList.contains("is-open")) {
          this.closeDrawer();
        }
      });

      this.syncUI();
    },
  };

  /* ------------------------------------------------------------------------
   * 6. Navigation, Scroll Header, Active Spy & Mobile Drawer
   * --------------------------------------------------------------------- */
  const Navigation = {
    _mobileDrawer: null,
    _mobileBackdrop: null,
    closeMobileDrawer: null,

    isIndexPage() {
      const path = window.location.pathname;
      return path === "/" || /\/index\.html?$/i.test(path) || path.endsWith("/");
    },

    updateHeaderScroll() {
      const header = qs("header");
      if (!header) return;
      const scrolled = window.scrollY > 24;
      header.classList.toggle("glass", scrolled);
      header.classList.toggle("py-3", scrolled);
      header.classList.toggle("bg-transparent", !scrolled);
      header.classList.toggle("py-5", !scrolled);
    },

    scrollToSection(targetId) {
      const el = document.getElementById(targetId);
      if (!el) return false;
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, "", "#" + targetId);
      }
      return true;
    },

    updateActiveNav() {
      const links = qsa("header nav a");
      if (links.length === 0) return;

      if (/\/menu(?:\.html)?$/i.test(window.location.pathname)) {
        links.forEach((a) => {
          const isMenu = /menu\.html/i.test(a.getAttribute("href") || "");
          a.classList.toggle("gch-nav-active", isMenu);
        });
        return;
      }

      if (!this.isIndexPage()) {
        links.forEach((a) => a.classList.remove("gch-nav-active"));
        return;
      }

      const sectionIds = ["top", "cakes", "testimonials", "reels", "contact", "location"];
      const offset = 150;
      const y = window.scrollY + offset;
      let activeId = "top";

      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (!el) continue;
        const top = el.getBoundingClientRect().top + window.scrollY;
        if (y >= top) activeId = id;
      }

      links.forEach((a) => {
        const href = a.getAttribute("href") || "";
        const hash = href.includes("#") ? href.split("#")[1] : "";
        a.classList.toggle("gch-nav-active", hash === activeId);
      });
    },

    initMobileDrawer() {
      const menuBtn = qs('header button[aria-label="Menu"]');
      if (!menuBtn) return;

      const onIndex = this.isIndexPage();
      const prefix = onIndex ? "" : "index.html";
      const navItems = [
        { label: "Home", href: `${prefix}#top` },
        { label: "Menu", href: "menu.html" },
        { label: "Cakes", href: `${prefix}#cakes` },
        { label: "Reviews", href: `${prefix}#testimonials` },
        { label: "Reels", href: `${prefix}#reels` },
        { label: "Contact", href: `${prefix}#contact` },
        { label: "Location", href: `${prefix}#location` },
      ];

      const backdrop = document.createElement("div");
      backdrop.className = "gch-mobile-backdrop";

      const drawer = document.createElement("aside");
      drawer.id = "gch-mobile-nav";
      drawer.className = "glass gch-mobile-drawer";
      drawer.setAttribute("aria-hidden", "true");
      drawer.setAttribute("aria-label", "Mobile navigation");
      drawer.setAttribute("inert", "");

      drawer.innerHTML = `
        <div class="flex items-center justify-between pb-4 border-b border-border/40">
          <div>
            <div class="font-display text-xs tracking-[0.25em] text-primary">GOLDEN CAKE HOUSE</div>
            <div class="text-[10px] uppercase tracking-[0.25em] text-foreground/60 mt-0.5">Since 1968</div>
          </div>
          <button type="button" data-gch-mobile-close aria-label="Close navigation menu" class="h-10 w-10 grid place-items-center rounded-full border border-border/60 bg-primary/10 hover:bg-primary/20 text-primary">${ICONS.close}</button>
        </div>
        <nav class="flex flex-col gap-2 py-6 flex-1 overflow-y-auto" aria-label="Mobile menu">
          ${navItems
            .map(
              (item) =>
                `<a href="${item.href}" class="px-4 py-3 rounded-xl text-sm uppercase tracking-[0.2em] text-foreground/85 hover:text-primary hover:bg-primary/10 transition">${item.label}</a>`
            )
            .join("")}
        </nav>
        <div class="pt-4 border-t border-border/40 space-y-3">
          <button type="button" data-gch-mobile-theme class="w-full px-5 py-3 rounded-full glass ring-gold text-xs uppercase tracking-widest text-foreground/90 hover:text-primary transition">Switch to Day Mode</button>
          <a href="order.html" class="w-full inline-flex items-center justify-center px-6 py-3.5 rounded-full bg-gradient-gold text-black text-xs font-semibold uppercase tracking-widest shadow-gold">Order Now</a>
        </div>
      `;

      document.body.appendChild(backdrop);
      document.body.appendChild(drawer);
      this._mobileBackdrop = backdrop;
      this._mobileDrawer = drawer;

      const openMobile = () => {
        if (Cart && Cart.closeDrawer) Cart.closeDrawer();
        backdrop.classList.add("is-open");
        drawer.classList.add("is-open");
        drawer.setAttribute("aria-hidden", "false");
        drawer.removeAttribute("inert");
        document.body.style.overflow = "hidden";
      };

      const closeMobile = () => {
        backdrop.classList.remove("is-open");
        drawer.classList.remove("is-open");
        drawer.setAttribute("aria-hidden", "true");
        drawer.setAttribute("inert", "");
        document.body.style.overflow = "";
      };
      this.closeMobileDrawer = closeMobile;

      menuBtn.addEventListener("click", openMobile);
      backdrop.addEventListener("click", closeMobile);
      qs("[data-gch-mobile-close]", drawer).addEventListener("click", closeMobile);
      qs("[data-gch-mobile-theme]", drawer).addEventListener("click", () => Theme.toggle());
      qsa("a", drawer).forEach((link) => {
        link.addEventListener("click", () => closeMobile());
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && drawer.classList.contains("is-open")) {
          closeMobile();
        }
      });

      Theme.apply(Store.read().theme);
    },

    init() {
      this.updateHeaderScroll();
      this.updateActiveNav();
      this.initMobileDrawer();

      window.addEventListener(
        "scroll",
        () => {
          this.updateHeaderScroll();
          this.updateActiveNav();
        },
        { passive: true }
      );

      // Intercept same-page hash links cleanly for smooth scrolling
      document.addEventListener("click", (e) => {
        const link = e.target.closest("a[href]");
        if (!link) return;
        const href = link.getAttribute("href") || "";
        if (!href.includes("#")) return;

        const [pagePart, hashId] = href.split("#");
        const isCurrentPageTarget =
          pagePart === "" ||
          (this.isIndexPage() && /^(?:\.?\/)?index\.html$/i.test(pagePart)) ||
          (/\/order(?:\.html)?$/i.test(window.location.pathname) && /order\.html$/i.test(pagePart));

        if (isCurrentPageTarget && hashId && document.getElementById(hashId)) {
          e.preventDefault();
          this.scrollToSection(hashId);
          this.updateActiveNav();
        }
      });

      // Handle landing on index.html#section from another page
      if (window.location.hash) {
        const targetId = window.location.hash.slice(1);
        const target = document.getElementById(targetId);
        if (target) {
          window.requestAnimationFrame(() => {
            target.scrollIntoView({ behavior: "smooth", block: "start" });
          });
        }
      }
    },
  };

  /* ------------------------------------------------------------------------
   * 7. Carousels (Signature Cakes & Instagram Reels on index.html)
   * --------------------------------------------------------------------- */
  function initCarousels() {
    const prefersReducedMotion =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    qsa(".group\\/carousel").forEach((wrapper) => {
      const track = qs(".overflow-x-auto", wrapper);
      if (!track) return;
      track.setAttribute("data-gch-carousel", "true");

      const prevBtn = qs(".premium-arrow-left", wrapper);
      const nextBtn = qs(".premium-arrow-right", wrapper);
      const cards = Array.from(track.children);
      const isAuto = track.hasAttribute("data-gch-autoslide");

      const getStep = () => {
        const firstCard = track.firstElementChild;
        return firstCard ? firstCard.getBoundingClientRect().width + 24 : 320;
      };

      // Pagination dots + progress indicator
      let dots = [];
      let progressBar = null;
      const totalUnique = isAuto
        ? cards.length
        : cards.length >= 12 && cards.length % 3 === 0
        ? cards.length / 3
        : cards.length;
      const dotCount = Math.min(8, Math.max(2, totalUnique));

      if (cards.length > 1) {
        const controls = document.createElement("div");
        controls.className = "gch-carousel-controls";

        const dotsWrap = document.createElement("div");
        dotsWrap.className = "gch-carousel-dots";
        dotsWrap.setAttribute("role", "tablist");
        dotsWrap.setAttribute("aria-label", "Carousel slides");

        for (let i = 0; i < dotCount; i++) {
          const dot = document.createElement("button");
          dot.type = "button";
          dot.className = "gch-carousel-dot" + (i === 0 ? " is-active" : "");
          dot.setAttribute("aria-label", `Go to slide ${i + 1}`);
          dot.addEventListener("click", () => {
            const maxScroll = Math.max(1, track.scrollWidth - track.clientWidth);
            const target = isAuto
              ? Math.round((i / Math.max(1, dotCount - 1)) * maxScroll)
              : Math.round(i * getStep());
            track.scrollTo({ left: target, behavior: "smooth" });
          });
          dotsWrap.appendChild(dot);
          dots.push(dot);
        }
        controls.appendChild(dotsWrap);

        if (isAuto) {
          const progWrap = document.createElement("div");
          progWrap.className = "gch-carousel-progress";
          progWrap.setAttribute("aria-hidden", "true");
          progressBar = document.createElement("div");
          progressBar.className = "gch-carousel-progress-bar";
          progWrap.appendChild(progressBar);
          controls.appendChild(progWrap);
        }

        wrapper.appendChild(controls);
      }

      const syncDots = () => {
        if (dots.length === 0) return;
        const maxScroll = Math.max(1, track.scrollWidth - track.clientWidth);
        const ratio = Math.min(1, Math.max(0, track.scrollLeft / maxScroll));
        const activeIdx = isAuto
          ? Math.round(ratio * (dots.length - 1))
          : Math.round((track.scrollLeft / Math.max(1, getStep())) % dots.length);

        dots.forEach((d, idx) => d.classList.toggle("is-active", idx === activeIdx));
        if (progressBar) {
          progressBar.style.width = `${Math.max(12, Math.round(ratio * 100))}%`;
        }
      };

      track.addEventListener("scroll", syncDots, { passive: true });
      syncDots();

      if (prevBtn) {
        prevBtn.addEventListener("click", () => {
          const step = getStep();
          if (track.scrollLeft <= 10) {
            const target = isAuto
              ? Math.max(0, track.scrollWidth - track.clientWidth)
              : track.scrollWidth / 3;
            track.scrollTo({ left: target, behavior: "smooth" });
          } else {
            track.scrollBy({ left: -step, behavior: "smooth" });
          }
        });
      }

      if (nextBtn) {
        nextBtn.addEventListener("click", () => {
          const step = getStep();
          if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 10) {
            track.scrollTo({ left: 0, behavior: "smooth" });
          } else {
            track.scrollBy({ left: step, behavior: "smooth" });
          }
        });
      }

      if (isAuto && !prefersReducedMotion) {
        let paused = false;
        const setPaused = (val) => {
          paused = val;
        };
        wrapper.addEventListener("mouseenter", () => setPaused(true));
        wrapper.addEventListener("mouseleave", () => setPaused(false));
        wrapper.addEventListener("focusin", () => setPaused(true));
        wrapper.addEventListener("focusout", () => setPaused(false));
        wrapper.addEventListener("touchstart", () => setPaused(true), { passive: true });
        wrapper.addEventListener(
          "touchend",
          () => {
            window.setTimeout(() => setPaused(false), 2000);
          },
          { passive: true }
        );

        const intervalMs = Number(track.getAttribute("data-gch-autoslide")) || 3500;
        window.setInterval(() => {
          if (paused || track.classList.contains("is-dragging")) return;
          if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 10) {
            track.scrollTo({ left: 0, behavior: "smooth" });
          } else {
            track.scrollBy({ left: getStep(), behavior: "smooth" });
          }
        }, intervalMs);
      }

      // Mouse drag scrolling
      let isDown = false;
      let startX = 0;
      let scrollStart = 0;
      let dragged = false;

      track.addEventListener("mousedown", (e) => {
        if (e.button !== 0 || e.target.closest("button, a")) return;
        isDown = true;
        dragged = false;
        startX = e.pageX;
        scrollStart = track.scrollLeft;
      });

      window.addEventListener("mousemove", (e) => {
        if (!isDown) return;
        const dx = e.pageX - startX;
        if (Math.abs(dx) > 6) {
          dragged = true;
          track.classList.add("is-dragging");
        }
        if (dragged) {
          track.scrollLeft = scrollStart - dx;
        }
      });

      window.addEventListener("mouseup", () => {
        if (!isDown) return;
        isDown = false;
        window.setTimeout(() => track.classList.remove("is-dragging"), 40);
      });
    });
  }

  /* ------------------------------------------------------------------------
   * 7b. Scroll Reveal & Hero Counter Animations
   * --------------------------------------------------------------------- */
  function initScrollAnimations() {
    const prefersReducedMotion =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion || typeof IntersectionObserver === "undefined") return;

    const revealTargets = [
      ...qsa("#occasions .grid > a"),
      ...qsa("#about .space-y-6 > div"),
      ...qsa("#testimonials figure"),
      ...qsa("#contact .grid > div"),
      ...qsa("section:not([id]) .grid > div"),
    ];

    revealTargets.forEach((el, idx) => {
      if (el.getBoundingClientRect().top < window.innerHeight * 0.95) return;
      el.classList.add("gch-reveal");
      el.style.transitionDelay = `${(idx % 6) * 55}ms`;
    });

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("gch-revealed");
          io.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -30px 0px" }
    );

    qsa(".gch-reveal").forEach((el) => io.observe(el));

    // Animate hero trust counters (57+, 50K+, 100+)
    qsa("#top .border-t .font-serif.text-3xl").forEach((el) => {
      const raw = (el.textContent || "").trim();
      const m = raw.match(/^(\d+)(.*)$/);
      if (!m) return;
      const target = Number(m[1]);
      const suffix = m[2];
      const duration = 950;
      const start = performance.now();

      const tick = (now) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = `${Math.round(target * eased)}${suffix}`;
        if (progress < 1) {
          requestAnimationFrame(tick);
        } else {
          el.textContent = raw;
        }
      };
      requestAnimationFrame(tick);
    });
  }

  /* ------------------------------------------------------------------------
   * 8. Menu Highlights (index.html #menu) & Full Menu Filtering (menu.html)
   * --------------------------------------------------------------------- */
  function setFilterPillActive(buttons, activeBtn) {
    buttons.forEach((btn) => {
      const isActive = btn === activeBtn;
      btn.classList.toggle("bg-gradient-gold", isActive);
      btn.classList.toggle("text-black", isActive);
      btn.classList.toggle("shadow-gold", isActive);
      btn.classList.toggle("glass", !isActive);
      btn.classList.toggle("text-foreground/80", !isActive);
      btn.classList.toggle("hover:text-primary", !isActive);
    });
  }

  function resolveClonedImages() {
    qsa("img[data-copy-img]").forEach((img) => {
      const targetAlt = img.getAttribute("data-copy-img");
      const sourceImg = qsa("img").find(
        (candidate) =>
          candidate !== img &&
          !candidate.hasAttribute("data-copy-img") &&
          candidate.getAttribute("src") &&
          (candidate.getAttribute("alt") || "").toLowerCase().includes(targetAlt.toLowerCase())
      );
      if (sourceImg) {
        img.src = sourceImg.src;
      }
    });
  }

  function initHomeMenuHighlights() {
    const menuSec = qs("#menu");
    if (!menuSec) return;

    const filterBtns = qsa("[data-gch-filter]", menuSec);
    const cards = qsa("[data-gch-item]", menuSec);
    if (filterBtns.length === 0 || cards.length === 0) return;

    const applyFilter = (category) => {
      cards.forEach((card) => {
        const cardCat = card.getAttribute("data-item-category") || "";
        const isFeatured = card.getAttribute("data-featured") === "true";
        const show = category === "all" ? isFeatured : cardCat === category;
        card.hidden = !show;
      });
    };

    filterBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        setFilterPillActive(filterBtns, btn);
        applyFilter(btn.getAttribute("data-gch-filter") || "all");
      });
    });

    applyFilter("all");
  }

  function initFullMenuFilter() {
    const searchInput = qs("[data-gch-menu-search]");
    const filterBtns = qsa("[data-gch-menu-filter]");
    const sections = qsa("main section[data-category]");
    if (!searchInput && filterBtns.length === 0) return;

    let activeCategory = "all";
    let query = "";

    const emptyBanner = document.createElement("div");
    emptyBanner.className = "glass rounded-3xl p-10 text-center ring-gold hidden";
    emptyBanner.innerHTML = `
      <h3 class="font-serif text-2xl">No items match your search</h3>
      <p class="text-sm text-foreground/65 mt-2">Try searching for breads, cookies, puffs, pizzas, or clear your active filters.</p>
      <button type="button" data-gch-reset-menu class="mt-5 px-6 py-3 rounded-full bg-gradient-gold text-black text-xs font-semibold uppercase tracking-widest shadow-gold">Reset Filters</button>
    `;
    const listWrap = qs("main .space-y-20");
    if (listWrap) listWrap.appendChild(emptyBanner);

    const apply = () => {
      const q = query.trim().toLowerCase();
      let totalVisible = 0;

      sections.forEach((section) => {
        const secCat = section.getAttribute("data-category");
        const catMatch = activeCategory === "all" || secCat === activeCategory;
        let secVisible = 0;

        qsa("[data-gch-subcategory]", section).forEach((sub) => {
          let subVisible = 0;
          const subTitle = (qs("h3", sub)?.textContent || "").toLowerCase();

          qsa("article", sub).forEach((card) => {
            const text = (card.textContent || "").toLowerCase();
            const matchesSearch = !q || text.includes(q) || subTitle.includes(q);
            const show = catMatch && matchesSearch;
            card.hidden = !show;
            if (show) subVisible += 1;
          });

          const countEl = qs("[data-gch-sub-count]", sub);
          if (countEl) {
            countEl.textContent = `${subVisible} ${subVisible === 1 ? "item" : "items"}`;
          }
          sub.hidden = subVisible === 0;
          secVisible += subVisible;
        });

        section.hidden = secVisible === 0;
        totalVisible += secVisible;
      });

      emptyBanner.classList.toggle("hidden", totalVisible > 0);
    };

    filterBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeCategory = btn.getAttribute("data-gch-menu-filter") || "all";
        setFilterPillActive(filterBtns, btn);
        apply();
      });
    });

    if (searchInput) {
      searchInput.addEventListener("input", () => {
        query = searchInput.value;
        apply();
      });
    }

    emptyBanner.addEventListener("click", (e) => {
      if (!e.target.closest("[data-gch-reset-menu]")) return;
      activeCategory = "all";
      query = "";
      if (searchInput) searchInput.value = "";
      const allBtn = filterBtns.find((b) => b.getAttribute("data-gch-menu-filter") === "all");
      if (allBtn) setFilterPillActive(filterBtns, allBtn);
      apply();
    });

    // Support URL params from Occasions links (?category=...&q=...)
    const params = new URLSearchParams(window.location.search);
    const paramCat = params.get("category");
    const paramQ = params.get("q");
    if (paramCat) {
      const targetBtn = filterBtns.find((b) => b.getAttribute("data-gch-menu-filter") === paramCat);
      if (targetBtn) {
        activeCategory = paramCat;
        setFilterPillActive(filterBtns, targetBtn);
      }
    }
    if (paramQ && searchInput) {
      query = paramQ;
      searchInput.value = paramQ;
    }
    apply();
  }

  /* ------------------------------------------------------------------------
   * 9. Checkout Form (order.html), Quote Form (#contact), Newsletter (Footer)
   * --------------------------------------------------------------------- */
  function initCheckoutForm() {
    const form = qs("#gch-checkout-form");
    if (!form) return;

    const dateInput = qs("#order-date", form);
    if (dateInput) {
      const today = new Date().toISOString().split("T")[0];
      dateInput.min = today;
      if (!dateInput.value) dateInput.value = today;
    }

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      qsa(".gch-field-error", form).forEach((el) => el.classList.remove("gch-field-error"));

      const nameEl = qs("#order-name", form);
      const phoneEl = qs("#order-phone", form);
      const addressEl = qs("#order-address", form);
      const notesEl = qs("#order-notes", form);

      const name = (nameEl?.value || "").trim();
      const phone = (phoneEl?.value || "").trim();
      const address = (addressEl?.value || "").trim();
      const date = (dateInput?.value || "").trim();
      const instructions = (notesEl?.value || "").trim();

      if (!name) {
        nameEl?.classList.add("gch-field-error");
        nameEl?.focus();
        Toast.show("Please enter your full name.", { type: "error" });
        return;
      }
      if (!phone || phone.replace(/\D/g, "").length < 7) {
        phoneEl?.classList.add("gch-field-error");
        phoneEl?.focus();
        Toast.show("Please enter a valid phone number.", { type: "error" });
        return;
      }
      if (!address) {
        addressEl?.classList.add("gch-field-error");
        addressEl?.focus();
        Toast.show("Please enter your delivery address.", { type: "error" });
        return;
      }

      const items = Cart.getItems();
      if (items.length === 0 && !instructions) {
        Toast.show("Add items to your cart or describe your custom cake in Special Instructions.", {
          type: "error",
          actionLabel: "Browse Menu",
          onAction: () => {
            window.location.href = "menu.html";
          },
        });
        return;
      }

      const msg = Cart.buildWhatsAppOrderMessage({ name, phone, address, date, instructions });
      const { url: waUrl } = openWhatsApp(msg);
      Toast.show("Order summary ready on WhatsApp!");

      let statusEl = qs("[data-gch-order-status]", form);
      if (!statusEl) {
        statusEl = document.createElement("div");
        statusEl.setAttribute("data-gch-order-status", "true");
        statusEl.className = "p-4 rounded-2xl glass ring-gold text-xs text-foreground/85 space-y-2";
        form.appendChild(statusEl);
      }
      statusEl.innerHTML = `
        <div class="font-semibold text-primary">Order summary ready on WhatsApp</div>
        <div>If WhatsApp didn't open automatically, <a href="${escapeHtml(waUrl)}" target="_blank" rel="noreferrer" class="underline text-primary font-semibold">tap here to open WhatsApp</a>.</div>
      `;
    });
  }

  function initContactQuoteForm() {
    const form = qs("#contact form");
    if (!form) return;

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      qsa(".gch-field-error", form).forEach((el) => el.classList.remove("gch-field-error"));

      const nameEl = qs("#quote-name", form);
      const phoneEl = qs("#quote-phone", form);
      const occasionEl = qs("#quote-occasion", form);
      const descEl = qs("#quote-details", form);

      const name = (nameEl?.value || "").trim();
      const phone = (phoneEl?.value || "").trim();
      const occasion = (occasionEl?.value || "").trim();
      const details = (descEl?.value || "").trim();

      if (!name) {
        nameEl?.classList.add("gch-field-error");
        nameEl?.focus();
        Toast.show("Please enter your name.", { type: "error" });
        return;
      }
      if (!phone || phone.replace(/\D/g, "").length < 7) {
        phoneEl?.classList.add("gch-field-error");
        phoneEl?.focus();
        Toast.show("Please enter a valid phone number.", { type: "error" });
        return;
      }
      if (!details && !occasion) {
        descEl?.classList.add("gch-field-error");
        descEl?.focus();
        Toast.show("Tell us a bit about your cake or occasion.", { type: "error" });
        return;
      }

      const msg = [
        "*Custom Cake Quote Request — Golden Cake House*",
        "",
        `Name: ${name}`,
        `Phone: ${phone}`,
        occasion ? `Occasion: ${occasion}` : null,
        details ? `Cake Details: ${details}` : null,
      ]
        .filter(Boolean)
        .join("\n");

      const { url: waUrl } = openWhatsApp(msg);
      Toast.show("Custom cake inquiry ready on WhatsApp!");
      let statusEl = qs("[data-gch-quote-status]", form);
      if (!statusEl) {
        statusEl = document.createElement("div");
        statusEl.setAttribute("data-gch-quote-status", "true");
        statusEl.className = "p-4 rounded-2xl glass ring-gold text-xs text-foreground/85 space-y-1.5";
        form.appendChild(statusEl);
      }
      statusEl.innerHTML = `
        <div class="font-semibold text-primary">Quote request ready on WhatsApp</div>
        <div>If WhatsApp didn't open automatically, <a href="${escapeHtml(waUrl)}" target="_blank" rel="noreferrer" class="underline text-primary font-semibold">tap here to send on WhatsApp</a>.</div>
      `;
      form.reset();
    });
  }

  function initFooterNewsletter() {
    qsa("footer form[data-gch-newsletter]").forEach((form) => {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const emailEl = qs("input", form);
        const email = (emailEl?.value || "").trim();
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          emailEl?.classList.add("gch-field-error");
          emailEl?.focus();
          Toast.show("Please enter a valid email address.", { type: "error" });
          return;
        }
        emailEl.classList.remove("gch-field-error");
        Toast.show("Subscribed! Thank you for joining Golden Cake House updates.");
        form.reset();
      });
    });
  }

  /* ------------------------------------------------------------------------
   * 10. Boot
   * --------------------------------------------------------------------- */
  function boot() {
    Theme.init();
    resolveClonedImages();
    Cart.init();
    Navigation.init();
    initCarousels();
    initScrollAnimations();
    initHomeMenuHighlights();
    initFullMenuFilter();
    initCheckoutForm();
    initContactQuoteForm();
    initFooterNewsletter();

    // Sync across browser tabs on HTTP
    window.addEventListener("storage", (e) => {
      if (e.key === STORAGE_KEY) {
        Theme.apply(Store.read().theme);
        Cart.syncUI();
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
