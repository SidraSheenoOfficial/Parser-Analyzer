/* =====================================================================
   study.js  — Full-Page Study Mode: Notes + Topic Quiz + Practice Problems
   ===================================================================== */
'use strict';

const StudyModule = (() => {

  /* ── Notes content ── */
  const NOTES = {
    rd: {
      title: 'Recursive Descent Parsing',
      badge: 'Top-Down',
      badgeClass: 'td-tag',
      subtitle: 'Each non-terminal gets its own parsing function',
      useMethod: 'recursive_descent',
      quizTopic: 'rd',
      body: `
<div class="note-section">
  <div class="note-section-title">What is it?</div>
  <p>Recursive Descent is a <strong>top-down</strong> parser where each non-terminal in the
  grammar maps to a function. Parsing starts from the start symbol and recursively calls
  each function to match the input string left-to-right.</p>
</div>
<div class="note-section">
  <div class="note-section-title">Key Facts</div>
  <ul>
    <li>Reads left-to-right, produces <strong>leftmost derivation</strong> (LL).</li>
    <li>May <strong>backtrack</strong> if a production fails (predictive version avoids this).</li>
    <li>Grammar must be <strong>free of left recursion</strong> — it causes infinite loops.</li>
    <li>Easy to implement manually — often used for hand-written compilers.</li>
  </ul>
</div>
<div class="note-section">
  <div class="note-section-title">Algorithm Sketch</div>
  <pre>function parseE():
    t = parseT()
    while lookahead == '+':
        consume('+')
        t2 = parseT()
        t = Node('+', t, t2)
    return t</pre>
</div>
<div class="note-section">
  <div class="note-section-title">When to Use</div>
  <div class="note-cards-row">
    <div class="note-card green">✓ Simple grammars</div>
    <div class="note-card green">✓ Hand-written parsers</div>
    <div class="note-card red">✗ Left-recursive grammars</div>
    <div class="note-card red">✗ Ambiguous grammars</div>
  </div>
</div>
<div class="note-section">
  <div class="note-section-title">💡 Viva Tips</div>
  <div class="viva-tip">Left recursion causes infinite recursion → must eliminate it first.</div>
  <div class="viva-tip">FIRST sets guide which production to choose in the predictive version.</div>
  <div class="viva-tip">Backtracking makes it exponential in worst case; predictive is linear O(n).</div>
</div>`
    },
    ll1: {
      title: 'LL(1) Parsing',
      badge: 'Top-Down',
      badgeClass: 'td-tag',
      subtitle: 'Table-driven predictive parser with 1 lookahead token',
      useMethod: 'll1',
      quizTopic: 'll1',
      body: `
<div class="note-section">
  <div class="note-section-title">What is it?</div>
  <p><strong>LL(1)</strong> is a table-driven, top-down, predictive parser. It reads input
  <em>L</em>eft-to-right, produces <em>L</em>eftmost derivation, and uses <em>1</em> lookahead
  token. No backtracking needed.</p>
</div>
<div class="note-section">
  <div class="note-section-title">Required Sets</div>
  <div class="set-explainer">
    <div class="se-item cyan">
      <div class="se-name">FIRST(α)</div>
      <div class="se-desc">Terminals that can begin strings derived from α. If α ⟹* ε, include ε.</div>
    </div>
    <div class="se-item amber">
      <div class="se-name">FOLLOW(A)</div>
      <div class="se-desc">Terminals that can appear immediately to the right of A in any sentential form. Always includes $ for the start symbol.</div>
    </div>
  </div>
</div>
<div class="note-section">
  <div class="note-section-title">Table Construction Rules</div>
  <ul>
    <li>For A → α: add A→α to <code>M[A, t]</code> for every <code>t ∈ FIRST(α)</code></li>
    <li>If <code>ε ∈ FIRST(α)</code>: add A→α to <code>M[A, t]</code> for every <code>t ∈ FOLLOW(A)</code></li>
    <li>If two entries land in the same cell → <strong>Conflict! Grammar is not LL(1).</strong></li>
  </ul>
</div>
<div class="note-section">
  <div class="note-section-title">Parsing Algorithm</div>
  <pre>push $; push StartSymbol
while stack not empty:
  X = stack.top()
  if X == lookahead:  pop, advance input
  elif X is terminal: ERROR — unexpected token
  else: apply M[X, lookahead]; push RHS in reverse</pre>
</div>
<div class="note-section">
  <div class="note-section-title">💡 Viva Tips</div>
  <div class="viva-tip">Left-recursive grammars are NEVER LL(1) — eliminate left recursion first.</div>
  <div class="viva-tip">Ambiguous grammars always cause LL(1) table conflicts.</div>
  <div class="viva-tip">$ (dollar) is the end-of-input marker — always in FOLLOW(StartSymbol).</div>
</div>`
    },
    op: {
      title: 'Operator Precedence Parsing',
      badge: 'Bottom-Up',
      badgeClass: 'bu-tag',
      subtitle: 'Uses LEADING/TRAILING sets and precedence relations',
      useMethod: 'operator_precedence',
      quizTopic: 'op',
      body: `
<div class="note-section">
  <div class="note-section-title">What is it?</div>
  <p><strong>Operator Precedence</strong> is a bottom-up parser for <em>operator grammars</em>.
  It uses three precedence relations between terminals: ⋖ ≐ ⋗ to decide when to shift or reduce.
  No explicit state machine is needed.</p>
</div>
<div class="note-section">
  <div class="note-section-title">Required Sets</div>
  <div class="set-explainer">
    <div class="se-item pink">
      <div class="se-name">LEADING(A)</div>
      <div class="se-desc">Terminals that can appear as the leftmost terminal in strings derived from A.</div>
    </div>
    <div class="se-item purple">
      <div class="se-name">TRAILING(A)</div>
      <div class="se-desc">Terminals that can appear as the rightmost terminal in strings derived from A.</div>
    </div>
  </div>
</div>
<div class="note-section">
  <div class="note-section-title">Precedence Relation Rules</div>
  <ul>
    <li><strong>a ≐ b</strong>: if A → …ab… or A → …aBb… exists in grammar</li>
    <li><strong>a ⋖ b</strong>: if A → …aB… and b ∈ LEADING(B)  &nbsp;(a yields to b)</li>
    <li><strong>a ⋗ b</strong>: if A → …Bb… and a ∈ TRAILING(B) &nbsp;(a takes precedence)</li>
  </ul>
</div>
<div class="note-section">
  <div class="note-section-title">💡 Viva Tips</div>
  <div class="viva-tip">Only works for operator grammars — no two adjacent non-terminals, no ε.</div>
  <div class="viva-tip">If (a,b) has two different relations → conflict (grammar is ambiguous).</div>
  <div class="viva-tip">Simpler than LR parsers but handles fewer grammars.</div>
</div>`
    },
    lr0: {
      title: 'LR(0) Parsing',
      badge: 'Bottom-Up',
      badgeClass: 'bu-tag',
      subtitle: 'Item sets and DFA with no lookahead',
      useMethod: 'lr0',
      quizTopic: 'lr',
      body: `
<div class="note-section">
  <div class="note-section-title">What is it?</div>
  <p><strong>LR(0)</strong> is a bottom-up, shift-reduce parser. It builds an <em>item-set DFA</em>
  using CLOSURE and GOTO, then fills ACTION/GOTO tables — with <em>no lookahead</em> for reductions.</p>
</div>
<div class="note-section">
  <div class="note-section-title">LR(0) Items</div>
  <p>An LR(0) item is a production with a <strong>dot (·)</strong> showing how far parsing has progressed:</p>
  <pre>E → E · + T    ← dot before +, expecting +
E → E + T ·    ← dot at end → REDUCE</pre>
</div>
<div class="note-section">
  <div class="note-section-title">CLOSURE and GOTO</div>
  <ul>
    <li><strong>CLOSURE(I)</strong>: for every item A → α · B β in I, add all items B → · γ</li>
    <li><strong>GOTO(I, X)</strong>: shift dot past X in every item with · X, then take closure</li>
    <li>Repeat until no new states are added → Canonical LR(0) Collection</li>
  </ul>
</div>
<div class="note-section">
  <div class="note-section-title">ACTION Table Rules</div>
  <ul>
    <li>Item A → α · a β in state I: <strong>Shift</strong> on terminal a → go to GOTO(I, a)</li>
    <li>Item A → α · in state I: <strong>Reduce</strong> by A→α on <em>ALL</em> terminals</li>
    <li>Conflict when both shift and reduce (or two reduces) apply to same state</li>
  </ul>
</div>
<div class="note-section">
  <div class="note-section-title">💡 Viva Tips</div>
  <div class="viva-tip">Always augment the grammar: add S′ → S to get a unique accept state.</div>
  <div class="viva-tip">LR(0) is the most restricted — most real grammars need at least SLR(1).</div>
  <div class="viva-tip">Accept: state has item S′ → S · and input symbol is $.</div>
</div>`
    },
    slr1: {
      title: 'SLR(1) Parsing',
      badge: 'Bottom-Up',
      badgeClass: 'bu-tag',
      subtitle: 'LR(0) + FOLLOW sets to resolve reduce conflicts',
      useMethod: 'slr1',
      quizTopic: 'lr',
      body: `
<div class="note-section">
  <div class="note-section-title">What is it?</div>
  <p><strong>SLR(1)</strong> (<em>Simple LR(1)</em>) extends LR(0) by using FOLLOW sets to restrict
  when to reduce. Same DFA as LR(0) — only the ACTION table differs.</p>
</div>
<div class="note-section">
  <div class="note-section-title">Key Difference from LR(0)</div>
  <div class="set-explainer">
    <div class="se-item red">
      <div class="se-name">LR(0) reduces</div>
      <div class="se-desc">A → α · → Reduce on ALL terminals (causes many conflicts)</div>
    </div>
    <div class="se-item green">
      <div class="se-name">SLR(1) reduces</div>
      <div class="se-desc">A → α · → Reduce ONLY when lookahead ∈ FOLLOW(A)</div>
    </div>
  </div>
</div>
<div class="note-section">
  <div class="note-section-title">Construction Steps</div>
  <ol>
    <li>Augment grammar with S′ → S</li>
    <li>Compute canonical LR(0) item sets I₀, I₁, … Iₙ</li>
    <li>Build ACTION: Shift from GOTO edges; Reduce only on FOLLOW(A) tokens</li>
    <li>Build GOTO: state transitions on non-terminals</li>
    <li>If any cell has two entries → grammar is NOT SLR(1)</li>
  </ol>
</div>
<div class="note-section">
  <div class="note-section-title">Power Hierarchy</div>
  <pre>LR(0) ⊂ SLR(1) ⊂ LALR(1) ⊂ LR(1)
(fewer conflicts as you go right)</pre>
</div>
<div class="note-section">
  <div class="note-section-title">💡 Viva Tips</div>
  <div class="viva-tip">SLR(1) ⊂ LALR(1) ⊂ LR(1) in power — SLR(1) is weakest of the LR family.</div>
  <div class="viva-tip">The classic expression grammar E→E+T|T is SLR(1) but NOT LR(0).</div>
  <div class="viva-tip">Remaining SLR(1) conflicts → try LALR(1) or full LR(1) parser.</div>
</div>`
    }
  };

  /* ── Topics for User-Selectable Quiz & Practice ── */
  const TOPICS = [
    { id: 'all',  label: 'All Topics',          icon: '🌐' },
    { id: 'ff',   label: 'FIRST & FOLLOW',      icon: '📐' },
    { id: 'rd',   label: 'Recursive Descent',   icon: '🔄' },
    { id: 'll1',  label: 'LL(1) Parsing',       icon: '📋' },
    { id: 'op',   label: 'Operator Precedence', icon: '⚖️' },
    { id: 'lr',   label: 'LR(0) & SLR(1)',      icon: '🔶' }
  ];

  /* ── Question Bank: MCQs + Hands-On Practice Questions per Topic ── */
  const QUESTIONS = [
    /* ─── FIRST & FOLLOW ─── */
    {
      id: 'ff_mcq1', topic: 'ff', type: 'mcq',
      q: 'Which symbol is ALWAYS placed in FOLLOW(S), where S is the grammar start symbol?',
      opts: ['ε (epsilon)', '$ (end-of-input marker)', 'The first terminal of S', 'Every non-terminal'],
      ans: 1,
      vipa: 'The end-of-input marker $ can always appear immediately after a complete derivation from S.'
    },
    {
      id: 'ff_mcq2', topic: 'ff', type: 'mcq',
      q: 'In the production A → X Y Z, if ε ∈ FIRST(X), what else must be added to FIRST(A)?',
      opts: ['FOLLOW(X)', 'FIRST(Y) \\ {ε}', 'TRAILING(Z)', 'Only $'],
      ans: 1,
      vipa: 'Because X can vanish (derive ε), parsing can start directly with whatever Y begins with!'
    },
    {
      id: 'ff_prac1', topic: 'ff', type: 'practice',
      q: 'Compute FIRST(E\') for the grammar below. Enter the tokens separated by commas (use "e" for epsilon).',
      grammar: "E  -> T E'\nE' -> + T E' | e\nT  -> id",
      placeholder: 'e.g. +, e',
      checkType: 'set',
      expected: ['+', 'e'],
      hint: 'Look at the first symbol of each alternative of E\': "+ T E\'" starts with "+", and "e" is epsilon.',
      solution: "FIRST(E') = { +, ε }\n• From E' -> + T E', '+' is a terminal, so add '+'.\n• From E' -> e, add ε (e)."
    },
    {
      id: 'ff_prac2', topic: 'ff', type: 'practice',
      q: 'Compute FOLLOW(A) for the grammar below. Enter tokens separated by commas.',
      grammar: 'S -> A B\nA -> a | e\nB -> b',
      placeholder: 'e.g. b',
      checkType: 'set',
      expected: ['b'],
      hint: 'Find where A appears on the right-hand side: S -> A B. What can start B?',
      solution: 'FOLLOW(A) = { b }\n• In S -> A B, B immediately follows A.\n• FIRST(B) = { b } and B is not nullable, so FOLLOW(A) = { b }.'
    },

    /* ─── RECURSIVE DESCENT ─── */
    {
      id: 'rd_mcq1', topic: 'rd', type: 'mcq',
      q: 'Why does naive Recursive Descent fail on the production E → E + T | T?',
      opts: ['It has too many terminals', 'It causes infinite left recursion', 'It requires an LR DFA', 'T is not defined'],
      ans: 1,
      vipa: 'parseE() immediately calls parseE() without consuming any input token — causing a stack overflow!'
    },
    {
      id: 'rd_mcq2', topic: 'rd', type: 'mcq',
      q: 'Which grammar transformation fixes common prefixes like S → if E then S | if E then S else S?',
      opts: ['Left recursion elimination', 'Left factoring', 'Epsilon removal', 'Augmenting the grammar'],
      ans: 1,
      vipa: 'Left factoring extracts the common prefix (if E then S) so the parser can decide with 1 lookahead token.'
    },
    {
      id: 'rd_prac1', topic: 'rd', type: 'practice',
      q: 'Eliminate immediate left recursion from "A -> A a | b". Write the NEW rule for A\' (use "e" for epsilon).',
      grammar: 'A -> A a | b',
      placeholder: "e.g. A' -> a A' | e",
      checkType: 'exact_norm',
      acceptedAnswers: ["A'->aA'|e", "A'->e|aA'", "aA'|e", "e|aA'"],
      hint: 'Recall the formula: A -> A α | β becomes A -> β A\' and A\' -> α A\' | e. Here α = a and β = b.',
      solution: "A  -> b A'\nA' -> a A' | e\nEach occurrence of left-recursive α = 'a' moves to right-recursive A' -> a A' | e."
    },
    {
      id: 'rd_prac2', topic: 'rd', type: 'practice',
      q: 'Apply Left Factoring to "S -> i E t S | i E t S e S". What is the factored prefix for S (before S\')?',
      grammar: 'S -> i E t S | i E t S e S',
      placeholder: "e.g. S -> i E t S S'",
      checkType: 'exact_norm',
      acceptedAnswers: ["S->iEtSS'", "iEtSS'", "iEtS"],
      hint: 'Both alternatives begin with the exact same 4 symbols: "i E t S". Factor them out followed by S\'.',
      solution: "S  -> i E t S S'\nS' -> e S | e (epsilon)\nFactoring out 'i E t S' eliminates the common prefix."
    },

    /* ─── LL(1) PARSING ─── */
    {
      id: 'll1_mcq1', topic: 'll1', type: 'mcq',
      q: 'Which set is used to place A → α into the LL(1) table when α ⟹* ε?',
      opts: ['FIRST(α)', 'FOLLOW(A)', 'LEADING(A)', 'TRAILING(A)'],
      ans: 1,
      vipa: 'When α derives ε, add A → α to M[A, t] for every terminal t ∈ FOLLOW(A).'
    },
    {
      id: 'll1_mcq2', topic: 'll1', type: 'mcq',
      q: 'When expanding A → X Y Z in an LL(1) stack parser, in what order are X, Y, Z pushed onto the stack?',
      opts: ['X, then Y, then Z', 'Z, then Y, then X (reverse order)', 'Alphabetical order', 'Only X is pushed'],
      ans: 1,
      vipa: 'Pushing in reverse order puts X on top of the stack so it matches the leftmost input token first!'
    },
    {
      id: 'll1_prac1', topic: 'll1', type: 'practice',
      q: 'For the LL(1) grammar below, which production goes into table cell M[E\', +]?',
      grammar: "E  -> T E'\nE' -> + T E' | e\nT  -> id",
      placeholder: "e.g. E' -> + T E'",
      checkType: 'exact_norm',
      acceptedAnswers: ["E'->+TE'", "+TE'"],
      hint: 'Check which alternative of E\' has "+" in its FIRST set.',
      solution: "M[E', +] = E' -> + T E'\nBecause '+' ∈ FIRST(+ T E'), we place E' -> + T E' in row E', column '+'."
    },
    {
      id: 'll1_prac2', topic: 'll1', type: 'practice',
      q: 'For the same grammar above (FOLLOW(E\') = { $, ) }), which production goes into M[E\', $]?',
      grammar: "E  -> T E'\nE' -> + T E' | e\nT  -> id",
      placeholder: "e.g. E' -> e",
      checkType: 'exact_norm',
      acceptedAnswers: ["E'->e", "E'->ε", "e", "ε"],
      hint: 'Since E\' -> e derives epsilon, place E\' -> e in every terminal in FOLLOW(E\').',
      solution: "M[E', $] = E' -> e\nBecause ε ∈ FIRST(e) and $ ∈ FOLLOW(E'), E' -> e is placed in M[E', $]."
    },

    /* ─── OPERATOR PRECEDENCE ─── */
    {
      id: 'op_mcq1', topic: 'op', type: 'mcq',
      q: 'In Operator Precedence parsing, what does the relation a ⋖ b mean?',
      opts: ['a and b have equal precedence', 'a yields precedence to b (shift b)', 'a takes precedence over b (reduce)', 'Syntax error'],
      ans: 1,
      vipa: 'a ⋖ b means b binds more tightly than a, so the parser shifts b onto the stack.'
    },
    {
      id: 'op_mcq2', topic: 'op', type: 'mcq',
      q: 'Which of the following makes a grammar INVALID as an Operator Grammar?',
      opts: ['Using left recursion', 'Having two adjacent non-terminals (e.g. A → B C) or ε rules', 'Using parentheses', 'Having > 3 terminals'],
      ans: 1,
      vipa: 'An operator grammar forbids ε-productions and forbids two non-terminals side-by-side without a terminal between them.'
    },
    {
      id: 'op_prac1', topic: 'op', type: 'practice',
      q: 'Compute LEADING(T) for the grammar below. Enter terminals separated by commas.',
      grammar: 'E -> E + T | T\nT -> T * F | F\nF -> ( E ) | id',
      placeholder: 'e.g. *, (, id',
      checkType: 'set',
      expected: ['*', '(', 'id'],
      hint: 'LEADING(T) includes the first terminal in T -> T * F (which is "*") plus all terminals in LEADING(F).',
      solution: 'LEADING(T) = { *, (, id }\n• From T -> T * F: "*" is the leftmost terminal.\n• From T -> F: add LEADING(F) = { (, id }.'
    },
    {
      id: 'op_prac2', topic: 'op', type: 'practice',
      q: 'In the expression grammar above, what is the precedence relation between "+" and "*"? Enter <, =, or >.',
      grammar: 'E -> E + T | T\nT -> T * F | F\nF -> ( E ) | id',
      placeholder: 'Enter < or = or >',
      checkType: 'exact_norm',
      acceptedAnswers: ['<', '⋖'],
      hint: 'Look at E -> E + T: "+" is immediately before T, and "*" ∈ LEADING(T). Rule: a B with b ∈ LEADING(B) gives a < b.',
      solution: '+ ⋖ * (i.e. <)\nMultiplication has higher precedence than addition, so "+" yields precedence to "*".'
    },

    /* ─── LR(0) & SLR(1) ─── */
    {
      id: 'lr_mcq1', topic: 'lr', type: 'mcq',
      q: 'An LR(0) item with the dot at the VERY END of a production (e.g. F → id ·) triggers which action?',
      opts: ['Shift next token', 'Reduce by that production', 'Add new closure items', 'Syntax error'],
      ans: 1,
      vipa: 'A complete item (dot at the end) means the entire RHS handle is on top of the stack → REDUCE!'
    },
    {
      id: 'lr_mcq2', topic: 'lr', type: 'mcq',
      q: 'How does SLR(1) eliminate many Shift/Reduce conflicts that occur in LR(0)?',
      opts: ['By building twice as many DFA states', 'By placing Reduce actions ONLY in columns of FOLLOW(A)', 'By removing left recursion first', 'By ignoring shift actions'],
      ans: 1,
      vipa: 'LR(0) reduces on ALL terminals; SLR(1) restricts Reduce A → α to lookahead tokens in FOLLOW(A).'
    },
    {
      id: 'lr_prac1', topic: 'lr', type: 'practice',
      q: 'State I0 has item "E\' -> . E" and "E -> . E + T". Write the kernel items of GOTO(I0, E) (separated by comma or semicolon).',
      grammar: "E' -> E\nE  -> E + T | T",
      placeholder: "e.g. E' -> E ., E -> E . + T",
      checkType: 'item_set',
      requiredParts: ["E'->E.", "E->E.+T"],
      hint: 'Move the dot "." one position to the right past E in every item that has ". E".',
      solution: "GOTO(I0, E) kernel items:\n• E' -> E .\n• E  -> E . + T\nMoving the dot past E shifts it to the end of E' -> E and before '+' in E -> E + T."
    },
    {
      id: 'lr_prac2', topic: 'lr', type: 'practice',
      q: 'Suppose an LR state contains BOTH "E -> T ." and "T -> T . * F". What kind of LR(0) conflict is this? (e.g. Shift/Reduce or Reduce/Reduce)',
      grammar: 'State I2:\n  E -> T .\n  T -> T . * F',
      placeholder: 'e.g. Shift/Reduce',
      checkType: 'conflict',
      acceptedAnswers: ['shift/reduce', 'shift-reduce', 'shift reduce', 's/r', 'sr', 'shift/reduce conflict'],
      hint: 'One item has the dot at the end (Reduce) and the other has the dot before terminal "*" (Shift).',
      solution: 'Shift/Reduce Conflict!\n• E -> T . wants to REDUCE, while T -> T . * F wants to SHIFT "*".\n• SLR(1) resolves it because "*" ∉ FOLLOW(E) = { $, +, ) }!'
    }
  ];

  let activeNote = 'rd';
  let activeTopic = 'all';
  let activeMode = 'all'; // 'all' | 'mcq' | 'practice'
  let results = {}; // { qId: true | false }
  let inQuiz = false;

  /* ── Init (called each time study page opens) ── */
  function init() {
    wireAlgoButtons();
    wireQuizButton();
    wireCloseButton();
    wireQuizFilters();
    if (!inQuiz) showNote(activeNote);
    else showQuiz(activeTopic);
  }

  function wireAlgoButtons() {
    document.querySelectorAll('.study-algo-btn[data-note]').forEach(btn => {
      btn.onclick = () => {
        const note = btn.dataset.note;
        if (note === '__quiz__') return;
        document.querySelectorAll('.study-algo-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        showNote(note);
      };
    });
  }

  function wireQuizButton() {
    const qBtn = document.getElementById('startQuizBtn');
    if (qBtn) {
      qBtn.onclick = () => {
        document.querySelectorAll('.study-algo-btn').forEach(b => b.classList.remove('active'));
        qBtn.classList.add('active');
        showQuiz(activeTopic);
      };
    }
  }

  function wireCloseButton() {
    const closeBtn = document.getElementById('studyClose');
    if (closeBtn) closeBtn.onclick = () => closeStudy();
  }

  function wireQuizFilters() {
    const topicBox = document.getElementById('quizTopicPills');
    if (topicBox) {
      topicBox.innerHTML = TOPICS.map(t =>
        `<button class="qtopic-pill ${t.id === activeTopic ? 'active' : ''}" data-topic="${t.id}">
          <span>${t.icon}</span><span>${t.label}</span>
        </button>`
      ).join('');
      topicBox.querySelectorAll('.qtopic-pill').forEach(btn => {
        btn.onclick = () => {
          activeTopic = btn.dataset.topic;
          topicBox.querySelectorAll('.qtopic-pill').forEach(b => b.classList.toggle('active', b === btn));
          renderQuiz();
        };
      });
    }

    const modeBox = document.getElementById('quizModePills');
    if (modeBox) {
      modeBox.querySelectorAll('.qmode-pill').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === activeMode);
        btn.onclick = () => {
          activeMode = btn.dataset.mode;
          modeBox.querySelectorAll('.qmode-pill').forEach(b => b.classList.toggle('active', b === btn));
          renderQuiz();
        };
      });
    }
  }

  function showNote(key) {
    activeNote = key;
    inQuiz = false;
    const note = NOTES[key];
    if (!note) return;

    document.getElementById('studyNotesView').style.display = 'block';
    document.getElementById('studyQuizView').style.display  = 'none';

    document.getElementById('noteAlgoTitle').textContent    = note.title;
    document.getElementById('noteAlgoSubtitle').textContent = note.subtitle || '';

    const badgeEl = document.getElementById('noteAlgoBadge');
    badgeEl.textContent = note.badge;
    badgeEl.className   = 'note-algo-badge ' + (note.badgeClass || '');

    document.getElementById('noteContent').innerHTML = note.body;

    const useBtn = document.getElementById('useMethodBtn');
    if (useBtn) {
      useBtn.textContent = `Analyze with ${note.title} →`;
      useBtn.onclick = () => {
        const radio = document.querySelector(`input[name="method"][value="${note.useMethod}"]`);
        if (radio) {
          radio.checked = true;
          closeStudy();
        } else if (window.openWorkspace) {
          window.openWorkspace({ m: note.useMethod });
        }
      };
    }

    const pracBtn = document.getElementById('practiceThisTopicBtn');
    if (pracBtn) {
      pracBtn.onclick = () => {
        if (window.VoiceSystem) window.VoiceSystem.stop();
        document.querySelectorAll('.study-algo-btn').forEach(b => b.classList.remove('active'));
        document.getElementById('startQuizBtn')?.classList.add('active');
        showQuiz(note.quizTopic || 'all');
      };
    }

    const listenBtn = document.getElementById('listenNoteBtn');
    if (listenBtn) {
      listenBtn.textContent = '🔊 Read Note Aloud';
      listenBtn.classList.remove('is-speaking');
      listenBtn.onclick = () => {
        if (window.VoiceSystem && window.VoiceSystem.isSpeaking()) {
          window.VoiceSystem.stop();
          listenBtn.textContent = '🔊 Read Note Aloud';
          listenBtn.classList.remove('is-speaking');
        } else if (window.VoiceSystem) {
          listenBtn.textContent = '⏹ Stop Listening';
          listenBtn.classList.add('is-speaking');

          // Extract viva tips and key facts for pedagogical voice summary
          const tips = Array.from(document.querySelectorAll('#noteContent .viva-tip'))
            .map(el => el.textContent.trim())
            .filter(Boolean)
            .join('. ');

          const speech = `${note.title}. ${note.subtitle || ''}. Key Viva Tips: ${tips || 'Review algorithm construction and table conflict rules.'}`;

          window.VoiceSystem.speak(speech, () => {
            listenBtn.textContent = '🔊 Read Note Aloud';
            listenBtn.classList.remove('is-speaking');
          });
        }
      };
    }
  }

  function showQuiz(topicId = null) {
    inQuiz = true;
    if (topicId) activeTopic = topicId;
    document.getElementById('studyNotesView').style.display = 'none';
    document.getElementById('studyQuizView').style.display  = 'block';
    wireQuizFilters();
    renderQuiz();
  }

  function getFilteredQuestions() {
    return QUESTIONS.filter(q => {
      const topicOk = activeTopic === 'all' || q.topic === activeTopic;
      const modeOk  = activeMode === 'all' || q.type === activeMode;
      return topicOk && modeOk;
    });
  }

  function normStr(s) {
    return String(s || '')
      .trim()
      .replace(/→|=>/g, '->')
      .replace(/[·•]/g, '.')
      .replace(/ε/g, 'e')
      .replace(/\bepsilon\b/gi, 'e')
      .replace(/[′’`]/g, "'")
      .replace(/\s+/g, '');
  }

  function normConflict(s) {
    return String(s || '')
      .trim()
      .toLowerCase()
      .replace(/\bconflict\b/g, '')
      .replace(/[^a-z]/g, '');
  }

  function splitItems(s) {
    return String(s || '')
      .split(/[,;\n]+/)
      .map(part => normStr(part))
      .filter(Boolean);
  }

  function checkPracticeAnswer(q, rawInput) {
    const cleaned = String(rawInput || '').trim();
    if (!cleaned) return false;

    if (q.checkType === 'set') {
      const stripped = cleaned.replace(/[{}()\[\]]/g, '');
      const userToks = stripped
        .split(/[\s,;]+/)
        .map(t => normStr(t))
        .filter(Boolean);
      const userSet = new Set(userToks);
      const expSet  = new Set(q.expected.map(t => normStr(t)));
      if (userSet.size !== expSet.size) return false;
      for (const item of expSet) {
        if (!userSet.has(item)) return false;
      }
      return true;
    }

    if (q.checkType === 'item_set') {
      const userSet = new Set(splitItems(cleaned));
      const expSet  = new Set(q.requiredParts.map(t => normStr(t)));
      if (userSet.size !== expSet.size) return false;
      for (const item of expSet) {
        if (!userSet.has(item)) return false;
      }
      return true;
    }

    if (q.checkType === 'conflict') {
      const u = normConflict(cleaned);
      return q.acceptedAnswers.some(ans => normConflict(ans) === u);
    }

    if (q.checkType === 'exact_norm') {
      const u = normStr(cleaned);
      return q.acceptedAnswers.some(ans => normStr(ans) === u);
    }

    if (q.checkType === 'contains_all') {
      const u = normStr(cleaned);
      return q.requiredParts.every(part => u.includes(normStr(part)));
    }

    return false;
  }

  function topicLabel(topicId) {
    return (TOPICS.find(t => t.id === topicId) || {}).label || topicId;
  }

  function renderQuiz() {
    const container = document.getElementById('quizContainer');
    if (!container) return;
    results = {};

    const list = getFilteredQuestions();
    if (!list.length) {
      container.innerHTML = '<div class="viz-empty">No questions match this filter.</div>';
      return;
    }

    let html = `<div class="quiz-summary-strip">
      <span>Showing <strong>${list.length}</strong> questions (${list.filter(x => x.type === 'mcq').length} MCQs · ${list.filter(x => x.type === 'practice').length} Practice)</span>
      <span id="quizLiveProgress">Answered: 0 / ${list.length}</span>
    </div>`;

    list.forEach((q, qi) => {
      const typeTag = q.type === 'mcq'
        ? '<span class="qtype-badge qtype-mcq">MCQ</span>'
        : '<span class="qtype-badge qtype-prac">✍️ Practice Problem</span>';

      if (q.type === 'mcq') {
        html += `<div class="quiz-card" id="qcard_${q.id}">
          <div class="quiz-card-top">
            <div class="quiz-num">Question ${qi + 1} <span>of ${list.length} · ${topicLabel(q.topic)}</span></div>
            ${typeTag}
          </div>
          <div class="quiz-question">${q.q}</div>
          <div class="quiz-options">
            ${q.opts.map((opt, oi) => `
              <button class="quiz-opt" data-qid="${q.id}" data-oi="${oi}">
                <span class="quiz-opt-letter">${'ABCD'[oi]}</span>
                <span>${opt}</span>
              </button>`).join('')}
          </div>
          <div class="quiz-feedback" id="qfb_${q.id}" style="display:none"></div>
          <div class="quiz-vipa" id="qvipa_${q.id}" style="display:none">💡 ${q.vipa}</div>
        </div>`;
      } else {
        html += `<div class="quiz-card practice-card" id="qcard_${q.id}">
          <div class="quiz-card-top">
            <div class="quiz-num">Question ${qi + 1} <span>of ${list.length} · ${topicLabel(q.topic)}</span></div>
            ${typeTag}
          </div>
          <div class="quiz-question">${q.q}</div>
          ${q.grammar ? `<pre class="practice-grammar">${q.grammar}</pre>` : ''}
          <div class="practice-input-row">
            <input type="text" class="practice-input mono" id="pinput_${q.id}" placeholder="${q.placeholder || 'Type your answer...'}" autocomplete="off"/>
            <button class="practice-check-btn" data-check-qid="${q.id}">✓ Check Answer</button>
          </div>
          <div class="practice-helper-row">
            <button class="practice-aux-btn" data-hint-qid="${q.id}">💡 Show Hint</button>
            <button class="practice-aux-btn" data-sol-qid="${q.id}">📖 Reveal Solution</button>
          </div>
          <div class="practice-hint-box" id="phint_${q.id}" style="display:none">💡 <strong>Hint:</strong> ${q.hint}</div>
          <div class="quiz-feedback" id="qfb_${q.id}" style="display:none"></div>
          <pre class="practice-solution-box" id="psol_${q.id}" style="display:none">${q.solution}</pre>
        </div>`;
      }
    });

    html += '<div class="quiz-score-box" id="quizScore" style="display:none"></div>';
    container.innerHTML = html;

    // Wire MCQ clicks
    container.querySelectorAll('.quiz-opt').forEach(btn => {
      btn.addEventListener('click', () => {
        const qid = btn.dataset.qid;
        const oi = Number(btn.dataset.oi);
        if (results[qid] !== undefined) return;
        const q = list.find(x => x.id === qid);
        const correct = oi === q.ans;
        results[qid] = correct;

        const card = document.getElementById(`qcard_${qid}`);
        card.querySelectorAll('.quiz-opt').forEach((b, i) => {
          b.disabled = true;
          if (i === q.ans) b.classList.add('quiz-correct');
          if (i === oi && !correct) b.classList.add('quiz-wrong');
        });

        const fb = document.getElementById(`qfb_${qid}`);
        fb.style.display = 'block';
        fb.className = 'quiz-feedback ' + (correct ? 'fb-correct' : 'fb-wrong');
        fb.innerHTML = correct ? '✓ Correct!' : '✗ Incorrect — see the highlighted answer above.';
        document.getElementById(`qvipa_${qid}`).style.display = 'block';

        updateProgress(list);
      });
    });

    // Wire Practice Check buttons + Enter key
    container.querySelectorAll('[data-check-qid]').forEach(btn => {
      const qid = btn.dataset.checkQid;
      const inputEl = document.getElementById(`pinput_${qid}`);
      const runCheck = () => {
        const q = list.find(x => x.id === qid);
        const ok = checkPracticeAnswer(q, inputEl.value);
        results[qid] = ok;
        const fb = document.getElementById(`qfb_${qid}`);
        fb.style.display = 'block';
        fb.className = 'quiz-feedback ' + (ok ? 'fb-correct' : 'fb-wrong');
        fb.innerHTML = ok
          ? '✓ Excellent! Your answer is correct.'
          : '✗ Not quite — check the hint or try again, or click "Reveal Solution".';
        if (ok) {
          document.getElementById(`psol_${qid}`).style.display = 'block';
        }
        updateProgress(list);
      };
      btn.addEventListener('click', runCheck);
      inputEl?.addEventListener('keydown', e => { if (e.key === 'Enter') runCheck(); });
    });

    // Wire Hint & Reveal Solution buttons
    container.querySelectorAll('[data-hint-qid]').forEach(btn => {
      btn.addEventListener('click', () => {
        const box = document.getElementById(`phint_${btn.dataset.hintQid}`);
        if (box) box.style.display = box.style.display === 'none' ? 'block' : 'none';
      });
    });
    container.querySelectorAll('[data-sol-qid]').forEach(btn => {
      btn.addEventListener('click', () => {
        const qid = btn.dataset.solQid;
        const box = document.getElementById(`psol_${qid}`);
        if (box) box.style.display = 'block';
        if (results[qid] === undefined) {
          results[qid] = false;
          updateProgress(list);
        }
      });
    });
  }

  function updateProgress(list) {
    const answered = Object.keys(results).length;
    const progEl = document.getElementById('quizLiveProgress');
    if (progEl) progEl.textContent = `Answered: ${answered} / ${list.length}`;
    if (answered === list.length) showScore(list);
  }

  function showScore(list) {
    const correct = list.filter(q => results[q.id] === true).length;
    const pct = Math.round((correct / Math.max(list.length, 1)) * 100);
    const scoreEl = document.getElementById('quizScore');
    scoreEl.style.display = 'block';
    scoreEl.innerHTML = `
      <div class="score-ring">
        <div class="score-ring-inner">
          <div class="score-pct">${pct}%</div>
          <div class="score-fraction">${correct}/${list.length}</div>
        </div>
      </div>
      <div class="score-label">${pct >= 80 ? '🎉 Excellent mastery!' : pct >= 60 ? '👍 Good progress!' : '📖 Review the notes & try again!'}</div>
      <button class="retake-btn" onclick="StudyModule.retakeQuiz()">↺ Retake This Set</button>`;
    scoreEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function retakeQuiz() { renderQuiz(); }

  function closeStudy() {
    if (window.VoiceSystem) window.VoiceSystem.stop();
    document.getElementById('studyPage').style.display = 'none';
    document.getElementById('pageMain').style.display  = 'block';
    if (window.ensureVisibleView) window.ensureVisibleView();
  }

  function openStudy() {
    document.getElementById('pageMain').style.display  = 'none';
    document.getElementById('studyPage').style.display = 'flex';
    init();
  }

  return { init, retakeQuiz, openStudy, closeStudy, checkPracticeAnswer, QUESTIONS };
})();

if (typeof window !== 'undefined') {
  window.StudyModule = StudyModule;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = StudyModule;
}
