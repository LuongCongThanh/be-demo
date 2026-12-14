import type { Locator, Page } from '@playwright/test';
import { test } from '@playwright/test';

// Outlines the element that proves an AC and labels it, so the final screenshot shows the proof.
export async function markAc(locator: Locator, label: string): Promise<void> {
  const target = locator.first();
  await target.scrollIntoViewIfNeeded();
  await target.evaluate((element, text) => {
    const box = element.getBoundingClientRect();
    const outline = document.createElement('div');
    outline.setAttribute('data-evidence-mark', text);
    Object.assign(outline.style, {
      position: 'fixed',
      left: `${box.left - 3}px`,
      top: `${box.top - 3}px`,
      width: `${box.width + 6}px`,
      height: `${box.height + 6}px`,
      border: '3px solid #e11d48',
      pointerEvents: 'none',
      zIndex: '2147483647',
    });
    const tag = document.createElement('div');
    tag.textContent = text;
    Object.assign(tag.style, {
      position: 'absolute',
      top: '-24px',
      left: '0',
      background: '#e11d48',
      color: '#fff',
      font: '12px/20px sans-serif',
      padding: '0 6px',
      whiteSpace: 'nowrap',
    });
    outline.appendChild(tag);
    document.body.appendChild(outline);
  }, label);
}

// Attaches a mid-flow screenshot; collect-evidence keeps every "step-…" attachment, in order.
export async function attachStep(page: Page, what: string): Promise<void> {
  await test.info().attach(`step-${what}`, { body: await page.screenshot(), contentType: 'image/png' });
}
