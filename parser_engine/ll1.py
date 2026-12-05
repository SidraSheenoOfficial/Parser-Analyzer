"""
LL(1) Table construction, conflict detection, stack-based parser simulator,
and parse tree generator with educational step traces.
"""

from typing import Dict, List, Set, Tuple, Optional
from parser_engine.grammar import Grammar, Production, EPSILON, ENDMARKER
from parser_engine.first_follow import FirstFollow


class LL1Parser:
    """
    Implements LL(1) predictive parsing table construction,
    conflict detection (FIRST/FIRST and FIRST/FOLLOW),
    and step-by-step stack simulation with parse tree building.
    """
    def __init__(self, grammar: Grammar, first_follow: Optional[FirstFollow] = None):
        self.grammar = grammar
        self.first_follow = first_follow or FirstFollow(grammar)
        self.table: Dict[Tuple[str, str], List[Production]] = {}
        self.conflicts: List[Dict] = []
        self._build_table()

    def _build_table(self):
        """
        Builds the LL(1) parsing table M[A, a].
        Algorithm:
        For each production A -> α:
        1. For each terminal a in FIRST(α) (except ε):
           Add A -> α to M[A, a].
        2. If ε is in FIRST(α):
           For each terminal b in FOLLOW(A) (including $):
             Add A -> α to M[A, b].
        """
        all_terminals = self.grammar.terminals + [ENDMARKER]
        for nt in self.grammar.non_terminals:
            for term in all_terminals:
                self.table[(nt, term)] = []

        for p in self.grammar.productions:
            head = p.head
            body = p.body

            first_body = self.first_follow.first_of_sequence(body)

            # Rule 1: for each terminal a in FIRST(alpha)
            for a in first_body:
                if a != EPSILON and a in all_terminals:
                    self.table[(head, a)].append(p)

            # Rule 2: if epsilon in FIRST(alpha)
            if EPSILON in first_body or p.is_epsilon:
                for b in self.first_follow.follow.get(head, set()):
                    if b in all_terminals and p not in self.table[(head, b)]:
                        self.table[(head, b)].append(p)

        # Detect conflicts (multiple entries in any cell M[A, a])
        for (nt, term), prods in self.table.items():
            if len(prods) > 1:
                # Classify conflict
                c_type = "FIRST/FIRST Conflict"
                # If one is epsilon and one is non-epsilon
                has_eps = any(p.is_epsilon or (EPSILON in self.first_follow.first_of_sequence(p.body)) for p in prods)
                if has_eps:
                    c_type = "FIRST/FOLLOW Conflict"

                rules_str = [p.to_string() for p in prods]
                self.conflicts.append({
                    "row": nt,
                    "col": term,
                    "type": c_type,
                    "rules": rules_str,
                    "reason": f"Cell M[{nt}, {term}] has {len(prods)} candidate rules: {', '.join(rules_str)}. "
                              f"Causes nondeterminism in LL(1) parsing ({c_type})."
                })

    @property
    def is_ll1(self) -> bool:
        return len(self.conflicts) == 0

    def parse(self, input_text: str) -> Dict:
        """
        Simulates LL(1) stack-based parsing on the input string.
        Returns detailed step trace, parse tree (if accepted), and error info.
        """
        tokens = self.grammar.tokenize_input(input_text)
        input_stream = tokens + [ENDMARKER]

        # Stack contains pairs of (symbol, node_id)
        # Tree node structure: {"id": int, "label": str, "children": []}
        node_counter = 0

        def create_node(label: str) -> Dict:
            nonlocal node_counter
            node_counter += 1
            return {"id": node_counter, "label": label, "children": []}

        root_node = create_node(self.grammar.start_symbol)
        all_nodes = {root_node["id"]: root_node}

        # Stack holds (symbol, node_id or None)
        stack = [(ENDMARKER, None), (self.grammar.start_symbol, root_node["id"])]
        ip = 0  # input pointer

        trace = []
        step_num = 0
        accepted = False
        error_msg = None
        error_pos = None
        expected_tokens = []

        max_steps = 500  # Guard against infinite loops on conflict grammars

        while step_num < max_steps:
            step_num += 1
            current_sym = input_stream[ip] if ip < len(input_stream) else ENDMARKER
            stack_top, current_node_id = stack[-1] if stack else (None, None)

            # Representation for trace
            stack_repr = " ".join([sym for sym, _ in stack])
            input_repr = " ".join(input_stream[ip:])

            # Condition 1: Stack is empty
            if not stack:
                if current_sym == ENDMARKER:
                    accepted = True
                    trace.append({
                        "step": step_num,
                        "stack": stack_repr,
                        "input": input_repr,
                        "action": "Accepted successfully",
                        "active_cell": None,
                        "active_node_id": None
                    })
                else:
                    error_msg = f"Unexpected trailing tokens: {' '.join(input_stream[ip:])}"
                    error_pos = ip
                break

            # Condition 2: Stack top matches input terminal
            if stack_top == current_sym:
                if stack_top == ENDMARKER:
                    # Parse complete!
                    stack.pop()
                    accepted = True
                    trace.append({
                        "step": step_num,
                        "stack": stack_repr,
                        "input": input_repr,
                        "action": "Accept: Endmarker matched",
                        "active_cell": None,
                        "active_node_id": current_node_id
                    })
                    break
                else:
                    # Match terminal
                    stack.pop()
                    trace.append({
                        "step": step_num,
                        "stack": stack_repr,
                        "input": input_repr,
                        "action": f"Match '{current_sym}'",
                        "active_cell": None,
                        "active_node_id": current_node_id
                    })
                    ip += 1
                    continue

            # Condition 3: Stack top is a terminal that does not match
            if stack_top in self.grammar.terminals or stack_top == ENDMARKER:
                error_msg = f"Syntax error at token index {ip} ('{current_sym}'): expected '{stack_top}'"
                error_pos = ip
                expected_tokens = [stack_top]
                trace.append({
                    "step": step_num,
                    "stack": stack_repr,
                    "input": input_repr,
                    "action": f"Error: Mismatched terminal. Expected '{stack_top}', found '{current_sym}'",
                    "active_cell": None,
                    "active_node_id": current_node_id
                })
                break

            # Condition 4: Stack top is a Non-Terminal
            nt = stack_top
            cell_prods = self.table.get((nt, current_sym), [])

            if not cell_prods:
                # Find valid expected terminals for this non-terminal
                valid_expected = [
                    t for t in self.grammar.terminals + [ENDMARKER]
                    if len(self.table.get((nt, t), [])) > 0
                ]
                error_msg = (
                    f"Syntax error at token index {ip} ('{current_sym}'): no rule in table M[{nt}, {current_sym}]. "
                    f"Expected one of: {', '.join(valid_expected)}"
                )
                error_pos = ip
                expected_tokens = valid_expected
                trace.append({
                    "step": step_num,
                    "stack": stack_repr,
                    "input": input_repr,
                    "action": f"Error: No production in M[{nt}, {current_sym}]",
                    "active_cell": {"row": nt, "col": current_sym},
                    "active_node_id": current_node_id
                })
                break

            # Pick production (if conflict, pick first and note conflict in action)
            prod = cell_prods[0]
            action_desc = f"Output {prod.to_string()}"
            if len(cell_prods) > 1:
                action_desc += f" [CONFLICT: {len(cell_prods)} rules available]"

            trace.append({
                "step": step_num,
                "stack": stack_repr,
                "input": input_repr,
                "action": action_desc,
                "active_cell": {"row": nt, "col": current_sym},
                "active_node_id": current_node_id
            })

            # Pop the non-terminal
            stack.pop()
            parent_node = all_nodes.get(current_node_id) if current_node_id else None

            # Push symbols in reverse order (except epsilon)
            if prod.is_epsilon:
                if parent_node:
                    eps_node = create_node(EPSILON)
                    parent_node["children"].append(eps_node)
            else:
                child_nodes = []
                for sym in prod.body:
                    c_node = create_node(sym)
                    all_nodes[c_node["id"]] = c_node
                    child_nodes.append(c_node)

                if parent_node:
                    parent_node["children"].extend(child_nodes)

                # Push onto stack in reverse order so leftmost symbol is on top
                for sym, c_node in zip(reversed(prod.body), reversed(child_nodes)):
                    stack.append((sym, c_node["id"]))

        if step_num >= max_steps and not accepted and not error_msg:
            error_msg = "Execution exceeded maximum step limit (possible recursive loop due to grammar conflicts)."

        return {
            "accepted": accepted,
            "tokens": tokens,
            "trace": trace,
            "parse_tree": root_node if accepted else None,
            "error_msg": error_msg,
            "error_pos": error_pos,
            "expected_tokens": expected_tokens
        }

    def to_dict(self) -> Dict:
        """Returns the LL(1) parsing table structure for UI display."""
        all_terminals = self.grammar.terminals + [ENDMARKER]
        matrix = {}
        for nt in self.grammar.non_terminals:
            matrix[nt] = {}
            for term in all_terminals:
                prods = self.table.get((nt, term), [])
                matrix[nt][term] = [p.to_string() for p in prods]

        return {
            "non_terminals": self.grammar.non_terminals,
            "terminals": all_terminals,
            "table": matrix,
            "conflicts": self.conflicts,
            "is_ll1": self.is_ll1
        }
