"""
LR(0) and SLR(1) parsing algorithms implemented from first principles.
Includes:
- Augmented grammar creation
- LR(0) item representation
- CLOSURE and GOTO functions
- Canonical Collection of LR(0) item sets (I0, I1, ...)
- State transition diagram (DFA) generation
- LR(0) and SLR(1) ACTION/GOTO table construction with conflict detection
- Bottom-up shift-reduce execution engine with parse tree generation
"""

from typing import Dict, List, Set, Tuple, Optional
from parser_engine.grammar import Grammar, Production, EPSILON, ENDMARKER
from parser_engine.first_follow import FirstFollow


class LR0Item:
    """
    Represents an LR(0) item: [A -> alpha . beta]
    dot_pos is the index in body before which the dot appears.
    If dot_pos == len(body), the dot is at the end (reduce item).
    """
    def __init__(self, production: Production, dot_pos: int = 0):
        self.production = production
        self.dot_pos = dot_pos

    @property
    def head(self) -> str:
        return self.production.head

    @property
    def body(self) -> List[str]:
        return self.production.body

    @property
    def is_dot_at_end(self) -> bool:
        if self.production.is_epsilon:
            return True
        return self.dot_pos >= len(self.body)

    @property
    def next_symbol(self) -> Optional[str]:
        if self.is_dot_at_end:
            return None
        return self.body[self.dot_pos]

    def advance(self) -> 'LR0Item':
        """Returns new item with dot shifted right by 1."""
        return LR0Item(self.production, self.dot_pos + 1)

    def to_string(self) -> str:
        if self.production.is_epsilon:
            return f"{self.head} -> ."

        parts = []
        for i, sym in enumerate(self.body):
            if i == self.dot_pos:
                parts.append(".")
            parts.append(sym)
        if self.dot_pos >= len(self.body):
            parts.append(".")
        return f"{self.head} -> {' '.join(parts)}"

    def __repr__(self) -> str:
        return f"LR0Item({self.to_string()})"

    def __eq__(self, other) -> bool:
        if not isinstance(other, LR0Item):
            return False
        return self.production == other.production and self.dot_pos == other.dot_pos

    def __hash__(self) -> int:
        return hash((self.production, self.dot_pos))


class LRCanonicalCollection:
    """
    Generates the canonical collection of LR(0) item sets and DFA transition graph.
    """
    def __init__(self, grammar: Grammar):
        self.grammar = grammar
        self.augmented_start = f"{grammar.start_symbol}'"
        while self.augmented_start in grammar.non_terminals:
            self.augmented_start += "'"

        # Create augmented production S' -> S
        self.augmented_prod = Production(self.augmented_start, [grammar.start_symbol])
        self.all_productions = [self.augmented_prod] + grammar.productions
        self.non_terminals = [self.augmented_start] + grammar.non_terminals
        self.terminals = grammar.terminals

        # Canonical states and transitions
        self.states: List[List[LR0Item]] = []
        # transitions: (state_idx, symbol) -> next_state_idx
        self.transitions: Dict[Tuple[int, str], int] = {}
        self._build_collection()

    def closure(self, items: Set[LR0Item]) -> List[LR0Item]:
        """
        Computes CLOSURE of a set of items:
        If [A -> α . B β] is in CLOSURE and B is non-terminal,
        add [B -> . γ] for each production B -> γ.
        """
        closure_set = set(items)
        changed = True

        while changed:
            changed = False
            new_items = set()
            for item in closure_set:
                B = item.next_symbol
                if B and B in self.grammar.non_terminals:
                    for p in self.grammar.get_productions_for(B):
                        dot_pos = 0
                        # If production is epsilon, dot is at end
                        initial_item = LR0Item(p, dot_pos=0)
                        if initial_item not in closure_set and initial_item not in new_items:
                            new_items.add(initial_item)
                            changed = True
            closure_set.update(new_items)

        # Return sorted list for deterministic indexing
        return sorted(list(closure_set), key=lambda it: it.to_string())

    def goto(self, items: List[LR0Item], symbol: str) -> List[LR0Item]:
        """
        Computes GOTO(I, X):
        CLOSURE of all items [A -> α X . β] where [A -> α . X β] is in I.
        """
        moved = set()
        for item in items:
            if item.next_symbol == symbol:
                moved.add(item.advance())
        return self.closure(moved)

    def _build_collection(self):
        """Builds all canonical item sets I0, I1, ... and transition DFA."""
        initial_item = LR0Item(self.augmented_prod, dot_pos=0)
        I0 = self.closure({initial_item})
        self.states.append(I0)

        all_symbols = self.grammar.non_terminals + self.terminals

        i = 0
        while i < len(self.states):
            current_state = self.states[i]
            for sym in all_symbols:
                next_state = self.goto(current_state, sym)
                if not next_state:
                    continue

                # Check if next_state already exists
                existing_idx = None
                for idx, s in enumerate(self.states):
                    if set(s) == set(next_state):
                        existing_idx = idx
                        break

                if existing_idx is None:
                    existing_idx = len(self.states)
                    self.states.append(next_state)

                self.transitions[(i, sym)] = existing_idx
            i += 1

    def to_dfa_dict(self) -> Dict:
        """Returns nodes and edges for 3D/2D visual graph rendering."""
        nodes = []
        for idx, items in enumerate(self.states):
            nodes.append({
                "id": idx,
                "label": f"I{idx}",
                "items": [it.to_string() for it in items]
            })

        edges = []
        for (src, sym), dst in self.transitions.items():
            edges.append({
                "from": src,
                "to": dst,
                "symbol": sym,
                "is_non_terminal": sym in self.grammar.non_terminals
            })

        return {"nodes": nodes, "edges": edges}


class LREngine:
    """
    Constructs LR(0) and SLR(1) parsing tables, flags conflicts,
    and runs shift-reduce simulation.
    """
    def __init__(self, grammar: Grammar, first_follow: Optional[FirstFollow] = None):
        self.grammar = grammar
        self.first_follow = first_follow or FirstFollow(grammar)
        self.collection = LRCanonicalCollection(grammar)

        # Tables: (state_idx, symbol) -> list of actions
        # Action string: "s<state>", "r<prod_index>", "acc"
        self.lr0_action: Dict[Tuple[int, str], List[str]] = {}
        self.lr0_goto: Dict[Tuple[int, str], Optional[int]] = {}
        self.slr1_action: Dict[Tuple[int, str], List[str]] = {}
        self.slr1_goto: Dict[Tuple[int, str], Optional[int]] = {}

        self.lr0_conflicts: List[Dict] = []
        self.slr1_conflicts: List[Dict] = []

        self._build_tables()

    def _build_tables(self):
        terminals_with_end = self.grammar.terminals + [ENDMARKER]
        num_states = len(self.collection.states)

        for s in range(num_states):
            for t in terminals_with_end:
                self.lr0_action[(s, t)] = []
                self.slr1_action[(s, t)] = []
            for nt in self.grammar.non_terminals:
                self.lr0_goto[(s, nt)] = None
                self.slr1_goto[(s, nt)] = None

        # 1. Fill GOTO table
        for (s, sym), target in self.collection.transitions.items():
            if sym in self.grammar.non_terminals:
                self.lr0_goto[(s, sym)] = target
                self.slr1_goto[(s, sym)] = target

        # 2. Fill ACTION table
        for s_idx, state_items in enumerate(self.collection.states):
            for item in state_items:
                # Case A: [A -> alpha . a beta] where a is terminal => shift
                next_sym = item.next_symbol
                if next_sym and next_sym in self.grammar.terminals:
                    target_state = self.collection.transitions.get((s_idx, next_sym))
                    if target_state is not None:
                        shift_action = f"s{target_state}"
                        if shift_action not in self.lr0_action[(s_idx, next_sym)]:
                            self.lr0_action[(s_idx, next_sym)].append(shift_action)
                        if shift_action not in self.slr1_action[(s_idx, next_sym)]:
                            self.slr1_action[(s_idx, next_sym)].append(shift_action)

                # Case B: [S' -> S .] => Accept on $
                if item.head == self.collection.augmented_start and item.is_dot_at_end:
                    if "acc" not in self.lr0_action[(s_idx, ENDMARKER)]:
                        self.lr0_action[(s_idx, ENDMARKER)].append("acc")
                    if "acc" not in self.slr1_action[(s_idx, ENDMARKER)]:
                        self.slr1_action[(s_idx, ENDMARKER)].append("acc")

                # Case C: [A -> alpha .] where A != S' => Reduce
                elif item.head != self.collection.augmented_start and item.is_dot_at_end:
                    prod = item.production
                    # Production index in grammar productions (1-based for human clarity)
                    try:
                        prod_idx = self.grammar.productions.index(prod) + 1
                    except ValueError:
                        prod_idx = 1
                    reduce_action = f"r{prod_idx}"

                    # In LR(0): Place reduce in ALL columns of ACTION
                    for t in terminals_with_end:
                        if reduce_action not in self.lr0_action[(s_idx, t)]:
                            self.lr0_action[(s_idx, t)].append(reduce_action)

                    # In SLR(1): Place reduce ONLY in FOLLOW(A)
                    follow_A = self.first_follow.follow.get(item.head, set())
                    for t in follow_A:
                        if t in terminals_with_end:
                            if reduce_action not in self.slr1_action[(s_idx, t)]:
                                self.slr1_action[(s_idx, t)].append(reduce_action)

        # 3. Detect Conflicts
        self._find_conflicts(self.lr0_action, self.lr0_conflicts, "LR(0)")
        self._find_conflicts(self.slr1_action, self.slr1_conflicts, "SLR(1)")

    def _format_action_desc(self, act: str) -> str:
        if act.startswith("s"):
            return f"shift to I{act[1:]}"
        if act.startswith("r"):
            try:
                p_idx = int(act[1:]) - 1
                prod = self.grammar.productions[p_idx]
                return f"reduce {prod.to_string()} ({act})"
            except (ValueError, IndexError):
                return f"reduce {act}"
        if act == "acc":
            return "accept"
        return act

    def _find_conflicts(self, action_table: Dict, conflict_list: List, parser_type: str):
        for (s, term), actions in action_table.items():
            if len(actions) > 1:
                shifts = [a for a in actions if a.startswith("s")]
                reduces = [a for a in actions if a.startswith("r")]
                desc_str = " vs ".join(self._format_action_desc(a) for a in actions)

                if shifts and reduces:
                    c_type = "Shift/Reduce Conflict"
                    reason = f"State I{s}, symbol '{term}': {desc_str}."
                elif len(reduces) > 1:
                    c_type = "Reduce/Reduce Conflict"
                    reason = f"State I{s}, symbol '{term}': {desc_str}."
                else:
                    c_type = "Multiple Action Conflict"
                    reason = f"State I{s}, symbol '{term}': {desc_str}."

                conflict_list.append({
                    "state": s,
                    "terminal": term,
                    "type": c_type,
                    "actions": actions,
                    "reason": reason
                })

    @property
    def is_lr0(self) -> bool:
        return len(self.lr0_conflicts) == 0

    @property
    def is_slr1(self) -> bool:
        return len(self.slr1_conflicts) == 0

    def parse(self, input_text: str, use_slr1: bool = True) -> Dict:
        """
        Executes bottom-up LR parsing on input string.
        Uses SLR(1) table by default (or LR(0) if specified).
        Returns trace, parse tree, error messages.
        """
        action_table = self.slr1_action if use_slr1 else self.lr0_action
        goto_table = self.slr1_goto if use_slr1 else self.lr0_goto

        tokens = self.grammar.tokenize_input(input_text)
        input_stream = tokens + [ENDMARKER]

        node_counter = 0

        def create_node(label: str) -> Dict:
            nonlocal node_counter
            node_counter += 1
            return {"id": node_counter, "label": label, "children": []}

        # Stacks:
        # state_stack: [0, s1, ...]
        # symbol_stack: [$, sym1, ...]
        # node_stack: [None, node1, ...]
        state_stack: List[int] = [0]
        symbol_stack: List[str] = [ENDMARKER]
        node_stack: List[Optional[Dict]] = [None]

        ip = 0
        step_num = 0
        max_steps = 600
        trace = []
        accepted = False
        error_msg = None
        error_pos = None
        expected_tokens = []

        while step_num < max_steps:
            step_num += 1
            curr_state = state_stack[-1]
            curr_tok = input_stream[ip] if ip < len(input_stream) else ENDMARKER

            actions = action_table.get((curr_state, curr_tok), [])

            state_repr = " ".join([f"I{s}" for s in state_stack])
            sym_repr = " ".join(symbol_stack)
            input_repr = " ".join(input_stream[ip:])

            if not actions:
                # Find expected tokens in this state
                expected = [
                    t for t in self.grammar.terminals + [ENDMARKER]
                    if len(action_table.get((curr_state, t), [])) > 0
                ]
                error_msg = (
                    f"Syntax error at token index {ip} ('{curr_tok}') in state I{curr_state}: "
                    f"no ACTION defined. Expected one of: {', '.join(expected)}"
                )
                error_pos = ip
                expected_tokens = expected
                trace.append({
                    "step": step_num,
                    "stack": f"{sym_repr} [{state_repr}]",
                    "input": input_repr,
                    "action": f"Error: No action in I{curr_state} on '{curr_tok}'",
                    "active_cell": {"row": curr_state, "col": curr_tok},
                    "active_node_id": None
                })
                break

            action = actions[0]
            action_desc = action
            if len(actions) > 1:
                action_desc += f" [CONFLICT: {', '.join(actions)}]"

            # 1. SHIFT Action (s<state>)
            if action.startswith("s"):
                next_state = int(action[1:])
                new_node = create_node(curr_tok)

                state_stack.append(next_state)
                symbol_stack.append(curr_tok)
                node_stack.append(new_node)

                trace.append({
                    "step": step_num,
                    "stack": f"{sym_repr} [{state_repr}]",
                    "input": input_repr,
                    "action": f"Shift '{curr_tok}' to state I{next_state}",
                    "active_cell": {"row": curr_state, "col": curr_tok},
                    "active_node_id": new_node["id"]
                })
                ip += 1
                continue

            # 2. REDUCE Action (r<prod_index>)
            elif action.startswith("r"):
                prod_idx = int(action[1:]) - 1
                prod = self.grammar.productions[prod_idx]
                k = 0 if prod.is_epsilon else len(prod.body)

                popped_nodes = []
                for _ in range(k):
                    state_stack.pop()
                    symbol_stack.pop()
                    popped_nodes.insert(0, node_stack.pop())

                top_state = state_stack[-1]
                target_state = goto_table.get((top_state, prod.head))

                if target_state is None:
                    error_msg = f"Internal Error: GOTO[{top_state}, {prod.head}] is undefined."
                    break

                # Create reduced parent node
                parent_node = create_node(prod.head)
                if prod.is_epsilon:
                    eps_node = create_node(EPSILON)
                    parent_node["children"].append(eps_node)
                else:
                    parent_node["children"] = [n for n in popped_nodes if n is not None]

                state_stack.append(target_state)
                symbol_stack.append(prod.head)
                node_stack.append(parent_node)

                trace.append({
                    "step": step_num,
                    "stack": f"{sym_repr} [{state_repr}]",
                    "input": input_repr,
                    "action": f"Reduce by rule ({action}): {prod.to_string()} -> goto I{target_state}",
                    "active_cell": {"row": curr_state, "col": curr_tok},
                    "active_node_id": parent_node["id"]
                })
                continue

            # 3. ACCEPT Action
            elif action == "acc":
                accepted = True
                root_node = node_stack[-1]
                trace.append({
                    "step": step_num,
                    "stack": f"{sym_repr} [{state_repr}]",
                    "input": input_repr,
                    "action": "Accept: Parsing completed successfully!",
                    "active_cell": {"row": curr_state, "col": curr_tok},
                    "active_node_id": root_node["id"] if root_node else None
                })
                break

        root_node = node_stack[-1] if (accepted and node_stack) else None
        return {
            "accepted": accepted,
            "tokens": tokens,
            "trace": trace,
            "parse_tree": root_node,
            "error_msg": error_msg,
            "error_pos": error_pos,
            "expected_tokens": expected_tokens
        }

    def to_dict(self) -> Dict:
        """Returns tables and DFA representation for frontend visualizers."""
        terminals_with_end = self.grammar.terminals + [ENDMARKER]
        num_states = len(self.collection.states)

        lr0_matrix = {}
        slr1_matrix = {}
        for s in range(num_states):
            lr0_matrix[s] = {
                "action": {t: self.lr0_action.get((s, t), []) for t in terminals_with_end},
                "goto": {nt: self.lr0_goto.get((s, nt)) for nt in self.grammar.non_terminals}
            }
            slr1_matrix[s] = {
                "action": {t: self.slr1_action.get((s, t), []) for t in terminals_with_end},
                "goto": {nt: self.slr1_goto.get((s, nt)) for nt in self.grammar.non_terminals}
            }

        return {
            "num_states": num_states,
            "terminals": terminals_with_end,
            "non_terminals": self.grammar.non_terminals,
            "productions": [p.to_string() for p in self.grammar.productions],
            "lr0_table": lr0_matrix,
            "slr1_table": slr1_matrix,
            "lr0_conflicts": self.lr0_conflicts,
            "slr1_conflicts": self.slr1_conflicts,
            "is_lr0": self.is_lr0,
            "is_slr1": self.is_slr1,
            "dfa": self.collection.to_dfa_dict()
        }
