import { t } from '../i18n'
/** Questions that come before or above the game itself: a save that will not open, two versions, a second tab. */
export interface Choice { id: string; label: string; soft?: boolean }
let open: HTMLElement | null = null
export const gateOpen = () => !!open
export function gate(title: string, text: string, choices: Choice[], extra = ''): Promise<string> {
  open?.remove()
  const el = document.createElement('div'); el.className = 'gate'; open = el
  el.innerHTML = `<div role="alertdialog" aria-modal="true" aria-label="${t(title)}"><h2>${t(title)}</h2><p>${text}</p>${extra}<div class="row">${choices.map((c) => `<button class="btn ${c.soft ? 'g' : ''}" data-g="${c.id}">${c.label}</button>`).join('')}</div></div>`
  document.getElementById('root')!.append(el); el.querySelector<HTMLElement>('button')?.focus()
  return new Promise((ok) => el.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-g]'); if (!b) return; el.remove(); if (open === el) open = null; ok(b.dataset.g!) }))
}
