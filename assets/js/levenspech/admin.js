// =================================================================
// LEVENSPECH — BEHEER (⚙️)
// -----------------------------------------------------------------
// Hier pas je de inhoud van het spel aan zonder code te openen:
//   Carrières · Kaarten · Huizen · Voertuigen · Geld · Beleggingen ·
//   Regels · Afbeeldingen (uploaden, vervangen, verwijderen, koppelen)
// Alleen beschikbaar als je bent ingelogd. Wijzigingen worden bewaard als
// "overrides" bovenop de standaard-inhoud (zie content.js): standaard-items
// die je niet aanraakt blijven gewoon bestaan, en je kunt altijd terug
// naar de standaardwaarde. Lopende of opgeslagen spellen blijven werken,
// omdat spelers een eigen kopie van hun carrière/huis/voertuig bewaren.
// =================================================================
import { escapeHtml } from '../modules/utils.js';
import { defaultContent } from './config/index.js';
import { LISTS, EFFECT_TYPES, sanitizeItem, normalizeOverrides, mergeContent } from './content.js';
import { PERK_TYPES, describePerk } from './perks.js';
import { visualHtml, slotFor } from './visuals.js';
import { GENDER_KINDS, GENDER_LABEL } from './config/images.js';
import { eur } from './dialogs.js';
import {
  assetsEnabled, isRemoteConfigured, refreshAssets, libraryImages, libraryUrl, assignments, slotStatus,
  uploadForSlot, uploadNamed, deleteImage, assignImage, onAssetsChange,
} from './assets.js';

const TABS = [
  ['careers', '💼 Carrières'], ['lifeCards', '🃏 Kaarten'], ['houses', '🏠 Huizen'], ['vehicles', '🚗 Voertuigen'],
  ['money', '💶 Geld'], ['investments', '📈 Beleggingen'], ['rules', '📏 Regels'], ['images', '🖼️ Afbeeldingen'],
];

const slug = (v) => String(v || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const keyOf = (list) => LISTS[list].key;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function openAdmin({ container, store, statics, getContent, allSlots, onClose }) {
  let tab = 'careers';
  let overrides = normalizeOverrides(structuredClone(store.overrides));
  let message = '';
  let messageError = false;
  let editor = null; // { list, item, isNew }
  let busy = false;

  const unsub = onAssetsChange(() => { if (!editor) render(); });

  function say(text, isError = false) { message = text; messageError = isError; const n = container.querySelector('.lp-ad-msg'); if (n) { n.textContent = text; n.classList.toggle('lp-ad-err', isError); } }

  async function persist(next, okText = 'Opgeslagen ✓') {
    try {
      busy = true;
      await store.save(next);
      overrides = normalizeOverrides(structuredClone(store.overrides));
      say(okText);
      return true;
    } catch (err) {
      say(`Opslaan mislukt: ${err.message}`, true);
      return false;
    } finally { busy = false; }
  }

  const current = (list) => store.content[list] || getContent()[list];
  const isDefault = (list, id) => defaultContent[list].some((x) => String(x[keyOf(list)]) === String(id));
  const isModified = (list, id) => overrides.lists[list].upsert.some((x) => String(x[keyOf(list)]) === String(id));
  const removedDefaults = (list) => defaultContent[list].filter((x) => overrides.lists[list].removed.map(String).includes(String(x[keyOf(list)])));

  // ---- helpers voor weergave --------------------------------------------
  function kindOf(list) { return { careers: 'career', lifeCards: 'card', houses: 'house', vehicles: 'vehicle', money: 'money' }[list]; }

  function summary(list, it) {
    if (list === 'careers') return `${eur(it.salary)} per uitbetaling · ${it.requires === 'study' ? 'na studie' : it.requires === 'work' ? 'direct werken' : 'beide routes'}${it.perks?.length ? ` · ${it.perks.map(describePerk).join(', ')}` : ''}`;
    if (list === 'lifeCards') return `${staticsLabel(it.category)}${it.money ? ` · ${it.money > 0 ? '+' : '−'}${eur(Math.abs(it.money))}` : ''}${it.effect ? ` · ${EFFECT_TYPES[it.effect.type]?.label || it.effect.type}` : ''}`;
    if (list === 'houses') return `${eur(it.price)}${it.resale != null ? ` · waarde ${eur(it.resale)}` : ''}`;
    if (list === 'vehicles') return `${eur(it.price)} · ${it.capacity} plekken`;
    if (list === 'money') return `waarde ${eur(it.value)}`;
    if (list === 'investments') return `inleg ${eur(it.cost)} · ${it.wheel ? 'rad bepaalt uitkomst' : `waarde ${eur(it.value)}`}`;
    return '';
  }
  const staticsLabel = (cat) => statics.lifeCardCategories[cat]?.label || cat;
  const titleOf = (list, it) => (list === 'lifeCards' ? it.title : list === 'money' ? it.name : it.name);

  function badge(list, it) {
    const id = it[keyOf(list)];
    if (!isDefault(list, id)) return '<span class="lp-ad-badge lp-ad-new">eigen</span>';
    return isModified(list, id) ? '<span class="lp-ad-badge lp-ad-mod">aangepast</span>' : '<span class="lp-ad-badge">standaard</span>';
  }

  // ---- tabbladen ------------------------------------------------------------
  function listTab(list) {
    const items = current(list);
    const kind = kindOf(list);
    const removed = removedDefaults(list);
    return `
      <div class="lp-ad-bar"><button type="button" class="btn btn-primary btn-sm" data-ad="new" data-list="${list}">➕ ${list === 'lifeCards' ? 'Nieuwe kaart' : `Nieuw: ${LISTS[list].single}`}</button><span class="lp-ad-count">${items.length} items</span></div>
      <ul class="lp-ad-list">
        ${items.map((it) => {
    const id = it[keyOf(list)];
    return `<li class="lp-ad-row">
            <span class="lp-ad-thumb">${kind ? visualHtml(kind, it, { className: 'lp-ad-img' }) : `<span class="lp-vis lp-vis-emoji" style="--c:#38b88f">${escapeHtml(it.emoji || '📈')}</span>`}</span>
            <span class="lp-ad-main"><b>${escapeHtml(titleOf(list, it))}</b> ${badge(list, it)}<small>${escapeHtml(summary(list, it))}</small></span>
            <span class="lp-ad-actions">
              <button type="button" class="btn btn-outline btn-sm" data-ad="edit" data-list="${list}" data-id="${escapeHtml(String(id))}">✏️ Bewerken</button>
              ${isDefault(list, id) && isModified(list, id) ? `<button type="button" class="btn btn-outline btn-sm" data-ad="restore" data-list="${list}" data-id="${escapeHtml(String(id))}" title="Terug naar de standaardwaarden">↩️ Standaard</button>` : ''}
              <button type="button" class="btn btn-outline btn-sm lp-ad-danger" data-ad="delete" data-list="${list}" data-id="${escapeHtml(String(id))}">🗑️</button>
            </span></li>`;
  }).join('') || '<li class="lp-ad-empty">Geen items. Voeg er een toe, of zet een standaard-item terug.</li>'}
      </ul>
      ${removed.length ? `<details class="lp-ad-removed"><summary>${removed.length} verborgen standaard-item${removed.length > 1 ? 's' : ''}</summary><ul>${removed.map((it) => `<li>${escapeHtml(titleOf(list, it))} <button type="button" class="btn btn-outline btn-sm" data-ad="unhide" data-list="${list}" data-id="${escapeHtml(String(it[keyOf(list)]))}">Terugzetten</button></li>`).join('')}</ul></details>` : ''}
      ${list === 'lifeCards' ? '<p class="lp-ad-help">Tip: het gewicht bepaalt hoe vaak een kaart voorkomt (1 = normaal, 0 = nooit, 2 = dubbel zo vaak).</p>' : ''}`;
  }

  const RULE_FIELDS = [
    ['Rad en start', [
      ['wheelMax', 'Hoogste getal op het rad (aantal vakken)', 'n', 4, 12], ['startPaths.student.money', 'Student: eigen startgeld (€)', 'n', 0], ['startPaths.student.loan', 'Student: startlening van de bank (€)', 'n', 0], ['startPaths.work.money', 'Werkend: startkapitaal (€)', 'n', 0], ['startPaths.work.loan', 'Werkend: startlening van de bank (€)', 'n', 0],
      ['startPaths.work.excludeTopCareers', 'Werkend: aantal topbanen dat je nooit krijgt', 'n', 0, 6], ['career.studentWeightPower', 'Studenten: voorkeur voor hoge salarissen (0 = geen, 2 = sterk)', 'n', 0, 4, 0.5],
      ['unemployedIncome', 'Inkomen zonder carrière per salarisvakje (€)', 'n', 0], ['career.choices', 'Aantal carrièrekeuzes', 'n', 1, 6], ['career.switchChoices', 'Aantal keuzes bij carrièrewissel', 'n', 1, 6], ['partner.choices', 'Aantal partnerkeuzes (de helft vrouw, de helft man)', 'n', 2, 8]]],
    ['Lening', [['loan.enabled', 'Bank leent automatisch bij verplichte betaling', 'b'], ['loan.unit', 'Bedrag per lening (€)', 'n', 1000], ['loan.repay', 'Terugbetalen per lening (€)', 'n', 0]]],
    ['Gezin', [['wedding.cost', 'Kosten bruiloft (€)', 'n', 0], ['wedding.giftPerGuest', 'Cadeau per andere speler (€)', 'n', 0], ['wedding.giftFromBank', 'Cadeau als je alleen speelt (€)', 'n', 0],
      ['baby.maxChildren', 'Maximaal aantal kinderen', 'n', 0, 4], ['baby.gift', 'Kraamcadeau per kind (€)', 'n', 0], ['baby.fullFamilyBonus', 'Bonus als het gezin vol is (€)', 'n', 0], ['moneyStep', 'Alle bedragen zijn een veelvoud van (€)', 'n', 0, undefined, 5000], ['baby.twinChance', 'Kans op een twee-eiige tweeling bij een baby (0 tot 1)', 'n', 0, 1, 0.05]]],
    ['Onbekende kaarten, cijfers, verzekering en casino', [['mystery.partner', 'Onbekende kaarten per partner die je kiest', 'n', 0, 5], ['mystery.housePer', 'Huis: 1 onbekende kaart per zoveel van de prijs (€)', 'n', 5000, undefined, 5000], ['mystery.wedding', 'Onbekende kaarten bij een bruiloft', 'n', 0, 5], ['mystery.child', 'Onbekende kaarten per kind', 'n', 0, 5], ['mystery.vehicle', 'Onbekende kaarten bij een voertuig (standaard)', 'n', 0, 5], ['mystery.tile', 'Onbekende kaarten op een ❓-vakje', 'n', 0, 5],
      ['numbers.cost', 'Cijfer kopen: prijs (€)', 'n', 0], ['numbers.payout', 'Cijfer: uitbetaling per worp (€)', 'n', 0],
      ['insurance.coverage', 'Verzekering vergoedt (0 tot 1)', 'n', 0, 1, 0.05], ['insurance.housePremium', 'Huisverzekering: premie (€)', 'n', 0], ['insurance.vehiclePremium', 'Voertuigverzekering: premie (€)', 'n', 0],
      ['casino.picks', 'Casino: aantal getallen kiezen', 'n', 1, 6], ['casino.maxStake', 'Casino: maximale inzet (€)', 'n', 0], ['casino.winBonus', 'Casino: vaste bonus bij winst, bovenop je inzet terug + nog een keer je inzet (€)', 'n', 0, undefined, 5000], ['casino.lossBonus', 'Casino: troostprijs bij verlies (€, 0 = niets)', 'n', 0, undefined, 5000]]],
    ['Popups (snelheid)', [['ui.popupFadeInMs', 'Popup verschijnt in (milliseconden)', 'n', 0, 3000, 50], ['ui.popupFadeOutMs', 'Popup verdwijnt in (milliseconden)', 'n', 0, 3000, 50], ['ui.toastMs', 'Korte melding blijft staan (milliseconden)', 'n', 500, 10000, 100]]],
    ['Banen', [['career.unique', 'Banen zijn uniek (1 = niemand anders mag dezelfde baan hebben, 0 = wel)', 'n', 0, 1]]],
    ['Huis, voertuig en pensioen', [['market.defaultResaleRate', 'Verkoopwaarde huis (deel van de prijs, 0 tot 1)', 'n', 0, 1, 0.05], ['market.vehicleResaleRate', 'Inruilwaarde voertuig (deel van de prijs, 0 tot 1)', 'n', 0, 1, 0.05],
      ['retirement.orderBonus', 'Pensioenbonus per plek (€, komma-gescheiden: 1e, 2e, ...)', 'list'], ['maxRounds', 'Veiligheidsgrens: maximaal aantal rondes', 'n', 10]]],
    ['Eindvermogen: wat telt mee?', [['finalWealth.cash', 'Contant geld', 'b'], ['finalWealth.house', 'Waarde van het huis', 'b'], ['finalWealth.vehicle', 'Waarde van het voertuig', 'b'], ['finalWealth.investments', 'Beleggingen', 'b'],
      ['finalWealth.perChild', 'Waarde per kind (€)', 'n', 0], ['finalWealth.married', 'Bonus als je getrouwd bent (€)', 'n', 0], ['finalWealth.perks', 'Voordelen van carrière, huis en voertuig', 'b']]],
  ];
  const getPath = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);

  function rulesTab() {
    const rules = store.content.gameRules;
    return `<form class="lp-ad-rules" data-ad-form="rules">
      ${RULE_FIELDS.map(([title, fields]) => `<fieldset><legend>${title}</legend>${fields.map(([path, label, type, min, max, step]) => {
    const v = getPath(rules, path);
    if (type === 'b') return `<label class="lp-ad-check"><input type="checkbox" name="${path}" ${v ? 'checked' : ''}> ${label}</label>`;
    if (type === 'list') return `<label class="lp-ad-field">${label}<input type="text" name="${path}" value="${escapeHtml((v || []).join(', '))}"></label>`;
    return `<label class="lp-ad-field">${label}<input type="number" name="${path}" value="${v}" ${min !== undefined ? `min="${min}"` : ''} ${max !== undefined ? `max="${max}"` : ''} step="${step || 1}"></label>`;
  }).join('')}</fieldset>`).join('')}
      <div class="lp-ad-bar"><button type="submit" class="btn btn-primary">💾 Regels opslaan</button><button type="button" class="btn btn-outline" data-ad="rules-reset">↩️ Alles terug naar standaard</button></div>
      <p class="lp-ad-help">Regels gelden voor nieuwe spellen. Een lopend spel gebruikt de nieuwe waarden pas bij de volgende handeling.</p></form>`;
  }

  function imagesTab() {
    const enabled = assetsEnabled();
    const lib = libraryImages();
    const asg = assignments();
    const usedBy = new Map();
    allSlots().forEach((slot) => { const st = slotStatus(slot); if (st.key) usedBy.set(st.key, [...(usedBy.get(st.key) || []), slot]); });
    const kinds = [['careers', 'career'], ['lifeCards', 'card'], ['houses', 'house'], ['vehicles', 'vehicle'], ['money', 'money']];
    return `
      ${!isRemoteConfigured() ? `<div class="lp-ad-warn">⚠️ De Levenspech-Worker is nog niet gekoppeld. Zet in <code>assets/js/levenspech/config/images.js</code> bij <code>workerUrl</code> je eigen Worker-adres (zie ACTION-EXPANSION-PLAN.md §2.14). Tot die tijd gebruikt het spel de ingebouwde plaatjes en kun je geen plaatjes uploaden.</div>` : ''}
      <p class="lp-ad-help">Elk onderdeel heeft een vaste bestandsnaam: <code>house_villa.png</code>, <code>card_car_repair.png</code>, <code>vehicle_minivan.png</code>. Geld heet <code>money_500.png</code> (dit komt in het rondje van het biljet, in de kleur van het biljet). Alleen carrières hebben een man- en een vrouwversie, passend bij het gekozen karakter: <code>male_pilot.png</code> en <code>female_pilot.png</code>. Een geüpload bestand met die naam wordt vanzelf gebruikt (alleen als je bent ingelogd). Zonder plaatje, of bij een fout, zie je de ingebouwde tekening, net als wanneer je niet bent ingelogd.</p>
      ${kinds.map(([list, kind]) => `<details class="lp-ad-imgsec" ${tab === 'images' && list === 'careers' ? 'open' : ''}><summary>${LISTS[list].label} <small>(${current(list).length})</small></summary>
        <ul class="lp-ad-list">${current(list).flatMap((it) => (GENDER_KINDS.has(kind) ? ['m', 'f'] : [null]).map((gender) => [it, gender])).map(([it, gender]) => {
    const slot = slotFor(kind, it, gender);
    const st = slotStatus(slot);
    return `<li class="lp-ad-row lp-ad-imgrow">
            <span class="lp-ad-thumb">${visualHtml(kind, it, { className: 'lp-ad-img', gender })}</span>
            <span class="lp-ad-main"><b>${escapeHtml(titleOf(list, it))}${gender ? ` <small>(${GENDER_LABEL[gender]})</small>` : ''}</b><small><code>${escapeHtml(slot)}</code> · ${st.key ? (st.failed ? `⚠️ <code>${escapeHtml(st.key)}</code> kon niet worden geladen (ingebouwd plaatje getoond)` : `✅ eigen plaatje: <code>${escapeHtml(st.key)}</code>${st.assigned ? ' (gekoppeld)' : ''}`) : 'ingebouwd plaatje'}</small></span>
            <span class="lp-ad-actions">
              <label class="btn btn-outline btn-sm lp-ad-file ${enabled ? '' : 'lp-ad-disabled'}">⬆️ ${st.key ? 'Vervangen' : 'Uploaden'}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" data-ad="upload" data-slot="${escapeHtml(slot)}" ${enabled ? '' : 'disabled'}></label>
              ${lib.length ? `<select data-ad="assign" data-slot="${escapeHtml(slot)}" aria-label="Koppel een bestaand plaatje aan ${escapeHtml(titleOf(list, it))}" ${enabled ? '' : 'disabled'}><option value="">Koppel…</option>${lib.map((f) => `<option value="${escapeHtml(f.key)}" ${asg[slot] === f.key ? 'selected' : ''}>${escapeHtml(f.key)}</option>`).join('')}${asg[slot] ? '<option value="__none">(loskoppelen)</option>' : ''}</select>` : ''}
              ${st.key && !st.assigned ? `<button type="button" class="btn btn-outline btn-sm lp-ad-danger" data-ad="delimg" data-key="${escapeHtml(st.key)}" ${enabled ? '' : 'disabled'}>🗑️</button>` : ''}
            </span></li>`;
  }).join('')}</ul></details>`).join('')}
      <details class="lp-ad-imgsec" open><summary>📚 Bibliotheek <small>(${lib.length} bestanden)</small></summary>
        <div class="lp-ad-bar"><label class="btn btn-outline btn-sm lp-ad-file ${enabled ? '' : 'lp-ad-disabled'}">⬆️ Los bestand uploaden<input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" data-ad="upload-lib" ${enabled ? '' : 'disabled'}></label><span class="lp-ad-count">Daarna te koppelen aan een onderdeel hierboven.</span></div>
        <ul class="lp-ad-lib">${lib.map((f) => `<li><span class="lp-ad-libthumb">${libraryUrl(f.key) ? `<img src="${escapeHtml(libraryUrl(f.key))}" alt="">` : '🖼️'}</span><span class="lp-ad-main"><b><code>${escapeHtml(f.key)}</code></b><small>${(f.size / 1024).toFixed(0)} KB · ${(usedBy.get(f.key) || []).length ? `in gebruik: ${(usedBy.get(f.key) || []).map(escapeHtml).join(', ')}` : 'niet in gebruik'}</small></span><button type="button" class="btn btn-outline btn-sm lp-ad-danger" data-ad="delimg" data-key="${escapeHtml(f.key)}" ${enabled ? '' : 'disabled'}>🗑️ Verwijderen</button></li>`).join('') || '<li class="lp-ad-empty">Nog geen geüploade bestanden.</li>'}</ul>
      </details>`;
  }

  // ---- formulier voor één item ---------------------------------------------------
  const opt = (value, label, sel) => `<option value="${escapeHtml(value)}" ${sel === value ? 'selected' : ''}>${escapeHtml(label)}</option>`;
  const numField = (name, label, v, extra = '') => `<label class="lp-ad-field">${label}<input type="number" name="${name}" value="${v ?? ''}" ${extra}></label>`;
  const textField = (name, label, v, extra = '') => `<label class="lp-ad-field">${label}<input type="text" name="${name}" value="${escapeHtml(v ?? '')}" ${extra}></label>`;

  function perksEditor(perks) {
    return `<fieldset class="lp-ad-perks"><legend>Speciale voordelen (optioneel)</legend><div data-perks>${(perks || []).map((p, i) => perkRow(p, i)).join('')}</div>
      <button type="button" class="btn btn-outline btn-sm" data-ad="add-perk">➕ Voordeel toevoegen</button></fieldset>`;
  }
  function perkRow(p, i) {
    const t = PERK_TYPES[p.type] || PERK_TYPES.paydayExtra;
    const field = t.fields[0];
    return `<div class="lp-ad-perkrow" data-perk="${i}"><select data-perk-type>${Object.entries(PERK_TYPES).map(([k, v]) => opt(k, v.label({ amount: '…', pct: '…' }), p.type)).join('')}</select>
      <input type="number" data-perk-value min="1" value="${p[field] ?? ''}" aria-label="Waarde"><button type="button" class="lp-iconbtn" data-ad="del-perk" aria-label="Voordeel verwijderen">✕</button></div>`;
  }

  function imageBlock(list, item, isNew) {
    const kind = kindOf(list);
    if (!kind) return '';
    if (isNew) return '<p class="lp-ad-help">🖼️ Een eigen plaatje kun je uploaden nadat je dit item hebt opgeslagen (de bestandsnaam hangt af van de naam).</p>';
    const enabled = assetsEnabled();
    return (GENDER_KINDS.has(kind) ? ['m', 'f'] : [null]).map((gender) => {
    const slot = slotFor(kind, item, gender);
    const st = slotStatus(slot);
    return `<div class="lp-ad-imgblock"><span class="lp-ad-thumb lp-ad-thumb-big">${visualHtml(kind, item, { className: 'lp-ad-img', gender })}</span>
      <div><b>Afbeelding${gender ? ` (${GENDER_LABEL[gender]})` : ''}</b><p class="lp-ad-help">Bestandsnaam: <code>${escapeHtml(slot)}.png</code> ${st.key ? `· nu: <code>${escapeHtml(st.key)}</code>` : '· nu: ingebouwd plaatje'}</p>
      <label class="btn btn-outline btn-sm lp-ad-file ${enabled ? '' : 'lp-ad-disabled'}">⬆️ ${st.key ? 'Vervangen' : 'Uploaden'}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" data-ad="upload" data-slot="${escapeHtml(slot)}" ${enabled ? '' : 'disabled'}></label>
      ${st.key && !st.assigned ? `<button type="button" class="btn btn-outline btn-sm lp-ad-danger" data-ad="delimg" data-key="${escapeHtml(st.key)}" ${enabled ? '' : 'disabled'}>🗑️ Plaatje verwijderen</button>` : ''}
      ${enabled ? '' : '<p class="lp-ad-help">Uploaden kan zodra de Worker is gekoppeld en je bent ingelogd.</p>'}</div></div>`;
    }).join('');
  }

  function editorHtml() {
    const { list, item, isNew } = editor;
    let fields = '';
    if (list === 'careers') {
      fields = `${textField('name', 'Naam', item.name, 'required maxlength="40"')}${textField('emoji', 'Icoon (emoji)', item.emoji, 'maxlength="4"')}
        <label class="lp-ad-field">Omschrijving<textarea name="description" rows="2" maxlength="300">${escapeHtml(item.description || '')}</textarea></label>
        ${numField('salary', 'Salaris per uitbetaling (€)', item.salary, 'min="0" step="500" required')}${numField('bonus', 'Startbonus (€, optioneel)', item.bonus || 0, 'min="0" step="500"')}${numField('studyCost', 'Opleidingskosten (€, optioneel)', item.studyCost || 0, 'min="0" step="500"')}
        <label class="lp-ad-field">Grappig ontslagbericht (bv. "Je was een dokter, maar je opereerde de verkeerde patiënt.")<textarea name="fireMessage" rows="2" maxlength="220">${escapeHtml(item.fireMessage || '')}</textarea></label>
        <label class="lp-ad-field">Beschikbaar na<select name="requires">${opt('any', 'Beide routes', item.requires)}${opt('study', 'Alleen na studie', item.requires)}${opt('work', 'Alleen na direct werken', item.requires)}</select></label>
        <label class="lp-ad-field">Kleur<input type="color" name="color" value="${/^#[0-9a-f]{6}$/i.test(item.color || '') ? item.color : '#4a90d9'}"></label>${perksEditor(item.perks)}`;
    } else if (list === 'lifeCards') {
      const eff = item.effect || { type: 'none' };
      fields = `${textField('title', 'Titel', item.title, 'required maxlength="50"')}
        <label class="lp-ad-field">Tekst op de kaart (schrijf geen bedrag uit: gebruik {bedrag}, {raise} of {multiplier})<textarea name="description" rows="3" maxlength="300">${escapeHtml(item.description || '')}</textarea></label>
        ${numField('money', 'Geld erbij (+) of eraf (−) (€, veelvoud van 5.000; het bedrag op de kaart komt hier altijd vandaan)', item.money || 0, 'step="5000"')}
        <label class="lp-ad-field">Categorie (kaartontwerp)<select name="category">${Object.entries(statics.lifeCardCategories).map(([k, c]) => opt(k, `${c.emoji} ${c.label}`, item.category)).join('')}</select></label>
        ${textField('emoji', 'Eigen icoon (leeg = van de categorie)', item.emoji, 'maxlength="4"')}
        <label class="lp-ad-field">Eigen kaartkleur<span class="lp-ad-inline"><input type="color" name="color" value="${/^#[0-9a-f]{6}$/i.test(item.color || '') ? item.color : '#8b55c7'}"><label class="lp-ad-check"><input type="checkbox" name="useColor" ${item.color ? 'checked' : ''}> gebruiken</label></span></label>
        ${numField('weight', 'Gewicht (hoe vaak, 1 = normaal)', item.weight ?? 1, 'min="0" step="0.1"')}
        <label class="lp-ad-field">Fase op het bord<select name="stage">${[['any', 'Overal'], ['early', 'Vroeg (5.000-20.000)'], ['mid', 'Midden (20.000-50.000)'], ['late', 'Laat (50.000-100.000)']].map(([k, l]) => opt(k, l, item.stage || 'any')).join('')}</select></label>
        <label class="lp-ad-field">Wanneer mag de kaart voorkomen?<select name="requires">${[['', 'Altijd'], ['career', 'Alleen met een baan'], ['student', 'Alleen als student'], ['married', 'Alleen als je getrouwd bent'], ['partner', 'Alleen met een partner'], ['children', 'Alleen met kinderen'], ['house', 'Alleen met een huis']].map(([k, l]) => opt(k, l, item.requires || '')).join('')}</select></label>
        <label class="lp-ad-field">Schade (de verzekering vergoedt een deel)<select name="damage">${[['', 'Geen schade'], ['house', 'Schade aan huis (alleen met huis)'], ['vehicle', 'Schade aan voertuig']].map(([k, l]) => opt(k, l, item.damage || '')).join('')}</select></label>
        <label class="lp-ad-field">Extra effect<select name="effectType" data-ad="effect-type">${Object.entries(EFFECT_TYPES).map(([k, v]) => opt(k, v.label, eff.type)).join('')}</select></label>
        <div data-effect-fields>${effectFields(eff)}</div>`;
    } else if (list === 'houses') {
      fields = `${textField('name', 'Naam', item.name, 'required maxlength="40"')}${textField('emoji', 'Icoon (emoji)', item.emoji, 'maxlength="4"')}
        <label class="lp-ad-field">Omschrijving<textarea name="description" rows="2" maxlength="300">${escapeHtml(item.description || '')}</textarea></label>
        ${numField('price', 'Koopprijs (€, veelvoud van 5.000)', item.price, 'min="5000" step="5000" required')}${numField('resale', 'Verkoopwaarde (€, leeg = automatisch)', item.resale ?? '', 'min="0" step="5000"')}
        <label class="lp-ad-field">Ingebouwd plaatje<select name="art">${['starter', 'family', 'villa', 'mansion'].map((a) => opt(a, { starter: 'Starterswoning', family: 'Gezinswoning', villa: 'Villa', mansion: 'Landhuis' }[a], item.art)).join('')}</select></label>
        ${numField('mystery', 'Onbekende kaarten (leeg = automatisch: 1 per € 150.000 van de prijs; bij verhuizen krijg je het verschil erbij of af)', item.mystery ?? '', 'min="0" max="12"')}${perksEditor(item.perks)}`;
    } else if (list === 'vehicles') {
      fields = `${textField('name', 'Naam', item.name, 'required maxlength="40"')}${textField('emoji', 'Icoon (emoji)', item.emoji, 'maxlength="4"')}
        <label class="lp-ad-field">Omschrijving<textarea name="description" rows="2" maxlength="300">${escapeHtml(item.description || '')}</textarea></label>
        ${numField('price', 'Koopprijs (€, veelvoud van 5.000)', item.price, 'min="0" step="5000" required')}${numField('resale', 'Inruilwaarde (€, leeg = automatisch)', item.resale ?? '', 'min="0" step="5000"')}
        ${numField('capacity', 'Aantal plekken (1 t/m 6)', item.capacity ?? 6, 'min="1" max="6" required')}
        <label class="lp-ad-field">Ingebouwd plaatje<select name="art">${['mini', 'compact', 'sports', 'minivan', 'motor'].map((a) => opt(a, { mini: 'Mini Cooper', compact: 'Compacte auto', sports: 'Sportwagen', minivan: 'Minivan', motor: 'Motor met zijspan' }[a], item.art)).join('')}</select></label>
        ${numField('mystery', 'Onbekende kaarten bij aankoop (leeg = standaard)', item.mystery ?? '', 'min="0" max="12"')}
        <label class="lp-ad-field lp-ad-check"><input type="checkbox" name="noChildren" ${item.noChildren ? 'checked' : ''}> Geen kinderen mogelijk met dit voertuig (baby-vakjes doen dan niets)</label>
        <label class="lp-ad-field">Plekken van de inzittenden (JSON, geavanceerd; x/y/s in % van het plaatje; 1 = bestuurder, 2 = partner, 3 t/m 6 = kinderen)<textarea name="seats" rows="4" spellcheck="false">${escapeHtml(JSON.stringify(item.seats || [], null, 1))}</textarea></label>${perksEditor(item.perks)}`;
    } else if (list === 'money') {
      fields = `${numField('value', 'Waarde (€)', item.value, `min="1" step="100" required ${isNew ? '' : 'readonly'}`)}${textField('name', 'Naam', item.name, 'maxlength="20"')}${textField('emoji', 'Icoon (emoji)', item.emoji, 'maxlength="4"')}
        <label class="lp-ad-field">Kleur van het ingebouwde biljet<input type="color" name="color" value="${/^#[0-9a-f]{6}$/i.test(item.color || '') ? item.color : '#e8dca8'}"></label>`;
    } else if (list === 'investments') {
      const wheel = (item.wheel || [{ from: 1, to: 5, multiplier: 0.5 }, { from: 6, to: 10, multiplier: 2 }]).map((b) => `${b.from}-${b.to}: ${b.multiplier}`).join('\n');
      fields = `${textField('name', 'Naam', item.name, 'required maxlength="40"')}${textField('emoji', 'Icoon (emoji)', item.emoji, 'maxlength="4"')}
        <label class="lp-ad-field">Omschrijving<textarea name="description" rows="2" maxlength="300">${escapeHtml(item.description || '')}</textarea></label>
        ${numField('cost', 'Inleg (€)', item.cost, 'min="1" step="500" required')}
        <label class="lp-ad-field">Uitkomst<select name="mode">${opt('fixed', 'Vaste waarde', item.wheel ? 'wheel' : 'fixed')}${opt('wheel', 'Rad bepaalt de uitkomst', item.wheel ? 'wheel' : 'fixed')}</select></label>
        ${numField('value', 'Vaste waarde bij het eindvermogen (€)', item.value ?? item.cost, 'min="0" step="500"')}
        <label class="lp-ad-field">Radregels: één per regel, "van-tot: vermenigvuldiger" (bv. 1-3: 0.5)<textarea name="wheelRules" rows="4">${escapeHtml(wheel)}</textarea></label>`;
    }
    return `<form class="lp-ad-form" data-ad-form="item" novalidate>
      <h3>${isNew ? 'Nieuw' : 'Bewerken'}: ${LISTS[list].single}</h3>
      ${imageBlock(list, item, isNew)}
      <div class="lp-ad-fields">${fields}</div>
      <p class="lp-ad-formerr" role="alert"></p>
      <div class="lp-ad-bar"><button type="submit" class="btn btn-primary">💾 Opslaan</button><button type="button" class="btn btn-outline" data-ad="cancel-edit">Annuleren</button></div></form>`;
  }

  function effectFields(eff) {
    const t = EFFECT_TYPES[eff.type || 'none'];
    return t.fields.map((f) => (f.text
      ? `<label class="lp-ad-field">${f.label}<select name="eff_${f.k}">${['any', 'study', 'work'].map((x) => opt(x, x, eff[f.k] || f.def)).join('')}</select></label>`
      : numField(`eff_${f.k}`, f.label, eff[f.k] ?? f.def, `${f.min !== undefined ? `min="${f.min}"` : ''} ${f.max !== undefined ? `max="${f.max}"` : ''}`))).join('');
  }

  // ---- uitlezen van het formulier -----------------------------------------------------
  function readForm(form) {
    const { list, item } = editor;
    const fd = new FormData(form);
    const out = { ...item };
    const get = (k) => fd.get(k);
    const perks = [...form.querySelectorAll('.lp-ad-perkrow')].map((row) => {
      const type = row.querySelector('[data-perk-type]').value;
      const field = PERK_TYPES[type].fields[0];
      return { type, [field]: Number(row.querySelector('[data-perk-value]').value) };
    });
    if (list === 'careers') Object.assign(out, { name: get('name'), emoji: get('emoji'), description: get('description'), salary: Number(get('salary')), bonus: Number(get('bonus') || 0), studyCost: Number(get('studyCost') || 0), fireReason: item.fireReason || '', fireMessage: String(get('fireMessage') || '').trim(), requires: get('requires'), color: get('color'), perks });
    if (list === 'lifeCards') {
      Object.assign(out, { title: get('title'), description: get('description'), money: Number(get('money') || 0), category: get('category'), emoji: get('emoji') || undefined, weight: Number(get('weight') ?? 1), stage: get('stage') || 'any' });
      if (get('damage')) { out.damage = get('damage'); if (get('damage') === 'house') out.requires = 'house'; else if (get('requires')) out.requires = get('requires'); else delete out.requires; } else { delete out.damage; if (get('requires')) out.requires = get('requires'); else delete out.requires; }
      if (get('useColor')) out.color = get('color'); else delete out.color;
      const type = get('effectType');
      if (type === 'none') delete out.effect;
      else { out.effect = { type }; EFFECT_TYPES[type].fields.forEach((f) => { out.effect[f.k] = f.text ? get(`eff_${f.k}`) : Number(get(`eff_${f.k}`)); }); }
    }
    if (list === 'houses') Object.assign(out, { name: get('name'), emoji: get('emoji'), description: get('description'), price: Number(get('price')), resale: get('resale') === '' ? undefined : Number(get('resale')), art: get('art'), mystery: get('mystery') === '' ? undefined : Number(get('mystery')), perks });
    if (list === 'vehicles') {
      let seats = [];
      try { seats = JSON.parse(get('seats') || '[]'); } catch { throw new Error('De plekken (JSON) zijn niet geldig. Haal de tekst weg om de standaardplekken te gebruiken.'); }
      Object.assign(out, { name: get('name'), emoji: get('emoji'), description: get('description'), price: Number(get('price')), resale: get('resale') === '' ? undefined : Number(get('resale')), capacity: Number(get('capacity')), art: get('art'), mystery: get('mystery') === '' ? undefined : Number(get('mystery')), noChildren: fd.get('noChildren') === 'on', seats, perks });
    }
    if (list === 'money') Object.assign(out, { value: Number(get('value')), name: get('name'), emoji: get('emoji'), color: get('color') });
    if (list === 'investments') {
      Object.assign(out, { name: get('name'), emoji: get('emoji'), description: get('description'), cost: Number(get('cost')) });
      if (get('mode') === 'wheel') {
        out.wheel = String(get('wheelRules') || '').split('\n').map((l) => /^\s*(\d+)\s*-\s*(\d+)\s*:\s*([\d.,]+)\s*$/.exec(l)).filter(Boolean).map((m) => ({ from: Number(m[1]), to: Number(m[2]), multiplier: Number(m[3].replace(',', '.')) }));
        delete out.value;
      } else { out.value = Number(get('value')); delete out.wheel; }
    }
    if (isNewItem()) out.id = list === 'money' ? undefined : slug(out.name || out.title);
    return out;
  }
  const isNewItem = () => editor.isNew && editor.list !== 'money';

  // ---- opslaan van een item --------------------------------------------------------------
  async function saveItem(form) {
    const err = form.querySelector('.lp-ad-formerr');
    err.textContent = '';
    const { list, isNew } = editor;
    let draft;
    try { draft = readForm(form); } catch (e) { err.textContent = e.message; return; }
    if (isNew && list !== 'money') {
      let id = draft.id || 'item';
      const taken = new Set(current(list).map((x) => String(x.id)));
      let n = 2; const base = id;
      while (taken.has(id)) { id = `${base}-${n}`; n += 1; }
      draft.id = id;
    }
    if (isNew && list === 'money' && current('money').some((m) => m.value === draft.value)) { err.textContent = 'Dit biljet bestaat al.'; return; }
    const res = sanitizeItem(list, draft);
    if (!res.item) { err.textContent = res.error; return; }
    const key = keyOf(list);
    const id = res.item[key];
    const next = structuredClone(overrides);
    const L = next.lists[list];
    L.removed = L.removed.filter((x) => String(x) !== String(id));
    L.upsert = L.upsert.filter((x) => String(x[key]) !== String(id));
    const def = defaultContent[list].find((x) => String(x[key]) === String(id));
    if (!def || !same(sanitizeItem(list, def).item, res.item)) L.upsert.push(res.item);
    if (await persist(next)) { editor = null; render(); } else err.textContent = message;
  }

  async function removeItem(list, id) {
    const key = keyOf(list);
    const next = structuredClone(overrides);
    const L = next.lists[list];
    L.upsert = L.upsert.filter((x) => String(x[key]) !== String(id));
    if (isDefault(list, id) && !L.removed.map(String).includes(String(id))) L.removed.push(id);
    await persist(next, 'Verwijderd ✓');
    render();
  }

  // ---- tekenen ----------------------------------------------------------------------------
  function render() {
    const scroll = container.querySelector('.lp-ad-body')?.scrollTop || 0;
    const loggedNote = store.remote ? '' : 'De Worker is nog niet gekoppeld: wijzigingen worden alleen in deze browser bewaard.';
    container.innerHTML = `
      <div class="lp-ad-panel" role="dialog" aria-modal="true" aria-label="Beheer van Levenspech">
        <header class="lp-ad-head"><h2>⚙️ Beheer</h2><p class="lp-ad-note">${loggedNote}</p>
          <span class="lp-ad-headtools"><button type="button" class="btn btn-outline btn-sm" data-ad="export" title="Download al je aanpassingen">⬇️ Export</button>
          <label class="btn btn-outline btn-sm lp-ad-file">⬆️ Import<input type="file" accept="application/json" data-ad="import"></label>
          <button type="button" class="btn btn-primary btn-sm" data-ad="close">Sluiten ✕</button></span></header>
        <nav class="lp-ad-tabs" role="tablist">${TABS.map(([k, label]) => `<button type="button" role="tab" class="lp-chip" data-ad="tab" data-tab="${k}" aria-pressed="${tab === k}">${label}</button>`).join('')}</nav>
        <p class="lp-ad-msg ${messageError ? 'lp-ad-err' : ''}" role="status" aria-live="polite">${escapeHtml(message)}</p>
        <div class="lp-ad-body">${editor ? editorHtml() : tab === 'rules' ? rulesTab() : tab === 'images' ? imagesTab() : listTab(tab)}</div>
      </div>`;
    container.querySelector('.lp-ad-body').scrollTop = scroll;
  }

  // ---- gebeurtenissen -----------------------------------------------------------------------
  container.onclick = async (e) => {
    const b = e.target.closest('[data-ad]');
    if (!b || b.tagName === 'INPUT' || b.tagName === 'SELECT') return;
    const act = b.dataset.ad;
    const list = b.dataset.list;
    const id = b.dataset.id;
    if (busy) return;
    if (act === 'close') { unsub(); container.onclick = null; container.onchange = null; container.onsubmit = null; onClose(); return; }
    if (act === 'tab') { tab = b.dataset.tab; editor = null; message = ''; if (tab === 'images' && assetsEnabled()) refreshAssets(allSlots()); render(); return; }
    if (act === 'new') {
      const blank = {
        careers: { name: '', emoji: '💼', description: '', salary: 30000, bonus: 0, requires: 'any', perks: [] },
        lifeCards: { title: '', description: '', money: 0, category: 'fun', weight: 1 },
        houses: { name: '', emoji: '🏠', description: '', price: 100000, art: 'family', perks: [] },
        vehicles: { name: '', emoji: '🚗', description: '', price: 15000, capacity: 6, art: 'family', seats: defaultContent.vehicles[1].seats, perks: [] },
        money: { value: 200, name: '', emoji: '💶', color: '#e8dca8' },
        investments: { name: '', emoji: '📈', description: '', cost: 10000, value: 11000 },
      }[list];
      editor = { list, item: blank, isNew: true }; render(); return;
    }
    if (act === 'edit') { editor = { list, item: structuredClone(current(list).find((x) => String(x[keyOf(list)]) === id)), isNew: false }; render(); return; }
    if (act === 'cancel-edit') { editor = null; render(); return; }
    if (act === 'delete') {
      const it = current(list).find((x) => String(x[keyOf(list)]) === id);
      if (!window.confirm(`“${titleOf(list, it)}” verwijderen?${isDefault(list, id) ? ' (Het is een standaard-item: je kunt het later terugzetten.)' : ''}`)) return;
      await removeItem(list, id); return;
    }
    if (act === 'restore') { const next = structuredClone(overrides); next.lists[list].upsert = next.lists[list].upsert.filter((x) => String(x[keyOf(list)]) !== id); await persist(next, 'Standaardwaarden hersteld ✓'); render(); return; }
    if (act === 'unhide') { const next = structuredClone(overrides); next.lists[list].removed = next.lists[list].removed.filter((x) => String(x) !== id); await persist(next, 'Teruggezet ✓'); render(); return; }
    if (act === 'rules-reset') { if (!window.confirm('Alle regels terugzetten naar de standaardwaarden?')) return; const next = structuredClone(overrides); next.rules = {}; await persist(next, 'Regels hersteld ✓'); render(); return; }
    if (act === 'add-perk') { const holder = container.querySelector('[data-perks]'); holder.insertAdjacentHTML('beforeend', perkRow({ type: 'paydayExtra', amount: 1000 }, holder.children.length)); return; }
    if (act === 'del-perk') { b.closest('.lp-ad-perkrow').remove(); return; }
    if (act === 'delimg') {
      if (!window.confirm(`Bestand ${b.dataset.key} verwijderen? Het spel gebruikt dan weer het ingebouwde plaatje.`)) return;
      try { busy = true; await deleteImage(b.dataset.key); say('Plaatje verwijderd ✓'); } catch (err) { say(`Verwijderen mislukt: ${err.message}`, true); } finally { busy = false; }
      render(); return;
    }
    if (act === 'export') {
      const blob = new Blob([JSON.stringify(overrides, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'levenspech-aanpassingen.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
  };

  container.onchange = async (e) => {
    const t = e.target;
    const act = t.dataset?.ad;
    if (act === 'effect-type') {
      const holder = container.querySelector('[data-effect-fields]');
      holder.innerHTML = effectFields({ type: t.value });
      return;
    }
    if (t.matches('[data-perk-type]')) { const row = t.closest('.lp-ad-perkrow'); row.querySelector('[data-perk-value]').value = ''; return; }
    if (act === 'upload' && t.files?.[0]) {
      try { busy = true; say('Uploaden…'); await uploadForSlot(t.dataset.slot, t.files[0]); say('Plaatje opgeslagen ✓'); } catch (err) { say(`Uploaden mislukt: ${err.message}`, true); } finally { busy = false; }
      render(); return;
    }
    if (act === 'upload-lib' && t.files?.[0]) {
      try { busy = true; say('Uploaden…'); const key = await uploadNamed('', t.files[0]); say(`Opgeslagen als ${key} ✓`); } catch (err) { say(`Uploaden mislukt: ${err.message}`, true); } finally { busy = false; }
      render(); return;
    }
    if (act === 'assign') {
      if (!t.value) return;
      try { busy = true; await assignImage(t.dataset.slot, t.value === '__none' ? null : t.value); say('Gekoppeld ✓'); } catch (err) { say(`Koppelen mislukt: ${err.message}`, true); } finally { busy = false; }
      render(); return;
    }
    if (act === 'import' && t.files?.[0]) {
      try {
        const raw = JSON.parse(await t.files[0].text());
        const next = normalizeOverrides(raw);
        mergeContent(next); // moet zonder fouten kunnen
        if (!window.confirm('Alle huidige aanpassingen vervangen door dit bestand?')) return;
        await persist(next, 'Geïmporteerd ✓');
      } catch (err) { say(`Importeren mislukt: ${err.message}`, true); }
      render();
    }
  };

  container.onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target;
    if (form.dataset.adForm === 'item') { await saveItem(form); return; }
    if (form.dataset.adForm === 'rules') {
      const base = defaultContent.gameRules;
      const next = structuredClone(overrides);
      next.rules = {};
      const fd = new FormData(form);
      RULE_FIELDS.flatMap(([, f]) => f).forEach(([path, , type]) => {
        const keys = path.split('.');
        let val;
        if (type === 'b') val = fd.get(path) === 'on';
        else if (type === 'list') val = String(fd.get(path) || '').split(/[,;\s]+/).filter(Boolean).map(Number).filter(Number.isFinite);
        else { const raw = fd.get(path); if (raw === '' || raw === null) return; val = Number(raw); if (!Number.isFinite(val)) return; }
        if (type === 'list' && !val.length) return;
        if (same(val, getPath(base, path))) return;
        let o = next.rules;
        keys.slice(0, -1).forEach((k) => { o[k] = o[k] || {}; o = o[k]; });
        o[keys[keys.length - 1]] = val;
      });
      if (await persist(next, 'Regels opgeslagen ✓')) render();
    }
  };

  render();
  if (assetsEnabled()) refreshAssets(allSlots());
}
