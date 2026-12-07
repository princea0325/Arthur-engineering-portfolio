// views/shopping.js — interactive shopping list: check items off as you shop.
import { COMMON_FOODS } from '../foods-db.js';
import { CATEGORIES, STAPLES, addItem, groupForStore } from '../shopping.js';
import { esc, toast } from '../ui.js';

export const title = 'Shopping List';

export function render(ctx, el) {
  const s = ctx.state;
  const list = s.shoppingList;
  const done = list.filter(i => i.checked);
  const groups = groupForStore(list);
  const ui = (ctx.shoppingUI ||= { refocus: false, showStaples: list.length === 0 });

  // Suggestions while typing: your saved foods + common foods (without the serving details).
  const suggestions = [...new Set([...s.customFoods, ...COMMON_FOODS].map(f => f.name.split(',')[0].split(' — ')[0]))];
  const staplesLeft = STAPLES.filter(n => !list.some(i => i.name.toLowerCase() === n.toLowerCase() && !i.checked));

  const row = item => `
    <li class="shop-item ${item.checked ? 'checked' : ''}">
      <label>
        <input type="checkbox" data-toggle="${item.id}" ${item.checked ? 'checked' : ''}>
        <span class="shop-name">${esc(item.name)}${item.qty ? ` <span class="muted">· ${esc(item.qty)}</span>` : ''}</span>
      </label>
      ${item.checked ? '' : `<select data-cat="${item.id}" aria-label="Store section for ${esc(item.name)}" class="cat-select">
        ${CATEGORIES.map(c => `<option ${c === item.category ? 'selected' : ''}>${c}</option>`).join('')}</select>`}
      <button class="icon-btn" data-remove="${item.id}" aria-label="Remove ${esc(item.name)}">✕</button>
    </li>`;

  el.innerHTML = `
    <section class="card">
      <form id="add-item" class="row" autocomplete="off">
        <input name="itemName" list="food-suggestions" placeholder="Add an item (e.g. eggs)" aria-label="Item name" required>
        <input name="qty" class="qty" placeholder="Qty" aria-label="Quantity (optional)">
        <button class="primary" aria-label="Add item">Add</button>
      </form>
      <datalist id="food-suggestions">${suggestions.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      ${list.length ? `
        <div class="row between shop-progress">
          <strong>${done.length} of ${list.length} in the cart</strong>
          ${done.length === list.length ? '<span>🎉 All done!</span>' : ''}
        </div>
        <div class="bar good"><div class="bar-fill" style="width:${(done.length / list.length) * 100}%"></div></div>` : ''}
    </section>

    ${groups.map(g => `
      <section class="card shop-group">
        <h3>${esc(g.category)} <span class="muted">(${g.items.length})</span></h3>
        <ul class="shop-list">${g.items.map(row).join('')}</ul>
      </section>`).join('')}

    ${!list.length ? '<p class="muted center">Your list is empty. Add items above or tap some healthy staples below.</p>' : ''}

    ${done.length ? `
      <section class="card shop-group">
        <h3>✅ In the cart <span class="muted">(${done.length})</span></h3>
        <ul class="shop-list">${done.map(row).join('')}</ul>
        <div class="row">
          <button class="ghost" id="uncheck-all">↺ Uncheck all (reuse list)</button>
          <button class="ghost" id="clear-checked">🗑️ Clear checked</button>
        </div>
      </section>` : ''}

    <section class="card">
      <details id="staples" ${ui.showStaples ? 'open' : ''}>
        <summary>Healthy staples for your plan</summary>
        <div class="chips">
          ${staplesLeft.map(n => `<button data-staple="${esc(n)}">+ ${esc(n)}</button>`).join('') || '<span class="muted small">All staples are on your list.</span>'}
        </div>
      </details>
      ${list.length ? '<button class="danger block" id="clear-all">Delete entire list</button>' : ''}
    </section>`;

  const commit = (newList, msg) => { s.shoppingList = newList; ctx.save(); if (msg) toast(msg); };
  const messages = { added: n => `Added ${n}`, unchecked: n => `${n} moved back to your list`, duplicate: n => `${n} is already on your list` };

  // Add form. After adding we put the cursor back in the box so you can keep typing.
  const form = el.querySelector('#add-item');
  form.onsubmit = e => {
    e.preventDefault();
    const name = form.elements.itemName.value;
    const { list: next, status } = addItem(s.shoppingList, name, form.elements.qty.value);
    ui.refocus = true;
    if (status === 'duplicate') { toast(messages.duplicate(name.trim())); form.elements.itemName.select(); return; }
    commit(next, messages[status]?.(name.trim()));
  };
  if (ui.refocus) { form.elements.itemName.focus(); ui.refocus = false; }

  // One listener handles every button/checkbox in the list ("event delegation").
  el.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.toggle) commit(s.shoppingList.map(i => (i.id === t.dataset.toggle ? { ...i, checked: t.checked } : i)));
    if (t.dataset.cat) commit(s.shoppingList.map(i => (i.id === t.dataset.cat ? { ...i, category: t.value } : i)));
  });
  el.addEventListener('click', e => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.remove) commit(s.shoppingList.filter(i => i.id !== t.dataset.remove));
    if (t.dataset.staple) { ui.showStaples = true; commit(addItem(s.shoppingList, t.dataset.staple).list, `Added ${t.dataset.staple}`); }
    if (t.id === 'uncheck-all') commit(s.shoppingList.map(i => ({ ...i, checked: false })), 'List reset for your next trip');
    if (t.id === 'clear-checked') commit(s.shoppingList.filter(i => !i.checked), `Removed ${done.length} bought item(s)`);
    if (t.id === 'clear-all' && confirm('Delete every item on your shopping list?')) commit([], 'List deleted');
  });
  el.querySelector('#staples').addEventListener('toggle', e => { ui.showStaples = e.target.open; });
}
