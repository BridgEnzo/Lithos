/* SPDX-License-Identifier: AGPL-3.0-only — © 2026 BridgEnzo */
/*
 * Lithos — application (routeur + vues)
 * Échantillons 3D : js/specimen.js et js/paillasse.js. Aucune autre dépendance hormis Leaflet (cartes). Fonctionne en ouvrant index.html
 * directement ou via GitHub Pages.
 */
(function () {
  'use strict';

  /* =========================================================
   * Utilitaires
   * ========================================================= */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  // Échappe le HTML et pose les espaces insécables du français
  const esc = (s) => String(s).replace(/ (?=[:;!?»%])/g, '\u00a0').replace(/« /g, '«\u00a0').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const num = (n) => String(n).replace('.', ',');
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* stockage indisponible */ } }
  };

  const APP_VERSION = 'v7';
  const ROCHES = (window.ROCHES || []).slice().sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  const BY_ID = Object.fromEntries(ROCHES.map((r) => [r.id, r]));
  const FAM = {
    magmatique: { nom: 'Magmatiques', sing: 'Magmatique', css: 'mag', color: 'var(--mag)', hex: '#d5493b',
      desc: 'Nées du refroidissement d’un magma : en profondeur (plutoniques, grenues) ou en surface (volcaniques, à grain fin ou vitreuses).' },
    sedimentaire: { nom: 'Sédimentaires', sing: 'Sédimentaire', css: 'sed', color: 'var(--sed)', hex: '#1f7fb5',
      desc: 'Formées en surface par accumulation de débris, d’organismes ou par précipitation chimique, puis consolidées.' },
    metamorphique: { nom: 'Métamorphiques', sing: 'Métamorphique', css: 'met', color: 'var(--met)', hex: '#4f8f3a',
      desc: 'Roches transformées à l’état solide par la température et la pression, souvent dans les chaînes de montagnes.' }
  };
  const HCL = { forte: 'Effervescence vive', faible: 'Faible / sur poudre', nulle: 'Aucune' };
  const MAGN = ['Non', 'Parfois faible', 'Oui'];
  const GRAIN = { invisible: 'invisible', fin: 'fin', moyen: 'moyen', grossier: 'grossier' };

  const { ICONS, ic } = window.Paillasse;
  const ICO = Object.assign({}, ICONS, {
    photo: ic('<path d="M4 7.500h3.500L9 5h6l1.500 2.500H20V19H4z"/><circle cx="12" cy="13" r="3.500"/>'),
    liste: ic('<path d="M4 6l1.500 1.500L8 5M4 12l1.500 1.500L8 11M4 18l1.500 1.500L8 17M12 6h8M12 12h8M12 18h8"/>'),
    cle: ic('<path d="M12 3v5M12 8 6 13v3M12 8l6 5v3"/><circle cx="6" cy="18.500" r="2.200"/><circle cx="18" cy="18.500" r="2.200"/>'),
    gauche: ic('<path d="m14.500 5-7 7 7 7"/>'), droite: ic('<path d="m9.500 5 7 7-7 7"/>')
  });
  const STAR = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="m12 3.500 2.600 5.400 5.900.8-4.300 4.100 1.100 5.900-5.300-2.900-5.300 2.900 1.100-5.900L3.500 9.700l5.900-.8z"/></svg>';
  // Échantillon pré-rendu (dossier rendus/), sur l'aplat de couleur de sa famille
  const rendu = (r, alt) => `<img class="rendu" src="rendus/${r.id}.webp" width="480" height="400" alt="${alt ? esc(alt) : ''}" loading="lazy" decoding="async" draggable="false">`;
  const fc = (r) => 'f-' + r.famille;
  const tex = (r, w, h, leg) => window.RockTexture.render(r, w, h, leg);
  const range = (a, sep) => (a[0] === a[1] ? num(a[0]) : num(a[0]) + (sep || ' – ') + num(a[1]));
  const wikiUrl = (lang, title) => `https://${lang}.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(title)}&go=Go`;
  const osmUrl = (lat, lon) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=12/${lat}/${lon}`;

  /* =========================================================
   * Collection personnelle (localStorage)
   * ========================================================= */
  const Collection = {
    set: new Set(store.get('gr-collection', [])),
    has(id) { return this.set.has(id); },
    toggle(id) { this.set.has(id) ? this.set.delete(id) : this.set.add(id); store.set('gr-collection', [...this.set]); return this.set.has(id); }
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-star]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const on = Collection.toggle(b.dataset.star);
    $$(`[data-star="${b.dataset.star}"]`).forEach((x) => { x.setAttribute('aria-pressed', on); x.title = on ? 'Dans ma collection' : 'Ajouter à ma collection'; });
  });
  const starBtn = (id, cls) => `<button class="${cls || 'star'}" data-star="${id}" aria-pressed="${Collection.has(id)}" title="${Collection.has(id) ? 'Dans ma collection' : 'Ajouter à ma collection'}" aria-label="Ma collection">${STAR}${cls ? '<span>Ma collection</span>' : ''}</button>`;

  /* =========================================================
   * Photos : API Wikipédia (images Wikimedia Commons)
   * ========================================================= */
  const Photos = {
    key: 'gr-photos-v2',
    ttl: 1000 * 60 * 60 * 24 * 14,
    cache: store.get('gr-photos-v2', {}),
    enabled: store.get('gr-photos-on', true),
    pending: null,
    get(r) {
      if (r.photo) return { src: r.photo, local: true };
      const c = this.cache[r.id];
      return c && c.src ? c : null;
    },
    async query(lang, titles) {
      const url = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=pageimages&piprop=thumbnail%7Cname&pithumbsize=640&titles=` +
        encodeURIComponent(titles.join('|'));
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const q = data.query || {};
      const map = {};
      (q.normalized || []).forEach((n) => (map[n.from] = n.to));
      (q.redirects || []).forEach((n) => (map[n.from] = n.to));
      const pages = {};
      Object.values(q.pages || {}).forEach((p) => (pages[p.title] = p));
      const out = {};
      titles.forEach((t) => {
        let k = t; let guard = 0;
        while (map[k] && guard++ < 5) k = map[k];
        const p = pages[k];
        if (p && p.thumbnail) out[t] = { src: p.thumbnail.source, file: p.pageimage, lang, page: p.title };
      });
      return out;
    },
    prefetch() {
      if (!this.enabled) return Promise.resolve();
      if (this.pending) return this.pending;
      const now = Date.now();
      const todo = ROCHES.filter((r) => !r.photo && !(this.cache[r.id] && now - this.cache[r.id].t < this.ttl));
      if (!todo.length) return Promise.resolve();
      this.pending = (async () => {
        try {
          for (let i = 0; i < todo.length; i += 45) {
            const chunk = todo.slice(i, i + 45);
            let en = {};
            try { en = await this.query('en', chunk.map((r) => r.wiki[1])); } catch (e) { /* hors ligne */ }
            const missing = chunk.filter((r) => !en[r.wiki[1]]);
            let fr = {};
            if (missing.length) { try { fr = await this.query('fr', missing.map((r) => r.wiki[0])); } catch (e) { /* hors ligne */ } }
            chunk.forEach((r) => {
              const p = en[r.wiki[1]] || fr[r.wiki[0]];
              this.cache[r.id] = p ? Object.assign({ t: now }, p) : { t: now - this.ttl + 1000 * 60 * 60 }; // réessaie dans 1 h
            });
          }
          store.set(this.key, this.cache);
        } finally { this.pending = null; }
      })();
      return this.pending;
    }
  };

  /* =========================================================
   * Lames minces : photos au microscope (Wikimedia Commons)
   * Par défaut, recherche automatique « <roche> thin section ».
   * Pour imposer des images précises, ajoutez dans la fiche :
   *   lames: ['File:Nom_du_fichier.jpg', ...]
   * ========================================================= */
  const MICRO_Q = {
    diatomite: 'diatomite diatoms microscope', argile: 'clay thin section micrograph', loess: 'loess thin section',
    houille: 'coal petrography microscope', lignite: 'lignite thin section', halite: 'rock salt halite thin section',
    ferrubane: 'banded iron formation thin section', dolomie: 'dolostone thin section', conglomerat: 'conglomerate thin section',
    ponce: 'pumice thin section', scorie: 'scoria thin section', oolithique: 'oolite thin section', lumachelle: 'coquina thin section'
  };
  const Micro = {
    key: 'gr-lames-v1', ttl: 1000 * 60 * 60 * 24 * 14,
    cache: store.get('gr-lames-v1', {}),
    re: /thin[ _-]?section|lame[ _-]?mince|micrograph|microscop|photomicro|\bxpl\b|\bppl\b|polari[sz]|cross[ _-]?nicol|crossed|petrograph/i,
    strip(html) { const d = document.createElement('div'); d.innerHTML = html || ''; return (d.textContent || '').trim(); },
    async api(params) {
      const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=url%7Cextmetadata&iiurlwidth=480&' + params;
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const pages = Object.values(((await res.json()).query || {}).pages || {});
      pages.sort((a, b) => (a.index || 0) - (b.index || 0));
      return pages.filter((p) => p.imageinfo && p.imageinfo[0] && p.imageinfo[0].thumburl).map((p) => {
        const ii = p.imageinfo[0], m = ii.extmetadata || {};
        return {
          title: p.title, thumb: ii.thumburl, page: ii.descriptionurl,
          desc: this.strip(m.ImageDescription && m.ImageDescription.value).slice(0, 220),
          author: this.strip(m.Artist && m.Artist.value).slice(0, 80),
          licence: m.LicenseShortName ? m.LicenseShortName.value : ''
        };
      });
    },
    async get(r) {
      const c = this.cache[r.id];
      if (c && Date.now() - c.t < this.ttl) return c.items;
      let items;
      if (r.lames && r.lames.length) {
        items = await this.api('titles=' + encodeURIComponent(r.lames.join('|')));
      } else {
        const q = (MICRO_Q[r.id] || r.wiki[1].replace(/\s*\(.*\)/, '') + ' thin section') + ' filetype:bitmap';
        const found = await this.api('generator=search&gsrnamespace=6&gsrlimit=20&gsrsearch=' + encodeURIComponent(q));
        items = found.filter((x) => this.re.test(x.title + ' ' + x.desc)).slice(0, 6);
      }
      this.cache[r.id] = { t: Date.now(), items };
      store.set(this.key, this.cache);
      return items;
    },
    searchUrl(r) {
      const q = MICRO_Q[r.id] || r.wiki[1].replace(/\s*\(.*\)/, '') + ' thin section';
      return 'https://commons.wikimedia.org/w/index.php?title=Special:MediaSearch&type=image&search=' + encodeURIComponent(q);
    },
    async render(r, el) {
      if (!Photos.enabled) { el.innerHTML = '<p class="muted small">Photos désactivées (voir le pied de page).</p>'; return; }
      el.innerHTML = '<p class="muted small">Recherche de lames minces sur Wikimedia Commons…</p>';
      let items;
      try { items = await this.get(r); } catch (e) { items = null; }
      if (!el.isConnected) return;
      if (!items) { el.innerHTML = `<p class="muted small">Impossible de charger les images (hors ligne ?). <a href="${this.searchUrl(r)}" target="_blank" rel="noopener">Chercher sur Wikimedia Commons</a></p>`; return; }
      if (!items.length) { el.innerHTML = `<p class="muted small">Aucune lame mince trouvée automatiquement pour cette roche. <a href="${this.searchUrl(r)}" target="_blank" rel="noopener">Chercher sur Wikimedia Commons</a></p>`; return; }
      el.innerHTML = `<div class="micro-grid">${items.map((x, i) => `
          <figure class="micro">
            <button class="micro-img" data-i="${i}" aria-label="Agrandir"><img src="${esc(x.thumb)}" alt="${esc(x.desc || x.title)}" loading="lazy" referrerpolicy="no-referrer"></button>
            <figcaption>${x.desc ? esc(x.desc.length > 110 ? x.desc.slice(0, 110) + '…' : x.desc) + '<br>' : ''}<a href="${esc(x.page)}" target="_blank" rel="noopener">${esc(x.author || 'Auteur')}</a>${x.licence ? ' · ' + esc(x.licence) : ''}</figcaption>
          </figure>`).join('')}</div>
        <p class="small muted" style="margin-top:.6rem">Images trouvées automatiquement : vérifiez la légende, une image peut être mal classée. <a href="${this.searchUrl(r)}" target="_blank" rel="noopener">Voir plus sur Commons</a></p>`;
      el.querySelector('.micro-grid').addEventListener('click', (e) => {
        const b = e.target.closest('[data-i]');
        if (!b) return;
        const x = items[+b.dataset.i];
        const big = x.thumb.replace(/\/\d+px-/, '/1280px-');
        const d = document.createElement('div');
        d.className = 'modal';
        d.innerHTML = `<figure class="card micro-big"><img src="${esc(big)}" alt="${esc(x.desc || x.title)}" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='${esc(x.thumb)}'">
          <figcaption class="small">${esc(x.desc || x.title.replace(/^File:/, ''))}<br><a href="${esc(x.page)}" target="_blank" rel="noopener">${esc(x.author || 'Auteur')}</a>${x.licence ? ' · ' + esc(x.licence) : ''} — Wikimedia Commons</figcaption></figure>`;
        d.addEventListener('click', (ev) => { if (!ev.target.closest('a')) d.remove(); });
        document.body.appendChild(d);
      });
    }
  };

  /* =========================================================
   * Illustration annotée et formations géologiques
   * ========================================================= */
  function swatchColor(r, key) {
    const t = r.tex || {}, c = t.c || [];
    if (key === 'b') return t.b;
    if (/^c\d$/.test(key)) return c[+key[1]] || t.b;
    if (t[key] && typeof t[key] === 'string') return t[key];
    if (key === 'holes') return t.k === 'bulles' ? c[0] : t.k === 'lite' ? '#6b5a3f' : '#0b0b0c';
    if (key === 'grains') return t.k === 'folie' ? c[2] : c[0];
    if (key === 'lines') return t.k === 'verre' ? (c[1] || t.b) : (c[1] || c[0] || t.b);
    return t.b;
  }
  function illustration(r, solo) {
    const leg = (window.LEGENDES || {})[r.id];
    const info = (window.TEXTURES_INFO || {})[(r.tex || {}).k] || '';
    const svg = tex(r, 480, solo ? 340 : 260, leg ? leg.l : null);
    return `<figure class="illu${solo ? ' solo' : ''}">${svg}
      <figcaption>
        ${leg ? `<ol class="legend">${leg.l.map((x, i) => {
          const k = [].concat(x[0])[0];
          return `<li><span class="num">${i + 1}</span><span class="swc" style="background:${swatchColor(r, k)}"></span><span><strong>${esc(x[1])}</strong>${x[2] ? ' — ' + esc(x[2]) : ''}</span></li>`;
        }).join('')}</ol>` : ''}
        <p class="small" style="margin:.6rem 0 .2rem">${esc(info)}${leg && leg.e ? ` <span class="muted">Largeur représentée : ${esc(leg.e)}.</span>` : ''}</p>
        <p class="tiny muted">Illustration schématique générée, non photographique.${solo && Photos.enabled ? ' <span id="photoMissing">Recherche d’une photo…</span>' : ''}</p>
      </figcaption>
    </figure>`;
  }
  function gisementsBlock(r) {
    const G = (window.GISEMENTS || {})[r.id];
    if (!G) return '';
    const T = window.GISEMENT_TYPES || {};
    return `<section class="block"><h2>Dans quels terrains la chercher</h2>
      <ul class="gis">${G.g.map(([type, txt]) => `<li><a class="gis-type" href="#/catalogue?milieu=${type}" title="Toutes les roches de ce milieu">${T[type] ? esc(T[type][1]) : esc(type)}</a><span>${esc(txt)}</span></li>`).join('')}</ul>
      ${G.paysage ? `<div class="callout"><p><strong>Sur le terrain, repérez :</strong> ${esc(G.paysage)}</p></div>` : ''}
      <p class="small muted" style="margin-top:.8rem">Pour savoir quelles formations affleurent près de chez vous : carte géologique <a href="https://infoterre.brgm.fr/" target="_blank" rel="noopener">BRGM InfoTerre</a> (France) ou <a href="https://macrostrat.org/map" target="_blank" rel="noopener">Macrostrat</a> (monde).</p>
    </section>`;
  }

  /* =========================================================
   * Composants
   * ========================================================= */
  function card(r) {
    return `<div class="casier ${fc(r)}">${starBtn(r.id)}<a href="#/roche/${r.id}" style="text-decoration:none;display:flex;flex-direction:column">${rendu(r)}<strong>${esc(r.nom)}</strong><span>${esc(r.groupe)}</span></a></div>`;
  }
  const swatch = (r) => `<span class="case ${fc(r)}">${rendu(r)}</span>`;
  const rockLink = (id) => (BY_ID[id] ? `<a href="#/roche/${id}">${esc(BY_ID[id].nom)}</a>` : esc(id));

  /* =========================================================
   * Cartes Leaflet
   * ========================================================= */
  let maps = [];
  function clearMaps() { maps.forEach((m) => { try { m.remove(); } catch (e) {} }); maps = []; }
  function makeMap(el, opts) {
    if (!window.L) { el.innerHTML = '<p class="photo-missing">Carte indisponible (Leaflet non chargé).</p>'; return null; }
    const m = L.map(el, Object.assign({ minZoom: 1, scrollWheelZoom: false, worldCopyJump: true }, opts || {}));
    m.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
    m.createPane('tuiles').style.zIndex = 450; m.getPane('tuiles').classList.add('leaflet-tile-pane');
    m.createPane('points').style.zIndex = 500;
    // Fond dessiné ici (hors ligne) ; le détail OpenStreetMap prend le relais en zoomant
    if (window.MONDE) L.polygon(window.MONDE.map((p) => p.map((c) => c.map((x) => [x[1], x[0]]))), { className: 'pays', interactive: false, fillOpacity: 1, smoothFactor: 0.6, attribution: 'Natural Earth' }).addTo(m);
    if (!window.LITHOS_APERCU) L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      minZoom: 5, maxZoom: 18, subdomains: 'abc', pane: 'tuiles',
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(m);
    maps.push(m);
    return m;
  }
  function marker(m, lat, lon, color, html) {
    return L.circleMarker([lat, lon], { pane: 'points', radius: 8, color: '#fff', weight: 2, fillColor: color, fillOpacity: 0.95 }).addTo(m).bindPopup(html);
  }

  /* =========================================================
   * Cycle des roches (SVG)
   * ========================================================= */
  function cycleSVG() {
    const N = [
      { x: 200, y: 48, t: 'Magma', href: '#/classification' },
      { x: 322, y: 192, t: 'Magmatiques', id: 'granite' },
      { x: 200, y: 336, t: 'Sédimentaires', id: 'gres' },
      { x: 78, y: 192, t: 'Métamorphiques', id: 'gneiss' }
    ];
    const E = [['M250 60Q318 78 322 132', 'Refroidissement', 326, 78], ['M320 262Q312 322 262 334', 'Érosion, dépôt', 338, 322], ['M138 334Q88 322 80 262', 'Enfouissement', 62, 322], ['M78 132Q82 78 150 60', 'Fusion', 84, 78]];
    let s = `<svg viewBox="-6 0 416 412" role="img" aria-label="Le cycle des roches : le magma refroidit en roches magmatiques, l’érosion et le dépôt donnent les sédimentaires, l’enfouissement les métamorphiques, la fusion redonne du magma."><defs><marker id="arr" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 10 5 0 10z" fill="var(--ink)"/></marker></defs>`;
    E.forEach(([d, t, x, y]) => (s += `<path d="${d}" fill="none" stroke="var(--ink)" stroke-width="2" marker-end="url(#arr)"/><text x="${x}" y="${y}" font-size="15" text-anchor="middle" style="paint-order:stroke;stroke:var(--bg);stroke-width:6px">${t}</text>`));
    N.forEach((n) => {
      if (!n.id) { s += `<a href="${n.href}"><circle cx="${n.x}" cy="${n.y}" r="40" fill="#e2401c"/><text x="${n.x}" y="${n.y + 5}" font-size="16" text-anchor="middle" style="fill:#fff">Magma</text></a>`; return; }
      const r = BY_ID[n.id], v = { magmatique: 'mag', sedimentaire: 'sed', metamorphique: 'met' }[r.famille];
      s += `<a href="#/catalogue?famille=${r.famille}"><circle cx="${n.x}" cy="${n.y}" r="52" fill="var(--${v}-f)"/><image href="rendus/${n.id}.webp" x="${n.x - 50}" y="${n.y - 44}" width="100" height="83"/><text x="${n.x}" y="${n.y + 68}" font-size="15.500" text-anchor="middle" style="paint-order:stroke;stroke:var(--bg);stroke-width:6px">${n.t}</text></a>`;
    });
    return s + '</svg>';
  }

  /* =========================================================
   * VUES
   * ========================================================= */
  const app = $('#app');

  let paillasse = null; // une seule scène 3D à la fois, libérée au changement de page
  const VITRINE = ['granite', 'silex', 'micaschiste', 'breche', 'basalte', 'gneiss', 'obsidienne', 'eclogite', 'scorie', 'conglomerat'];

  function viewHome() {
    let i = Math.floor(Date.now() / 864e5) % VITRINE.length;
    const r0 = BY_ID[VITRINE[i]], jour = Mystere.jour();
    app.innerHTML = `
      <section class="accueil-tete bande ${fc(r0)}" id="tete">
        <div>
          <h1>Prenez la roche en main</h1>
          <p class="lead">${ROCHES.length} échantillons à tourner, scier, rayer et tester, avec tout ce qu’il faut pour reconnaître les vôtres.</p>
        </div>
        <div class="pail" id="pail"></div>
        <div class="tour">
          <button class="icon-btn" id="avant" aria-label="Roche précédente">${ICO.gauche}</button>
          <a href="#/roche/${r0.id}" id="nomRoche">${esc(r0.nom)}</a>
          <button class="icon-btn" id="apres" aria-label="Roche suivante">${ICO.droite}</button>
        </div>
      </section>

      <form class="cherche" id="homeSearch" role="search">
        <input type="search" name="q" placeholder="Une roche, un minéral, un lieu" aria-label="Rechercher une roche, un minéral ou un lieu">
        <button class="btn primary" type="submit">Chercher</button>
      </form>

      <div class="section-title"><h2>Vous avez trouvé une roche ?</h2></div>
      <div class="voies">
        <a href="#/identifier">${ICO.liste}<div><strong>Décrire ce que vous voyez</strong><span>Grain, teinte, dureté : les roches compatibles se classent en direct.</span></div></a>
        <a href="#/identifier?mode=photo">${ICO.photo}<div><strong>La photographier</strong><span>Analyse des couleurs sur l’appareil, puis identification par IA si vous le souhaitez.</span></div></a>
        <a href="#/identifier?mode=cle">${ICO.cle}<div><strong>Suivre la clé</strong><span>Une question à la fois, jusqu’au nom de la roche.</span></div></a>
      </div>

      <section class="jour">
        ${rendu(jour)}
        <div><h2>La roche mystère du jour</h2>
        <p>${Mystere.fait() ? 'Vous avez déjà répondu aujourd’hui. Une autre vous attend demain, et l’entraînement reste ouvert.' : 'Sciez-la, grattez-la, versez l’acide, puis donnez son nom. Tout le monde a la même aujourd’hui.'}</p>
        <a class="btn" href="#/mystere">${Mystere.fait() ? 'S’entraîner' : 'L’examiner'}</a></div>
      </section>

      <div class="section-title"><h2>Trois familles, trois couleurs</h2><a href="#/catalogue">Voir les ${ROCHES.length} roches</a></div>
      ${Object.entries(FAM).map(([k, f]) => { const l = ROCHES.filter((r) => r.famille === k); return `
        <section class="tiroir bande f-${k}">
          <header><h2>${f.nom}</h2><a href="#/catalogue?famille=${k}">Les ${l.length}</a></header>
          <p>${f.desc}</p>
          <div class="tiroir-rang">${l.map((r) => `<a href="#/roche/${r.id}">${rendu(r)}${esc(r.nom)}</a>`).join('')}</div>
        </section>`; }).join('')}

      <div class="section-title"><h2>Le cycle des roches</h2></div>
      <div class="cycle-wrap">
        <div class="cycle">${cycleSVG()}</div>
        <div>
          <p>Les roches se transforment sans cesse les unes en les autres, au rythme de la tectonique des plaques et de l’érosion.</p>
          <p><strong>Magmatiques</strong> : le magma refroidit en profondeur (granite, gabbro) ou en surface (basalte, rhyolite).</p>
          <p><strong>Sédimentaires</strong> : l’érosion produit des débris qui se déposent et se consolident (grès, argilite) ; les organismes et la chimie de l’eau forment calcaires, évaporites et charbons.</p>
          <p><strong>Métamorphiques</strong> : enfouies, chauffées et comprimées, les roches recristallisent (ardoise, gneiss, marbre) et peuvent finir par fondre.</p>
          <a class="btn" href="#/classification">Voir la classification</a>
        </div>
      </div>`;
    paillasse = window.Paillasse.mount($('#pail'), r0);
    const aller = (d) => {
      i = (i + d + VITRINE.length) % VITRINE.length; const r = BY_ID[VITRINE[i]];
      $('#tete').className = 'accueil-tete bande ' + fc(r); $('#nomRoche').textContent = r.nom; $('#nomRoche').href = '#/roche/' + r.id; paillasse.load(r);
    };
    $('#avant').addEventListener('click', () => aller(-1)); $('#apres').addEventListener('click', () => aller(1));
    $('#homeSearch').addEventListener('submit', (e) => {
      e.preventDefault();
      location.hash = '#/catalogue?q=' + encodeURIComponent(e.target.q.value.trim());
    });
  }

  /* ---------- Roche mystère ---------- */
  const Mystere = {
    cle: 'lithos-mystere',
    etat() { return Object.assign({ jours: {}, serie: 0, record: 0, joues: 0, justes: 0 }, store.get(this.cle, {})); },
    date(d) { const x = d || new Date(); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; },
    // Même roche pour tous un jour donné ; les 62 passent avant toute répétition
    jour() { const n = ROCHES.length, d = new Date(), k = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); return ROCHES[(k * 23 + 11) % n]; },
    fait() { return this.etat().jours[this.date()] !== undefined; },
    choix(r) {
      const mix = (a) => a.map((x) => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
      const autres = [...new Set(mix(r.confusions.map((c) => c[0]).filter((c) => BY_ID[c])).concat(mix(ROCHES.filter((x) => x.famille === r.famille).map((x) => x.id))))].filter((x) => x !== r.id).slice(0, 3);
      return mix([r.id, ...autres]).map((x) => BY_ID[x]);
    },
    noter(ok, duJour) {
      const e = this.etat(); e.joues++; if (ok) e.justes++;
      if (duJour) { e.jours = { ...Object.fromEntries(Object.entries(e.jours).slice(-30)), [this.date()]: ok ? 1 : 0 }; }
      e.serie = ok ? e.serie + 1 : 0; e.record = Math.max(e.record, e.serie); store.set(this.cle, e);
    }
  };
  function viewMystere() {
    const duJour = !Mystere.fait();
    const recents = viewMystere.vus || (viewMystere.vus = []);
    let r = Mystere.jour();
    if (!duJour) { const pool = ROCHES.filter((x) => !recents.includes(x.id) && x !== r); r = pool[Math.floor(Math.random() * pool.length)]; }
    recents.push(r.id); if (recents.length > 40) recents.shift();
    const choix = Mystere.choix(r), faits = new Set(), e = Mystere.etat();
    app.innerHTML = `
      <section class="mystere bande" id="scene">
        <h1 id="mTitre">${duJour ? 'La roche mystère du jour' : 'Quelle est cette roche ?'}</h1>
        <div class="pail" id="pail"></div>
      </section>
      <div id="suite">
        <div class="choix">${choix.map((c) => `<button data-c="${c.id}">${esc(c.nom)}</button>`).join('')}</div>
      </div>
      <p class="serie"><span>Série en cours : <strong id="sSerie">${e.serie}</strong></span><span>Record : <strong id="sRec">${e.record}</strong></span><span>Trouvées : <strong id="sTot">${e.justes} sur ${e.joues}</strong></span></p>`;
    paillasse = window.Paillasse.mount($('#pail'), r, { onTest: (t) => faits.add(t) });
    $('#suite').addEventListener('click', (ev) => {
      if (ev.target.closest('#encore')) return render();
      const b = ev.target.closest('[data-c]'); if (!b) return;
      const c = BY_ID[b.dataset.c], ok = c === r, conf = !ok && r.confusions.find((x) => x[0] === c.id), n = faits.size;
      Mystere.noter(ok, duJour); const s = Mystere.etat();
      $('#scene').classList.add('fini', fc(r)); $('#mTitre').textContent = r.nom;
      $('#suite').innerHTML = `<div class="verdict" role="status">
        <h2>${ok ? 'C’est bien ça' : 'Ce n’était pas « ' + esc(c.nom.toLowerCase()) + ' »'}</h2>
        <p>${ok ? (n ? `Trouvée avec ${n} test${n > 1 ? 's' : ''}. ` : 'Trouvée du premier coup d’œil. ') : conf ? `<strong>${esc(c.nom)} :</strong> ${esc(conf[1])} ` : ''}${esc(r.resume)}</p>
        <p><strong>Pour la reconnaître :</strong> ${esc(r.tests[0])}</p>
        <div class="links"><button class="btn primary" id="encore">Une autre roche</button><a class="btn" href="#/roche/${r.id}">Lire sa fiche</a></div></div>`;
      $('#sSerie').textContent = s.serie; $('#sRec').textContent = s.record; $('#sTot').textContent = `${s.justes} sur ${s.joues}`;
    });
  }

  /* ---------- Savoir ---------- */
  function viewSavoir() {
    app.innerHTML = `<div class="page-tete"><h1>Savoir</h1><p>Les méthodes et les repères pour comprendre ce que vous avez sous les yeux.</p></div>
      <nav class="savoir">
        <a href="#/tests"><strong>Tests de terrain</strong><span>Dureté, acide, densité, aimant : le matériel, les gestes et la lecture, avec un calculateur de densité.</span></a>
        <a href="#/mineraux"><strong>Minéraux</strong><span>Les ${window.MINERAUX.length} minéraux qui composent la plupart des roches.</span></a>
        <a href="#/classification"><strong>Classification</strong><span>Comment les géologues rangent les roches, et le diagramme pression-température.</span></a>
        <a href="#/glossaire"><strong>Glossaire</strong><span>Les mots du métier, expliqués simplement.</span></a>
      </nav>`;
  }

  /* ---------- Catalogue ---------- */
  function hasMilieu(r, k) {
    const G = (window.GISEMENTS || {})[r.id];
    return !!G && G.g.some((x) => x[0] === k);
  }
  function searchText(r) {
    const G = (window.GISEMENTS || {})[r.id];
    return r._s || (r._s = norm([G ? G.g.map((x) => x[1]).join(' ') + ' ' + G.paysage : '',r.nom, r.alias.join(' '), r.groupe, r.resume, r.couleur, r.mineraux.map((m) => m[0]).join(' '), r.lieux.map((l) => l[0] + ' ' + l[1]).join(' ')].join(' ')));
  }
  function viewCatalogue(q) {
    const st = { famille: q.famille || '', groupe: q.groupe || '', milieu: q.milieu || '', q: q.q || '', coll: q.coll === '1', tri: q.tri || 'nom' };
    app.innerHTML = `
      <div class="page-tete"><h1>Les roches</h1></div>
      <div class="filters">
        <input type="search" id="fq" placeholder="Nom, minéral, lieu, couleur" value="${esc(st.q)}" aria-label="Rechercher">
        <div class="chips" id="ff">
          <button class="chip" data-f="">Toutes</button>
          ${Object.entries(FAM).map(([k, f]) => `<button class="chip" data-f="${k}"><span class="dot" style="color:var(--${f.css}-f)"></span>${f.nom}</button>`).join('')}
          <button class="chip" id="fc">Ma collection</button>
        </div>
        <details class="plus-filtres" ${st.groupe || st.milieu || st.tri !== 'nom' ? 'open' : ''}><summary>Affiner et trier</summary><div>
          <select id="fg" aria-label="Sous-famille"></select>
          <select id="fm" aria-label="Milieu de formation">
            <option value="">Tous les milieux de formation</option>
            ${Object.entries(window.GISEMENT_TYPES || {}).filter(([k]) => ROCHES.some((r) => hasMilieu(r, k))).map(([k, v]) => `<option value="${k}" ${k === st.milieu ? 'selected' : ''}>${esc(v[1])}</option>`).join('')}
          </select>
          <select id="ft" aria-label="Trier">
            <option value="nom">Trier de A à Z</option>
            <option value="densite">Trier par densité</option>
            <option value="durete">Trier par dureté</option>
            <option value="famille">Trier par famille</option>
          </select>
        </div></details>
        <span class="count" id="fn" aria-live="polite"></span>
      </div>
      <div class="rock-grid" id="grid"></div>`;
        const grid = $('#grid'), fg = $('#fg'), fq = $('#fq'), ft = $('#ft');
    ft.value = st.tri;

    function fillGroups() {
      const groups = [...new Set(ROCHES.filter((r) => !st.famille || r.famille === st.famille).map((r) => r.groupe))].sort((a, b) => a.localeCompare(b, 'fr'));
      if (st.groupe && !groups.includes(st.groupe)) st.groupe = '';
      fg.innerHTML = '<option value="">Toutes les sous-familles</option>' + groups.map((g) => `<option ${g === st.groupe ? 'selected' : ''}>${esc(g)}</option>`).join('');
    }
    function update() {
      $$('#ff [data-f]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.f === st.famille));
      $('#fc').setAttribute('aria-pressed', st.coll);
      const words = norm(st.q).split(/\s+/).filter(Boolean);
      let list = ROCHES.filter((r) =>
        (!st.famille || r.famille === st.famille) &&
        (!st.groupe || r.groupe === st.groupe) &&
        (!st.milieu || hasMilieu(r, st.milieu)) &&
        (!st.coll || Collection.has(r.id)) &&
        words.every((w) => searchText(r).includes(w)));
      const order = { magmatique: 0, sedimentaire: 1, metamorphique: 2 };
      if (st.tri === 'densite') list.sort((a, b) => a.densite[0] + a.densite[1] - b.densite[0] - b.densite[1]);
      if (st.tri === 'durete') list.sort((a, b) => a.durete[0] + a.durete[1] - b.durete[0] - b.durete[1]);
      if (st.tri === 'famille') list.sort((a, b) => order[a.famille] - order[b.famille] || a.groupe.localeCompare(b.groupe, 'fr'));
      $('#fn').textContent = `${list.length} roche${list.length > 1 ? 's' : ''}`;
      grid.innerHTML = list.length ? list.map(card).join('') :
        `<div class="empty" style="grid-column:1/-1">${st.coll ? 'Votre collection est vide. Touchez l’étoile d’une roche pour l’y ranger.' : 'Aucune roche ne correspond. Essayez un autre mot-clé.'}</div>`;
      const p = new URLSearchParams();
      if (st.famille) p.set('famille', st.famille);
      if (st.groupe) p.set('groupe', st.groupe);
      if (st.milieu) p.set('milieu', st.milieu);
      if (st.q) p.set('q', st.q);
      if (st.coll) p.set('coll', '1');
      if (st.tri !== 'nom') p.set('tri', st.tri);
      const h = '#/catalogue' + (p.toString() ? '?' + p : '');
      if (location.hash !== h) history.replaceState(null, '', h);
    }
    $('#ff').addEventListener('click', (e) => {
      const b = e.target.closest('[data-f]');
      if (b) { st.famille = b.dataset.f; fillGroups(); update(); }
    });
    $('#fc').addEventListener('click', () => { st.coll = !st.coll; update(); });
    fg.addEventListener('change', () => { st.groupe = fg.value; update(); });
    $('#fm').addEventListener('change', (e) => { st.milieu = e.target.value; update(); });
    ft.addEventListener('change', () => { st.tri = ft.value; update(); });
    fq.addEventListener('input', () => { st.q = fq.value; update(); });
    fillGroups(); update();
  }

  /* ---------- Fiche roche ---------- */
  function viewRoche(id) {
    const r = BY_ID[id];
    if (!r) return view404();
    const f = FAM[r.famille];
    const i = ROCHES.indexOf(r);
    const prev = ROCHES[(i - 1 + ROCHES.length) % ROCHES.length], next = ROCHES[(i + 1) % ROCHES.length];
    const p = Photos.enabled ? Photos.get(r) : null;
    const gauge = (v, max) => `<div class="gauge"><i style="left:${(v[0] / max) * 100}%;right:${100 - (Math.max(v[1], v[0] + max * 0.03) / max) * 100}%"></i></div>`;
    const credit = p ? (p.local ? 'Photo locale' :
      `Photo : <a href="https://${p.lang}.wikipedia.org/wiki/File:${encodeURIComponent(p.file)}" target="_blank" rel="noopener">${esc(p.file.replace(/_/g, ' '))}</a> — Wikimedia Commons (voir licence et auteur)`) : '';
    const bigSrc = p && !p.local ? p.src.replace(/\/\d+px-/, '/960px-') : p && p.src;

    const pct = (t) => { const n = (t.match(/\d+(?:[.,]\d+)?/g) || []).map((x) => parseFloat(x.replace(',', '.'))); if (!n.length || !/%/.test(t)) return null; return /[<≤]/.test(t) ? [0, n[0]] : /[>≥]/.test(t) ? [n[0], 100] : [n[0], n[1] === undefined ? n[0] : n[1]]; };
    const voisine = (x, t) => `<a class="${fc(x)}" href="#/roche/${x.id}">${rendu(x)}<span>${t}</span><strong>${esc(x.nom)}</strong></a>`;

    app.innerHTML = `
      <section class="fiche-tete bande ${fc(r)}">
        <div>
          <nav class="crumbs" aria-label="Famille"><a href="#/catalogue?famille=${r.famille}">${f.nom}</a><a href="#/catalogue?famille=${r.famille}&groupe=${encodeURIComponent(r.groupe)}">${esc(r.groupe)}</a></nav>
          <h1 lang="fr">${esc(r.nom)}</h1>
          ${r.alias.length ? `<div class="alias">Aussi : ${r.alias.map(esc).join(', ')}</div>` : ''}
          <p class="resume">${esc(r.resume)}</p>
          <div class="links no-print">${starBtn(r.id, 'btn')}</div>
        </div>
        <div class="pail" id="pail"></div>
      </section>

      <div class="faits ${fc(r)}">
        <div><div class="k">Grain</div><div class="v">${[...new Set([r.grain[0], r.grain[r.grain.length - 1]])].map((g) => GRAIN[g]).join(' à ')}</div></div>
        <div><div class="k">Densité</div><div class="v">${range(r.densite)}</div>${gauge(r.densite, 4)}</div>
        <div><div class="k">Dureté (Mohs)</div><div class="v">${range(r.durete)}</div>${gauge(r.durete, 10)}</div>
        <div><div class="k">Acide</div><div class="v">${HCL[r.hcl]}</div></div>
        <div><div class="k">Magnétique</div><div class="v">${MAGN[r.magn]}</div></div>
        <div><div class="k">Raye le verre</div><div class="v">${r.durete[0] >= 6 ? 'Oui' : r.durete[1] >= 5.5 ? 'Parfois' : 'Non'}</div></div>
      </div>

      <div class="fiche-body ${fc(r)}">
        <div>
          <section class="block"><h2>Description</h2>
            <p>${esc(r.description)}</p>
            <p><strong>Texture :</strong> ${esc(r.texture)}</p>
            <p><strong>Couleur :</strong> ${esc(r.couleur)}</p>
          </section>

          ${r.confusions.length ? `<section class="block"><h2>À ne pas confondre avec</h2>
            ${r.confusions.map(([cid, txt]) => BY_ID[cid] ? `<a class="confusion" href="#/roche/${cid}">${swatch(BY_ID[cid])}<div><strong>${esc(BY_ID[cid].nom)}</strong><span>${esc(txt)}</span></div></a>` : '').join('')}
          </section>` : ''}

          <section class="block"><h2>Vérifier sur votre échantillon</h2>
            <ul class="checklist">${r.tests.map((t, k) => `<li><input type="checkbox" id="t${k}"><label for="t${k}">${esc(t)}</label></li>`).join('')}</ul>
            <p><a href="#/tests">Comment faire ces tests</a></p>
          </section>

          <section class="block"><h2>Ses minéraux</h2>
            <ul class="mineraux-barres">${r.mineraux.map((m) => { const p = pct(m[1]); return `<li><span>${esc(m[0])}</span><strong>${esc(m[1])}</strong>${p ? `<i><b style="width:${Math.min(100, p[1])}%"></b><b style="width:${Math.min(100, p[0])}%"></b></i>` : ''}</li>`; }).join('')}</ul>
            <p><a href="#/mineraux">Reconnaître les minéraux</a></p>
          </section>

          <section class="block media"><h2>Sa texture de près</h2>
            ${p ? `<figure class="photo"><img src="${esc(bigSrc)}" alt="Photo de ${esc(r.nom)}" referrerpolicy="no-referrer" data-fallback="${esc(p.src)}"><figcaption>${credit}</figcaption></figure>` : ''}
            ${illustration(r)}
          </section>

          <section class="block"><h2>Au microscope</h2>
            <p>Une lame mince est une tranche de roche de 30 µm observée au microscope polarisant : en lumière polarisée non analysée (LPNA, « PPL ») puis analysée (LPA, « XPL »), où les minéraux prennent leurs couleurs d’interférence.</p>
            <div id="micro"></div>
          </section>

          <section class="block"><h2>Comment elle se forme</h2>
            <p>${esc(r.formation)}</p>
            <p><strong>Contexte géologique :</strong> ${esc(r.contexte)}</p>
          </section>

          ${gisementsBlock(r)}
        </div>

        <aside>
          <section class="block"><h2>Où la voir</h2>
            <div class="minimap" id="minimap"></div>
            <ul class="lieux">${r.lieux.map((l) => `<li><a href="${osmUrl(l[2], l[3])}" target="_blank" rel="noopener"><strong>${esc(l[0])}</strong>, ${esc(l[1])}</a></li>`).join('')}</ul>
            <p class="small muted">Respectez la réglementation : prélèvements interdits dans les réserves naturelles géologiques.</p>
          </section>
          <section class="block"><h2>À quoi elle sert</h2><p>${esc(r.usages)}</p></section>
          <section class="block callout"><h2>Le saviez-vous ?</h2><p>${esc(r.anecdote)}</p></section>
          <section class="block"><h2>Aller plus loin</h2>
            <div class="links">
              <a class="btn" href="${wikiUrl('fr', r.wiki[0])}" target="_blank" rel="noopener">Wikipédia</a>
              <a class="btn" href="https://commons.wikimedia.org/w/index.php?search=${encodeURIComponent(r.wiki[1] + ' rock')}&title=Special:MediaSearch&type=image" target="_blank" rel="noopener">Plus de photos</a>
              <button class="btn" onclick="window.print()">Imprimer</button>
            </div>
          </section>
        </aside>
      </div>

      <nav class="fiche-nav" aria-label="Roches voisines">${voisine(prev, 'Précédente')}${voisine(next, 'Suivante')}</nav>`;

    paillasse = window.Paillasse.mount($('#pail'), r);
    const bigImg = $('.media .photo img');
    if (bigImg) bigImg.addEventListener('error', () => {
      if (bigImg.src !== bigImg.dataset.fallback) bigImg.src = bigImg.dataset.fallback;
      else bigImg.closest('figure').remove();
    });
    Micro.render(r, $('#micro'));
    // Mini-carte
    const mm = makeMap($('#minimap'), { zoomSnap: 0.25, worldCopyJump: false });
    if (mm) {
      const pts = r.lieux.map((l) => [l[2], l[3]]);
      r.lieux.forEach((l) => marker(mm, l[2], l[3], f.hex, `<strong>${esc(l[0])}</strong><br>${esc(l[1])}`));
      if (pts.length === 1) mm.setView(pts[0], 6); else mm.fitBounds(pts, { padding: [30, 30], maxZoom: 7, animate: false });
    }
    // Photo pas encore en cache : on la charge puis on rafraîchit la fiche
    if (!p && Photos.enabled) {
      Photos.prefetch().then(() => {
        if (currentRoute === 'roche/' + id) {
          if (Photos.get(r)) { const q2 = Photos.get(r), m = $('.media .illu'); if (m) m.insertAdjacentHTML('beforebegin', `<figure class="photo"><img src="${esc(q2.src)}" alt="Photo de ${esc(r.nom)}" referrerpolicy="no-referrer"><figcaption>Photo : <a href="https://${q2.lang}.wikipedia.org/wiki/File:${encodeURIComponent(q2.file)}" target="_blank" rel="noopener">${esc(q2.file.replace(/_/g, ' '))}</a>, Wikimedia Commons (auteur et licence sur la page)</figcaption></figure>`); } else { const m = $('#photoMissing'); if (m) m.textContent = 'Photo indisponible (hors ligne ?).'; }
        }
      });
    }
  }

  /* ---------- Identification ---------- */
  const QUESTIONS = [
    { id: 'aspect', titre: 'Aspect général', help: 'Sur une cassure fraîche.', opts: [
      ['cristallin', 'Cristaux imbriqués'], ['detritique', 'Grains / fragments cimentés'], ['fin', 'Pâte fine homogène'], ['vitreux', 'Vitreux / cireux'],
      ['folie', 'Feuilleté / folié'], ['rubane', 'Rubané'], ['poreux', 'Poreux / bulleux'], ['tendre', 'Tendre / friable'], ['organique', 'Noir charbonneux']] },
    { id: 'grain', titre: 'Taille des grains', help: 'Invisible < 0,06 mm · fin < 1 mm · moyen 1–5 mm · grossier > 5 mm.', opts: [
      ['invisible', 'Invisible'], ['fin', 'Fin (loupe)'], ['moyen', 'Moyen'], ['grossier', 'Grossier']] },
    { id: 'teinte', titre: 'Teinte dominante', help: 'Sur cassure fraîche.', opts: [
      ['claire', 'Claire'], ['moyenne', 'Grise moyenne'], ['sombre', 'Sombre / noire'], ['coloree', 'Nettement colorée (rouge, vert, bleu…)']] },
    { id: 'hcl', titre: 'Réaction à l’acide (HCl 10 %)', help: 'Voir le guide des tests.', opts: [
      ['forte', 'Vive effervescence'], ['faible', 'Faible / sur poudre'], ['nulle', 'Aucune']] },
    { id: 'durete', titre: 'Dureté', help: 'Testez les grains principaux.', opts: [
      ['ongle', 'Se raye à l’ongle'], ['couteau', 'Se raye au couteau, pas à l’ongle'], ['verre', 'Raye le verre']] },
    { id: 'densite', titre: 'Densité (soupesée ou mesurée)', help: 'Comparez avec un galet de granite de même taille.', opts: [
      ['flotte', 'Flotte (< 1)'], ['legere', 'Légère (1 – 2,4)'], ['normale', 'Normale (2,4 – 2,9)'], ['lourde', 'Lourde (> 2,9)']] },
    { id: 'magn', titre: 'Attire un aimant ?', help: 'Aimant suspendu à un fil.', opts: [['oui', 'Oui'], ['non', 'Non']] },
    { id: 'struct', titre: 'Structure visible', help: 'Ce qui se voit à l’échelle de l’échantillon ou de l’affleurement.', opts: [
      ['litage', 'Couches / litage'], ['foliation', 'Foliation'], ['bandes', 'Bandes'], ['vacuoles', 'Bulles'], ['fossiles', 'Fossiles'],
      ['fragments', 'Fragments / galets'], ['porphyrique', 'Gros cristaux isolés'], ['prismes', 'Prismes / dalles'], ['massive', 'Aucune (massive)']] }
  ];
  function overlap(a, b) { return Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0])); }
  function scoreRock(r, ans) {
    let sum = 0, n = 0; const bad = [];
    const add = (v, label) => { sum += v; n++; if (v < 0.5) bad.push(label); };
    if (ans.aspect) add(r.aspect.includes(ans.aspect) ? 1 : 0, 'aspect');
    if (ans.grain) add(r.grain.includes(ans.grain) ? 1 : 0, 'grain');
    if (ans.teinte) add(r.teinte.includes(ans.teinte) ? 1 : 0, 'teinte');
    if (ans.hcl) add(r.hcl === ans.hcl ? 1 : (r.hcl === 'faible' || ans.hcl === 'faible') ? 0.3 : 0, 'acide');
    if (ans.durete) {
      const cls = { ongle: [0, 2.5], couteau: [2.5, 5.5], verre: [5.5, 10] }[ans.durete];
      const d = [r.durete[0], r.durete[1] + 0.01];
      add(overlap(d, cls) > 0 ? 1 : (Math.abs(d[0] - cls[1]) <= 0.5 || Math.abs(d[1] - cls[0]) <= 0.5) ? 0.4 : 0, 'dureté');
    }
    if (ans.densite) {
      const cls = { flotte: [0, 1], legere: [1, 2.4], normale: [2.4, 2.9], lourde: [2.9, 5] }[ans.densite];
      const d = [r.densite[0], r.densite[1] + 0.01];
      add(overlap(d, cls) > 0 ? 1 : (Math.abs(d[0] - cls[1]) <= 0.1 || Math.abs(d[1] - cls[0]) <= 0.1) ? 0.5 : 0, 'densité');
    }
    if (ans.magn) add(ans.magn === 'oui' ? [0, 0.7, 1][r.magn] : [1, 0.6, 0][r.magn], 'magnétisme');
    if (ans.struct) add(r.struct.includes(ans.struct) ? 1 : 0, 'structure');
    return { s: n ? sum / n : 0, n, bad };
  }
  /* =========================================================
   * Reconnaissance par photo
   *  1. Analyse locale (hors ligne) : couleurs dominantes, teinte, homogénéité
   *  2. Analyse IA (optionnelle) : API Claude avec la clé personnelle de
   *     l'utilisateur, stockée uniquement sur l'appareil.
   * ========================================================= */
  const AI = {
    models: [
      ['claude-sonnet-5-6', 'Claude Sonnet 5.6, recommandé'],
      ['claude-haiku-5-5', 'Claude Haiku 5.5, le plus économique'],
      ['claude-opus-5-6', 'Claude Opus 5.6, le plus précis']
    ],
    get key() { return store.get('gr-ai-key', ''); },
    set key(v) { store.set('gr-ai-key', v); },
    get model() { const m = store.get('gr-ai-model', ''); return this.models.some((x) => x[0] === m) ? m : /opus/.test(m) ? 'claude-opus-5-6' : 'claude-sonnet-5-6'; },
    set model(v) { store.set('gr-ai-model', v); },
    catalogue() {
      return ROCHES.map((r) => `${r.id} | ${r.nom} | ${FAM[r.famille].sing}, ${r.groupe} | ${r.couleur} | ${r.texture} | HCl : ${HCL[r.hcl]}`).join('\n');
    },
    async call(body) {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': this.key,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true'
        },
        body: JSON.stringify(body)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = (data.error && data.error.message) || ('HTTP ' + res.status);
        const err = new Error(msg); err.status = res.status; throw err;
      }
      return (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
    },
    async analyse(b64, contexte, observations) {
      const system = `Tu es un géologue de terrain expert en pétrographie macroscopique. Tu identifies des roches à partir de photos prises par des amateurs avec un téléphone.
Tu dois choisir parmi le catalogue ci-dessous (identifiant | nom | famille | couleur | texture | réaction à l'acide). Si aucune roche du catalogue ne convient (minéral isolé, objet artificiel comme du béton, de la brique ou du verre, fossile isolé…), dis-le avec "id": null.
Sois honnête sur l'incertitude : une photo seule ne suffit souvent pas, propose alors plusieurs candidats et les tests qui permettront de trancher.

CATALOGUE
${this.catalogue()}

Réponds UNIQUEMENT avec un objet JSON valide, sans texte autour, de la forme :
{
  "photo_exploitable": true,
  "probleme_photo": null,
  "description": "ce que tu observes sur la photo (2-3 phrases, en français)",
  "observations": {
    "aspect": "cristallin|detritique|fin|vitreux|folie|rubane|poreux|tendre|organique|null",
    "grain": "invisible|fin|moyen|grossier|null",
    "teinte": "claire|moyenne|sombre|coloree|null",
    "struct": "litage|foliation|bandes|vacuoles|fossiles|fragments|porphyrique|prismes|massive|null"
  },
  "candidats": [
    { "id": "identifiant du catalogue ou null", "nom": "nom de la roche", "confiance": 0, "indices": "ce qui va dans ce sens", "contre": "ce qui pourrait contredire" }
  ],
  "tests": ["2 à 4 tests simples à faire pour confirmer, du plus discriminant au moins discriminant"],
  "conseil_photo": "comment prendre une meilleure photo, ou null"
}
Donne 1 à 3 candidats triés par confiance décroissante (confiance en %, la somme peut être inférieure à 100).`;
      const parts = [];
      if (contexte) parts.push('Lieu / contexte de la trouvaille : ' + contexte);
      if (observations) parts.push('Observations déjà faites par l’utilisateur : ' + observations);
      parts.push('Identifie cette roche.');
      const text = await this.call({
        model: this.model,
        max_tokens: 4000,
        system,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } },
          { type: 'text', text: parts.join('\n') }
        ] }]
      });
      const m = text.match(/\{[\s\S]*\}/);
      if (!m) throw new Error('Réponse illisible de l’IA.');
      return JSON.parse(m[0]);
    }
  };

  // Charge l'image, la réduit (1280 px max) et renvoie { canvas, b64 }
  function loadPhoto(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const max = 1280, k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        resolve({ canvas: cv, dataUrl: cv.toDataURL('image/jpeg', 0.85) });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image illisible')); };
      img.src = url;
    });
  }

  // Couleurs : conversions et analyse locale
  const hex2rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgb2hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  function rgb2lab([r, g, b]) {
    const f = (v) => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; };
    const R = f(r), G = f(g), B = f(b);
    let x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, y = R * 0.2126 + G * 0.7152 + B * 0.0722, z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
    const t = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
    x = t(x); y = t(y); z = t(z);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }
  const dLab = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  function analyseLocale(canvas) {
    // Zone centrale (60 %) réduite à 64 px de large
    const sw = canvas.width * 0.6, sh = canvas.height * 0.6;
    const w = 64, h = Math.max(8, Math.round(64 * sh / sw));
    const c2 = document.createElement('canvas'); c2.width = w; c2.height = h;
    const ctx = c2.getContext('2d');
    ctx.drawImage(canvas, canvas.width * 0.2, canvas.height * 0.2, sw, sh, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    const px = [];
    for (let i = 0; i < d.length; i += 4) px.push([d[i], d[i + 1], d[i + 2]]);
    // k-moyennes (k = 5)
    let cent = [0, 0.2, 0.45, 0.7, 0.95].map((q) => px[Math.floor(q * (px.length - 1))].slice());
    let lab = new Array(px.length);
    for (let it = 0; it < 10; it++) {
      const sum = cent.map(() => [0, 0, 0, 0]);
      px.forEach((p, i) => {
        let bi = 0, bd = 1e9;
        cent.forEach((c, j) => { const dd = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; if (dd < bd) { bd = dd; bi = j; } });
        lab[i] = bi; sum[bi][0] += p[0]; sum[bi][1] += p[1]; sum[bi][2] += p[2]; sum[bi][3]++;
      });
      cent = cent.map((c, j) => (sum[j][3] ? [sum[j][0] / sum[j][3], sum[j][1] / sum[j][3], sum[j][2] / sum[j][3]] : c));
    }
    const counts = cent.map((_, j) => lab.filter((x) => x === j).length);
    const clusters = cent.map((c, j) => ({ rgb: c, hex: rgb2hex(c), share: counts[j] / px.length, lab: rgb2lab(c) }))
      .filter((c) => c.share > 0.02).sort((a, b) => b.share - a.share);
    // Luminosité, saturation, contraste
    const lum = px.map((p) => (0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]) / 255);
    const mean = lum.reduce((a, b) => a + b, 0) / lum.length;
    const sd = Math.sqrt(lum.reduce((a, b) => a + (b - mean) ** 2, 0) / lum.length);
    const sat = clusters.reduce((a, c) => { const mx = Math.max(...c.rgb), mn = Math.min(...c.rgb); return a + (mx ? (mx - mn) / mx : 0) * c.share; }, 0);
    const teinte = sat > 0.32 && mean > 0.18 ? 'coloree' : mean > 0.6 ? 'claire' : mean > 0.36 ? 'moyenne' : 'sombre';
    // Diversité : couleurs nettement différentes et bien représentées
    const distinct = clusters.filter((c, i) => c.share > 0.08 && clusters.slice(0, i).every((o) => dLab(o.lab, c.lab) > 18)).length;
    const hetero = sd > 0.16 || distinct >= 3;
    // Ressemblance de couleurs avec les illustrations du catalogue (indicatif)
    const proches = ROCHES.map((r) => {
      const pal = [r.tex.b].concat(r.tex.c || [], r.tex.p ? [r.tex.p] : [], r.tex.garnet ? [r.tex.garnet] : []).map((x) => rgb2lab(hex2rgb(x)));
      const dist = clusters.reduce((a, c) => a + c.share * Math.min(...pal.map((p) => dLab(p, c.lab))), 0);
      return { r, dist };
    }).sort((a, b) => a.dist - b.dist).slice(0, 6);
    return { clusters, mean, sd, sat, teinte, hetero, distinct, proches };
  }

  function renderPhoto(el) {
    const T = { claire: 'claire', moyenne: 'grise moyenne', sombre: 'sombre', coloree: 'nettement colorée' };
    el.innerHTML = `
      <div class="photo-tool">
        <div>
          <div class="card pad">
            <h2 style="font-size:1.25rem">Photographier la roche</h2>
            <ul class="small tips">
              <li>Une <strong>cassure fraîche</strong> (pas la surface altérée), de près et nette.</li>
              <li><strong>Lumière naturelle</strong>, sans flash ; mouiller la surface aide à voir les couleurs.</li>
              <li>Une <strong>pièce</strong> à côté pour l’échelle, la roche au centre de l’image.</li>
            </ul>
            <div class="links">
              <label class="btn primary file-btn">Prendre une photo<input type="file" accept="image/*" capture="environment" id="camIn" hidden></label>
              <label class="btn file-btn">Galerie<input type="file" accept="image/*" id="galIn" hidden></label>
            </div>
            <label class="ctx">Où l’avez-vous trouvée ? <span class="muted">(facultatif, améliore l’analyse IA)</span>
              <input type="search" id="ctxIn" placeholder="ex. plage en Bretagne, carrière dans le Jura…" value="${esc(store.get('gr-photo-ctx', ''))}">
            </label>
          </div>
          <figure class="card photo-prev" id="prev" hidden><img id="prevImg" alt="Votre photo"></figure>
        </div>
        <div id="photoRes"></div>
      </div>
      <details class="card pad ai-settings" id="aiSet" ${AI.key ? '' : 'open'}>
        <summary><strong>Reconnaissance par IA</strong> <span class="muted small" id="keyState">${AI.key ? '— clé enregistrée sur cet appareil' : '— à configurer'}</span></summary>
        <p class="small">L’analyse IA envoie la photo à Claude (Anthropic) avec la liste des roches du guide. Elle nécessite <strong>votre propre clé API</strong>, à créer sur <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">console.anthropic.com</a> (compte avec quelques euros de crédit). Une analyse coûte de l’ordre d’un à quelques centimes.</p>
        <p class="small muted">La clé est enregistrée uniquement dans ce navigateur et n’est envoyée qu’à api.anthropic.com. Ne l’utilisez pas sur un appareil partagé ; vous pouvez la supprimer ici à tout moment et fixer une limite de dépense dans la console.</p>
        <div class="ai-form">
          <input type="password" id="keyIn" placeholder="sk-ant-…" autocomplete="off" value="${esc(AI.key)}" aria-label="Clé API">
          <select id="modelIn" aria-label="Modèle">${AI.models.map(([v, l]) => `<option value="${v}" ${v === AI.model ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <div class="links"><button class="btn primary" id="keySave">Enregistrer</button><button class="btn" id="keyDel">Supprimer la clé</button></div>
          <p class="small" id="keyMsg" aria-live="polite"></p>
        </div>
      </details>`;

    if (window.LITHOS_APERCU) $('#aiSet', el).outerHTML = '<p class="muted" style="margin-top:2rem">Aperçu : la reconnaissance par IA fonctionne seulement sur le site publié.</p>';
    let current = null;
    const res = $('#photoRes', el);
    res.innerHTML = '<div class="card pad empty-photo"><p class="muted">Prenez ou choisissez une photo : une première analyse des couleurs s’affiche aussitôt, sans connexion. L’analyse IA propose ensuite un nom de roche et les tests pour le confirmer.</p></div>';

    async function onFile(e) {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      res.innerHTML = '<div class="card pad"><p class="muted">Lecture de la photo…</p></div>';
      try { current = await loadPhoto(file); } catch (err) { res.innerHTML = `<div class="card pad"><p>${esc(err.message)}</p></div>`; return; }
      $('#prevImg', el).src = current.dataUrl;
      $('#prev', el).hidden = false;
      current.local = analyseLocale(current.canvas);
      showLocal();
    }
    $('#camIn', el).addEventListener('change', onFile);
    $('#galIn', el).addEventListener('change', onFile);
    $('#ctxIn', el).addEventListener('change', (e) => store.set('gr-photo-ctx', e.target.value.trim()));

    function showLocal() {
      const L = current.local;
      res.innerHTML = `
        <div class="card pad">
          <h2 style="font-size:1.2rem">Analyse des couleurs <span class="muted small">(sur l’appareil)</span></h2>
          <div class="palette">${L.clusters.map((c) => `<span style="background:${c.hex};flex:${Math.max(c.share, 0.06)}" title="${Math.round(c.share * 100)} %"></span>`).join('')}</div>
          <p>Teinte dominante <strong>${T[L.teinte]}</strong>. ${L.hetero
            ? 'Plusieurs couleurs nettement distinctes : la roche est probablement faite de <strong>cristaux ou de fragments différents</strong> (roche grenue, détritique ou rubanée).'
            : 'Couleur assez <strong>homogène</strong> : grain fin, verre, roche faite d’un seul minéral, ou photo trop floue/éloignée.'}</p>
          <p class="small muted">Couleurs proches des illustrations de : ${L.proches.map((x) => rockLink(x.r.id)).join(', ')}. <em>Indicatif seulement : la couleur ne suffit pas à identifier une roche.</em></p>
          <div class="links"><button class="btn" id="toAssist">Continuer dans l’assistant (teinte pré-remplie)</button></div>
        </div>
        <div class="card pad" id="aiBox">
          <h2 style="font-size:1.2rem">Reconnaissance par IA</h2>
          ${AI.key
            ? `<p class="small muted">Modèle : ${esc((AI.models.find((m) => m[0] === AI.model) || [0, AI.model])[1])}. La photo, le lieu indiqué et vos réponses de l’assistant seront envoyés à Anthropic.</p>
               <button class="btn primary" id="aiGo">Analyser cette photo</button>`
            : `<p class="small">Configurez votre clé API ci-dessous pour obtenir une identification détaillée.</p>
               <button class="btn" id="aiCfg">Configurer</button>`}
          <div id="aiOut" aria-live="polite"></div>
        </div>`;
      $('#toAssist', res).addEventListener('click', () => {
        const ans = store.get('gr-ident', {}); ans.teinte = L.teinte; store.set('gr-ident', ans);
        location.hash = '#/identifier';
      });
      const cfg = $('#aiCfg', res);
      if (cfg) cfg.addEventListener('click', () => { const d = $('#aiSet', el); d.open = true; d.scrollIntoView({ behavior: 'smooth' }); $('#keyIn', el).focus(); });
      const go = $('#aiGo', res);
      if (go) go.addEventListener('click', runAI);
    }

    async function runAI() {
      const out = $('#aiOut', res), go = $('#aiGo', res);
      go.disabled = true; go.textContent = 'Analyse en cours…';
      out.innerHTML = '<p class="muted small" style="margin-top:.8rem">L’IA examine la photo (10 à 30 secondes)…</p>';
      const ans = store.get('gr-ident', {});
      const obs = QUESTIONS.filter((qq) => ans[qq.id]).map((qq) => `${qq.titre} : ${(qq.opts.find((o) => o[0] === ans[qq.id]) || [0, ans[qq.id]])[1]}`).join(' ; ');
      try {
        const r = await AI.analyse(current.dataUrl.split(',')[1], store.get('gr-photo-ctx', ''), obs);
        showAI(r, out);
      } catch (err) {
        const msg = !navigator.onLine ? 'Pas de connexion : l’analyse IA nécessite Internet.'
          : err.status === 401 ? 'Clé API refusée : vérifiez-la dans les réglages ci-dessous.'
          : err.status === 429 ? 'Trop de demandes ou crédit épuisé : réessayez plus tard ou vérifiez votre crédit.'
          : err.status === 529 || err.status === 503 ? 'Service momentanément surchargé : réessayez dans un instant.'
          : 'Erreur : ' + err.message;
        out.innerHTML = `<p class="error" style="margin-top:.8rem">${esc(msg)}</p>`;
      } finally { go.disabled = false; go.textContent = 'Relancer l’analyse'; }
    }

    function showAI(r, out) {
      const cands = (r.candidats || []).slice(0, 3);
      out.innerHTML = `
        ${r.photo_exploitable === false ? `<p class="error">Photo difficile à exploiter : ${esc(r.probleme_photo || '')}</p>` : ''}
        ${r.description ? `<p style="margin-top:.8rem">${esc(r.description)}</p>` : ''}
        <div class="ai-cands">${cands.map((c, i) => {
          const rock = c.id && BY_ID[c.id];
          const conf = Math.max(0, Math.min(100, Math.round(+c.confiance || 0)));
          return `<div class="ai-cand${i === 0 ? ' top' : ''}">
            ${rock ? `<a href="#/roche/${rock.id}" class="case ${fc(rock)}">${rendu(rock)}</a>` : '<div class="unknown">?</div>'}
            <div>
              <div class="ai-name">${rock ? `<a href="#/roche/${rock.id}">${esc(rock.nom)}</a>` : esc(c.nom || 'Hors catalogue')} <span class="score">${conf} %</span></div>
              <div class="bar"><i style="width:${conf}%;background:${conf > 60 ? 'var(--ok)' : conf > 30 ? 'var(--warn)' : 'var(--bad)'}"></i></div>
              ${c.indices ? `<p class="small"><strong>Pour :</strong> ${esc(c.indices)}</p>` : ''}
              ${c.contre ? `<p class="small muted"><strong>Contre :</strong> ${esc(c.contre)}</p>` : ''}
              ${rock ? `<div class="links">${starBtn(rock.id, 'btn small-btn')}<a class="btn small-btn" href="#/roche/${rock.id}">Voir la fiche</a></div>` : ''}
            </div></div>`;
        }).join('')}</div>
        ${r.tests && r.tests.length ? `<h3 style="font-family:var(--sans);font-size:1rem;margin-top:1rem">Pour confirmer</h3><ul class="checklist">${r.tests.map((t, i) => `<li><input type="checkbox" id="at${i}"><label for="at${i}">${esc(t)}</label></li>`).join('')}</ul>` : ''}
        ${r.conseil_photo ? `<p class="small muted" style="margin-top:.8rem">${esc(r.conseil_photo)}</p>` : ''}
        ${r.observations ? `<div class="links" style="margin-top:.8rem"><button class="btn" id="obsToAssist">Reporter ces observations dans l’assistant</button></div>` : ''}
        <p class="tiny muted" style="margin-top:.8rem">Identification automatique indicative : confirmez toujours avec les tests (acide, dureté, densité).</p>`;
      const b = $('#obsToAssist', out);
      if (b) b.addEventListener('click', () => {
        const ans = store.get('gr-ident', {});
        QUESTIONS.forEach((qq) => { const v = r.observations[qq.id]; if (v && qq.opts.some((o) => o[0] === v)) ans[qq.id] = v; });
        store.set('gr-ident', ans);
        location.hash = '#/identifier';
      });
    }

    // Réglages de la clé
    if (window.LITHOS_APERCU) return;
    $('#keySave', el).addEventListener('click', async () => {
      const k = $('#keyIn', el).value.trim(), msg = $('#keyMsg', el);
      AI.model = $('#modelIn', el).value;
      if (!k) { msg.textContent = 'Saisissez une clé.'; return; }
      AI.key = k;
      msg.textContent = 'Vérification de la clé…';
      try {
        await AI.call({ model: AI.model, max_tokens: 16, messages: [{ role: 'user', content: 'Réponds OK.' }] });
        msg.textContent = 'Clé valide et enregistrée sur cet appareil.';
        $('#keyState', el).textContent = '— clé enregistrée sur cet appareil';
        if (current) showLocal();
      } catch (err) {
        msg.textContent = err.status === 401 ? 'Clé refusée par Anthropic.' : 'Clé enregistrée, mais la vérification a échoué : ' + err.message;
      }
    });
    $('#modelIn', el).addEventListener('change', (e) => { AI.model = e.target.value; });
    $('#keyDel', el).addEventListener('click', () => {
      AI.key = ''; $('#keyIn', el).value = '';
      $('#keyMsg', el).textContent = 'Clé supprimée de cet appareil.';
      $('#keyState', el).textContent = '— à configurer';
      if (current) showLocal();
    });
  }

  function viewIdentifier(q) {
    const mode = ['cle', 'photo'].includes(q.mode) ? q.mode : 'assistant';
    app.innerHTML = `
      <div class="page-tete"><h1>Identifier une roche</h1></div>
      <div class="tabs" role="tablist">
        <button role="tab" aria-selected="${mode === 'assistant'}" data-mode="assistant">Décrire</button>
        <button role="tab" aria-selected="${mode === 'photo'}" data-mode="photo">Photo</button>
        <button role="tab" aria-selected="${mode === 'cle'}" data-mode="cle">Suivre la clé</button>
      </div>
      <div id="identBody"></div>`;
    $('.tabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-mode]');
      if (b) location.hash = '#/identifier' + (b.dataset.mode !== 'assistant' ? '?mode=' + b.dataset.mode : '');
    });
    if (mode === 'cle') return renderKey($('#identBody'), q);
    if (mode === 'photo') return renderPhoto($('#identBody'));
    const ans = store.get('gr-ident', {});
    $('#identBody').innerHTML = `
      <p class="muted">Renseignez ce que vous observez, laissez vide ce que vous ignorez. Les roches compatibles sont classées en direct. <a href="#/tests">Comment faire les tests ?</a></p>
      <div class="ident">
        <div id="qs">${QUESTIONS.map((qq) => `
          <div class="q" data-q="${qq.id}">
            <h3>${qq.titre}</h3><div class="help">${qq.help}</div>
            <div class="chips">${qq.opts.map(([v, l]) => `<button class="chip" data-v="${v}" aria-pressed="${ans[qq.id] === v}">${l}</button>`).join('')}</div>
          </div>`).join('')}
          <button class="btn" id="reset">Tout effacer</button>
        </div>
        <div class="results" id="listeRes"><h2>Roches compatibles</h2><div id="res"></div></div>
      </div>
      <button class="plateau" id="plateau" hidden></button>`;
    $('#plateau').addEventListener('click', () => $('#listeRes').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
    function update() {
      const scored = ROCHES.map((r) => Object.assign({ r }, scoreRock(r, ans)));
      const n = scored[0] ? scored[0].n : 0;
      const pl = $('#plateau'); pl.hidden = !n;
      if (!n) { $('#res').innerHTML = '<p class="muted">Commencez par choisir au moins un critère.</p>'; return; }
      scored.sort((a, b) => b.s - a.s || a.r.nom.localeCompare(b.r.nom, 'fr'));
      const top = scored.filter((x) => x.s >= 0.5).slice(0, 12), sures = scored.filter((x) => x.s >= 0.999).length;
      pl.innerHTML = `<span class="cases">${scored.slice(0, 3).map((x) => swatch(x.r)).join('')}</span><span class="t">${sures > 1 ? sures + ' roches correspondent' : sures === 1 ? esc(scored[0].r.nom) + ' correspond' : 'La plus proche : ' + esc(scored[0].r.nom.toLowerCase())}</span>${ICO.droite.replace('class="ico"', 'class="ico" style="transform:rotate(90deg)"')}`;
      $('#res').innerHTML = (top.length ? top : scored.slice(0, 5)).map((x) => `
        <a class="result" href="#/roche/${x.r.id}">${swatch(x.r)}
          <div><strong>${esc(x.r.nom)}</strong><div class="why">${x.bad.length ? 'En désaccord : ' + x.bad.join(', ') : 'Correspond à tous vos critères'}</div>
          <div class="bar"><i style="width:${Math.round(x.s * 100)}%;background:${x.s > 0.85 ? 'var(--ok)' : x.s > 0.65 ? 'var(--warn)' : 'var(--bad)'}"></i></div></div>
          <span class="score">${Math.round(x.s * 100)} %</span></a>`).join('') +
        `<p class="small muted" style="margin-top:.8rem">${n} critère${n > 1 ? 's' : ''} renseigné${n > 1 ? 's' : ''}. Confirmez toujours avec les tests de la fiche.</p>`;
    }
    $('#qs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-v]');
      if (!b) return;
      const qid = b.closest('[data-q]').dataset.q;
      ans[qid] = ans[qid] === b.dataset.v ? undefined : b.dataset.v;
      $$('[data-v]', b.parentNode).forEach((x) => x.setAttribute('aria-pressed', x.dataset.v === ans[qid]));
      store.set('gr-ident', ans); update();
    });
    $('#reset').addEventListener('click', () => { Object.keys(ans).forEach((k) => delete ans[k]); store.set('gr-ident', {}); $$('#qs [data-v]').forEach((x) => x.setAttribute('aria-pressed', false)); update(); });
    update();
  }
  function renderKey(el, q) {
    const path = (q.p || '').split('.').filter(Boolean).map(Number);
    let node = window.CLE.depart, crumbs = [], target = null;
    for (const idx of path) {
      const a = node.r[idx];
      if (!a) break;
      crumbs.push(a[0]);
      const [type, id] = a[1].split(':');
      if (type === 'k') node = window.CLE[id]; else { target = id; break; }
    }
    const go = (p) => '#/identifier?mode=cle' + (p.length ? '&p=' + p.join('.') : '');
    const back = path.length ? `<a class="btn" href="${go(path.slice(0, -1))}">Retour</a>` : '';
    const crumbHtml = crumbs.length ? `<ol class="key-path">${crumbs.map((c) => `<li>${esc(c)}</li>`).join('')}</ol>` : '';
    if (target) {
      const r = BY_ID[target];
      el.innerHTML = `<div class="key-box">${crumbHtml}
        
        <div class="key-result">
          <div class="case ${fc(r)}">${rendu(r)}</div>
          <div><h2>Probablement : ${esc(r.nom.toLowerCase())}</h2><p>${esc(r.resume)}</p>
            <h3 style="font-family:var(--sans);font-size:1rem">Vérifiez avec ces tests :</h3>
            <ul>${r.tests.slice(0, 3).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
            <div class="links"><a class="btn primary" href="#/roche/${r.id}">Voir la fiche complète</a>${back}<a class="btn ghost" href="${go([])}">Recommencer</a></div>
          </div></div>
          ${r.confusions.length ? `<p class="small muted" style="margin-top:1rem">Hésitation possible avec : ${r.confusions.map((c) => rockLink(c[0])).join(', ')}.</p>` : ''}
        </div>`;
      return;
    }
    el.innerHTML = `<div class="key-box">${crumbHtml}
      <div class="key-q">${esc(node.q)}</div>
      ${node.aide ? `<p class="small muted">${esc(node.aide)}</p>` : ''}
      <div class="answers">${node.r.map((a, i) => `<button data-i="${i}">${esc(a[0])}</button>`).join('')}</div>
      <div class="links" style="margin-top:1rem">${back}${path.length ? `<a class="btn ghost" href="${go([])}">Recommencer</a>` : ''}</div>
    </div>`;
    $('.answers', el).addEventListener('click', (e) => {
      const b = e.target.closest('[data-i]');
      if (b) location.hash = go(path.concat(+b.dataset.i));
    });
  }

  /* ---------- Tests ---------- */
  function viewTests() {
    const mohsColors = ['#c9c2b7', '#b9b0a4', '#a99c8f', '#9a897a', '#8a7765', '#7b6450', '#6b523c', '#5b4028', '#4c2e15', '#3c1c02'];
    app.innerHTML = `
      <div class="page-tete"><h1>Tests de terrain</h1></div>
      <p class="muted" style="max-width:62ch">Une identification fiable croise plusieurs indices : observation, dureté, réaction à l’acide, densité et contexte de terrain. Voici comment réaliser chaque test avec un matériel simple.</p>
      <div style="margin:1.8rem 0">
        <h2>Le kit du géologue amateur</h2>
        <ul class="kit">
          <li>Loupe ×10</li><li>Marteau de géologue + lunettes de protection</li><li>Flacon d’HCl dilué à 10 % (compte-gouttes)</li>
          <li>Couteau en acier ou clou</li><li>Plaque de verre et pièce de cuivre</li><li>Plaque de porcelaine non émaillée</li>
          <li>Petit aimant néodyme</li><li>Balance de cuisine précise</li><li>Carnet, crayon, sachets, marqueur</li><li>GPS / téléphone et carte géologique</li>
        </ul>
      </div>
      <div class="tests-grid">
        ${window.TESTS.map((t) => `
          <section class="test" id="test-${t.id}">
            <h2>${esc(t.titre)}</h2>
            <div class="mat"><strong>Matériel :</strong> ${esc(t.materiel)}</div>
            <p>${esc(t.principe)}</p>
            ${t.id === 'durete' ? `<div class="mohs" aria-hidden="true">${mohsColors.map((c, i) => `<div style="background:${c}">${i + 1}</div>`).join('')}</div>` : ''}
            <ol>${t.etapes.map((e) => `<li>${esc(e)}</li>`).join('')}</ol>
            ${t.lecture.length ? `<div class="table-wrap"><table><tbody>${t.lecture.map((l) => `<tr><th scope="row">${esc(l[0])}</th><td>${esc(l[1])}</td></tr>`).join('')}</tbody></table></div>` : ''}
            ${t.id === 'densite' ? `
              <form class="calc" id="calc" onsubmit="return false">
                <label>Masse dans l’air M (g)<input type="number" id="cM" min="0" step="0.1" inputmode="decimal" placeholder="ex. 132,5"></label>
                <label>Masse d’eau déplacée m (g)<input type="number" id="cm" min="0" step="0.1" inputmode="decimal" placeholder="ex. 49,8"></label>
                <output id="cOut">Entrez les deux mesures.</output>
              </form>` : ''}
          </section>`).join('')}
      </div>`;
    const cM = $('#cM'), cm = $('#cm'), out = $('#cOut');
    const calc = () => {
      const M = parseFloat(cM.value), m = parseFloat(cm.value);
      if (!(M > 0 && m > 0)) { out.textContent = 'Entrez les deux mesures.'; return; }
      const d = M / m;
      const cands = ROCHES.filter((r) => d >= r.densite[0] - 0.05 && d <= r.densite[1] + 0.05).sort((a, b) => Math.abs((a.densite[0] + a.densite[1]) / 2 - d) - Math.abs((b.densite[0] + b.densite[1]) / 2 - d)).slice(0, 8);
      out.innerHTML = `Densité : <strong>${num(d.toFixed(2))}</strong><br><span class="small">Compatible avec : ${cands.length ? cands.map((r) => rockLink(r.id)).join(', ') : 'aucune roche du guide'}</span>`;
    };
    cM.addEventListener('input', calc); cm.addEventListener('input', calc);
  }

  /* ---------- Minéraux ---------- */
  function viewMineraux() {
    app.innerHTML = `
      <div class="page-tete"><h1>Minéraux</h1><p>Les roches sont des assemblages de minéraux. Savoir reconnaître la vingtaine de minéraux les plus courants permet d’identifier la plupart des roches.</p></div>
      <div class="filters"><input type="search" id="mq" placeholder="vert, 7, clivage, aimant…" aria-label="Filtrer les minéraux"></div>
      <div class="min-liste" id="mt"></div>`;
    const rows = window.MINERAUX.map((m) => {
      const key = norm(m[0].split(' ')[0]);
      const rocks = ROCHES.filter((r) => r.mineraux.some((x) => norm(x[0]).includes(key))).slice(0, 6);
      return { m, rocks, s: norm(m.join(' ')) };
    });
    const draw = () => {
      const w = norm($('#mq').value).split(/\s+/).filter(Boolean);
      $('#mt').innerHTML = rows.filter((x) => w.every((k) => x.s.includes(k))).map(({ m, rocks }) => `
        <section class="mineral"><h2>${esc(m[0])}</h2>
          <dl>${['Couleur', 'Dureté', 'Éclat', 'Cassure', 'Indice clé'].map((k, i) => `<dt>${k}</dt><dd>${i === 4 ? '<strong>' : ''}${esc(m[i + 1])}${i === 4 ? '</strong>' : ''}</dd>`).join('')}</dl>
          ${rocks.length ? `<div>Présent dans : ${rocks.map((r) => rockLink(r.id)).join(', ')}</div>` : ''}</section>`).join('') || '<p class="empty">Aucun minéral ne correspond.</p>';
    };
    $('#mq').addEventListener('input', draw); draw();
  }

  /* ---------- Classification ---------- */
  function ptSVG() {
    const X = (t) => 70 + t * 0.54, Y = (p) => 30 + p * 113.3;
    const facies = [
      ['Diagenèse', 0, 200, 0, 0.5, '#cfc4b3', ['argilite']],
      ['Cornéennes (contact)', 350, 950, 0, 0.2, '#e3a87f', ['corneenne', 'skarn']],
      ['Schistes verts', 300, 500, 0.2, 0.9, '#8fbf8f', ['ardoise', 'phyllade', 'serpentinite']],
      ['Amphibolite', 480, 700, 0.2, 1.2, '#6fa08a', ['micaschiste', 'gneiss', 'amphibolite', 'marbre']],
      ['Granulite', 700, 1000, 0.2, 1.4, '#c98f74', ['granulite', 'migmatite']],
      ['Schistes bleus', 150, 420, 0.8, 1.45, '#7f95c9', ['schistebleu']],
      ['Éclogite', 450, 1000, 1.45, 2.8, '#b55d6a', ['eclogite']]
    ];
    let s = `<svg viewBox="0 0 680 418" role="img" aria-labelledby="ptT"><title id="ptT">Faciès métamorphiques en fonction de la pression et de la température</title>`;
    s += `<polygon points="${X(0)},${Y(0)} ${X(0)},${Y(3)} ${X(495)},${Y(3)}" fill="var(--ink-3)" opacity=".15"/>`;
    s += `<text x="${X(40)}" y="${Y(2.6)}" font-size="11" fill="var(--ink-3)">Domaine non atteint</text><text x="${X(40)}" y="${Y(2.75)}" font-size="11" fill="var(--ink-3)">sur Terre (trop froid)</text>`;
    facies.forEach(([n, t1, t2, p1, p2, c, rocks]) => {
      s += `<rect x="${X(t1)}" y="${Y(p1)}" width="${X(t2) - X(t1)}" height="${Y(p2) - Y(p1)}" fill="${c}" opacity=".55" rx="6"/>`;
      const cx = (X(t1) + X(t2)) / 2, cy = Y(p1) + (p2 - p1 > 0.3 ? 18 : 12);
      s += `<text x="${cx}" y="${cy}" font-size="12" font-weight="700" fill="var(--ink)" text-anchor="middle">${n}</text>`;
      if (p2 - p1 > 0.3) rocks.forEach((id, i) => {
        s += `<a href="#/roche/${id}"><text x="${cx}" y="${cy + 16 + i * 14}" font-size="11.5" fill="var(--ink)" text-anchor="middle" text-decoration="underline">${esc(BY_ID[id].nom)}</text></a>`;
      });
      else s += `<a href="#/roche/${rocks[0]}"><text x="${cx}" y="${cy + 12}" font-size="11" fill="var(--ink)" text-anchor="middle" text-decoration="underline">${rocks.map((id) => BY_ID[id].nom).join(', ')}</text></a>`;
    });
    s += `<path d="M ${X(790)} ${Y(0.03)} Q ${X(695)} ${Y(0.3)} ${X(678)} ${Y(0.8)} L ${X(668)} ${Y(1.6)} L ${X(676)} ${Y(2.9)}" stroke="var(--bad)" stroke-width="2" stroke-dasharray="6 4" fill="none"/>`;
    s += `<text x="${X(684)}" y="${Y(2.92)}" font-size="10.5" fill="var(--bad)">← début de fusion (migmatites)</text>`;
    s += `<rect x="${X(0)}" y="${Y(0)}" width="${X(1000) - X(0)}" height="${Y(3) - Y(0)}" fill="none" stroke="var(--ink-3)"/>`;
    for (let t = 0; t <= 1000; t += 200) s += `<text x="${X(t)}" y="${Y(3) + 16}" font-size="11" fill="var(--ink-2)" text-anchor="middle">${t}</text>`;
    for (let p = 0; p <= 3; p += 0.5) s += `<text x="${X(0) - 8}" y="${Y(p) + 4}" font-size="11" fill="var(--ink-2)" text-anchor="end">${num(p)}</text><text x="${X(1000) + 6}" y="${Y(p) + 4}" font-size="10" fill="var(--ink-3)">${Math.round(p * 33)} km</text>`;
    s += `<text x="${X(500)}" y="${Y(3) + 34}" font-size="12" fill="var(--ink-2)" text-anchor="middle">Température (°C)</text>`;
    s += `<text x="16" y="${Y(1.5)}" font-size="12" fill="var(--ink-2)" text-anchor="middle" transform="rotate(-90 16 ${Y(1.5)})">Pression (GPa)</text>`;
    return s + '</svg>';
  }
  function viewClassification() {
    const L = (ids) => ids.map(rockLink).join(' ');
    app.innerHTML = `
      <div class="page-tete"><h1>Classification</h1></div>
      <p class="muted" style="max-width:72ch">Cliquez sur un nom pour ouvrir sa fiche. Ces tableaux sont simplifiés : la classification officielle des roches magmatiques (diagramme QAPF de Streckeisen, diagramme TAS) repose sur des proportions minérales et des analyses chimiques.</p>

      <div class="section-title"><h2><span class="dot" style="color:var(--mag-f)"></span> Roches magmatiques</h2></div>
      <div class="deborde card">
        <p>Deux critères : la <strong>vitesse de refroidissement</strong> (taille des cristaux) et la <strong>composition chimique</strong> (teneur en silice SiO₂, qui va de pair avec la couleur).</p>
        <div class="table-wrap"><table class="classif">
          <thead><tr><th></th><th>Felsique / acide<br>&gt; 63 % SiO₂</th><th>Intermédiaire<br>52 – 63 %</th><th>Mafique / basique<br>45 – 52 %</th><th>Ultramafique<br>&lt; 45 %</th></tr></thead>
          <tbody>
            <tr><th scope="row">Plutonique<br><span class="small muted">grenue, refroidissement lent</span></th><td>${L(['granite', 'granodiorite', 'pegmatite'])}</td><td>${L(['diorite', 'syenite'])}</td><td>${L(['gabbro'])}</td><td>${L(['peridotite'])}</td></tr>
            <tr><th scope="row">Hypovolcanique<br><span class="small muted">filons, grain intermédiaire</span></th><td class="muted small">microgranite</td><td class="muted small">microdiorite</td><td>${L(['dolerite'])}</td><td>${L(['kimberlite'])}</td></tr>
            <tr><th scope="row">Volcanique<br><span class="small muted">microlitique, refroidissement rapide</span></th><td>${L(['rhyolite', 'dacite'])}</td><td>${L(['andesite', 'trachyte', 'phonolite'])}</td><td>${L(['basalte'])}</td><td>${L(['komatiite'])}</td></tr>
            <tr><th scope="row">Vitreuse / pyroclastique</th><td>${L(['obsidienne', 'ponce', 'ignimbrite'])}</td><td>${L(['tuf'])}</td><td>${L(['scorie'])}</td><td class="muted">—</td></tr>
            <tr class="silica"><th scope="row">Teinte</th><td style="background:#efe3d6;color:#5a4636">Claire</td><td style="background:#b9aa99;color:#2c2018">Moyenne</td><td style="background:#4d4741;color:#fff">Sombre</td><td style="background:#5d6b3a;color:#fff">Verte, très dense</td></tr>
          </tbody></table></div>
        <p class="small muted" style="margin-top:.8rem">Trachyte, phonolite et syénite appartiennent à la série alcaline (riche en Na et K) ; ils sont rangés ici avec les intermédiaires pour simplifier.</p>
      </div>

      <div class="section-title"><h2><span class="dot" style="color:var(--sed-f)"></span> Roches sédimentaires</h2></div>
      <div class="deborde card">
        <div class="table-wrap"><table class="classif">
          <thead><tr><th>Origine</th><th>Critère</th><th>Roches</th></tr></thead>
          <tbody>
            <tr><th scope="row" rowspan="4">Détritiques<br><span class="small muted">débris de roches</span></th><td>&gt; 2 mm (rudites)</td><td>${L(['conglomerat', 'breche'])}</td></tr>
            <tr><td>0,063 – 2 mm, sables (arénites)</td><td>${L(['gres', 'arkose', 'grauwacke'])}</td></tr>
            <tr><td>4 – 63 µm, silts</td><td>${L(['loess'])}</td></tr>
            <tr><td>&lt; 4 µm, argiles (lutites)</td><td>${L(['argile', 'argilite', 'marne'])}</td></tr>
            <tr><th scope="row">Carbonatées<br><span class="small muted">biochimiques et chimiques</span></th><td>Calcite, dolomite</td><td>${L(['calcaire', 'craie', 'oolithique', 'lumachelle', 'travertin', 'dolomie'])}</td></tr>
            <tr><th scope="row">Siliceuses</th><td>Silice biogène ou chimique</td><td>${L(['silex', 'chert', 'diatomite'])}</td></tr>
            <tr><th scope="row">Évaporites</th><td>Précipitation de sels</td><td>${L(['gypse', 'halite'])}</td></tr>
            <tr><th scope="row">Organiques</th><td>Matière végétale</td><td>${L(['lignite', 'houille'])}</td></tr>
            <tr><th scope="row">Résiduelles</th><td>Altération tropicale</td><td>${L(['bauxite', 'laterite'])}</td></tr>
            <tr><th scope="row">Ferrifères</th><td>Précipitation du fer</td><td>${L(['ferrubane'])}</td></tr>
            <tr><th scope="row">Volcano-sédimentaires</th><td>Débris volcaniques</td><td>${L(['tuf', 'ignimbrite'])}</td></tr>
          </tbody></table></div>
      </div>

      <div class="section-title"><h2><span class="dot" style="color:var(--met-f)"></span> Roches métamorphiques</h2></div>
      <div class="deborde card">
        <h3>Séries métamorphiques : une même roche à des degrés croissants</h3>
        <p class="small muted">Roche d’origine (protolithe) → transformation avec l’augmentation de la température et de la pression.</p>
        <div class="series"><span class="s">Argile</span><i>→</i>${L(['argilite'])}<i>→</i>${L(['ardoise'])}<i>→</i>${L(['phyllade'])}<i>→</i>${L(['micaschiste'])}<i>→</i>${L(['gneiss'])}<i>→</i>${L(['migmatite'])}</div>
        <div class="series"><span class="s">Basalte / gabbro</span><i>→</i><span class="s">schiste vert</span><i>→</i>${L(['amphibolite'])}<i>→</i>${L(['granulite'])}</div>
        <div class="series"><span class="s">Basalte (subduction)</span><i>→</i>${L(['schistebleu'])}<i>→</i>${L(['eclogite'])}</div>
        <div class="series">${L(['calcaire'])}<i>→</i>${L(['marbre'])}<span class="s" style="margin-left:1rem">${L(['gres'])}</span><i>→</i>${L(['quartzite'])}</div>
        <div class="series">${L(['peridotite'])}<i>→</i>${L(['serpentinite'])}<i>→</i>${L(['steatite'])}</div>
        <div class="series">${L(['granite'])}<i>→</i><span class="s">orthogneiss</span> ${L(['gneiss'])} <i>·</i> <span class="s">cisaillement</span><i>→</i>${L(['mylonite'])}</div>
        <h3 style="margin-top:1.4rem">Faciès métamorphiques</h3>
        <div class="pt">${ptSVG()}</div>
        <p class="small muted">Limites approximatives. 1 GPa ≈ 33 km de profondeur dans la croûte.</p>
      </div>`;
  }

  /* ---------- Carte ---------- */
  function viewCarte(q) {
    const on = new Set(q.famille ? [q.famille] : Object.keys(FAM));
    app.innerHTML = `
      <div class="page-tete"><h1>Où les voir</h1></div>
      <div class="chips" id="mf" style="margin-bottom:1rem">${Object.entries(FAM).map(([k, f]) => `<button class="chip" data-f="${k}" aria-pressed="${on.has(k)}"><span class="dot" style="color:${f.hex}"></span>${f.nom}</button>`).join('')}</div>
      <div class="bigmap" id="bigmap"></div>`;
    const m = makeMap($('#bigmap'), { minZoom: 2, scrollWheelZoom: true });
    if (!m) return;
    if (innerWidth < 700) m.setView([46.5, 3], 5); else m.setView([30, 5], 2);
    const layers = {};
    Object.keys(FAM).forEach((k) => (layers[k] = L.layerGroup()));
    ROCHES.forEach((r) => r.lieux.forEach((l) => {
      L.circleMarker([l[2], l[3]], { pane: 'points', radius: 8, color: '#fff', weight: 1.5, fillColor: FAM[r.famille].hex, fillOpacity: 0.95 })
        .bindPopup(() => `<a href="#/roche/${r.id}">${swatch(r)}${esc(r.nom)}</a><br>${esc(l[0])}, ${esc(l[1])}`, { minWidth: 170 })
        .addTo(layers[r.famille]);
    }));
    Object.keys(layers).forEach((k) => on.has(k) && layers[k].addTo(m));
    $('#mf').addEventListener('click', (e) => {
      const b = e.target.closest('[data-f]');
      if (!b) return;
      const k = b.dataset.f;
      if (on.has(k)) { on.delete(k); m.removeLayer(layers[k]); } else { on.add(k); layers[k].addTo(m); }
      b.setAttribute('aria-pressed', on.has(k));
    });
  }

  /* ---------- Glossaire ---------- */
  function viewGlossaire() {
    app.innerHTML = `
      <div class="page-tete"><h1>Glossaire</h1></div>
      <div class="filters"><input type="search" id="gq" placeholder="Rechercher un terme" aria-label="Rechercher un terme"></div>
      <dl class="gloss" id="gl"></dl>`;
    const draw = () => {
      const w = norm($('#gq').value);
      $('#gl').innerHTML = window.GLOSSAIRE.filter((g) => !w || norm(g.join(' ')).includes(w)).map((g) => `<dt>${esc(g[0])}</dt><dd>${esc(g[1])}</dd>`).join('') || '<p class="muted">Aucun terme.</p>';
    };
    $('#gq').addEventListener('input', draw); draw();
  }

  function view404() {
    app.innerHTML = `<div class="empty"><h1>Page introuvable</h1><p><a class="btn" href="#/">Retour à l’accueil</a></p></div>`;
  }

  /* =========================================================
   * Routeur
   * ========================================================= */
  let currentRoute = '';
  function parse() {
    const h = location.hash.replace(/^#\/?/, '');
    const [path, qs] = h.split('?');
    return { path: path || '', q: Object.fromEntries(new URLSearchParams(qs || '')) };
  }
  function render() {
    const { path, q } = parse();
    const changedPage = path !== currentRoute;
    currentRoute = path;
    clearMaps();
    $$('.modal').forEach((m) => m.remove());
    if (paillasse) { paillasse.destroy(); paillasse = null; }
    const [seg, arg] = path.split('/');
    const titles = { '': '', mystere: 'Roche mystère', savoir: 'Savoir', catalogue: 'Les roches', identifier: 'Identifier', tests: 'Tests', mineraux: 'Minéraux', classification: 'Classification', carte: 'Carte', glossaire: 'Glossaire' };
    switch (seg) {
      case '': viewHome(); break;
      case 'catalogue': viewCatalogue(q); break;
      case 'roche': viewRoche(arg); break;
      case 'identifier': viewIdentifier(q); break;
      case 'mystere': viewMystere(); break;
      case 'savoir': viewSavoir(); break;
      case 'tests': viewTests(); break;
      case 'mineraux': viewMineraux(); break;
      case 'classification': viewClassification(); break;
      case 'carte': viewCarte(q); break;
      case 'glossaire': viewGlossaire(); break;
      default: view404();
    }
    const t = seg === 'roche' && BY_ID[arg] ? BY_ID[arg].nom : titles[seg];
    document.title = t ? t + ' | Lithos' : 'Lithos, le guide des roches';
    const actif = { roche: 'catalogue' }[seg] || seg, savoir = ['tests', 'mineraux', 'classification', 'glossaire'].includes(seg);
    $$('#nav a, #tabbar a').forEach((a) => { const on = a.dataset.r === actif || (a.dataset.r === 'savoir' && savoir); a.classList.toggle('active', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (changedPage) window.scrollTo(0, 0);
  }

  window.addEventListener('hashchange', render);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $$('.modal').forEach((m) => m.remove()); });

  /* =========================================================
   * Interface globale
   * ========================================================= */
  $('#themeBtn').addEventListener('click', () => {
    const t = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('gr-theme', t); } catch (e) {}
  });
  const vEl = $('#appVersion');
  if (vEl) vEl.textContent = 'Lithos ' + APP_VERSION;
  const pt = $('#photosToggle');
  pt.checked = Photos.enabled;
  pt.addEventListener('change', () => {
    Photos.enabled = pt.checked;
    store.set('gr-photos-on', pt.checked);
    render();
    if (pt.checked) Photos.prefetch();
  });

  /* Application installable (PWA) */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // Une nouvelle version vient d'être installée : on recharge une fois
      if (hadController && !reloading) { reloading = true; location.reload(); }
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .then((reg) => reg.update())
      .catch(() => { /* non disponible (iframe, navigateur privé…) */ });
  }
  let installEvt = null;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ib = $('#installBtn');
  if (!standalone() && !window.LITHOS_APERCU) ib.hidden = false;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; ib.hidden = false; });
  function installHelp() {
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const inApp = /FBAN|FBAV|Instagram|Line\/|GitHub|Snapchat|; wv\)/.test(ua);
    const samsung = /SamsungBrowser/.test(ua);
    let steps;
    if (ios) steps = ['Ouvrez cette page dans <strong>Safari</strong> (pas dans une autre appli).', 'Touchez le bouton <strong>Partager</strong> (carré avec une flèche vers le haut).', 'Choisissez <strong>Sur l’écran d’accueil</strong>, puis <strong>Ajouter</strong>.'];
    else if (samsung) steps = ['Touchez le menu <strong>≡</strong> en bas à droite.', 'Choisissez <strong>Ajouter page à</strong> → <strong>Écran d’accueil</strong>.'];
    else steps = [
      'Si la page est ouverte dans une autre appli (barre avec une croix en haut), touchez <strong>⋮</strong> puis <strong>Ouvrir dans Chrome</strong>.',
      'Dans Chrome, touchez <strong>⋮</strong> en haut à droite.',
      'Choisissez <strong>Installer l’application</strong> (ou <strong>Ajouter à l’écran d’accueil</strong>).'];
    const d = document.createElement('div');
    d.className = 'modal';
    d.innerHTML = `<div class="card pad modal-box" role="dialog" aria-modal="true" aria-labelledby="mT">
      <h2 id="mT">Installer Lithos</h2>
      ${inApp && !ios ? '<p class="small muted">Vous êtes dans le navigateur d’une autre application : l’installation n’y est pas possible.</p>' : ''}
      <ol>${steps.map((s) => `<li>${s}</li>`).join('')}</ol>
      <p class="small muted">L’icône « Lithos » apparaîtra sur l’écran d’accueil ; le guide fonctionnera aussi hors ligne.</p>
      <button class="btn primary" id="mClose">J’ai compris</button></div>`;
    document.body.appendChild(d);
    const close = () => d.remove();
    d.addEventListener('click', (e) => { if (e.target === d || e.target.id === 'mClose') close(); });
  }
  ib.addEventListener('click', async () => {
    if (!installEvt) return installHelp();
    installEvt.prompt();
    try { await installEvt.userChoice; } catch (e) {}
    installEvt = null;
    if (standalone()) ib.hidden = true;
  });
  window.addEventListener('appinstalled', () => { $('#installBtn').hidden = true; });

  render();
  Photos.prefetch();
})();
