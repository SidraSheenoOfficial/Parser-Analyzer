"""
Master Parser Analyzer Coordinator.
Orchestrates grammar checks, set computations, table builds,
compatibility report generation, and selected simulation execution.
"""

from typing import Dict, List, Optional
from parser_engine.grammar import (
    parse_grammar_text, check_left_recursion, eliminate_left_recursion,
    check_left_factoring, eliminate_left_factoring, Grammar
)
from parser_engine.first_follow import FirstFollow
from parser_engine.leading_trailing import OperatorPrecedenceEngine
from parser_engine.ll1 import LL1Parser
from parser_engine.recursive_descent import RecursiveDescentParser
from parser_engine.operator_precedence import OperatorPrecedenceParser
from parser_engine.lr import LREngine
from parser_engine.clr_lalr import CLR1Engine, LALR1Engine
from parser_engine.auto_resolver import auto_resolve_grammar, EarleyParser


def _get_visible_tabs(method_lower: str) -> List[str]:
    """Returns the exact compiler-theory-scoped tabs for the selected parser."""
    if method_lower in ("recursive_descent", "rd"):
        return ["grammar", "trace", "tree", "conflicts", "report"]
    if method_lower in ("ll1", "ll(1)", "operator_precedence", "op"):
        return ["grammar", "sets", "tables", "trace", "tree", "conflicts", "report"]
    # Bottom-Up LR family: lr0, slr1, lalr1, clr1
    return ["grammar", "sets", "tables", "trace", "tree", "dfa", "conflicts", "report"]


def _parse_stack_frames(stack_str: str) -> List[Dict]:
    """Parses raw trace stack string into normalized (symbol, state_or_meta) frames."""
    trimmed = (stack_str or "").strip()
    if not trimmed:
        return []

    # LR format: "$ E + T [I0 I1 I6 I9]"
    import re
    m = re.match(r"^(.*?)\s*\[(.*)\]\s*$", trimmed)
    if m:
        syms = [s for s in m.group(1).strip().split() if s]
        sts = [s for s in m.group(2).strip().split() if s]
        n = max(len(syms), len(sts))
        frames = []
        for i in range(n):
            frames.append({
                "symbol": syms[i] if i < len(syms) else "",
                "state_or_meta": sts[i] if i < len(sts) else None,
                "is_top": i == n - 1,
                "status": "active"
            })
        return frames

    # Call stack format: "E -> T -> F"
    if " -> " in trimmed:
        parts = [p.strip() for p in trimmed.split(" -> ") if p.strip()]
        return [
            {
                "symbol": p,
                "state_or_meta": f"frame#{i + 1}",
                "is_top": i == len(parts) - 1,
                "status": "active"
            }
            for i, p in enumerate(parts)
        ]

    # Space-separated (LL(1), Operator Precedence, Earley Chart[i])
    toks = trimmed.split()
    return [
        {
            "symbol": tok,
            "state_or_meta": None,
            "is_top": i == len(toks) - 1,
            "status": "active"
        }
        for i, tok in enumerate(toks)
    ]


def _enrich_trace_with_memory_view(
    trace: List[Dict],
    method_lower: str,
    start_symbol: str,
    productions: Optional[List] = None
) -> List[Dict]:
    """Attaches standardized memory_view, action_type, and rule_num/rule_label to every trace step."""
    import re
    if method_lower in ("recursive_descent", "rd"):
        stack_mode = "call_stack"
    elif method_lower in ("ll1", "ll(1)"):
        stack_mode = "predictive_stack"
    elif method_lower in ("operator_precedence", "op"):
        stack_mode = "operator_stack"
    else:
        stack_mode = "lr_stack"

    is_top_down = stack_mode in ("call_stack", "predictive_stack")
    prod_str_to_idx: Dict[str, int] = {}
    if productions:
        for i, p in enumerate(productions, start=1):
            prod_str_to_idx[p.to_string()] = i

    prev_frames: List[Dict] = []

    for idx, step in enumerate(trace):
        action = (step.get("action") or "").strip()
        act_low = action.lower()
        frames = _parse_stack_frames(step.get("stack") or "")

        is_accept = "accept" in act_low
        is_shift = "shift" in act_low
        is_error = "error" in act_low or "fail" in act_low
        is_reduce = "reduce" in act_low
        is_match = "match" in act_low
        is_expand = "expand" in act_low

        if is_accept:
            action_type = "accept"
        elif is_error:
            action_type = "error"
        elif is_reduce:
            action_type = "reduce"
        elif is_shift:
            action_type = "shift"
        elif is_match:
            action_type = "match"
        elif is_expand:
            action_type = "expand"
        else:
            action_type = "step"

        rule_num: Optional[int] = None
        rule_label: Optional[str] = None
        rm = re.search(r"\(r(\d+)\)", action)
        if rm:
            rule_num = int(rm.group(1))
            rule_label = f"r{rule_num}"
        else:
            for p_str, p_idx in prod_str_to_idx.items():
                if p_str in action:
                    rule_num = p_idx
                    rule_label = f"r{p_idx}"
                    break

        step["action_type"] = action_type
        step["rule_num"] = rule_num
        step["rule_label"] = rule_label
        allows_pop = (
            idx > 0
            and not is_accept
            and not is_shift
            and any(k in act_low for k in ("reduce", "match", "expand", "backtrack", "pop"))
        )

        # Prefix diff against previous step
        common = 0
        if idx > 0:
            while common < len(prev_frames) and common < len(frames):
                if (prev_frames[common]["symbol"] == frames[common]["symbol"]
                        and prev_frames[common]["state_or_meta"] == frames[common]["state_or_meta"]):
                    common += 1
                else:
                    break

        popped_this_step: List[Dict] = []
        if allows_pop:
            popped_this_step = [
                {
                    "symbol": f["symbol"],
                    "state_or_meta": f["state_or_meta"],
                    "is_top": False,
                    "status": "popped"
                }
                for f in prev_frames[common:]
            ]

        # Enforce accurate Accept state frames & notes
        if is_accept:
            if is_top_down:
                frames = [{"symbol": "$", "state_or_meta": None, "is_top": True, "status": "matched"}]
                stack_note = "Stack emptied — input fully matched and accepted"
            else:
                if not frames or all(f["symbol"] != start_symbol for f in frames):
                    if stack_mode == "lr_stack":
                        frames = [
                            {"symbol": "$", "state_or_meta": "I0", "is_top": False, "status": "active"},
                            {"symbol": start_symbol, "state_or_meta": "I1", "is_top": True, "status": "matched"}
                        ]
                    else:
                        frames = [
                            {"symbol": "$", "state_or_meta": None, "is_top": False, "status": "active"},
                            {"symbol": start_symbol, "state_or_meta": None, "is_top": True, "status": "matched"}
                        ]
                else:
                    for i, f in enumerate(frames):
                        f["is_top"] = (i == len(frames) - 1)
                        f["status"] = "matched" if f["is_top"] else "active"
                stack_note = f"Input reduced to Start Symbol {start_symbol} — Accept triggered on lookahead $"
        else:
            if idx > 0 and not is_error:
                for i in range(common, len(frames)):
                    frames[i]["status"] = "pushed"
            if is_shift:
                stack_note = f"Shifted lookahead token onto {stack_mode.replace('_', ' ')}"
            elif "reduce" in act_low:
                stack_note = "Popped handle from stack and reduced to LHS non-terminal"
            elif "match" in act_low:
                stack_note = "Matched terminal at top of stack with lookahead"
            elif "expand" in act_low:
                stack_note = "Popped non-terminal and pushed RHS production in reverse"
            elif is_error:
                stack_note = "Parsing halted due to syntax error"
            else:
                stack_note = f"Step {idx + 1}: {action or 'Inspecting stack'}"

        step["memory_view"] = {
            "stack_mode": stack_mode,
            "frames": frames,
            "popped_this_step": popped_this_step,
            "stack_note": stack_note
        }
        prev_frames = [dict(f) for f in frames]

    return trace


def run_full_analysis(grammar_text: str, input_text: str = "", method: str = "slr1") -> Dict:
    """
    Main entry point for analyzing a grammar and parsing an input string.
    """
    cleaned_grammar = grammar_text.strip()
    if not cleaned_grammar:
        return {"error": "Grammar text cannot be empty."}

    try:
        auto_res = auto_resolve_grammar(cleaned_grammar, method=method)
        grammar = auto_res["original_grammar"]
        resolved_grammar = auto_res["resolved_grammar"]
        resolutions = list(auto_res["resolutions"])
    except Exception as e:
        return {"error": f"Failed to parse grammar: {str(e)}"}

    if not grammar.productions:
        return {"error": "No valid grammar productions found."}

    # 1. Grammar Checks & Transformations
    has_lr, lr_issues = check_left_recursion(grammar)
    grammar_no_lr, was_lr_eliminated, lr_steps = eliminate_left_recursion(grammar)

    has_lf, lf_issues = check_left_factoring(grammar)
    grammar_factored, was_lf_eliminated, lf_steps = eliminate_left_factoring(grammar)

    # 2. Compute Sets on Original Grammar
    first_follow = FirstFollow(grammar)
    op_engine = OperatorPrecedenceEngine(grammar)

    # 3. Build Tables & Engines
    ll1_parser = LL1Parser(grammar, first_follow)
    lr_engine = LREngine(grammar, first_follow)
    op_parser = OperatorPrecedenceParser(grammar)
    rd_parser = RecursiveDescentParser(grammar, first_follow)
    clr1_engine = CLR1Engine(grammar, first_follow)
    lalr1_engine = LALR1Engine(grammar, first_follow)

    # If the original grammar has left recursion, also compute LL(1) on transformed grammar
    transformed_ll1 = None
    if has_lr or has_lf:
        t_ff = FirstFollow(grammar_no_lr)
        transformed_ll1 = LL1Parser(grammar_no_lr, t_ff).to_dict()

    # 4. Generate Compatibility & Viva Report
    compatibility = []

    # Recursive Descent
    if has_lr:
        rd_compat = {
            "method": "Recursive Descent",
            "compatible": False,
            "badge": "No",
            "reason": "Grammar has left recursion. A standard naive recursive descent parser will enter an infinite recursive loop on the left-recursive rule."
        }
    else:
        rd_compat = {
            "method": "Recursive Descent",
            "compatible": True,
            "badge": "Yes",
            "reason": "No left recursion detected. Top-down descent with lookahead can systematically process productions."
        }
    compatibility.append(rd_compat)

    # LL(1)
    if has_lr:
        ll1_compat = {
            "method": "LL(1)",
            "compatible": False,
            "badge": "No",
            "reason": "Grammar contains left recursion. Left-recursive grammars can NEVER be LL(1) because table cell M[A, a] will have multiple productions."
        }
    elif has_lf:
        ll1_compat = {
            "method": "LL(1)",
            "compatible": False,
            "badge": "No",
            "reason": "Grammar requires left factoring. Common prefixes cause FIRST/FIRST conflicts in the LL(1) table."
        }
    elif not ll1_parser.is_ll1:
        ll1_compat = {
            "method": "LL(1)",
            "compatible": False,
            "badge": "No",
            "reason": f"Parsing table has {len(ll1_parser.conflicts)} conflict(s) (FIRST/FIRST or FIRST/FOLLOW)."
        }
    else:
        ll1_compat = {
            "method": "LL(1)",
            "compatible": True,
            "badge": "Yes",
            "reason": "Every entry in table M[A, a] has at most one production. Deterministic top-down parsing is guaranteed."
        }
    compatibility.append(ll1_compat)

    # Operator Precedence
    if not op_engine.is_operator_grammar:
        op_compat = {
            "method": "Operator Precedence",
            "compatible": False,
            "badge": "No",
            "reason": "Grammar violates operator grammar rules: " + "; ".join(op_engine.grammar_issues)
        }
    elif op_engine.has_conflicts:
        op_compat = {
            "method": "Operator Precedence",
            "compatible": False,
            "badge": "No",
            "reason": f"Precedence relation table contains {len(op_engine.conflicts)} conflicting relation(s) between operators."
        }
    else:
        op_compat = {
            "method": "Operator Precedence",
            "compatible": True,
            "badge": "Yes",
            "reason": "Valid operator grammar with unambiguous precedence relations (<, =, >)."
        }
    compatibility.append(op_compat)

    # LR(0)
    if not lr_engine.is_lr0:
        lr0_compat = {
            "method": "LR(0)",
            "compatible": False,
            "badge": "No",
            "reason": f"LR(0) table contains {len(lr_engine.lr0_conflicts)} conflict(s) (Shift/Reduce or Reduce/Reduce)."
        }
    else:
        lr0_compat = {
            "method": "LR(0)",
            "compatible": True,
            "badge": "Yes",
            "reason": "No Shift/Reduce or Reduce/Reduce conflicts in the canonical LR(0) collection."
        }
    compatibility.append(lr0_compat)

    # SLR(1)
    if not lr_engine.is_slr1:
        slr1_compat = {
            "method": "SLR(1)",
            "compatible": False,
            "badge": "No",
            "reason": f"SLR(1) table contains {len(lr_engine.slr1_conflicts)} conflict(s) despite using FOLLOW sets for reduce actions."
        }
    else:
        slr1_compat = {
            "method": "SLR(1)",
            "compatible": True,
            "badge": "Yes",
            "reason": "FOLLOW sets successfully disambiguate all reduce actions. The grammar is deterministic SLR(1)."
        }
    compatibility.append(slr1_compat)

    # LALR(1)
    if not lalr1_engine.is_lalr1:
        lalr1_compat = {
            "method": "LALR(1)",
            "compatible": False,
            "badge": "No",
            "reason": f"LALR(1) table contains {len(lalr1_engine.lalr1_conflicts)} conflict(s) after merging LR(1) states with identical LR(0) cores."
        }
    else:
        lalr1_compat = {
            "method": "LALR(1)",
            "compatible": True,
            "badge": "Yes",
            "reason": "LR(1) states successfully merged by LR(0) cores. Merged lookaheads introduce no new conflicts."
        }
    compatibility.append(lalr1_compat)

    # CLR(1)
    if not clr1_engine.is_clr1:
        clr1_compat = {
            "method": "CLR(1)",
            "compatible": False,
            "badge": "No",
            "reason": f"CLR(1) table contains {len(clr1_engine.clr1_conflicts)} conflict(s). The grammar is not canonical LR(1)."
        }
    else:
        clr1_compat = {
            "method": "CLR(1)",
            "compatible": True,
            "badge": "Yes",
            "reason": "Full canonical LR(1) item sets with per-item lookaheads eliminate all ambiguity. Grammar is CLR(1)."
        }
    compatibility.append(clr1_compat)

    # 5. Execute Simulation based on Selected Method (using resolved_grammar!)
    sim_result = None
    m_lower = (method or "slr1").lower()
    use_resolved = (resolved_grammar.to_text() != grammar.to_text())
    sim_grammar = resolved_grammar if use_resolved else grammar
    sim_ff = FirstFollow(sim_grammar) if use_resolved else first_follow

    if use_resolved:
        res_ll1 = LL1Parser(sim_grammar, sim_ff)
        res_rd = RecursiveDescentParser(sim_grammar, sim_ff)
        res_lr = LREngine(sim_grammar, sim_ff)
        res_op = OperatorPrecedenceParser(sim_grammar)
        res_clr1 = CLR1Engine(sim_grammar, sim_ff)
        res_lalr1 = LALR1Engine(sim_grammar, sim_ff)
    else:
        res_ll1, res_rd, res_lr, res_op, res_clr1, res_lalr1 = (
            ll1_parser, rd_parser, lr_engine, op_parser, clr1_engine, lalr1_engine
        )

    # Log deterministic conflict resolutions for the active parser
    active_conflicts_for_log = []
    if m_lower in ("ll1", "ll(1)"):
        active_conflicts_for_log = res_ll1.conflicts
    elif m_lower in ("lr0", "lr(0)"):
        active_conflicts_for_log = res_lr.lr0_conflicts
    elif m_lower in ("lalr1", "lalr(1)"):
        active_conflicts_for_log = res_lalr1.lalr1_conflicts
    elif m_lower in ("clr1", "clr(1)", "lr1"):
        active_conflicts_for_log = res_clr1.clr1_conflicts
    elif m_lower in ("slr1", "slr(1)"):
        active_conflicts_for_log = res_lr.slr1_conflicts

    if active_conflicts_for_log:
        resolutions.append({
            "stage": "Conflict Resolution",
            "issue": f"{len(active_conflicts_for_log)} table conflict(s) detected for {method.upper()}",
            "action": "Applied deterministic tie-breaking (Shift over Reduce / first-listed production) so parsing can proceed.",
            "approximation": True
        })

    tokens, unknown_tokens = sim_grammar.validate_input_tokens(input_text)

    if unknown_tokens:
        first_unk = unknown_tokens[0]
        sim_result = {
            "accepted": False,
            "tokens": tokens,
            "trace": [{
                "step": 1,
                "stack": "$",
                "input": input_text.strip() or "$",
                "action": first_unk["message"],
                "active_cell": None,
                "active_node_id": None
            }],
            "parse_tree": None,
            "error_msg": first_unk["message"],
            "error_pos": first_unk["index"],
            "error_step": 1,
            "expected_tokens": sim_grammar.terminals
        }
    else:
        if m_lower in ("ll1", "ll(1)"):
            sim_result = res_ll1.parse(input_text)
        elif m_lower in ("recursive_descent", "rd"):
            sim_result = res_rd.parse(input_text)
        elif m_lower in ("operator_precedence", "op"):
            sim_result = res_op.parse(input_text)
        elif m_lower in ("lr0", "lr(0)"):
            sim_result = res_lr.parse(input_text, use_slr1=False)
        elif m_lower in ("lalr1", "lalr(1)"):
            sim_result = res_lalr1.parse(input_text)
        elif m_lower in ("clr1", "clr(1)", "lr1"):
            sim_result = res_clr1.parse(input_text)
        else:  # Default to SLR(1)
            sim_result = res_lr.parse(input_text, use_slr1=True)

        # General CFG Earley fallback if deterministic approximation rejected a valid string
        if sim_result and not sim_result.get("accepted"):
            earley_res = EarleyParser(sim_grammar).parse(input_text)
            if earley_res.get("accepted"):
                sim_result = earley_res
                resolutions.append({
                    "stage": "General CFG Fallback (Earley)",
                    "issue": f"Deterministic {method.upper()} table rejected a valid string due to ambiguity or non-determinism.",
                    "action": "Automatically fell back to the general Earley CFG parser to validate the string and construct its parse tree.",
                    "approximation": True
                })
            elif sim_result.get("error_step") is None:
                sim_result["error_step"] = len(sim_result.get("trace", []))

    if sim_result and isinstance(sim_result.get("trace"), list):
        _enrich_trace_with_memory_view(
            sim_result["trace"], m_lower, sim_grammar.start_symbol, sim_grammar.productions
        )

    augmented_text = f"{lr_engine.collection.augmented_start} -> {grammar.start_symbol}\n{grammar.to_text()}"

    return {
        "visible_tabs": _get_visible_tabs(m_lower),
        "token_validation": {
            "valid": len(unknown_tokens) == 0,
            "tokens": tokens,
            "unknown_tokens": unknown_tokens
        },
        "grammar": {
            "original_text": grammar.to_text(),
            "resolved_text": resolved_grammar.to_text(),
            "augmented_text": augmented_text,
            "start_symbol": grammar.start_symbol,
            "non_terminals": grammar.non_terminals,
            "terminals": grammar.terminals,
            "productions": [p.to_string() for p in grammar.productions]
        },
        "auto_resolution": {
            "was_resolved": len(resolutions) > 0,
            "original_grammar": grammar.to_text(),
            "resolved_grammar": resolved_grammar.to_text(),
            "resolutions": resolutions,
            "fallback_used": bool(sim_result and sim_result.get("fallback_used")),
            "fallback_parser": sim_result.get("fallback_parser") if sim_result else None
        },
        "transformations": {
            "left_recursion": {
                "has_problem": has_lr,
                "issues": lr_issues,
                "steps": lr_steps,
                "eliminated": was_lr_eliminated,
                "transformed_grammar": grammar_no_lr.to_text() if was_lr_eliminated else None
            },
            "left_factoring": {
                "has_problem": has_lf,
                "issues": lf_issues,
                "steps": lf_steps,
                "eliminated": was_lf_eliminated,
                "transformed_grammar": grammar_factored.to_text() if was_lf_eliminated else None
            }
        },
        "sets": first_follow.to_dict(),
        "operator_sets": op_engine.to_dict(),
        "tables": {
            "ll1": ll1_parser.to_dict(),
            "transformed_ll1": transformed_ll1,
            "lr": lr_engine.to_dict(),
            "lalr1": lalr1_engine.to_dict(),
            "clr1": clr1_engine.to_dict(),
            "operator_precedence": op_engine.to_dict()
        },
        "conflicts": {
            "ll1": ll1_parser.conflicts if hasattr(ll1_parser, 'conflicts') else [],
            "lr0": lr_engine.lr0_conflicts,
            "slr1": lr_engine.slr1_conflicts,
            "lalr1": lalr1_engine.lalr1_conflicts,
            "clr1": clr1_engine.clr1_conflicts
        },
        "compatibility": compatibility,
        "simulation": sim_result,
        "selected_method": method
    }
