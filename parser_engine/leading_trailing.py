"""
LEADING and TRAILING sets, operator grammar validation,
and precedence relation matrix calculation for Operator Precedence Parsing.
"""

from typing import Dict, Set, List, Tuple, Optional
from parser_engine.grammar import Grammar, Production, EPSILON, ENDMARKER


class OperatorPrecedenceEngine:
    """
    Handles Operator Grammar checks, LEADING and TRAILING computation,
    precedence relation table (<, =, >), and conflict detection.
    """
    def __init__(self, grammar: Grammar):
        self.grammar = grammar
        self.is_operator_grammar, self.grammar_issues = self._check_operator_grammar()
        self.leading: Dict[str, Set[str]] = {nt: set() for nt in self.grammar.non_terminals}
        self.trailing: Dict[str, Set[str]] = {nt: set() for nt in self.grammar.non_terminals}
        self.leading_derivations: List[Dict[str, str]] = []
        self.trailing_derivations: List[Dict[str, str]] = []
        self.table: Dict[Tuple[str, str], Set[str]] = {}
        self.conflicts: List[Dict[str, str]] = []

        if self.is_operator_grammar:
            self._compute_leading()
            self._compute_trailing()
            self._compute_precedence_table()

    def _check_operator_grammar(self) -> Tuple[bool, List[str]]:
        """
        An operator grammar satisfies:
        1. No ε-productions: A -> ε is illegal.
        2. No two adjacent non-terminals on the RHS: A -> ... B C ... is illegal.
        3. No two different productions share an identical RHS (ambiguous reduction).
        4. No ambiguous unit productions (multiple unit rules for one head or unit cycles).
        """
        issues = []
        rhs_map: Dict[Tuple[str, ...], List[Production]] = {}
        unit_by_head: Dict[str, List[Production]] = {}
        unit_edges: Dict[str, Set[str]] = {}

        for p in self.grammar.productions:
            if p.is_epsilon:
                issues.append(f"Contains ε-production '{p.to_string()}', forbidden in Operator Grammars.")
                continue

            body = p.body
            for i in range(len(body) - 1):
                if body[i] in self.grammar.non_terminals and body[i + 1] in self.grammar.non_terminals:
                    issues.append(
                        f"Production '{p.to_string()}' contains adjacent non-terminals '{body[i]}' and '{body[i+1]}'."
                    )

            rhs_key = tuple(body)
            rhs_map.setdefault(rhs_key, []).append(p)

            if len(body) == 1 and body[0] in self.grammar.non_terminals:
                unit_by_head.setdefault(p.head, []).append(p)
                unit_edges.setdefault(p.head, set()).add(body[0])

        # Check identical RHS across different productions
        for rhs_key, prods in rhs_map.items():
            if len(prods) > 1:
                p1, p2 = prods[0], prods[1]
                issues.append(
                    f"Productions '{p1.to_string()}' and '{p2.to_string()}' have identical right-hand sides, "
                    f"so the parser cannot decide which one to reduce by."
                )

        # Check ambiguous multiple unit productions for the same non-terminal
        for head, u_prods in unit_by_head.items():
            if len(u_prods) > 1:
                rules_str = ", ".join(f"'{p.to_string()}'" for p in u_prods)
                issues.append(
                    f"Non-terminal '{head}' has multiple unit productions ({rules_str}), "
                    f"making handle reduction ambiguous."
                )

        # Check unit-production cycles (A ->+ A)
        for start_nt in unit_edges:
            visited: Set[str] = set()
            stack = list(unit_edges.get(start_nt, ()))
            while stack:
                curr = stack.pop()
                if curr == start_nt:
                    issues.append(
                        f"Unit-production cycle involving '{start_nt}' makes handle reduction ambiguous."
                    )
                    break
                if curr not in visited:
                    visited.add(curr)
                    stack.extend(unit_edges.get(curr, ()))

        return (len(issues) == 0, issues)

    def _compute_leading(self):
        """
        Computes LEADING(A) for each non-terminal A:
        1. If A -> a α or A -> B a α (a in Σ, B in V), add a to LEADING(A).
        2. If A -> B α and b in LEADING(B), add b to LEADING(A).
        """
        changed = True
        while changed:
            changed = False
            for p in self.grammar.productions:
                head = p.head
                body = p.body
                if not body or p.is_epsilon:
                    continue

                # Condition 1a: A -> a α
                if body[0] in self.grammar.terminals:
                    a = body[0]
                    if a not in self.leading[head]:
                        self.leading[head].add(a)
                        changed = True
                        self.leading_derivations.append({
                            "non_terminal": head,
                            "added": a,
                            "rule": p.to_string(),
                            "reason": f"Direct first terminal in rule: '{head} -> {a} ...'"
                        })

                # Condition 1b: A -> B a α
                elif len(body) >= 2 and body[0] in self.grammar.non_terminals and body[1] in self.grammar.terminals:
                    a = body[1]
                    if a not in self.leading[head]:
                        self.leading[head].add(a)
                        changed = True
                        self.leading_derivations.append({
                            "non_terminal": head,
                            "added": a,
                            "rule": p.to_string(),
                            "reason": f"Terminal '{a}' follows non-terminal '{body[0]}' in '{head} -> {body[0]} {a} ...'"
                        })

                # Condition 2: If A -> B α, propagate LEADING(B) into LEADING(A)
                if body[0] in self.grammar.non_terminals:
                    B = body[0]
                    new_tokens = self.leading[B] - self.leading[head]
                    if new_tokens:
                        self.leading[head].update(new_tokens)
                        changed = True
                        for tok in sorted(new_tokens):
                            self.leading_derivations.append({
                                "non_terminal": head,
                                "added": tok,
                                "rule": p.to_string(),
                                "reason": f"Propagated '{tok}' from LEADING({B}) via rule '{head} -> {B} ...'"
                            })

    def _compute_trailing(self):
        """
        Computes TRAILING(A) for each non-terminal A:
        1. If A -> α a or A -> α a B (a in Σ, B in V), add a to TRAILING(A).
        2. If A -> α B and b in TRAILING(B), add b to TRAILING(A).
        """
        changed = True
        while changed:
            changed = False
            for p in self.grammar.productions:
                head = p.head
                body = p.body
                if not body or p.is_epsilon:
                    continue

                # Condition 1a: A -> α a
                if body[-1] in self.grammar.terminals:
                    a = body[-1]
                    if a not in self.trailing[head]:
                        self.trailing[head].add(a)
                        changed = True
                        self.trailing_derivations.append({
                            "non_terminal": head,
                            "added": a,
                            "rule": p.to_string(),
                            "reason": f"Direct last terminal in rule: '{head} -> ... {a}'"
                        })

                # Condition 1b: A -> α a B
                elif len(body) >= 2 and body[-1] in self.grammar.non_terminals and body[-2] in self.grammar.terminals:
                    a = body[-2]
                    if a not in self.trailing[head]:
                        self.trailing[head].add(a)
                        changed = True
                        self.trailing_derivations.append({
                            "non_terminal": head,
                            "added": a,
                            "rule": p.to_string(),
                            "reason": f"Terminal '{a}' precedes last non-terminal in '{head} -> ... {a} {body[-1]}'"
                        })

                # Condition 2: If A -> α B, propagate TRAILING(B) into TRAILING(A)
                if body[-1] in self.grammar.non_terminals:
                    B = body[-1]
                    new_tokens = self.trailing[B] - self.trailing[head]
                    if new_tokens:
                        self.trailing[head].update(new_tokens)
                        changed = True
                        for tok in sorted(new_tokens):
                            self.trailing_derivations.append({
                                "non_terminal": head,
                                "added": tok,
                                "rule": p.to_string(),
                                "reason": f"Propagated '{tok}' from TRAILING({B}) via rule '{head} -> ... {B}'"
                            })

    def _compute_precedence_table(self):
        """
        Builds Operator Precedence relation table:
        Relations:
        - a = b: if A -> α a b β or A -> α a B b β
        - a < b: if A -> α a B β and b in LEADING(B)
        - a > b: if A -> α B b β and a in TRAILING(B)
        - $ < b: for all b in LEADING(S)
        - a > $: for all a in TRAILING(S)
        - $ = $: acceptance delimiter
        """
        terms = self.grammar.terminals + [ENDMARKER]
        for t1 in terms:
            for t2 in terms:
                self.table[(t1, t2)] = set()

        for p in self.grammar.productions:
            body = p.body
            n = len(body)

            for i in range(n - 1):
                # a = b if a b
                if body[i] in self.grammar.terminals and body[i + 1] in self.grammar.terminals:
                    self.table[(body[i], body[i + 1])].add("=")

                # a = b if a B b
                if i < n - 2:
                    if (body[i] in self.grammar.terminals and
                        body[i + 1] in self.grammar.non_terminals and
                        body[i + 2] in self.grammar.terminals):
                        self.table[(body[i], body[i + 2])].add("=")

                # a < b if a B and b in LEADING(B)
                if body[i] in self.grammar.terminals and body[i + 1] in self.grammar.non_terminals:
                    a = body[i]
                    B = body[i + 1]
                    for b in self.leading.get(B, set()):
                        self.table[(a, b)].add("<")

                # a > b if B b and a in TRAILING(B)
                if body[i] in self.grammar.non_terminals and body[i + 1] in self.grammar.terminals:
                    B = body[i]
                    b = body[i + 1]
                    for a in self.trailing.get(B, set()):
                        self.table[(a, b)].add(">")

        # Endmarker $ relations
        start = self.grammar.start_symbol
        for b in self.leading.get(start, set()):
            self.table[(ENDMARKER, b)].add("<")

        for a in self.trailing.get(start, set()):
            self.table[(a, ENDMARKER)].add(">")

        self.table[(ENDMARKER, ENDMARKER)].add("accept")

        # Conflict check: more than one relation in any cell
        for (t1, t2), rels in self.table.items():
            valid_rels = rels - {"accept"}
            if len(valid_rels) > 1:
                self.conflicts.append({
                    "row": t1,
                    "col": t2,
                    "relations": list(valid_rels),
                    "reason": f"Multiple precedence relations {list(valid_rels)} defined between '{t1}' and '{t2}'"
                })

    @property
    def has_conflicts(self) -> bool:
        return len(self.conflicts) > 0

    def to_dict(self) -> Dict:
        """Returns structured data for frontend rendering."""
        terminals_with_end = self.grammar.terminals + [ENDMARKER]
        matrix = {}
        for t1 in terminals_with_end:
            matrix[t1] = {}
            for t2 in terminals_with_end:
                rels = self.table.get((t1, t2), set())
                matrix[t1][t2] = list(rels)

        return {
            "is_operator_grammar": self.is_operator_grammar,
            "grammar_issues": self.grammar_issues,
            "leading": {nt: sorted(list(self.leading.get(nt, set()))) for nt in self.grammar.non_terminals},
            "trailing": {nt: sorted(list(self.trailing.get(nt, set()))) for nt in self.grammar.non_terminals},
            "leading_derivations": self.leading_derivations,
            "trailing_derivations": self.trailing_derivations,
            "terminals": terminals_with_end,
            "matrix": matrix,
            "conflicts": self.conflicts,
            "has_conflicts": len(self.conflicts) > 0
        }
