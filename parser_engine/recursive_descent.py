"""
Recursive Descent Parser Simulator.
Visualizes explicit call stack frames, rule expansions, terminal matching,
backtracking, and parse tree construction for student learning.
"""

from typing import Dict, List, Set, Tuple, Optional
from parser_engine.grammar import Grammar, Production, EPSILON, ENDMARKER
from parser_engine.first_follow import FirstFollow


class RecursiveDescentParser:
    """
    Simulates recursive descent execution with call stack tracing,
    terminal matching, and parse tree building.
    """
    def __init__(self, grammar: Grammar, first_follow: Optional[FirstFollow] = None):
        self.grammar = grammar
        self.first_follow = first_follow or FirstFollow(grammar)

    def parse(self, input_text: str) -> Dict:
        tokens = self.grammar.tokenize_input(input_text)
        input_stream = tokens + [ENDMARKER]

        node_counter = 0

        def create_node(label: str) -> Dict:
            nonlocal node_counter
            node_counter += 1
            return {"id": node_counter, "label": label, "children": []}

        trace = []
        call_stack = ["main()"]
        step_num = 0
        ip = 0
        max_steps = 600

        def record(action: str, current_node_id: Optional[int] = None):
            nonlocal step_num
            step_num += 1
            trace.append({
                "step": step_num,
                "stack": " > ".join(call_stack),
                "input": " ".join(input_stream[ip:]),
                "action": action,
                "active_cell": None,
                "active_node_id": current_node_id
            })

        root_node = create_node(self.grammar.start_symbol)

        def parse_symbol(sym: str, parent_node: Dict) -> bool:
            nonlocal ip
            if step_num >= max_steps:
                return False

            lookahead = input_stream[ip] if ip < len(input_stream) else ENDMARKER

            # Terminal symbol
            if sym in self.grammar.terminals or sym == ENDMARKER:
                if lookahead == sym:
                    term_node = create_node(sym)
                    parent_node["children"].append(term_node)
                    record(f"Match terminal '{sym}'", term_node["id"])
                    ip += 1
                    return True
                else:
                    record(f"Failed to match terminal '{sym}' (found '{lookahead}')")
                    return False

            if sym == EPSILON:
                eps_node = create_node(EPSILON)
                parent_node["children"].append(eps_node)
                record(f"Derived ε", eps_node["id"])
                return True

            # Non-terminal symbol
            nt = sym
            call_stack.append(f"parse_{nt}()")
            nt_node = create_node(nt)
            parent_node["children"].append(nt_node)
            record(f"Call parse_{nt}() [lookahead: '{lookahead}']", nt_node["id"])

            prods = self.grammar.get_productions_for(nt)

            # Sort productions: prioritize productions whose FIRST includes lookahead
            sorted_prods = []
            for p in prods:
                p_first = self.first_follow.first_of_sequence(p.body)
                if lookahead in p_first:
                    sorted_prods.insert(0, p)
                elif EPSILON in p_first and lookahead in self.first_follow.follow.get(nt, set()):
                    sorted_prods.append(p)
                else:
                    sorted_prods.append(p)

            success = False
            saved_ip = ip
            saved_children = list(nt_node["children"])

            for p in sorted_prods:
                record(f"Trying production: {p.to_string()}", nt_node["id"])
                ip = saved_ip
                nt_node["children"] = []

                if p.is_epsilon:
                    eps_n = create_node(EPSILON)
                    nt_node["children"].append(eps_n)
                    record(f"Succeeded on {p.to_string()}", nt_node["id"])
                    success = True
                    break

                body_ok = True
                for b_sym in p.body:
                    if not parse_symbol(b_sym, nt_node):
                        body_ok = False
                        break

                if body_ok:
                    record(f"Successfully reduced via {p.to_string()}", nt_node["id"])
                    success = True
                    break
                else:
                    record(f"Backtracking from {p.to_string()}", nt_node["id"])

            call_stack.pop()
            if not success:
                # Remove added node from parent
                if nt_node in parent_node["children"]:
                    parent_node["children"].remove(nt_node)
                ip = saved_ip
            return success

        record("Start recursive descent parsing")
        accepted = parse_symbol(self.grammar.start_symbol, {"id": 0, "label": "root", "children": [root_node]})

        # Check if entire input consumed
        if accepted and ip < len(input_stream) and input_stream[ip] == ENDMARKER:
            record("Accept: End of input reached")
            accepted = True
        else:
            accepted = False
            err_pos = ip
            lookahead = input_stream[ip] if ip < len(input_stream) else ENDMARKER
            record(f"Reject: Parsing ended prematurely or failed at token '{lookahead}'")

        error_msg = None if accepted else f"Recursive descent rejected input at token index {ip} ('{input_stream[ip]}')"

        return {
            "accepted": accepted,
            "tokens": tokens,
            "trace": trace,
            "parse_tree": root_node if accepted else None,
            "error_msg": error_msg,
            "error_pos": ip if not accepted else None,
            "expected_tokens": []
        }
