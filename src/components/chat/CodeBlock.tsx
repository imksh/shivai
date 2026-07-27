import React from "react";
import { View, Text, TouchableOpacity, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { toast } from "../../utils/toast";

// highlight.js token colors for dark/light themes (Atom One inspired)
const DARK_COLORS: Record<string, string> = {
  "hljs-keyword": "#c678dd",
  "hljs-built_in": "#e6c07b",
  "hljs-type": "#e6c07b",
  "hljs-literal": "#56b6c2",
  "hljs-number": "#d19a66",
  "hljs-regexp": "#98c379",
  "hljs-string": "#98c379",
  "hljs-subst": "#abb2bf",
  "hljs-symbol": "#61aeee",
  "hljs-class": "#e6c07b",
  "hljs-function": "#61aeee",
  "hljs-title": "#61aeee",
  "hljs-params": "#abb2bf",
  "hljs-comment": "#5c6370",
  "hljs-doctag": "#c678dd",
  "hljs-meta": "#e06c75",
  "hljs-tag": "#e06c75",
  "hljs-attr": "#d19a66",
  "hljs-attribute": "#98c379",
  "hljs-variable": "#e06c75",
  "hljs-bullet": "#e06c75",
  "hljs-code": "#98c379",
  "hljs-emphasis": "#c678dd",
  "hljs-strong": "#e06c75",
  "hljs-formula": "#56b6c2",
  "hljs-link": "#61aeee",
  "hljs-quote": "#5c6370",
  "hljs-selector-tag": "#e06c75",
  "hljs-selector-id": "#61aeee",
  "hljs-selector-class": "#e6c07b",
  "hljs-selector-attr": "#c678dd",
  "hljs-selector-pseudo": "#56b6c2",
  "hljs-template-tag": "#e06c75",
  "hljs-template-variable": "#e06c75",
  "hljs-addition": "#98c379",
  "hljs-deletion": "#e06c75",
  default: "#abb2bf",
  background: "#282c34",
  header: "#1e2027",
};

const LIGHT_COLORS: Record<string, string> = {
  "hljs-keyword": "#a626a4",
  "hljs-built_in": "#c18401",
  "hljs-type": "#c18401",
  "hljs-literal": "#0184bb",
  "hljs-number": "#986801",
  "hljs-regexp": "#50a14f",
  "hljs-string": "#50a14f",
  "hljs-subst": "#383a42",
  "hljs-symbol": "#4078f2",
  "hljs-class": "#c18401",
  "hljs-function": "#4078f2",
  "hljs-title": "#4078f2",
  "hljs-params": "#383a42",
  "hljs-comment": "#9ca0a4",
  "hljs-doctag": "#a626a4",
  "hljs-meta": "#e45649",
  "hljs-tag": "#e45649",
  "hljs-attr": "#986801",
  "hljs-attribute": "#50a14f",
  "hljs-variable": "#e45649",
  "hljs-bullet": "#e45649",
  "hljs-code": "#50a14f",
  "hljs-emphasis": "#a626a4",
  "hljs-strong": "#e45649",
  "hljs-formula": "#0184bb",
  "hljs-link": "#4078f2",
  "hljs-quote": "#9ca0a4",
  "hljs-selector-tag": "#e45649",
  "hljs-selector-id": "#4078f2",
  "hljs-selector-class": "#c18401",
  "hljs-selector-attr": "#a626a4",
  "hljs-selector-pseudo": "#0184bb",
  default: "#383a42",
  background: "#f8f8f8",
  header: "#efefef",
};

interface Token {
  type: "text" | "span";
  className?: string;
  content: string;
}

/**
 * Lightweight HTML token parser for hljs output.
 * Handles single-level and nested <span class="hljs-..."> tags robustly.
 */
function parseHljsHtml(html: string): Token[] {
  const tokens: Token[] = [];
  let currentStr = "";
  let i = 0;
  
  const stack: string[] = []; // stores class names

  while (i < html.length) {
    if (html.startsWith('<span class="', i)) {
      if (currentStr) {
        tokens.push({ type: "span", className: stack[stack.length - 1], content: decodeHtmlEntities(currentStr) });
        currentStr = "";
      }
      const endQuote = html.indexOf('">', i + 13);
      if (endQuote !== -1) {
        const cls = html.substring(i + 13, endQuote).split(" ")[0];
        stack.push(cls);
        i = endQuote + 2;
      } else {
        currentStr += html[i];
        i++;
      }
    } else if (html.startsWith("</span>", i)) {
      if (currentStr) {
        tokens.push({ type: "span", className: stack[stack.length - 1], content: decodeHtmlEntities(currentStr) });
        currentStr = "";
      }
      stack.pop();
      i += 7;
    } else {
      currentStr += html[i];
      i++;
    }
  }
  if (currentStr) {
    tokens.push({ type: "span", className: stack[stack.length - 1], content: decodeHtmlEntities(currentStr) });
  }
  return tokens.filter(t => t.content.length > 0);
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

interface CodeBlockProps {
  code: string;
  language: string;
  isDark: boolean;
}

export default function CodeBlock({ code, language, isDark }: CodeBlockProps) {
  const palette = isDark ? DARK_COLORS : LIGHT_COLORS;

  let tokens: Token[] = [];
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const hljs = require("highlight.js");
    const supported = hljs.getLanguage(language);
    const result = supported
      ? hljs.highlight(language, code)
      : hljs.highlightAuto(code);
    tokens = parseHljsHtml(result.value);
  } catch {
    tokens = [{ type: "text", content: code }];
  }

  return (
    <View
      style={{
        width: "100%",
        borderRadius: 12,
        marginTop: 10,
        marginBottom: 10,
        overflow: "hidden",
        borderWidth: 1,
        borderColor: isDark ? "#3a3f4b" : "#d8dce4",
      }}
    >
      {/* Header bar */}
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          backgroundColor: palette.header,
          paddingHorizontal: 14,
          paddingVertical: 9,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Text
            style={{
              color: isDark ? "#7a8099" : "#888",
              fontSize: 11,
              fontWeight: "600",
              textTransform: "uppercase",
              letterSpacing: 0.8,
            }}
          >
            {language || "code"}
          </Text>
        </View>

        <TouchableOpacity
          onPress={() => {
            Clipboard.setStringAsync(code);
            toast.success("Code copied!");
          }}
          style={{
            flexDirection: "row",
            alignItems: "center",
            backgroundColor: isDark ? "#3a3f4b" : "#e0e4ed",
            paddingHorizontal: 8,
            paddingVertical: 4,
            borderRadius: 6,
          }}
        >
          <Ionicons name="copy-outline" size={13} color={isDark ? "#aaa" : "#555"} />
          <Text style={{ color: isDark ? "#aaa" : "#555", fontSize: 11, marginLeft: 4 }}>Copy</Text>
        </TouchableOpacity>
      </View>

      {/* Code content */}
      <View style={{ backgroundColor: palette.background, padding: 14 }}>
        <Text
          style={{
            fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
            fontSize: 13.5,
            lineHeight: 21,
          }}
        >
          {tokens.map((token, i) => (
            <Text
              key={i}
              style={{
                color:
                  token.type === "span" && token.className
                    ? palette[token.className] || palette.default
                    : palette.default,
                fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
              }}
            >
              {token.content}
            </Text>
          ))}
        </Text>
      </View>
    </View>
  );
}
