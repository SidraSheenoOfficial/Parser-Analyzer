"""
Grammar representation, parsing, tokenization, and transformations.
Implements Left Recursion Elimination and Left Factoring from scratch.
Includes educational viva-ready comments for students.
"""

from typing import List, Dict, Set, Tuple, Optional
import re

EPSILON = "ε"
# Note: Epsilon aliases are strictly lowercase 'e' or explicit names like 'eps', 'epsilon', 'ε'.
# Capital 'E' must NOT be treated as epsilon because 'E' is the canonical non-terminal for Expression!
EPSILON_ALIASES = {"e", "eps", "epsilon", "ε", "lambda", "λ"}
ENDMARKER = "$"


class Production:
    """
    Represents a single context-free grammar production rule:
    Head -> Body
    Example: E -> ['E', '+', 'T'] or A -> ['ε']
    """
    def __init__(self, head: str, body: List[str]):
        self.head = head.strip()
        raw_tokens = [sym.strip() for sym in body if sym.strip()]
        normalized_body = []
        for sym in raw_tokens:
            # Lowercase 'e' alone on the RHS (e.g. "A -> e") means epsilon;
            # in a multi-token RHS (e.g. "S -> i S e S" or "S -> a B e"), 'e' is a terminal.
            if (sym == "e" and len(raw_tokens) == 1) or sym in ("ε", "λ") or sym.lower() in ("eps", "epsilon", "lambda"):
                normalized_body.append(EPSILON)
            else:
                normalized_body.append(sym)
        self.body = normalized_body if normalized_body else [EPSILON]

    @property
    def is_epsilon(self) -> bool:
        return self.body == [EPSILON]

    def to_string(self) -> str:
        return f"{self.head} -> {' '.join(self.body)}"

    def __repr__(self) -> str:
        return f"Production({self.head} -> {' '.join(self.body)})"

    def __eq__(self, other) -> bool:
        if not isinstance(other, Production):
            return False
        return self.head == other.head and self.body == other.body

    def __hash__(self) -> int:
        return hash((self.head, tuple(self.body)))


class Grammar:
    """
    Represents a Context-Free Grammar (CFG): G = (V, Σ, R, S)
    where:
    - V: Non-terminals
    - Σ: Terminals
    - R: Productions
    - S: Start symbol
    """
    def __init__(self, productions: List[Production], start_symbol: Optional[str] = None):
        self.productions: List[Production] = productions
        self.non_terminals: List[str] = []
        self.terminals: List[str] = []
        self._infer_symbols(start_symbol)

    def _infer_symbols(self, start_symbol: Optional[str] = None):
        """
        Infers non-terminals and terminals from production rules.
        Non-terminals are defined as any symbol appearing on the LHS of a production.
        Terminals are symbols in production bodies that are NOT non-terminals and not epsilon.
        """
        nt_set = set()
        nt_order = []
        for p in self.productions:
            if p.head not in nt_set:
                nt_set.add(p.head)
                nt_order.append(p.head)

        self.non_terminals = nt_order
        self.start_symbol = start_symbol if start_symbol and start_symbol in nt_set else (nt_order[0] if nt_order else "S")

        term_set = set()
        term_order = []
        for p in self.productions:
            for sym in p.body:
                if sym != EPSILON and sym not in nt_set and sym not in term_set:
                    term_set.add(sym)
                    term_order.append(sym)

        self.terminals = term_order

    def get_productions_for(self, non_terminal: str) -> List[Production]:
        """Returns all productions with the given non-terminal as head."""
        return [p for p in self.productions if p.head == non_terminal]

    def to_text(self) -> str:
        """Formats the grammar into standard grouped text notation."""
        grouped: Dict[str, List[str]] = {}
        for nt in self.non_terminals:
            grouped[nt] = []
        for p in self.productions:
            if p.head not in grouped:
                grouped[p.head] = []
            grouped[p.head].append(" ".join(p.body))

        lines = []
        for nt, bodies in grouped.items():
            if bodies:
                lines.append(f"{nt} -> {' | '.join(bodies)}")
        return "\n".join(lines)

    def tokenize_input(self, text: str) -> List[str]:
        """
        Tokenizes an input string matching against grammar terminals.
        Uses greedy maximal-munch matching for multi-character terminals
        (e.g., 'id', 'num', 'if', 'else') and symbols ('+', '*', '(', ')').
        """
        cleaned = text.strip()
        if not cleaned:
            return []

        # Sort terminals by length descending so multi-char tokens match first
        sorted_terminals = sorted(self.terminals, key=lambda t: len(t), reverse=True)
        tokens = []
        i = 0
        n = len(cleaned)

        while i < n:
            if cleaned[i].isspace():
                i += 1
                continue

            matched = False
            # Check against defined terminals
            for term in sorted_terminals:
                if cleaned.startswith(term, i):
                    # Ensure word boundary if terminal is alphabetic
                    if term.isalnum():
                        next_char_idx = i + len(term)
                        if next_char_idx < n and (cleaned[next_char_idx].isalnum() or cleaned[next_char_idx] == '_'):
                            continue
                    tokens.append(term)
                    i += len(term)
                    matched = True
                    break

            if matched:
                continue

            # Fallback for identifiers or numbers if 'id' or other tokens exist
            ident_match = re.match(r'^[a-zA-Z_][a-zA-Z0-9_]*', cleaned[i:])
            if ident_match:
                val = ident_match.group(0)
                # If 'id' is a terminal and this is a general identifier (e.g. 'x', 'a'), map to 'id'
                if "id" in self.terminals and val not in self.terminals:
                    tokens.append("id")
                else:
                    tokens.append(val)
                i += len(val)
                continue

            num_match = re.match(r'^[0-9]+', cleaned[i:])
            if num_match:
                val = num_match.group(0)
                if "num" in self.terminals and val not in self.terminals:
                    tokens.append("num")
                else:
                    tokens.append(val)
                i += len(val)
                continue

            # Single character fallback
            tokens.append(cleaned[i])
            i += 1

        return tokens

    def validate_input_tokens(self, text: str) -> Tuple[List[str], List[Dict]]:
        """
        Tokenizes text and validates every token against grammar terminals.
        Returns (tokens, unknown_tokens_list).
        """
        tokens = self.tokenize_input(text)
        term_set = set(self.terminals)
        unknown = []
        for idx, tok in enumerate(tokens):
            if tok not in term_set:
                unknown.append({
                    "index": idx,
                    "token": tok,
                    "message": f"Unknown token '{tok}' at index {idx}. Expected one of: {', '.join(self.terminals)}"
                })
        return tokens, unknown


def parse_grammar_text(text: str) -> Grammar:
    """
    Parses CFG rules from text format:
    E -> E + T | T
    T -> T * F | F
    F -> ( E ) | id
    A -> e (empty)
    """
    productions: List[Production] = []
    lines = [line.strip() for line in text.strip().split("\n") if line.strip() and not line.strip().startswith("#")]

    for line in lines:
        if "->" in line:
            sep = "->"
        elif "::=" in line:
            sep = "::="
        else:
            continue

        head, rhs = line.split(sep, 1)
        head = head.strip()
        alternatives = rhs.split("|")

        for alt in alternatives:
            alt_trimmed = alt.strip()
            is_eps_alt = (
                not alt_trimmed
                or alt_trimmed == "e"
                or alt_trimmed in ("ε", "λ")
                or alt_trimmed.lower() in ("eps", "epsilon", "lambda")
            )
            if is_eps_alt:
                productions.append(Production(head, [EPSILON]))
                continue

            # Tokenize body by whitespace or individual operators
            # If the user typed space-separated tokens e.g. "E + T"
            symbols = alt_trimmed.split()
            # If not space separated (e.g. "E+T"), split into reasonable tokens
            if len(symbols) == 1 and len(symbols[0]) > 1:
                # Check if it looks like an identifier or single token
                token_candidate = symbols[0]
                if not token_candidate.isalnum():
                    # Split preserving multi-char words and single operators
                    symbols = re.findall(r'[a-zA-Z_][a-zA-Z0-9_]*|[^\s\w]', token_candidate)
            productions.append(Production(head, symbols))

    return Grammar(productions)


def check_left_recursion(grammar: Grammar) -> Tuple[bool, List[str]]:
    """
    Checks if the grammar contains immediate or indirect left recursion.
    Returns (has_left_recursion, issues_list).
    """
    issues = []
    # Immediate left recursion
    for p in grammar.productions:
        if not p.is_epsilon and p.body and p.body[0] == p.head:
            issues.append(f"Immediate left recursion detected in production: {p.to_string()}")

    # Indirect left recursion check using graph cycle detection
    # A -> B ... where B can derive A ...
    non_terminals = grammar.non_terminals
    for i, ai in enumerate(non_terminals):
        for j, aj in enumerate(non_terminals[:i]):
            # Check if Ai -> Aj ... and Aj -> Ai ...
            ai_starts_with_aj = any(p.body and p.body[0] == aj for p in grammar.get_productions_for(ai))
            aj_derives_ai = any(p.body and p.body[0] == ai for p in grammar.get_productions_for(aj))
            if ai_starts_with_aj and aj_derives_ai:
                issues.append(f"Indirect left recursion detected between {ai} and {aj}")

    return (len(issues) > 0, issues)


def eliminate_left_recursion(grammar: Grammar) -> Tuple[Grammar, bool, List[str]]:
    """
    Standard textbook algorithm to eliminate immediate and indirect left recursion.
    Algorithm:
    For i = 1 to n:
      For j = 1 to i - 1:
        replace each Ai -> Aj gamma with Ai -> delta1 gamma | delta2 gamma ...
      eliminate immediate left recursion in Ai productions.
    Returns (new_grammar, was_transformed, step_logs).
    """
    non_terminals = list(grammar.non_terminals)
    new_productions: List[Production] = []
    step_logs: List[str] = []
    transformed = False

    # Group productions by head
    rules: Dict[str, List[List[str]]] = {nt: [p.body for p in grammar.get_productions_for(nt)] for nt in non_terminals}

    for i in range(len(non_terminals)):
        ai = non_terminals[i]

        # Step A: Eliminate indirect left recursion by substitution
        for j in range(i):
            aj = non_terminals[j]
            new_bodies_ai = []
            replaced_any = False
            for body in rules[ai]:
                if body and body[0] == aj:
                    # Replace Aj with its alternatives
                    gamma = body[1:]
                    replaced_any = True
                    transformed = True
                    for aj_body in rules[aj]:
                        if aj_body == [EPSILON]:
                            new_bodies_ai.append(gamma if gamma else [EPSILON])
                        else:
                            new_bodies_ai.append(aj_body + gamma)
                    step_logs.append(f"Substituted {aj} in rule {ai} -> {' '.join(body)} using {aj}'s productions.")
                else:
                    new_bodies_ai.append(body)
            if replaced_any:
                rules[ai] = new_bodies_ai

        # Step B: Eliminate immediate left recursion:
        # Ai -> Ai alpha1 | Ai alpha2 | beta1 | beta2
        # =>
        # Ai -> beta1 Ai' | beta2 Ai'
        # Ai' -> alpha1 Ai' | alpha2 Ai' | ε
        alphas = []
        betas = []
        for body in rules[ai]:
            if body and body[0] == ai:
                alphas.append(body[1:])
            else:
                betas.append(body)

        if alphas:
            transformed = True
            prime = f"{ai}'"
            # Ensure unique name
            while prime in non_terminals or prime in rules:
                prime += "'"

            step_logs.append(
                f"Eliminating immediate left recursion for {ai}: "
                f"alphas = {[' '.join(a) if a else EPSILON for a in alphas]}, "
                f"betas = {[' '.join(b) for b in betas]}"
            )

            new_ai_bodies = []
            if not betas:
                # If there are no betas, Ai derives only recursive rules, add epsilon base
                betas = [[EPSILON]]

            for beta in betas:
                if beta == [EPSILON]:
                    new_ai_bodies.append([prime])
                else:
                    new_ai_bodies.append(beta + [prime])

            new_prime_bodies = []
            for alpha in alphas:
                if alpha == [EPSILON] or not alpha:
                    new_prime_bodies.append([prime])
                else:
                    new_prime_bodies.append(alpha + [prime])
            new_prime_bodies.append([EPSILON])

            rules[ai] = new_ai_bodies
            rules[prime] = new_prime_bodies
            non_terminals.append(prime)

    # Reconstruct productions
    for nt in non_terminals:
        if nt in rules:
            for body in rules[nt]:
                new_productions.append(Production(nt, body))

    new_grammar = Grammar(new_productions, start_symbol=grammar.start_symbol)
    return (new_grammar, transformed, step_logs)


def check_left_factoring(grammar: Grammar) -> Tuple[bool, List[str]]:
    """
    Checks if any non-terminal has multiple productions sharing a common prefix.
    Returns (has_left_factoring_needed, issues_list).
    """
    issues = []
    for nt in grammar.non_terminals:
        bodies = [p.body for p in grammar.get_productions_for(nt)]
        for i in range(len(bodies)):
            for j in range(i + 1, len(bodies)):
                if bodies[i] and bodies[j] and bodies[i][0] != EPSILON and bodies[i][0] == bodies[j][0]:
                    issues.append(f"Non-terminal '{nt}' has productions sharing prefix '{bodies[i][0]}': "
                                  f"'{' '.join(bodies[i])}' and '{' '.join(bodies[j])}'")
                    break
    return (len(issues) > 0, issues)


def eliminate_left_factoring(grammar: Grammar) -> Tuple[Grammar, bool, List[str]]:
    """
    Textbook Left Factoring algorithm:
    If A -> alpha beta1 | alpha beta2 | gamma
    =>
    A -> alpha A' | gamma
    A' -> beta1 | beta2
    Repeats until no common prefixes remain.
    Returns (new_grammar, was_transformed, step_logs).
    """
    current_productions = list(grammar.productions)
    non_terminals = list(grammar.non_terminals)
    step_logs: List[str] = []
    transformed = False

    changed = True
    iteration = 0
    while changed and iteration < 20:
        iteration += 1
        changed = False

        # Group by non-terminal
        grouped: Dict[str, List[List[str]]] = {}
        for p in current_productions:
            grouped.setdefault(p.head, []).append(p.body)

        new_prods: List[Production] = []

        for nt in list(grouped.keys()):
            bodies = grouped[nt]
            # Find common prefix across pairs
            prefix_groups: Dict[str, List[List[str]]] = {}
            for b in bodies:
                first_sym = b[0] if b else EPSILON
                prefix_groups.setdefault(first_sym, []).append(b)

            factored_nt = False
            for first_sym, group in prefix_groups.items():
                if len(group) > 1 and first_sym != EPSILON:
                    # Find longest common prefix
                    lcp = []
                    min_len = min(len(b) for b in group)
                    for k in range(min_len):
                        sym_k = group[0][k]
                        if all(b[k] == sym_k for b in group):
                            lcp.append(sym_k)
                        else:
                            break

                    if lcp:
                        transformed = True
                        changed = True
                        factored_nt = True
                        prime = f"{nt}'"
                        while prime in non_terminals or any(p.head == prime for p in new_prods):
                            prime += "'"

                        step_logs.append(
                            f"Left factoring {nt} on common prefix [{' '.join(lcp)}]: "
                            f"Created {nt} -> {' '.join(lcp)} {prime}"
                        )

                        # New A production
                        new_prods.append(Production(nt, lcp + [prime]))
                        non_terminals.append(prime)

                        # New A' productions for remaining suffixes
                        for b in group:
                            suffix = b[len(lcp):]
                            if not suffix:
                                new_prods.append(Production(prime, [EPSILON]))
                            else:
                                new_prods.append(Production(prime, suffix))

                        # Keep other bodies of nt that weren't in this factored group
                        for b in bodies:
                            if b not in group:
                                new_prods.append(Production(nt, b))
                        break

            if not factored_nt:
                for b in bodies:
                    new_prods.append(Production(nt, b))

        current_productions = new_prods

    new_grammar = Grammar(current_productions, start_symbol=grammar.start_symbol)
    return (new_grammar, transformed, step_logs)
