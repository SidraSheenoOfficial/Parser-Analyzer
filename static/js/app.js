/* =====================================================================
   app.js  — Parser Analyzer Main Application Logic
   Maps to actual Flask API response structure
   ===================================================================== */

'use strict';

/* ─── State ─── */
const State = {
  currentData: null,
  traceSteps: [],
  traceIdx: 0,
  traceTimer: null,
  voiceOn: false,
  animSpeed: 1,
  bgScene: null,
  heroScene: null,
  welcomeScene: null,
  treeViz: null,
  dfaViz: null,
  stackViz: null,
  liveAnim: new LiveParseAnimator()
};
window.ANIM_SPEED = 1;

/* ─── Boot ─── */
document.addEventListener('DOMContentLoaded', () => {
  VoiceSystem.init();
  if (document.getElementById('bgCanvas')) {
    State.bgScene = new BackgroundScene('bgCanvas');
  }
  if (document.getElementById('hero3DContainer')) {
    State.heroScene = new HeroConstellation('hero3DContainer');
  }
  if (document.getElementById('workspaceSection')) {
    State.stackViz = new StackVisualizer('stackVizStage', 'inputTokenRow', 'saText');
    loadPresets();
  }
  wireUI();
});

function ensureVisibleView() {
  const studyPage = document.getElementById('studyPage');
  if (studyPage && studyPage.style.display === 'flex') return;
  const pageMain = document.getElementById('pageMain');
  if (pageMain && pageMain.style.display === 'none') {
    pageMain.style.display = 'block';
  }
}

function openWorkspace(opts) {
  if (document.getElementById('workspaceSection')) {
    if (opts && opts.m) {
      const radio = document.querySelector(`input[name="method"][value="${opts.m}"]`);
      if (radio) radio.checked = true;
    }
    return;
  }
  const q = new URLSearchParams();
  if (opts && opts.g) q.set('g', opts.g);
  if (opts && opts.i) q.set('i', opts.i);
  if (opts && opts.m) q.set('m', opts.m);
  if (opts && opts.auto) q.set('auto', '1');
  const qs = q.toString();
  window.location.href = '/workspace' + (qs ? '?' + qs : '');
}

function closeWorkspace() {
  if (!document.getElementById('workspaceSection')) return;
  window.location.href = '/';
}

window.openWorkspace     = openWorkspace;
window.closeWorkspace    = closeWorkspace;
window.ensureVisibleView = ensureVisibleView;

/* ─────────────────────────────────────────────────────────────────────
   PRESET GRAMMARS
   ───────────────────────────────────────────────────────────────────── */
const PRESET_GROUPS = [
  { label: 'Works with LL(1)', keys: ['expr_ll1', 'nullable_eps', 'balanced_parens'] },
  { label: 'Needs LR', keys: ['expr_classic', 'lalr_not_slr', 'clr_not_lalr', 'statements'] },
  { label: 'Conflicts', keys: ['rr_conflict', 'dangling_else', 'palindromes', 'sr_conflict'] },
  { label: 'Grammar problems', keys: ['indirect_lr', 'common_prefix'] },
];

const METHOD_BADGE_MAP = {
  recursive_descent: 'Rec. Descent',
  ll1: 'LL(1)',
  operator_precedence: 'Op. Prec.',
  lr0: 'LR(0)',
  slr1: 'SLR(1)',
  lalr1: 'LALR(1)',
  clr1: 'CLR(1)',
};

async function loadPresets() {
  try {
    const res  = await fetch('/api/presets');
    const data = await res.json();
    // API returns { presets: { key: { title, grammar, default_input, ... } } }
    const presets = data.presets || data;
    const sel = document.getElementById('presetSelect');
    if (!sel) return;

    const used = new Set();
    PRESET_GROUPS.forEach(group => {
      const og = document.createElement('optgroup');
      og.label = group.label;
      group.keys.forEach(key => {
        const info = presets[key];
        if (!info) return;
        used.add(key);
        const opt = document.createElement('option');
        opt.value = key;
        opt.textContent = info.title || key;
        og.appendChild(opt);
      });
      if (og.children.length) sel.appendChild(og);
    });

    const remaining = Object.keys(presets).filter(k => !used.has(k));
    if (remaining.length) {
      const og = document.createElement('optgroup');
      og.label = 'Other';
      remaining.forEach(key => {
        const opt = document.createElement('option');
        opt.value = key;
        opt.textContent = presets[key].title || key;
        og.appendChild(opt);
      });
      sel.appendChild(og);
    }

    sel.addEventListener('change', () => {
      if (!sel.value) return;
      const p = presets[sel.value];
      document.getElementById('grammarInput').value = p.grammar || '';
      document.getElementById('inputString').value  = p.default_input || p.input || '';
      updateGrammarGutter();
      renderInputTokenChips();
      const method = p.recommended_method;
      if (method) {
        const radio = document.querySelector(`input[name="method"][value="${method}"]`);
        if (radio) radio.checked = true;
      }
    });

    // Sync & wire Quick-Start Onboarding Cards from the same /api/presets data
    document.querySelectorAll('.onboard-card[data-preset]').forEach(card => {
      const key = card.dataset.preset;
      const p = presets[key];
      if (!p) return;
      const titleEl = card.querySelector('.oc-title');
      const codeEl  = card.querySelector('.oc-code');
      const badgeEl = card.querySelector('.oc-badge');
      if (titleEl && p.title) titleEl.textContent = p.title;
      if (codeEl && p.grammar) {
        codeEl.textContent = p.grammar.split('\n').slice(0, 2).join(' · ').replace(/->/g, '→');
      }
      if (badgeEl && p.recommended_method) {
        badgeEl.textContent = METHOD_BADGE_MAP[p.recommended_method] || p.recommended_method.toUpperCase();
      }
      card.addEventListener('click', () => {
        sel.value = key;
        document.getElementById('grammarInput').value = p.grammar || '';
        document.getElementById('inputString').value  = p.default_input || p.input || '';
        updateGrammarGutter();
        renderInputTokenChips();
        if (p.recommended_method) {
          const radio = document.querySelector(`input[name="method"][value="${p.recommended_method}"]`);
          if (radio) radio.checked = true;
        }
        runAnalysis();
      });
    });
  } catch (e) { console.error('Preset load failed:', e); }
}

/* ─────────────────────────────────────────────────────────────────────
   WIRE UI
   ───────────────────────────────────────────────────────────────────── */
function wireUI() {
  document.getElementById('heroTryExampleBtn')?.addEventListener('click', () => {
    openWorkspace({
      g: "E -> E + T | T\nT -> T * F | F\nF -> ( E ) | id",
      i: "id + id * id",
      m: "slr1",
      auto: true
    });
  });
  document.getElementById('footerStudyBtn')?.addEventListener('click', () => window.StudyModule?.openStudy());
  document.getElementById('analyzeBtn')?.addEventListener('click', runAnalysis);

  /* Grammar rule gutter & live token chips */
  const gInput = document.getElementById('grammarInput');
  const iInput = document.getElementById('inputString');
  if (gInput) {
    gInput.addEventListener('input', () => { updateGrammarGutter(); renderInputTokenChips(); });
    updateGrammarGutter();
  }
  if (iInput) {
    iInput.addEventListener('input', () => renderInputTokenChips());
    renderInputTokenChips();
  }

  /* Step Scrubber */
  document.getElementById('traceStepScrubber')?.addEventListener('input', (e) => {
    setTraceStep(Number(e.target.value) || 0);
  });

  /* Keyboard shortcuts for Trace playback */
  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    if (tag === 'textarea' || tag === 'input' || tag === 'select') return;
    if (!State.traceSteps || !State.traceSteps.length) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); setTraceStep(State.traceIdx - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); setTraceStep(State.traceIdx + 1); }
    else if (e.key === ' ') { e.preventDefault(); togglePlay(); }
    else if (e.key === 'Home') { e.preventDefault(); setTraceStep(0); }
    else if (e.key === 'End') { e.preventDefault(); setTraceStep(State.traceSteps.length - 1); }
  });

  /* One-Click Sample Scenario Cards */
  const SCENARIOS = {
    expr_prec: {
      grammar: "E -> E + T | T\nT -> T * F | F\nF -> ( E ) | id",
      input: "id + id * id",
      method: "slr1"
    },
    ll1_pred: {
      grammar: "E -> T E'\nE' -> + T E' | e\nT -> F T'\nT' -> * F T' | e\nF -> ( E ) | id",
      input: "id + id * id",
      method: "ll1"
    },
    slr_lalr: {
      grammar: "S -> L = R | R\nL -> * R | id\nR -> L",
      input: "id = * id",
      method: "lalr1"
    },
    invalid_diag: {
      grammar: "E -> E + T | T\nT -> T * F | F\nF -> ( E ) | id",
      input: "id + * id",
      method: "clr1"
    }
  };
  document.querySelectorAll('.scenario-card[data-scenario]').forEach(card => {
    card.addEventListener('click', () => {
      const sc = SCENARIOS[card.dataset.scenario];
      if (!sc) return;
      openWorkspace({ g: sc.grammar, i: sc.input, m: sc.method, auto: true });
    });
  });

  /* Compare All button */
  const compareBtn = document.getElementById('compareBtn');
  if (compareBtn) {
    compareBtn.addEventListener('click', runCompare);
  }

  /* Compare modal close */
  const modalClose = document.getElementById('compareModalClose');
  if (modalClose) {
    modalClose.addEventListener('click', () => {
      document.getElementById('compareModalOverlay').style.display = 'none';
    });
  }
  const modalOverlay = document.getElementById('compareModalOverlay');
  if (modalOverlay) {
    modalOverlay.addEventListener('click', (e) => {
      if (e.target === modalOverlay) modalOverlay.style.display = 'none';
    });
  }

  /* Tabs */
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.dataset.tab;
      document.querySelector(`.tab-pane[data-tab="${tab}"]`).classList.add('active');
      if (State.currentData) {
        const capTab = tab.charAt(0).toUpperCase() + tab.slice(1);
        State.liveAnim.start(capTab, buildAnimData(tab));
        // Render 3D Tree / DFA AFTER tab is visible so dimensions are real and build animation plays live!
        if (tab === 'tree') {
          const is2d = document.getElementById('tree2dBtn')?.classList.contains('active');
          requestAnimationFrame(() => {
            renderParseTree(State.currentData, is2d);
            syncActiveStepAcrossViews();
          });
        } else if (tab === 'dfa') {
          const is2d = document.getElementById('dfa2dBtn')?.classList.contains('active');
          requestAnimationFrame(() => {
            renderDFA(State.currentData, is2d);
            syncActiveStepAcrossViews();
          });
        }
      }
    });
  });

  /* Theme (updates CSS + ALL 3D scenes seamlessly!) */
  document.getElementById('btnTheme').addEventListener('click', () => {
    const html = document.documentElement;
    const nextTheme = html.dataset.theme === 'light' ? 'dark' : 'light';
    html.dataset.theme = nextTheme;
    document.getElementById('btnTheme').textContent = nextTheme === 'light' ? '☀️' : '🌙';

    if (State.bgScene?.setTheme)      State.bgScene.setTheme(nextTheme);
    if (State.heroScene?.setTheme)    State.heroScene.setTheme(nextTheme);
    if (State.welcomeScene?.setTheme) State.welcomeScene.setTheme(nextTheme);

    // Re-render active 3D Tree / DFA with matching theme colors
    if (State.currentData) {
      const activeTab = document.querySelector('.tab-btn.active')?.dataset.tab;
      if (activeTab === 'tree' && !document.getElementById('tree2dBtn')?.classList.contains('active')) {
        renderParseTree(State.currentData, false);
      } else if (activeTab === 'dfa' && !document.getElementById('dfa2dBtn')?.classList.contains('active')) {
        renderDFA(State.currentData, false);
      }
    }
  });

  /* Visualizer Speed Level controls (synced across Trace, Tree & DFA + Slider) */
  const setSpeed = (spd) => {
    State.animSpeed = spd;
    window.ANIM_SPEED = spd;
    document.querySelectorAll('.speed-btn[data-speed]').forEach(b => {
      b.classList.toggle('active', Number(b.dataset.speed) === spd);
    });
    const slider = document.getElementById('traceSpeedSlider');
    if (slider) slider.value = String(spd);
    if (State.traceTimer) {
      clearInterval(State.traceTimer);
      State.traceTimer = setInterval(() => {
        if (State.traceIdx >= State.traceSteps.length - 1) { stopPlay(); return; }
        setTraceStep(State.traceIdx + 1);
      }, Math.round(950 / State.animSpeed));
    }
  };
  document.querySelectorAll('.speed-btn[data-speed]').forEach(btn => {
    btn.addEventListener('click', () => setSpeed(Number(btn.dataset.speed) || 1));
  });
  document.getElementById('traceSpeedSlider')?.addEventListener('input', (e) => {
    setSpeed(Number(e.target.value) || 1);
  });

  /* Voice narration toggle */
  const voiceBtn = document.getElementById('btnVoice');
  if (voiceBtn) {
    voiceBtn.addEventListener('click', () => {
      State.voiceOn = !State.voiceOn;
      if (State.voiceOn) {
        voiceBtn.classList.add('nav-btn-active');
        voiceBtn.textContent = '🔊 Voice: ON';
        VoiceSystem.speak('Voice narration activated.');
      } else {
        voiceBtn.classList.remove('nav-btn-active');
        voiceBtn.textContent = '🔇 Voice: OFF';
        VoiceSystem.stop();
      }
    });
  }

  /* Share */
  document.getElementById('btnShare')?.addEventListener('click', () => {
    const gEl = document.getElementById('grammarInput');
    const iEl = document.getElementById('inputString');
    let url = `${location.origin}/workspace`;
    if (gEl && iEl) {
      const g = encodeURIComponent(gEl.value);
      const i = encodeURIComponent(iEl.value);
      const m = document.querySelector('input[name="method"]:checked')?.value || 'll1';
      url = `${location.origin}/workspace?g=${g}&i=${i}&m=${m}`;
    }
    if (navigator.share) { navigator.share({ title: 'Parser Analyzer', url }); }
    else { navigator.clipboard.writeText(url).then(() => showStatus('Link copied to clipboard!', 'ok')); }
  });

  /* Study */
  document.getElementById('btnStudy')?.addEventListener('click', () => window.StudyModule.openStudy());
  document.getElementById('heroStudyBtn')?.addEventListener('click', () => window.StudyModule.openStudy());

  /* Inspector close */
  document.getElementById('inspectorClose')?.addEventListener('click', () => {
    document.getElementById('inspectorCard').style.display = 'none';
  });

  /* Trace player */
  document.getElementById('traceFirst')?.addEventListener('click',    () => setTraceStep(0));
  document.getElementById('tracePrev')?.addEventListener('click',     () => setTraceStep(State.traceIdx - 1));
  document.getElementById('traceNext')?.addEventListener('click',     () => setTraceStep(State.traceIdx + 1));
  document.getElementById('traceLast')?.addEventListener('click',     () => setTraceStep(State.traceSteps.length - 1));
  document.getElementById('tracePlay')?.addEventListener('click',     togglePlay);
  document.getElementById('traceReset')?.addEventListener('click',    () => { stopPlay(); setTraceStep(0); });
  document.getElementById('traceDownload')?.addEventListener('click', downloadTraceCSV);

  /* 3D/2D tree toggle, replay & exports */
  document.getElementById('tree3dBtn')?.addEventListener('click', () => {
    setTreeMode('3d');
    if (State.currentData) { renderParseTree(State.currentData, false); syncActiveStepAcrossViews(); }
  });
  document.getElementById('tree2dBtn')?.addEventListener('click', () => {
    setTreeMode('2d');
    if (State.currentData) { renderParseTree(State.currentData, true); syncActiveStepAcrossViews(); }
  });
  document.getElementById('treeReplayBtn')?.addEventListener('click', () => {
    if (State.treeViz) State.treeViz.replay();
  });
  document.getElementById('treeExportSvgBtn')?.addEventListener('click', () => {
    if (State.treeViz && State.treeViz.exportSVG) State.treeViz.exportSVG();
  });
  document.getElementById('treeExportDotBtn')?.addEventListener('click', () => {
    if (State.treeViz && State.treeViz.exportDOT) State.treeViz.exportDOT();
  });

  /* 3D/2D DFA toggle & replay */
  document.getElementById('dfa3dBtn')?.addEventListener('click', () => {
    setDfaMode('3d');
    if (State.currentData) { renderDFA(State.currentData, false); syncActiveStepAcrossViews(); }
  });
  document.getElementById('dfa2dBtn')?.addEventListener('click', () => {
    setDfaMode('2d');
    if (State.currentData) { renderDFA(State.currentData, true); syncActiveStepAcrossViews(); }
  });
  document.getElementById('dfaReplayBtn')?.addEventListener('click', () => {
    if (State.dfaViz) State.dfaViz.replay();
  });

  loadURLParams();
}

/* ─────────────────────────────────────────────────────────────────────
   MAIN ANALYSIS
   ───────────────────────────────────────────────────────────────────── */
async function runAnalysis() {
  const grammar = document.getElementById('grammarInput').value.trim();
  const input   = document.getElementById('inputString').value.trim();
  const method  = document.querySelector('input[name="method"]:checked')?.value || 'll1';

  if (!grammar) { showStatus('Please enter a grammar.', 'err'); return; }

  const btn = document.getElementById('analyzeBtn');
  btn.classList.add('loading');
  btn.querySelector('span:last-child').textContent = 'Analyzing…';
  hideStatus();
  State.liveAnim.stopAll();
  stopPlay();
  if (State.stackViz) State.stackViz.reset();

  try {
    const res  = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ grammar, input, method })
    });
    const data = await res.json();
    State.currentData = data;

    if (data.error) {
      showStatus('Error: ' + data.error, 'err');
      btn.classList.remove('loading');
      btn.querySelector('span:last-child').textContent = 'Analyze Grammar';
      return;
    }

    document.getElementById('resultsWelcome').style.display = 'none';
    document.getElementById('resultsTabs').style.display = 'block';

    renderAll(data);

    btn.classList.remove('loading');
    btn.querySelector('span:last-child').textContent = 'Re-Analyze';

    const activeTab = document.querySelector('.tab-btn.active')?.dataset.tab || 'grammar';
    const capTab    = activeTab.charAt(0).toUpperCase() + activeTab.slice(1);
    setTimeout(() => State.liveAnim.start(capTab, buildAnimData(activeTab)), 100);

  } catch (e) {
    showStatus('Network error: ' + e.message, 'err');
    btn.classList.remove('loading');
    btn.querySelector('span:last-child').textContent = 'Analyze Grammar';
  }
}

/* Build data for the live animator per tab */
function buildAnimData(tab) {
  const d = State.currentData;
  if (!d) return {};
  switch (tab) {
    case 'grammar': return {
      original_rules: d.grammar?.original_text?.split('\n') || []
    };
    case 'sets': return {
      first:  d.sets?.first  || {},
      follow: d.sets?.follow || {}
    };
    case 'tables': return { ll1_table: d.tables?.ll1?.table };
    case 'trace':  return {
      steps: State.traceSteps
    };
    default: return {};
  }
}

/* ─────────────────────────────────────────────────────────────────────
   RENDER ALL
   ───────────────────────────────────────────────────────────────────── */
function renderAll(data) {
  // Enforce parser-specific visible_tabs
  const visibleTabs = Array.isArray(data.visible_tabs)
    ? data.visible_tabs
    : ['grammar', 'sets', 'tables', 'trace', 'tree', 'dfa', 'conflicts', 'report'];

  document.querySelectorAll('.tab-btn[data-tab]').forEach(btn => {
    const isVis = visibleTabs.includes(btn.dataset.tab);
    btn.style.display = isVis ? 'inline-flex' : 'none';
  });

  // Auto-redirect if active tab is hidden for the newly selected parser
  let activeBtn = document.querySelector('.tab-btn.active');
  let activeTab = activeBtn?.dataset.tab;
  if (!activeTab || !visibleTabs.includes(activeTab)) {
    const fallbackTab = visibleTabs.includes('grammar') ? 'grammar' : (visibleTabs[0] || 'grammar');
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
    document.querySelector(`.tab-btn[data-tab="${fallbackTab}"]`)?.classList.add('active');
    document.querySelector(`.tab-pane[data-tab="${fallbackTab}"]`)?.classList.add('active');
    activeTab = fallbackTab;
  }

  renderParseVerdict(data);
  renderCompatibility(data.compatibility || []);
  renderGrammarCheck(data);
  renderSets(data);
  renderParsingTables(data);
  renderSimulation(data);
  populateDFAItemsList(getActiveDfa(data));
  if (activeTab === 'tree') {
    const is2d = document.getElementById('tree2dBtn')?.classList.contains('active');
    renderParseTree(data, is2d);
  }
  if (activeTab === 'dfa') {
    const is2d = document.getElementById('dfa2dBtn')?.classList.contains('active');
    renderDFA(data, is2d);
  }
  renderReport(data);
  renderConflictInspector(data);
  renderInputTokenChips(data);
  updateGrammarGutter();
}

/* ── Parse Verdict Banner (Immediately below Analyze Button) ── */
function renderParseVerdict(data) {
  const card = document.getElementById('parseVerdictCard');
  if (!card) return;

  const methodKey = data.selected_method || document.querySelector('input[name="method"]:checked')?.value || 'slr1';
  const methodNames = {
    'recursive_descent': 'Recursive Descent',
    'll1': 'LL(1)',
    'operator_precedence': 'Operator Precedence',
    'lr0': 'LR(0)',
    'slr1': 'SLR(1)',
    'lalr1': 'LALR(1)',
    'clr1': 'CLR(1)'
  };
  const methodName = methodNames[methodKey] || methodKey;

  // Find compatibility info for the selected method
  const compats = Array.isArray(data.compatibility) ? data.compatibility : Object.values(data.compatibility || {});
  const compatInfo = compats.find(c => {
    const cName = (c.method || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const mName = methodName.toLowerCase().replace(/[^a-z0-9]/g, '');
    return cName.includes(mName) || mName.includes(cName);
  }) || { compatible: true, reason: 'Grammar is compatible with the selected method.' };

  const canParse = compatInfo.compatible !== false && compatInfo.badge !== 'No';
  const sim = data.simulation || {};
  const autoRes = data.auto_resolution || {};
  const isAccepted = sim.accepted === true;
  const isRejected = sim.accepted === false;

  // Update Verdict Header & Badge — clearly separate Grammar/Table Compatibility from Input Acceptance
  const banner = document.getElementById('verdictStatusBanner');
  const badge  = document.getElementById('vsBadge');
  const method = document.getElementById('vsMethod');
  const reason = document.getElementById('vsReason');

  const bannerCls = canParse ? 'can-parse' : ((isAccepted || autoRes.was_resolved) ? 'has-conflicts' : 'cannot-parse');
  if (banner) banner.className = `verdict-status-banner ${bannerCls}`;
  if (badge) {
    badge.className = `vs-badge ${canParse ? 'pass' : ((isAccepted || autoRes.was_resolved) ? 'warn' : 'fail')}`;
    badge.innerHTML = canParse
      ? '✓ GRAMMAR COMPATIBLE'
      : (autoRes.was_resolved && isAccepted
          ? '🔄 AUTO-RESOLVED & PARSED'
          : (isAccepted ? '⚠ TABLE HAS CONFLICTS' : '✗ GRAMMAR INCOMPATIBLE'));
  }
  if (method) {
    method.textContent = sim.fallback_used
      ? `${methodName} → Earley Fallback`
      : `${methodName} Parser`;
  }
  if (reason) {
    if (!canParse && autoRes.was_resolved) {
      const stages = (autoRes.resolutions || []).map(r => r.stage).filter(Boolean);
      reason.textContent = `Original grammar had ${methodName} issues; Auto-Resolver applied: ${[...new Set(stages)].join(', ')}.`;
    } else {
      reason.textContent = compatInfo.reason || (canParse ? 'This grammar meets all criteria for this parsing method.' : 'Grammar/table has conflicts under this parsing method.');
    }
  }

  // Update Input String Status Row
  const inputRow  = document.getElementById('vsInputRow');
  const virIcon   = document.getElementById('virIcon');
  const virStatus = document.getElementById('virStatus');
  const virSteps  = document.getElementById('virSteps');
  const virDetail = document.getElementById('virDetail');

  const inStr = (document.getElementById('inputString')?.value || '').trim();
  const stepCount = (sim.trace && sim.trace.length) ? sim.trace.length : 0;

  if (isAccepted) {
    if (inputRow) inputRow.className = 'verdict-input-row accepted';
    if (virIcon) virIcon.textContent = '✓';
    if (virStatus) {
      virStatus.textContent = sim.fallback_used
        ? 'Input Accepted (Earley CFG Fallback)'
        : (canParse ? 'Input Accepted' : 'Input Accepted (Auto-Resolved / Non-Conflict Path)');
    }
    if (virSteps) virSteps.textContent = `${stepCount} steps`;
    if (virDetail) {
      virDetail.textContent = sim.fallback_used
        ? `Input "${inStr || '(empty)'}" was validated and parsed into a tree in ${stepCount} steps using the Earley General CFG fallback.`
        : (canParse
            ? `Input "${inStr || '(empty)'}" successfully derived and accepted by ${methodName}.`
            : `Input "${inStr || '(empty)'}" was accepted in ${stepCount} steps using the auto-resolved grammar / deterministic tie-breaking.`);
    }
  } else if (isRejected) {
    if (inputRow) inputRow.className = 'verdict-input-row rejected';
    if (virIcon) virIcon.textContent = '✗';
    if (virStatus) virStatus.textContent = 'Input Rejected';
    if (virSteps) virSteps.textContent = stepCount ? `Failed at step ${stepCount}` : 'Syntax Error';
    if (virDetail) virDetail.textContent = sim.error_msg
      ? `Syntax Error: ${sim.error_msg}`
      : `String "${inStr}" cannot be parsed by this grammar — unexpected token or missing transition.`;
  } else {
    if (inputRow) inputRow.className = 'verdict-input-row neutral';
    if (virIcon) virIcon.textContent = 'ℹ️';
    if (virStatus) virStatus.textContent = 'No Input Simulated';
    if (virSteps) virSteps.textContent = '—';
    if (virDetail) virDetail.textContent = 'Enter an input string and click Analyze to test parsing.';
  }

  // Algorithm-specific Viva Recommendation
  const recBox  = document.getElementById('vsRecBox');
  const recText = document.getElementById('vrbText');
  const recBtn  = document.getElementById('vrbSwitchBtn');

  const getVivaAdvice = (mKey, cReason) => {
    switch (mKey) {
      case 'operator_precedence':
        return `${cReason} Operator Precedence requires an operator grammar (no ε-productions, no adjacent non-terminals) with unambiguous <, =, > relations between operators. Resolve precedence/associativity conflicts or switch to SLR(1)/LALR(1).`;
      case 'recursive_descent':
        return `${cReason} Naive Recursive Descent loops infinitely on left recursion; eliminate left recursion in the Transformations tab or use a bottom-up LR parser.`;
      case 'll1':
        return `${cReason} LL(1) fails when left recursion or common prefixes cause FIRST/FIRST or FIRST/FOLLOW collisions. Apply Left Recursion Elimination / Left Factoring, or use SLR(1)/LALR(1).`;
      case 'lr0':
        return `${cReason} LR(0) places reductions across every terminal without lookahead. Adding 1-token lookahead via SLR(1), LALR(1), or CLR(1) usually resolves these Shift/Reduce conflicts.`;
      case 'slr1':
        return `${cReason} SLR(1) uses global FOLLOW sets for reductions, which can over-approximate valid lookaheads. LALR(1) or CLR(1) tracks exact per-state lookaheads.`;
      case 'lalr1':
        return `${cReason} Merging LR(1) states with identical LR(0) cores can introduce Reduce/Reduce conflicts; check CLR(1) (which keeps states unmerged) or resolve grammar ambiguity.`;
      case 'clr1':
        return `${cReason} A CLR(1) conflict indicates true grammar ambiguity (such as dangling-else) or a non-LR(1) construct requiring disambiguating precedence rules.`;
      default:
        return cReason;
    }
  };

  if (!canParse && recBox) {
    const alt = compats.find(c => c.compatible !== false && c.badge !== 'No');
    recBox.style.display = 'block';
    const advice = getVivaAdvice(methodKey, compatInfo.reason || '');
    if (alt && recText && recBtn) {
      recText.textContent = `Viva note: ${advice} Recommended: Switch to ${alt.method}, which handles this grammar without conflict.`;
      recBtn.textContent = `Switch to ${alt.method} & Re-Analyze`;
      recBtn.style.display = 'inline-block';
      const altKey = Object.keys(methodNames).find(k => methodNames[k] === alt.method) || 'slr1';
      recBtn.onclick = () => {
        const rad = document.querySelector(`input[name="method"][value="${altKey}"]`);
        if (rad) {
          rad.checked = true;
          runAnalysis();
        }
      };
    } else if (recText && recBtn) {
      recText.textContent = `Viva note: ${advice}`;
      recBtn.style.display = 'none';
    }
  } else if (recBox) {
    recBox.style.display = 'none';
  }

  // Reveal card
  card.style.display = 'block';

  // Construct spoken summary for voice narration
  let speechSummary = `Grammar analysis verdict: ${canParse ? 'Grammar compatible.' : 'Table has conflicts.'} Selected parser is ${methodName}. `;
  if (!canParse) {
    speechSummary += `${compatInfo.reason} `;
  }
  if (isAccepted) {
    speechSummary += `Input string was accepted in ${stepCount} steps.`;
  } else if (isRejected) {
    speechSummary += `Input string was rejected. ${sim.error_msg || 'Syntax error encountered.'}`;
  }

  // Wire Listen button on verdict card
  const listenBtn = document.getElementById('verdictListenBtn');
  if (listenBtn) {
    listenBtn.onclick = () => {
      const lbl = listenBtn.querySelector('.vlb-text');
      if (VoiceSystem.isSpeaking()) {
        VoiceSystem.stop();
        listenBtn.classList.remove('is-speaking');
        if (lbl) lbl.textContent = 'Listen to Verdict';
      } else {
        listenBtn.classList.add('is-speaking');
        if (lbl) lbl.textContent = '⏹ Stop Listening';
        VoiceSystem.speak(speechSummary, () => {
          listenBtn.classList.remove('is-speaking');
          if (lbl) lbl.textContent = 'Listen to Verdict';
        });
      }
    };
  }

  // If top-bar voice is enabled, automatically speak verdict
  if (State.voiceOn) {
    VoiceSystem.speak(speechSummary);
  }
}

/* ── Compatibility ── */
function renderCompatibility(compat) {
  const grid = document.getElementById('compatGrid');
  if (!grid) return;
  document.getElementById('compatPanel').style.display = 'block';
  grid.innerHTML = '';

  const list = Array.isArray(compat) ? compat : Object.values(compat);
  list.forEach(info => {
    const ok  = info.compatible !== false && info.badge !== 'No';
    const card = document.createElement('div');
    card.className = `compat-card ${ok ? 'pass' : 'fail'}`;
    card.innerHTML = `
      <div class="compat-icon">${ok ? '✓' : '✗'}</div>
      <div>
        <div class="compat-method">${escHtml(info.method || '')}</div>
        <div class="compat-reason">${escHtml(info.reason || '')}</div>
      </div>
      <div class="compat-badge">${ok ? 'YES' : 'NO'}</div>`;
    grid.appendChild(card);
  });
}

/* ── Grammar Check ── */
function renderGrammarCheck(data) {
  const out = document.getElementById('grammarCheckOut');
  if (!out) return;
  const orig    = data.grammar?.original_text || '';
  const autoRes = data.auto_resolution || {};
  const tr      = data.transformations || {};
  const lrec    = tr.left_recursion  || {};
  const lfac    = tr.left_factoring  || {};

  const methodKey = (data.selected_method || 'slr1').toLowerCase();
  const isTopDown = (methodKey === 'll1' || methodKey === 'recursive_descent');
  const methodLabels = {
    'recursive_descent': 'Recursive Descent',
    'll1': 'LL(1)',
    'operator_precedence': 'Operator Precedence',
    'lr0': 'LR(0)',
    'slr1': 'SLR(1)',
    'lalr1': 'LALR(1)',
    'clr1': 'CLR(1)'
  };
  const methodLabel = methodLabels[methodKey] || data.selected_method || 'Bottom-Up';

  const resolvedText = autoRes.resolved_grammar && autoRes.resolved_grammar !== orig
    ? autoRes.resolved_grammar
    : '';

  // Only display transformed grammar when Top-Down or when Auto-Resolver actually rewrote the active grammar
  let transformed = resolvedText;
  if (isTopDown && !transformed && lrec.eliminated && lrec.transformed_grammar) {
    transformed = lrec.transformed_grammar;
  }
  if (isTopDown && !transformed && lfac.eliminated && lfac.transformed_grammar) {
    transformed = lfac.transformed_grammar;
  }

  const isLR = ['lr0', 'slr1', 'lalr1', 'clr1'].includes(methodKey);

  let html = '';
  if (transformed) {
    html += `<div class="transform-row">
      <div class="diff-block before">
        <div class="diff-label">Original Grammar</div>
        <pre>${escHtml(orig)}</pre>
      </div>
      <div class="diff-arrow">→</div>
      <div class="diff-block after">
        <div class="diff-label">${resolvedText ? 'Auto-Resolved Grammar (Active)' : 'After Transformations'}</div>
        <pre>${escHtml(transformed)}</pre>
      </div>
    </div>`;
  } else if (isLR && data.grammar?.augmented_text) {
    html += `<div class="transform-row">
      <div class="diff-block before">
        <div class="diff-label">Original Grammar</div>
        <pre>${escHtml(orig)}</pre>
      </div>
      <div class="diff-arrow">→</div>
      <div class="diff-block after">
        <div class="diff-label">Augmented Grammar (${escHtml(methodLabel)})</div>
        <pre>${escHtml(data.grammar.augmented_text)}</pre>
      </div>
    </div>`;
  } else {
    html += `<div class="diff-block" style="margin-bottom:1rem">
      <div class="diff-label">Active Grammar</div>
      <pre>${escHtml(orig)}</pre>
    </div>`;
  }

  const resolutions = autoRes.resolutions || [];
  if (resolutions.length) {
    html += `<div class="auto-res-box">
      <div class="arb-title">🛠️ Auto-Resolution Log (${resolutions.length})</div>
      <div class="arb-list">`;
    resolutions.forEach((r, idx) => {
      html += `<div class="arb-item">
        <div class="arb-item-head">
          <span class="arb-num">#${idx + 1}</span>
          <span class="arb-stage">${escHtml(r.stage || 'Resolution')}</span>
          ${r.approximation ? '<span class="arb-approx">Approximation / Fallback</span>' : '<span class="arb-exact">Exact Rewrite</span>'}
        </div>
        <div class="arb-issue"><strong>Issue:</strong> ${escHtml(r.issue || '')}</div>
        <div class="arb-action"><strong>Resolution:</strong> ${escHtml(r.action || '')}</div>
      </div>`;
    });
    html += `</div></div>`;
  }

  if (isTopDown) {
    if (lrec.has_problem) {
      html += `<div class="info-pill pill-warn">⚠ Left recursion detected and eliminated</div>`;
      if (lrec.issues?.length) {
        html += `<details class="steps-details"><summary>Issues found</summary>
          <pre class="steps-pre">${escHtml(lrec.issues.join('\n'))}</pre></details>`;
      }
    }
    if (lfac.has_problem) {
      html += `<div class="info-pill pill-info" style="margin-left:.5rem">ℹ Left factoring applied</div>`;
    }
    if (!lrec.has_problem && !lfac.has_problem && !resolutions.length) {
      html += `<div class="info-pill pill-ok">✓ No transformations needed</div>`;
    }
    if (lrec.steps?.length) {
      html += `<details class="steps-details"><summary>Elimination steps</summary>
        <pre class="steps-pre">${escHtml(lrec.steps.join('\n'))}</pre></details>`;
    }
  } else {
    if (lrec.has_problem) {
      html += `<div class="info-pill pill-info">ℹ Left recursion detected — handled natively by ${escHtml(methodLabel)}; no transformation needed.</div>`;
    } else if (!resolutions.length) {
      html += `<div class="info-pill pill-ok">✓ No grammar transformations needed for ${escHtml(methodLabel)}.</div>`;
    }
  }

  // Numbered production rules list (r1, r2, ...) for trace rule highlighting
  const prods = data.grammar?.productions || [];
  if (prods.length) {
    html += `<div class="grammar-rules-list"><div class="grl-title">Numbered Productions</div>`;
    prods.forEach((p, idx) => {
      const rId = `r${idx + 1}`;
      html += `<div class="grammar-rule-row" data-rule="${rId}"><span class="grr-num">${rId}</span><code class="grr-text">${escHtml(p)}</code></div>`;
    });
    html += `</div>`;
  }

  out.innerHTML = html;
}

function updateGrammarGutter() {
  const ta = document.getElementById('grammarInput');
  const gutter = document.getElementById('grammarGutter');
  if (!ta || !gutter) return;
  const lines = ta.value.split('\n');
  let ruleCounter = 1;
  gutter.innerHTML = lines.map(line => {
    const t = line.trim();
    if (!t || !t.includes('->')) return '<div class="gg-line">&nbsp;</div>';
    const alts = t.split('->')[1].split('|').length;
    const start = ruleCounter;
    ruleCounter += alts;
    const lbl = alts > 1 ? `r${start}–${ruleCounter - 1}` : `r${start}`;
    return `<div class="gg-line">${lbl}</div>`;
  }).join('');
}

function renderInputTokenChips(data = null) {
  const chipsEl = document.getElementById('inputTokenChips');
  const errEl   = document.getElementById('inputTokenError');
  const inputEl = document.getElementById('inputString');
  if (!chipsEl || !inputEl) return;

  const tv = data?.token_validation;
  let tokens = [];
  let unknownSet = new Set();
  let errMsg = '';

  if (tv && Array.isArray(tv.tokens)) {
    tokens = tv.tokens;
    (tv.unknown_tokens || []).forEach(u => unknownSet.add(u.index));
    if (tv.unknown_tokens?.length) errMsg = tv.unknown_tokens[0].message;
  } else {
    const raw = inputEl.value.trim();
    tokens = raw ? raw.split(/\s+/) : [];
  }

  if (!tokens.length) {
    chipsEl.innerHTML = '<span class="tok-chip tok-empty">ε (empty input)</span>';
  } else {
    chipsEl.innerHTML = tokens.map((t, i) =>
      `<span class="tok-chip ${unknownSet.has(i) ? 'tok-unknown' : ''}">${escHtml(t)}</span>`
    ).join('');
  }

  if (errEl) {
    if (errMsg) {
      errEl.style.display = 'block';
      errEl.textContent = errMsg;
    } else {
      errEl.style.display = 'none';
      errEl.textContent = '';
    }
  }
}

/* ── FIRST / FOLLOW / LEADING / TRAILING / Item Sets (Scoped to Active Parser) ── */
function renderSets(data) {
  const out = document.getElementById('setsOut');
  if (!out) return;
  const sets = data.sets || {};
  const ops  = data.operator_sets || {};
  const method = (data.selected_method || 'slr1').toLowerCase();
  const nullableSet = new Set(sets.nullable || []);

  const showFirstFollow = ['ll1', 'slr1', 'lalr1', 'clr1'].includes(method);
  const showLeadingTrailing = (method === 'operator_precedence');
  const showItemSets = ['lr0', 'slr1', 'lalr1', 'clr1'].includes(method);

  // Update Sets tab heading to match active parser
  const setsTitleEl = document.querySelector('.tab-pane[data-tab="sets"] .section-title');
  if (setsTitleEl) {
    if (showLeadingTrailing) setsTitleEl.textContent = 'LEADING & TRAILING Sets';
    else if (method === 'lr0') setsTitleEl.textContent = 'LR(0) Canonical Item Sets';
    else if (showItemSets) setsTitleEl.textContent = `FIRST, FOLLOW & ${method.toUpperCase()} Item Sets`;
    else setsTitleEl.textContent = 'FIRST & FOLLOW Sets';
  }

  // Group derivation steps by non-terminal
  const firstDerivBySym = {};
  (sets.first_derivations || []).forEach(d => {
    if (!firstDerivBySym[d.symbol]) firstDerivBySym[d.symbol] = [];
    firstDerivBySym[d.symbol].push(d);
  });
  const followDerivByNt = {};
  (sets.follow_derivations || []).forEach(d => {
    if (!followDerivByNt[d.non_terminal]) followDerivByNt[d.non_terminal] = [];
    followDerivByNt[d.non_terminal].push(d);
  });

  let html = '';
  if (showFirstFollow && nullableSet.size) {
    html += `<div class="nullable-banner">Nullable Non-Terminals (⇒* ε): ${[...nullableSet].map(nt => `<span class="set-tok">${escHtml(nt)}</span>`).join(' ')}</div>`;
  }
  html += '<div class="sets-grid">';

  if (showFirstFollow && sets.first) {
    html += '<div class="set-panel">';
    html += '<div class="set-title neon-cyan">FIRST Sets</div>';
    Object.entries(sets.first).forEach(([nt, tokens]) => {
      const toks = Array.isArray(tokens) ? tokens : Object.keys(tokens);
      const derivs = firstDerivBySym[nt] || [];
      html += `<div class="set-row-wrap">
        <div class="set-row">
          <span class="set-nt">${escHtml(nt)}${nullableSet.has(nt) ? ' <span class="null-tag" title="Nullable">ε</span>' : ''}</span>
          <span class="set-tokens">${toks.map(t => `<span class="set-tok">${escHtml(t)}</span>`).join('')}</span>
        </div>`;
      if (derivs.length) {
        html += `<details class="deriv-details"><summary>Why? (${derivs.length} derivation step${derivs.length > 1 ? 's' : ''})</summary><ul class="deriv-list">`;
        derivs.forEach(d => {
          html += `<li><span class="deriv-added">+ ${escHtml(d.added)}</span> <span class="deriv-rule">[${escHtml(d.rule || '')}]</span> <span class="deriv-reason">${escHtml(d.reason || '')}</span></li>`;
        });
        html += `</ul></details>`;
      }
      html += `</div>`;
    });
    html += '</div>';
  }

  if (showFirstFollow && sets.follow) {
    html += '<div class="set-panel">';
    html += '<div class="set-title neon-amber">FOLLOW Sets</div>';
    Object.entries(sets.follow).forEach(([nt, tokens]) => {
      const toks = Array.isArray(tokens) ? tokens : Object.keys(tokens);
      const derivs = followDerivByNt[nt] || [];
      html += `<div class="set-row-wrap">
        <div class="set-row">
          <span class="set-nt">${escHtml(nt)}</span>
          <span class="set-tokens">${toks.map(t => `<span class="set-tok amber">${escHtml(t)}</span>`).join('')}</span>
        </div>`;
      if (derivs.length) {
        html += `<details class="deriv-details"><summary>Why? (${derivs.length} derivation step${derivs.length > 1 ? 's' : ''})</summary><ul class="deriv-list">`;
        derivs.forEach(d => {
          html += `<li><span class="deriv-added amber">+ ${escHtml(d.added)}</span> <span class="deriv-rule">[${escHtml(d.rule || '')}]</span> <span class="deriv-reason">${escHtml(d.reason || '')}</span></li>`;
        });
        html += `</ul></details>`;
      }
      html += `</div>`;
    });
    html += '</div>';
  }

  if (showLeadingTrailing && ops.leading) {
    html += '<div class="set-panel">';
    html += '<div class="set-title neon-pink">LEADING Sets</div>';
    Object.entries(ops.leading).forEach(([nt, toks]) => {
      html += `<div class="set-row"><span class="set-nt">${escHtml(nt)}</span><span class="set-tokens">${(toks||[]).map(t => `<span class="set-tok pink">${escHtml(t)}</span>`).join('')}</span></div>`;
    });
    html += '</div>';
  }

  if (showLeadingTrailing && ops.trailing) {
    html += '<div class="set-panel">';
    html += '<div class="set-title neon-purple">TRAILING Sets</div>';
    Object.entries(ops.trailing).forEach(([nt, toks]) => {
      html += `<div class="set-row"><span class="set-nt">${escHtml(nt)}</span><span class="set-tokens">${(toks||[]).map(t => `<span class="set-tok purple">${escHtml(t)}</span>`).join('')}</span></div>`;
    });
    html += '</div>';
  }

  if (showItemSets) {
    const activeDfa = getActiveDfa(data);
    const nodes = activeDfa?.nodes || [];
    if (nodes.length) {
      const itemLabel = method === 'lalr1'
        ? 'LALR(1) Merged Item Sets (with Lookaheads)'
        : method === 'clr1'
          ? 'CLR(1) Canonical Item Sets (with Lookaheads)'
          : 'LR(0) Canonical Item Sets';
      html += `<div class="set-panel" style="grid-column: 1 / -1">`;
      html += `<div class="set-title">${escHtml(itemLabel)}</div>`;
      html += `<div class="item-sets-grid">`;
      nodes.forEach(nd => {
        html += `<div class="item-set-card">
          <div class="isc-head">${escHtml(nd.label || ('I' + nd.id))}</div>
          ${(nd.items || []).map(it => `<div class="isc-item">${escHtml(it)}</div>`).join('')}
        </div>`;
      });
      html += `</div></div>`;
    }
  }

  html += '</div>';
  out.innerHTML = html;
}

/* ── Parsing Tables ── */
function renderParsingTables(data) {
  const out = document.getElementById('tablesOut');
  if (!out) return;
  const tables = data.tables || {};
  const method = (data.selected_method || 'slr1').toLowerCase();
  let html = '';

  /* Show ONLY the table(s) belonging to the active parser */
  if (method === 'll1' || method === 'recursive_descent') {
    if (tables.ll1?.table) {
      html += buildLL1TableHTML(tables.ll1);
    }
    if (tables.transformed_ll1?.table) {
      html += buildLL1TableHTML(tables.transformed_ll1, 'Auto-Resolved LL(1) Parsing Table');
    }
  } else if (method === 'operator_precedence') {
    if (data.operator_sets?.matrix || data.operator_sets?.table) {
      html += buildOpTableHTML(data.operator_sets);
    }
  } else if (method === 'lr0' || method === 'slr1') {
    if (tables.lr?.slr1_table || tables.lr?.lr0_table) {
      html += buildLRTableHTML(tables.lr, method);
    }
  } else if (method === 'lalr1') {
    if (tables.lalr1) {
      html += buildLR1TableHTML(tables.lalr1, 'LALR(1) ACTION / GOTO Table');
    }
  } else if (method === 'clr1') {
    if (tables.clr1) {
      html += buildLR1TableHTML(tables.clr1, 'CLR(1) ACTION / GOTO Table');
    }
  }

  /* Conflicts — scoped to the active parser, formatted cleanly (never raw JSON) */
  const methodConflictMap = {
    'll1':                 { label: 'LL(1)',               list: tables.ll1?.conflicts || [] },
    'lr0':                 { label: 'LR(0)',               list: tables.lr?.lr0_conflicts || [] },
    'slr1':                { label: 'SLR(1)',              list: tables.lr?.slr1_conflicts || [] },
    'lalr1':               { label: 'LALR(1)',             list: tables.lalr1?.conflicts || [] },
    'clr1':                { label: 'CLR(1)',              list: tables.clr1?.conflicts || [] },
    'operator_precedence': { label: 'Operator Precedence', list: data.operator_sets?.conflicts || [] },
    'recursive_descent':   { label: 'Recursive Descent',   list: [] }
  };

  const activeEntry = methodConflictMap[method] || { label: method || 'Selected Parser', list: [] };
  const activeConflicts = activeEntry.list || [];

  const renderConflictCard = (c, parserLabel) => {
    if (typeof c === 'string') {
      return `<div class="conflict-card-item">
        <div class="cci-header">
          <span class="conflict-parser-badge">${escHtml(parserLabel)}</span>
        </div>
        <div class="cci-reason">${escHtml(c)}</div>
      </div>`;
    }
    const cType = c.type || 'Table Conflict';
    const loc = c.state !== undefined && c.state !== null
      ? `State I${c.state}`
      : (c.row ? `Non-Terminal ${c.row}` : '');
    const lookahead = c.col || c.terminal || c.lookahead || '';
    const rules = c.rules || c.competing || c.actions || [];
    const reason = c.reason || '';

    return `<div class="conflict-card-item">
      <div class="cci-header">
        <span class="conflict-parser-badge">${escHtml(parserLabel)}</span>
        <span class="cci-type">${escHtml(cType)}</span>
        ${loc ? `<span class="cci-loc">${escHtml(loc)}</span>` : ''}
        ${lookahead ? `<span class="cci-tok">Lookahead: <code>${escHtml(lookahead)}</code></span>` : ''}
      </div>
      ${rules.length ? `<div class="cci-rules"><span class="cci-label">Conflicting rules / actions:</span> ${rules.map(r => `<code class="cci-rule">${escHtml(r)}</code>`).join(' <span class="cci-vs">vs</span> ')}</div>` : ''}
      ${reason ? `<div class="cci-reason">${escHtml(reason)}</div>` : ''}
    </div>`;
  };

  if (activeConflicts.length) {
    html += `<div class="conflicts-box">`;
    html += `<div class="conflict-title">⚠ Conflicts Detected in ${escHtml(activeEntry.label)} (${activeConflicts.length})</div>`;
    activeConflicts.forEach(c => { html += renderConflictCard(c, activeEntry.label); });
    html += `</div>`;
  } else {
    html += `<div class="conflicts-clear-banner">✓ No conflicts detected for <strong>${escHtml(activeEntry.label)}</strong>.</div>`;
  }

  // Secondary parser notes (collapsed, never shown as active errors for the selected parser)
  const secondaryGroups = Object.entries(methodConflictMap)
    .filter(([k, v]) => k !== method && (v.list || []).length > 0);
  if (secondaryGroups.length) {
    const totalOther = secondaryGroups.reduce((sum, [, v]) => sum + v.list.length, 0);
    html += `<details class="secondary-conflicts-details">
      <summary>Other parsers' conflicts (${totalOther} — not affecting ${escHtml(activeEntry.label)})</summary>
      <div class="secondary-conflicts-body">`;
    secondaryGroups.forEach(([, grp]) => {
      grp.list.forEach(c => { html += renderConflictCard(c, grp.label); });
    });
    html += `</div></details>`;
  }

  out.innerHTML = (html ? '<div id="tablesStepBanner" class="tables-step-banner" style="display:none"></div>' + html : '<div class="viz-empty">No parsing tables available for this method.</div>');
}

function buildLL1TableHTML(ll1Data, title = 'LL(1) Parsing Table') {
  const table = ll1Data.table || {};
  const nts   = ll1Data.non_terminals || Object.keys(table);
  const terms  = ll1Data.terminals    || [...new Set(nts.flatMap(nt => Object.keys(table[nt] || {})))].sort();

  let html = `<div class="table-wrap"><div class="table-title">${escHtml(title)}</div><div class="scroll-x"><table class="parse-table">`;
  html += `<thead><tr><th>NT \\ Terminal</th>${terms.map(t => `<th>${escHtml(t)}</th>`).join('')}</tr></thead><tbody>`;
  nts.forEach(nt => {
    html += `<tr><th>${escHtml(nt)}</th>`;
    terms.forEach(t => {
      const cell = (table[nt] || {})[t];
      const entries = Array.isArray(cell) ? cell : (cell ? [cell] : []);
      const isConflict = entries.length > 1;
      const display = entries.join(' | ');
      html += `<td data-row="${escHtml(nt)}" data-col="${escHtml(t)}" class="${isConflict ? 'conflict-cell' : (display ? 'act-expand' : '')}" title="${isConflict ? 'CONFLICT: ' + escHtml(display) : ''}">${escHtml(display)}</td>`;
    });
    html += '</tr>';
  });
  html += '</tbody></table></div></div>';
  return html;
}

function buildOpTableHTML(ops) {
  const matrix = ops.matrix || ops.table || {};
  const syms = (ops.terminals && ops.terminals.length) ? ops.terminals : Object.keys(matrix);
  if (!syms.length) return '';

  const formatRel = (r) => {
    if (r === '<') return '<·';
    if (r === '=') return '=·';
    if (r === '>') return '·>';
    if (r === 'accept') return 'acc';
    return String(r);
  };
  const relClass = (rels) => {
    if (rels.length > 1) return 'conflict-cell';
    const r = rels[0];
    if (r === '<') return 'op-lt';
    if (r === '=') return 'op-eq';
    if (r === '>') return 'op-gt';
    if (r === 'accept') return 'op-acc';
    return '';
  };

  let html = '<div class="table-wrap"><div class="table-title">Operator Precedence Matrix</div><div class="scroll-x"><table class="parse-table op-matrix-table">';
  html += `<thead><tr><th></th>${syms.map(s => `<th>${escHtml(s)}</th>`).join('')}</tr></thead><tbody>`;
  syms.forEach(row => {
    html += `<tr><th>${escHtml(row)}</th>`;
    syms.forEach(col => {
      const raw = (matrix[row] || {})[col];
      const rels = Array.isArray(raw)
        ? raw.filter(Boolean)
        : (typeof raw === 'string' && raw.trim() ? raw.split('/').map(x => x.trim()).filter(Boolean) : []);
      if (!rels.length) {
        html += `<td data-row="${escHtml(row)}" data-col="${escHtml(col)}"></td>`;
      } else {
        const cls = relClass(rels);
        const text = rels.map(formatRel).join(' / ');
        html += `<td class="${cls}" data-row="${escHtml(row)}" data-col="${escHtml(col)}">${escHtml(text)}</td>`;
      }
    });
    html += '</tr>';
  });
  html += '</tbody></table></div></div>';
  return html;
}

function buildLRTableHTML(lr, selectedMethod) {
  const useSLR = selectedMethod !== 'lr0';
  const lrTable = useSLR ? lr.slr1_table : lr.lr0_table;
  if (!lrTable) return '';

  const title = useSLR ? 'SLR(1) ACTION / GOTO Table' : 'LR(0) ACTION / GOTO Table';
  const states = Object.keys(lrTable).sort((a, b) => Number(a) - Number(b));
  if (!states.length) return '';

  const terminals = lr.terminals || [];
  const nonTerminals = lr.non_terminals || [];

  let html = `<div class="table-wrap"><div class="table-title">${title}</div><div class="scroll-x"><table class="parse-table">`;
  html += `<thead><tr>
    <th rowspan="2">State</th>
    ${terminals.length ? `<th colspan="${terminals.length}" class="th-action">ACTION</th>` : ''}
    ${nonTerminals.length ? `<th colspan="${nonTerminals.length}" class="th-goto">GOTO</th>` : ''}
  </tr><tr>
    ${terminals.map(t => `<th>${escHtml(t)}</th>`).join('')}
    ${nonTerminals.map(n => `<th>${escHtml(n)}</th>`).join('')}
  </tr></thead><tbody>`;

  states.forEach(st => {
    const row = lrTable[st] || {};
    const actRow = row.action || {};
    const gotoRow = row.goto || {};
    html += `<tr><th>I${st}</th>`;
    terminals.forEach(t => {
      const raw = actRow[t];
      const entries = Array.isArray(raw) ? raw : (raw ? [raw] : []);
      const cell = entries.join(' / ');
      const isConflict = entries.length > 1;
      const cls = isConflict
        ? 'conflict-cell'
        : cell === 'acc'
          ? 'act-accept'
          : cell.startsWith('s')
            ? 'act-shift'
            : cell.startsWith('r')
              ? 'act-reduce'
              : '';
      html += `<td data-row="${escHtml(String(st))}" data-col="${escHtml(t)}" class="${cls}" title="${isConflict ? 'CONFLICT: ' + escHtml(cell) : ''}">${escHtml(cell)}</td>`;
    });
    nonTerminals.forEach(n => {
      const val = gotoRow[n];
      const hasVal = val !== null && val !== undefined;
      html += `<td data-row="${escHtml(String(st))}" data-col="${escHtml(n)}" class="${hasVal ? 'act-goto' : ''}">${hasVal ? escHtml(String(val)) : ''}</td>`;
    });
    html += '</tr>';
  });
  html += '</tbody></table></div></div>';
  return html;
}

/* ── LALR(1) / CLR(1) Table HTML ── */
function buildLR1TableHTML(tableData, title) {
  if (!tableData) return '';
  const tableMatrix = tableData.lalr1_table || tableData.clr1_table;
  if (!tableMatrix) return '';
  const states = Object.keys(tableMatrix).sort((a, b) => Number(a) - Number(b));
  if (!states.length) return '';
  const terminals = tableData.terminals || [];
  const nonTerminals = tableData.non_terminals || [];

  let html = `<div class="table-wrap"><div class="table-title">${escHtml(title)}</div><div class="scroll-x"><table class="parse-table">`;
  html += `<thead><tr>
    <th rowspan="2">State</th>
    ${terminals.length ? `<th colspan="${terminals.length}" class="th-action">ACTION</th>` : ''}
    ${nonTerminals.length ? `<th colspan="${nonTerminals.length}" class="th-goto">GOTO</th>` : ''}
  </tr><tr>
    ${terminals.map(t => `<th>${escHtml(t)}</th>`).join('')}
    ${nonTerminals.map(n => `<th>${escHtml(n)}</th>`).join('')}
  </tr></thead><tbody>`;

  states.forEach(st => {
    const row = tableMatrix[st] || {};
    const actRow = row.action || {};
    const gotoRow = row.goto || {};
    html += `<tr><th>I${st}</th>`;
    terminals.forEach(t => {
      const raw = actRow[t];
      const entries = Array.isArray(raw) ? raw : (raw ? [raw] : []);
      const cell = entries.join(' / ');
      const isConflict = entries.length > 1;
      const cls = isConflict ? 'conflict-cell' : cell === 'acc' ? 'act-accept' : cell.startsWith('s') ? 'act-shift' : cell.startsWith('r') ? 'act-reduce' : '';
      html += `<td data-row="${escHtml(String(st))}" data-col="${escHtml(t)}" class="${cls}" title="${isConflict ? 'CONFLICT: ' + escHtml(cell) : ''}">${escHtml(cell)}</td>`;
    });
    nonTerminals.forEach(n => {
      const val = gotoRow[n];
      const hasVal = val !== null && val !== undefined;
      html += `<td data-row="${escHtml(String(st))}" data-col="${escHtml(n)}" class="${hasVal ? 'act-goto' : ''}">${hasVal ? escHtml(String(val)) : ''}</td>`;
    });
    html += '</tr>';
  });
  html += '</tbody></table></div></div>';
  return html;
}

/* ── Conflict Inspector ── */
function renderConflictInspector(data) {
  const out = document.getElementById('conflictsOut');
  if (!out) return;

  const conflicts = data.conflicts || {};
  const method = (data.selected_method || 'slr1').toLowerCase();
  const parserLabels = {
    'll1': 'LL(1)',
    'lr0': 'LR(0)',
    'slr1': 'SLR(1)',
    'lalr1': 'LALR(1)',
    'clr1': 'CLR(1)'
  };
  const activeList = conflicts[method] || [];
  const badgeEl = document.getElementById('conflictsTabBadge');
  if (badgeEl) {
    if (activeList.length > 0) {
      badgeEl.textContent = String(activeList.length);
      badgeEl.style.display = 'inline-flex';
    } else {
      badgeEl.style.display = 'none';
    }
  }

  let anyConflict = false;
  let html = '';

  Object.entries(parserLabels).forEach(([key, label]) => {
    const list = conflicts[key] || [];
    if (!list.length) return;
    anyConflict = true;

    html += `<details class="conflict-inspector-card" open>
      <summary class="conflict-inspector-summary">
        <span class="conflict-parser-badge">${escHtml(label)}</span>
        <span class="conflict-count-badge">${list.length} conflict${list.length > 1 ? 's' : ''}</span>
      </summary>
      <div class="conflict-inspector-body">`;

    list.forEach((c, i) => {
      const type = c.type || 'Conflict';
      const isShiftReduce = type.includes('Shift') || type.includes('FIRST/FIRST');
      const locText = (c.state !== undefined && c.state !== null)
        ? `State I${c.state}`
        : (c.row ? `Non-Terminal ${c.row}` : 'Table Cell');
      const lookaheadTok = c.col || c.terminal || c.lookahead || '';
      const competing = c.rules || c.competing || c.actions || [];
      const competingLabel = c.rules ? 'Competing rules:' : 'Competing actions:';
      html += `<div class="conflict-entry">
        <div class="conflict-entry-header">
          <span class="ce-num">#${i + 1}</span>
          <span class="ce-type ${isShiftReduce ? 'sr-type' : 'rr-type'}">${escHtml(type)}</span>
          <span class="ce-state">${escHtml(locText)}</span>
          ${lookaheadTok ? `<span class="ce-lookahead">on <code>${escHtml(lookaheadTok)}</code></span>` : ''}
        </div>
        <div class="conflict-entry-reason">${escHtml(c.reason || '')}</div>
        <div class="conflict-entry-actions">
          <span class="ce-label">${competingLabel}</span>
          ${competing.map(a => `<code class="ce-action">${escHtml(a)}</code>`).join(' vs ')}
        </div>
        ${c.sample_prefix ? `<div class="conflict-entry-prefix"><span class="ce-label">Sample prefix:</span> <code>${escHtml(c.sample_prefix)}</code></div>` : ''}
      </div>`;
    });

    html += '</div></details>';
  });

  if (!anyConflict) {
    html = `<div class="conflict-all-clear">
      <div class="cac-icon">✓</div>
      <div class="cac-title">No conflicts detected</div>
      <div class="cac-sub">All parsers analyzed — zero table collisions or Shift/Reduce / Reduce/Reduce conflicts found for this grammar.</div>
    </div>`;
  }

  out.innerHTML = html;
}

/* ── Compare All Parsers ── */
async function runCompare() {
  const grammar = document.getElementById('grammarInput').value.trim();
  const input   = document.getElementById('inputString').value.trim();

  if (!grammar) { showStatus('Please enter a grammar first.', 'err'); return; }

  const overlay = document.getElementById('compareModalOverlay');
  const body    = document.getElementById('compareModalBody');
  if (!overlay || !body) return;

  overlay.style.display = 'flex';
  body.innerHTML = '<div class="viz-empty">⏳ Running all 7 parsers…</div>';

  try {
    const res  = await fetch('/api/compare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ grammar, input })
    });
    const data = await res.json();

    if (data.error) {
      body.innerHTML = `<div class="viz-empty" style="color:var(--conflict-red)">Error: ${escHtml(data.error)}</div>`;
      return;
    }

    body.innerHTML = renderCompareMatrix(data.matrix || []);

  } catch (e) {
    body.innerHTML = `<div class="viz-empty" style="color:var(--conflict-red)">Network error: ${escHtml(e.message)}</div>`;
  }
}

function renderCompareMatrix(matrix) {
  if (!matrix.length) return '<div class="viz-empty">No data.</div>';

  let html = '<div class="compare-matrix-wrap"><table class="compare-matrix-table"><thead><tr>';
  html += '<th>Parser</th><th>Strategy</th><th>Grammar Status</th><th>Input Verdict</th><th>Steps</th><th>Time (ms)</th>';
  html += '</tr></thead><tbody>';

  matrix.forEach(row => {
    const isCompatible = row.grammar_status === 'Compatible';
    const isAccepted   = row.input_verdict === 'Accepted';
    const isRejected   = row.input_verdict === 'Rejected';
    const isNA         = row.input_verdict === 'N/A';
    const isTopDown    = row.strategy === 'Top-Down';

    const statusCell = isCompatible
      ? `<td class="cmt-compat">✓ Compatible</td>`
      : `<td class="cmt-conflict">✗ ${escHtml(row.grammar_reason || 'Conflict')}</td>`;

    const verdictCell = isAccepted
      ? `<td class="cmt-accepted">✓ Accepted</td>`
      : isRejected
        ? `<td class="cmt-rejected">✗ Rejected</td>`
        : `<td class="cmt-na">—</td>`;

    const strategyCell = isTopDown
      ? `<td><span class="strategy-badge td-strat">▲ Top-Down</span></td>`
      : `<td><span class="strategy-badge bu-strat">▼ Bottom-Up</span></td>`;

    html += `<tr>
      <td class="cmt-method"><strong>${escHtml(row.method)}</strong></td>
      ${strategyCell}
      ${statusCell}
      ${verdictCell}
      <td class="cmt-steps">${row.steps || '—'}</td>
      <td class="cmt-time">${row.time_ms || '—'} ms</td>
    </tr>`;
  });

  html += '</tbody></table></div>';
  return html;
}

/* ── Simulation / Trace ── */
function renderSimulation(data) {
  State.traceSteps = [];
  State.traceIdx   = 0;

  // Remove old banners
  document.querySelectorAll('.result-banner').forEach(e => e.remove());

  const sim = data.simulation || {};
  State.traceSteps = sim.trace || [];

  // Show result banner
  if (sim.accepted === true) {
    document.getElementById('traceTable').insertAdjacentHTML('beforebegin',
      '<div class="result-banner accepted">✓ Input Accepted</div>');
  } else if (sim.accepted === false) {
    const msg = sim.error_msg || '';
    document.getElementById('traceTable').insertAdjacentHTML('beforebegin',
      `<div class="result-banner rejected">✗ Input Rejected${msg ? ': ' + escHtml(msg) : ''}</div>`);
  }

  updateTraceDisplay();
}

function updateTraceDisplay() {
  const steps = State.traceSteps;
  const idx   = State.traceIdx;
  document.getElementById('tracePos').textContent = steps.length ? `Step ${idx + 1} of ${steps.length}` : 'Step 0 of 0';

  // Update the big visual stack with REAL grammar data (including POPPED & PUSHED elements!)
  if (State.stackViz && steps[idx]) {
    State.stackViz.update(steps, idx);
  }

  let html = '<div class="scroll-x"><table class="parse-table trace-tbl">';
  html += '<thead><tr><th>#</th><th>Stack</th><th>Input</th><th>Action</th></tr></thead><tbody>';

  const start = Math.max(0, idx - 5);
  const end   = Math.min(steps.length - 1, idx + 5);

  steps.slice(start, end + 1).forEach((step, ri) => {
    const i = start + ri;
    const isActive = i === idx;
    const stack  = step.stack  || '';
    const input  = step.input  || '';
    const action = step.action || '';
    const low = action.toLowerCase();
    let badgeCls = 'trace-badge-neutral';
    let badgeTag = 'Step';
    if (low.includes('accept'))      { badgeCls = 'trace-badge-accept'; badgeTag = 'Accept'; }
    else if (low.includes('error'))  { badgeCls = 'trace-badge-error';  badgeTag = 'Error';  }
    else if (low.includes('shift'))  { badgeCls = 'trace-badge-shift';  badgeTag = 'Shift';  }
    else if (low.includes('match'))  { badgeCls = 'trace-badge-match';  badgeTag = 'Match';  }
    else if (low.includes('reduce') || low.includes('expand')) { badgeCls = 'trace-badge-reduce'; badgeTag = low.includes('reduce') ? 'Reduce' : 'Expand'; }

    html += `<tr class="${isActive ? 'active-step' : ''}" data-step-idx="${i}" style="cursor:pointer">
      <td>${i + 1}</td>
      <td class="mono trace-neutral">${escHtml(stack)}</td>
      <td class="mono trace-neutral">${escHtml(input)}</td>
      <td class="mono"><span class="trace-act-badge ${badgeCls}">${badgeTag}</span> <span class="trace-act-text">${escHtml(action)}</span></td>
    </tr>`;
  });
  html += '</tbody></table></div>';
  const tblEl = document.getElementById('traceTable');
  tblEl.innerHTML = html;

  // Clicking any trace row jumps directly to that step!
  tblEl.querySelectorAll('tr[data-step-idx]').forEach(tr => {
    tr.addEventListener('click', () => setTraceStep(Number(tr.dataset.stepIdx)));
  });

  syncActiveStepAcrossViews();

  if (State.voiceOn && steps[idx]) {
    speak(`Step ${idx + 1}: ${steps[idx].action}`);
  }
}

function syncActiveStepAcrossViews() {
  const steps = State.traceSteps || [];
  const idx   = State.traceIdx || 0;
  const step  = steps[idx];

  // 1. Tables Tab: highlight active_cell
  document.querySelectorAll('#tablesOut td.active-cell').forEach(td => td.classList.remove('active-cell'));
  const banner = document.getElementById('tablesStepBanner');
  if (step && step.active_cell) {
    const rowKey = String(step.active_cell.row);
    const colKey = String(step.active_cell.col);
    document.querySelectorAll('#tablesOut td[data-row][data-col]').forEach(td => {
      if (td.dataset.row === rowKey && td.dataset.col === colKey) {
        td.classList.add('active-cell');
      }
    });
  }
  if (banner) {
    if (step) {
      banner.style.display = 'flex';
      const cellHtml = step.active_cell
        ? `<span class="tsb-cell">Cell [${escHtml(String(step.active_cell.row))}, ${escHtml(String(step.active_cell.col))}]</span>`
        : '';
      banner.innerHTML = `
        <span class="tsb-step">Step ${idx + 1} of ${steps.length}</span>
        ${cellHtml}
        <span class="tsb-act">${escHtml(step.action || '')}</span>
        <span class="tsb-nav">
          <button type="button" class="tsb-nav-btn" id="tsbPrevBtn" ${idx <= 0 ? 'disabled' : ''}>◀ Prev</button>
          <button type="button" class="tsb-nav-btn" id="tsbNextBtn" ${idx >= steps.length - 1 ? 'disabled' : ''}>Next ▶</button>
        </span>`;
      document.getElementById('tsbPrevBtn')?.addEventListener('click', () => setTraceStep(State.traceIdx - 1));
      document.getElementById('tsbNextBtn')?.addEventListener('click', () => setTraceStep(State.traceIdx + 1));
    } else {
      banner.style.display = 'none';
    }
  }

  // 2. Tree Tab: highlight active_node_id
  if (State.treeViz && typeof State.treeViz.setActiveStep === 'function') {
    State.treeViz.setActiveStep(step ? step.active_node_id : null);
    const treeStatus = document.getElementById('treeBuildStatus');
    if (treeStatus && step && step.active_node_id !== null && step.active_node_id !== undefined) {
      treeStatus.textContent = `Step ${idx + 1} of ${steps.length} · ${step.action || ''}`;
    }
  }

  // 3. DFA Tab: highlight active LR/SLR/LALR/CLR state + transition edge
  let activeStateId = null;
  let activeEdge = null;
  if (step) {
    if (step.active_cell && typeof step.active_cell.row === 'number') {
      activeStateId = step.active_cell.row;
    } else if (step.stack) {
      const m = step.stack.match(/\[.*I(\d+)\s*\]/);
      if (m) activeStateId = Number(m[1]);
    }
    const act = step.action || '';
    const shiftM = act.match(/Shift '([^']+)' to state I(\d+)/);
    const redM   = act.match(/Reduce by rule \([^)]+\): ([^\s]+) ->.*-> goto I(\d+)/);
    if (shiftM && activeStateId !== null) {
      activeEdge = { from: activeStateId, to: Number(shiftM[2]), symbol: shiftM[1] };
    } else if (redM) {
      const toSt = Number(redM[2]);
      // Find top state after pop by peeking at next step's stack or matching edge
      const nextStep = steps[idx + 1];
      let fromSt = null;
      if (nextStep && nextStep.stack) {
        const ms = [...nextStep.stack.matchAll(/I(\d+)/g)];
        if (ms.length >= 2) fromSt = Number(ms[ms.length - 2][1]);
      }
      if (fromSt !== null) {
        activeEdge = { from: fromSt, to: toSt, symbol: redM[1] };
      }
    }
  }
  if (State.dfaViz && typeof State.dfaViz.setActiveStep === 'function') {
    State.dfaViz.setActiveStep(activeStateId, activeEdge);
  }
  // 4. Grammar Tab: highlight matching production rule (r1, r2, ...)
  document.querySelectorAll('#grammarCheckOut .grammar-rule-row.active-rule').forEach(el => el.classList.remove('active-rule'));
  if (step && step.rule_label) {
    const rEl = document.querySelector(`#grammarCheckOut .grammar-rule-row[data-rule="${step.rule_label}"]`);
    if (rEl) rEl.classList.add('active-rule');
  }

  // 5. Sync Step Scrubber
  const scrubber = document.getElementById('traceStepScrubber');
  if (scrubber) {
    scrubber.max = String(Math.max(0, steps.length - 1));
    scrubber.value = String(idx);
  }
  const scrubberLabel = document.getElementById('traceScrubberLabel');
  if (scrubberLabel) {
    scrubberLabel.textContent = steps.length ? `Step ${idx + 1} of ${steps.length}` : 'Step 0 of 0';
  }
}

function setTraceStep(n) {
  State.traceIdx = Math.max(0, Math.min(State.traceSteps.length - 1, n));
  updateTraceDisplay();
}

function togglePlay() {
  if (State.traceTimer) { stopPlay(); return; }
  document.getElementById('tracePlay').textContent = 'Pause';
  State.traceTimer = setInterval(() => {
    if (State.traceIdx >= State.traceSteps.length - 1) { stopPlay(); return; }
    setTraceStep(State.traceIdx + 1);
  }, Math.round(950 / (State.animSpeed || 1)));
}
function stopPlay() {
  if (State.traceTimer) { clearInterval(State.traceTimer); State.traceTimer = null; }
  document.getElementById('tracePlay').textContent = 'Play';
}

function downloadTraceCSV() {
  if (!State.traceSteps.length) return;
  const rows = [['Step', 'Stack', 'Input', 'Action']];
  State.traceSteps.forEach((s, i) => { rows.push([i + 1, s.stack || '', s.input || '', s.action || '']); });
  const csv  = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const a    = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'trace.csv'; a.click();
}

/* ── Parse Tree ── */
function renderParseTree(data, is2d = false) {
  if (State.treeViz) State.treeViz.destroy();
  State.treeViz = new ParseTreeVisualizer('treeViz3d');
  const tree = data.simulation?.parse_tree;
  const statusEl = document.getElementById('treeBuildStatus');
  if (tree) {
    State.treeViz.render(tree, is2d);
  } else {
    if (statusEl) statusEl.textContent = 'No parse tree generated for this run';
    document.getElementById('treeViz3d').innerHTML =
      '<div class="viz-empty">Parse tree not available — the input string was rejected (or the chosen parser could not accept it). Try a compatible parsing method or valid input!</div>';
    document.getElementById('treeViz2d').innerHTML =
      '<div class="viz-empty">Parse tree not available.</div>';
  }
}

/* ── LR DFA ── */
function normalizeDFA(rawDfa) {
  // API returns { nodes: [{id, label, items}], edges: [{from, to, symbol, is_non_terminal}] }
  if (!rawDfa) return null;
  return {
    states: (rawDfa.nodes || []).map(n => ({ id: n.id, label: n.label, items: n.items || [] })),
    transitions: (rawDfa.edges || []).map(e => ({
      from: e.from,
      to: e.to,
      symbol: e.symbol,
      is_non_terminal: !!e.is_non_terminal
    }))
  };
}

function populateDFAItemsList(rawDfa, highlightId = null) {
  const listEl = document.getElementById('dfaItemsList');
  if (!listEl) return;
  const norm = normalizeDFA(rawDfa);
  if (!norm || !norm.states.length) {
    listEl.innerHTML = '<div class="si-empty">No LR item sets available.</div>';
    return;
  }
  const transByFrom = {};
  norm.transitions.forEach(tr => {
    if (!transByFrom[tr.from]) transByFrom[tr.from] = [];
    transByFrom[tr.from].push(`${tr.symbol} → I${tr.to}`);
  });
  listEl.innerHTML = norm.states.map(st => {
    const isSel = highlightId !== null && st.id === highlightId;
    const outs = (transByFrom[st.id] || []).map(x => `<span class="si-edge-tag">${escHtml(x)}</span>`).join('');
    return `<div class="si-state-card ${isSel ? 'si-selected' : ''}" id="siState_${st.id}">
      <div class="si-state-head">State I${st.id} ${st.id === 0 ? '<span class="si-start-pill">START</span>' : ''}</div>
      <div class="si-items">
        ${(st.items || []).map((it, idx) => `<div class="state-item-line ${idx === 0 ? 'kernel' : ''}">${escHtml(it)}</div>`).join('')}
      </div>
      ${outs ? `<div class="si-edges">${outs}</div>` : ''}
    </div>`;
  }).join('');

  if (highlightId !== null) {
    const target = document.getElementById(`siState_${highlightId}`);
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function getActiveDfa(data) {
  const m = data?.selected_method || '';
  if (m === 'lalr1' && data.tables?.lalr1?.dfa) return data.tables.lalr1.dfa;
  if (m === 'clr1'  && data.tables?.clr1?.dfa)  return data.tables.clr1.dfa;
  return data?.tables?.lr?.dfa;
}

function renderDFA(data, is2d = null) {
  if (State.dfaViz) State.dfaViz.destroy();
  const rawDfa = getActiveDfa(data);
  const use2d = is2d !== null ? is2d : Boolean(rawDfa && rawDfa.nodes && rawDfa.nodes.length > 12);
  setDfaMode(use2d ? '2d' : '3d');
  State.dfaViz = new LRDfaVisualizer('dfaViz3d', (clickedState) => {
    populateDFAItemsList(rawDfa, clickedState.id);
  });
  const statusEl = document.getElementById('dfaBuildStatus');
  if (rawDfa && rawDfa.nodes && rawDfa.nodes.length) {
    populateDFAItemsList(rawDfa);
    State.dfaViz.render(normalizeDFA(rawDfa), use2d);
  } else {
    if (statusEl) statusEl.textContent = 'No LR DFA available';
    document.getElementById('dfaViz3d').innerHTML =
      '<div class="viz-empty">LR DFA is not available for this grammar.</div>';
  }
}

/* ── Report ── */
function renderReport(data) {
  const out  = document.getElementById('reportOut');
  if (!out) return;
  const compat = Array.isArray(data.compatibility) ? data.compatibility : [];
  let html = '<div class="report-grid">';

  compat.forEach(info => {
    const ok = info.compatible !== false && info.badge !== 'No';
    html += `<div class="report-card ${ok ? 'report-pass' : 'report-fail'}">
      <div class="report-header">
        <span class="report-name">${escHtml(info.method || '')}</span>
        <span class="report-verdict ${ok ? 'verdict-yes' : 'verdict-no'}">${ok ? 'YES' : 'NO'}</span>
      </div>
      <div class="report-reason">${escHtml(info.reason || '')}</div>
    </div>`;
  });

  html += '</div>';

  // Grammar summary
  const g = data.grammar || {};
  if (g.start_symbol) {
    html += `<div class="grammar-summary">
      <strong>Start symbol:</strong> ${escHtml(g.start_symbol)} ·
      <strong>Non-terminals:</strong> ${escHtml((g.non_terminals || []).join(', '))} ·
      <strong>Terminals:</strong> ${escHtml((g.terminals || []).join(', '))}
    </div>`;
  }
  out.innerHTML = html;
}

/* ─────────────────────────────────────────────────────────────────────
   HELPERS
   ───────────────────────────────────────────────────────────────────── */
function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function showStatus(msg, type) {
  const box = document.getElementById('statusBox');
  box.style.display = 'block';
  box.className = 'status-box ' + (type === 'err' ? 'status-err' : 'status-ok');
  box.textContent = msg;
}
function hideStatus() { document.getElementById('statusBox').style.display = 'none'; }

/* ─────────────────────────────────────────────────────────────────────
   VOICE SYSTEM (Pedagogical Web Speech API with clean pronunciation)
   ───────────────────────────────────────────────────────────────────── */
const VoiceSystem = {
  _speaking: false,
  _cachedVoice: null,

  init() {
    if (!('speechSynthesis' in window)) return;
    const loadVoices = () => {
      try {
        const vs = speechSynthesis.getVoices();
        if (!vs || !vs.length) return;
        VoiceSystem._cachedVoice = vs.find(v => v.lang.startsWith('en') && (
          v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Samantha') ||
          v.name.includes('David') || v.name.includes('Zira') || v.name.includes('Jenny')
        )) || vs.find(v => v.lang.startsWith('en')) || vs[0];
      } catch (e) {}
    };
    loadVoices();
    if (speechSynthesis.onvoiceschanged !== undefined) {
      speechSynthesis.onvoiceschanged = loadVoices;
    }
  },

  isSpeaking() {
    return this._speaking || (window.speechSynthesis && speechSynthesis.speaking);
  },

  stop() {
    if (window.speechSynthesis) {
      try { speechSynthesis.cancel(); } catch (e) {}
    }
    this._speaking = false;
    document.getElementById('btnVoice')?.classList.remove('voice-speaking');
    document.querySelectorAll('.is-speaking').forEach(el => el.classList.remove('is-speaking'));
  },

  speak(text, onEnd) {
    if (!('speechSynthesis' in window) || !text) return;
    this.stop();

    // Clean up compiler & mathematical symbols for clear pedagogical audio
    const clean = String(text)
      .replace(/->/g, ' derives ')
      .replace(/=>/g, ' derives ')
      .replace(/\|/g, ' or ')
      .replace(/ε|e\b/g, ' epsilon ')
      .replace(/\$/g, ' end marker ')
      .replace(/\*/g, ' times ')
      .replace(/\+/g, ' plus ')
      .replace(/·/g, ' dot ')
      .replace(/\bNT\b/g, ' non-terminal ')
      .replace(/\bLR\(0\)/g, ' L R zero ')
      .replace(/\bSLR\(1\)/g, ' S L R one ')
      .replace(/\bLL\(1\)/g, ' L L one ');

    try {
      const utter = new SpeechSynthesisUtterance(clean);
      if (this._cachedVoice) utter.voice = this._cachedVoice;
      utter.lang = 'en-US';
      utter.rate = 1.0;
      utter.pitch = 1.0;
      utter.volume = 1.0;

      utter.onstart = () => {
        this._speaking = true;
        document.getElementById('btnVoice')?.classList.add('voice-speaking');
      };

      const finish = () => {
        this._speaking = false;
        document.getElementById('btnVoice')?.classList.remove('voice-speaking');
        if (typeof onEnd === 'function') onEnd();
      };

      utter.onend = finish;
      utter.onerror = finish;

      speechSynthesis.speak(utter);
    } catch (err) {
      console.warn('SpeechSynthesis error:', err);
      if (typeof onEnd === 'function') onEnd();
    }
  }
};
window.VoiceSystem = VoiceSystem;

function speak(text, onEnd) {
  VoiceSystem.speak(text, onEnd);
}

function setTreeMode(mode) {
  document.getElementById('tree3dBtn').classList.toggle('active', mode === '3d');
  document.getElementById('tree2dBtn').classList.toggle('active', mode === '2d');
  document.getElementById('treeViz3d').style.display = mode === '3d' ? 'block' : 'none';
  document.getElementById('treeViz2d').style.display = mode === '2d' ? 'block' : 'none';
  const st = document.getElementById('treeBuildStatus');
  if (st) st.style.display = mode === '3d' ? 'block' : 'none';
}

function setDfaMode(mode) {
  document.getElementById('dfa3dBtn').classList.toggle('active', mode === '3d');
  document.getElementById('dfa2dBtn').classList.toggle('active', mode === '2d');
  document.getElementById('dfaViz3d').style.display = mode === '3d' ? 'block' : 'none';
  document.getElementById('dfaViz2d').style.display = mode === '2d' ? 'block' : 'none';
  const st = document.getElementById('dfaBuildStatus');
  if (st) st.style.display = mode === '3d' ? 'block' : 'none';
}

function loadURLParams() {
  if (!document.getElementById('workspaceSection')) return;
  const p = new URLSearchParams(location.search);
  const gEl = document.getElementById('grammarInput');
  const iEl = document.getElementById('inputString');
  if (!gEl || !iEl) return;
  if (p.get('g')) {
    gEl.value = decodeURIComponent(p.get('g'));
  } else if (!gEl.value.trim()) {
    gEl.value = "E -> E + T | T\nT -> T * F | F\nF -> ( E ) | id";
  }
  if (p.get('i')) iEl.value = decodeURIComponent(p.get('i'));
  if (p.get('m')) {
    const radio = document.querySelector(`input[name="method"][value="${p.get('m')}"]`);
    if (radio) radio.checked = true;
  }
  updateGrammarGutter();
  renderInputTokenChips();
  if (p.get('auto') === '1' || p.get('g')) {
    runAnalysis();
  }
}

/* ─── Study modal ─── */
function openStudy()  { window.StudyModule && window.StudyModule.openStudy(); }
function closeStudy() { window.StudyModule && window.StudyModule.closeStudy(); }
