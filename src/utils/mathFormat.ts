const SUPERSCRIPT_MAP: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "+": "⁺",
  "-": "⁻",
  "=": "⁼",
  "(": "⁽",
  ")": "⁾",
  n: "ⁿ",
  i: "ⁱ",
};

const SUBSCRIPT_MAP: Record<string, string> = {
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉",
  "+": "₊",
  "-": "₋",
  "=": "₌",
  "(": "₍",
  ")": "₎",
  a: "ₐ",
  e: "ₑ",
  i: "ᵢ",
  j: "ⱼ",
  k: "ₖ",
  n: "ₙ",
  x: "ₓ",
};

const LATEX_SYMBOLS: [RegExp, string][] = [
  [/\\(?:times|cdot)\b/g, "×"],
  [/\\div\b/g, "÷"],
  [/\\pm\b/g, "±"],
  [/\\mp\b/g, "∓"],
  [/\\neq?\b/g, "≠"],
  [/\\leq?\b/g, "≤"],
  [/\\geq?\b/g, "≥"],
  [/\\approx\b/g, "≈"],
  [/\\equiv\b/g, "≡"],
  [/\\propto\b/g, "∝"],
  [/\\infty\b/g, "∞"],
  [/\\Rightarrow\b/g, "⇒"],
  [/\\Leftarrow\b/g, "⇐"],
  [/\\Leftrightarrow\b/g, "⇔"],
  [/\\(?:rightarrow|to)\b/g, "→"],
  [/\\leftarrow\b/g, "←"],
  [/\\sum\b/g, "∑"],
  [/\\prod\b/g, "∏"],
  [/\\int\b/g, "∫"],
  [/\\partial\b/g, "∂"],
  [/\\nabla\b/g, "∇"],
  [/\\degree\b|\\circ\b/g, "°"],
  [/\\pi\b/g, "π"],
  [/\\theta\b/g, "θ"],
  [/\\alpha\b/g, "α"],
  [/\\beta\b/g, "β"],
  [/\\gamma\b/g, "γ"],
  [/\\delta\b/g, "δ"],
  [/\\Delta\b/g, "Δ"],
  [/\\lambda\b/g, "λ"],
  [/\\mu\b/g, "μ"],
  [/\\sigma\b/g, "σ"],
  [/\\Sigma\b/g, "Σ"],
  [/\\omega\b/g, "ω"],
  [/\\Omega\b/g, "Ω"],
  [/\\forall\b/g, "∀"],
  [/\\exists\b/g, "∃"],
  [/\\in\b/g, "∈"],
  [/\\notin\b/g, "∉"],
  [/\\subset\b/g, "⊂"],
  [/\\cup\b/g, "∪"],
  [/\\cap\b/g, "∩"],
  [/\\left\s*([([{|])/g, "$1"],
  [/\\right\s*([)\]}|])/g, "$1"],
  [/\\[,;:!]/g, " "],
  [/\\quad\b|\\qquad\b/g, "  "],
];

function mapScriptChars(
  raw: string,
  table: Record<string, string>,
): string | null {
  let out = "";
  for (const ch of raw) {
    if (!(ch in table)) return null;
    out += table[ch];
  }
  return out;
}

/**
 * Converts common LaTeX math expressions into clean, readable Unicode math text
 * so inline and display equations render naturally without raw `\(` or `\frac` noise.
 */
export function formatLatexToReadable(input: string): string {
  let expr = input.trim();
  if (!expr) return "";

  // Replace LaTeX math symbols and Greek letters first so inner tokens simplify cleanly
  for (const [pattern, replacement] of LATEX_SYMBOLS) {
    expr = expr.replace(pattern, replacement);
  }

  // Strip wrapper commands while preserving inner content
  expr = expr.replace(
    /\\(?:text|mathrm|mathbf|mathit|operatorname)\{([^{}]*)\}/g,
    "$1",
  );

  // Convert superscripts ^{...} or ^x before fraction/root matching to flatten nested braces
  expr = expr.replace(
    /\^\{([^{}]+)\}|\^([a-zA-Z0-9])/g,
    (_m, braced: string | undefined, single: string | undefined) => {
      const inner = (braced ?? single ?? "").trim();
      const mapped = mapScriptChars(inner, SUPERSCRIPT_MAP);
      if (mapped) return mapped;
      return inner.length === 1 ? `^${inner}` : `^(${inner})`;
    },
  );

  // Convert subscripts _{...} or _x
  expr = expr.replace(
    /_\{([^{}]+)\}|_([a-zA-Z0-9])/g,
    (_m, braced: string | undefined, single: string | undefined) => {
      const inner = (braced ?? single ?? "").trim();
      const mapped = mapScriptChars(inner, SUBSCRIPT_MAP);
      if (mapped) return mapped;
      return inner.length === 1 ? `_${inner}` : `_(${inner})`;
    },
  );

  // Iteratively resolve \sqrt and \frac from innermost out
  for (let pass = 0; pass < 4; pass++) {
    const next = expr
      .replace(
        /\\sqrt\[([^\]]+)\]\{([^{}]+)\}/g,
        (_m, root: string, inner: string) => `${root}√(${inner.trim()})`,
      )
      .replace(/\\sqrt\{([^{}]+)\}/g, (_m, inner: string) => {
        const trimmed = inner.trim();
        return /^[a-zA-Z0-9]$/.test(trimmed) ? `√${trimmed}` : `√(${trimmed})`;
      })
      .replace(
        /\\frac\{([^{}]+)\}\{([^{}]+)\}/g,
        (_m, num: string, den: string) => {
          const n = num.trim();
          const d = den.trim();
          const wrapN = /[\s+\-*/]/.test(n) ? `(${n})` : n;
          const wrapD = /[\s+\-*/]/.test(d) ? `(${d})` : d;
          return `${wrapN}/${wrapD}`;
        },
      );
    if (next === expr) break;
    expr = next;
  }

  // Remove remaining lone braces from grouped terms
  expr = expr.replace(/[{}]/g, "");

  return expr.replace(/\s+/g, " ").trim();
}
