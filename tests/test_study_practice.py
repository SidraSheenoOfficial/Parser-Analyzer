from parser_engine.analyzer import run_full_analysis


def test_operator_precedence_rr_and_regressions():
    # Reduce / Reduce preset: OP = NO, SLR(1) = NO, LALR(1) = NO
    rr = run_full_analysis("S -> A | B\nA -> a\nB -> a", "a", method="slr1")
    compat = {c["method"]: c for c in rr["compatibility"]}
    assert compat["Operator Precedence"]["compatible"] is False
    assert "identical right-hand sides" in compat["Operator Precedence"]["reason"]
    assert compat["SLR(1)"]["compatible"] is False
    assert compat["LALR(1)"]["compatible"] is False

    # Left-Recursive Arithmetic Expression: OP stays YES
    expr = run_full_analysis("E -> E + T | T\nT -> T * F | F\nF -> ( E ) | id", "id + id * id", method="slr1")
    expr_compat = {c["method"]: c for c in expr["compatibility"]}
    assert expr_compat["Operator Precedence"]["compatible"] is True
    assert expr["simulation"]["accepted"] is True
    assert len(expr["simulation"]["trace"]) == 14
    assert len(expr["tables"]["lr"]["dfa"]["nodes"]) == 12
    assert len(expr["tables"]["lr"]["dfa"]["edges"]) == 22

    # Dangling Else: OP stays NO (conflict)
    de = run_full_analysis("S -> i S | i S e S | a", "i i a e a", method="slr1")
    de_compat = {c["method"]: c for c in de["compatibility"]}
    assert de_compat["Operator Precedence"]["compatible"] is False

    # LALR(1) assignment grammar: 11 steps, accepted
    lalr = run_full_analysis("S -> L = R | R\nL -> * R | id\nR -> L", "id = * id", method="lalr1")
    assert lalr["simulation"]["accepted"] is True
    assert len(lalr["simulation"]["trace"]) == 11
