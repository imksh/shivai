import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Platform,
  ScrollView,
} from "react-native";
import hljs from "highlight.js/lib/common";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { translate } from "../../i18n";
import { useLanguageStore } from "../../store/useLanguageStore";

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
        tokens.push({
          type: "span",
          className: stack[stack.length - 1],
          content: decodeHtmlEntities(currentStr),
        });
        currentStr = "";
      }
      const endQuote = html.indexOf('">', i + 13);
      if (endQuote !== -1) {
        const classes = html.substring(i + 13, endQuote).split(/\s+/);
        const matchedClass =
          classes.find((c) => c in DARK_COLORS) || classes[0];
        stack.push(matchedClass);
        i = endQuote + 2;
      } else {
        currentStr += html[i];
        i++;
      }
    } else if (html.startsWith("</span>", i)) {
      if (currentStr) {
        tokens.push({
          type: "span",
          className: stack[stack.length - 1],
          content: decodeHtmlEntities(currentStr),
        });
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
    tokens.push({
      type: "span",
      className: stack[stack.length - 1],
      content: decodeHtmlEntities(currentStr),
    });
  }
  return tokens.filter((t) => t.content.length > 0);
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/gi, "'");
}

interface CodeBlockProps {
  code: string;
  language: string;
  isDark: boolean;
  selectable?: boolean;
}

export default function CodeBlock({
  code,
  language,
  isDark,
  selectable = true,
}: CodeBlockProps) {
  useLanguageStore((s) => s.language);
  const palette = isDark ? DARK_COLORS : LIGHT_COLORS;
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const tokens = useMemo<Token[]>(() => {
    try {
      const normalizedLang = language.trim().toLowerCase();
      const supported = normalizedLang
        ? Boolean(hljs.getLanguage(normalizedLang))
        : false;
      const result = supported
        ? hljs.highlight(code, { language: normalizedLang })
        : hljs.highlightAuto(code);
      return parseHljsHtml(result.value);
    } catch {
      return [{ type: "text", content: code }];
    }
  }, [code, language]);

  return (
    <View
      style={{
        width: "100%",
        borderRadius: 12,
        marginVertical: 2,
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
          paddingHorizontal: 12,
          paddingVertical: 8,
          borderBottomWidth: 1,
          borderBottomColor: isDark ? "#3a3f4b" : "#d8dce4",
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Text
            style={{
              color: isDark ? "#9aa1b8" : "#64748b",
              fontSize: 11,
              fontWeight: "700",
              textTransform: "uppercase",
              letterSpacing: 0.8,
            }}
          >
            {language || translate("chat.defaultCodeLang")}
          </Text>
        </View>

        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => {
            void Clipboard.setStringAsync(code);
            setCopied(true);
            if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
            copyTimerRef.current = setTimeout(() => setCopied(false), 1800);
          }}
          style={{
            flexDirection: "row",
            alignItems: "center",
            backgroundColor: isDark ? "#3a3f4b" : "#e2e8f0",
            paddingHorizontal: 8,
            paddingVertical: 4,
            borderRadius: 6,
          }}
        >
          <Ionicons
            name={copied ? "checkmark-outline" : "copy-outline"}
            size={13}
            color={
              copied
                ? isDark
                  ? "#98c379"
                  : "#16a34a"
                : isDark
                  ? "#cbd5e1"
                  : "#475569"
            }
          />
          <Text
            style={{
              color: copied
                ? isDark
                  ? "#98c379"
                  : "#16a34a"
                : isDark
                  ? "#cbd5e1"
                  : "#475569",
              fontSize: 11,
              fontWeight: "600",
              marginLeft: 4,
            }}
          >
            {copied
              ? translate("chat.copiedBadge")
              : translate("chat.codeCopy")}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Code content */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator
        style={{ backgroundColor: palette.background, flexGrow: 0 }}
        contentContainerStyle={{ padding: 12 }}
      >
        <Text
          selectable={selectable}
          style={{
            fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
            fontSize: 13,
            lineHeight: 20,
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
      </ScrollView>
    </View>
  );
}
