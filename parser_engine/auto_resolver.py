"""
Automatic Grammar Issue Detection, Resolution Pipeline, and General Earley Fallback.
Pure Python implementation:
1. Syntax & formatting normalization (arrows, spacing, epsilon aliases, comments)
2. Useless/unproductive/unreachable production cleanup & self-cycle guard
3. Automatic Left Recursion Elimination & Left Factoring (for top-down parsers)
4. Deterministic conflict resolution logging
5. General Earley Parser fallback for ambiguous or non-deterministic CFGs
"""

import re
from typing import Dict, List, Optional, Set, Tuple
from parser_engine.grammar import (
    Grammar, Production, EPSILON, ENDMARKER,
    parse_grammar_text, check_left_recursion, eliminate_left_recursion,
    check_left_factoring, eliminate_left_factoring
)


def normalize_grammar_text(raw_text: str) -> Tuple[str, List[Dict]]:
    """
    Normalizes spacing, arrows (->, ::=, →), alternatives (|), comments,
    and epsilon aliases (e, eps, epsilon, ε, λ).
    Returns (normalized_text, resolution_entries).
    """
    logs: List[Dict] = []
    lines_out: List[str] = []
    normalized_anything = False

    for raw_line in raw_text.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or line.startswith("//"):
            if line:
                normalized_anything = True
            continue

        # Normalize arrows
        if "::=" in line or "→" in line:
            normalized_anything = True
        line = line.replace("→", "->").replace("::=", "->")

        if "->" not in line:
            lines_out.append(line)
            continue

        lhs, rhs = line.split("->", 1)
        lhs_clean = lhs.strip()
        alts = [alt.strip() for alt in rhs.split("|")]
        norm_alts: List[str] = []
        for alt in alts:
            if not alt:
                norm_alts.append(EPSILON)
                normalized_anything = True
                continue
            tokens = alt.split()
            norm_tokens = []
            for tok in tokens:
                if (tok == "e" and len(tokens) == 1) or tok in ("ε", "λ") or tok.lower() in ("eps", "epsilon", "lambda"):
                    if tok != EPSILON:
                        normalized_anything = True
                    norm_tokens.append(EPSILON)
                else:
                    norm_tokens.append(tok)
            norm_alts.append(" ".join(norm_tokens))

        rebuilt = f"{lhs_clean} -> {' | '.join(norm_alts)}"
        if rebuilt != raw_line.strip():
            normalized_anything = True
        lines_out.append(rebuilt)

    normalized_text = "\n".join(lines_out)
    if normalized_anything and lines_out:
        logs.append({
            "stage": "Normalization",
            "issue": "Formatting / arrow / epsilon alias variation",
            "action": "Normalized arrows (->), spacing, alternatives (|), and epsilon symbols (ε).",
            "approximation": False
        })
    return normalized_text, logs


def clean_grammar(grammar: Grammar) -> Tuple[Grammar, List[Dict]]:
    """
    Removes:
    1. Direct self-loops (A -> A) and pure unit/ε cycles that cannot terminate
    2. Unproductive (non-generating) productions
    3. Unreachable non-terminals from start_symbol
    Returns (cleaned_grammar, resolution_entries).
    """
    logs: List[Dict] = []
    prods = list(grammar.productions)

    # 1. Strip direct self-unit productions A -> A
    filtered_prods: List[Production] = []
    for p in prods:
        if len(p.body) == 1 and p.body[0] == p.head:
            logs.append({
                "stage": "Cycle Guard",
                "issue": f"Direct unit cycle detected: {p.to_string()}",
                "action": f"Removed redundant self-loop '{p.to_string()}' to prevent infinite recursion.",
                "approximation": False
            })
        else:
            filtered_prods.append(p)
    prods = filtered_prods

    if not prods:
        return grammar, logs

    # 2. Generating (productive) symbol analysis
    nt_set = {p.head for p in prods}
    generating: Set[str] = {EPSILON}
    for p in prods:
        for sym in p.body:
            if sym not in nt_set and sym != EPSILON:
                generating.add(sym)

    changed = True
    while changed:
        changed = False
        for p in prods:
            if p.head not in generating:
                if all(sym in generating for sym in p.body):
                    generating.add(p.head)
                    changed = True

    productive_prods: List[Production] = []
    for p in prods:
        if p.head in generating and all(sym in generating for sym in p.body):
            productive_prods.append(p)
        else:
            logs.append({
                "stage": "Useless Rule Cleanup",
                "issue": f"Unproductive rule: {p.to_string()}",
                "action": f"Removed rule '{p.to_string()}' because it cannot derive any terminal string.",
                "approximation": False
            })

    if not productive_prods:
        # Keep original if everything was unproductive so user sees an error rather than empty
        return grammar, logs

    # 3. Reachable symbol analysis from start_symbol
    start = grammar.start_symbol
    if start not in {p.head for p in productive_prods}:
        start = productive_prods[0].head

    reachable: Set[str] = {start}
    queue = [start]
    while queue:
        cur = queue.pop(0)
        for p in productive_prods:
            if p.head == cur:
                for sym in p.body:
                    if sym in nt_set and sym not in reachable:
                        reachable.add(sym)
                        queue.append(sym)

    final_prods: List[Production] = []
    for p in productive_prods:
        if p.head in reachable:
            final_prods.append(p)
        else:
            logs.append({
                "stage": "Unreachable Rule Cleanup",
                "issue": f"Unreachable non-terminal '{p.head}' in: {p.to_string()}",
                "action": f"Removed unreachable rule '{p.to_string()}' (not derivable from start symbol '{start}').",
                "approximation": False
            })

    if not final_prods:
        final_prods = productive_prods

    return Grammar(final_prods, start_symbol=start), logs


def auto_resolve_grammar(raw_text: str, method: str = "slr1") -> Dict:
    """
    Runs the full Auto-Resolver pipeline on raw_text for the target parsing method.
    Returns:
      - original_grammar: Grammar
      - resolved_grammar: Grammar (repaired/transformed for the active method)
      - resolutions: List[Dict]
      - was_resolved: bool
    """
    resolutions: List[Dict] = []

    norm_text, norm_logs = normalize_grammar_text(raw_text)
    resolutions.extend(norm_logs)

    orig_grammar = parse_grammar_text(norm_text)
    if not orig_grammar.productions:
        return {
            "original_grammar": orig_grammar,
            "resolved_grammar": orig_grammar,
            "resolutions": resolutions,
            "was_resolved": False
        }

    cleaned_grammar, clean_logs = clean_grammar(orig_grammar)
    resolutions.extend(clean_logs)

    working_grammar = cleaned_grammar
    m_lower = (method or "slr1").lower()
    is_top_down = m_lower in ("ll1", "ll(1)", "recursive_descent", "rd")

    # Apply Left Recursion Elimination & Left Factoring for Top-Down parsers
    if is_top_down:
        has_lr, lr_issues = check_left_recursion(working_grammar)
        if has_lr:
            working_grammar, was_lr_elim, lr_steps = eliminate_left_recursion(working_grammar)
            if was_lr_elim:
                resolutions.append({
                    "stage": "Left Recursion Elimination",
                    "issue": "; ".join(lr_issues) if lr_issues else "Left recursion detected",
                    "action": "Automatically rewrote left-recursive rules into right-recursive prime rules: "
                              + " | ".join(lr_steps[:4]),
                    "approximation": False
                })

        has_lf, lf_issues = check_left_factoring(working_grammar)
        if has_lf:
            working_grammar, was_lf_elim, lf_steps = eliminate_left_factoring(working_grammar)
            if was_lf_elim:
                resolutions.append({
                    "stage": "Left Factoring",
                    "issue": "; ".join(lf_issues) if lf_issues else "Common prefixes detected",
                    "action": "Automatically factored shared prefixes into helper non-terminals: "
                              + " | ".join(lf_steps[:4]),
                    "approximation": False
                })

    was_resolved = len(resolutions) > 0
    return {
        "original_grammar": orig_grammar,
        "resolved_grammar": working_grammar,
        "resolutions": resolutions,
        "was_resolved": was_resolved
    }


class EarleyParser:
    """
    General Context-Free Grammar parser (Earley's algorithm) used as a fallback
    when deterministic table approximations reject valid strings or encounter
    unresolvable ambiguity. Handles arbitrary CFGs (left recursion, ambiguity, ε).
    """

    def __init__(self, grammar: Grammar):
        self.grammar = grammar
        self._nt_set = set(grammar.non_terminals)
        self._nullable = self._compute_nullable()

    def _compute_nullable(self) -> Set[str]:
        nullable: Set[str] = set()
        changed = True
        while changed:
            changed = False
            for p in self.grammar.productions:
                if p.head in nullable:
                    continue
                if p.is_epsilon or all(sym in nullable for sym in p.body):
                    nullable.add(p.head)
                    changed = True
        return nullable

    def parse(self, input_text: str) -> Dict:
        tokens = self.grammar.tokenize_input(input_text)
        n = len(tokens)
        start_sym = self.grammar.start_symbol
        aug_head = f"{start_sym}'"
        while aug_head in self._nt_set:
            aug_head += "'"
        aug_prod = Production(aug_head, [start_sym])

        # State tuple: (prod, dot, origin_idx)
        # Backpointers: state_key -> (children_keys_or_token)
        chart: List[List[Tuple[Production, int, int]]] = [[] for _ in range(n + 1)]
        seen: List[Set[Tuple[Production, int, int]]] = [set() for _ in range(n + 1)]
        backptr: Dict[Tuple[int, Tuple[Production, int, int]], List] = {}

        def add_state(col: int, state: Tuple[Production, int, int], bp: Optional[List] = None):
            if state not in seen[col]:
                seen[col].add(state)
                chart[col].append(state)
                backptr[(col, state)] = bp if bp is not None else []

        init_state = (aug_prod, 0, 0)
        add_state(0, init_state, [])

        trace: List[Dict] = []
        step_num = 0

        for i in range(n + 1):
            idx = 0
            while idx < len(chart[i]):
                state = chart[i][idx]
                idx += 1
                prod, dot, origin = state
                body = [] if prod.is_epsilon else prod.body

                if dot < len(body):
                    next_sym = body[dot]
                    if next_sym == EPSILON:
                        adv = (prod, dot + 1, origin)
                        prev_bp = backptr.get((i, state), [])
                        add_state(i, adv, prev_bp)
                    elif next_sym in self._nt_set:
                        # PREDICT
                        for p in self.grammar.get_productions_for(next_sym):
                            p_body = [] if p.is_epsilon else p.body
                            st = (p, 0, i)
                            add_state(i, st, [])
                            # Nullable Aycock-Horspool advance
                            if p.is_epsilon or next_sym in self._nullable:
                                if next_sym in self._nullable:
                                    adv = (prod, dot + 1, origin)
                                    prev_bp = backptr.get((i, state), [])
                                    add_state(i, adv, prev_bp + [("eps_nt", next_sym, i)])
                    else:
                        # SCAN
                        if i < n and tokens[i] == next_sym:
                            nxt = (prod, dot + 1, origin)
                            prev_bp = backptr.get((i, state), [])
                            add_state(i + 1, nxt, prev_bp + [("tok", tokens[i])])
                            step_num += 1
                            if step_num <= 250:
                                trace.append({
                                    "step": step_num,
                                    "stack": f"Chart[{i + 1}]",
                                    "input": " ".join(tokens[i + 1:] + [ENDMARKER]),
                                    "action": f"Earley Scan '{tokens[i]}' -> {prod.head} -> ...",
                                    "active_cell": None,
                                    "active_node_id": None
                                })
                else:
                    # COMPLETE
                    if prod.head != aug_head:
                        for p_state in list(chart[origin]):
                            p_prod, p_dot, p_origin = p_state
                            p_body = [] if p_prod.is_epsilon else p_prod.body
                            if p_dot < len(p_body) and p_body[p_dot] == prod.head:
                                adv = (p_prod, p_dot + 1, p_origin)
                                prev_bp = backptr.get((origin, p_state), [])
                                add_state(i, adv, prev_bp + [("nt", i, state)])
                                step_num += 1
                                if step_num <= 250:
                                    trace.append({
                                        "step": step_num,
                                        "stack": f"Chart[{i}]",
                                        "input": " ".join(tokens[i:] + [ENDMARKER]),
                                        "action": f"Earley Complete: {prod.to_string()}",
                                        "active_cell": None,
                                        "active_node_id": None
                                    })

        accept_state = (aug_prod, 1, 0)
        accepted = accept_state in seen[n]

        parse_tree = None
        if accepted:
            node_counter = 0

            def build_node(col: int, st: Tuple[Production, int, int], depth: int = 0) -> Dict:
                nonlocal node_counter
                node_counter += 1
                prod, _, _ = st
                node: Dict = {"id": node_counter, "label": prod.head, "children": []}
                if depth > 60:
                    return node
                if prod.is_epsilon:
                    node_counter += 1
                    node["children"].append({"id": node_counter, "label": EPSILON, "children": []})
                    return node
                children_bp = backptr.get((col, st), [])
                for entry in children_bp:
                    if entry[0] == "tok":
                        node_counter += 1
                        node["children"].append({"id": node_counter, "label": entry[1], "children": []})
                    elif entry[0] == "eps_nt":
                        node_counter += 1
                        eps_parent = {"id": node_counter, "label": entry[1], "children": []}
                        node_counter += 1
                        eps_parent["children"].append({"id": node_counter, "label": EPSILON, "children": []})
                        node["children"].append(eps_parent)
                    elif entry[0] == "nt":
                        _, c_col, c_st = entry
                        node["children"].append(build_node(c_col, c_st, depth + 1))
                return node

            # Unwrap aug_prod -> start_sym
            top_bp = backptr.get((n, accept_state), [])
            if top_bp and top_bp[0][0] == "nt":
                _, s_col, s_st = top_bp[0]
                parse_tree = build_node(s_col, s_st)

            trace.append({
                "step": len(trace) + 1,
                "stack": f"Chart[{n}]",
                "input": ENDMARKER,
                "action": "Accept (Earley General CFG Fallback)",
                "active_cell": None,
                "active_node_id": parse_tree["id"] if parse_tree else None
            })

        return {
            "accepted": accepted,
            "tokens": tokens,
            "trace": trace,
            "parse_tree": parse_tree,
            "error_msg": None if accepted else "Input rejected by both primary parser and Earley general CFG fallback.",
            "error_pos": None,
            "expected_tokens": [],
            "fallback_used": accepted,
            "fallback_parser": "Earley (General CFG)" if accepted else None
        }
