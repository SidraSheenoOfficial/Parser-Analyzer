"""
Parser Analyzer - Flask Web Application
Serves the local interactive web interface and REST API endpoints.
"""

import time
from flask import Flask, render_template, request, jsonify
from parser_engine.analyzer import run_full_analysis
from parser_engine.grammar import parse_grammar_text
from parser_engine.first_follow import FirstFollow
from parser_engine.ll1 import LL1Parser
from parser_engine.recursive_descent import RecursiveDescentParser
from parser_engine.operator_precedence import OperatorPrecedenceParser
from parser_engine.lr import LREngine
from parser_engine.clr_lalr import CLR1Engine, LALR1Engine
from parser_engine.leading_trailing import OperatorPrecedenceEngine
from parser_engine.grammar import check_left_recursion, check_left_factoring

app = Flask(__name__, static_folder="static", template_folder="templates")


PRESET_GRAMMARS = {
    "expr_ll1": {
        "title": "LL(1) Friendly Expression",
        "description": "Deterministic LL(1) expression grammar with right-recursive rules and ε-productions.",
        "grammar": "E -> T X\nX -> + T X | e\nT -> F Y\nY -> * F Z | e\nZ -> Y\nF -> ( E ) | id",
        "default_input": "id + id * id",
        "valid_inputs": ["id + id * id", "( id + id ) * id"],
        "invalid_inputs": ["id + * id", "+ id"],
        "recommended_method": "ll1"
    },
    "expr_classic": {
        "title": "Left-Recursive Arithmetic Expression",
        "description": "Standard expression grammar with operator precedence (+, *). Left-recursive, non-LL(1), deterministic SLR(1).",
        "grammar": "E -> E + T | T\nT -> T * F | F\nF -> ( E ) | id",
        "default_input": "id + id * id",
        "valid_inputs": ["id + id * id", "( id )"],
        "invalid_inputs": ["id + +", "* id"],
        "recommended_method": "slr1"
    },
    "lalr_not_slr": {
        "title": "LALR(1) but Not SLR(1)",
        "description": "Dragon Book assignment grammar: SLR(1) has a Shift/Reduce conflict on '=', while LALR(1) and CLR(1) have 0 conflicts.",
        "grammar": "S -> L = R | R\nL -> * R | id\nR -> L",
        "default_input": "id = * id",
        "valid_inputs": ["id = * id", "* id = id", "id"],
        "invalid_inputs": ["= id", "id = ="],
        "recommended_method": "lalr1"
    },
    "clr_not_lalr": {
        "title": "CLR(1) but Not LALR(1)",
        "description": "LALR(1) merges states and creates a Reduce/Reduce conflict; CLR(1) keeps lookaheads separate with 0 conflicts.",
        "grammar": "S -> a A d | b B d | a B e | b A e\nA -> c\nB -> c",
        "default_input": "a c d",
        "valid_inputs": ["a c d", "b c e", "a c e", "b c d"],
        "invalid_inputs": ["a d", "c"],
        "recommended_method": "clr1"
    },
    "rr_conflict": {
        "title": "Reduce / Reduce Conflict",
        "description": "Ambiguous grammar where A -> a and B -> a compete to reduce on '$'.",
        "grammar": "S -> A | B\nA -> a\nB -> a",
        "default_input": "a",
        "valid_inputs": ["a"],
        "invalid_inputs": ["a a", ""],
        "recommended_method": "lr0"
    },
    "dangling_else": {
        "title": "Dangling Else (Ambiguous / S-R Conflict)",
        "description": "Classic ambiguous statement grammar. Demonstrates Shift/Reduce conflict where 'e' (else) can bind to inner or outer 'i'.",
        "grammar": "S -> i S | i S e S | a",
        "default_input": "i i a e a",
        "valid_inputs": ["i i a e a", "i a", "a"],
        "invalid_inputs": ["e a", "i"],
        "recommended_method": "slr1"
    },
    "nullable_eps": {
        "title": "Nullable / Epsilon Propagation",
        "description": "Grammar with three nullable non-terminals (A, B, C) deriving ε. Tests multi-symbol FIRST/FOLLOW propagation and empty input.",
        "grammar": "S -> A B C\nA -> a | e\nB -> b | e\nC -> c | e",
        "default_input": "a b c",
        "valid_inputs": ["a b c", "b", ""],
        "invalid_inputs": ["c a", "a a"],
        "recommended_method": "ll1"
    },
    "indirect_lr": {
        "title": "Indirect Left Recursion",
        "description": "Indirect cycle S -> A a and A -> S d alongside immediate left recursion A -> A c.",
        "grammar": "S -> A a | b\nA -> A c | S d | e",
        "default_input": "b d a",
        "valid_inputs": ["b", "b d a", "a"],
        "invalid_inputs": ["d", "c"],
        "recommended_method": "slr1"
    },
    "common_prefix": {
        "title": "Common Prefix (Needs Left Factoring)",
        "description": "Shared prefix 'a' causes a FIRST/FIRST conflict in LL(1), while LR(0) handles it without conflicts.",
        "grammar": "S -> a b | a c",
        "default_input": "a b",
        "valid_inputs": ["a b", "a c"],
        "invalid_inputs": ["a", "b c"],
        "recommended_method": "lr0"
    },
    "balanced_parens": {
        "title": "Balanced Parentheses",
        "description": "LR(0) has a Shift/Reduce conflict on S -> e, while SLR(1) resolves it cleanly via FOLLOW(S).",
        "grammar": "S -> ( S ) S | e",
        "default_input": "( ( ) ) ( )",
        "valid_inputs": ["( ( ) ) ( )", "( ( ) )", ""],
        "invalid_inputs": ["( )", ") (", "("],
        "recommended_method": "slr1"
    },
    "palindromes": {
        "title": "Palindromes (Ambiguous CFG)",
        "description": "Context-free palindrome grammar; ambiguous for deterministic LR/LL tables, handled by Earley fallback.",
        "grammar": "S -> a S a | b S b | a | b | e",
        "default_input": "a b a",
        "valid_inputs": ["a b a", "a b b a", ""],
        "invalid_inputs": ["a b", "a a b"],
        "recommended_method": "slr1"
    },
    "statements": {
        "title": "Imperative Statements",
        "description": "Mini-language statements (assignment, if, while, blocks) with left-recursive expressions.",
        "grammar": "S -> id = E ; | if ( E ) S | while ( E ) S | { L }\nL -> S L | e\nE -> E + T | T\nT -> id | num",
        "default_input": "if ( id ) { id = num ; }",
        "valid_inputs": ["if ( id ) { id = num ; }", "id = id + num ;"],
        "invalid_inputs": ["if id )", "id = ;"],
        "recommended_method": "slr1"
    },
    "sr_conflict": {
        "title": "Shift/Reduce Conflict (Ambiguous Expr)",
        "description": "Ambiguous expression grammar generating Shift/Reduce conflicts on '+' and '*' in LR(0)/SLR(1)/LALR(1)/CLR(1).",
        "grammar": "E -> E + E | E * E | id",
        "default_input": "id + id * id",
        "valid_inputs": ["id + id * id"],
        "invalid_inputs": ["id + * id"],
        "recommended_method": "lr0"
    }
}


QUIZ_QUESTIONS = [
    {
        "id": 1,
        "topic": "FIRST & FOLLOW Sets",
        "question": "For the production A -> α B β, when is FIRST(β) \\ {ε} added to FOLLOW(B)?",
        "options": [
            "Only when β is empty",
            "Always, whenever a non-terminal B is followed by a symbol sequence β",
            "Only when α is nullable",
            "Only when A is the start symbol"
        ],
        "answer_index": 1,
        "explanation": "By Rule 2 of FOLLOW computation, in any rule A -> α B β, whatever can appear first in β (except ε) immediately follows B in sentential forms.",
        "viva_tip": "Remember: FOLLOW sets never contain ε (epsilon). They only contain terminals and the input endmarker ($)."
    },
    {
        "id": 2,
        "topic": "LL(1) Condition",
        "question": "Why can an immediate left-recursive grammar (e.g. E -> E + T | T) NEVER be LL(1)?",
        "options": [
            "Because LL(1) cannot handle more than two non-terminals",
            "Because FIRST(E + T) and FIRST(T) share identical terminals, creating multiple productions in table cell M[E, id]",
            "Because left recursion requires bottom-up stacks",
            "Because ε-productions are mandatory in LL(1)"
        ],
        "answer_index": 1,
        "explanation": "Because E -> E + T starts with E, FIRST(E + T) contains everything in FIRST(E), which includes FIRST(T). Hence M[E, a] will contain both 'E -> E + T' and 'E -> T' for every a in FIRST(T), creating a fatal FIRST/FIRST conflict.",
        "viva_tip": "Viva rule of thumb: If a grammar is left-recursive, immediately state to the examiner that it cannot be LL(1)."
    },
    {
        "id": 3,
        "topic": "Operator Precedence",
        "question": "Which of the following is strictly FORBIDDEN in an Operator Grammar?",
        "options": [
            "Parentheses ( and )",
            "More than 3 productions",
            "Two adjacent non-terminals (e.g. A -> B C) and ε-productions",
            "Recursive rules"
        ],
        "answer_index": 2,
        "explanation": "An Operator Grammar requires that: 1) No production body contains ε, and 2) No two non-terminals appear consecutively on the right-hand side.",
        "viva_tip": "Operator Precedence relations are defined strictly between TERMINALS, which is why adjacent non-terminals are disallowed."
    },
    {
        "id": 4,
        "topic": "LR(0) vs SLR(1)",
        "question": "How does SLR(1) resolve Shift/Reduce conflicts present in LR(0)?",
        "options": [
            "By looking ahead at FOLLOW(A) and only placing reduction A -> α in columns belonging to FOLLOW(A)",
            "By eliminating left recursion in the grammar",
            "By converting the parser into a top-down model",
            "By deleting duplicate states in the DFA"
        ],
        "answer_index": 0,
        "explanation": "LR(0) places reductions across ALL terminals indiscriminately. SLR(1) restricts reduction A -> α to only those terminals that can legitimately follow A (FOLLOW(A)), avoiding conflicts with shifts on other terminals.",
        "viva_tip": "S in SLR stands for 'Simple' LR. It uses LR(0) states but adds 1-symbol lookahead via FOLLOW sets."
    },
    {
        "id": 5,
        "topic": "LR Parser Conflicts",
        "question": "What is a 'Reduce/Reduce Conflict' in an LR parser state?",
        "options": [
            "When the parser cannot decide whether to push or pop a token",
            "When a state contains two completed items [A -> α .] and [B -> β .] competing for the same lookahead terminal",
            "When the input string ends unexpectedly",
            "When the stack has too many states"
        ],
        "answer_index": 1,
        "explanation": "A Reduce/Reduce conflict occurs when a state has completed items for two different productions and both want to reduce on the same lookahead symbol.",
        "viva_tip": "Reduce/Reduce conflicts almost always indicate an ambiguous grammar or poor grammar design."
    }
]


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/workspace")
def workspace():
    return render_template("workspace.html")


@app.route("/api/presets", methods=["GET"])
def get_presets():
    return jsonify({"presets": PRESET_GRAMMARS})


@app.route("/api/quiz", methods=["GET"])
def get_quiz():
    return jsonify({"questions": QUIZ_QUESTIONS})


@app.route("/api/analyze", methods=["POST"])
def analyze():
    data = request.get_json(silent=True) or {}
    grammar_text = data.get("grammar", "")
    input_text = data.get("input", "")
    method = data.get("method", "slr1")

    if not grammar_text.strip():
        return jsonify({"error": "Please enter or paste a grammar."}), 400

    report = run_full_analysis(grammar_text, input_text, method=method)
    if "error" in report:
        return jsonify({"error": report["error"]}), 400

    return jsonify(report)


@app.route("/api/compare", methods=["POST"])
def compare_parsers():
    """
    Runs all 7 parsers on the given grammar + input and returns a comparison matrix.
    Each entry has: method, strategy, grammar_status, grammar_reason, input_verdict, steps, time_ms
    """
    data = request.get_json(silent=True) or {}
    grammar_text = data.get("grammar", "")
    input_text = data.get("input", "")

    if not grammar_text.strip():
        return jsonify({"error": "Please enter or paste a grammar."}), 400

    try:
        grammar = parse_grammar_text(grammar_text.strip())
    except Exception as e:
        return jsonify({"error": f"Failed to parse grammar: {str(e)}"}), 400

    if not grammar.productions:
        return jsonify({"error": "No valid grammar productions found."}), 400

    first_follow = FirstFollow(grammar)
    has_lr, lr_issues = check_left_recursion(grammar)
    has_lf, lf_issues = check_left_factoring(grammar)
    _, unknown_tokens = grammar.validate_input_tokens(input_text)

    ll1_parser = LL1Parser(grammar, first_follow)
    rd_parser = RecursiveDescentParser(grammar, first_follow)
    op_engine = OperatorPrecedenceEngine(grammar)
    op_parser = OperatorPrecedenceParser(grammar)
    lr_engine = LREngine(grammar, first_follow)
    lalr1_engine = LALR1Engine(grammar, first_follow)
    clr1_engine = CLR1Engine(grammar, first_follow)

    def run_timed(fn, *args, **kwargs):
        t0 = time.perf_counter()
        if unknown_tokens:
            return {"accepted": False, "trace": [], "error_msg": unknown_tokens[0]["message"]}, 0.0
        try:
            result = fn(*args, **kwargs)
        except Exception as ex:
            result = {"accepted": False, "trace": [], "error_msg": str(ex)}
        t1 = time.perf_counter()
        return result, round((t1 - t0) * 1000, 2)

    def conflict_msg(c):
        if isinstance(c, str):
            return c
        return c.get("reason") or str(c)

    def build_row(name, strategy, compatible, reason, conflicts_list, parse_fn, *args, **kwargs):
        num_c = len(conflicts_list)
        first_c = conflict_msg(conflicts_list[0]) if num_c > 0 else (reason if not compatible else None)
        if not compatible:
            return {
                "method": name,
                "strategy": strategy,
                "grammar_status": "Conflict / Unsupported",
                "grammar_reason": reason,
                "accepted": None,
                "input_verdict": "N/A",
                "num_conflicts": num_c,
                "first_conflict": first_c,
                "steps": 0,
                "time_ms": 0.0
            }
        res, ms = run_timed(parse_fn, *args, **kwargs)
        acc = bool(res.get("accepted"))
        return {
            "method": name,
            "strategy": strategy,
            "grammar_status": "Compatible",
            "grammar_reason": "",
            "accepted": acc,
            "input_verdict": "Accepted" if acc else "Rejected",
            "num_conflicts": 0,
            "first_conflict": None,
            "steps": len(res.get("trace", [])),
            "time_ms": ms
        }

    matrix = []

    # 1. Recursive Descent
    rd_conflicts = lr_issues if has_lr else []
    matrix.append(build_row(
        "Recursive Descent", "Top-Down",
        not has_lr, "Left recursion" if has_lr else "",
        rd_conflicts, rd_parser.parse, input_text
    ))

    # 2. LL(1)
    ll1_ok = (not has_lr) and (not has_lf) and ll1_parser.is_ll1
    ll1_reason = "Left recursion" if has_lr else ("Unfactored prefix" if has_lf else (f"{len(ll1_parser.conflicts)} conflict(s)" if not ll1_parser.is_ll1 else ""))
    ll1_clist = lr_issues if has_lr else (lf_issues if has_lf else ll1_parser.conflicts)
    matrix.append(build_row(
        "LL(1)", "Top-Down",
        ll1_ok, ll1_reason,
        ll1_clist, ll1_parser.parse, input_text
    ))

    # 3. Operator Precedence
    op_ok = op_engine.is_operator_grammar and (not op_engine.has_conflicts)
    op_reason = "; ".join(op_engine.grammar_issues) if not op_engine.is_operator_grammar else (f"{len(op_engine.conflicts)} precedence conflict(s)" if op_engine.has_conflicts else "")
    op_clist = op_engine.grammar_issues if not op_engine.is_operator_grammar else op_engine.conflicts
    matrix.append(build_row(
        "Operator Precedence", "Bottom-Up",
        op_ok, op_reason,
        op_clist, op_parser.parse, input_text
    ))

    # 4. LR(0)
    matrix.append(build_row(
        "LR(0)", "Bottom-Up",
        lr_engine.is_lr0, f"{len(lr_engine.lr0_conflicts)} conflict(s)" if not lr_engine.is_lr0 else "",
        lr_engine.lr0_conflicts, lr_engine.parse, input_text, use_slr1=False
    ))

    # 5. SLR(1)
    matrix.append(build_row(
        "SLR(1)", "Bottom-Up",
        lr_engine.is_slr1, f"{len(lr_engine.slr1_conflicts)} conflict(s)" if not lr_engine.is_slr1 else "",
        lr_engine.slr1_conflicts, lr_engine.parse, input_text, use_slr1=True
    ))

    # 6. LALR(1)
    matrix.append(build_row(
        "LALR(1)", "Bottom-Up",
        lalr1_engine.is_lalr1, f"{len(lalr1_engine.lalr1_conflicts)} conflict(s)" if not lalr1_engine.is_lalr1 else "",
        lalr1_engine.lalr1_conflicts, lalr1_engine.parse, input_text
    ))

    # 7. CLR(1)
    matrix.append(build_row(
        "CLR(1)", "Bottom-Up",
        clr1_engine.is_clr1, f"{len(clr1_engine.clr1_conflicts)} conflict(s)" if not clr1_engine.is_clr1 else "",
        clr1_engine.clr1_conflicts, clr1_engine.parse, input_text
    ))

    recommended_parser = next(
        (r["method"] for r in matrix if r["grammar_status"] == "Compatible" and r["num_conflicts"] == 0),
        None
    )

    return jsonify({"matrix": matrix, "recommended_parser": recommended_parser})


if __name__ == "__main__":
    print("=" * 60)
    print("  Parser Analyzer Server Running")
    print("  Local URL: http://localhost:5000")
    print("=" * 60)
    app.run(host="127.0.0.1", port=5000, debug=True, use_reloader=False)
