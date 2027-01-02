/* =================================================================
   COCKTAILS — OPHALEN IN JE EIGEN BROWSER (tools/cocktails-browser-export.js)
   -----------------------------------------------------------------
   Zelfde aanpak als tools/ah-browser-export.js: dit script draait IN JE
   BROWSER, op 24cocktails.com zelf (zelfde website = geen CORS-problemen, en
   een gewone browser van een gewone thuisverbinding wordt niet als bot
   behandeld). Het haalt rustig, met pauzes, één aanvraag tegelijk op:

     Fase 1  De catalogus (/catalog, alle pagina's)  -> naam, basisspirit, alcohol-%
     Fase 2  De filterpagina's die NIET op de receptpagina staan
             (categorie, familie, techniek, dieet, kleur)  -> welke cocktails erbij horen
     Fase 3  Elke cocktail zelf (/cocktail/<slug>)  -> alleen wat de pagina gebruikt:
             naam, beschrijving, verhaal, methode/glas/ijs/garnering, ingrediënten met
             hoeveelheden, bereiding, tips van de barman, variaties, gerelateerde
             cocktails en de afbeeldingen (stap 1 t/m 4, stap 4 = de afgewerkte drink).

   WAAROM ZO weinig? 7000+ cocktails: een aanvraag minder per cocktail scheelt uren.
   De catalogus geeft al naam/basis/alcohol, de filterpagina's geven de categorieën;
   alleen de receptpagina zelf wordt per cocktail geladen. Afbeeldingen worden NIET
   gedownload, alleen hun adres bewaard (de site toont ze rechtstreeks van 24cocktails.com).

   RESUMEREN: alles wat binnen is staat in IndexedDB van dit tabblad (site-data van
   24cocktails.com). Sluit je het tabblad of valt de stroom uit? Plak het script later
   opnieuw: het gaat verder waar het bleef. Wissen en helemaal opnieuw: cocktailReset().

   STOPPEN: klik op "Stop en bewaar" of typ cocktailStop(). Wat dan binnen is wordt
   alsnog opgeslagen als bestand; de dev-pagina kan een gedeeltelijk bestand ook importeren.

   HULP BIJ PROBLEMEN: cocktailDebug('negroni') laat in de console zien hoe één
   receptpagina wordt gelezen (welke koppen, welke afbeeldingen, wat eruit komt).

   Niet zelf plakken: dev.html maakt de complete tekst voor je (met opties) en heeft
   een "Kopieer"-knop. Opties staan in window.__COCKTAIL_OPTIONS (zie OPTIONS hieronder).
   ================================================================= */
(async () => {
  'use strict';

  // =================================================================
  // 1. TEKST- EN HULPFUNCTIES (zuiver; ook getest in Node met jsdom)
  // =================================================================

  const cleanText = (value) => String(value == null ? '' : value).replace(/[\u00a0\u200b]/g, ' ').replace(/\s+/g, ' ').trim();
  const stripEnd = (value) => cleanText(value).replace(/[\s,;.]+$/, '').trim();

  function titleFromSlug(slug) {
    const clean = String(slug || '').replace(/[_-]+/g, ' ').trim();
    return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : 'Cocktail';
  }

  function slugFromHref(href) {
    const match = String(href || '').match(/\/cocktail\/([^/?#]+)/i);
    if (!match) return null;
    let slug = match[1];
    try { slug = decodeURIComponent(slug); } catch { /* laat zoals het is */ }
    slug = slug.trim().toLowerCase();
    return /^[\p{L}\p{N}_-]{1,120}$/u.test(slug) ? slug : null;
  }

  // ---- Hoeveelheden --------------------------------------------------
  const FRACTION_VALUES = { '⅛': 1 / 8, '¼': 1 / 4, '⅓': 1 / 3, '⅜': 3 / 8, '½': 1 / 2, '⅝': 5 / 8, '⅔': 2 / 3, '¾': 3 / 4, '⅞': 7 / 8 };
  const NUM = '(?:\\d+\\s*[⅛¼⅓⅜½⅝⅔¾⅞]|[⅛¼⅓⅜½⅝⅔¾⅞]|\\d+\\s*\\/\\s*\\d+|\\d+(?:[.,]\\d+)?)';
  const UNIT = '(?:fl\\.?\\s*oz|ml|cl|dl|oz|tsp|tbsp|teaspoons?|tablespoons?|dash(?:es)?|drops?|pieces?|pcs|slices?|wedges?|leaf|leaves|sprigs?|bar\\s?spoons?|splash(?:es)?|pinch(?:es)?|cubes?|twists?|scoops?|parts?|whole|cups?)';
  const MEASURE_RE = new RegExp(`^(${NUM})\\s*(${UNIT})?\\b\\.?$`, 'i');
  const UNIT_CANON = { 'fl oz': 'oz', 'fl.oz': 'oz', 'fl. oz': 'oz', floz: 'oz', teaspoon: 'tsp', teaspoons: 'tsp', tablespoon: 'tbsp', tablespoons: 'tbsp', dashes: 'dash', drops: 'drop', pieces: 'piece', pcs: 'piece', slices: 'slice', wedges: 'wedge', leaves: 'leaf', sprigs: 'sprig', 'bar spoon': 'barspoon', 'bar spoons': 'barspoon', barspoon: 'barspoon', barspoons: 'barspoon', splashes: 'splash', pinches: 'pinch', cubes: 'cube', twists: 'twist', scoops: 'scoop', parts: 'part', cups: 'cup', whole: 'piece' };

  function parseNumber(text) {
    const t = String(text).trim();
    let m = t.match(/^(\d+)\s*([⅛¼⅓⅜½⅝⅔¾⅞])$/);
    if (m) return parseInt(m[1], 10) + FRACTION_VALUES[m[2]];
    m = t.match(/^([⅛¼⅓⅜½⅝⅔¾⅞])$/);
    if (m) return FRACTION_VALUES[m[1]];
    m = t.match(/^(\d+)\s*\/\s*(\d+)$/);
    if (m && parseInt(m[2], 10) > 0) return parseInt(m[1], 10) / parseInt(m[2], 10);
    const n = parseFloat(t.replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }

  /** "1⅔ oz" / "30 ml" / "2 dashes" / "1" -> { qty, unit } (unit canoniek, kleine letters) of null. */
  function parseMeasure(text) {
    const m = cleanText(text).match(MEASURE_RE);
    if (!m) return null;
    const qty = parseNumber(m[1]);
    if (qty === null) return null;
    let unit = (m[2] || '').toLowerCase().replace(/\s+/g, ' ');
    unit = UNIT_CANON[unit] || unit;
    return { qty, unit: unit || 'piece' };
  }

  /** Zet een lijst maten ("1 oz", "30 ml") om in { qty, unit, ml }. ml wordt zo mogelijk uit cl/dl/ml gehaald. */
  function combineMeasures(measures) {
    let ml = null;
    let other = null;
    for (const me of measures) {
      if (!me) continue;
      if (me.unit === 'ml') ml = ml === null ? me.qty : ml;
      else if (me.unit === 'cl') ml = ml === null ? me.qty * 10 : ml;
      else if (me.unit === 'dl') ml = ml === null ? me.qty * 100 : ml;
      else if (!other) other = me;
    }
    return { qty: other ? other.qty : null, unit: other ? other.unit : null, ml };
  }

  const NOTE_RE = /^(?:to taste|top(?:ped)?(?: up| off| with)?|as needed|a (?:few|little|splash|bit)|optional|for garnish|garnish)$/i;

  /**
   * Eén ingrediëntregel van de site -> { name, qty, unit, ml, note?, raw }.
   * Herkent o.a. "Gin, 1 oz (30 ml)", "Olive, 1 piece", "30 ml Gin", "1 oz (30 ml) Gin",
   * "Gin (30 ml)", "Gin 30 ml", "Soda water, top up". Onbekend -> alleen de naam.
   */
  function parseIngredientLine(text) {
    const raw = stripEnd(text);
    if (!raw) return null;
    const result = (name, measures, note) => {
      const c = combineMeasures(measures);
      const out = { name: stripEnd(name), qty: c.qty, unit: c.unit, ml: c.ml, raw };
      if (note) out.note = note;
      return out.name ? out : null;
    };
    const measuresIn = (chunk) => {
      const parts = [];
      const paren = /\(([^)]*)\)/g;
      let rest = chunk;
      let pm;
      while ((pm = paren.exec(chunk)) !== null) parts.push(pm[1]);
      rest = chunk.replace(/\([^)]*\)/g, ' ');
      parts.unshift(rest);
      return parts.map((p) => parseMeasure(cleanText(p))).filter(Boolean);
    };

    // A) "Naam, hoeveelheid (hoeveelheid)"
    let m = raw.match(/^(.+?),\s*(.+)$/);
    if (m) {
      const ms = measuresIn(m[2]);
      if (ms.length) return result(m[1], ms);
      if (NOTE_RE.test(cleanText(m[2]))) return result(m[1], [], cleanText(m[2]).toLowerCase());
    }
    // B) "hoeveelheid (hoeveelheid) Naam"
    m = raw.match(new RegExp(`^(${NUM}\\s*${UNIT}?\\b\\.?(?:\\s*\\([^)]*\\))?)\\s+(?:of\\s+)?(.+)$`, 'i'));
    if (m) {
      const ms = measuresIn(m[1]);
      if (ms.length && /[A-Za-z]/.test(m[2])) return result(m[2], ms);
    }
    // C) "Naam - hoeveelheid" / "Naam: hoeveelheid"
    m = raw.match(/^(.+?)\s*[-–—:]\s+(.+)$/);
    if (m) {
      const ms = measuresIn(m[2]);
      if (ms.length) return result(m[1], ms);
    }
    // D) "Naam (hoeveelheid)"
    m = raw.match(/^(.+?)\s*\(([^)]*\d[^)]*)\)\s*$/);
    if (m) {
      const ms = measuresIn(`(${m[2]})`);
      if (ms.length) return result(m[1], ms);
    }
    // E) "Naam 30 ml"
    m = raw.match(new RegExp(`^(.+?)\\s+(${NUM}\\s*${UNIT}\\.?)$`, 'i'));
    if (m) {
      const ms = measuresIn(m[2]);
      if (ms.length) return result(m[1], ms);
    }
    return { name: raw, qty: null, unit: null, ml: null, raw };
  }

  // ---- Documenttekst als regels ---------------------------------------
  // Een receptpagina wordt platgeslagen tot een lijst van koppen en tekstregels
  // (met de links die in die regel staan). Alles hieronder werkt op die lijst en
  // niet op class-namen: zo blijft het werken als de opmaak van de site verandert,
  // zolang de koppen ("Preparation", "Variations", ...) hetzelfde heten.

  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'HEAD', 'IFRAME', 'NAV', 'FOOTER', 'BUTTON', 'SELECT', 'OPTION']);
  const BLOCK_TAGS = new Set(['ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'DD', 'DETAILS', 'DIV', 'DL', 'DT', 'FIELDSET', 'FIGCAPTION', 'FIGURE', 'FORM', 'HEADER', 'HR', 'LI', 'MAIN', 'OL', 'P', 'PRE', 'SECTION', 'SUMMARY', 'TABLE', 'TBODY', 'TD', 'TFOOT', 'TH', 'THEAD', 'TR', 'UL']);

  const SECTION_DEFS = [
    { key: 'ingredients', re: /^ingredients?(?:\s+for\b.*)?$/i },
    { key: 'steps', re: /^(?:preparation|how to make(?: it)?|how to prepare(?: it)?|instructions?|directions?|method of preparation|recipe steps?)$/i },
    { key: 'tips', re: /^(?:bartender'?s?\s+tips?|tips?(?:\s*(?:&|and)\s*tricks)?|pro tips?|getting it right|tips from the bartender)$/i },
    { key: 'variations', re: /^(?:variations?|variants?|twists?)(?:\s+(?:of|on)\b.*)?$/i },
    { key: 'related', re: /^(?:related(?:\s+(?:recipes|cocktails|drinks))?|you might also like|similar(?:\s+(?:cocktails|recipes))?)$/i },
    { key: 'story', re: /^(?:the\s+)?(?:story|history|origin)$/i },
    { key: 'sameBase', re: /^same base$/i },
    { key: 'sameMethod', re: /^same method$/i },
    { key: 'sameGlass', re: /^same glass$/i },
    { key: 'more', re: /^(?:more cocktails|popular(?:\s+cocktails)?)$/i },
    { key: 'other', re: /^(?:how it tastes|taste|holidays?|occasions?|serving|nutrition|faq|frequently asked questions|comments|reviews?|about)$/i },
  ];
  function sectionKey(title) {
    const t = stripEnd(title).replace(/:$/, '');
    const def = SECTION_DEFS.find((d) => d.re.test(t));
    return def ? def.key : null;
  }

  function linearize(doc) {
    const tokens = [];
    let buf = '';
    let links = [];
    let liDepth = 0;
    const flush = () => {
      const text = cleanText(buf);
      if (text) tokens.push({ type: 'line', text, li: liDepth > 0, links });
      buf = '';
      links = [];
    };
    const walk = (node) => {
      if (node.nodeType === 3) { buf += node.nodeValue; return; }
      if (node.nodeType !== 1) return;
      const tag = String(node.tagName).toUpperCase();
      if (SKIP_TAGS.has(tag)) return;
      if (node.hasAttribute && (node.hasAttribute('hidden') || node.getAttribute('aria-hidden') === 'true')) return;
      const cls = (node.getAttribute && node.getAttribute('class')) || '';
      // Knoppen-/hulpblokken van de site ("Scale this recipe", "Calculate alcohol content", ...) horen nergens bij.
      if (/(?:^|\s)(?:noprint|recipe-actions)(?:\s|$)/.test(cls)) return;
      // Het korte verhaaltje ("Italian Bitters: gin, Campari, and vermouth") is geen bereidingsstap.
      if (/(?:^|\s)story(?:\s|$)/.test(cls) && !/^H[1-6]$/.test(tag)) {
        flush();
        const text = cleanText(node.textContent);
        if (text) tokens.push({ type: 'line', text, li: false, links: [], storyEl: true });
        return;
      }
      if (/^H[1-6]$/.test(tag)) {
        flush();
        const text = cleanText(node.textContent);
        if (text) tokens.push({ type: 'h', level: Number(tag[1]), text });
        return;
      }
      if (tag === 'BR') { flush(); return; }
      const block = BLOCK_TAGS.has(tag);
      if (block) flush();
      if (tag === 'LI') liDepth += 1;
      if (tag === 'A') {
        const href = node.getAttribute('href');
        if (href) links.push({ href, text: cleanText(node.textContent) });
      }
      for (const child of Array.from(node.childNodes)) walk(child);
      if (tag === 'LI') { flush(); liDepth -= 1; }
      else if (block) flush();
    };
    walk(doc.body || doc.documentElement);
    flush();

    // Een korte regel die precies een bekende koptitel is ("Preparation") telt als kop,
    // ook als de site er geen <h2> van maakt.
    tokens.forEach((t, i) => {
      if (t.type === 'line' && !t.li && t.text.length <= 40 && sectionKey(t.text)) tokens[i] = { type: 'h', level: 3, text: t.text, pseudo: true };
    });
    return tokens;
  }

  function buildSections(tokens) {
    const sections = [{ key: 'preamble', title: '', level: 0, tokens: [] }];
    let cur = sections[0];
    sections.storyEls = [];
    for (const t of tokens) {
      if (t.storyEl) { sections.storyEls.push(t.text); continue; }
      if (t.type !== 'h') { cur.tokens.push(t); continue; }
      const key = sectionKey(t.text);
      if (!key && cur.level && t.level > cur.level && cur.key !== 'preamble') {
        // Onbekende subkop binnen een bekende sectie (bv. de naam van een variatie): hoort erbij.
        cur.tokens.push({ type: 'line', text: t.text, li: false, links: [], sub: true });
        continue;
      }
      cur = { key: key || 'unknown', title: t.text, level: t.level, tokens: [] };
      sections.push(cur);
    }
    return sections;
  }

  const sectionOf = (sections, key) => sections.find((s) => s.key === key) || null;
  const linesOf = (section) => (section ? section.tokens.filter((t) => t.type === 'line') : []);

  // ---- Feiten: Method / Glass / Ice / Garnish ------------------------------
  const FACT_LABELS = { method: 'Method', glass: 'Glass', ice: 'Ice', garnish: 'Garnish', abv: 'ABV' };

  function extractFacts(sections) {
    const pool = [];
    sections.forEach((s) => {
      if (['steps', 'tips', 'variations', 'related', 'story', 'sameBase', 'sameMethod', 'sameGlass', 'more'].includes(s.key)) return;
      if (s.title) pool.push(s.title); // soms is "Method" zelf een kopje
      s.tokens.forEach((t) => { if (t.type === 'line') pool.push(t.text); });
    });
    // Staan meerdere feiten in één regel ("Method stir Glass coupe")? Knip ze bij elk label.
    for (let i = pool.length - 1; i >= 0; i -= 1) {
      if (!/^(?:Method|Glass|Ice|Garnish|ABV)\b/.test(pool[i])) continue;
      const parts = pool[i].split(/\s+(?=(?:Method|Glass|Garnish|ABV)\b)/);
      if (parts.length > 1) pool.splice(i, 1, ...parts);
    }
    const facts = {};
    const used = new Set();
    const labels = Object.entries(FACT_LABELS);
    for (let i = 0; i < pool.length; i += 1) {
      if (used.has(i)) continue;
      const line = pool[i];
      for (const [key, label] of labels) {
        if (facts[key]) continue;
        const colon = line.match(new RegExp(`^${label}\\s*[:：]\\s*(.+)$`, 'i'));
        if (colon) { facts[key] = stripEnd(colon[1]); break; }
        if (new RegExp(`^${label}\\s*[:：]?$`, 'i').test(line)) {
          const next = pool[i + 1];
          if (next && !labels.some(([, l]) => new RegExp(`^${l}\\s*[:：]?$`, 'i').test(next))) {
            facts[key] = stripEnd(next);
            used.add(i + 1);
          }
          break;
        }
        if (key !== 'ice' && line.length <= 80) {
          const inline = line.match(new RegExp(`^${label}\\s+(?!(?:with|the|a|an|your|each|and|using|in|into)\\b)(.{1,70})$`, 'i'));
          if (inline) { facts[key] = stripEnd(inline[1]); break; }
        }
        if (key === 'ice' && line.length <= 80) {
          const inline = line.match(/^Ice\s+(Ice\b.{0,50}|No ice|None|Crushed.{0,30}|Cubed.{0,30})$/i);
          if (inline) { facts.ice = stripEnd(inline[1]); break; }
        }
      }
    }
    return facts;
  }

  function normalizeMethod(text) {
    const t = String(text || '').toLowerCase();
    for (const m of ['blend', 'build', 'layer', 'muddle', 'shake', 'stir']) if (t.includes(m)) return m;
    return t.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
  }

  // ---- Bereiding, ingrediënten ---------------------------------------------
  function parseSteps(section) {
    const steps = [];
    const lines = linesOf(section);
    const listed = lines.filter((t) => t.li); // staat er een echte stappenlijst, dan is al het andere geen stap
    for (const t of listed.length ? listed : lines) {
      let text = t.text;
      if (/^(?:last\s+)?(?:updated|published)\b|instagram|@24cocktails/i.test(text)) continue;
      if (/^\d{1,2}[.)]?$/.test(text)) continue; // los stapnummer: de tekst staat op de volgende regel
      text = text.replace(/^\d{1,2}[.)]?\s+/, '');
      text = stripEnd(text) ? cleanText(text) : '';
      if (!text) continue;
      if (/^(print|share|save|copy|scale|servings?)\b/i.test(text) && text.length < 20) continue;
      steps.push(text.slice(0, 600));
      if (steps.length >= 20) break;
    }
    return steps;
  }

  const VERB_PREFIX_RE = /^(?:.*\b(?:in|into|with|add|pour|to|of|over|using|use|top|float|combine|mix|stir|shake|muddle|squeeze|drop|put|place|measure|fill)\s+)+/i;
  function ingredientsFromSteps(steps) {
    const out = [];
    const seen = new Set();
    for (const step of steps) {
      const re = /([^(),]+?)\s*\((\d+(?:[.,]\d+)?)\s*ml\)/gi;
      let m;
      while ((m = re.exec(step)) !== null) {
        let name = cleanText(m[1]).replace(/^(?:and|&)\s+/i, '');
        name = name.replace(VERB_PREFIX_RE, '').replace(/^(?:the|a|an|some)\s+/i, '');
        name = stripEnd(name);
        if (!name || name.length > 50 || !/[A-Za-z]/.test(name)) continue;
        const key = name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ name: name.charAt(0).toUpperCase() + name.slice(1), qty: null, unit: null, ml: parseFloat(m[2].replace(',', '.')), raw: `${name} (${m[2]} ml)` });
      }
    }
    return out;
  }

  function parseIngredients(sections, steps) {
    const fromSection = [];
    for (const t of linesOf(sectionOf(sections, 'ingredients'))) {
      if (t.sub || t.text.length > 120 || /^(?:ingredients?|you will need|serves?)\b/i.test(t.text)) continue;
      const ing = parseIngredientLine(t.text);
      if (ing && /[A-Za-z]/.test(ing.name)) fromSection.push(ing);
      if (fromSection.length >= 30) break;
    }
    if (fromSection.length) return { list: fromSection, source: 'section' };

    // Geen kop "Ingredients": zoek regels die er precies uitzien als "Gin, 1 oz (30 ml)".
    const scan = [];
    sections.forEach((s) => {
      if (['tips', 'variations', 'related', 'story', 'sameBase', 'sameMethod', 'sameGlass', 'more', 'steps'].includes(s.key)) return;
      s.tokens.forEach((t) => {
        if (t.type === 'line' && t.text.length <= 90 && /^[A-Za-z][^,()]{1,50},\s*[^,]*\d[^,]*$/.test(t.text) && /(?:ml|oz|cl|dash|piece|slice|drop|tsp|tbsp|leaf|leaves|sprig)\b/i.test(t.text)) {
          const ing = parseIngredientLine(t.text);
          if (ing) scan.push(ing);
        }
      });
    });
    if (scan.length >= 2) return { list: scan.slice(0, 30), source: 'scan' };

    const derived = ingredientsFromSteps(steps);
    return { list: derived, source: derived.length ? 'steps' : 'none' };
  }

  const BASE_WORDS = {
    gin: /\bgin\b/i, rum: /\b(?:rum|cacha[cç]a|rhum)\b/i, vodka: /\bvodka\b/i, tequila: /\b(?:tequila|mezcal)\b/i,
    whiskey: /\b(?:whisk(?:e)?y|bourbon|rye|scotch|malt)\b/i, brandy: /\b(?:brandy|cognac|calvados|armagnac|pisco|grappa)\b/i,
  };

  function pickMainIngredient(ingredients, baseSlug) {
    if (!ingredients.length) return '';
    const re = BASE_WORDS[baseSlug];
    if (re) {
      const hit = ingredients.find((i) => re.test(i.name));
      if (hit) return hit.name;
    }
    const volume = (i) => (Number.isFinite(i.ml) ? i.ml : (i.unit === 'oz' && Number.isFinite(i.qty) ? i.qty * 30 : 0));
    let best = ingredients[0];
    ingredients.forEach((i) => { if (volume(i) > volume(best)) best = i; });
    return best.name;
  }

  // ---- Tips, variaties, gerelateerd -----------------------------------------
  function parseTips(section) {
    return linesOf(section).map((t) => stripEnd(t.text)).filter((t) => t.length > 3).map((t) => t.slice(0, 400)).slice(0, 8);
  }

  function parseVariations(section) {
    const lines = linesOf(section);
    const out = [];
    for (let i = 0; i < lines.length && out.length < 8; i += 1) {
      const t = lines[i];
      if (t.sub) {
        const next = lines[i + 1] && !lines[i + 1].sub ? lines[i + 1].text : '';
        out.push({ name: cleanText(t.text).slice(0, 80), text: stripEnd(next).slice(0, 400) });
        if (next) i += 1;
        continue;
      }
      const m = t.text.match(/^(.{2,80}?)\s*(?:—|–|\s-\s|:)\s+(.+)$/);
      if (m) out.push({ name: cleanText(m[1]), text: stripEnd(m[2]).slice(0, 400) });
      else if (t.text.length > 3) out.push({ name: '', text: stripEnd(t.text).slice(0, 400) });
    }
    return out;
  }

  function parseRelated(sections, selfSlug) {
    const pick = (section) => {
      const slugs = [];
      (section ? section.tokens : []).forEach((t) => (t.links || []).forEach((l) => {
        const s = slugFromHref(l.href);
        if (s && s !== selfSlug && !slugs.includes(s)) slugs.push(s);
      }));
      return slugs;
    };
    for (const key of ['related', 'sameBase', 'more', 'sameMethod', 'sameGlass']) {
      const slugs = pick(sectionOf(sections, key));
      if (slugs.length) return slugs.slice(0, 6);
    }
    return [];
  }

  // ---- Afbeeldingen ------------------------------------------------------------
  const IMAGE_EXT_RE = /\.(?:jpe?g|png|webp|avif)(?:[?#].*)?$/i;
  const IMAGE_SKIP_RE = /(?:^|[/_.-])(?:pins?_ai|printables?|posters?|icons?|logo|sprites?|avatars?|flags?|badges?|social|favicon|placeholder|banner|ads?)(?:[/_.-]|$)/i;

  function largestFromSrcset(srcset) {
    let best = null;
    let bestW = -1;
    String(srcset || '').split(',').forEach((part) => {
      const bits = part.trim().split(/\s+/);
      if (!bits[0]) return;
      const w = bits[1] ? parseFloat(bits[1]) : 0;
      if (w >= bestW) { best = bits[0]; bestW = w; }
    });
    return best;
  }

  // De site zet de foto's van een cocktail in een rij miniaturen:
  //   <button class="thumb" onclick="swapPhoto(this,'/steps2/daiquiri-1.jpg')"> ... (stap 1, 2, 3)
  //   <button class="thumb" onclick="swapPhoto(this,'/photo_web/daiquiri.jpg')"> ...  (4 = klaar)
  //   <button id="slidebtn" onclick="playSteps('/steps2/daiquiri-1.jpg|/steps2/daiquiri-2.jpg|/steps2/daiquiri-3.jpg|/photo_web/daiquiri.jpg')">
  // Die knoppen bevatten de volledige foto's in de juiste volgorde (de <img> is maar een kleine versie
  // en mist soms). Dit is dus de betrouwbaarste bron; de gok-methode hieronder is de terugval.
  function imagesFromPhotoButtons(doc, pageUrl) {
    const toUrl = (raw) => {
      try {
        const u = new URL(String(raw).trim(), pageUrl);
        if (u.protocol === 'http:') u.protocol = 'https:';
        return u.protocol === 'https:' && IMAGE_EXT_RE.test(u.pathname) ? u.href : '';
      } catch { return ''; }
    };
    const dedupe = (list) => { const seen = new Set(); return list.filter((u) => u && !seen.has(u) && seen.add(u)); };
    let list = [];
    doc.querySelectorAll('[onclick*="playSteps"]').forEach((el) => {
      if (list.length) return;
      const m = (el.getAttribute('onclick') || '').match(/playSteps\(\s*['"]([^'"]+)['"]/);
      if (m) list = dedupe(m[1].split('|').map(toUrl));
    });
    const swaps = [];
    doc.querySelectorAll('[onclick*="swapPhoto"]').forEach((el) => {
      const m = (el.getAttribute('onclick') || '').match(/swapPhoto\([^,]+,\s*['"]([^'"]+)['"]/);
      if (m) swaps.push(toUrl(m[1]));
    });
    const fromSwaps = dedupe(swaps);
    if (fromSwaps.length > list.length) list = fromSwaps; // de miniaturen kunnen er meer hebben dan de slideshow
    return list.slice(0, 12); // een cocktail met 5 bereidingsstappen heeft 5 foto's
  }

  function collectImages(doc, slug, pageUrl) {
    const buttons = imagesFromPhotoButtons(doc, pageUrl);
    if (buttons.length >= 1) return { images: buttons, finished: buttons[buttons.length - 1] };
    const candidates = [];
    const seen = new Set();
    const push = (raw, kind, inContent) => {
      if (!raw || /^data:/i.test(raw)) return;
      let url;
      try { url = new URL(raw, pageUrl); } catch { return; }
      if (url.protocol !== 'https:') {
        if (url.protocol === 'http:') url.protocol = 'https:'; else return;
      }
      const key = url.origin + url.pathname;
      if (seen.has(key) || !IMAGE_EXT_RE.test(url.pathname) || IMAGE_SKIP_RE.test(url.pathname)) return;
      seen.add(key);
      candidates.push({ url: url.href, path: url.pathname, kind, inContent, order: candidates.length });
    };
    const contentRoot = doc.querySelector('main, article') || doc.body;
    doc.querySelectorAll('img, source').forEach((el) => {
      const inContent = Boolean(contentRoot && contentRoot.contains(el)) && !el.closest('nav, footer, aside');
      ['src', 'data-src', 'data-full', 'data-lazy-src', 'data-original'].forEach((a) => push(el.getAttribute(a), 'img', inContent));
      ['srcset', 'data-srcset'].forEach((a) => push(largestFromSrcset(el.getAttribute(a)), 'img', inContent));
    });
    doc.querySelectorAll('a[href]').forEach((a) => { const h = a.getAttribute('href'); if (IMAGE_EXT_RE.test(h || '')) push(h, 'link', true); });
    doc.querySelectorAll('[style*="url("]').forEach((el) => {
      const m = (el.getAttribute('style') || '').match(/url\(["']?([^"')]+)["']?\)/i);
      if (m) push(m[1], 'bg', true);
    });
    doc.querySelectorAll('meta[property="og:image"], meta[name="twitter:image"], link[rel="preload"][as="image"]').forEach((el) => push(el.getAttribute('content') || el.getAttribute('href'), 'meta', false));

    const slugForms = [slug, slug.replace(/_/g, '-'), slug.replace(/_/g, '')].map((s) => s.toLowerCase());
    // Vaste opbouw van de site: stapfoto's in /steps2/<naam>-<n>.jpg, de afgewerkte drink in /photo_web/<naam>.jpg.
    // (De <img> kan een kleine of AVIF-versie zijn: -320/-480/-640; die rekenen we terug naar de gewone .jpg.)
    {
      const has = (c, re) => re.test(c.path);
      const steps = new Map();
      candidates.filter((c) => has(c, /\/steps2\//) && /\.jpe?g$/i.test(c.path)).forEach((c) => {
        const m = c.path.match(/-(\d{1,2})\.[a-z0-9]+$/i);
        if (m && !steps.has(Number(m[1]))) steps.set(Number(m[1]), c.url);
      });
      const finals = candidates.filter((c) => has(c, /\/photo_web\//) && slugForms.some((f) => decodeURIComponent(c.path).toLowerCase().includes(f)));
      let finishedUrl = '';
      if (finals.length) {
        const f = finals.find((c) => /\/photo_web\/[^/]+\.jpe?g$/i.test(c.path) && !/-\d{3,4}\.[a-z0-9]+$/i.test(c.path)) || finals[0];
        finishedUrl = new URL(f.url);
        finishedUrl.pathname = finishedUrl.pathname.replace(/-\d{3,4}(?=\.[a-z0-9]+$)/i, '').replace(/\.(?:avif|webp)$/i, '.jpg');
        finishedUrl = finishedUrl.href;
      }
      if (steps.size) {
        const images = [...Array.from(steps.keys()).sort((a, b) => a - b).map((k) => steps.get(k)), ...(finishedUrl ? [finishedUrl] : [])].slice(0, 12);
        return { images, finished: finishedUrl || images[images.length - 1] };
      }
    }
    const mentionsSlug = (c) => { const p = decodeURIComponent(c.path).toLowerCase(); return slugForms.some((s) => p.includes(s)); };
    let pool = candidates.filter(mentionsSlug);
    if (!pool.length) pool = candidates.filter((c) => c.inContent && c.kind !== 'meta');
    if (!pool.length) pool = candidates.filter((c) => c.kind === 'meta');

    // stapnummer + afgewerkt
    const stepOf = (c) => {
      let path = decodeURIComponent(c.path).toLowerCase();
      slugForms.forEach((s) => { path = path.split(s).join(''); });
      const segs = path.split('/').filter(Boolean);
      const file = (segs.pop() || '').replace(/\.[a-z0-9]+$/, '');
      let m = file.match(/(?:^|[-_.])(?:step|stap|s)?[-_]?([1-9])$/);
      if (m) return Number(m[1]);
      m = segs.reverse().map((s) => s.match(/^(?:step|stap|s)?[-_]?([1-9])$/)).find(Boolean);
      return m ? Number(m[1]) : null;
    };
    const isFinished = (c) => /(?:final|finished|done|result|ready|complete|served)/i.test(c.path) || stepOf(c) === null && slugForms.some((s) => new RegExp(`/${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.[a-z0-9]+$`, 'i').test(decodeURIComponent(c.path)));
    const numbered = pool.map((c) => ({ ...c, step: stepOf(c) })).filter((c) => c.step !== null);
    const unnumbered = pool.filter((c) => stepOf(c) === null);

    let finished = unnumbered.find(isFinished) || null;
    let steps = [];
    const byStep = new Map();
    numbered.sort((a, b) => a.step - b.step || a.order - b.order).forEach((c) => { if (!byStep.has(c.step)) byStep.set(c.step, c); });
    steps = Array.from(byStep.values());
    if (!finished) {
      if (steps.length >= 4) finished = steps.pop();
      else if (unnumbered.length) finished = unnumbered[unnumbered.length - 1];
      else if (steps.length) finished = steps.pop();
    }
    // Staan er onbekende (niet-genummerde, niet-afgewerkte) plaatjes bij? Dan als tussenstappen, in paginavolgorde.
    const extra = unnumbered.filter((c) => c !== finished && !isFinished(c));
    let ordered = [...steps, ...extra];
    ordered = ordered.slice(0, 3);
    const images = [...ordered, ...(finished ? [finished] : [])].map((c) => c.url);
    return { images, finished: finished ? finished.url : (images[images.length - 1] || null) };
  }

  // ---- De hele receptpagina ----------------------------------------------------------
  function metaContent(doc, selector) {
    const el = doc.querySelector(selector);
    return el ? cleanText(el.getAttribute('content')) : '';
  }

  function parseCocktailDocument(doc, slug, pageUrl, hints = {}) {
    const tokens = linearize(doc);
    const sections = buildSections(tokens);
    const h1 = tokens.find((t) => t.type === 'h' && t.level === 1);
    let name = h1 ? h1.text : '';
    if (!name) name = cleanText((doc.querySelector('title') || {}).textContent || '').split(/\s+[—|-]\s+/)[0];
    name = cleanText(name.replace(/\s*(?:cocktail\s+)?recipe\b.*$/i, '')) || hints.name || titleFromSlug(slug);

    const facts = extractFacts(sections);
    const steps = parseSteps(sectionOf(sections, 'steps'));
    const ing = parseIngredients(sections, steps);
    const imgs = collectImages(doc, slug, pageUrl);
    const description = (metaContent(doc, 'meta[name="description"]') || metaContent(doc, 'meta[property="og:description"]')).slice(0, 600);
    const storyLines = linesOf(sectionOf(sections, 'story')).map((t) => t.text);
    const story = cleanText((sections.storyEls && sections.storyEls.length ? sections.storyEls : storyLines).join(' ')).slice(0, 1200);
    const tips = parseTips(sectionOf(sections, 'tips'));
    const variations = parseVariations(sectionOf(sections, 'variations'));
    const related = parseRelated(sections, slug);
    const abvMatch = (facts.abv || '').match(/(\d+(?:[.,]\d+)?)\s*%/);
    // "Popular"-blok op de pagina: welke cocktails de site zelf als populair toont
    const popular = [];
    sections.filter((sec) => /^popular\b/i.test(sec.title || '')).forEach((sec) => sec.tokens.forEach((t) => (t.links || []).forEach((l) => {
      const sl = slugFromHref(l.href);
      if (sl && sl !== slug && !popular.includes(sl)) popular.push(sl);
    })));

    const detail = {
      id: slug,
      name,
      description: description || cleanText(steps.join(' ')).slice(0, 400),
      story,
      method: facts.method || '',
      glass: facts.glass || '',
      ice: facts.ice || '',
      garnish: facts.garnish || '',
      ingredients: ing.list,
      steps,
      tips,
      variations,
      related,
      images: imgs.images,
      finished: imgs.finished,
    };
    if (abvMatch) detail.abv = parseFloat(abvMatch[1].replace(',', '.'));
    const quality = {
      ingredients: ing.list.length, ingredientSource: ing.source, steps: steps.length, images: imgs.images.length,
      method: Boolean(facts.method), glass: Boolean(facts.glass), tips: tips.length, variations: variations.length,
      related: related.length, story: Boolean(story), sections: sections.map((s) => s.key).filter((k) => k !== 'preamble'),
    };
    return { detail, quality, popular };
  }

  // ---- Lijstpagina's (catalogus en filterpagina's) -------------------------------------
  const LIST_BLOCK_HEADINGS = /(?:popular|related|more cocktails|you may also like|same (?:base|method|glass)|trending|new cocktails|featured)/i;

  function parseListingDocument(doc, pageUrl) {
    const tokens = linearize(doc);
    const entries = [];
    const seen = new Set();
    let heading = '';
    for (const t of tokens) {
      if (t.type === 'h') { heading = t.text; continue; }
      if (LIST_BLOCK_HEADINGS.test(heading)) continue;
      const cocktailLinks = (t.links || []).filter((l) => slugFromHref(l.href));
      if (cocktailLinks.length !== 1) continue; // een regel = één cocktail
      const link = cocktailLinks[0];
      const id = slugFromHref(link.href);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      let name = cleanText(link.text) || titleFromSlug(id);
      let rest = cleanText(t.text.replace(link.text, ' '));
      const embedded = name.match(/^(.*?)\s+(\d+(?:[.,]\d+)?\s*%\s*ABV\b.*)$/i); // hele regel is één link
      if (embedded) { name = embedded[1]; rest = embedded[2]; }
      const abv = rest.match(/(\d+(?:[.,]\d+)?)\s*%\s*ABV/i);
      const base = rest.match(/(?:ABV|^)\s*[·•|-]\s*([A-Za-z][A-Za-z ]{1,20})\s*$/i) || rest.match(/[·•|]\s*([A-Za-z][A-Za-z ]{1,20})\s*$/);
      entries.push({
        id,
        n: name.slice(0, 120),
        a: abv ? parseFloat(abv[1].replace(',', '.')) : null,
        b: base ? base[1].trim().toLowerCase().replace(/\s+/g, '-') : '',
      });
    }
    return { entries, next: findNextHref(doc, pageUrl) };
  }

  function findNextHref(doc, pageUrl) {
    let current = 1;
    const cm = String(pageUrl).match(/\/page\/(\d+)\/?(?:[?#].*)?$/);
    if (cm) current = parseInt(cm[1], 10);
    const anchors = Array.from(doc.querySelectorAll('a[href]'));
    const abs = (a) => { try { return new URL(a.getAttribute('href'), pageUrl); } catch { return null; } };
    const basePath = new URL(pageUrl).pathname.replace(/\/page\/\d+\/?$/, '').replace(/\/$/, '');
    const want = `${basePath}/page/${current + 1}`;
    for (const a of anchors) {
      const u = abs(a);
      if (u && u.pathname.replace(/\/$/, '') === want) return u.href;
    }
    for (const a of anchors) {
      const text = cleanText(a.textContent);
      const rel = (a.getAttribute('rel') || '').toLowerCase();
      const label = (a.getAttribute('aria-label') || '').toLowerCase();
      if (rel.includes('next') || /^(?:→|›|»|next|next\s*→|volgende)$/i.test(text) || label.includes('next')) {
        const u = abs(a);
        if (u && !u.pathname.endsWith(`/page/${current}`)) return u.href;
      }
    }
    return null;
  }

  const FACET_GROUPS = ['category', 'family', 'technique', 'diet', 'color'];
  const FACET_DEFAULTS = {
    category: ['aperitivo', 'beer', 'classic', 'coffee', 'creamy', 'dairy', 'frozen', 'hot', 'long', 'low_abv', 'non_alcoholic', 'punch', 'quick', 'shots', 'sour', 'sparkling', 'strong', 'summer', 'sweet', 'tea', 'tiki', 'wine', 'winter'],
    family: ['collins', 'equal-parts', 'fizz', 'highball', 'martini', 'sour', 'spritz'],
    technique: ['blend', 'double-strain', 'dry-shake', 'flame', 'float', 'muddle', 'rinse', 'swizzle'],
    diet: ['no-citrus', 'no-dairy', 'no-egg', 'no-sugar', 'vegan'],
    color: ['blue', 'brown', 'green', 'orange', 'pink', 'purple', 'red', 'yellow'],
  };

  /** Zoekt in een pagina de links /category/x, /family/x, ... zodat nieuwe waarden vanzelf meekomen. */
  function discoverFacetValues(doc) {
    const found = {};
    FACET_GROUPS.forEach((g) => { found[g] = new Set(FACET_DEFAULTS[g]); });
    doc.querySelectorAll('a[href]').forEach((a) => {
      const m = String(a.getAttribute('href')).match(/(?:^|\/\/[^/]+)\/(category|family|technique|diet|color)\/([A-Za-z0-9_-]+)\/?$/);
      if (m) found[m[1]].add(m[2].toLowerCase());
    });
    const out = {};
    FACET_GROUPS.forEach((g) => { out[g] = Array.from(found[g]); });
    return out;
  }

  // ---- Het eindbestand: index + details -------------------------------------------------
  const INDEX_KEY_OF_GROUP = { category: 'c', family: 'f', technique: 'q', diet: 'd', color: 'k' };

  function buildIndexEntry(id, catalogEntry, detail, facetMap) {
    const base = (catalogEntry && catalogEntry.b) || '';
    const entry = {
      id,
      n: (catalogEntry && catalogEntry.n) || (detail && detail.name) || titleFromSlug(id),
      b: base,
      a: catalogEntry && catalogEntry.a !== undefined && catalogEntry.a !== null ? catalogEntry.a : (detail && detail.abv !== undefined ? detail.abv : null),
    };
    if (detail) {
      entry.m = normalizeMethod(detail.method);
      entry.g = detail.glass || '';
      entry.ic = detail.ingredients.length;
      entry.mi = pickMainIngredient(detail.ingredients, base);
      entry.ing = detail.ingredients.map((i) => i.name.toLowerCase()).slice(0, 12);
      const finished = detail.finished;
      if (finished && !/\/photo_web\/[^/]+\.jpg$/i.test(finished)) entry.img = finished;
      else if (finished && decodeURIComponent(finished).toLowerCase().split('/').pop() !== `${id}.jpg`) entry.img = finished;
    }
    Object.entries(INDEX_KEY_OF_GROUP).forEach(([group, short]) => { entry[short] = (facetMap[group] && facetMap[group][id]) || []; });
    return entry;
  }

  const api = {
    cleanText, slugFromHref, titleFromSlug, parseMeasure, parseIngredientLine, linearize, buildSections, extractFacts,
    parseSteps, ingredientsFromSteps, parseIngredients, pickMainIngredient, parseTips, parseVariations, parseRelated,
    collectImages, parseCocktailDocument, parseListingDocument, findNextHref, discoverFacetValues, buildIndexEntry,
    normalizeMethod, FACET_GROUPS, FACET_DEFAULTS,
  };

  // In Node (tests) alleen de functies tonen; in de browser verder met het ophalen.
  if (typeof module === 'object' && module && module.exports) {
    module.exports = api;
    return;
  }

  // =================================================================
  // 2. IN DE BROWSER: ophalen
  // =================================================================

  const ORIGIN = 'https://24cocktails.com';
  const OPTIONS = Object.assign(
    {
      delayMinMs: 700,       // pauze tussen twee aanvragen (willekeurig tussen min en max)
      delayMaxMs: 1500,
      maxCocktails: 20000,   // veiligheidsgrens
      maxListPages: 400,     // per lijst (de catalogus heeft ± 120 pagina's)
      facetGroups: FACET_GROUPS,
      probeCount: 3,         // eerst 3 cocktails als proef laten zien voor je doorgaat
      confirmProbe: true,
      download: true,
      dbName: 'kalininiels-cocktail-export',
    },
    window.__COCKTAIL_OPTIONS || {}
  );

  if (!/(^|\.)24cocktails\.com$/.test(location.hostname)) {
    alert('Open eerst https://24cocktails.com in dit tabblad en plak het script daar opnieuw.');
    return;
  }

  // ---- Balk met voortgang + Stop --------------------------------------------
  let stopRequested = false;
  window.cocktailStop = () => { stopRequested = true; };
  const banner = document.createElement('div');
  banner.style.cssText = 'position:fixed;z-index:2147483647;top:0;left:0;right:0;padding:10px 14px;background:#0b5cff;color:#fff;font:600 14px/1.4 system-ui,sans-serif;display:flex;gap:12px;align-items:center;box-shadow:0 2px 8px rgba(0,0,0,.4)';
  const bannerText = document.createElement('span');
  bannerText.style.flex = '1';
  const stopBtn = document.createElement('button');
  stopBtn.textContent = 'Stop en bewaar';
  stopBtn.style.cssText = 'padding:6px 12px;border:0;border-radius:6px;font-weight:700;cursor:pointer';
  stopBtn.onclick = () => { stopRequested = true; stopBtn.disabled = true; };
  banner.append(bannerText, stopBtn);
  document.body.appendChild(banner);
  const say = (text) => { bannerText.textContent = text; console.log('[cocktails-export] ' + text); };

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  let minDelay = OPTIONS.delayMinMs;
  let maxDelay = OPTIONS.delayMaxMs;
  const pause = () => sleep(minDelay + Math.random() * Math.max(0, maxDelay - minDelay));

  // ---- IndexedDB (voortgang overleeft een gesloten tabblad) ---------------------------
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open(OPTIONS.dbName, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }).catch(() => null);
  const mem = new Map(); // terugval als IndexedDB niet kan (privévenster): dan geen resumeren
  const idb = (mode, fn) => new Promise((resolve) => {
    if (!db) { resolve(null); return; }
    try {
      const tx = db.transaction('kv', mode);
      const result = fn(tx.objectStore('kv'));
      tx.oncomplete = () => resolve(result && 'result' in result ? result.result : null);
      tx.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    } catch { resolve(null); }
  });
  const kvGet = async (key) => (db ? idb('readonly', (s) => s.get(key)) : mem.get(key)) ;
  const kvPut = async (key, value) => { mem.set(key, value); if (db) await idb('readwrite', (s) => s.put(value, key)); };
  const kvKeys = async (prefix) => (db
    ? ((await idb('readonly', (s) => s.getAllKeys())) || []).filter((k) => String(k).startsWith(prefix))
    : Array.from(mem.keys()).filter((k) => k.startsWith(prefix)));
  window.cocktailReset = async () => {
    if (db) await idb('readwrite', (s) => s.clear());
    mem.clear();
    console.log('Voortgang gewist. Plak het script opnieuw om van voren af aan te beginnen.');
  };

  // ---- Rustig ophalen, met terugval bij "te snel" ------------------------------------------
  class BlockedError extends Error {}
  async function fetchText(url) {
    let wait = 60000;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      if (stopRequested) throw new Error('gestopt');
      let response = null;
      try {
        response = await fetch(url, { credentials: 'same-origin', headers: { Accept: 'text/html,application/xhtml+xml' } });
      } catch { response = null; }
      if (response && response.ok) return response.text();
      if (response && response.status === 404) return null;
      if (attempt === 4) break;
      const reason = response ? `HTTP ${response.status}` : 'netwerkfout';
      for (let left = wait / 1000; left > 0 && !stopRequested; left -= 1) {
        say(`24cocktails zegt "${reason}" (te snel?). Wacht ${left}s en probeer opnieuw… (${attempt + 1}/4)`);
        await sleep(1000);
      }
      wait *= 2;
    }
    throw new BlockedError('24cocktails.com blijft weigeren');
  }
  const parseHtml = (html) => new DOMParser().parseFromString(html, 'text/html');

  // ---- robots.txt: respecteer wat de site vraagt -------------------------------------------------
  async function checkRobots() {
    let text = '';
    try {
      const r = await fetch('/robots.txt', { credentials: 'same-origin' });
      if (r.ok) text = await r.text();
    } catch { return { ok: true }; }
    const groups = [];
    let cur = null;
    text.split(/\r?\n/).forEach((raw) => {
      const line = raw.replace(/#.*/, '').trim();
      const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
      if (!m) return;
      const k = m[1].toLowerCase();
      if (k === 'user-agent') {
        if (!cur || cur.rules.length) { cur = { agents: [], rules: [], delay: 0 }; groups.push(cur); }
        cur.agents.push(m[2].trim().toLowerCase());
      } else if (cur && (k === 'disallow' || k === 'allow')) cur.rules.push({ allow: k === 'allow', path: m[2].trim() });
      else if (cur && k === 'crawl-delay') cur.delay = parseFloat(m[2]) || 0;
    });
    const group = groups.find((g) => g.agents.includes('*')) || null;
    if (!group) return { ok: true };
    const allowed = (path) => {
      let best = null;
      group.rules.forEach((r) => {
        if (!r.path) return;
        const re = new RegExp('^' + r.path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
        if (re.test(path) && (!best || r.path.length >= best.path.length)) best = r;
      });
      return !best || best.allow;
    };
    const blocked = ['/catalog', '/cocktail/negroni', '/category/classic'].filter((p) => !allowed(p));
    return { ok: blocked.length === 0, blocked, delay: group.delay };
  }

  // ---- Fase-hulp ---------------------------------------------------------------------------------
  const result = { app: 'kalininiels-cocktail-export', version: 1, exportedAt: new Date().toISOString(), complete: false, index: [], details: {} };
  let problem = '';
  let catalog = {};      // id -> { id, n, a, b }
  let catalogOrder = [];
  let popularCounts = {}; // cocktail -> hoe vaak de site hem in een "Popular"-blok toont
  const facetMap = {};   // group -> id -> [values]
  FACET_GROUPS.forEach((g) => { facetMap[g] = {}; });
  const stats = { noIngredients: 0, noSteps: 0, fewImages: 0, onlyFinished: 0, withSteps: 0, noMethod: 0 };

  async function crawlList(startUrl, onEntries, label) {
    let url = startUrl;
    let page = 0;
    while (url && page < OPTIONS.maxListPages && !stopRequested) {
      page += 1;
      say(`${label} — pagina ${page}`);
      const html = await fetchText(url);
      await pause();
      if (!html) break;
      const doc = parseHtml(html);
      const { entries, next } = parseListingDocument(doc, url);
      if (!entries.length) break;
      await onEntries(entries, page, doc);
      url = next;
    }
    return page;
  }

  function countStats(quality) {
    if (!quality.ingredients) stats.noIngredients += 1;
    if (!quality.steps) stats.noSteps += 1;
    // Niet elke cocktail heeft 4 foto's: 1, 2, 3 of 4 is allemaal goed zolang we alles hebben gevonden wat er is.
    // Alleen 0 foto's is een probleem.
    if (quality.images < 1) stats.fewImages += 1;
    else if (quality.images < 2) stats.onlyFinished += 1;
    else stats.withSteps += 1;
    if (!quality.method) stats.noMethod += 1;
  }

  function statsText() {
    const bits = [];
    if (stats.noIngredients) bits.push(`${stats.noIngredients} zonder ingrediënten`);
    if (stats.noSteps) bits.push(`${stats.noSteps} zonder bereiding`);
    if (stats.fewImages) bits.push(`${stats.fewImages} zonder enige foto`);
    const seen = stats.withSteps + stats.onlyFinished + stats.fewImages;
    const photos = seen ? ` · 📷 foto's: ${stats.withSteps + stats.onlyFinished} van ${seen} gelukt (${stats.withSteps} met stapfoto's, ${stats.onlyFinished} met alleen de afgewerkte foto)` : '';
    return `${photos}${bits.length ? ` · ⚠ ${bits.join(', ')}` : ''}`;
  }

  // Terugval: staan de foto's niet in de HTML (bv. pas door JavaScript op de pagina gezet), dan staat hun
  // adres wel vast: /steps2/<naam>-1..3.jpg en /photo_web/<naam>.jpg. We controleren met een lichte HEAD-aanvraag
  // welke bestaan en nemen alleen die mee.
  async function completeImages(detail, slug) {
    if (stopRequested || detail.images.some((u) => /\/steps2\//.test(u))) return false; // stapfoto's stonden al op de pagina
    const hy = slug.replace(/_/g, '-');
    const names = Array.from(new Set([hy, slug]));
    const exists = async (path) => {
      try { const r = await fetch(`${ORIGIN}${path}`, { method: 'HEAD', credentials: 'same-origin' }); return r.ok; } catch { return false; }
    };
    // Eerst alleen stap 1 (1 of 2 aanvragen). Bestaat die niet, dan heeft deze cocktail geen stapfoto's.
    let base = '';
    for (const name of names) { if (await exists(`/steps2/${name}-1.jpg`)) { base = name; break; } }
    if (!base) return false;
    const found = [`${ORIGIN}/steps2/${base}-1.jpg`];
    for (let n = 2; n <= 11; n += 1) { // zoveel stappen als er zijn (bv. 5 bij een Margarita), stoppen bij de eerste die ontbreekt
      if (!(await exists(`/steps2/${base}-${n}.jpg`))) break;
      found.push(`${ORIGIN}/steps2/${base}-${n}.jpg`);
    }
    const finished = detail.finished || '';
    const images = [...found, ...(finished && !found.includes(finished) ? [finished] : [])];
    if (images.length <= detail.images.length) return false;
    detail.images = images;
    detail.finished = finished || images[images.length - 1];
    return true;
  }

  window.cocktailDebug = async (slug = 'negroni') => {
    const url = `${ORIGIN}/cocktail/${slug}`;
    // eigen aanvraag: werkt ook nadat je op Stop hebt gedrukt
    const response = await fetch(url, { credentials: 'same-origin' });
    const html = await response.text();
    console.log('HTTP', response.status, '· HTML-lengte', html.length, '· bevat steps2:', html.includes('steps2'), '· swapPhoto:', html.includes('swapPhoto'), '· playSteps:', html.includes('playSteps'), '· photo_web:', html.includes('photo_web'));
    const doc = parseHtml(html);
    const tokens = linearize(doc);
    const sections = buildSections(tokens);
    console.group(`cocktailDebug(${slug})`);
    console.log('Koppen:', tokens.filter((t) => t.type === 'h').map((t) => `h${t.level}${t.pseudo ? '*' : ''}: ${t.text}`));
    console.log('Secties:', sections.map((s) => `${s.key} (${s.tokens.length} regels)`));
    console.log('Eerste regels van het begin van de pagina:', sections[0].tokens.slice(0, 25).map((t) => t.text));
    console.log('Feiten:', extractFacts(sections));
    console.log('Afbeeldingen (alle kandidaten):', Array.from(doc.querySelectorAll('img,source,meta[property="og:image"]')).map((e) => e.getAttribute('src') || e.getAttribute('srcset') || e.getAttribute('data-src') || e.getAttribute('content')));
    const parsed = parseCocktailDocument(doc, slug, url);
    console.log('Resultaat:', parsed.detail);
    console.log('Kwaliteit:', parsed.quality);
    console.groupEnd();
    return parsed;
  };

  // ---- Start ------------------------------------------------------------------------------------------
  try {
    say('robots.txt controleren…');
    const robots = await checkRobots();
    if (!robots.ok) throw new Error(`robots.txt van 24cocktails.com verbiedt het ophalen van ${robots.blocked.join(', ')}. Ik stop hier.`);
    if (robots.delay) { minDelay = Math.max(minDelay, robots.delay * 1000); maxDelay = Math.max(maxDelay, minDelay + 400); }

    const saved = (await kvGet('state')) || {};
    if (saved.complete && !window.__COCKTAIL_FORCE) {
      const again = confirm('Er staat al een complete export in dit tabblad. OK = het bestand opnieuw downloaden. Annuleren = niets doen (wissen en opnieuw beginnen: typ cocktailReset()).');
      if (!again) { banner.remove(); return; }
    }

    // ---- Fase 1: catalogus
    catalog = (await kvGet('catalog')) || {};
    popularCounts = (await kvGet('popular')) || {};
    let catalogNext = (await kvGet('catalogNext')) || `${ORIGIN}/catalog`;
    let catalogDone = Boolean(await kvGet('catalogDone'));
    let discovered = (await kvGet('facetValues')) || null;
    if (!catalogDone) {
      let url = catalogNext;
      let pageNo = Number(await kvGet('catalogPage')) || 0;
      while (url && pageNo < OPTIONS.maxListPages && !stopRequested) {
        pageNo += 1;
        say(`Fase 1 van 3 — catalogus, pagina ${pageNo} (± 120) · ${Object.keys(catalog).length} cocktails gevonden`);
        const html = await fetchText(url);
        await pause();
        if (!html) break;
        const doc = parseHtml(html);
        const { entries, next } = parseListingDocument(doc, url);
        if (pageNo === 1 && !entries.length) throw new Error('De catalogus gaf geen cocktails. De opmaak van 24cocktails.com is anders dan verwacht — typ cocktailDebug() en stuur de uitvoer door.');
        if (!discovered) { discovered = discoverFacetValues(doc); await kvPut('facetValues', discovered); }
        entries.forEach((e) => { if (!catalog[e.id]) catalog[e.id] = e; });
        await kvPut('catalog', catalog);
        url = next;
        await kvPut('catalogNext', url || '');
        await kvPut('catalogPage', pageNo);
        if (!url) { catalogDone = true; await kvPut('catalogDone', true); }
      }
    }
    catalogOrder = Object.keys(catalog);
    if (!catalogOrder.length) throw new Error('Geen cocktails gevonden in de catalogus.');
    if (!discovered) discovered = FACET_DEFAULTS;

    // ---- Fase 2: filterpagina's (categorie, familie, ...)
    for (const group of OPTIONS.facetGroups) {
      if (stopRequested || !catalogDone) break;
      const values = (discovered[group] || FACET_DEFAULTS[group] || []);
      const doneKey = `facetDone:${group}`;
      const stored = (await kvGet(`facet:${group}`)) || {};
      const doneValues = new Set((await kvGet(doneKey)) || []);
      for (let vi = 0; vi < values.length && !stopRequested; vi += 1) {
        const value = values[vi];
        if (doneValues.has(value)) continue;
        const slugs = [];
        const pagesRead = await crawlList(`${ORIGIN}/${group}/${value}`, async (entries) => {
          entries.forEach((e) => { slugs.push(e.id); if (!catalog[e.id]) catalog[e.id] = e; });
        }, `Fase 2 van 3 — filter ${group} → ${value} (${vi + 1}/${values.length})`).catch((error) => { if (error instanceof BlockedError) throw error; return 0; });
        if (stopRequested) break;
        stored[value] = slugs;
        doneValues.add(value);
        await kvPut(`facet:${group}`, stored);
        await kvPut(doneKey, Array.from(doneValues));
        void pagesRead;
      }
    }
    // facetMap opbouwen uit wat bewaard is
    for (const group of FACET_GROUPS) {
      const stored = (await kvGet(`facet:${group}`)) || {};
      Object.entries(stored).forEach(([value, slugs]) => slugs.forEach((id) => {
        (facetMap[group][id] = facetMap[group][id] || []).push(value);
      }));
    }
    await kvPut('catalog', catalog);
    catalogOrder = Object.keys(catalog);

    // ---- Fase 3: details
    const todo = [];
    const have = new Set((await kvKeys('detail:')).map((k) => String(k).slice(7)));
    catalogOrder.slice(0, OPTIONS.maxCocktails).forEach((id) => { if (!have.has(id)) todo.push(id); });
    // Veelvoorkomende klassiekers eerst als proef.
    todo.sort((a, b) => (a === 'negroni' ? -1 : b === 'negroni' ? 1 : 0));
    const total = Math.min(catalogOrder.length, OPTIONS.maxCocktails);
    let done = total - todo.length;
    const startedAt = Date.now();
    let probed = have.size > 0 || !OPTIONS.confirmProbe;

    for (let i = 0; i < todo.length && !stopRequested && catalogDone; i += 1) {
      const id = todo[i];
      const perItem = (Date.now() - startedAt) / Math.max(1, i);
      const remaining = i < 5 ? '…' : `± ${Math.max(1, Math.round((todo.length - i) * perItem / 60000))} min`;
      say(`Fase 3 van 3 — cocktails: ${done} van ${total} · nog ${remaining} · tabblad open laten${statsText()}`);
      const url = `${ORIGIN}/cocktail/${encodeURIComponent(id)}`;
      const html = await fetchText(url);
      if (html) {
        const parsed = parseCocktailDocument(parseHtml(html), id, url, { name: catalog[id] && catalog[id].n });
        if (await completeImages(parsed.detail, id)) parsed.quality.images = parsed.detail.images.length;
        (parsed.popular || []).forEach((sl) => { popularCounts[sl] = (popularCounts[sl] || 0) + 1; });
        if (done % 25 === 0) await kvPut('popular', popularCounts);
        countStats(parsed.quality);
        await kvPut(`detail:${id}`, parsed.detail);
        if (!probed && i + 1 >= OPTIONS.probeCount) {
          probed = true;
          const lines = [];
          for (const pid of todo.slice(0, OPTIONS.probeCount)) {
            const d = await kvGet(`detail:${pid}`);
            if (d) lines.push(`• ${d.name}: ${d.ingredients.length} ingrediënten, ${d.steps.length} stappen, ${d.images.length} plaatje(s), methode "${d.method || '?'}", glas "${d.glass || '?'}", ${d.tips.length} tips, ${d.variations.length} variaties, ${d.related.length} gerelateerd`);
          }
          const ok = confirm(`Proef: zo worden de eerste cocktails gelezen.\n\n${lines.join('\n')}\n\nKlopt dit ongeveer (ingrediënten > 0, stappen > 0, plaatjes 1–4)?\nOK = doorgaan met alle ${total}. Annuleren = stoppen (typ daarna cocktailDebug('negroni') voor details).`);
          if (!ok) { stopRequested = true; problem = 'Gestopt na de proef. Typ cocktailDebug(\'negroni\') en stuur de uitvoer door als het niet klopt.'; }
        }
      }
      done += 1;
      await pause();
    }
    if (!stopRequested && catalogDone && todo.length >= 0) {
      const allDetails = await kvKeys('detail:');
      if (allDetails.length >= total) { result.complete = true; await kvPut('state', { complete: true }); }
    }
  } catch (error) {
    problem = error && error.message ? error.message : String(error);
  }

  // ---- Opslaan als bestand ---------------------------------------------------------------------------
  stopBtn.remove();
  say('Bestand maken…');
  catalog = (await kvGet('catalog')) || catalog;
  const ids = Object.keys(catalog);
  if (!ids.length) {
    banner.style.background = '#b00020';
    say(`Niets om op te slaan. ${problem}`);
    return;
  }
  const detailKeys = await kvKeys('detail:');
  for (const key of detailKeys) {
    const detail = await kvGet(key);
    if (detail) result.details[String(key).slice(7)] = detail;
  }
  // Als de facetpagina's nog niet klaar waren, toch zoveel mogelijk meenemen.
  for (const group of FACET_GROUPS) {
    const stored = (await kvGet(`facet:${group}`)) || {};
    facetMap[group] = {};
    Object.entries(stored).forEach(([value, slugs]) => slugs.forEach((id) => { (facetMap[group][id] = facetMap[group][id] || []).push(value); }));
  }
  await kvPut('popular', popularCounts);
  result.index = ids.map((id) => buildIndexEntry(id, catalog[id], result.details[id] || null, facetMap));
  // Populair = wat de site zelf in zijn "Popular"-blokken toont, gerangschikt op hoe vaak (1 = populairst)
  Object.entries(popularCounts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 100).forEach(([id], i) => {
    const item = result.index.find((x) => x.id === id);
    if (item) item.p = i + 1;
  });

  const nDetails = Object.keys(result.details).length;
  if (OPTIONS.download) {
    const blob = new Blob([JSON.stringify(result)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'cocktails-export.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
  window.__cocktailExport = result;
  banner.style.background = problem || stopRequested || !result.complete ? '#b36b00' : '#1a8a3a';
  say(`${problem ? 'Gestopt: ' + problem + ' · ' : stopRequested ? 'Gestopt · ' : result.complete ? 'Klaar · ' : 'Gedeeltelijk · '}${result.index.length} cocktails in de index, ${nDetails} met recept opgeslagen in cocktails-export.json${statsText()}. Ga terug naar de dev-pagina en kies dat bestand.${result.complete ? '' : ' Plak het script later opnieuw om verder te gaan.'}`);
})();
