"""
Comprehensive preset matrix test suite (Section 1.8).
Run with:
    pytest tests/test_presets_matrix.py -v
Tests all 12 built-in presets against all 7 parsers, plus token validation,
empty input support, rule_num trace metadata, and /api/compare recommended_parser.
"""

import pytest
from app import app, PRESET_GRAMMARS
from parser_engine.grammar import parse_grammar_text, check_left_recursion, check_left_factoring
from parser_engine.first_follow import FirstFollow
from parser_engine.leading_trailing import OperatorPrecedenceEngine
from parser_engine.ll1 import LL1Parser
from parser_engine.lr import LREngine
from parser_engine.clr_lalr import LALR1Engine, CLR1Engine
from parser_engine.analyzer import run_full_analysis


def test_all_12_presets_present():
    expected_keys = [
        "expr_ll1", "expr_classic", "lalr_not_slr", "clr_not_lalr",
        "rr_conflict", "dangling_else", "nullable_eps", "indirect_lr",
        "common_prefix", "balanced_parens", "palindromes", "statements",
    ]
    for key in expected_keys:
        assert key in PRESET_GRAMMARS, f"Missing preset '{key}'"
        p = PRESET_GRAMMARS[key]
        assert p["grammar"].strip()
        assert "valid_inputs" in p and len(p["valid_inputs"]) >= 1
        assert "invalid_inputs" in p and len(p["invalid_inputs"]) >= 1


def test_preset_1_ll1_friendly():
    g = PRESET_GRAMMARS["expr_ll1"]["grammar"]
    gr = parse_grammar_text(g)
    assert LL1Parser(gr).is_ll1 is True
    for inp in PRESET_GRAMMARS["expr_ll1"]["valid_inputs"]:
        assert run_full_analysis(g, inp, "ll1")["simulation"]["accepted"] is True
    for inp in PRESET_GRAMMARS["expr_ll1"]["invalid_inputs"]:
        assert run_full_analysis(g, inp, "ll1")["simulation"]["accepted"] is False


def test_preset_2_left_recursive_14_step_slr1():
    g = PRESET_GRAMMARS["expr_classic"]["grammar"]
    gr = parse_grammar_text(g)
    assert check_left_recursion(gr)[0] is True
    assert LL1Parser(gr).is_ll1 is False
    lr = LREngine(gr)
    assert lr.is_slr1 is True

    # Regression check: SLR(1) trace for "id + id * id" accepts in 14 steps
    r = run_full_analysis(g, "id + id * id", "slr1")
    assert r["simulation"]["accepted"] is True
    assert len(r["simulation"]["trace"]) == 14
    reduce_steps = [s for s in r["simulation"]["trace"] if s.get("action_type") == "reduce"]
    assert len(reduce_steps) > 0
    assert all(s.get("rule_num") is not None for s in reduce_steps)


def test_preset_3_lalr_not_slr():
    g = PRESET_GRAMMARS["lalr_not_slr"]["grammar"]
    gr = parse_grammar_text(g)
    lr = LREngine(gr)
    lalr = LALR1Engine(gr)
    clr = CLR1Engine(gr)

    assert lr.is_slr1 is False
    assert any("=" in c["terminal"] and "Shift/Reduce" in c["type"] for c in lr.slr1_conflicts)
    assert lalr.is_lalr1 is True
    assert clr.is_clr1 is True
    assert run_full_analysis(g, "id = * id", "lalr1")["simulation"]["accepted"] is True


def test_preset_4_clr_not_lalr():
    g = PRESET_GRAMMARS["clr_not_lalr"]["grammar"]
    gr = parse_grammar_text(g)
    lalr = LALR1Engine(gr)
    clr = CLR1Engine(gr)

    assert lalr.is_lalr1 is False
    assert any("Reduce/Reduce" in c["type"] for c in lalr.lalr1_conflicts)
    assert clr.is_clr1 is True
    for inp in PRESET_GRAMMARS["clr_not_lalr"]["valid_inputs"]:
        assert run_full_analysis(g, inp, "clr1")["simulation"]["accepted"] is True


def test_preset_5_reduce_reduce():
    g = PRESET_GRAMMARS["rr_conflict"]["grammar"]
    gr = parse_grammar_text(g)
    lr = LREngine(gr)
    assert lr.is_lr0 is False
    assert lr.is_slr1 is False
    assert any("Reduce/Reduce" in c["type"] for c in lr.slr1_conflicts)


def test_preset_6_dangling_else():
    g = PRESET_GRAMMARS["dangling_else"]["grammar"]
    gr = parse_grammar_text(g)
    lr = LREngine(gr)
    assert lr.is_slr1 is False
    r = run_full_analysis(g, "i i a e a", "slr1")
    assert r["simulation"]["accepted"] is True


def test_preset_7_nullable_and_empty_input():
    g = PRESET_GRAMMARS["nullable_eps"]["grammar"]
    gr = parse_grammar_text(g)
    ff = FirstFollow(gr)
    assert ff.nullable == {"A", "B", "C", "S"}
    assert run_full_analysis(g, "a b c", "ll1")["simulation"]["accepted"] is True
    assert run_full_analysis(g, "b", "ll1")["simulation"]["accepted"] is True
    assert run_full_analysis(g, "", "ll1")["simulation"]["accepted"] is True


def test_preset_8_indirect_left_recursion():
    g = PRESET_GRAMMARS["indirect_lr"]["grammar"]
    gr = parse_grammar_text(g)
    has_lr, issues = check_left_recursion(gr)
    assert has_lr is True
    assert any("Indirect" in msg for msg in issues)
    assert run_full_analysis(g, "b d a", "slr1")["simulation"]["accepted"] is True


def test_preset_9_common_prefix():
    g = PRESET_GRAMMARS["common_prefix"]["grammar"]
    gr = parse_grammar_text(g)
    assert check_left_factoring(gr)[0] is True
    assert LL1Parser(gr).is_ll1 is False
    assert LREngine(gr).is_lr0 is True
    assert run_full_analysis(g, "a b", "lr0")["simulation"]["accepted"] is True


def test_preset_10_balanced_parens():
    g = PRESET_GRAMMARS["balanced_parens"]["grammar"]
    gr = parse_grammar_text(g)
    lr = LREngine(gr)
    assert lr.is_lr0 is False
    assert lr.is_slr1 is True
    assert run_full_analysis(g, "( ( ) ) ( )", "slr1")["simulation"]["accepted"] is True
    assert run_full_analysis(g, "", "slr1")["simulation"]["accepted"] is True
    assert run_full_analysis(g, ") (", "slr1")["simulation"]["accepted"] is False


def test_preset_11_palindromes_and_12_statements():
    g11 = PRESET_GRAMMARS["palindromes"]["grammar"]
    assert run_full_analysis(g11, "a b a", "slr1")["simulation"]["accepted"] is True
    assert run_full_analysis(g11, "a b", "slr1")["simulation"]["accepted"] is False

    g12 = PRESET_GRAMMARS["statements"]["grammar"]
    assert run_full_analysis(g12, "if ( id ) { id = num ; }", "slr1")["simulation"]["accepted"] is True
    assert run_full_analysis(g12, "id = ;", "slr1")["simulation"]["accepted"] is False


def test_unknown_token_and_compare_recommended_parser():
    g = PRESET_GRAMMARS["expr_classic"]["grammar"]
    r_unk = run_full_analysis(g, "id @ id", "slr1")
    assert r_unk["token_validation"]["valid"] is False
    assert r_unk["token_validation"]["unknown_tokens"][0]["token"] == "@"
    assert r_unk["token_validation"]["unknown_tokens"][0]["index"] == 1
    assert r_unk["simulation"]["accepted"] is False

    client = app.test_client()
    cmp_res = client.post("/api/compare", json={"grammar": g, "input": "id + id * id"}).get_json()
    assert cmp_res["recommended_parser"] == "Operator Precedence"
    for row in cmp_res["matrix"]:
        assert "accepted" in row
        assert "num_conflicts" in row
        assert "first_conflict" in row


def test_statements_26_states_52_transitions_and_io():
    from parser_engine.lr import LREngine
    from parser_engine.first_follow import FirstFollow
    from parser_engine.grammar import parse_grammar_text

    grammar_text = """S -> id = E ; | if ( E ) S | while ( E ) S | { L }
L -> S L | e
E -> E + T | T
T -> id | num"""
    g = parse_grammar_text(grammar_text)
    ff = FirstFollow(g)
    lr = LREngine(g, ff)
    dfa = lr.collection.to_dfa_dict()

    assert len(lr.collection.states) == 26
    assert len(lr.collection.transitions) == 52
    assert len(dfa["nodes"]) == 26
    assert len(dfa["edges"]) == 52

    slr_tbl = lr.to_dict()["slr1_table"]
    assert len(slr_tbl) == 26
    for sym in ["$", "id", "if", "while", "{", "}"]:
        assert "r2" in slr_tbl[24]["action"][sym]
        assert "r3" in slr_tbl[25]["action"][sym]

    accepted_inputs = [
        "if ( id ) id = num ;",
        "while ( id ) id = num ;",
        "if ( id ) { id = num ; }",
        "while ( id + num ) { id = id ; id = num ; }",
    ]
    for inp in accepted_inputs:
        res = run_full_analysis(grammar_text, inp, method="slr1")
        assert res["simulation"]["accepted"] is True, f"Expected accept for: {inp}"

    rejected_inputs = [
        "id = ;",
        "if id ) id = num ;",
        "{ id = num ;",
    ]
    for inp in rejected_inputs:
        res = run_full_analysis(grammar_text, inp, method="slr1")
        assert res["simulation"]["accepted"] is False, f"Expected reject for: {inp}"


def test_preset_3_and_4_state_counts():
    from parser_engine.grammar import parse_grammar_text
    from parser_engine.first_follow import FirstFollow
    from parser_engine.lr import LREngine
    from parser_engine.clr_lalr import LALR1Engine, CLR1Engine

    g3 = parse_grammar_text("S -> L = R | R\nL -> * R | id\nR -> L")
    ff3 = FirstFollow(g3)
    assert len(LREngine(g3, ff3).collection.states) == 10
    assert LALR1Engine(g3, ff3).to_dict()["num_states"] == 10
    assert CLR1Engine(g3, ff3).to_dict()["num_states"] == 14

    g4 = parse_grammar_text("S -> a A d | b B d | a B e | b A e\nA -> c\nB -> c")
    ff4 = FirstFollow(g4)
    assert CLR1Engine(g4, ff4).to_dict()["num_states"] == 14
    assert LALR1Engine(g4, ff4).to_dict()["num_states"] == 13
