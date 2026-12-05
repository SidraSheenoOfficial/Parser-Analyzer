"""
CLR(1) and LALR(1) parsing algorithms implemented from first principles.
Includes:
- LR(1) item representation with lookahead
- CLOSURE and GOTO for LR(1) items
- Canonical LR(1) collection (CLR(1)) item-set construction
- LALR(1): merging LR(1) states with identical LR(0) cores
- ACTION/GOTO table construction with conflict detection
- Bottom-up shift-reduce simulation with parse tree generation
"""

from typing import Dict, FrozenSet, List, Optional, Set, Tuple
from parser_engine.grammar import Grammar, Production, EPSILON, ENDMARKER
from parser_engine.first_follow import FirstFollow


class LR1Item:
    """
    Represents an LR(1) item: [A -> alpha . beta, lookahead]
    dot_pos is the index in body before which the dot appears.
    If dot_pos >= len(body) (or epsilon production), the dot is at the end.
    lookahead is a frozenset of terminal strings.
    """

    def __init__(self, production: Production, dot_pos: int, lookahead: FrozenSet[str]):
        self.production = production
        self.dot_pos = dot_pos
        self.lookahead = lookahead  # frozenset of terminal strings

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

    def advance(self) -> 'LR1Item':
        """Returns new item with dot shifted right by 1, keeping lookahead."""
        return LR1Item(self.production, self.dot_pos + 1, self.lookahead)

    def lr0_core(self) -> Tuple:
        """Returns the LR(0) core (production, dot_pos) for LALR state merging."""
        return (self.production, self.dot_pos)

    def to_string(self) -> str:
        la_str = "/".join(sorted(self.lookahead))
        if self.production.is_epsilon:
            return f"{self.head} -> . , [{la_str}]"

        parts = []
        for i, sym in enumerate(self.body):
            if i == self.dot_pos:
                parts.append(".")
            parts.append(sym)
        if self.dot_pos >= len(self.body):
            parts.append(".")
        return f"{self.head} -> {' '.join(parts)} , [{la_str}]"

    def __repr__(self) -> str:
        return f"LR1Item({self.to_string()})"

    def __eq__(self, other) -> bool:
        if not isinstance(other, LR1Item):
            return False
        return (self.production == other.production
                and self.dot_pos == other.dot_pos
                and self.lookahead == other.lookahead)

    def __hash__(self) -> int:
        return hash((self.production, self.dot_pos, self.lookahead))


def _first_of_sequence(seq: List[str], first_sets: Dict[str, Set[str]],
                        terminals: Set[str]) -> Set[str]:
    """
    Computes FIRST of a sequence of symbols (list of grammar symbols).
    Returns a set of terminals (may include EPSILON).
    """
    result: Set[str] = set()
    for sym in seq:
        if sym in terminals or sym == ENDMARKER:
            result.add(sym)
            return result  # No epsilon propagation past a terminal
        # It's a non-terminal
        sym_first = first_sets.get(sym, set())
        result.update(sym_first - {EPSILON})
        if EPSILON not in sym_first:
            return result
    # All symbols can derive epsilon
    result.add(EPSILON)
    return result


class LR1Collection:
    """
    Generates the canonical collection of LR(1) item sets and DFA transitions.
    Used directly by CLR1Engine; also basis for LALR1Engine merging.
    """

    def __init__(self, grammar: Grammar, first_follow: FirstFollow):
        self.grammar = grammar
        self.first_follow = first_follow

        self.augmented_start = f"{grammar.start_symbol}'"
        while self.augmented_start in grammar.non_terminals:
            self.augmented_start += "'"

        self.augmented_prod = Production(self.augmented_start, [grammar.start_symbol])
        self.all_productions = [self.augmented_prod] + grammar.productions

        self._terminals_set: Set[str] = set(grammar.terminals) | {ENDMARKER}
        self._nonterminals_set: Set[str] = set(grammar.non_terminals) | {self.augmented_start}

        # States as list of frozensets of LR1Items, plus transitions
        self.states: List[FrozenSet[LR1Item]] = []
        self.transitions: Dict[Tuple[int, str], int] = {}
        self._build_collection()

    def _compute_first_of_seq(self, seq: List[str]) -> Set[str]:
        """Compute FIRST of a symbol sequence."""
        return _first_of_sequence(seq, self.first_follow.first, self._terminals_set)

    def closure(self, items: FrozenSet[LR1Item]) -> FrozenSet[LR1Item]:
        """
        Computes LR(1) CLOSURE:
        For each [A -> alpha . B beta, a], and each production B -> gamma,
        add [B -> . gamma, b] for each b in FIRST(beta a) \\ {epsilon}.
        """
        core_to_la: Dict[Tuple[Production, int], Set[str]] = {}
        for item in items:
            key = (item.production, item.dot_pos)
            if key not in core_to_la:
                core_to_la[key] = set()
            core_to_la[key].update(item.lookahead)

        changed = True
        while changed:
            changed = False
            for (prod, dot_pos), la_set in list(core_to_la.items()):
                if prod.is_epsilon or dot_pos >= len(prod.body):
                    continue
                B = prod.body[dot_pos]
                if B not in self._nonterminals_set or B == self.augmented_start:
                    continue

                beta = prod.body[dot_pos + 1:]
                lookaheads_for_B: Set[str] = set()
                for b_terminal in list(la_set):
                    first_seq = self._compute_first_of_seq(beta + [b_terminal])
                    lookaheads_for_B.update(first_seq - {EPSILON})

                if not lookaheads_for_B:
                    continue

                for b_prod in self.grammar.get_productions_for(B):
                    b_key = (b_prod, 0)
                    if b_key not in core_to_la:
                        core_to_la[b_key] = set(lookaheads_for_B)
                        changed = True
                    elif not lookaheads_for_B.issubset(core_to_la[b_key]):
                        core_to_la[b_key].update(lookaheads_for_B)
                        changed = True

        return frozenset(
            LR1Item(prod, dot_pos, frozenset(la))
            for (prod, dot_pos), la in core_to_la.items()
        )

    def goto(self, state: FrozenSet[LR1Item], symbol: str) -> FrozenSet[LR1Item]:
        """Computes GOTO(I, X): closure of all items with dot advanced past X."""
        moved: Set[LR1Item] = set()
        for item in state:
            if item.next_symbol == symbol:
                moved.add(item.advance())
        if not moved:
            return frozenset()
        return self.closure(frozenset(moved))

    def _build_collection(self):
        """Builds full canonical LR(1) collection."""
        initial_item = LR1Item(self.augmented_prod, 0, frozenset([ENDMARKER]))
        I0 = self.closure(frozenset([initial_item]))
        self.states.append(I0)

        all_symbols = (list(self.grammar.non_terminals)
                       + self.grammar.terminals
                       + [self.augmented_start])

        i = 0
        while i < len(self.states):
            current_state = self.states[i]
            for sym in all_symbols:
                next_state = self.goto(current_state, sym)
                if not next_state:
                    continue

                existing_idx = None
                for idx, s in enumerate(self.states):
                    if s == next_state:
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
        for idx, state in enumerate(self.states):
            sorted_items = sorted(state, key=lambda it: it.to_string())
            nodes.append({
                "id": idx,
                "label": f"I{idx}",
                "items": [it.to_string() for it in sorted_items]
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


class CLR1Engine:
    """
    Constructs Canonical LR(1) parsing tables, flags conflicts,
    and runs shift-reduce simulation.
    """

    def __init__(self, grammar: Grammar, first_follow: Optional[FirstFollow] = None):
        self.grammar = grammar
        self.first_follow = first_follow or FirstFollow(grammar)
        self.collection = LR1Collection(grammar, self.first_follow)
        self.augmented_start = self.collection.augmented_start
        self.augmented_prod = self.collection.augmented_prod

        # Tables: (state_idx, symbol) -> list of action strings
        self.action_table: Dict[Tuple[int, str], List[str]] = {}
        self.goto_table: Dict[Tuple[int, str], Optional[int]] = {}

        self.clr1_conflicts: List[Dict] = []

        self._build_tables()

    def _build_tables(self):
        terminals_with_end = self.grammar.terminals + [ENDMARKER]
        num_states = len(self.collection.states)

        for s in range(num_states):
            for t in terminals_with_end:
                self.action_table[(s, t)] = []
            for nt in self.grammar.non_terminals:
                self.goto_table[(s, nt)] = None

        # Fill GOTO
        for (s, sym), target in self.collection.transitions.items():
            if sym in self.grammar.non_terminals:
                self.goto_table[(s, sym)] = target

        # Fill ACTION
        for s_idx, state_items in enumerate(self.collection.states):
            for item in state_items:
                next_sym = item.next_symbol
                # Case A: Shift on terminal
                if next_sym and next_sym in self.grammar.terminals:
                    target_state = self.collection.transitions.get((s_idx, next_sym))
                    if target_state is not None:
                        shift_action = f"s{target_state}"
                        if shift_action not in self.action_table[(s_idx, next_sym)]:
                            self.action_table[(s_idx, next_sym)].append(shift_action)

                # Case B: Accept on augmented production
                if (item.head == self.augmented_start and item.is_dot_at_end):
                    if "acc" not in self.action_table[(s_idx, ENDMARKER)]:
                        self.action_table[(s_idx, ENDMARKER)].append("acc")

                # Case C: Reduce on lookahead
                elif item.head != self.augmented_start and item.is_dot_at_end:
                    prod = item.production
                    try:
                        prod_idx = self.grammar.productions.index(prod) + 1
                    except ValueError:
                        prod_idx = 1
                    reduce_action = f"r{prod_idx}"

                    # CLR(1): reduce only on item's lookahead symbols
                    for la in item.lookahead:
                        if la in terminals_with_end:
                            if reduce_action not in self.action_table[(s_idx, la)]:
                                self.action_table[(s_idx, la)].append(reduce_action)

        # Detect conflicts
        self._find_conflicts(self.action_table, self.clr1_conflicts, "CLR(1)")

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
                    c_type = "Shift/Reduce"
                    reason = f"State I{s}, symbol '{term}': {desc_str}."
                elif len(reduces) > 1:
                    c_type = "Reduce/Reduce"
                    reason = f"State I{s}, symbol '{term}': {desc_str}."
                else:
                    c_type = "Conflict"
                    reason = f"State I{s}, symbol '{term}': {desc_str}."

                # Build a sample prefix from the state's items
                state_items = sorted(self.collection.states[s], key=lambda it: it.to_string())
                sample_syms = []
                for it in state_items[:1]:
                    if not it.production.is_epsilon:
                        sample_syms = [sym for sym in it.body[:it.dot_pos]
                                       if sym in self.grammar.terminals]
                sample_prefix = " ".join(sample_syms) if sample_syms else term

                conflict_list.append({
                    "state": s,
                    "terminal": term,
                    "type": c_type,
                    "actions": actions,
                    "reason": reason,
                    "sample_prefix": sample_prefix,
                    "competing": actions
                })

    @property
    def is_clr1(self) -> bool:
        return len(self.clr1_conflicts) == 0

    def parse(self, input_text: str) -> Dict:
        """
        Executes bottom-up LR parsing using CLR(1) table.
        Returns trace, parse tree, error messages.
        """
        return _lr_parse(
            input_text=input_text,
            grammar=self.grammar,
            action_table=self.action_table,
            goto_table=self.goto_table,
            augmented_start=self.augmented_start
        )

    def to_dict(self) -> Dict:
        """Returns tables and DFA for frontend visualizers."""
        terminals_with_end = self.grammar.terminals + [ENDMARKER]
        num_states = len(self.collection.states)

        table_matrix = {}
        for s in range(num_states):
            table_matrix[s] = {
                "action": {t: self.action_table.get((s, t), []) for t in terminals_with_end},
                "goto": {nt: self.goto_table.get((s, nt)) for nt in self.grammar.non_terminals}
            }

        return {
            "num_states": num_states,
            "terminals": terminals_with_end,
            "non_terminals": self.grammar.non_terminals,
            "productions": [p.to_string() for p in self.grammar.productions],
            "clr1_table": table_matrix,
            "conflicts": self.clr1_conflicts,
            "is_clr1": self.is_clr1,
            "dfa": self.collection.to_dfa_dict()
        }


class LALR1Engine:
    """
    Constructs LALR(1) parsing tables by merging CLR(1) states with identical LR(0) cores.
    """

    def __init__(self, grammar: Grammar, first_follow: Optional[FirstFollow] = None):
        self.grammar = grammar
        self.first_follow = first_follow or FirstFollow(grammar)

        # First build the full LR(1) collection
        self._lr1_collection = LR1Collection(grammar, self.first_follow)
        self.augmented_start = self._lr1_collection.augmented_start
        self.augmented_prod = self._lr1_collection.augmented_prod

        # Merged states: list of frozensets of LR1Items (with merged lookaheads)
        self.merged_states: List[FrozenSet[LR1Item]] = []
        # Map from original LR(1) state index -> merged state index
        self._orig_to_merged: Dict[int, int] = {}
        # Transitions in merged automaton
        self.transitions: Dict[Tuple[int, str], int] = {}

        # ACTION / GOTO tables
        self.action_table: Dict[Tuple[int, str], List[str]] = {}
        self.goto_table: Dict[Tuple[int, str], Optional[int]] = {}

        self.lalr1_conflicts: List[Dict] = []

        self._merge_states()
        self._build_tables()

    def _get_lr0_core(self, state: FrozenSet[LR1Item]) -> FrozenSet[Tuple]:
        """Returns the LR(0) core of a set of LR(1) items."""
        return frozenset(item.lr0_core() for item in state)

    def _merge_states(self):
        """
        Merges LR(1) states that share the same LR(0) core by unioning their lookaheads.
        """
        orig_states = self._lr1_collection.states

        # Build merged states in order of first occurrence
        seen_cores: Dict[FrozenSet, int] = {}
        for i, state in enumerate(orig_states):
            core = self._get_lr0_core(state)
            if core not in seen_cores:
                merged_idx = len(self.merged_states)
                seen_cores[core] = merged_idx
                self.merged_states.append(state)  # start with first occurrence
            else:
                merged_idx = seen_cores[core]
                # Merge lookaheads
                existing = self.merged_states[merged_idx]
                new_state = self._merge_lookaheads(existing, state)
                self.merged_states[merged_idx] = new_state

            self._orig_to_merged[i] = seen_cores[core]

        # Build merged transitions
        for (orig_s, sym), orig_target in self._lr1_collection.transitions.items():
            merged_s = self._orig_to_merged[orig_s]
            merged_target = self._orig_to_merged[orig_target]
            self.transitions[(merged_s, sym)] = merged_target

    def _merge_lookaheads(self, state1: FrozenSet[LR1Item],
                           state2: FrozenSet[LR1Item]) -> FrozenSet[LR1Item]:
        """
        Merges two states with same LR(0) core by unioning their lookaheads.
        """
        core_map: Dict[Tuple, LR1Item] = {}

        for item in state1:
            core = item.lr0_core()
            if core in core_map:
                old = core_map[core]
                core_map[core] = LR1Item(old.production, old.dot_pos,
                                          old.lookahead | item.lookahead)
            else:
                core_map[core] = item

        for item in state2:
            core = item.lr0_core()
            if core in core_map:
                old = core_map[core]
                core_map[core] = LR1Item(old.production, old.dot_pos,
                                          old.lookahead | item.lookahead)
            else:
                core_map[core] = item

        return frozenset(core_map.values())

    def _build_tables(self):
        terminals_with_end = self.grammar.terminals + [ENDMARKER]
        num_states = len(self.merged_states)

        for s in range(num_states):
            for t in terminals_with_end:
                self.action_table[(s, t)] = []
            for nt in self.grammar.non_terminals:
                self.goto_table[(s, nt)] = None

        # Fill GOTO
        for (s, sym), target in self.transitions.items():
            if sym in self.grammar.non_terminals:
                self.goto_table[(s, sym)] = target

        # Fill ACTION
        for s_idx, state_items in enumerate(self.merged_states):
            for item in state_items:
                next_sym = item.next_symbol
                # Case A: Shift
                if next_sym and next_sym in self.grammar.terminals:
                    target_state = self.transitions.get((s_idx, next_sym))
                    if target_state is not None:
                        shift_action = f"s{target_state}"
                        if shift_action not in self.action_table[(s_idx, next_sym)]:
                            self.action_table[(s_idx, next_sym)].append(shift_action)

                # Case B: Accept
                if item.head == self.augmented_start and item.is_dot_at_end:
                    if "acc" not in self.action_table[(s_idx, ENDMARKER)]:
                        self.action_table[(s_idx, ENDMARKER)].append("acc")

                # Case C: Reduce on lookahead
                elif item.head != self.augmented_start and item.is_dot_at_end:
                    prod = item.production
                    try:
                        prod_idx = self.grammar.productions.index(prod) + 1
                    except ValueError:
                        prod_idx = 1
                    reduce_action = f"r{prod_idx}"

                    for la in item.lookahead:
                        if la in terminals_with_end:
                            if reduce_action not in self.action_table[(s_idx, la)]:
                                self.action_table[(s_idx, la)].append(reduce_action)

        # Detect conflicts
        self._find_conflicts(self.action_table, self.lalr1_conflicts, "LALR(1)")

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
                    c_type = "Shift/Reduce"
                    reason = f"State I{s}, symbol '{term}': {desc_str}."
                elif len(reduces) > 1:
                    c_type = "Reduce/Reduce"
                    reason = f"State I{s}, symbol '{term}': {desc_str}."
                else:
                    c_type = "Conflict"
                    reason = f"State I{s}, symbol '{term}': {desc_str}."

                state_items = sorted(self.merged_states[s], key=lambda it: it.to_string())
                sample_syms = []
                for it in state_items[:1]:
                    if not it.production.is_epsilon:
                        sample_syms = [sym for sym in it.body[:it.dot_pos]
                                       if sym in self.grammar.terminals]
                sample_prefix = " ".join(sample_syms) if sample_syms else term

                conflict_list.append({
                    "state": s,
                    "terminal": term,
                    "type": c_type,
                    "actions": actions,
                    "reason": reason,
                    "sample_prefix": sample_prefix,
                    "competing": actions
                })

    @property
    def is_lalr1(self) -> bool:
        return len(self.lalr1_conflicts) == 0

    def parse(self, input_text: str) -> Dict:
        """Executes bottom-up LR parsing using LALR(1) table."""
        return _lr_parse(
            input_text=input_text,
            grammar=self.grammar,
            action_table=self.action_table,
            goto_table=self.goto_table,
            augmented_start=self.augmented_start
        )

    def to_dict(self) -> Dict:
        """Returns tables and DFA for frontend visualizers."""
        terminals_with_end = self.grammar.terminals + [ENDMARKER]
        num_states = len(self.merged_states)

        table_matrix = {}
        for s in range(num_states):
            table_matrix[s] = {
                "action": {t: self.action_table.get((s, t), []) for t in terminals_with_end},
                "goto": {nt: self.goto_table.get((s, nt)) for nt in self.grammar.non_terminals}
            }

        # Build DFA from merged states for visualization
        dfa_nodes = []
        for idx, state in enumerate(self.merged_states):
            sorted_items = sorted(state, key=lambda it: it.to_string())
            dfa_nodes.append({
                "id": idx,
                "label": f"I{idx}",
                "items": [it.to_string() for it in sorted_items]
            })

        dfa_edges = []
        for (src, sym), dst in self.transitions.items():
            dfa_edges.append({
                "from": src,
                "to": dst,
                "symbol": sym,
                "is_non_terminal": sym in self.grammar.non_terminals
            })

        return {
            "num_states": num_states,
            "terminals": terminals_with_end,
            "non_terminals": self.grammar.non_terminals,
            "productions": [p.to_string() for p in self.grammar.productions],
            "lalr1_table": table_matrix,
            "conflicts": self.lalr1_conflicts,
            "is_lalr1": self.is_lalr1,
            "dfa": {"nodes": dfa_nodes, "edges": dfa_edges}
        }


def _lr_parse(input_text: str, grammar: Grammar,
              action_table: Dict, goto_table: Dict,
              augmented_start: str) -> Dict:
    """
    Shared LR simulation engine used by both CLR(1) and LALR(1).
    """
    tokens = grammar.tokenize_input(input_text)
    input_stream = tokens + [ENDMARKER]

    node_counter = 0

    def create_node(label: str) -> Dict:
        nonlocal node_counter
        node_counter += 1
        return {"id": node_counter, "label": label, "children": []}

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
            expected = [
                t for t in grammar.terminals + [ENDMARKER]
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

        # SHIFT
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

        # REDUCE
        elif action.startswith("r"):
            prod_idx = int(action[1:]) - 1
            prod = grammar.productions[prod_idx]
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

        # ACCEPT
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
