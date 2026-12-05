# ⚡ Parser Analyzer
### Interactive 3D Parsing Visualizer & Compiler Design Learning Engine

[![Python](https://img.shields.io/badge/Python-3.10%2B-blue.svg?logo=python&logoColor=white)](https://www.python.org/)
[![Flask](https://img.shields.io/badge/Flask-Backend-black.svg?logo=flask)](https://flask.palletsprojects.com/)
[![Three.js](https://img.shields.io/badge/Three.js-r128-orange.svg?logo=three.js&logoColor=white)](https://threejs.org/)
[![Tests](https://img.shields.io/badge/Tests-10%2F10%20Passing-brightgreen.svg)]()
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Parser Analyzer** is an interactive, educational web application and parsing engine built from scratch in pure Python (Flask backend) and vanilla JavaScript / Three.js (frontend).

Designed specifically for compiler construction and formal language courses, it implements all parsing algorithms from first principles—with **zero third-party parsing libraries** (no PLY, no ANTLR, no Lark).

**GitHub Repository:** [https://github.com/komal-arain/parser-analyzer-compiler-construction](https://github.com/komal-arain/parser-analyzer-compiler-construction)

---

## 🌟 Key Features

### 1. Interactive 3D & 2D Experience
- **3D Parser Hierarchy Constellation (Three.js)**: Displays the compiler parsing family tree in live 3D space:
  - **Top-Down (Cyan)**: Recursive Descent, LL(1)
  - **Bottom-Up (Amber)**: Operator Precedence, LR(0), SLR(1)
- **3D / 2D Live Parse Tree Construction**: Step-by-step animated tree build matching the exact derivation of the input string.
- **3D / 2D LR DFA State Machine**: 3D interactive graph of canonical LR item sets ($I_0 \dots I_n$) with directional transition arrows, terminal/non-terminal badges, and click-to-inspect item sets.
- **Organic Design System**: Border-free canvas layout and dual-theme engine (Dark mode & Daylight high-contrast mode).

### 2. Immediate Parse Verdict Banner
- **Directly Below Analyze Button**: Instant evaluation displaying:
  - `✓ CAN PARSE: YES` or `✗ CANNOT PARSE: NO` with exact viva reasoning.
  - `✓ Input String ACCEPTED (in N steps)` or `✗ Input String REJECTED (Syntax error diagnostics)`.
  - **1-Click Viva Recommendation**: Automatically recommends compatible alternative algorithms (e.g., switching from left-recursive Recursive Descent to bottom-up SLR(1)).

### 3. Comprehensive Parser Engine (Pure Python From Scratch)
- **Grammar Diagnostics & Transformations**:
  - Immediate and indirect Left Recursion elimination with side-by-side diff.
  - Left Factoring for common prefixes.
- **Mathematical Sets with Step Derivations**:
  - FIRST & FOLLOW sets with derivation steps.
  - LEADING & TRAILING sets for operator precedence grammars.
- **Parsing Tables & Conflict Highlighting**:
  - LL(1) parsing table with FIRST/FIRST and FIRST/FOLLOW conflict identification.
  - Operator Precedence relation matrix ($<\cdot, \doteq, \cdot>$).
  - LR(0) and SLR(1) ACTION/GOTO tables with Shift/Reduce ($S/R$) and Reduce/Reduce ($R/R$) flags.

### 4. Live Grammar Stack Visualizer
- Visualizes the actual parser stack step-by-step.
- Clearly displays pushed elements and popped items (`POP ↑` indicators).
- Real-time remaining input buffer tracking and step-by-step playback controls (⏮, ◀, ▶, ⏭, auto-play, speed levels `0.5×` to `2×`).

### 5. Web Speech Voice Narration System
- Integrated browser SpeechSynthesis with natural compiler pronunciation:
  - Reads productions naturally (e.g., `E -> E + T` spoken as *"E derives E plus T"*).
  - Automatically speaks the analysis verdict aloud upon completion.
  - Live audio step-by-step walkthrough of parse actions.
  - `🔊 Read Note Aloud` button on study guide topics for viva revision.

### 6. Study Hub, Topic Quizzes & Practice Problems
- Complete revision notes covering Top-Down and Bottom-Up algorithms.
- Viva preparation questions with instant explanations.
- User-selectable topic quizzes with both Multiple-Choice Questions and interactive grammar practice problems.

---

## 🚀 Quick Start & Setup

### Prerequisites
- Python 3.10+ (tested on Python 3.10, 3.12, 3.14)

### 1. Clone the Repository
```bash
git clone https://github.com/komal-arain/parser-analyzer-compiler-construction.git
cd parser-analyzer-compiler-construction
```

### 2. Install Dependencies
```bash
pip install flask pytest
```

### 3. Run the Application
```powershell
.\run.ps1
# or double-click run.bat
# or directly with python:
python app.py
```

### 4. Open in Browser
Visit [http://localhost:5000](http://localhost:5000)

---

## 🧪 Running Automated Tests

Run the full pytest suite:
```bash
pytest -v
```

The 10 unit tests verify:
- FIRST and FOLLOW set calculations on arithmetic grammars.
- Left recursion elimination and left factoring.
- LL(1) table construction and conflict detection.
- SLR(1) ACTION/GOTO table construction and parsing simulation.
- Operator precedence relation matrix and handle reductions.
- Recursive descent backtrack simulation.
- REST API endpoints (`/api/analyze`, `/api/presets`).

---

## 📂 Project Structure

```text
├── app.py                      # Flask REST API server and routes
├── parser_engine/              # Pure Python parsing algorithms (from scratch)
│   ├── __init__.py
│   ├── grammar.py              # Grammar model, tokenizer, left recursion & factoring
│   ├── first_follow.py         # FIRST & FOLLOW sets with derivation steps
│   ├── leading_trailing.py     # LEADING, TRAILING & precedence relations
│   ├── ll1.py                  # LL(1) table, conflict detector & simulator
│   ├── recursive_descent.py    # Recursive descent tracer & call stack
│   ├── operator_precedence.py  # Bottom-up operator precedence simulator
│   ├── lr.py                   # LR(0) items, closure, GOTO, DFA, SLR(1) table & tracer
│   └── analyzer.py             # Master coordinator & compatibility report engine
├── templates/
│   └── index.html              # Frontend layout and markup
├── static/
│   ├── css/
│   │   └── style.css           # Design system, themes, and animations
│   └── js/
│       ├── three_visualizer.js # Three.js 3D Constellation, 3D Tree & 3D DFA
│       ├── study.js            # Study notes, topic quizzes & interactive practice
│       └── app.js              # State management, voice system & trace player
├── tests/
│   └── test_parsers.py         # Comprehensive pytest verification suite
└── README.md                   # Documentation and viva guide
```
├── parser_engine/              # Pure Python parsing algorithms (from scratch)
│   ├── __init__.py
│   ├── grammar.py              # Grammar model, tokenizer, left recursion & factoring
│   ├── first_follow.py         # FIRST & FOLLOW sets with derivation steps
│   ├── leading_trailing.py     # LEADING, TRAILING & precedence relations
│   ├── ll1.py                  # LL(1) table, conflict detector & simulator
│   ├── recursive_descent.py    # Recursive descent tracer & call stack
│   ├── operator_precedence.py  # Bottom-up operator precedence simulator
│   ├── lr.py                   # LR(0) items, closure, GOTO, DFA, SLR(1) table & tracer
│   └── analyzer.py             # Master coordinator & compatibility report engine
├── templates/
│   └── index.html              # Frontend layout and markup
├── static/
│   ├── css/
│   │   └── style.css           # Modern design system, themes, and animations
│   └── js/
│       ├── three_visualizer.js # Three.js 3D Constellation, 3D Tree & 3D DFA
│       ├── study.js            # Web Speech narration, Study notes & 5-question quiz
│       └── app.js              # Application state, UI events, CSV exports & player
├── tests/
│   └── test_parsers.py         # Comprehensive pytest verification suite
└── README.md                   # Documentation and viva guide
```

---

## Viva & Exam Preparation Guide

### Quick Answers for Your Viva:
1. **Why can't an LL(1) parser handle left-recursive grammars?**
   - In a production like $E \to E + T \mid T$, $\text{FIRST}(E + T)$ contains all terminals in $\text{FIRST}(E)$, which includes $\text{FIRST}(T)$. Thus, the cell $M[E, \text{id}]$ receives both productions, causing an unsolvable **FIRST/FIRST conflict**.
2. **How does SLR(1) resolve LR(0) Shift/Reduce conflicts?**
   - LR(0) places reduce actions across all terminal columns unconditionally. SLR(1) looks ahead and only places reduce $A \to \alpha$ under terminals $a \in \text{FOLLOW}(A)$. If the terminal causing the shift is not in $\text{FOLLOW}(A)$, the conflict is resolved.
3. **What makes a grammar an Operator Grammar?**
   - It contains no $\epsilon$ (empty) productions and no adjacent non-terminals (e.g., $A \to B C$ is forbidden). Precedence relations ($< \cdot, \doteq, \cdot >$) are defined strictly between terminals.
4. **What is a Handle in bottom-up parsing?**
   - A handle is a substring that matches the right-hand side of a production rule, and whose reduction represents one step along the reverse of a rightmost derivation.
