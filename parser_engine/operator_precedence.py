"""
Operator Precedence Parser Simulator.
Performs bottom-up shift, handle identification via precedence relations (<, =, >),
handle reduction, and tree construction.
"""

from typing import Dict, List, Set, Tuple, Optional
from parser_engine.grammar import Grammar, Production, EPSILON, ENDMARKER
from parser_engine.leading_trailing import OperatorPrecedenceEngine


class OperatorPrecedenceParser:
    """
    Bottom-up Operator Precedence parser simulator.
    """
    def __init__(self, grammar: Grammar):
        self.grammar = grammar
        self.engine = OperatorPrecedenceEngine(grammar)

    def parse(self, input_text: str) -> Dict:
        if not self.engine.is_operator_grammar:
            return {
                "accepted": False,
                "tokens": [],
                "trace": [],
                "parse_tree": None,
                "error_msg": "Cannot parse: Grammar is not an Operator Grammar. " + "; ".join(self.engine.grammar_issues),
                "error_pos": 0,
                "expected_tokens": []
            }

        tokens = self.grammar.tokenize_input(input_text)
        input_stream = tokens + [ENDMARKER]

        node_counter = 0

        def create_node(label: str) -> Dict:
            nonlocal node_counter
            node_counter += 1
            return {"id": node_counter, "label": label, "children": []}

        # Stack holds entries: (symbol, is_terminal, node_dict)
        bottom_node = create_node(ENDMARKER)
        stack: List[Tuple[str, bool, Dict]] = [(ENDMARKER, True, bottom_node)]

        trace = []
        step_num = 0
        ip = 0
        max_steps = 500
        accepted = False
        error_msg = None
        error_pos = None

        def get_top_terminal_idx() -> int:
            for idx in range(len(stack) - 1, -1, -1):
                if stack[idx][1]:  # is_terminal
                    return idx
            return -1

        while step_num < max_steps:
            step_num += 1
            top_term_idx = get_top_terminal_idx()
            if top_term_idx == -1:
                error_msg = "Internal Error: No terminal on stack"
                break

            stack_top_term = stack[top_term_idx][0]
            current_sym = input_stream[ip] if ip < len(input_stream) else ENDMARKER

            stack_repr = " ".join([item[0] for item in stack])
            input_repr = " ".join(input_stream[ip:])

            # Check for Acceptance condition
            if stack_top_term == ENDMARKER and current_sym == ENDMARKER:
                # Stack should contain only $ and non-terminal S
                non_terms = [item for item in stack if not item[1]]
                if len(stack) == 2 and len(non_terms) == 1:
                    accepted = True
                    root_node = non_terms[0][2]
                    trace.append({
                        "step": step_num,
                        "stack": stack_repr,
                        "input": input_repr,
                        "action": "Accept: Stack reduced to Start Symbol and delimiters matched",
                        "active_cell": {"row": ENDMARKER, "col": ENDMARKER},
                        "active_node_id": root_node["id"]
                    })
                    break

            relations = self.engine.table.get((stack_top_term, current_sym), set())

            if not relations:
                error_msg = (
                    f"Syntax error at token index {ip} ('{current_sym}'): "
                    f"no operator precedence relation defined between '{stack_top_term}' and '{current_sym}'."
                )
                error_pos = ip
                trace.append({
                    "step": step_num,
                    "stack": stack_repr,
                    "input": input_repr,
                    "action": f"Error: No relation between '{stack_top_term}' and '{current_sym}'",
                    "active_cell": {"row": stack_top_term, "col": current_sym},
                    "active_node_id": None
                })
                break

            # Pick primary relation
            rel = "<" if "<" in relations else ("=" if "=" in relations else (">" if ">" in relations else list(relations)[0]))

            if rel in ("<", "="):
                # Shift
                new_node = create_node(current_sym)
                stack.append((current_sym, True, new_node))
                trace.append({
                    "step": step_num,
                    "stack": stack_repr,
                    "input": input_repr,
                    "action": f"Shift '{current_sym}' (Relation: '{stack_top_term}' {rel} '{current_sym}')",
                    "active_cell": {"row": stack_top_term, "col": current_sym},
                    "active_node_id": new_node["id"]
                })
                ip += 1
                continue

            elif rel == ">":
                # Reduce: Find the handle
                # Scan down stack to find terminal item with relation < with the next terminal
                handle_start_idx = top_term_idx
                while handle_start_idx > 0:
                    prev_term_idx = -1
                    for idx in range(handle_start_idx - 1, -1, -1):
                        if stack[idx][1]:
                            prev_term_idx = idx
                            break
                    if prev_term_idx == -1:
                        break

                    prev_t = stack[prev_term_idx][0]
                    curr_t = stack[handle_start_idx][0]
                    pair_rels = self.engine.table.get((prev_t, curr_t), set())
                    if "<" in pair_rels:
                        # Found the left boundary of handle!
                        handle_start_idx = prev_term_idx + 1
                        break
                    else:
                        handle_start_idx = prev_term_idx

                # Extract handle symbols
                handle_items = stack[handle_start_idx:]
                handle_symbols = [item[0] for item in handle_items]
                handle_nodes = [item[2] for item in handle_items]

                # Match handle to a grammar production
                # In operator precedence, non-terminals in body can match any non-terminal
                matched_prod = None
                for p in self.grammar.productions:
                    if len(p.body) == len(handle_symbols):
                        matches = True
                        for b_sym, h_item in zip(p.body, handle_items):
                            if b_sym in self.grammar.non_terminals:
                                if h_item[1]:  # was terminal
                                    matches = False
                                    break
                            else:
                                if b_sym != h_item[0]:
                                    matches = False
                                    break
                        if matches:
                            matched_prod = p
                            break

                # Pop handle from stack
                del stack[handle_start_idx:]

                lhs = matched_prod.head if matched_prod else self.grammar.start_symbol
                reduced_node = create_node(lhs)
                reduced_node["children"] = handle_nodes

                # Push reduced non-terminal onto stack
                stack.append((lhs, False, reduced_node))

                action_str = f"Reduce handle '{' '.join(handle_symbols)}'"
                if matched_prod:
                    action_str += f" -> {matched_prod.to_string()}"
                else:
                    action_str += f" -> {lhs}"

                trace.append({
                    "step": step_num,
                    "stack": stack_repr,
                    "input": input_repr,
                    "action": action_str,
                    "active_cell": {"row": stack_top_term, "col": current_sym},
                    "active_node_id": reduced_node["id"]
                })
                continue

            else:
                error_msg = f"Unknown relation '{rel}' between '{stack_top_term}' and '{current_sym}'"
                break

        if step_num >= max_steps and not accepted:
            error_msg = "Execution exceeded step limit in Operator Precedence parser."

        root_node = None
        for item in stack:
            if not item[1]:
                root_node = item[2]

        return {
            "accepted": accepted,
            "tokens": tokens,
            "trace": trace,
            "parse_tree": root_node if accepted else None,
            "error_msg": error_msg,
            "error_pos": error_pos,
            "expected_tokens": []
        }
