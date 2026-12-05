# ⚡ Parser Analyzer
### Interactive 3D Parsing Visualizer & Compiler Design Learning Engine

[![Python](https://img.shields.io/badge/Python-3.10%2B-blue.svg?logo=python&logoColor=white)](https://www.python.org/)
[![Flask](https://img.shields.io/badge/Flask-Backend-black.svg?logo=flask)](https://flask.palletsprojects.com/)
[![Three.js](https://img.shields.io/badge/Three.js-r128-orange.svg?logo=three.js&logoColor=white)](https://threejs.org/)
[![Tests](https://img.shields.io/badge/Tests-10%2F10%20Passing-brightgreen.svg)]()
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Parser Analyzer** is an interactive, educational web application and parsing engine built from scratch in pure Python (Flask backend) and vanilla JavaScript / Three.js (frontend).

Designed specifically for compiler construction and formal language courses, it implements all parsing algorithms from first principles—with **zero third-party parsing libraries** (no PLY, no ANTLR, no Lark).

**GitHub Repository:** [SidraSheenoOfficial/Parser-Analyzer](https://github.com/SidraSheenoOfficial/Parser-Analyzer)

---

## 🌟 Key Features

### 1. Interactive 3D & 2D Experience
- **3D Parser Hierarchy Constellation (Three.js)**: Displays the compiler parsing family tree in live 3D space:
  - **Top-Down (Cyan)**: Recursive Descent, LL(1)
  - **Bottom-Up (Amber)**: Operator Precedence, LR(0), SLR(1)
- **3D / 2D Live Parse Tree Construction**: Step-by-step animated tree build matching the exact derivation of the input string.
- **3D / 2D LR DFA State Machine**: Interactive graph of canonical LR item sets with directional transition arrows and click-to-inspect item sets.
- **Organic Design System**: Border-free canvas layout and dual-theme engine (Dark mode & Daylight high-contrast mode).

### 2. Immediate Parse Verdict Banner
- Instant evaluation displaying:
  - `✓ CAN PARSE: YES` or `✗ CANNOT PARSE: NO` with viva reasoning.
  - Input string acceptance or rejection with syntax error diagnostics.
  - **1-Click Viva Recommendation**: Recommends compatible alternative algorithms.

### 3. Comprehensive Parser Engine (Pure Python From Scratch)
- **Grammar Diagnostics & Transformations**:
  - Immediate and indirect Left Recursion elimination.
  - Left Factoring for common prefixes.
- **Mathematical Sets with Step Derivations**:
  - FIRST & FOLLOW sets.
  - LEADING & TRAILING sets.
- **Parsing Tables & Conflict Highlighting**:
  - LL(1) parsing table and conflict identification.
  - Operator Precedence relation matrix.
  - LR(0) and SLR(1) ACTION/GOTO tables with conflict detection.

### 4. Live Grammar Stack Visualizer
- Step-by-step parser stack visualization.
- Pushed elements and popped items.
- Real-time remaining input buffer tracking.
- Playback controls, auto-play and speed levels from `0.5×` to `2×`.

### 5. Web Speech Voice Narration System
- Browser SpeechSynthesis integration.
- Natural pronunciation of grammar productions.
- Automatic analysis verdict narration.
- Live step-by-step audio walkthrough.
- Read Note Aloud feature for viva revision.

### 6. Study Hub, Topic Quizzes & Practice Problems
- Complete revision notes covering Top-Down and Bottom-Up algorithms.
- Viva preparation questions with explanations.
- Multiple-choice quizzes and interactive grammar practice problems.

---

## 🚀 Quick Start & Setup

### Prerequisites
- Python 3.10+

### 1. Clone the Repository

```bash
git clone https://github.com/SidraSheenoOfficial/Parser-Analyzer.git
cd Parser-Analyzer
```

### 2. Install Dependencies

```bash
pip install flask pytest
```

### 3. Run the Application

```powershell
.\run.ps1
```

Or use:

```powershell
python app.py
```

You can also double-click `run.bat`.

### 4. Open in Browser

Visit: http://localhost:5000

---

## 🧪 Running Automated Tests

Run the full pytest suite:

```bash
pytest -v
```

The 10 unit tests verify:
- FIRST and FOLLOW set calculations.
- Left recursion elimination and left factoring.
- LL(1) table construction and conflict detection.
- SLR(1) ACTION/GOTO table construction and parsing simulation.
- Operator precedence relations and handle reductions.
- Recursive descent backtrack simulation.
- REST API endpoints (`/api/analyze`, `/api/presets`).

---

## 📂 Project Structure

```text
Parser-Analyzer/
├── app.py
├── parser_engine/
│   ├── __init__.py
│   ├── grammar.py
│   ├── first_follow.py
│   ├── leading_trailing.py
│   ├── ll1.py
│   ├── recursive_descent.py
│   ├── operator_precedence.py
│   ├── lr.py
│   └── analyzer.py
├── templates/
│   └── index.html
├── static/
│   ├── css/
│   │   └── style.css
│   └── js/
│       ├── three_visualizer.js
│       ├── study.js
│       └── app.js
├── tests/
│   └── test_parsers.py
├── run.ps1
├── run.bat
├── README.md
└── LICENSE
```

---

## 📚 Viva & Exam Preparation Guide

### Quick Answers for Your Viva

**1. Why can't an LL(1) parser handle left-recursive grammars?**

An LL(1) parser cannot directly handle left recursion because it can cause infinite recursive calls. Left recursion must be eliminated before applying LL(1) parsing.

**2. How does SLR(1) resolve LR(0) Shift/Reduce conflicts?**

LR(0) places reduce actions across all terminal columns. SLR(1) uses FOLLOW sets to restrict reduce actions to valid lookahead terminals, potentially resolving conflicts.

**3. What makes a grammar an Operator Grammar?**

An operator grammar contains no epsilon productions and no adjacent non-terminals on the right-hand side of a production.

**4. What is a Handle in Bottom-Up Parsing?**

A handle is a substring matching the right-hand side of a production whose reduction represents one step in the reverse of a rightmost derivation.
