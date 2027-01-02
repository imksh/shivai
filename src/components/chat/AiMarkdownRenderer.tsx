import React, { useMemo } from "react";
import { Linking, Platform, ScrollView, Text, View } from "react-native";
import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import { useGoogleSearchStore } from "../../store/useGoogleSearchStore";
import { formatLatexToReadable } from "../../utils/mathFormat";
import { parseMarkdownLinkAt } from "../../utils/textSelection";
import { FontFamily } from "../common/Typography";
import CodeBlock from "./CodeBlock";

export interface AiMarkdownRendererProps {
  content: string;
  selectable?: boolean;
}

type InlineToken =
  | { type: "text"; text: string }
  | { type: "bold"; text: string }
  | { type: "italic"; text: string }
  | { type: "code"; text: string }
  | { type: "math"; text: string }
  | { type: "link"; label: string; url: string };

interface ListItem {
  marker: string;
  text: string;
  indent: number;
}

type MarkdownBlock =
  | { type: "heading"; level: number; text: string }
  | { type: "paragraph"; text: string }
  | { type: "code"; lang?: string; code: string }
  | { type: "math"; expr: string }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "list"; ordered: boolean; items: ListItem[] }
  | { type: "blockquote"; text: string }
  | { type: "hr" };

function parseInlineTokens(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const regex =
    /(\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$\$[^\n]+?\$\$|\$(?!\d+(?:[.,]\d+)?(?:\s|$))[^\s$\n][^$\n]*?[^\s$\n]\$|\[[^\]\n]+\]\(|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const raw = match[0];

    if (raw.startsWith("[")) {
      const link = parseMarkdownLinkAt(text, match.index);
      if (link) {
        if (match.index > lastIndex) {
          tokens.push({
            type: "text",
            text: text.slice(lastIndex, match.index),
          });
        }
        tokens.push({
          type: "link",
          label: link.label,
          url: link.url,
        });
        regex.lastIndex = link.endIndex;
        lastIndex = link.endIndex;
      } else {
        regex.lastIndex = match.index + 1;
      }
      continue;
    }

    if (match.index > lastIndex) {
      tokens.push({ type: "text", text: text.slice(lastIndex, match.index) });
    }

    if (
      (raw.startsWith("**") && raw.endsWith("**")) ||
      (raw.startsWith("__") && raw.endsWith("__"))
    ) {
      tokens.push({ type: "bold", text: raw.slice(2, -2) });
    } else if (raw.startsWith("`") && raw.endsWith("`")) {
      tokens.push({ type: "code", text: raw.slice(1, -1) });
    } else if (
      (raw.startsWith("\\(") && raw.endsWith("\\)")) ||
      (raw.startsWith("\\[") && raw.endsWith("\\]")) ||
      (raw.startsWith("$$") && raw.endsWith("$$"))
    ) {
      tokens.push({
        type: "math",
        text: formatLatexToReadable(raw.slice(2, -2)),
      });
    } else if (raw.startsWith("$") && raw.endsWith("$")) {
      tokens.push({
        type: "math",
        text: formatLatexToReadable(raw.slice(1, -1)),
      });
    } else if (raw.startsWith("*") && raw.endsWith("*")) {
      tokens.push({ type: "italic", text: raw.slice(1, -1) });
    } else {
      tokens.push({ type: "text", text: raw });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: "text", text: text.slice(lastIndex) });
  }

  return tokens.length > 0 ? tokens : [{ type: "text", text }];
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|") || !trimmed.includes("-")) return false;
  const cells = trimmed
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

function computeIndentLevel(leadingWhitespace: string): number {
  const spaces = leadingWhitespace.replace(/\t/g, "  ").length;
  return Math.min(3, Math.floor(spaces / 2));
}

function getBulletMarker(indent: number): string {
  if (indent === 0) return "•";
  if (indent === 1) return "◦";
  return "▪";
}

function parseMarkdownBlocks(input: string): MarkdownBlock[] {
  const lines = input.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block (gracefully supports streaming unclosed blocks)
    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim() || undefined;
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: "code", lang, code: codeLines.join("\n") });
      continue;
    }

    // Standalone display math block: \[ ... \] or $$ ... $$
    if (trimmed.startsWith("$$") || trimmed.startsWith("\\[")) {
      const isDollar = trimmed.startsWith("$$");
      const closeTag = isDollar ? "$$" : "\\]";
      const afterOpen = trimmed.slice(2).trim();
      if (afterOpen.endsWith(closeTag) && afterOpen.length >= closeTag.length) {
        const expr = afterOpen.slice(0, -closeTag.length).trim();
        if (expr) blocks.push({ type: "math", expr });
        i++;
        continue;
      }
      const mathLines: string[] = [];
      if (afterOpen) mathLines.push(afterOpen);
      i++;
      while (i < lines.length) {
        const nextTrim = lines[i].trim();
        if (nextTrim.endsWith(closeTag)) {
          const beforeClose = nextTrim.slice(0, -closeTag.length).trim();
          if (beforeClose) mathLines.push(beforeClose);
          i++;
          break;
        }
        mathLines.push(nextTrim);
        i++;
      }
      const combined = mathLines.join(" ").trim();
      if (combined) blocks.push({ type: "math", expr: combined });
      continue;
    }

    // Horizontal rule
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    // Markdown Heading (#, ##, ###)
    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push({
        type: "heading",
        level: headingMatch[1].length,
        text: headingMatch[2].trim(),
      });
      i++;
      continue;
    }

    // Markdown Table (header line + |---| separator line)
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = parseTableRow(trimmed);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().includes("|")) {
        rows.push(parseTableRow(lines[i]));
        i++;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({ type: "blockquote", text: quoteLines.join("\n") });
      continue;
    }

    // Unordered or Ordered List (with nested indentation support)
    const unorderedMatch = /^(\s*)[-*+]\s+(.+)$/.exec(line);
    const orderedMatch = /^(\s*)(\d+[.)])\s+(.+)$/.exec(line);
    if (unorderedMatch || orderedMatch) {
      const ordered = Boolean(orderedMatch);
      const items: ListItem[] = [];

      while (i < lines.length) {
        const current = lines[i];
        const uMatch = /^(\s*)[-*+]\s+(.+)$/.exec(current);
        const oMatch = /^(\s*)(\d+[.)])\s+(.+)$/.exec(current);
        if (uMatch) {
          const indent = computeIndentLevel(uMatch[1]);
          items.push({
            marker: getBulletMarker(indent),
            text: uMatch[2].trim(),
            indent,
          });
          i++;
        } else if (oMatch) {
          const indent = computeIndentLevel(oMatch[1]);
          items.push({
            marker: oMatch[2],
            text: oMatch[3].trim(),
            indent,
          });
          i++;
        } else if (!current.trim()) {
          // Skip a single blank line inside a multi-paragraph/nested list if next line continues the list
          const nextLine = lines[i + 1] || "";
          if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(nextLine)) {
            i++;
          } else {
            break;
          }
        } else {
          break;
        }
      }

      blocks.push({ type: "list", ordered, items });
      continue;
    }

    // Standalone bold title line like "**Recursion vs. Iteration**"
    if (/^\*\*[^*\n]+\*\*$/.test(trimmed)) {
      blocks.push({
        type: "heading",
        level: 3,
        text: trimmed.slice(2, -2).trim(),
      });
      i++;
      continue;
    }

    // Paragraph (collect consecutive plain lines)
    const paraLines: string[] = [trimmed];
    i++;
    while (i < lines.length) {
      const next = lines[i];
      const nextTrimmed = next.trim();
      if (
        !nextTrimmed ||
        nextTrimmed.startsWith("```") ||
        /^#{1,6}\s+/.test(nextTrimmed) ||
        /^(?:-{3,}|\*{3,}|_{3,})$/.test(nextTrimmed) ||
        nextTrimmed.startsWith(">") ||
        /^\s*(?:[-*+]|\d+[.)])\s+/.test(next) ||
        /^\*\*[^*\n]+\*\*$/.test(nextTrimmed) ||
        (nextTrimmed.includes("|") &&
          i + 1 < lines.length &&
          isTableSeparatorLine(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(nextTrimmed);
      i++;
    }
    blocks.push({ type: "paragraph", text: paraLines.join(" ") });
  }

  return blocks;
}

/**
 * Custom lightweight Markdown renderer tuned for mobile chat bubbles.
 * Combines block/inline token parsing, nested list indentation, horizontally scrollable
 * tables, and syntax-highlighted code cards without collapsing narrow list widths.
 */
export function AiMarkdownRenderer({
  content,
  selectable = true,
}: AiMarkdownRendererProps) {
  const { colorScheme } = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const isDark = colorScheme === "dark";

  const blocks = useMemo(() => parseMarkdownBlocks(content), [content]);

  const inlineCodeBg = isDark ? "#1E293B" : "#E2E8F0";
  const tableHeaderBg = isDark ? "#1E293B" : "#E2E8F0";
  const tableAltRowBg = isDark ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.025)";

  const renderInline = (text: string, isBoldHeading = false) => {
    const tokens = parseInlineTokens(text);
    const defaultFont = isBoldHeading ? FontFamily.bold : FontFamily.regular;
    return tokens.map((token, idx) => {
      if (token.type === "bold") {
        return (
          <Text
            key={idx}
            style={{
              fontFamily: FontFamily.bold,
              color: theme.baseContent,
            }}
          >
            {token.text}
          </Text>
        );
      }
      if (token.type === "italic") {
        return (
          <Text
            key={idx}
            style={{
              fontFamily: defaultFont,
              fontStyle: "italic",
              color: theme.baseContent,
            }}
          >
            {token.text}
          </Text>
        );
      }
      if (token.type === "code") {
        return (
          <Text
            key={idx}
            style={{
              fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
              fontSize: 12.5,
              color: theme.primary,
              backgroundColor: inlineCodeBg,
            }}
          >
            {` ${token.text} `}
          </Text>
        );
      }
      if (token.type === "math") {
        return (
          <Text
            key={idx}
            style={{
              fontFamily: FontFamily.semibold,
              color: theme.baseContent,
              backgroundColor: inlineCodeBg,
            }}
          >
            {` ${token.text} `}
          </Text>
        );
      }
      if (token.type === "link") {
        const isMapLink =
          /^geo:/i.test(token.url) ||
          /(?:maps\.google\.com|google\.com\/maps|maps\.app\.goo\.gl)/i.test(
            token.url,
          );
        return (
          <Text
            key={idx}
            style={{
              fontFamily: FontFamily.semibold,
              color: theme.primary,
              textDecorationLine: "underline",
            }}
            onPress={() => {
              if (isMapLink) {
                void Linking.openURL(token.url).catch(() => {
                  useGoogleSearchStore.getState().openSearch({
                    initialQuery: token.url,
                    autoSearchInitialQuery: true,
                  });
                });
                return;
              }
              if (/^https?:\/\//i.test(token.url)) {
                useGoogleSearchStore.getState().openSearch({
                  initialQuery: token.url,
                  autoSearchInitialQuery: true,
                });
                return;
              }
              void Linking.openURL(token.url).catch(() => {});
            }}
          >
            {isMapLink ? `📍 ${token.label}` : token.label}
          </Text>
        );
      }
      return (
        <Text
          key={idx}
          style={{
            fontFamily: defaultFont,
            color: theme.baseContent,
          }}
        >
          {token.text}
        </Text>
      );
    });
  };

  return (
    <View style={{ width: "100%", gap: 10 }}>
      {blocks.map((block, idx) => {
        if (block.type === "heading") {
          const fontSize =
            block.level === 1 ? 18 : block.level === 2 ? 16.5 : 15;
          return (
            <Text
              key={idx}
              selectable={selectable}
              selectionColor={`${theme.primary}35`}
              style={{
                fontFamily: FontFamily.bold,
                fontSize,
                lineHeight: fontSize + 7,
                color: theme.baseContent,
                includeFontPadding: false,
                marginTop: idx > 0 ? 2 : 0,
              }}
            >
              {renderInline(block.text, true)}
            </Text>
          );
        }

        if (block.type === "hr") {
          return (
            <View
              key={idx}
              style={{
                backgroundColor: theme.base300,
                height: 1,
                marginVertical: 2,
              }}
            />
          );
        }

        if (block.type === "blockquote") {
          return (
            <View
              key={idx}
              style={{
                borderLeftWidth: 3,
                borderLeftColor: theme.primary,
                backgroundColor: `${theme.primary}12`,
                borderTopRightRadius: 12,
                borderBottomRightRadius: 12,
                paddingHorizontal: 12,
                paddingVertical: 8,
              }}
            >
              <Text
                selectable={selectable}
                selectionColor={`${theme.primary}35`}
                style={{
                  fontFamily: FontFamily.regular,
                  fontSize: 14,
                  lineHeight: 21,
                  color: theme.baseContent,
                  includeFontPadding: false,
                }}
              >
                {renderInline(block.text)}
              </Text>
            </View>
          );
        }

        if (block.type === "code") {
          return (
            <CodeBlock
              key={idx}
              code={block.code}
              language={block.lang || ""}
              isDark={isDark}
              selectable={selectable}
            />
          );
        }

        if (block.type === "math") {
          return (
            <View
              key={idx}
              style={{
                width: "100%",
                backgroundColor: theme.base100,
                borderWidth: 1,
                borderColor: theme.base300,
                borderLeftWidth: 3,
                borderLeftColor: theme.primary,
                borderRadius: 12,
                paddingHorizontal: 14,
                paddingVertical: 10,
              }}
            >
              <Text
                selectable={selectable}
                selectionColor={`${theme.primary}35`}
                style={{
                  fontFamily: FontFamily.semibold,
                  fontSize: 15,
                  lineHeight: 22,
                  color: theme.baseContent,
                  includeFontPadding: false,
                }}
              >
                {formatLatexToReadable(block.expr)}
              </Text>
            </View>
          );
        }

        if (block.type === "table") {
          const colCount = Math.max(
            block.headers.length,
            ...block.rows.map((r) => r.length),
          );
          const colWidth = colCount <= 2 ? 155 : 138;

          return (
            <View
              key={idx}
              style={{
                width: "100%",
                borderColor: theme.base300,
                borderWidth: 1,
                borderRadius: 12,
                overflow: "hidden",
              }}
            >
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator
                style={{ flexGrow: 0 }}
              >
                <View>
                  {/* Table Header */}
                  <View
                    style={{
                      flexDirection: "row",
                      backgroundColor: tableHeaderBg,
                      borderBottomColor: theme.base300,
                      borderBottomWidth: 1,
                    }}
                  >
                    {Array.from({ length: colCount }).map((_, cIdx) => (
                      <View
                        key={cIdx}
                        style={{
                          width:
                            cIdx === 0
                              ? Math.max(120, colWidth - 14)
                              : colWidth,
                          borderRightColor: theme.base300,
                          borderRightWidth: cIdx < colCount - 1 ? 1 : 0,
                          paddingHorizontal: 10,
                          paddingVertical: 8,
                        }}
                      >
                        <Text
                          selectable={selectable}
                          selectionColor={`${theme.primary}35`}
                          style={{
                            fontFamily: FontFamily.bold,
                            fontSize: 12.5,
                            lineHeight: 18,
                            color: theme.baseContent,
                          }}
                        >
                          {block.headers[cIdx] || ""}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {/* Table Rows */}
                  {block.rows.map((row, rIdx) => (
                    <View
                      key={rIdx}
                      style={{
                        flexDirection: "row",
                        backgroundColor:
                          rIdx % 2 === 1 ? tableAltRowBg : "transparent",
                        borderBottomColor: theme.base300,
                        borderBottomWidth: rIdx < block.rows.length - 1 ? 1 : 0,
                      }}
                    >
                      {Array.from({ length: colCount }).map((_, cIdx) => (
                        <View
                          key={cIdx}
                          style={{
                            width:
                              cIdx === 0
                                ? Math.max(120, colWidth - 14)
                                : colWidth,
                            borderRightColor: theme.base300,
                            borderRightWidth: cIdx < colCount - 1 ? 1 : 0,
                            paddingHorizontal: 10,
                            paddingVertical: 8,
                          }}
                        >
                          <Text
                            selectable={selectable}
                            selectionColor={`${theme.primary}35`}
                            style={{
                              fontFamily: FontFamily.regular,
                              fontSize: 12.5,
                              lineHeight: 18,
                              color: theme.baseContent,
                            }}
                          >
                            {renderInline(row[cIdx] || "")}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          );
        }

        if (block.type === "list") {
          return (
            <View key={idx} style={{ width: "100%", gap: 6 }}>
              {block.items.map((item, itemIdx) => (
                <View
                  key={itemIdx}
                  style={{
                    width: "100%",
                    flexDirection: "row",
                    alignItems: "flex-start",
                    paddingLeft: item.indent * 16,
                    gap: 8,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: FontFamily.bold,
                      fontSize: 14.5,
                      lineHeight: 22,
                      minWidth: 16,
                      color: theme.primary,
                      includeFontPadding: false,
                    }}
                  >
                    {item.marker}
                  </Text>
                  <View style={{ flex: 1, flexShrink: 1 }}>
                    <Text
                      selectable={selectable}
                      selectionColor={`${theme.primary}35`}
                      style={{
                        fontFamily: FontFamily.regular,
                        fontSize: 14.5,
                        lineHeight: 22,
                        color: theme.baseContent,
                        includeFontPadding: false,
                      }}
                    >
                      {renderInline(item.text)}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          );
        }

        return (
          <Text
            key={idx}
            selectable={selectable}
            selectionColor={`${theme.primary}35`}
            style={{
              fontFamily: FontFamily.regular,
              fontSize: 14.5,
              lineHeight: 22,
              color: theme.baseContent,
              includeFontPadding: false,
            }}
          >
            {renderInline(block.text)}
          </Text>
        );
      })}
    </View>
  );
}

export default AiMarkdownRenderer;
