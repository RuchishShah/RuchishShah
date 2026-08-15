import { PARTS, VERSIONS, SOURCES, VIEWS } from './data/vehicle.js';

const $ = (sel) => document.querySelector(sel);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

const STAGE_LABELS = {
  ship: { title: 'Starship', sub: 'upper stage' },
  booster: { title: 'Super Heavy', sub: 'booster' },
};

const GROUP_ORDER = ['Structure', 'Propellant', 'Propulsion', 'Aerodynamics', 'Thermal', 'Recovery'];

export function createUI(handlers) {
  /* -------------------------------------------------------- version tabs -- */
  const versionBar = $('.version-switch');
  for (const v of Object.values(VERSIONS)) {
    const b = el('button', null, `${v.short} · ${v.name}`);
    b.type = 'button';
    b.role = 'tab';
    b.dataset.version = v.id;
    b.title = `${v.name} (${v.years}) — ${v.tagline}`;
    b.addEventListener('click', () => handlers.onVersion(v.id));
    versionBar.appendChild(b);
  }

  /* ------------------------------------------------------ camera presets -- */
  const presetBar = $('#view-presets');
  for (const view of VIEWS) {
    const b = el('button', 'preset-btn');
    b.type = 'button';
    b.dataset.view = view.id;
    b.append(view.label);
    const k = el('kbd', null, view.key);
    b.appendChild(k);
    b.addEventListener('click', () => handlers.onPreset(view.id));
    presetBar.appendChild(b);
  }

  /* ---------------------------------------------------------- part list --- */
  const listEl = $('#part-list');

  function renderPartList(version, selectedId) {
    listEl.replaceChildren();
    for (const stage of ['ship', 'booster']) {
      const meta = STAGE_LABELS[stage];
      const h = el('div', 'stage-heading');
      h.append(meta.title, el('span', null, meta.sub));
      listEl.appendChild(h);

      const inStage = PARTS.filter((p) => p.stage === stage);
      const groups = [...new Set(inStage.map((p) => p.group))].sort(
        (a, b) => GROUP_ORDER.indexOf(a) - GROUP_ORDER.indexOf(b)
      );

      for (const group of groups) {
        listEl.appendChild(el('div', 'group-heading', group));
        for (const p of inStage.filter((x) => x.group === group)) {
          const b = el('button', 'part-item');
          b.type = 'button';
          b.dataset.part = p.id;
          b.dataset.internal = String(!!p.internal);
          b.setAttribute('aria-current', String(p.id === selectedId));
          b.appendChild(el('span', 'dot'));
          b.appendChild(el('span', null, resolveLabel(p, version)));
          if (p.internal) b.appendChild(el('span', 'tag', 'internal'));
          b.addEventListener('click', () => handlers.onSelect(p.id));
          listEl.appendChild(b);
        }
      }
    }
  }

  function setSelected(id) {
    for (const b of listEl.querySelectorAll('.part-item')) {
      b.setAttribute('aria-current', String(b.dataset.part === id));
    }
  }

  function setActiveVersion(id) {
    for (const b of versionBar.querySelectorAll('button')) {
      b.setAttribute('aria-selected', String(b.dataset.version === id));
    }
  }

  /* --------------------------------------------------------- info panel --- */
  const infoTitle = $('#info-title');
  const infoBody = $('#info-body');

  function showVehicle(version) {
    infoTitle.textContent = `${version.short} overview`;
    infoBody.replaceChildren();

    infoBody.appendChild(el('p', 'eyebrow', `${version.name} · ${version.years}`));
    infoBody.appendChild(el('h3', null, 'Starship / Super Heavy'));
    infoBody.appendChild(el('p', 'blurb', version.tagline));

    const stats = el('div', 'stat-grid');
    const add = (value, label) => {
      const s = el('div', 'stat');
      s.appendChild(el('b', null, value));
      s.appendChild(el('span', null, label));
      stats.appendChild(s);
    };
    add(`${version.stackHeight} m`, 'stack height');
    add(`${version.diameter} m`, 'diameter');
    add(`${approx(version.liftoffMassApprox)}${fmt(version.liftoffMass)} t`, 'liftoff mass');
    add(`${version.payloadLeo} t`, 'payload to LEO');
    add(`${approx(version.booster.thrustApprox)}${version.booster.thrust} MN`, 'liftoff thrust');
    add(`${version.booster.engines + version.ship.seaLevel + version.ship.vacuum}`, 'raptor engines');
    infoBody.appendChild(stats);

    infoBody.appendChild(specTable([
      ['Booster height', `${version.booster.height} m`],
      ['Ship height', `${version.ship.height} m`],
      ['Booster propellant', `${approx(version.booster.propellantApprox)}${fmt(version.booster.propellant)} t`],
      ['Ship propellant', `${fmt(version.ship.propellant)} t`],
      ['Propellants', 'Liquid methane + liquid oxygen'],
      ['Engine', `${version.booster.engineName} · full-flow staged combustion`],
      ['Recovery', 'Both stages caught by tower arms'],
    ]));

    if (version.notes?.length) {
      infoBody.appendChild(el('h3', null, 'What changed'));
      const ul = el('ul', 'note-list');
      for (const n of version.notes) ul.appendChild(el('li', null, n));
      infoBody.appendChild(ul);
    }

    const hint = el('div', 'hint');
    hint.innerHTML =
      'Click any part in the 3D view to inspect it. Turn on <strong>Cutaway</strong> to see ' +
      'the tanks, bulkheads and downcomers inside.';
    infoBody.appendChild(hint);
  }

  function showPart(p, version) {
    const label = resolveLabel(p, version);
    infoTitle.textContent = STAGE_LABELS[p.stage].title;
    infoBody.replaceChildren();

    infoBody.appendChild(el('p', 'eyebrow', `${p.group}${p.internal ? ' · internal' : ''}`));
    infoBody.appendChild(el('h3', null, label));
    infoBody.appendChild(el('p', 'blurb', p.blurb));

    const rows = typeof p.specs === 'function' ? p.specs(version) : p.specs || [];
    if (rows.length) infoBody.appendChild(specTable(rows));

    if (p.internal) {
      const hint = el('div', 'hint');
      hint.innerHTML = 'This part sits inside the hull — it is only drawn while <strong>Cutaway</strong> is on.';
      infoBody.appendChild(hint);
    }
  }

  function specTable(rows) {
    const t = el('table', 'spec-table');
    const tb = el('tbody');
    for (const [k, v] of rows) {
      const tr = el('tr');
      tr.appendChild(el('td', null, k));
      tr.appendChild(el('td', null, v));
      tb.appendChild(tr);
    }
    t.appendChild(tb);
    return t;
  }

  /* -------------------------------------------------------------- modal --- */
  const modal = $('#modal');
  const modalTitle = $('#modal-title');
  const modalBody = $('#modal-body');

  function openModal(title, html) {
    modalTitle.textContent = title;
    modalBody.innerHTML = html;
    modal.hidden = false;
  }
  const closeModal = () => (modal.hidden = true);
  $('#modal-close').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  $('#btn-help').addEventListener('click', () =>
    openModal(
      'How to use',
      `<h3>Navigating</h3>
       <ul>
         <li>Drag to orbit, scroll or pinch to zoom, right-drag to pan.</li>
         <li>Click any surface to select that component.</li>
         <li>Use the camera presets to jump to a section of the vehicle.</li>
       </ul>
       <h3>Modes</h3>
       <ul>
         <li><strong>Cutaway</strong> slices the vehicle down its centreline and reveals the
             propellant tanks, common bulkheads, downcomers and nose header tanks.</li>
         <li><strong>Exploded</strong> pulls every assembly apart along its mounting axis.</li>
         <li><strong>Hot-stage separation</strong> plays the staging event: the ship lights its
             engines while still attached and flies off the booster.</li>
         <li><strong>Cryo frost</strong> shows the rime that forms wherever cryogenic propellant
             touches the wall — so the frost line is also a readout of where each tank sits.</li>
       </ul>
       <h3>Rendering</h3>
       <ul>
         <li><strong>Light</strong> moves the sun. The sky is a physical scattering model, and it
             is what the stainless steel reflects, so the time of day changes the whole look.</li>
         <li><strong>Quality</strong> trades detail for frame rate: mesh density, texture size,
             shadow resolution, ambient occlusion and bloom. It starts on a tier picked from your
             device, and switching rebuilds the model.</li>
       </ul>
       <h3>Keyboard</h3>
       ${VIEWS.map((v) => keyRow(v.key, v.label)).join('')}
       ${keyRow('X', 'Toggle cutaway')}
       ${keyRow('E', 'Toggle exploded view')}
       ${keyRow('L', 'Toggle labels')}
       ${keyRow('F', 'Toggle engines lit')}
       ${keyRow('G', 'Toggle cryo frost')}
       ${keyRow('Space', 'Play separation')}
       ${keyRow('Esc', 'Deselect')}
       <h3>Accuracy</h3>
       <p>The geometry is modelled procedurally from published dimensions, photographs and
       official renders. It is a faithful schematic, not an engineering drawing — proportions of
       major sections are to scale, small hardware is representative.</p>`
    )
  );

  $('#btn-sources').addEventListener('click', () =>
    openModal(
      'Sources',
      `<p>Every figure in this app comes from publicly available material. Numbers SpaceX has
        never formally published are shown with a “≈”.</p>
       <ul>${SOURCES.map((s) => `<li><a href="${s.url}" target="_blank" rel="noopener">${s.label}</a></li>`).join('')}</ul>
       <h3>Note</h3>
       <p>Starship is an actively evolving vehicle and public figures shift between test flights.
       Treat these as best published values at the time of writing, not certified specifications.
       This project is not affiliated with or endorsed by SpaceX.</p>`
    )
  );

  /* ------------------------------------------------------ mobile drawers -- */
  const openPanel = (id, open) => {
    const p = document.getElementById(id);
    if (p) p.dataset.open = String(open);
  };
  $('#btn-parts').addEventListener('click', () => {
    const p = $('#panel-parts');
    openPanel('panel-parts', p.dataset.open !== 'true');
  });
  for (const b of document.querySelectorAll('[data-close]')) {
    b.addEventListener('click', () => openPanel(b.dataset.close, false));
  }

  return {
    renderPartList,
    setSelected,
    setActiveVersion,
    showVehicle,
    showPart,
    openModal,
    closeModal,
    isModalOpen: () => !modal.hidden,
    openInfoDrawer: () => openPanel('panel-info', true),
    resolveLabel,
  };
}

function keyRow(key, label) {
  return `<div class="key-row"><span>${label}</span><kbd>${key}</kbd></div>`;
}

function resolveLabel(p, version) {
  if (typeof p.label === 'function') return p.label(version);
  if (p.id === 'booster-engines' && version) return `${version.booster.engines} × ${version.booster.engineName}`;
  if (p.id === 'ship-engines-sl' && version) return `${version.ship.seaLevel} × sea-level Raptor`;
  if (p.id === 'ship-engines-vac' && version) return `${version.ship.vacuum} × Raptor Vacuum`;
  if (p.id === 'grid-fins' && version) return `${version.booster.gridFins} × grid fin`;
  return p.label;
}

function fmt(n) {
  return n.toLocaleString('en-US');
}

function approx(flag) {
  return flag ? '≈' : '';
}
