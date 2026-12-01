import type { Locator, Page } from '@playwright/test';

/**
 * Helpers for the recorded walkthrough: a visible cursor with click ripples (Playwright videos show
 * no cursor), a caption pill per scene, title cards, smooth mouse moves, human-speed typing and scrolling.
 * Everything is injected into the page; nothing here ships with the app.
 */

const OVERLAY_SCRIPT = () => {
  const install = () => {
    if (document.getElementById('pw-cursor')) return;
    const style = document.createElement('style');
    style.textContent = `
      #pw-cursor{position:fixed;top:0;left:0;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;
        background:rgba(161,98,7,.35);border:2px solid #A16207;box-shadow:0 0 0 3px rgba(255,255,255,.7);
        pointer-events:none;z-index:2147483647;transition:transform .12s ease,background .12s ease}
      #pw-cursor.down{transform:scale(.7);background:rgba(161,98,7,.7)}
      .pw-ripple{position:fixed;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;
        border:3px solid #A16207;pointer-events:none;z-index:2147483646;animation:pw-r .55s ease-out forwards}
      @keyframes pw-r{to{transform:scale(3.6);opacity:0}}
      #pw-caption{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483645;
        pointer-events:none;display:flex;align-items:center;gap:12px;padding:12px 22px;border-radius:999px;
        background:rgba(28,25,23,.92);color:#fff;font:600 18px/1.3 Inter,system-ui,sans-serif;
        box-shadow:0 10px 30px rgba(0,0,0,.25);letter-spacing:.01em;max-width:80vw;transition:opacity .25s ease}
      #pw-caption b{color:#EAB308;font-weight:700;white-space:nowrap}
      #pw-card{position:fixed;inset:0;z-index:2147483644;display:flex;flex-direction:column;align-items:center;
        justify-content:center;gap:18px;background:radial-gradient(circle at 50% 40%,#292524 0%,#0C0A09 70%);
        color:#FAFAF9;text-align:center;padding:40px;transition:opacity .4s ease}
      #pw-card h1{font:700 64px/1.1 'Playfair Display',Georgia,serif;margin:0}
      #pw-card p{font:500 24px/1.5 Inter,system-ui,sans-serif;color:#D6D3D1;margin:0;max-width:900px}
      #pw-card .tag{font:600 16px/1 Inter,system-ui,sans-serif;color:#EAB308;letter-spacing:.2em;text-transform:uppercase}
      #pw-card .chips{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:8px}
      #pw-card .chips span{border:1px solid #57534E;border-radius:999px;padding:8px 16px;font:500 16px Inter,system-ui;color:#E7E5E4}
    `;
    document.documentElement.appendChild(style);
    const cursor = document.createElement('div');
    cursor.id = 'pw-cursor';
    const pos = sessionStorage.getItem('pw-pos');
    if (pos) {
      const [x, y] = pos.split(',');
      cursor.style.transform = '';
      cursor.style.left = `${x}px`;
      cursor.style.top = `${y}px`;
    }
    document.documentElement.appendChild(cursor);
    document.addEventListener(
      'mousemove',
      (e) => {
        cursor.style.left = `${e.clientX}px`;
        cursor.style.top = `${e.clientY}px`;
        sessionStorage.setItem('pw-pos', `${e.clientX},${e.clientY}`);
      },
      true,
    );
    document.addEventListener(
      'mousedown',
      (e) => {
        cursor.classList.add('down');
        const r = document.createElement('div');
        r.className = 'pw-ripple';
        r.style.left = `${e.clientX}px`;
        r.style.top = `${e.clientY}px`;
        document.documentElement.appendChild(r);
        setTimeout(() => r.remove(), 600);
      },
      true,
    );
    document.addEventListener('mouseup', () => cursor.classList.remove('down'), true);
    const caption = sessionStorage.getItem('pw-caption');
    if (caption) (window as unknown as { pwCaption: (t: string) => void }).pwCaption(caption);
  };
  (window as unknown as { pwCaption: (t: string) => void }).pwCaption = (html: string) => {
    let el = document.getElementById('pw-caption');
    if (!html) {
      el?.remove();
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'pw-caption';
      document.documentElement.appendChild(el);
    }
    el.innerHTML = html;
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
};

export class Director {
  constructor(readonly page: Page) {}

  async setup() {
    await this.page.addInitScript(OVERLAY_SCRIPT);
  }

  /** Bottom caption, kept across navigations (sessionStorage). */
  async caption(step: string, text: string) {
    const html = `<b>${step}</b><span>${text}</span>`;
    await this.page.evaluate((h) => {
      sessionStorage.setItem('pw-caption', h);
      (window as unknown as { pwCaption: (t: string) => void }).pwCaption?.(h);
    }, html);
  }

  async clearCaption() {
    await this.page.evaluate(() => {
      sessionStorage.removeItem('pw-caption');
      (window as unknown as { pwCaption: (t: string) => void }).pwCaption?.('');
    });
  }

  /** Full-screen title card for `ms`, then fades out. */
  async titleCard(
    opts: { tag?: string; title: string; text?: string; chips?: string[] },
    ms = 3500,
  ) {
    await this.page.evaluate((o) => {
      const card = document.createElement('div');
      card.id = 'pw-card';
      card.innerHTML = `${o.tag ? `<div class="tag">${o.tag}</div>` : ''}<h1>${o.title}</h1>${
        o.text ? `<p>${o.text}</p>` : ''
      }${o.chips ? `<div class="chips">${o.chips.map((c) => `<span>${c}</span>`).join('')}</div>` : ''}`;
      document.documentElement.appendChild(card);
    }, opts);
    await this.page.waitForTimeout(ms);
    await this.page.evaluate(() => {
      const card = document.getElementById('pw-card');
      if (!card) return;
      card.style.opacity = '0';
      setTimeout(() => card.remove(), 450);
    });
    await this.page.waitForTimeout(500);
  }

  /** Waits until loading skeletons are gone (so the video shows data, not placeholders), then `ms`. */
  async pause(ms = 900) {
    await this.page
      .locator('[data-slot="skeleton"]')
      .first()
      .waitFor({ state: 'detached', timeout: 15_000 })
      .catch(() => {});
    await this.page.waitForTimeout(ms);
  }

  /** Moves the mouse smoothly to the element centre. */
  async moveTo(target: Locator) {
    await target.scrollIntoViewIfNeeded();
    const box = await target.boundingBox();
    if (!box) return;
    await this.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 });
  }

  async click(target: Locator, after = 600) {
    await target.waitFor({ state: 'visible' });
    await this.moveTo(target);
    await this.page.waitForTimeout(150);
    await target.click();
    await this.page.waitForTimeout(after);
  }

  async type(target: Locator, text: string, delay = 45) {
    await this.click(target, 150);
    await target.fill('');
    await target.pressSequentially(text, { delay });
    await this.page.waitForTimeout(250);
  }

  /** Smooth scroll by `px` (positive = down). */
  async scroll(px: number, stepPx = 70, stepMs = 28) {
    const steps = Math.max(1, Math.round(Math.abs(px) / stepPx));
    for (let i = 0; i < steps; i++) {
      await this.page.mouse.wheel(0, Math.sign(px) * stepPx);
      await this.page.waitForTimeout(stepMs);
    }
    await this.page.waitForTimeout(350);
  }

  async scrollToTop() {
    await this.page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    await this.page.waitForTimeout(700);
  }
}
