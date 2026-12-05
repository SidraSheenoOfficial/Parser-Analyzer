"""
FIRST and FOLLOW set computation with detailed mathematical derivation steps.
Designed for students and viva explanations.
"""

from typing import Dict, Set, List, Tuple
from parser_engine.grammar import Grammar, Production, EPSILON, ENDMARKER


class FirstFollow:
    """
    Computes FIRST and FOLLOW sets with comprehensive step-by-step
    derivation logs for student study and viva explanations.
    """
    def __init__(self, grammar: Grammar):
        self.grammar = grammar
        self.first: Dict[str, Set[str]] = {}
        self.follow: Dict[str, Set[str]] = {}
        self.nullable: Set[str] = set()
        self.first_derivations: List[Dict[str, str]] = []
        self.follow_derivations: List[Dict[str, str]] = []
        self._compute_first()
        self._compute_follow()

    def _compute_first(self):
        """
        Computes FIRST(X) for all symbols using iterative fixed-point algorithm.
        Rules:
        1. If X is a terminal, FIRST(X) = {X}.
        2. If X -> ε is a production, then add ε to FIRST(X).
        3. If X -> Y1 Y2 ... Yk:
           - add FIRST(Y1) - {ε} to FIRST(X)
           - if Y1 can derive ε, also add FIRST(Y2) - {ε}, and so forth
           - if all Y1..Yk derive ε, add ε to FIRST(X).
        """
        # Initialize
        for t in self.grammar.terminals:
            self.first[t] = {t}

        for nt in self.grammar.non_terminals:
            self.first[nt] = set()

        self.first[EPSILON] = {EPSILON}
        self.first[ENDMARKER] = {ENDMARKER}

        # Rule 2: Epsilon productions
        for p in self.grammar.productions:
            if p.is_epsilon:
                if EPSILON not in self.first[p.head]:
                    self.first[p.head].add(EPSILON)
                    self.nullable.add(p.head)
                    self.first_derivations.append({
                        "symbol": p.head,
                        "added": EPSILON,
                        "rule": p.to_string(),
                        "reason": f"Direct ε-production: {p.head} -> ε"
                    })

        # Iterative propagation
        changed = True
        iteration = 0
        while changed:
            iteration += 1
            changed = False
            for p in self.grammar.productions:
                if p.is_epsilon:
                    continue

                head = p.head
                all_derived_epsilon = True

                for sym in p.body:
                    # Get current FIRST(sym)
                    sym_first = self.first.get(sym, set())
                    non_eps = sym_first - {EPSILON}

                    # Add non-epsilon symbols from FIRST(sym) to FIRST(head)
                    before_count = len(self.first[head])
                    new_tokens = non_eps - self.first[head]
                    if new_tokens:
                        self.first[head].update(new_tokens)
                        changed = True
                        for tok in sorted(new_tokens):
                            self.first_derivations.append({
                                "symbol": head,
                                "added": tok,
                                "rule": p.to_string(),
                                "reason": f"From production {p.to_string()}: symbol '{sym}' includes '{tok}' in FIRST({sym})"
                            })

                    # If sym cannot derive epsilon, stop looking at subsequent symbols
                    if EPSILON not in sym_first:
                        all_derived_epsilon = False
                        break

                # If all symbols in RHS derive epsilon, add epsilon to FIRST(head)
                if all_derived_epsilon:
                    if EPSILON not in self.first[head]:
                        self.first[head].add(EPSILON)
                        self.nullable.add(head)
                        changed = True
                        self.first_derivations.append({
                            "symbol": head,
                            "added": EPSILON,
                            "rule": p.to_string(),
                            "reason": f"All symbols in RHS of {p.to_string()} derive ε"
                        })

    def first_of_sequence(self, sequence: List[str]) -> Set[str]:
        """
        Computes FIRST(X1 X2 ... Xn) for a string of symbols.
        Used extensively in LL(1) table construction and SLR(1).
        """
        if not sequence:
            return {EPSILON}

        result = set()
        all_derive_eps = True

        for sym in sequence:
            if sym == EPSILON:
                continue

            sym_first = self.first.get(sym, {sym})
            result.update(sym_first - {EPSILON})

            if EPSILON not in sym_first:
                all_derive_eps = False
                break

        if all_derive_eps:
            result.add(EPSILON)

        return result

    def _compute_follow(self):
        """
        Computes FOLLOW(A) for all non-terminals.
        Rules:
        1. Place $ in FOLLOW(S), where S is the start symbol and $ is the input endmarker.
        2. If there is a production A -> α B β:
           - everything in FIRST(β) (except ε) is in FOLLOW(B).
        3. If there is a production A -> α B, or A -> α B β where FIRST(β) contains ε:
           - everything in FOLLOW(A) is in FOLLOW(B).
        """
        for nt in self.grammar.non_terminals:
            self.follow[nt] = set()

        # Rule 1: Add $ to start symbol
        start = self.grammar.start_symbol
        self.follow[start].add(ENDMARKER)
        self.follow_derivations.append({
            "non_terminal": start,
            "added": ENDMARKER,
            "rule": f"Start symbol rule",
            "reason": f"'{start}' is the start symbol, so '{ENDMARKER}' is placed in FOLLOW({start})"
        })

        # Iterative propagation
        changed = True
        iteration = 0
        while changed:
            iteration += 1
            changed = False

            for p in self.grammar.productions:
                head = p.head
                body = p.body
                if p.is_epsilon:
                    continue

                k = len(body)
                for i in range(k):
                    B = body[i]
                    if B not in self.grammar.non_terminals:
                        continue

                    # β is the sequence of symbols following B: body[i+1:]
                    beta = body[i + 1:]
                    first_beta = self.first_of_sequence(beta)

                    # Rule 2: Add FIRST(β) - {ε} to FOLLOW(B)
                    new_from_beta = (first_beta - {EPSILON}) - self.follow[B]
                    if new_from_beta:
                        self.follow[B].update(new_from_beta)
                        changed = True
                        for tok in sorted(new_from_beta):
                            beta_str = " ".join(beta) if beta else "ε"
                            self.follow_derivations.append({
                                "non_terminal": B,
                                "added": tok,
                                "rule": p.to_string(),
                                "reason": f"Rule 2 (A -> α B β): '{tok}' is in FIRST({beta_str})"
                            })

                    # Rule 3: If β is empty or derives ε, add FOLLOW(A) to FOLLOW(B)
                    if EPSILON in first_beta:
                        new_from_head = self.follow[head] - self.follow[B]
                        if new_from_head:
                            self.follow[B].update(new_from_head)
                            changed = True
                            for tok in sorted(new_from_head):
                                self.follow_derivations.append({
                                    "non_terminal": B,
                                    "added": tok,
                                    "rule": p.to_string(),
                                    "reason": f"Rule 3 (A -> α B β with β =>* ε): Added '{tok}' from FOLLOW({head})"
                                })

    def to_dict(self) -> Dict:
        """Returns structured data for API and UI rendering."""
        return {
            "first": {nt: sorted(list(self.first.get(nt, set()))) for nt in self.grammar.non_terminals},
            "follow": {nt: sorted(list(self.follow.get(nt, set()))) for nt in self.grammar.non_terminals},
            "first_derivations": self.first_derivations,
            "follow_derivations": self.follow_derivations,
            "nullable": sorted(list(self.nullable))
        }
