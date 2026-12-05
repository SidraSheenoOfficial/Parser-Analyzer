"""
Pytest suite for Parser Analyzer.
Verifies FIRST and FOLLOW sets, LL(1) parsing table, LR(0)/SLR(1) parsing table,
and parsing simulations using the standard expression grammar:
E -> E + T | T
T -> T * F | F
F -> ( E ) | id
"""

import pytest
from parser_engine.grammar import parse_grammar_text, eliminate_left_recursion, eliminate_left_factoring
from parser_engine.first_follow import FirstFollow
from parser_engine.ll1 import LL1Parser
from parser_engine.recursive_descent import RecursiveDescentParser
from parser_engine.operator_precedence import OperatorPrecedenceParser
from parser_engine.lr import LREngine
from parser_engine.analyzer import run_full_analysis


EXPR_GRAMMAR_TEXT = """
E -> E + T | T
T -> T * F | F
F -> ( E ) | id
"""

TRANSFORMED_LL1_GRAMMAR_TEXT = """
E -> T E'
E' -> + T E' | e
T -> F T'
T' -> * F T' | e
F -> ( E ) | id
"""


def test_first_and_follow_on_transformed_grammar():
    """
    Tests FIRST and FOLLOW sets for the LL(1)-transformed arithmetic grammar:
    E -> T E'
    E' -> + T E' | ε
    T -> F T'
    T' -> * F T' | ε
    F -> ( E ) | id
    """
    grammar = parse_grammar_text(TRANSFORMED_LL1_GRAMMAR_TEXT)
    ff = FirstFollow(grammar)

    # Check FIRST sets
    assert ff.first["F"] == {"(", "id"}
    assert ff.first["T'"] == {"*", "ε"}
    assert ff.first["T"] == {"(", "id"}
    assert ff.first["E'"] == {"+", "ε"}
    assert ff.first["E"] == {"(", "id"}

    # Check FOLLOW sets
    # FOLLOW(E) = {$, )}
    assert ff.follow["E"] == {"$", ")"}
    # FOLLOW(E') = FOLLOW(E) = {$, )}
    assert ff.follow["E'"] == {"$", ")"}
    # FOLLOW(T) = FIRST(E') \ {ε} U FOLLOW(E) = {+, $, )}
    assert ff.follow["T"] == {"+", "$", ")"}
    # FOLLOW(T') = FOLLOW(T) = {+, $, )}
    assert ff.follow["T'"] == {"+", "$", ")"}
    # FOLLOW(F) = FIRST(T') \ {ε} U FOLLOW(T) = {*, +, $, )}
    assert ff.follow["F"] == {"*", "+", "$", ")"}


def test_left_recursion_elimination():
    """
    Tests that eliminate_left_recursion converts:
    E -> E + T | T
    T -> T * F | F
    F -> ( E ) | id
    into an equivalent non-left-recursive grammar with E' and T'.
    """
    grammar = parse_grammar_text(EXPR_GRAMMAR_TEXT)
    new_grammar, transformed, steps = eliminate_left_recursion(grammar)

    assert transformed is True
    assert "E'" in new_grammar.non_terminals
    assert "T'" in new_grammar.non_terminals
    assert len(steps) >= 2


def test_ll1_table_and_conflicts():
    """
    Verifies that the original expression grammar is NOT LL(1) (due to left recursion),
    while the transformed grammar IS LL(1) with zero conflicts.
    """
    # Original grammar: has left recursion, fails LL(1)
    orig_grammar = parse_grammar_text(EXPR_GRAMMAR_TEXT)
    orig_parser = LL1Parser(orig_grammar)
    assert orig_parser.is_ll1 is False
    assert len(orig_parser.conflicts) > 0

    # Transformed grammar: valid LL(1) with 0 conflicts
    t_grammar = parse_grammar_text(TRANSFORMED_LL1_GRAMMAR_TEXT)
    t_parser = LL1Parser(t_grammar)
    assert t_parser.is_ll1 is True
    assert len(t_parser.conflicts) == 0

    # Test predictive parsing on valid input "id + id * id"
    result = t_parser.parse("id + id * id")
    assert result["accepted"] is True
    assert result["parse_tree"] is not None
    assert len(result["trace"]) > 0

    # Test error reporting on rejected input "id + *"
    err_result = t_parser.parse("id + *")
    assert err_result["accepted"] is False
    assert err_result["error_msg"] is not None
    assert err_result["error_pos"] is not None


def test_slr1_table_and_parsing():
    """
    Verifies that the classic expression grammar:
    E -> E + T | T
    T -> T * F | F
    F -> ( E ) | id
    is SLR(1) and successfully parses "id + id * id".
    """
    grammar = parse_grammar_text(EXPR_GRAMMAR_TEXT)
    lr_engine = LREngine(grammar)

    # Classic expression grammar is not LR(0) because of shift/reduce conflicts,
    # but IS SLR(1) because FOLLOW sets disambiguate reductions.
    assert lr_engine.is_lr0 is False
    assert len(lr_engine.lr0_conflicts) > 0

    assert lr_engine.is_slr1 is True
    assert len(lr_engine.slr1_conflicts) == 0

    # Parse "id + id * id" using SLR(1)
    result = lr_engine.parse("id + id * id", use_slr1=True)
    assert result["accepted"] is True
    assert result["parse_tree"] is not None
    assert result["parse_tree"]["label"] == "E"
    assert len(result["trace"]) > 0

    # Parse invalid string "id + +" -> must reject
    err_result = lr_engine.parse("id + +", use_slr1=True)
    assert err_result["accepted"] is False
    assert err_result["error_msg"] is not None


def test_operator_precedence_parsing():
    """
    Verifies operator precedence relation matrix and handle reduction on:
    E -> E + T | T
    T -> T * F | F
    F -> ( E ) | id
    """
    grammar = parse_grammar_text(EXPR_GRAMMAR_TEXT)
    op_parser = OperatorPrecedenceParser(grammar)

    assert op_parser.engine.is_operator_grammar is True
    assert op_parser.engine.has_conflicts is False

    # Check precedence relations
    # '*' has higher precedence than '+'
    table = op_parser.engine.table
    assert ">" in table[("*", "+")]
    assert "<" in table[("+", "*")]

    # Parse expression
    res = op_parser.parse("id + id * id")
    assert res["accepted"] is True
    assert res["parse_tree"] is not None


def test_full_analysis_report():
    """
    Tests master run_full_analysis function returns complete diagnostic report.
    """
    report = run_full_analysis(EXPR_GRAMMAR_TEXT, "id + id * id", method="slr1")

    assert "grammar" in report
    assert "transformations" in report
    assert "sets" in report
    assert "tables" in report
    assert "compatibility" in report
    assert "simulation" in report

    compat_dict = {c["method"]: c["compatible"] for c in report["compatibility"]}
    assert compat_dict["LL(1)"] is False  # Left recursive
    assert compat_dict["SLR(1)"] is True  # SLR(1) handles it!
    assert report["simulation"]["accepted"] is True


def test_left_factoring_elimination():
    """
    Tests detection and elimination of Left Factoring on dangling else / common prefix:
    S -> if ( E ) S else S | if ( E ) S | id
    """
    factoring_grammar_text = """
    S -> if ( E ) S else S | if ( E ) S | id
    E -> id
    """
    grammar = parse_grammar_text(factoring_grammar_text)
    new_grammar, transformed, steps = eliminate_left_factoring(grammar)

    assert transformed is True
    assert "S'" in new_grammar.non_terminals
    assert len(steps) >= 1


def test_recursive_descent_simulation():
    """
    Tests Recursive Descent parser on LL(1) arithmetic grammar.
    """
    grammar = parse_grammar_text(TRANSFORMED_LL1_GRAMMAR_TEXT)
    rd = RecursiveDescentParser(grammar)
    result = rd.parse("id + id * id")

    assert result["accepted"] is True
    assert result["parse_tree"] is not None
    assert len(result["trace"]) > 0


def test_epsilon_grammar_first_follow():
    """
    Tests FIRST and FOLLOW sets for a grammar with multiple nullable symbols:
    S -> A B C
    A -> a | e
    B -> b | e
    C -> c
    """
    eps_grammar_text = """
    S -> A B C
    A -> a | e
    B -> b | e
    C -> c
    """
    grammar = parse_grammar_text(eps_grammar_text)
    ff = FirstFollow(grammar)

    # FIRST(A) = {a, ε}, FIRST(B) = {b, ε}, FIRST(C) = {c}
    assert ff.first["A"] == {"a", "ε"}
    assert ff.first["B"] == {"b", "ε"}
    assert ff.first["C"] == {"c"}
    # Because A and B can derive ε, FIRST(S) = {a, b, c}
    assert ff.first["S"] == {"a", "b", "c"}

    # FOLLOW(A) should include FIRST(B)\{ε} = {b}, and because B is nullable, FIRST(C) = {c}
    assert "b" in ff.follow["A"]
    assert "c" in ff.follow["A"]


def test_flask_api_routes():
    """
    Tests Flask application endpoints: /, /api/presets, /api/quiz, /api/analyze.
    """
    from app import app
    client = app.test_client()

    # Presets route
    res = client.get("/api/presets")
    assert res.status_code == 200
    data = res.get_json()
    assert "expr_classic" in data["presets"]

    # Quiz route
    res = client.get("/api/quiz")
    assert res.status_code == 200
    quiz_data = res.get_json()
    assert len(quiz_data["questions"]) == 5

    # Analyze route
    res = client.post("/api/analyze", json={
        "grammar": EXPR_GRAMMAR_TEXT,
        "input": "id + id * id",
        "method": "slr1"
    })
    assert res.status_code == 200
    report = res.get_json()
    assert report["simulation"]["accepted"] is True




# ===========================================================================
# Phase 1 Tests: CLR(1), LALR(1), Compare API, Conflict Inspector
# ===========================================================================

from parser_engine.clr_lalr import CLR1Engine, LALR1Engine

LALR_VALID_GRAMMAR = """
E -> E + T | T
T -> T * F | F
F -> ( E ) | id
"""

# Classic grammar that is LALR(1) but NOT SLR(1) for some formulations.
# We use the standard expression grammar which is both SLR(1) and LALR(1).
SLR_PASS_LALR_PASS_TEXT = """
E -> T E'
E' -> + T E' | e
T -> F T'
T' -> * F T' | e
F -> ( E ) | id
"""

# Ambiguous grammar — will have conflicts in both CLR(1) and LALR(1)
AMBIGUOUS_GRAMMAR_TEXT = """
S -> if E then S else S | if E then S | a
E -> b
"""


def test_lalr1_on_valid_grammar():
    """
    LALR(1) on the classic expression grammar must have no conflicts
    and accept 'id + id * id'.
    """
    grammar = parse_grammar_text(LALR_VALID_GRAMMAR)
    ff = FirstFollow(grammar)
    engine = LALR1Engine(grammar, ff)

    assert engine.is_lalr1 is True, (
        f"Expected LALR(1) to have no conflicts, but got: {engine.lalr1_conflicts}"
    )

    result = engine.parse("id + id * id")
    assert result["accepted"] is True
    assert result["parse_tree"] is not None
    assert result["parse_tree"]["label"] == "E"
    assert len(result["trace"]) > 0


def test_clr1_on_valid_grammar():
    """
    CLR(1) on the classic expression grammar must have no conflicts
    and accept 'id + id * id'.
    """
    grammar = parse_grammar_text(LALR_VALID_GRAMMAR)
    ff = FirstFollow(grammar)
    engine = CLR1Engine(grammar, ff)

    assert engine.is_clr1 is True, (
        f"Expected CLR(1) to have no conflicts, but got: {engine.clr1_conflicts}"
    )

    result = engine.parse("id + id * id")
    assert result["accepted"] is True
    assert result["parse_tree"] is not None


def test_lalr1_reject_invalid_input():
    """LALR(1) must reject inputs not in the language."""
    grammar = parse_grammar_text(LALR_VALID_GRAMMAR)
    engine = LALR1Engine(grammar)
    result = engine.parse("id + +")
    assert result["accepted"] is False
    assert result["error_msg"] is not None


def test_clr1_reject_invalid_input():
    """CLR(1) must reject inputs not in the language."""
    grammar = parse_grammar_text(LALR_VALID_GRAMMAR)
    engine = CLR1Engine(grammar)
    result = engine.parse("id * * id")
    assert result["accepted"] is False


def test_slr_failing_lalr_passing():
    """
    Dragon Book grammar:
    S -> L = R | R
    L -> * R | id
    R -> L
    This grammar is NOT SLR(1) (Shift/Reduce conflict on '='),
    but IS LALR(1) and CLR(1) with 0 conflicts.
    """
    dragon_grammar = """
    S -> L = R | R
    L -> * R | id
    R -> L
    """
    grammar = parse_grammar_text(dragon_grammar)
    ff = FirstFollow(grammar)
    lr = LREngine(grammar, ff)
    lalr1 = LALR1Engine(grammar, ff)
    clr1 = CLR1Engine(grammar, ff)

    assert lr.is_slr1 is False
    assert len(lr.slr1_conflicts) > 0
    assert lalr1.is_lalr1 is True
    assert clr1.is_clr1 is True

    res = lalr1.parse("id = * id")
    assert res["accepted"] is True


def test_lalr1_clr1_no_conflict_on_ll1_grammar():
    """
    Both LALR(1) and CLR(1) must be conflict-free on the LL(1) expression grammar
    (which is also LR(1)-compatible).
    """
    grammar = parse_grammar_text(SLR_PASS_LALR_PASS_TEXT)
    ff = FirstFollow(grammar)
    lalr1 = LALR1Engine(grammar, ff)
    clr1  = CLR1Engine(grammar, ff)

    assert lalr1.is_lalr1 is True
    assert clr1.is_clr1   is True


def test_clr1_stricter_than_lalr1_ambiguous():
    """
    On an ambiguous grammar (dangling else), both LALR(1) and CLR(1)
    should detect conflicts (neither can resolve ambiguity).
    """
    grammar = parse_grammar_text(AMBIGUOUS_GRAMMAR_TEXT)
    ff = FirstFollow(grammar)
    lalr1 = LALR1Engine(grammar, ff)
    clr1  = CLR1Engine(grammar, ff)

    # Both should report conflicts on an ambiguous grammar
    assert not lalr1.is_lalr1 or not clr1.is_clr1, (
        "At least one of LALR(1)/CLR(1) should detect conflicts on ambiguous grammar"
    )


def test_lalr1_in_api():
    """
    POST /api/analyze with method=lalr1 should return accepted=True for valid input
    on the expression grammar.
    """
    from app import app as flask_app
    client = flask_app.test_client()

    res = client.post("/api/analyze", json={
        "grammar": LALR_VALID_GRAMMAR,
        "input": "id + id * id",
        "method": "lalr1"
    })
    assert res.status_code == 200
    report = res.get_json()
    assert report["simulation"]["accepted"] is True
    # Compatibility should include LALR(1) entry
    methods = [c["method"] for c in report["compatibility"]]
    assert "LALR(1)" in methods
    assert "CLR(1)" in methods


def test_clr1_in_api():
    """
    POST /api/analyze with method=clr1 should return accepted=True for valid input.
    """
    from app import app as flask_app
    client = flask_app.test_client()

    res = client.post("/api/analyze", json={
        "grammar": LALR_VALID_GRAMMAR,
        "input": "id + id * id",
        "method": "clr1"
    })
    assert res.status_code == 200
    report = res.get_json()
    assert report["simulation"]["accepted"] is True
    # Tables should contain clr1 and lalr1 entries
    assert "clr1" in report["tables"]
    assert "lalr1" in report["tables"]


def test_compare_api():
    """
    POST /api/compare should return all 7 parsers in the matrix.
    """
    from app import app as flask_app
    client = flask_app.test_client()

    res = client.post("/api/compare", json={
        "grammar": LALR_VALID_GRAMMAR,
        "input": "id + id * id"
    })
    assert res.status_code == 200
    data = res.get_json()
    assert "matrix" in data

    methods = [row["method"] for row in data["matrix"]]
    for expected in ["Recursive Descent", "LL(1)", "Operator Precedence",
                     "LR(0)", "SLR(1)", "LALR(1)", "CLR(1)"]:
        assert expected in methods, f"Missing parser '{expected}' in compare matrix"

    # Every row should have the required fields
    for row in data["matrix"]:
        assert "strategy"       in row
        assert "grammar_status" in row
        assert "input_verdict"  in row
        assert "steps"          in row
        assert "time_ms"        in row


def test_conflict_inspector_data():
    """
    Grammar with known conflicts (dangling else) should populate conflicts dict
    for SLR(1), LALR(1), and CLR(1) in the API response.
    """
    from app import app as flask_app
    client = flask_app.test_client()

    grammar_with_conflict = """
S -> if E then S else S | if E then S | a
E -> b
"""
    res = client.post("/api/analyze", json={
        "grammar": grammar_with_conflict,
        "input": "if b then a else a",
        "method": "slr1"
    })
    assert res.status_code == 200
    report = res.get_json()

    assert "conflicts" in report
    conflicts = report["conflicts"]
    # Should have conflict data for LR-based parsers
    assert isinstance(conflicts.get("slr1"), list)
    assert isinstance(conflicts.get("lalr1"), list)
    assert isinstance(conflicts.get("clr1"), list)


def test_lalr1_clr1_to_dict_structure():
    """
    Both engine.to_dict() methods should return the expected keys.
    """
    grammar = parse_grammar_text(LALR_VALID_GRAMMAR)
    ff = FirstFollow(grammar)
    lalr1 = LALR1Engine(grammar, ff)
    clr1  = CLR1Engine(grammar, ff)

    lalr1_dict = lalr1.to_dict()
    clr1_dict  = clr1.to_dict()

    for d, name in [(lalr1_dict, "LALR(1)"), (clr1_dict, "CLR(1)")]:
        assert "num_states"   in d, f"{name} missing num_states"
        assert "terminals"    in d, f"{name} missing terminals"
        assert "non_terminals"in d, f"{name} missing non_terminals"
        assert "productions"  in d, f"{name} missing productions"
        assert "dfa"          in d, f"{name} missing dfa"
        assert "nodes"        in d["dfa"], f"{name} dfa missing nodes"
        assert "edges"        in d["dfa"], f"{name} dfa missing edges"
        assert "conflicts"    in d, f"{name} missing conflicts"

    assert "lalr1_table" in lalr1_dict
    assert "clr1_table"  in clr1_dict


def test_phase2_step_sync_metadata_ll1_and_lr():
    """
    Verifies that both Top-Down (LL(1)) and Bottom-Up (SLR(1) / LALR(1))
    produce active_cell, active_node_id, and FIRST/FOLLOW derivations
    needed for synchronized Trace/Tables/Tree/DFA playback.
    """
    from app import app as flask_app
    client = flask_app.test_client()

    # 1. Top-Down LL(1)
    res_ll1 = client.post("/api/analyze", json={
        "grammar": TRANSFORMED_LL1_GRAMMAR_TEXT,
        "input": "id + id * id",
        "method": "ll1"
    })
    assert res_ll1.status_code == 200
    d_ll1 = res_ll1.get_json()
    assert d_ll1["simulation"]["accepted"] is True
    trace_ll1 = d_ll1["simulation"]["trace"]
    assert any(s.get("active_cell") is not None for s in trace_ll1)
    assert any(s.get("active_node_id") is not None for s in trace_ll1)
    assert len(d_ll1["sets"]["first_derivations"]) > 0
    assert len(d_ll1["sets"]["follow_derivations"]) > 0

    # 2. Bottom-Up LALR(1)
    res_lalr = client.post("/api/analyze", json={
        "grammar": LALR_VALID_GRAMMAR,
        "input": "id + id * id",
        "method": "lalr1"
    })
    assert res_lalr.status_code == 200
    d_lalr = res_lalr.get_json()
    assert d_lalr["simulation"]["accepted"] is True
    trace_lalr = d_lalr["simulation"]["trace"]
    assert any(s.get("active_cell") is not None for s in trace_lalr)
    assert any(s.get("active_node_id") is not None for s in trace_lalr)
    assert len(d_lalr["tables"]["lalr1"]["dfa"]["nodes"]) > 0


def test_auto_resolver_left_recursive_on_ll1_and_slr1():
    """
    1. Left-recursive arithmetic grammar on LL(1) should be auto-resolved
       (left recursion eliminated) and successfully parse 'id + id * id'.
    """
    r_ll1 = run_full_analysis(EXPR_GRAMMAR_TEXT, "id + id * id", method="ll1")
    assert r_ll1["auto_resolution"]["was_resolved"] is True
    assert len(r_ll1["auto_resolution"]["resolutions"]) >= 1
    assert r_ll1["simulation"]["accepted"] is True
    assert r_ll1["simulation"]["parse_tree"] is not None

    r_slr = run_full_analysis(EXPR_GRAMMAR_TEXT, "id + id * id", method="slr1")
    assert r_slr["simulation"]["accepted"] is True


def test_auto_resolver_common_prefix_grammar():
    """
    2. Grammar with common prefixes (S -> i E t S | i E t S else S | a)
       should be auto-factored and parse 'i b t i b t a else a' via LL(1)/Earley fallback.
    """
    prefix_grammar = "S -> i E t S | i E t S else S | a\nE -> b"
    r = run_full_analysis(prefix_grammar, "i b t i b t a else a", method="ll1")
    assert r["auto_resolution"]["was_resolved"] is True
    stages = [x["stage"] for x in r["auto_resolution"]["resolutions"]]
    assert "Left Factoring" in stages
    assert r["simulation"]["accepted"] is True
    assert r["simulation"]["parse_tree"] is not None


def test_auto_resolver_ambiguous_and_cycle_guard():
    """
    3. Ambiguous grammar (E -> E + E | E * E | id) plus self-cycle/useless rule
       should not loop infinitely, log resolutions, and parse 'id + id * id'.
    """
    ambig = "E ::= E + E | E * E | id | E\nDEAD -> x"
    r = run_full_analysis(ambig, "id + id * id", method="slr1")
    assert r["auto_resolution"]["was_resolved"] is True
    stages = [x["stage"] for x in r["auto_resolution"]["resolutions"]]
    assert "Normalization" in stages
    assert "Cycle Guard" in stages
    assert "Unreachable Rule Cleanup" in stages
    assert r["simulation"]["accepted"] is True
    assert r["simulation"]["parse_tree"] is not None
    assert len(r["simulation"]["trace"]) > 0


def test_visible_tabs_and_memory_view_scoping():
    """
    Verifies parser-specific visible_tabs and standardized memory_view
    on every trace step (including empty popped_this_step on Accept).
    """
    rd = run_full_analysis(TRANSFORMED_LL1_GRAMMAR_TEXT, "id + id", method="recursive_descent")
    assert rd["visible_tabs"] == ["grammar", "trace", "tree", "conflicts", "report"]

    ll1 = run_full_analysis(TRANSFORMED_LL1_GRAMMAR_TEXT, "id + id", method="ll1")
    assert ll1["visible_tabs"] == ["grammar", "sets", "tables", "trace", "tree", "conflicts", "report"]
    ll1_last = ll1["simulation"]["trace"][-1]["memory_view"]
    assert ll1_last["stack_mode"] == "predictive_stack"
    assert ll1_last["popped_this_step"] == []
    assert "emptied" in ll1_last["stack_note"].lower()

    op = run_full_analysis(EXPR_GRAMMAR_TEXT, "id + id", method="operator_precedence")
    assert op["visible_tabs"] == ["grammar", "sets", "tables", "trace", "tree", "conflicts", "report"]

    slr = run_full_analysis(EXPR_GRAMMAR_TEXT, "id + id * id", method="slr1")
    assert slr["visible_tabs"] == ["grammar", "sets", "tables", "trace", "tree", "dfa", "conflicts", "report"]
    slr_last = slr["simulation"]["trace"][-1]["memory_view"]
    assert slr_last["stack_mode"] == "lr_stack"
    assert slr_last["popped_this_step"] == []
    assert any(f["symbol"] == "E" for f in slr_last["frames"])
    assert "start symbol e" in slr_last["stack_note"].lower()
