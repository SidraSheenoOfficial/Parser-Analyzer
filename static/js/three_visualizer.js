/* =====================================================================
   three_visualizer.js  — Full-page 3D + Live Parse Animations
   Parser Analyzer · Three.js r128
   ===================================================================== */
'use strict';

/* ─── Shared theme & speed helpers ─── */
function isLightTheme() {
  return document.documentElement.dataset.theme === 'light';
}
function getAnimSpeed() {
  return window.ANIM_SPEED || 1;
}

/* ─── Shared helper: crisp high-contrast pill sprite (Ultra-clear 3D text) ─── */
function makePillSprite(lines, borderHex, bgRgba = 'rgba(6, 14, 28, 0.94)', textColor = '#ffffff', fontSize = 36, scaleX = 14.5, scaleY = 4.8) {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 240;
  const ctx = c.getContext('2d');
  const pad = 16;
  const w = c.width - pad * 2;
  const h = c.height - pad * 2;
  const r = 36;
  const light = isLightTheme();

  // Rounded pill background
  ctx.beginPath();
  ctx.moveTo(pad + r, pad);
  ctx.lineTo(pad + w - r, pad);
  ctx.quadraticCurveTo(pad + w, pad, pad + w, pad + r);
  ctx.lineTo(pad + w, pad + h - r);
  ctx.quadraticCurveTo(pad + w, pad + h, pad + w - r, pad + h);
  ctx.lineTo(pad + r, pad + h);
  ctx.quadraticCurveTo(pad, pad + h, pad, pad + h - r);
  ctx.lineTo(pad, pad + r);
  ctx.quadraticCurveTo(pad, pad, pad + r, pad);
  ctx.closePath();

  ctx.fillStyle = bgRgba;
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = borderHex;
  ctx.stroke();

  // Text lines with high-contrast outline stroke
  const arr = Array.isArray(lines) ? lines : String(lines).split('\n');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lineH = fontSize * 1.32;
  const startY = c.height / 2 - ((arr.length - 1) * lineH) / 2;

  arr.forEach((ln, idx) => {
    const y = startY + idx * lineH;
    ctx.font = idx === 0
      ? `900 ${fontSize}px "Inter", "Fira Code", system-ui, sans-serif`
      : `700 ${Math.round(fontSize * 0.74)}px "Inter", system-ui, sans-serif`;

    // Contrast outline stroke ensures text is readable against any background/particles
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = light ? 'rgba(255, 255, 255, 0.96)' : 'rgba(2, 6, 14, 0.94)';
    ctx.strokeText(ln, c.width / 2, y);

    ctx.fillStyle = idx === 0 ? textColor : borderHex;
    ctx.fillText(ln, c.width / 2, y);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scaleX, scaleY, 1);
  return sprite;
}

function makeCircleBadgeSprite(text, borderHex, bgHex = '#071326', textHex = '#ffffff', size = 3.6) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 220;
  const ctx = c.getContext('2d');
  const light = isLightTheme();

  // Rounded rectangle pill
  const pad = 14;
  const w = c.width - pad * 2;
  const h = c.height - pad * 2;
  const r = 40;
  ctx.beginPath();
  ctx.moveTo(pad + r, pad);
  ctx.lineTo(pad + w - r, pad);
  ctx.quadraticCurveTo(pad + w, pad, pad + w, pad + r);
  ctx.lineTo(pad + w, pad + h - r);
  ctx.quadraticCurveTo(pad + w, pad + h, pad + w - r, pad + h);
  ctx.lineTo(pad + r, pad + h);
  ctx.quadraticCurveTo(pad, pad + h, pad, pad + h - r);
  ctx.lineTo(pad, pad + r);
  ctx.quadraticCurveTo(pad, pad, pad + r, pad);
  ctx.closePath();

  ctx.fillStyle = bgHex;
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = borderHex;
  ctx.stroke();

  const label = String(text);
  const fSize = label.length > 5 ? 46 : label.length > 3 ? 58 : 72;
  ctx.font = `900 ${fSize}px "Fira Code", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Contrast outline stroke behind text
  ctx.lineWidth = 8;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = light ? 'rgba(255, 255, 255, 0.96)' : 'rgba(2, 6, 14, 0.95)';
  ctx.strokeText(label, c.width / 2, c.height / 2 + 2);

  ctx.fillStyle = textHex;
  ctx.fillText(label, c.width / 2, c.height / 2 + 2);

  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const s = new THREE.Sprite(mat);
  s.scale.set(size * 1.9, size * 0.85, 1);
  return s;
}

/* ─────────────────────────────────────────────────────────────────────
   SECTION 1 · BACKGROUND SCENE (3D Floating Balls + Geometric Polyhedra)
   Theme-aware: vibrant glowing 3D spheres & shapes in BOTH Dark & Light!
   ───────────────────────────────────────────────────────────────────── */
class BackgroundScene {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas || typeof THREE === 'undefined') return;
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true });
    } catch (e) {
      return;
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setClearColor(0x000000, 0);
    this.scene  = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 2000);
    this.camera.position.set(0, 0, 95);
    this.clock  = new THREE.Clock();
    this._particles = null;
    this._origPos   = null;
    this._floatBalls = [];
    this._floatShapes = [];
    this._lines = null;
    this._grid = null;
    this._camAngle = 0;
    this._build();
    this.setTheme(isLightTheme() ? 'light' : 'dark');
    window.addEventListener('resize', () => this._onResize());
    this._animate();
  }

  _palettes(light) {
    return light
      ? [0x0284c7, 0x6d28d9, 0xd97706, 0x059669, 0xdb2777, 0x2563eb]
      : [0x00ffe7, 0xbf00ff, 0xffaa00, 0x00ff88, 0xff3377, 0x38bdf8];
  }

  _build() {
    // 3D Lighting so floating balls look glossy & three-dimensional in Dark AND Daylight
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.72));
    const keyLight = new THREE.DirectionalLight(0xffffff, 0.95);
    keyLight.position.set(40, 60, 80);
    this.scene.add(keyLight);
    const rimLight = new THREE.PointLight(0x38bdf8, 0.85, 300);
    rimLight.position.set(-60, -40, 50);
    this.scene.add(rimLight);

    // 1. Star / Dust Particles
    const count = 380;
    const geo   = new THREE.BufferGeometry();
    const pos   = new Float32Array(count * 3);
    const col   = new Float32Array(count * 3);
    const darkPal = this._palettes(false).map(c => new THREE.Color(c));
    for (let i = 0; i < count; i++) {
      pos[i*3]   = (Math.random() - 0.5) * 320;
      pos[i*3+1] = (Math.random() - 0.5) * 200;
      pos[i*3+2] = (Math.random() - 0.5) * 180 - 25;
      const c = darkPal[i % darkPal.length];
      col[i*3] = c.r; col[i*3+1] = c.g; col[i*3+2] = c.b;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color',    new THREE.BufferAttribute(col, 3));
    this._particles = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.75, vertexColors: true, transparent: true, opacity: 0.55
    }));
    this.scene.add(this._particles);
    this._origPos = pos.slice();

    // 2. Floating 3D Balls (pushed to outer left/right margins, clear of hero text)
    const ballSpecs = [
      { pos: [-86,  34, -22], r: 3.6, ci: 0 },
      { pos: [ 84, -26, -18], r: 4.2, ci: 2 },
      { pos: [-72, -42,   5], r: 3.0, ci: 1 },
      { pos: [ 92,  38, -32], r: 3.4, ci: 3 },
      { pos: [-98,  -6, -38], r: 4.6, ci: 4 },
      { pos: [ 74,  48, -44], r: 3.2, ci: 5 },
      { pos: [-80,  52, -28], r: 3.0, ci: 0 },
      { pos: [ 78,  12, -52], r: 2.8, ci: 1 },
      { pos: [-68,  52, -40], r: 2.6, ci: 2 },
      { pos: [ 98, -46, -42], r: 3.5, ci: 3 }
    ];
    ballSpecs.forEach((bs, i) => {
      const colHex = this._palettes(false)[bs.ci];
      const mat = new THREE.MeshStandardMaterial({
        color: colHex,
        emissive: colHex,
        emissiveIntensity: 0.32,
        roughness: 0.22,
        metalness: 0.28,
        transparent: true,
        opacity: 0.78
      });
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(bs.r, 28, 28), mat);
      sphere.position.set(...bs.pos);

      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(bs.r * 1.48, 20, 20),
        new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 0.14, side: THREE.BackSide })
      );
      sphere.add(halo);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(bs.r * 1.65, 0.12, 8, 40),
        new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 0.42 })
      );
      ring.rotation.x = Math.PI / 2.4 + (i % 3) * 0.35;
      ring.rotation.y = (i % 4) * 0.4;
      sphere.add(ring);

      sphere.userData = {
        origX: bs.pos[0], origY: bs.pos[1], origZ: bs.pos[2],
        phase: i * 1.13, speed: 0.45 + (i % 4) * 0.12, ci: bs.ci,
        halo, ring
      };
      this.scene.add(sphere);
      this._floatBalls.push(sphere);
    });

    // 3. Floating 3D Geometric Wireframe Shapes (outer margins, clear of hero text)
    const shapeSpecs = [
      { type: 'ico', pos: [-82,  14, -46], r: 5.5, ci: 1 },
      { type: 'oct', pos: [ 80,  28, -48], r: 4.8, ci: 0 },
      { type: 'ico', pos: [ 76, -48, -36], r: 5.0, ci: 2 },
      { type: 'oct', pos: [-74,  36, -54], r: 4.2, ci: 3 }
    ];
    shapeSpecs.forEach((ss, i) => {
      const geoS = ss.type === 'ico'
        ? new THREE.IcosahedronGeometry(ss.r, 0)
        : new THREE.OctahedronGeometry(ss.r, 0);
      const colHex = this._palettes(false)[ss.ci];
      const mesh = new THREE.Mesh(geoS, new THREE.MeshBasicMaterial({
        color: colHex, wireframe: true, transparent: true, opacity: 0.24
      }));
      mesh.position.set(...ss.pos);
      mesh.userData = { origY: ss.pos[1], phase: i * 1.7, ci: ss.ci };
      this.scene.add(mesh);
      this._floatShapes.push(mesh);
    });

    // 4. Connection lines
    const lineVerts = [];
    for (let i = 0; i < 42; i++) {
      const ax = (Math.random()-0.5)*260, ay = (Math.random()-0.5)*150, az = (Math.random()-0.5)*140 - 30;
      lineVerts.push(ax, ay, az, ax+(Math.random()-0.5)*55, ay+(Math.random()-0.5)*55, az+(Math.random()-0.5)*55);
    }
    const lGeo = new THREE.BufferGeometry();
    lGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lineVerts), 3));
    this._lines = new THREE.LineSegments(lGeo, new THREE.LineBasicMaterial({ color: 0x00ffe7, transparent: true, opacity: 0.08 }));
    this.scene.add(this._lines);

    // 5. Perspective Grid
    this._grid = new THREE.GridHelper(440, 30, 0x00ffe7, 0x00ffe7);
    this._grid.material.transparent = true;
    this._grid.material.opacity = 0.04;
    this._grid.position.y = -102;
    this.scene.add(this._grid);
  }

  setTheme(theme) {
    const light = theme === 'light';
    const pal = this._palettes(light);

    // Update particle colors & opacity
    if (this._particles) {
      const colAttr = this._particles.geometry.getAttribute('color');
      const colors = pal.map(c => new THREE.Color(c));
      for (let i = 0; i < colAttr.count; i++) {
        const c = colors[i % colors.length];
        colAttr.setXYZ(i, c.r, c.g, c.b);
      }
      colAttr.needsUpdate = true;
      this._particles.material.opacity = light ? 0.22 : 0.52;
      this._particles.material.size = light ? 0.9 : 0.75;
    }

    // Update floating 3D balls
    this._floatBalls.forEach(ball => {
      const hex = pal[ball.userData.ci % pal.length];
      ball.material.color.setHex(hex);
      ball.material.emissive.setHex(hex);
      ball.material.emissiveIntensity = light ? 0.14 : 0.35;
      ball.material.opacity = light ? 0.22 : 0.78;
      ball.userData.halo.material.color.setHex(hex);
      ball.userData.halo.material.opacity = light ? 0.06 : 0.15;
      ball.userData.ring.material.color.setHex(hex);
      ball.userData.ring.material.opacity = light ? 0.22 : 0.42;
    });

    // Update 3D wireframe polyhedra
    this._floatShapes.forEach(s => {
      const hex = pal[s.userData.ci % pal.length];
      s.material.color.setHex(hex);
      s.material.opacity = light ? 0.14 : 0.22;
    });

    // Update lines & grid
    if (this._lines) {
      this._lines.material.color.setHex(light ? 0x0284c7 : 0x00ffe7);
      this._lines.material.opacity = light ? 0.12 : 0.06;
    }
    if (this._grid) {
      this._grid.material.color.setHex(light ? 0x0284c7 : 0x00ffe7);
      this._grid.material.opacity = light ? 0.1 : 0.035;
    }
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = reduced ? 0 : this.clock.getElapsedTime();
    this._camAngle += 0.00035;
    this.camera.position.x = Math.sin(this._camAngle) * 10;
    this.camera.position.y = Math.cos(this._camAngle * 0.6) * 5;
    this.camera.lookAt(0, 0, 0);

    const pa = this._particles.geometry.getAttribute('position');
    for (let i = 0; i < pa.count; i++) {
      pa.setY(i, this._origPos[i*3+1] + Math.sin(t * 0.28 + i * 0.1) * 1.4);
    }
    pa.needsUpdate = true;
    this._particles.rotation.y = t * 0.008;

    // Animate floating 3D balls
    this._floatBalls.forEach(ball => {
      const u = ball.userData;
      ball.position.y = u.origY + Math.sin(t * u.speed + u.phase) * 3.2;
      ball.position.x = u.origX + Math.cos(t * u.speed * 0.6 + u.phase) * 1.8;
      u.ring.rotation.z = t * (0.4 + u.speed * 0.4);
    });

    // Animate 3D geometric shapes
    this._floatShapes.forEach(sh => {
      const u = sh.userData;
      sh.position.y = u.origY + Math.sin(t * 0.45 + u.phase) * 2.5;
      sh.rotation.x = t * 0.22 + u.phase;
      sh.rotation.y = t * 0.3;
    });

    this.renderer.render(this.scene, this.camera);
  }

  _onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }
}

/* ─────────────────────────────────────────────────────────────────────
   SECTION 2 · HERO PARSER HIERARCHY GRAPH ANIMATION
   Shows: PARSER -> [TOP-DOWN, BOTTOM-UP] -> 5 Parsing Algorithms
   Animated tree build + flowing data pulses + interactive 3D orbit
   ───────────────────────────────────────────────────────────────────── */
class HeroConstellation {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    if (!this.container) return;
    const W = this.container.clientWidth || 780;
    const H = this.container.clientHeight || 440;

    if (typeof THREE === 'undefined') {
      this._render2DFallback();
      return;
    }

    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (e) {
      this._render2DFallback();
      return;
    }

    this.renderer.setSize(W, H);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene  = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(46, W / H, 0.1, 500);
    this.clock  = new THREE.Clock();

    this._rotY = 0;
    this._targetRotY = 0;
    this._rotX = 0.06;
    this._targetRotX = 0.06;
    this._lookTarget = new THREE.Vector3(1.2, 0.5, 0);
    this._currentLook = new THREE.Vector3(1.2, 0.5, 0);
    this._fitCamera();
    this.camera.position.set(2.5, -1.0, this._zoom);

    this._graphGroup = new THREE.Group();
    this.scene.add(this._graphGroup);

    this._nodes = [];
    this._nodeMap = {};
    this._edges = [];
    this._pulses = [];
    this._hovered = null;
    this._isDragging = false;
    this._dragMoved = false;
    this._lastMouse = { x: 0, y: 0 };
    this._raycaster = new THREE.Raycaster();
    this._mouse = new THREE.Vector2(-99, -99);

    this._buildHierarchyGraph();
    this._bindEvents();
    this._animate();
    window.addEventListener('resize', () => this._onResize());
  }

  _fitCamera() {
    const W = (this.container && this.container.clientWidth) || 920;
    const H = (this.container && this.container.clientHeight) || 500;
    const aspect = W / Math.max(H, 1);
    const fovRad = (46 * Math.PI) / 180;
    const graphW = 88;
    const graphH = 48;
    const distH = (graphH / 2) / Math.tan(fovRad / 2);
    const distW = (graphW / 2) / (Math.tan(fovRad / 2) * aspect);
    const fitZoom = Math.max(distH, distW, 54) * 1.12;
    this._zoom = fitZoom;
    this._targetZoom = fitZoom;
  }

  _graphSpec() {
    return {
      nodes: [
        // Level 0: Root (Brand Purple)
        {
          id: 'parser', level: 0, radius: 2.4,
          label: ['PARSER', 'Syntax Analysis'],
          pos: [2.0, 12.5, 0], color: 0x7c3aed, hex: '#7c3aed', group: 'root',
          desc: 'A Parser checks whether a token stream follows the grammar rules and builds a Parse Tree. Parsers divide into two main families: Top-Down and Bottom-Up.'
        },
        // Level 1: Two Main Types (Cyan Top-Down, Amber Bottom-Up)
        {
          id: 'topdown', level: 1, radius: 2.0,
          label: ['TOP-DOWN', 'Root → Leaves (LL)'],
          pos: [-18.5, 3.0, 0.8], color: 0x06b6d4, hex: '#0284c7', group: 'td',
          desc: 'Top-Down parsers start from the Start Symbol and expand productions downward to match the input tokens left-to-right (Leftmost Derivation).',
          method: 'll1'
        },
        {
          id: 'bottomup', level: 1, radius: 2.0,
          label: ['BOTTOM-UP', 'Leaves → Root (LR)'],
          pos: [17.5, 3.0, -0.8], color: 0xd97706, hex: '#d97706', group: 'bu',
          desc: 'Bottom-Up parsers start from input tokens and shift/reduce handles upward until reaching the Start Symbol (Reverse Rightmost Derivation).',
          method: 'slr1'
        },
        // Level 2: Top-Down Algorithms
        {
          id: 'rd', level: 2, radius: 1.65,
          label: ['Recursive Descent', 'Call-stack, backtrack'],
          pos: [-26.5, -6.0, 1.5], color: 0x06b6d4, hex: '#0284c7', group: 'td',
          desc: 'Each non-terminal gets its own recursive function. Requires eliminating left recursion first. Can backtrack when alternatives fail.',
          method: 'recursive_descent'
        },
        {
          id: 'll1', level: 2, radius: 1.65,
          label: ['LL(1)', 'FIRST & FOLLOW Table'],
          pos: [-11.5, -15.5, 1.5], color: 0x06b6d4, hex: '#0284c7', group: 'td',
          desc: 'Deterministic table-driven top-down parser using 1 lookahead token, FIRST/FOLLOW sets, and an explicit symbol stack with zero backtracking.',
          method: 'll1'
        },
        // Level 2: Bottom-Up Algorithms (wide spacing & deep vertical stagger so zero labels overlap)
        {
          id: 'op', level: 2, radius: 1.65,
          label: ['Op. Precedence', 'LEADING & TRAILING'],
          pos: [1.5, -6.0, -0.8], color: 0xd97706, hex: '#d97706', group: 'bu',
          desc: 'Shift-reduce parser for operator grammars using LEADING/TRAILING sets and precedence relations.',
          method: 'operator_precedence'
        },
        {
          id: 'lr0', level: 2, radius: 1.65,
          label: ['LR(0)', 'Canonical Item DFA'],
          pos: [9.5, -16.5, 0.8], color: 0xd97706, hex: '#d97706', group: 'bu',
          desc: 'Builds canonical LR(0) item sets and a DFA via CLOSURE and GOTO. Reduces without lookahead.',
          method: 'lr0'
        },
        {
          id: 'slr', level: 2, radius: 1.65,
          label: ['SLR(1)', 'LR(0) + FOLLOW'],
          pos: [17.5, -6.0, -0.8], color: 0xd97706, hex: '#d97706', group: 'bu',
          desc: 'Simple LR(1): uses the LR(0) DFA but restricts reduce actions to tokens in FOLLOW(A).',
          method: 'slr1'
        },
        {
          id: 'lalr', level: 2, radius: 1.65,
          label: ['LALR(1)', 'Merged LR(1) States'],
          pos: [25.5, -16.5, 0.8], color: 0xd97706, hex: '#d97706', group: 'bu',
          desc: 'Merges CLR(1) states sharing the same LR(0) core while unioning lookaheads.',
          method: 'lalr1'
        },
        {
          id: 'clr', level: 2, radius: 1.65,
          label: ['CLR(1)', 'Canonical LR(1)'],
          pos: [33.5, -6.0, -0.8], color: 0xd97706, hex: '#d97706', group: 'bu',
          desc: 'Full canonical LR(1) parser with exact per-item lookahead sets and maximum power.',
          method: 'clr1'
        }
      ],
      edges: [
        { from: 'parser',   to: 'topdown',  color: 0x06b6d4, level: 1 },
        { from: 'parser',   to: 'bottomup', color: 0xd97706, level: 1 },
        { from: 'topdown',  to: 'rd',       color: 0x06b6d4, level: 2 },
        { from: 'topdown',  to: 'll1',      color: 0x06b6d4, level: 2 },
        { from: 'bottomup', to: 'op',       color: 0xd97706, level: 2 },
        { from: 'bottomup', to: 'lr0',      color: 0xd97706, level: 2 },
        { from: 'bottomup', to: 'slr',      color: 0xd97706, level: 2 },
        { from: 'bottomup', to: 'lalr',     color: 0xd97706, level: 2 },
        { from: 'bottomup', to: 'clr',      color: 0xd97706, level: 2 }
      ]
    };
  }

  _buildHierarchyGraph() {
    const spec = this._graphSpec();

    // Subtle ambient point lights for glossy 3D look
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const pLight = new THREE.PointLight(0x00ffe7, 1.2, 120);
    pLight.position.set(-20, 20, 30);
    this.scene.add(pLight);
    const pLight2 = new THREE.PointLight(0xffaa00, 1.1, 120);
    pLight2.position.set(20, -10, 30);
    this.scene.add(pLight2);

    // Build Nodes
    spec.nodes.forEach((nd, idx) => {
      const geo = new THREE.SphereGeometry(nd.radius, 32, 32);
      const mat = new THREE.MeshStandardMaterial({
        color: nd.color,
        emissive: nd.color,
        emissiveIntensity: 0.72,
        roughness: 0.22,
        metalness: 0.18,
        transparent: true,
        opacity: 0
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...nd.pos);
      mesh.scale.set(0.01, 0.01, 0.01);

      // Outer glowing halo
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(nd.radius * 1.45, 24, 24),
        new THREE.MeshBasicMaterial({ color: nd.color, transparent: true, opacity: 0, side: THREE.BackSide })
      );
      mesh.add(halo);

      // Orbital ring
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(nd.radius * 1.65, 0.09, 10, 48),
        new THREE.MeshBasicMaterial({ color: nd.color, transparent: true, opacity: 0 })
      );
      ring.rotation.x = Math.PI / 2.6;
      mesh.add(ring);

      // Crisp pill label (theme-aware, ultra-clear 3D text)
      const light = isLightTheme();
      const labelY = nd.level === 0 ? nd.radius + 2.6 : nd.level === 1 ? nd.radius + 2.4 : -(nd.radius + 2.4);
      const sX = nd.level === 0 ? 15.0 : nd.level === 1 ? 13.6 : 11.4;
      const sY = nd.level === 0 ? 5.0 : nd.level === 1 ? 4.4 : 4.0;
      const fSize = nd.level === 0 ? 46 : nd.level === 1 ? 38 : 34;
      const pillBg = light ? '#ffffff' : '#1e293b';
      const pillTxt = light ? '#0f172a' : '#f8fafc';
      const pillBorder = light
        ? (nd.group === 'root' ? '#7c3aed' : nd.group === 'td' ? '#0284c7' : '#d97706')
        : nd.hex;
      const sprite = makePillSprite(nd.label, pillBorder, pillBg, pillTxt, fSize, sX, sY);
      sprite.position.set(0, labelY, 0.5);
      sprite.material.opacity = 0;
      mesh.add(sprite);

      // Thin connector line linking each label card directly to its sphere
      const connGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, nd.level === 2 ? -nd.radius : nd.radius, 0),
        new THREE.Vector3(0, labelY + (nd.level === 2 ? sY * 0.42 : -sY * 0.42), 0.3)
      ]);
      const connLine = new THREE.Line(connGeo, new THREE.LineBasicMaterial({ color: nd.color, transparent: true, opacity: 0.75 }));
      mesh.add(connLine);

      // Reveal start time by hierarchy level (0s -> 0.55s -> 1.15s)
      const appearAt = nd.level === 0 ? 0.05 : nd.level === 1 ? 0.55 + (idx - 1) * 0.15 : 1.15 + (idx - 3) * 0.14;

      mesh.userData = {
        ...nd,
        origPos: [...nd.pos],
        halo,
        ring,
        sprite,
        labelY,
        sX,
        sY,
        appearAt,
        idx
      };

      this._graphGroup.add(mesh);
      this._nodes.push(mesh);
      this._nodeMap[nd.id] = mesh;
    });

    // Build Hierarchical Curved Edges + Traveling Energy Pulses
    spec.edges.forEach((ed, idx) => {
      const a = this._nodeMap[ed.from];
      const b = this._nodeMap[ed.to];
      if (!a || !b) return;

      const p0 = new THREE.Vector3(...a.userData.origPos);
      const p3 = new THREE.Vector3(...b.userData.origPos);
      const midY = (p0.y + p3.y) / 2;
      const curve = new THREE.CubicBezierCurve3(
        p0,
        new THREE.Vector3(p0.x, midY, (p0.z + p3.z) / 2),
        new THREE.Vector3(p3.x, midY, (p0.z + p3.z) / 2),
        p3
      );
      const geo = new THREE.TubeGeometry(curve, 32, 0.14, 8, false);
      const mat = new THREE.MeshBasicMaterial({ color: ed.color, transparent: true, opacity: 0 });
      const line = new THREE.Mesh(geo, mat);
      this._graphGroup.add(line);

      // Glowing energy orb traveling down from parent -> child
      const pulse = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 12, 12),
        new THREE.MeshBasicMaterial({ color: ed.color, transparent: true, opacity: 0 })
      );
      this._graphGroup.add(pulse);

      const appearAt = ed.level === 1 ? 0.35 + idx * 0.12 : 0.95 + (idx - 2) * 0.12;
      this._edges.push({ line, mat, curve, pulse, appearAt, phase: idx * 0.19, color: ed.color });
    });
  }

  _bindEvents() {
    const el = this.renderer.domElement;
    el.addEventListener('mousedown', e => {
      this._isDragging = true;
      this._dragMoved = false;
      this._lastMouse = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('mouseup', () => { this._isDragging = false; });
    el.addEventListener('mousemove', e => {
      const dx = e.clientX - this._lastMouse.x;
      const dy = e.clientY - this._lastMouse.y;
      if (this._isDragging) {
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) this._dragMoved = true;
        this._targetRotY += dx * 0.008;
        this._targetRotX = Math.max(-0.55, Math.min(0.65, this._targetRotX + dy * 0.006));
        this._lastMouse = { x: e.clientX, y: e.clientY };
      }
      const rect = el.getBoundingClientRect();
      this._mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this._mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this._checkHover();
    });
    el.addEventListener('click', () => {
      if (this._dragMoved) return;
      this._raycaster.setFromCamera(this._mouse, this.camera);
      const hits = this._raycaster.intersectObjects(this._nodes);
      if (hits.length) this._selectNode(hits[0].object);
    });
  }

  _checkHover() {
    this._raycaster.setFromCamera(this._mouse, this.camera);
    const hits = this._raycaster.intersectObjects(this._nodes);
    if (hits.length) {
      const node = hits[0].object;
      if (this._hovered !== node) {
        this._hovered = node;
        this.renderer.domElement.style.cursor = 'pointer';
      }
    } else {
      this._hovered = null;
      this.renderer.domElement.style.cursor = this._isDragging ? 'grabbing' : 'grab';
    }
  }

  _selectNode(node) {
    const nd = node.userData;
    this._targetZoom = 40;
    this._lookTarget.set(nd.origPos[0] * 0.35, nd.origPos[1] * 0.35, 0);

    const card = document.getElementById('inspectorCard');
    if (!card) return;
    const title = Array.isArray(nd.label) ? nd.label[0] : nd.label;
    document.getElementById('inspectorTitle').textContent = title;
    const badgeHtml = nd.group === 'root'
      ? '<div class="inspector-badge root-badge">◈ Syntax Analysis Core</div>'
      : `<div class="inspector-badge ${nd.group === 'td' ? 'td-badge' : 'bu-badge'}">${nd.group === 'td' ? '▲ Top-Down Family' : '▼ Bottom-Up Family'}</div>`;
    document.getElementById('inspectorBody').innerHTML = `<p>${nd.desc}</p>${badgeHtml}`;

    const useBtn = document.getElementById('inspectorUse');
    if (nd.method) {
      useBtn.style.display = 'block';
      useBtn.textContent = `Launch with ${title} →`;
      useBtn.onclick = () => {
        card.style.display = 'none';
        if (window.openWorkspace) window.openWorkspace({ m: nd.method });
      };
    } else {
      useBtn.style.display = 'block';
      useBtn.textContent = 'Launch Parser Workspace →';
      useBtn.onclick = () => {
        card.style.display = 'none';
        if (window.openWorkspace) window.openWorkspace();
      };
    }
    card.style.display = 'block';
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = reduced ? 0 : this.clock.getElapsedTime();

    // Gentle auto-sway when not dragging so labels always stay readable front-facing
    if (!this._isDragging) {
      this._targetRotY = Math.sin(t * 0.35) * 0.14;
    }

    this._rotY += (this._targetRotY - this._rotY) * 0.08;
    this._rotX += (this._targetRotX - this._rotX) * 0.08;
    this._zoom += (this._targetZoom - this._zoom) * 0.08;
    this._currentLook.lerp(this._lookTarget, 0.08);

    this._graphGroup.rotation.y = this._rotY;
    this._graphGroup.rotation.x = this._rotX;
    this.camera.position.set(this._currentLook.x, this._currentLook.y + 1, this._zoom);
    this.camera.lookAt(this._currentLook);

    // Animate hierarchical reveal & hover glow for nodes
    this._nodes.forEach((mesh) => {
      const nd = mesh.userData;
      const p = Math.max(0, Math.min(1, (t - nd.appearAt) / 0.45));
      // Smooth elastic ease-out
      const ease = p >= 1 ? 1 : 1 - Math.pow(1 - p, 3);
      const isHov = this._hovered === mesh;
      const s = Math.max(0.01, ease * (isHov ? 1.18 : 1.0));
      mesh.scale.set(s, s, s);
      mesh.material.opacity = ease * 0.95;
      nd.halo.material.opacity = ease * (isHov ? 0.36 : 0.14 + Math.sin(t * 2 + nd.idx) * 0.04);
      nd.ring.material.opacity = ease * (isHov ? 0.85 : 0.48);
      nd.ring.rotation.z = t * (0.45 + nd.idx * 0.06);
      nd.sprite.material.opacity = ease;

      // Subtle floating motion
      mesh.position.y = nd.origPos[1] + Math.sin(t * 1.1 + nd.idx * 0.9) * 0.35;
    });

    // Animate edges and flowing energy packets from PARSER -> Types -> Algorithms
    this._edges.forEach((ed) => {
      const p = Math.max(0, Math.min(1, (t - ed.appearAt) / 0.45));
      ed.mat.opacity = p * 0.72;
      if (p >= 1) {
        const u = ((t * 0.42 + ed.phase) % 1);
        const pt = ed.curve.getPoint(u);
        ed.pulse.position.copy(pt);
        ed.pulse.material.opacity = Math.sin(u * Math.PI) * 0.95;
      } else {
        ed.pulse.material.opacity = 0;
      }
    });

    this.renderer.render(this.scene, this.camera);
  }

  _render2DFallback() {
    this.container.innerHTML = `
      <div class="hero-2d-tree">
        <div class="h2d-root">PARSER (Syntax Analysis)</div>
        <div class="h2d-branches">
          <div class="h2d-branch td">
            <div class="h2d-type">▲ TOP-DOWN</div>
            <div class="h2d-leaves">
              <span>Recursive Descent</span>
              <span>LL(1)</span>
            </div>
          </div>
          <div class="h2d-branch bu">
            <div class="h2d-type">▼ BOTTOM-UP</div>
            <div class="h2d-leaves">
              <span>Operator Prec.</span>
              <span>LR(0)</span>
              <span>SLR(1)</span>
            </div>
          </div>
        </div>
      </div>`;
  }

  setTheme(theme) {
    const light = theme === 'light';
    this._nodes.forEach(mesh => {
      const nd = mesh.userData;
      const col = light
        ? (nd.group === 'root' ? 0x6d28d9 : nd.group === 'td' ? 0x0284c7 : 0xc2410c)
        : nd.color;
      const hex = light
        ? (nd.group === 'root' ? '#6d28d9' : nd.group === 'td' ? '#0284c7' : '#c2410c')
        : nd.hex;
      mesh.material.color.setHex(col);
      mesh.material.emissive.setHex(col);
      mesh.material.emissiveIntensity = light ? 0.2 : 0.45;
      nd.halo.material.color.setHex(col);
      nd.ring.material.color.setHex(col);

      // Rebuild crisp pill sprite for new theme (high contrast & font size)
      const oldOp = nd.sprite.material.opacity;
      mesh.remove(nd.sprite);
      const pillBg = light ? 'rgba(255, 255, 255, 0.96)' : 'rgba(6, 14, 28, 0.94)';
      const pillTxt = light ? '#0f172a' : '#ffffff';
      const fSize = nd.level === 0 ? 42 : nd.level === 1 ? 36 : 32;
      const newSprite = makePillSprite(nd.label, hex, pillBg, pillTxt, fSize, nd.sX, nd.sY);
      newSprite.position.set(0, nd.labelY, 0.5);
      newSprite.material.opacity = oldOp;
      mesh.add(newSprite);
      nd.sprite = newSprite;
    });
    this._edges.forEach(ed => {
      const isTD = ed.color === 0x00ffe7 || ed.color === 0x00d4ff;
      const col = light ? (isTD ? 0x0284c7 : 0xc2410c) : ed.color;
      ed.mat.color.setHex(col);
      ed.pulse.material.color.setHex(col);
    });
  }

  _onResize() {
    if (!this.container || !this.renderer) return;
    const W = this.container.clientWidth || 780;
    const H = this.container.clientHeight || 460;
    this.camera.aspect = W / H;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(W, H);
    this._fitCamera();
  }
}

/* ─────────────────────────────────────────────────────────────────────
   SECTION 3 · STACK VISUALIZER (actual grammar data, DOM-based)
   Shows BOTH current stack AND popped elements clearly labeled "POP ↑"
   plus "PUSH ↓" badges on newly pushed elements!
   ───────────────────────────────────────────────────────────────────── */
class StackVisualizer {
  constructor(stageId, inputId, actionId) {
    this.stage     = document.getElementById(stageId);
    this.inputRow  = document.getElementById(inputId);
    this.actionEl  = document.getElementById(actionId);
    this.opsRow    = document.getElementById('saOpsRow');
    this.stepBadge = document.getElementById('saStepBadge');
  }

  /**
   * Parse raw stack string from any of the 5 parsers into structured items.
   * Examples:
   *  - LR:  "$ E + T [I0 I1 I6 I9]" -> [{label:'$', state:'I0'}, {label:'E', state:'I1'}, ...]
   *  - LL1: "$ E' T' id"            -> [{label:'$'}, {label:"E'"}, {label:"T'"}, {label:'id'}]
   *  - RD:  "parse_E() -> parse_T()" -> [{label:'parse_E()'}, {label:'parse_T()'}]
   */
  _parseStack(stackStr) {
    if (!stackStr || !stackStr.trim()) return [];
    const trimmed = stackStr.trim();

    // Case 1: Recursive Descent call stack ("parse_E() -> parse_T()")
    if (trimmed.includes('->') && trimmed.includes('(')) {
      return trimmed.split(/\s*->\s*/).filter(Boolean).map(fn => ({
        label: fn, state: null, kind: 'nt', key: fn
      }));
    }

    // Case 2: LR stack with bracketed state list: "$ E + [I0 I1 I6]"
    const bracketMatch = trimmed.match(/^(.*?)\s*\[([^\]]+)\]\s*$/);
    if (bracketMatch) {
      const syms = bracketMatch[1].trim().split(/\s+/).filter(Boolean);
      const states = bracketMatch[2].trim().split(/\s+/).filter(Boolean);
      const len = Math.max(syms.length, states.length);
      const items = [];
      for (let i = 0; i < len; i++) {
        const sym = syms[i] || '';
        const st  = states[i] || '';
        items.push({
          label: sym || st,
          state: sym ? st : null,
          kind: this._classify(sym || st, !sym && !!st),
          key: `${sym}|${st}`
        });
      }
      return items;
    }

    // Case 3: Space-separated symbols (LL(1), Operator Precedence)
    return trimmed.split(/\s+/).filter(Boolean).map(tok => ({
      label: tok,
      state: null,
      kind: this._classify(tok, false),
      key: tok
    }));
  }

  _classify(tok, isState) {
    if (isState) return 'state';
    if (tok === '$') return 'dollar';
    if (/^[A-Z]/.test(tok)) return 'nt';
    return 'term';
  }

  /**
   * Update visual stack from the full trace array and current index.
   * Compares steps[idx-1] -> steps[idx] so POPPED elements stay visible
   * at the top of the stack with a clear "POP ↑" label!
   */
  update(stepsOrStep, idx = 0) {
    if (!this.stage) return;

    let step = null;
    let prevStep = null;
    let total = 1;

    if (Array.isArray(stepsOrStep)) {
      total = stepsOrStep.length;
      step = stepsOrStep[idx] || null;
      prevStep = idx > 0 ? stepsOrStep[idx - 1] : null;
    } else {
      step = stepsOrStep;
    }
    if (!step) return;

    const actionStr = step.action || '—';
    const actLower = actionStr.toLowerCase();
    const isAcceptStep = actLower.includes('accept');
    const isShiftStep  = actLower.includes('shift');
    const mem = step.memory_view || null;

    let currItems = [];
    let poppedItems = [];
    let pushedStartIdx = 0;

    if (mem && Array.isArray(mem.frames)) {
      currItems = mem.frames.map(f => ({
        label: f.symbol || '',
        state: f.state_or_meta || null,
        kind: this._classify(f.symbol || '', false),
        key: `${f.symbol || ''}|${f.state_or_meta || ''}`,
        status: f.status || 'active'
      }));
      poppedItems = (mem.popped_this_step || []).map(f => ({
        label: f.symbol || '',
        state: f.state_or_meta || null,
        kind: this._classify(f.symbol || '', false)
      }));
      const firstPushed = currItems.findIndex(x => x.status === 'pushed');
      pushedStartIdx = (firstPushed >= 0 && !isAcceptStep) ? firstPushed : currItems.length;
    } else {
      currItems = this._parseStack(step.stack || '');
      const prevItems = prevStep ? this._parseStack(prevStep.stack || '') : [];
      let common = 0;
      if (prevStep) {
        while (common < prevItems.length && common < currItems.length && prevItems[common].key === currItems[common].key) {
          common++;
        }
      }
      const allowsPop = !isAcceptStep && !isShiftStep && idx > 0 && (
        actLower.includes('reduce') || actLower.includes('match') ||
        actLower.includes('expand') || actLower.includes('backtrack') ||
        actLower.includes('pop')
      );
      poppedItems = (prevStep && allowsPop) ? prevItems.slice(common) : [];
      pushedStartIdx = (prevStep && !isAcceptStep) ? common : currItems.length;
    }

    // Only show "(Popped Shown)" hint when poppedItems exist
    const poppedHint = document.getElementById('stackPoppedHint');
    if (poppedHint) poppedHint.style.display = poppedItems.length > 0 ? 'inline' : 'none';

    this._renderStack(currItems, poppedItems, pushedStartIdx, idx === 0);

    // Render remaining input tokens
    const inputToks = (step.input || '').trim().split(/\s+/).filter(Boolean);
    this._renderInput(inputToks);

    // Update step badge & action text
    if (this.stepBadge) {
      this.stepBadge.textContent = `STEP ${idx + 1} OF ${Math.max(total, 1)} · ACTION`;
    }
    if (this.actionEl) {
      this.actionEl.textContent = actionStr;
      const isShift  = actLower.includes('shift') || actLower.includes('match');
      const isReduce = actLower.includes('reduce') || actLower.includes('output') || actLower.includes('expand') || actLower.includes('backtrack');
      const isAccept = actLower.includes('accept');
      const isError  = actLower.includes('error') || actLower.includes('fail');
      this.actionEl.className = 'sa-text ' + (
        isError ? 'act-error' : isAccept ? 'act-accept' : isShift ? 'act-shift' : isReduce ? 'act-reduce' : ''
      );
    }

    // Show stack_note or POP / PUSH delta pills under Action
    if (this.opsRow) {
      let opsHtml = '';
      if (poppedItems.length > 0) {
        const popLabels = poppedItems.map(x => x.state ? `${x.label} (${x.state})` : x.label).join(', ');
        opsHtml += `<span class="op-pill op-pop">↑ POPPED: ${this._esc(popLabels)}</span>`;
      }
      if (mem && mem.stack_note) {
        opsHtml += `<div class="stack-note-line">${this._esc(mem.stack_note)}</div>`;
      } else if (!opsHtml && !isAcceptStep) {
        opsHtml = idx === 0
          ? `<span class="op-pill op-init">Initial Stack State</span>`
          : `<span class="op-pill op-init">No Stack Change</span>`;
      }
      this.opsRow.innerHTML = opsHtml;
    }
  }

  _renderStack(currItems, poppedItems, pushedStartIdx, isInitial) {
    this.stage.innerHTML = '';

    // Because .stack-viz-stage uses flex-direction: column-reverse,
    // appending in order [bottom ... top ... popped] puts:
    //   - POPPED items right at the TOP visually (lifting out of the stack!)
    //   - CURRENT TOP right underneath them
    //   - BOTTOM ($) at the very bottom!
    const maxCurrent = 9;
    const hiddenCount = Math.max(0, currItems.length - maxCurrent);
    const visibleCurr = currItems.slice(hiddenCount);

    if (hiddenCount > 0) {
      const ell = document.createElement('div');
      ell.className = 'stack-ellipsis';
      ell.textContent = `▼ +${hiddenCount} deeper on stack`;
      this.stage.appendChild(ell);
    }

    visibleCurr.forEach((item, vi) => {
      const realIdx = hiddenCount + vi;
      const isTop = realIdx === currItems.length - 1;
      const isPushed = !isInitial && realIdx >= pushedStartIdx;

      const cube = document.createElement('div');
      cube.className = `stack-cube stack-cube-${item.kind}`;
      if (isTop) cube.classList.add('stack-cube-top');
      if (isPushed) cube.classList.add('stack-cube-pushed');

      const stateTag = item.state ? `<span class="cube-state-pill">${this._esc(item.state)}</span>` : '';
      let badgeHtml = '';
      if (isPushed) {
        badgeHtml = `<span class="cube-op-tag tag-push">PUSH ↓</span>`;
      } else if (isTop) {
        badgeHtml = `<span class="cube-op-tag tag-top">TOP</span>`;
      }

      cube.innerHTML = `<span class="cube-left"><span class="cube-sym">${this._esc(item.label)}</span>${stateTag}</span>${badgeHtml}`;
      this.stage.appendChild(cube);
    });

    // Render POPPED items clearly inside the stack column above the current top!
    if (poppedItems.length > 0) {
      const divider = document.createElement('div');
      divider.className = 'stack-pop-divider';
      divider.textContent = '▲ POPPED FROM STACK ▲';
      this.stage.appendChild(divider);

      poppedItems.forEach((item) => {
        const cube = document.createElement('div');
        cube.className = 'stack-cube stack-cube-popped';
        const stateTag = item.state ? `<span class="cube-state-pill pop-state">${this._esc(item.state)}</span>` : '';
        cube.innerHTML = `<span class="cube-left"><span class="cube-sym">${this._esc(item.label)}</span>${stateTag}</span><span class="cube-op-tag tag-pop">POP ↑</span>`;
        this.stage.appendChild(cube);
      });
    }
  }

  _renderInput(tokens) {
    if (!this.inputRow) return;
    this.inputRow.innerHTML = '';
    if (!tokens.length) {
      this.inputRow.innerHTML = '<div class="input-empty">Input consumed</div>';
      return;
    }
    const wrap = document.createElement('div');
    wrap.className = 'lookahead-stack';
    const caption = document.createElement('div');
    caption.className = 'lookahead-caption';
    caption.textContent = 'Next token';
    const chip = document.createElement('div');
    chip.className = 'input-chip lookahead';
    chip.textContent = tokens[0];
    wrap.appendChild(caption);
    wrap.appendChild(chip);
    this.inputRow.appendChild(wrap);
  }

  _esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  reset() {
    if (this.stage) this.stage.innerHTML = '';
    if (this.inputRow) this.inputRow.innerHTML = '';
    if (this.actionEl) { this.actionEl.textContent = '—'; this.actionEl.className = 'sa-text'; }
    if (this.opsRow) this.opsRow.innerHTML = '';
  }
}

/* ─────────────────────────────────────────────────────────────────────
   SECTION 4 · PARSE TREE VISUALIZER (3D animated node-by-node build)
   Fixed renderer lifecycle, proper centering/auto-zoom, clean timeline
   ───────────────────────────────────────────────────────────────────── */
class ParseTreeVisualizer {
  constructor(containerId) {
    this.containerId = containerId;
    this._renderer   = null;
    this._animId     = null;
    this._treeData   = null;
    this._startTime  = 0;
    this._activeNodeId = null;
    this._is2d = false;
  }

  render(treeData, is2d = false) {
    this._treeData = treeData;
    this._is2d = is2d;
    if (is2d) {
      this._render2D(treeData);
      return;
    }

    this.destroy();
    const container = document.getElementById(this.containerId);
    if (!container) return;
    container.innerHTML = '';

    if (!treeData || !treeData.label) {
      container.innerHTML = '<div class="viz-empty">No parse tree available (input may have been rejected).</div>';
      return;
    }

    if (typeof THREE === 'undefined') {
      this._render2D(treeData);
      return;
    }

    const W = container.clientWidth || 720;
    const H = container.clientHeight || 480;

    try {
      this._renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (e) {
      this._render2D(treeData);
      return;
    }

    const light = isLightTheme();
    this._renderer.setSize(W, H);
    this._renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this._renderer.setClearColor(light ? 0xf1f5f9 : 0x0b1120, 1);
    container.appendChild(this._renderer.domElement);

    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, light ? 0.92 : 0.85));
    const dirLight = new THREE.DirectionalLight(light ? 0x0284c7 : 0x00ffe7, 0.9);
    dirLight.position.set(10, 20, 25);
    scene.add(dirLight);

    // 1. Compute leaf-count subtree layout (never overlaps, perfectly centered)
    const countLeaves = (n) => {
      if (!n.children || !n.children.length) return 1;
      return n.children.reduce((acc, c) => acc + countLeaves(c), 0);
    };

    const rawNodes = [];
    const rawEdges = [];
    const xSpacing = 4.6;
    const ySpacing = 5.2;

    const layout = (node, depth, leftX, parentIdx) => {
      const leaves = countLeaves(node);
      const myX = leftX + (leaves * xSpacing) / 2;
      const idx = rawNodes.length;
      const isLeaf = !node.children || !node.children.length;
      const isEps  = node.label === 'ε' || node.label === 'e';
      rawNodes.push({
        id: node.id,
        label: node.label,
        depth,
        x: myX,
        y: -depth * ySpacing,
        isLeaf,
        isEps
      });
      if (parentIdx !== null) rawEdges.push([parentIdx, idx]);

      let cursor = leftX;
      if (node.children) {
        node.children.forEach(c => {
          const cLeaves = countLeaves(c);
          layout(c, depth + 1, cursor, idx);
          cursor += cLeaves * xSpacing;
        });
      }
    };
    layout(treeData, 0, 0, null);

    // Center the entire tree around (0, 0, 0)
    const xs = rawNodes.map(n => n.x);
    const ys = rawNodes.map(n => n.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    rawNodes.forEach(n => { n.x -= midX; n.y -= midY; });

    // Compute BFS reveal order so tree visibly grows level-by-level from root down
    const bfsOrder = [];
    const childrenMap = {};
    rawEdges.forEach(([p, c]) => {
      if (!childrenMap[p]) childrenMap[p] = [];
      childrenMap[p].push(c);
    });
    const queue = [0];
    while (queue.length) {
      const cur = queue.shift();
      bfsOrder.push(cur);
      (childrenMap[cur] || []).forEach(ch => queue.push(ch));
    }
    const revealRank = {};
    bfsOrder.forEach((nodeIdx, rank) => { revealRank[nodeIdx] = rank; });

    // Auto-fit camera distance based on tree bounding box (with generous padding for leaf & root labels)
    const treeW = Math.max(14, maxX - minX + 12);
    const treeH = Math.max(12, maxY - minY + 14);
    const aspect = W / H;
    const fovRad = (48 * Math.PI) / 180;
    const distH = (treeH / 2) / Math.tan(fovRad / 2);
    const distW = (treeW / 2) / (Math.tan(fovRad / 2) * aspect);
    let camDist = Math.max(distH, distW, 20) * 1.28;

    const camera = new THREE.PerspectiveCamera(48, aspect, 0.1, 1000);
    camera.position.set(0, 0, camDist);

    const treeGroup = new THREE.Group();
    scene.add(treeGroup);

    // 2. Build 3D Node Meshes + High-Contrast Label Badges (theme-aware!)
    const nodeObjs = rawNodes.map((nd, idx) => {
      const colNum = light
        ? (nd.isEps ? 0x6d28d9 : nd.isLeaf ? 0xc2410c : 0x0284c7)
        : (nd.isEps ? 0xbf00ff : nd.isLeaf ? 0xffaa00 : 0x00ffe7);
      const colHex = light
        ? (nd.isEps ? '#6d28d9' : nd.isLeaf ? '#c2410c' : '#0284c7')
        : (nd.isEps ? '#d580ff' : nd.isLeaf ? '#ffbb33' : '#00ffe7');
      const badgeBg  = light ? '#ffffff' : '#061224';
      const badgeTxt = light ? '#0f172a' : '#ffffff';

      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 24, 24),
        new THREE.MeshStandardMaterial({
          color: colNum, emissive: colNum, emissiveIntensity: light ? 0.2 : 0.45,
          transparent: true, opacity: 0
        })
      );
      mesh.position.set(nd.x, nd.y, 0);
      mesh.scale.set(0.01, 0.01, 0.01);

      // Pulse ring when newly created
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.15, 1.45, 24),
        new THREE.MeshBasicMaterial({ color: colNum, side: THREE.DoubleSide, transparent: true, opacity: 0 })
      );
      mesh.add(ring);

      const sprite = makeCircleBadgeSprite(nd.label, colHex, badgeBg, badgeTxt, 2.15);
      sprite.position.set(nd.x, nd.y + 1.18, 0.9);
      sprite.material.opacity = 0;

      treeGroup.add(mesh);
      treeGroup.add(sprite);

      return { mesh, ring, sprite, id: nd.id, label: nd.label, colNum, baseEmissive: light ? 0.2 : 0.45, rank: revealRank[idx] ?? idx };
    });

    // 3. Build Edges
    const edgeObjs = rawEdges.map(([pIdx, cIdx]) => {
      const a = rawNodes[pIdx], b = rawNodes[cIdx];
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(a.x, a.y, 0),
        new THREE.Vector3(b.x, b.y, 0)
      ]);
      const mat = new THREE.LineBasicMaterial({ color: light ? 0x0369a1 : 0x5ae6ff, transparent: true, opacity: 0 });
      const line = new THREE.Line(geo, mat);
      treeGroup.add(line);
      return { line, mat, rank: revealRank[cIdx] ?? cIdx };
    });

    // 4. Drag / Zoom Controls
    let rotY = 0, rotX = 0, isDrag = false, lastMouse = { x: 0, y: 0 };
    const el = this._renderer.domElement;
    el.style.cursor = 'grab';
    el.addEventListener('mousedown', e => { isDrag = true; el.style.cursor = 'grabbing'; lastMouse = { x: e.clientX, y: e.clientY }; });
    window.addEventListener('mouseup', () => { isDrag = false; el.style.cursor = 'grab'; });
    el.addEventListener('mousemove', e => {
      if (!isDrag) return;
      rotY += (e.clientX - lastMouse.x) * 0.009;
      rotX = Math.max(-0.8, Math.min(0.8, rotX + (e.clientY - lastMouse.y) * 0.009));
      lastMouse = { x: e.clientX, y: e.clientY };
    });
    el.addEventListener('wheel', e => {
      camDist = Math.max(10, Math.min(180, camDist + e.deltaY * 0.04));
      e.preventDefault();
    }, { passive: false });

    // 5. Single-loop deterministic construction animation (speed-controlled!)
    const stepDelay = Math.min(0.32, Math.max(0.14, 3.6 / Math.max(rawNodes.length, 1)));
    const statusEl = document.getElementById('treeBuildStatus');
    this._simTime = 0;
    let lastNow = performance.now();

    const animate = (now) => {
      this._animId = requestAnimationFrame(animate);
      const dt = Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;
      this._simTime += dt * getAnimSpeed();
      const elapsed = this._simTime;

      if (!isDrag) rotY = Math.sin(elapsed * 0.35) * 0.25;
      treeGroup.rotation.y = rotY;
      treeGroup.rotation.x = rotX;
      camera.position.set(0, 0, camDist);
      camera.lookAt(0, 0, 0);

      let builtCount = 0;
      nodeObjs.forEach(item => {
        const startT = item.rank * stepDelay;
        const p = Math.max(0, Math.min(1, (elapsed - startT) / 0.32));
        if (p > 0) builtCount++;
        const ease = p >= 1 ? 1 : 1 - Math.pow(1 - p, 3);
        const isActive = this._activeNodeId !== null && this._activeNodeId !== undefined && item.id === this._activeNodeId;
        const activeBoost = isActive ? (1.28 + 0.08 * Math.sin(elapsed * 6)) : 1;
        const s = Math.max(0.01, ease * activeBoost);
        item.mesh.scale.set(s, s, s);
        item.mesh.material.opacity = ease * 0.95;
        item.mesh.material.emissiveIntensity = isActive ? 1.15 : item.baseEmissive;
        item.sprite.material.opacity = ease;

        // Expanding ring flash right when node spawns, or continuous golden/pink highlight when active
        if (isActive && p >= 1) {
          const rs = 1.25 + 0.3 * Math.sin(elapsed * 5);
          item.ring.scale.set(rs, rs, 1);
          item.ring.material.color.setHex(0xff2e93);
          item.ring.material.opacity = 0.92;
        } else if (p > 0 && p < 1) {
          const rs = 1 + p * 1.4;
          item.ring.scale.set(rs, rs, 1);
          item.ring.material.color.setHex(item.colNum);
          item.ring.material.opacity = (1 - p) * 0.9;
        } else {
          item.ring.material.opacity = 0;
        }
      });

      edgeObjs.forEach(ed => {
        const startT = ed.rank * stepDelay;
        const p = Math.max(0, Math.min(1, (elapsed - startT) / 0.28));
        ed.mat.opacity = p * (light ? 0.8 : 0.65);
      });

      if (statusEl) {
        if (builtCount < nodeObjs.length) {
          statusEl.textContent = `🔨 Building Parse Tree (${getAnimSpeed()}×): ${builtCount} / ${nodeObjs.length} nodes…`;
        } else {
          statusEl.textContent = `✓ Parse Tree Complete (${nodeObjs.length} nodes) · Drag to rotate · Scroll to zoom`;
        }
      }

      this._renderer.render(scene, camera);
    };
    this._animId = requestAnimationFrame(animate);
  }

  replay() {
    this._simTime = 0;
  }

  setActiveStep(nodeId) {
    this._activeNodeId = nodeId ?? null;
    if (this._is2d && this._treeData) {
      this._render2D(this._treeData);
    }
  }

  _buildSVGMarkup(treeData) {
    const countLeaves = (n) => (!n.children || !n.children.length) ? 1 : n.children.reduce((a, c) => a + countLeaves(c), 0);
    const nodes = [];
    const edges = [];
    const xGap = 72, yGap = 78;
    const layout = (node, depth, leftX, pIdx) => {
      const leaves = countLeaves(node);
      const x = leftX + (leaves * xGap) / 2;
      const y = 44 + depth * yGap;
      const idx = nodes.length;
      const isLeaf = !node.children || !node.children.length;
      const isEps = node.label === 'ε' || node.label === 'e';
      nodes.push({ id: node.id, label: node.label, x, y, isLeaf, isEps });
      if (pIdx !== null) edges.push([pIdx, idx]);
      let cur = leftX;
      if (node.children) {
        node.children.forEach(c => {
          const cl = countLeaves(c);
          layout(c, depth + 1, cur, idx);
          cur += cl * xGap;
        });
      }
    };
    layout(treeData, 0, 20, null);
    const maxX = Math.max(...nodes.map(n => n.x)) + 60;
    const maxY = Math.max(...nodes.map(n => n.y)) + 60;
    const light = document.documentElement.dataset.theme === 'light';
    const edgeStroke = light ? '#0284c7' : '#38bdf8';

    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${maxX} ${maxY}" width="100%" height="100%" class="tree2d-svg">`;
    svg += `<g class="tree2d-viewport">`;
    edges.forEach(([p, c]) => {
      const a = nodes[p], b = nodes[c];
      svg += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${edgeStroke}" stroke-width="2" stroke-opacity="0.65"/>`;
    });
    nodes.forEach(nd => {
      const isActive = this._activeNodeId !== null && this._activeNodeId !== undefined && nd.id === this._activeNodeId;
      const fill = nd.isEps ? (light ? '#f3e8ff' : '#3b0764') : nd.isLeaf ? (light ? '#ffedd5' : '#451a03') : (light ? '#e0f2fe' : '#082f49');
      const stroke = isActive ? '#ff2e93' : (nd.isEps ? '#a855f7' : nd.isLeaf ? '#f59e0b' : '#00d4ff');
      const txtCol = light ? '#0f172a' : '#f8fafc';
      const sw = isActive ? 3.5 : 2;
      if (isActive) {
        svg += `<circle cx="${nd.x}" cy="${nd.y}" r="27" fill="none" stroke="#ff2e93" stroke-width="2" stroke-dasharray="4 3"/>`;
      }
      svg += `<circle cx="${nd.x}" cy="${nd.y}" r="21" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
      const esc = String(nd.label).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      svg += `<text x="${nd.x}" y="${nd.y + 5}" text-anchor="middle" font-family="Fira Code, monospace" font-size="13" font-weight="700" fill="${txtCol}">${esc}</text>`;
    });
    svg += `</g></svg>`;
    return svg;
  }

  exportSVG() {
    if (!this._treeData) return;
    const svg = this._buildSVGMarkup(this._treeData);
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'parse_tree.svg';
    a.click();
  }

  exportDOT() {
    if (!this._treeData) return;
    let lines = ['digraph ParseTree {', '  node [shape=circle, fontname="Fira Code"];'];
    let counter = 0;
    const walk = (node, pName) => {
      const id = `n${counter++}`;
      const lbl = String(node.label).replace(/"/g, '\\"');
      lines.push(`  ${id} [label="${lbl}"];`);
      if (pName) lines.push(`  ${pName} -> ${id};`);
      if (node.children) node.children.forEach(c => walk(c, id));
    };
    walk(this._treeData, null);
    lines.push('}');
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'parse_tree.dot';
    a.click();
  }

  _render2D(treeData) {
    const el = document.getElementById('treeViz2d');
    if (!el || !treeData) return;
    el.innerHTML = `
      <div class="svg-zoom-bar">
        <button class="vtgl-btn" id="svgZoomIn" title="Zoom in">＋</button>
        <button class="vtgl-btn" id="svgZoomOut" title="Zoom out">－</button>
        <button class="vtgl-btn" id="svgZoomReset" title="Reset view">Reset</button>
        <span class="svg-zoom-hint">Drag to pan · Scroll to zoom</span>
      </div>
      <div class="tree2d-svg-stage" id="tree2dSvgStage">${this._buildSVGMarkup(treeData)}</div>
    `;
    const stage = document.getElementById('tree2dSvgStage');
    const vp = stage?.querySelector('.tree2d-viewport');
    let scale = 1, tx = 0, ty = 0, dragging = false, sx = 0, sy = 0;
    const apply = () => { if (vp) vp.setAttribute('transform', `translate(${tx},${ty}) scale(${scale})`); };
    document.getElementById('svgZoomIn')?.addEventListener('click', () => { scale = Math.min(3, scale * 1.2); apply(); });
    document.getElementById('svgZoomOut')?.addEventListener('click', () => { scale = Math.max(0.35, scale / 1.2); apply(); });
    document.getElementById('svgZoomReset')?.addEventListener('click', () => { scale = 1; tx = 0; ty = 0; apply(); });
    if (stage) {
      stage.addEventListener('mousedown', e => { dragging = true; sx = e.clientX - tx; sy = e.clientY - ty; });
      window.addEventListener('mouseup', () => { dragging = false; });
      stage.addEventListener('mousemove', e => { if (!dragging) return; tx = e.clientX - sx; ty = e.clientY - sy; apply(); });
      stage.addEventListener('wheel', e => {
        e.preventDefault();
        scale = Math.max(0.35, Math.min(3, scale * (e.deltaY < 0 ? 1.1 : 0.9)));
        apply();
      }, { passive: false });
    }
  }

  destroy() {
    if (this._animId) { cancelAnimationFrame(this._animId); this._animId = null; }
    if (this._renderer) { this._renderer.dispose(); this._renderer = null; }
  }
}

/* ─────────────────────────────────────────────────────────────────────
   SECTION 5 · LR DFA VISUALIZER (3D animated state-by-state build)
   Auto-fits camera, draws transition arrows + symbols, clickable states
   ───────────────────────────────────────────────────────────────────── */
class LRDfaVisualizer {
  constructor(containerId, onSelectState = null) {
    this.containerId = containerId;
    this.onSelectState = onSelectState;
    this._renderer   = null;
    this._animId     = null;
    this._dfaData    = null;
    this._startTime  = 0;
    this._activeStateId = null;
    this._selectedStateId = null;
    this._activeEdge = null;
    this._is2d = false;
  }

  render(dfaData, is2d = false) {
    this._dfaData = dfaData;
    this._is2d = is2d;
    this._selectedStateId = null;
    if (is2d) {
      this._render2D(dfaData);
      return;
    }

    this.destroy();
    const container = document.getElementById(this.containerId);
    if (!container) return;
    container.innerHTML = '';

    if (!dfaData || !dfaData.states || !dfaData.states.length) {
      container.innerHTML = '<div class="viz-empty">LR DFA not available for this grammar.</div>';
      return;
    }

    if (typeof THREE === 'undefined') {
      this._render2D(dfaData);
      return;
    }

    const W = container.clientWidth || 680;
    const H = container.clientHeight || 480;

    try {
      this._renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (e) {
      this._render2D(dfaData);
      return;
    }

    const light = isLightTheme();
    this._renderer.setSize(W, H);
    this._renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this._renderer.setClearColor(light ? 0xf1f5f9 : 0x0b1120, 1);
    container.appendChild(this._renderer.domElement);

    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, light ? 0.92 : 0.85));
    const pLight = new THREE.PointLight(light ? 0xc2410c : 0xffaa00, 1.0, 200);
    pLight.position.set(20, 25, 40);
    scene.add(pLight);

    const states = dfaData.states;
    const edges  = dfaData.transitions || [];
    const count  = states.length;
    const radius = Math.max(12, Math.min(34, count * 1.6));

    // Auto-fit camera distance so EVERY state is visible on screen
    const aspect = W / H;
    const fovRad = (48 * Math.PI) / 180;
    const bound  = radius + 7;
    const distH  = bound / Math.tan(fovRad / 2);
    const distW  = bound / (Math.tan(fovRad / 2) * aspect);
    let camDist  = Math.max(distH, distW, 28) * 1.15;

    const camera = new THREE.PerspectiveCamera(48, aspect, 0.1, 1000);
    camera.position.set(0, 0, camDist);

    const dfaGroup = new THREE.Group();
    scene.add(dfaGroup);

    // 1. Place states around a gentle 3D tilted ring so transitions look clean
    const meshMap = {};
    const clickableMeshes = [];
    const stateObjs = states.map((st, i) => {
      const angle = -Math.PI / 2 + (i / count) * Math.PI * 2;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      const z = Math.sin(angle * 2) * 3.5;

      const isStart = i === 0;
      const hasAccept = (st.items || []).some(it => it.includes("'") && it.trim().endsWith('.'));
      const colNum = light
        ? (isStart ? 0x059669 : hasAccept ? 0x0284c7 : 0xc2410c)
        : (isStart ? 0x00ff88 : hasAccept ? 0x00ffe7 : 0xffaa00);
      const colHex = light
        ? (isStart ? '#059669' : hasAccept ? '#0284c7' : '#c2410c')
        : (isStart ? '#00ff88' : hasAccept ? '#00ffe7' : '#ffbb33');
      const badgeBg  = light ? '#ffffff' : '#061224';
      const badgeTxt = light ? '#0f172a' : '#ffffff';

      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(1.75, 24, 24),
        new THREE.MeshStandardMaterial({
          color: colNum, emissive: colNum, emissiveIntensity: light ? 0.2 : 0.45,
          transparent: true, opacity: 0
        })
      );
      mesh.position.set(x, y, z);
      mesh.scale.set(0.01, 0.01, 0.01);
      mesh.userData = { state: st, index: i, colNum };

      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(2.55, 20, 20),
        new THREE.MeshBasicMaterial({ color: colNum, transparent: true, opacity: 0, side: THREE.BackSide })
      );
      mesh.add(halo);

      const stId = st.id !== undefined ? st.id : i;
      const sprite = makeCircleBadgeSprite('I' + stId, colHex, badgeBg, badgeTxt, 4.2);
      sprite.position.set(x, y - 3.6, z + 1.2);
      sprite.material.opacity = 0;

      dfaGroup.add(mesh);
      dfaGroup.add(sprite);
      clickableMeshes.push(mesh);

      const entry = { mesh, halo, sprite, stId, x, y, z, index: i };
      meshMap[stId] = entry;
      return entry;
    });

    // 2. Build curved transitions + symbol badges + arrowheads
    const edgeObjs = [];
    edges.forEach((tr) => {
      const a = meshMap[tr.from];
      const b = meshMap[tr.to];
      if (!a || !b) return;

      const isNT = !!tr.is_non_terminal;
      const colNum = light ? (isNT ? 0xc2410c : 0x0284c7) : (isNT ? 0xffaa00 : 0x00ffe7);
      const colHex = light ? (isNT ? '#c2410c' : '#0284c7') : (isNT ? '#ffbb33' : '#00ffe7');
      const symBg  = light ? '#ffffff' : '#0f172a';
      const symTxt = light ? '#0f172a' : '#f8fafc';

      const pA = new THREE.Vector3(a.x, a.y, a.z);
      const pB = new THREE.Vector3(b.x, b.y, b.z);
      let curve;
      let midPt;

      if (tr.from === tr.to) {
        // Self-loop curving outward from ring center
        const outDir = pA.clone().normalize();
        const ctrl1 = pA.clone().add(outDir.clone().multiplyScalar(6)).add(new THREE.Vector3(0, 3, 2));
        const ctrl2 = pA.clone().add(outDir.clone().multiplyScalar(6)).add(new THREE.Vector3(0, -3, 2));
        curve = new THREE.CubicBezierCurve3(pA, ctrl1, ctrl2, pA);
        midPt = curve.getPoint(0.5);
      } else {
        // Slight perpendicular bow so opposite edges don't overlap
        const mid = pA.clone().add(pB).multiplyScalar(0.5);
        const dir = pB.clone().sub(pA).normalize();
        const perp = new THREE.Vector3(-dir.y, dir.x, 0.35).normalize();
        const ctrl = mid.clone().add(perp.multiplyScalar(2.6));
        curve = new THREE.QuadraticBezierCurve3(pA, ctrl, pB);
        midPt = curve.getPoint(0.5);
      }

      const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(24));
      const mat = new THREE.LineBasicMaterial({ color: colNum, transparent: true, opacity: 0 });
      const line = new THREE.Line(geo, mat);
      dfaGroup.add(line);

      // Arrowhead cone near target
      const tipPos = curve.getPoint(0.84);
      const tangent = curve.getTangent(0.84).normalize();
      const arrow = new THREE.Mesh(
        new THREE.ConeGeometry(0.45, 1.25, 10),
        new THREE.MeshBasicMaterial({ color: colNum, transparent: true, opacity: 0 })
      );
      arrow.position.copy(tipPos);
      arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
      dfaGroup.add(arrow);

      // Transition symbol label (solid high-contrast pill badge for projector readability)
      const symSprite = makeCircleBadgeSprite(tr.symbol || '', colHex, symBg, symTxt, 2.45);
      symSprite.position.copy(midPt).add(new THREE.Vector3(0, 0, 0.9));
      symSprite.material.opacity = 0;
      dfaGroup.add(symSprite);

      edgeObjs.push({ line, mat, arrow, symSprite, from: tr.from, to: tr.to, symbol: tr.symbol, baseCol: colNum });
    });

    // 3. Orbit + Zoom + Click-to-Inspect Raycaster
    let rotY = 0, rotX = 0, isDrag = false, dragMoved = false, lastMouse = { x: 0, y: 0 };
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2(-99, -99);
    const el = this._renderer.domElement;
    el.style.cursor = 'grab';

    el.addEventListener('mousedown', e => {
      isDrag = true; dragMoved = false;
      el.style.cursor = 'grabbing';
      lastMouse = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('mouseup', () => { isDrag = false; el.style.cursor = 'grab'; });
    el.addEventListener('mousemove', e => {
      if (isDrag) {
        const dx = e.clientX - lastMouse.x, dy = e.clientY - lastMouse.y;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) dragMoved = true;
        rotY += dx * 0.008;
        rotX = Math.max(-0.8, Math.min(0.8, rotX + dy * 0.008));
        lastMouse = { x: e.clientX, y: e.clientY };
      }
      const rect = el.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    });
    el.addEventListener('click', () => {
      if (dragMoved) return;
      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObjects(clickableMeshes);
      if (hits.length) {
        const st = hits[0].object.userData.state;
        const clickedId = st.id !== undefined ? st.id : hits[0].object.userData.index;
        this._selectedStateId = (this._selectedStateId === clickedId) ? null : clickedId;
        if (typeof this.onSelectState === 'function') this.onSelectState(st);
      } else {
        this._selectedStateId = null;
      }
    });
    el.addEventListener('wheel', e => {
      camDist = Math.max(16, Math.min(180, camDist + e.deltaY * 0.05));
      e.preventDefault();
    }, { passive: false });

    // 4. Deterministic state-by-state then edge-by-edge construction animation (speed-controlled!)
    const stateStep = Math.min(0.3, Math.max(0.14, 3.2 / Math.max(count, 1)));
    const edgesStart = count * stateStep + 0.15;
    const edgeStep = Math.min(0.15, Math.max(0.06, 2.5 / Math.max(edgeObjs.length, 1)));
    const statusEl = document.getElementById('dfaBuildStatus');
    this._simTime = 0;
    let lastNow = performance.now();

    const animate = (now) => {
      this._animId = requestAnimationFrame(animate);
      const dt = Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;
      this._simTime += dt * getAnimSpeed();
      const elapsed = this._simTime;

      if (!isDrag) rotY = Math.sin(elapsed * 0.3) * 0.25;
      dfaGroup.rotation.y = rotY;
      dfaGroup.rotation.x = rotX;
      camera.position.set(0, 0, camDist);
      camera.lookAt(0, 0, 0);

      let statesBuilt = 0;
      stateObjs.forEach((item, i) => {
        const p = Math.max(0, Math.min(1, (elapsed - i * stateStep) / 0.3));
        if (p > 0) statesBuilt++;
        const ease = p >= 1 ? 1 : 1 - Math.pow(1 - p, 3);
        const isActive = this._activeStateId !== null && this._activeStateId !== undefined && item.stId === this._activeStateId;
        const pulse = p >= 1 ? (isActive ? 1.24 + 0.08 * Math.sin(elapsed * 5) : 1 + 0.04 * Math.sin(elapsed * 2 + i)) : 1;
        const s = Math.max(0.01, ease * pulse);
        item.mesh.scale.set(s, s, s);
        item.mesh.material.opacity = ease * 0.94;
        item.mesh.material.emissiveIntensity = isActive ? 1.15 : (light ? 0.18 : 0.38);
        item.halo.material.color.setHex(isActive ? 0xff2e93 : item.mesh.userData.colNum);
        item.halo.material.opacity = isActive ? ease * 0.55 : ease * 0.18;
        item.sprite.material.opacity = ease;
      });

      let edgesBuilt = 0;
      const hasSel = this._selectedStateId !== null && this._selectedStateId !== undefined;
      edgeObjs.forEach((ed, i) => {
        const p = Math.max(0, Math.min(1, (elapsed - (edgesStart + i * edgeStep)) / 0.25));
        if (p > 0) edgesBuilt++;
        const isEdgeActive = !!(this._activeEdge &&
          ed.from === this._activeEdge.from &&
          ed.to === this._activeEdge.to &&
          (!this._activeEdge.symbol || ed.symbol === this._activeEdge.symbol));
        const isOutgoingSel = hasSel && ed.from === this._selectedStateId;
        const dimOther = hasSel && !isOutgoingSel && !isEdgeActive;
        const edgeCol = isEdgeActive ? 0xff2e93 : (isOutgoingSel ? 0x4f46e5 : ed.baseCol);
        ed.mat.color.setHex(edgeCol);
        ed.arrow.material.color.setHex(edgeCol);
        ed.mat.opacity = p * (isEdgeActive || isOutgoingSel ? 1.0 : (dimOther ? 0.14 : (light ? 0.85 : 0.72)));
        ed.arrow.material.opacity = p * (isEdgeActive || isOutgoingSel ? 1.0 : (dimOther ? 0.16 : 0.94));
        ed.symSprite.material.opacity = p * (isEdgeActive || isOutgoingSel ? 1.0 : (dimOther ? 0.18 : 0.96));
        const sc = (isEdgeActive || isOutgoingSel) ? 1.28 : 1.0;
        ed.arrow.scale.set(sc, sc, sc);
      });

      if (statusEl) {
        if (statesBuilt < count) {
          statusEl.textContent = `🔨 Constructing LR States (${getAnimSpeed()}×): I0 … I${statesBuilt - 1} (${statesBuilt}/${count})`;
        } else if (edgesBuilt < edgeObjs.length) {
          statusEl.textContent = `🔗 Adding GOTO Transitions (${getAnimSpeed()}×): ${edgesBuilt} / ${edgeObjs.length}…`;
        } else {
          statusEl.textContent = `✓ DFA Complete (${states.length} states, ${edges.length} transitions) · Click a state · Drag to rotate`;
        }
      }

      this._renderer.render(scene, camera);
    };
    this._animId = requestAnimationFrame(animate);
  }

  replay() {
    this._simTime = 0;
  }

  setActiveStep(activeStateId, activeEdge = null) {
    this._activeStateId = activeStateId ?? null;
    this._activeEdge = activeEdge || null;
    if (this._is2d && this._dfaData) {
      this._render2D(this._dfaData);
    }
  }

  _render2D(dfaData) {
    const el = document.getElementById('dfaViz2d');
    if (!el || !dfaData || !dfaData.states) return;

    const states = dfaData.states || [];
    const transitions = dfaData.transitions || [];
    const count = states.length;
    if (!count) {
      el.innerHTML = '<div class="viz-empty">No DFA states available.</div>';
      return;
    }

    const light = document.documentElement.dataset.theme === 'light';
    const posMap = {};
    let svgW = 0, svgH = 0, cx = 0, cy = 0;

    if (count > 12) {
      // Layered left-to-right BFS layout from I0 for large DFAs
      const adj = {};
      states.forEach((st, i) => { adj[st.id !== undefined ? st.id : i] = []; });
      transitions.forEach(tr => {
        if (adj[tr.from]) adj[tr.from].push(tr.to);
      });
      const startId = states[0].id !== undefined ? states[0].id : 0;
      const layerOf = { [startId]: 0 };
      const queue = [startId];
      while (queue.length) {
        const u = queue.shift();
        (adj[u] || []).forEach(v => {
          if (layerOf[v] === undefined) {
            layerOf[v] = layerOf[u] + 1;
            queue.push(v);
          }
        });
      }
      let maxLayer = Math.max(0, ...Object.values(layerOf));
      states.forEach((st, i) => {
        const id = st.id !== undefined ? st.id : i;
        if (layerOf[id] === undefined) layerOf[id] = maxLayer + 1;
      });
      maxLayer = Math.max(0, ...Object.values(layerOf));

      const buckets = {};
      states.forEach((st, i) => {
        const id = st.id !== undefined ? st.id : i;
        const l = layerOf[id];
        if (!buckets[l]) buckets[l] = [];
        buckets[l].push({ id, st });
      });
      const maxPerCol = Math.max(1, ...Object.values(buckets).map(b => b.length));
      const colGap = 155, rowGap = 92, padX = 85, padY = 75;
      svgW = Math.max(760, (maxLayer + 1) * colGap + padX * 2);
      svgH = Math.max(460, maxPerCol * rowGap + padY * 2);
      cx = svgW / 2;
      cy = svgH / 2;

      Object.keys(buckets).forEach(lKey => {
        const l = Number(lKey);
        const col = buckets[l];
        const colH = (col.length - 1) * rowGap;
        const startY = cy - colH / 2;
        col.forEach((entry, idx) => {
          posMap[entry.id] = {
            id: entry.id,
            st: entry.st,
            x: padX + l * colGap,
            y: startY + idx * rowGap
          };
        });
      });
    } else {
      const radius = Math.max(130, Math.min(260, count * 22));
      const pad = 90;
      svgW = (radius + pad) * 2;
      svgH = svgW;
      cx = svgW / 2;
      cy = svgH / 2;
      states.forEach((st, i) => {
        const id = st.id !== undefined ? st.id : i;
        const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
        posMap[id] = {
          id,
          st,
          x: cx + Math.cos(angle) * radius,
          y: cy + Math.sin(angle) * radius
        };
      });
    }

    const nodeR = 23;
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const hasSel = this._selectedStateId !== null && this._selectedStateId !== undefined;

    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${svgH}" width="100%" height="100%" class="tree2d-svg">
      <defs>
        <marker id="dfa2d-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="${light ? '#0284c7' : '#38bdf8'}"/>
        </marker>
        <marker id="dfa2d-arrow-nt" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="${light ? '#c2410c' : '#fbbf24'}"/>
        </marker>
        <marker id="dfa2d-arrow-act" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#ff2e93"/>
        </marker>
      </defs>
      <g class="dfa2d-viewport">`;

    // Directed transition edges
    transitions.forEach(tr => {
      const a = posMap[tr.from];
      const b = posMap[tr.to];
      if (!a || !b) return;
      const isNT = !!tr.is_non_terminal;
      const isEdgeAct = !!(this._activeEdge &&
        tr.from === this._activeEdge.from &&
        tr.to === this._activeEdge.to &&
        (!this._activeEdge.symbol || tr.symbol === this._activeEdge.symbol));

      const isOutgoingSel = hasSel && tr.from === this._selectedStateId;
      const dimOther = hasSel && !isOutgoingSel && !isEdgeAct;
      const stroke = isEdgeAct ? '#ff2e93' : (isOutgoingSel ? '#4f46e5' : (isNT ? (light ? '#c2410c' : '#fbbf24') : (light ? '#0284c7' : '#38bdf8')));
      const marker = isEdgeAct ? 'url(#dfa2d-arrow-act)' : (isNT ? 'url(#dfa2d-arrow-nt)' : 'url(#dfa2d-arrow)');
      const sw = isEdgeAct ? 3 : (isOutgoingSel ? 2.6 : 1.8);
      const edgeOpacity = isEdgeAct || isOutgoingSel ? 1 : (dimOther ? 0.16 : 0.78);
      const pillOpacity = isEdgeAct || isOutgoingSel ? 1 : (dimOther ? 0.22 : 1);

      let dPath = '';
      let lblX = 0, lblY = 0;

      if (tr.from === tr.to) {
        // Self-loop outward
        const dx = a.x - cx, dy = a.y - cy;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len, uy = dy / len;
        const px = -uy, py = ux;
        const sx = a.x + ux * (nodeR * 0.7) + px * 10;
        const sy = a.y + uy * (nodeR * 0.7) + py * 10;
        const ex = a.x + ux * (nodeR * 0.7) - px * 10;
        const ey = a.y + uy * (nodeR * 0.7) - py * 10;
        const c1x = a.x + ux * 58 + px * 32;
        const c1y = a.y + uy * 58 + py * 32;
        const c2x = a.x + ux * 58 - px * 32;
        const c2y = a.y + uy * 58 - py * 32;
        dPath = `M ${sx} ${sy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${ex} ${ey}`;
        lblX = a.x + ux * 52;
        lblY = a.y + uy * 52;
      } else {
        const dx = b.x - a.x, dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist, uy = dy / dist;
        const px = -uy, py = ux;
        const bow = 22;
        const mx = (a.x + b.x) / 2 + px * bow;
        const my = (a.y + b.y) / 2 + py * bow;
        const sx = a.x + ux * nodeR;
        const sy = a.y + uy * nodeR;
        const ex = b.x - ux * (nodeR + 3);
        const ey = b.y - uy * (nodeR + 3);
        dPath = `M ${sx} ${sy} Q ${mx} ${my} ${ex} ${ey}`;
        lblX = 0.25 * sx + 0.5 * mx + 0.25 * ex;
        lblY = 0.25 * sy + 0.5 * my + 0.25 * ey;
      }

      svg += `<path d="${dPath}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-opacity="${edgeOpacity}" marker-end="${marker}"/>`;
      const symText = esc(tr.symbol || '');
      const pillW = Math.max(28, symText.length * 9.5 + 14);
      const pillBg = light ? '#ffffff' : '#0f172a';
      svg += `<g opacity="${pillOpacity}">`;
      svg += `<rect x="${lblX - pillW / 2}" y="${lblY - 12}" width="${pillW}" height="22" rx="7" fill="${pillBg}" stroke="${stroke}" stroke-width="1.8"/>`;
      svg += `<text x="${lblX}" y="${lblY + 3.5}" text-anchor="middle" font-family="Fira Code, monospace" font-size="13" font-weight="800" fill="${light ? '#0f172a' : '#f8fafc'}">${symText}</text>`;
      svg += `</g>`;
    });

    // State nodes
    states.forEach((st, i) => {
      const id = st.id !== undefined ? st.id : i;
      const p = posMap[id];
      const isStart = id === 0;
      const isActiveSt = (this._activeStateId !== null && this._activeStateId !== undefined && id === this._activeStateId) || (this._selectedStateId !== null && this._selectedStateId !== undefined && id === this._selectedStateId);
      const fill = isStart ? (light ? '#dcfce7' : '#064e3b') : (light ? '#e0f2fe' : '#082f49');
      const stroke = isActiveSt ? '#ff2e93' : (isStart ? '#22c55e' : (light ? '#0284c7' : '#00ffe7'));
      const txtCol = light ? '#0f172a' : '#f8fafc';

      svg += `<g class="dfa2d-node-btn" data-state-id="${id}" style="cursor:pointer">`;
      if (isActiveSt) {
        svg += `<circle cx="${p.x}" cy="${p.y}" r="${nodeR + 6}" fill="none" stroke="#ff2e93" stroke-width="2" stroke-dasharray="4 3"/>`;
      }
      svg += `<circle cx="${p.x}" cy="${p.y}" r="${nodeR}" fill="${fill}" stroke="${stroke}" stroke-width="${isActiveSt ? 3.5 : 2.2}"/>`;
      svg += `<text x="${p.x}" y="${p.y + 4}" text-anchor="middle" font-family="Fira Code, monospace" font-size="13" font-weight="800" fill="${txtCol}">I${id}</text>`;
      svg += `</g>`;
    });

    svg += `</g></svg>`;

    el.innerHTML = `
      <div class="svg-zoom-bar">
        <button class="vtgl-btn" id="dfaSvgZoomIn" title="Zoom in">＋</button>
        <button class="vtgl-btn" id="dfaSvgZoomOut" title="Zoom out">－</button>
        <button class="vtgl-btn" id="dfaSvgZoomReset" title="Reset view">Reset</button>
        <span class="svg-zoom-hint">✓ DFA Complete (${count} states, ${transitions.length} transitions) · Click a state to highlight outgoing edges</span>
      </div>
      <div class="tree2d-svg-stage" id="dfa2dSvgStage">${svg}</div>
    `;

    const stage = document.getElementById('dfa2dSvgStage');
    const vp = stage?.querySelector('.dfa2d-viewport');
    let scale = 1, tx = 0, ty = 0, dragging = false, sx = 0, sy = 0;
    const apply = () => { if (vp) vp.setAttribute('transform', `translate(${tx},${ty}) scale(${scale})`); };
    document.getElementById('dfaSvgZoomIn')?.addEventListener('click', () => { scale = Math.min(3, scale * 1.2); apply(); });
    document.getElementById('dfaSvgZoomOut')?.addEventListener('click', () => { scale = Math.max(0.35, scale / 1.2); apply(); });
    document.getElementById('dfaSvgZoomReset')?.addEventListener('click', () => { scale = 1; tx = 0; ty = 0; apply(); });
    if (stage) {
      stage.addEventListener('mousedown', e => { dragging = true; sx = e.clientX - tx; sy = e.clientY - ty; });
      window.addEventListener('mouseup', () => { dragging = false; });
      stage.addEventListener('mousemove', e => { if (!dragging) return; tx = e.clientX - sx; ty = e.clientY - sy; apply(); });
      stage.addEventListener('wheel', e => {
        e.preventDefault();
        scale = Math.max(0.35, Math.min(3, scale * (e.deltaY < 0 ? 1.1 : 0.9)));
        apply();
      }, { passive: false });
      stage.querySelectorAll('.dfa2d-node-btn').forEach(g => {
        g.addEventListener('click', () => {
          const stId = Number(g.dataset.stateId);
          const stObj = states.find((s, idx) => (s.id !== undefined ? s.id : idx) === stId);
          this._selectedStateId = (this._selectedStateId === stId) ? null : stId;
          this._render2D(dfaData);
          if (stObj && typeof this.onSelectState === 'function') {
            this.onSelectState(stObj);
          }
        });
      });
    }
  }

  destroy() {
    if (this._animId) { cancelAnimationFrame(this._animId); this._animId = null; }
    if (this._renderer) { this._renderer.dispose(); this._renderer = null; }
  }
}

/* ─────────────────────────────────────────────────────────────────────
   SECTION 6 · MINI CANVAS ANIMATORS (grammar, sets, tables tabs)
   ───────────────────────────────────────────────────────────────────── */
class LiveParseAnimator {
  constructor() { this._timers = {}; }

  start(tabId, data) {
    this.stop(tabId);
    const canvas = document.getElementById('anim' + this._cap(tabId));
    if (!canvas) return;
    this._resize(canvas);
    const ctx = canvas.getContext('2d');
    switch (tabId) {
      case 'Grammar': this._animGrammar(canvas, ctx, data); break;
      case 'Sets':    this._animSets(canvas, ctx, data);    break;
      case 'Tables':  this._animTables(canvas, ctx, data);  break;
    }
  }

  stop(tabId) {
    if (this._timers[tabId]) { cancelAnimationFrame(this._timers[tabId]); delete this._timers[tabId]; }
  }
  stopAll() { Object.keys(this._timers).forEach(k => this.stop(k)); }
  _cap(s)   { return s.charAt(0).toUpperCase() + s.slice(1); }

  _resize(canvas) {
    const W = canvas.parentElement.clientWidth || 760;
    canvas.width = W; canvas.height = 160;
    canvas.style.width = '100%'; canvas.style.height = '160px';
  }

  _animGrammar(canvas, ctx, data) {
    const rules = (data && data.original_rules && data.original_rules.length)
      ? data.original_rules.filter(Boolean)
      : ['E -> E + T | T', 'T -> T * F | F', 'F -> ( E ) | id'];
    const particles = Array.from({ length: 24 }, (_, idx) => ({
      x: Math.random() * canvas.width, y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.6, vy: (Math.random() - 0.5) * 0.6,
      ci: idx % 4,
      r: 2 + Math.random() * 2.5
    }));
    let t = 0;
    const draw = () => {
      this._timers['Grammar'] = requestAnimationFrame(draw);
      t += 0.016 * getAnimSpeed();
      const light = isLightTheme();
      const pal = light ? ['#0284c7', '#6d28d9', '#c2410c', '#047857'] : ['#00ffe7', '#bf00ff', '#ffaa00', '#00ff88'];
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = light ? '#edf4fc' : 'rgba(4, 12, 24, 0.85)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      particles.forEach(p => {
        p.x += p.vx * getAnimSpeed(); p.y += p.vy * getAnimSpeed();
        if (p.x < 0) p.x = canvas.width; if (p.x > canvas.width) p.x = 0;
        if (p.y < 0) p.y = canvas.height; if (p.y > canvas.height) p.y = 0;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = pal[p.ci] + (light ? '55' : '88'); ctx.fill();
      });

      ctx.font = '700 14px "Fira Code", monospace';
      ctx.textAlign = 'left';
      rules.slice(0, 6).forEach((rule, i) => {
        const alpha = 0.72 + 0.25 * Math.sin(t * 1.1 + i * 1.1);
        const cols = Math.min(3, Math.max(1, rules.length));
        const x = 28 + (i % cols) * ((canvas.width - 56) / cols);
        const y = 46 + Math.floor(i / cols) * 52 + Math.sin(t * 0.7 + i) * 3;
        ctx.fillStyle = light ? `rgba(3, 105, 161, ${alpha})` : `rgba(0, 255, 231, ${alpha})`;
        ctx.fillText(rule.length > 26 ? rule.slice(0, 26) + '…' : rule, x, y);
      });
    };
    draw();
  }

  _animSets(canvas, ctx, data) {
    const first = data && data.first ? data.first : {};
    const nts = Object.keys(first).slice(0, 6);
    if (!nts.length) return;
    const spread = (canvas.width - 80) / Math.max(nts.length, 1);
    const positions = nts.map((_, i) => ({ x: 40 + spread * i + spread / 2, y: canvas.height / 2 }));
    const orbs = [];
    nts.forEach((nt, i) => {
      const tokens = Array.isArray(first[nt]) ? first[nt] : Object.keys(first[nt] || {});
      tokens.slice(0, 5).forEach((tok, j) => {
        orbs.push({ nt, label: tok, px: positions[i].x, py: positions[i].y, phase: j * (Math.PI * 2 / Math.max(tokens.length, 1)), alt: i % 2 === 1 });
      });
    });
    let t = 0;
    const draw = () => {
      this._timers['Sets'] = requestAnimationFrame(draw);
      t += 0.016 * getAnimSpeed();
      const light = isLightTheme();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = light ? '#edf4fc' : 'rgba(4, 12, 24, 0.85)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      nts.forEach((nt, i) => {
        const { x, y } = positions[i];
        const r = 20 + Math.sin(t * 1.2 + i) * 2;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = light ? '#0284c7' : 'rgba(0, 255, 231, 0.22)'; ctx.fill();
        ctx.strokeStyle = light ? '#0369a1' : '#00ffe7'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 14px "Fira Code", monospace'; ctx.textAlign = 'center';
        ctx.fillText(nt, x, y + 5);
      });

      orbs.forEach(orb => {
        const angle = t * 0.75 + orb.phase;
        const rx = orb.px + Math.cos(angle) * 44, ry = orb.py + Math.sin(angle) * 24;
        ctx.beginPath(); ctx.arc(rx, ry, 13, 0, Math.PI * 2);
        ctx.fillStyle = light ? '#ffffff' : '#071428'; ctx.fill();
        ctx.strokeStyle = light ? (orb.alt ? '#c2410c' : '#0284c7') : (orb.alt ? '#ffaa00' : '#00ffe7');
        ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = light ? '#0f172a' : '#ffffff'; ctx.font = 'bold 10px "Fira Code", monospace'; ctx.textAlign = 'center';
        ctx.fillText(orb.label, rx, ry + 4);
      });
      ctx.textAlign = 'left';
    };
    draw();
  }

  _animTables(canvas, ctx, data) {
    const W = canvas.width, H = canvas.height;
    const ll1 = data && data.ll1_table ? data.ll1_table : null;
    const nts = ll1 ? Object.keys(ll1).slice(0, 5) : ['E', "E'", 'T', "T'", 'F'];
    const symsSet = new Set();
    if (ll1) {
      nts.forEach(nt => Object.keys(ll1[nt] || {}).forEach(s => symsSet.add(s)));
    }
    const syms = symsSet.size ? Array.from(symsSet).slice(0, 7) : ['id', '+', '*', '(', ')', '$'];
    const cellW = (W - 70) / syms.length;
    const cellH = (H - 18) / (nts.length + 1);
    let t = 0;
    const draw = () => {
      this._timers['Tables'] = requestAnimationFrame(draw);
      t += 0.016 * getAnimSpeed();
      const light = isLightTheme();
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = light ? '#edf4fc' : 'rgba(4, 12, 24, 0.85)';
      ctx.fillRect(0, 0, W, H);
      const litCell = Math.floor(t * 2.5) % (syms.length * nts.length);
      ctx.font = 'bold 11px "Fira Code", monospace';

      ctx.fillStyle = light ? 'rgba(2, 132, 199, 0.14)' : 'rgba(0, 255, 231, 0.12)';
      ctx.fillRect(70, 0, W - 70, cellH);
      syms.forEach((s, j) => {
        ctx.fillStyle = light ? '#0369a1' : '#00ffe7'; ctx.textAlign = 'center';
        ctx.fillText(s, 70 + j * cellW + cellW / 2, cellH * 0.72);
      });
      nts.forEach((nt, i) => {
        const y = cellH + i * cellH;
        ctx.fillStyle = light ? '#0369a1' : '#00ffe7'; ctx.textAlign = 'right';
        ctx.fillText(nt, 60, y + cellH * 0.68);
        syms.forEach((s, j) => {
          const x = 70 + j * cellW, idx = i * syms.length + j;
          const isLit = idx === litCell;
          ctx.fillStyle = isLit
            ? (light ? 'rgba(2, 132, 199, 0.28)' : 'rgba(0, 255, 231, 0.32)')
            : (light ? 'rgba(255, 255, 255, 0.75)' : 'rgba(255, 255, 255, 0.03)');
          ctx.fillRect(x + 1, y + 1, cellW - 2, cellH - 2);
          ctx.strokeStyle = light ? 'rgba(15, 23, 42, 0.16)' : 'rgba(0, 255, 231, 0.16)'; ctx.lineWidth = 1;
          ctx.strokeRect(x, y, cellW, cellH);
        });
      });
      ctx.textAlign = 'left';
    };
    draw();
  }
}

/* ─────────────────────────────────────────────────────────────────────
   SECTION 7 · WELCOME SCENE
   ───────────────────────────────────────────────────────────────────── */
class WelcomeScene {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    if (!this.container || typeof THREE === 'undefined') return;
    const W = this.container.clientWidth || 300, H = this.container.clientHeight || 200;
    try {
      this._renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (e) { return; }
    this._renderer.setSize(W, H);
    this._renderer.setClearColor(0x000000, 0);
    this.container.appendChild(this._renderer.domElement);
    const scene  = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, 0.8));
    const dl = new THREE.DirectionalLight(0xffffff, 0.9);
    dl.position.set(10, 15, 20);
    scene.add(dl);
    const camera = new THREE.PerspectiveCamera(60, W / H, 0.1, 500);
    camera.position.set(0, 0, 24);
    const symbols = ['E', '+', 'T', '*', 'F', 'id', '(', ')', '$'];
    this._helixMeshes = symbols.map((sym, i) => {
      const angle = (i / symbols.length) * Math.PI * 4;
      const r = 6.5;
      const col = i % 2 === 0 ? 0x00ffe7 : 0xffaa00;
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(1.15, 20, 20),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.3, roughness: 0.25, transparent: true, opacity: 0.92 })
      );
      mesh.position.set(Math.cos(angle) * r, i * 1.9 - symbols.length * 0.95, Math.sin(angle) * r);
      mesh.userData = { angle, r, even: i % 2 === 0 };
      scene.add(mesh);
      return mesh;
    });
    const clock = new THREE.Clock();
    const animate = () => {
      requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      this._helixMeshes.forEach(m => {
        const angle = m.userData.angle + t * 0.55;
        m.position.x = Math.cos(angle) * m.userData.r;
        m.position.z = Math.sin(angle) * m.userData.r;
      });
      camera.position.x = Math.sin(t * 0.3) * 4;
      camera.lookAt(0, 0, 0);
      this._renderer.render(scene, camera);
    };
    animate();
  }

  setTheme(theme) {
    if (!this._helixMeshes) return;
    const light = theme === 'light';
    this._helixMeshes.forEach(m => {
      const col = light ? (m.userData.even ? 0x0284c7 : 0xc2410c) : (m.userData.even ? 0x00ffe7 : 0xffaa00);
      m.material.color.setHex(col);
      m.material.emissive.setHex(col);
      m.material.emissiveIntensity = light ? 0.15 : 0.35;
    });
  }
}

/* ─── Exports ─── */
window.BackgroundScene     = BackgroundScene;
window.HeroConstellation   = HeroConstellation;
window.StackVisualizer     = StackVisualizer;
window.LiveParseAnimator   = LiveParseAnimator;
window.ParseTreeVisualizer = ParseTreeVisualizer;
window.LRDfaVisualizer     = LRDfaVisualizer;
window.WelcomeScene        = WelcomeScene;
