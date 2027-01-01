import React, { useEffect, useRef, useState } from "react";
import { View, KeyboardAvoidingView, Platform, TouchableOpacity, ActivityIndicator, ScrollView, TextInput, Keyboard } from "react-native";
import { WebView } from "react-native-webview";
import { useColorScheme } from "nativewind";
import { Colors } from "../../../constants/Colors";
import { useCodeStore } from "../../../store/useCodeStore";
import { Ionicons } from "@expo/vector-icons";
import { Txt } from "../../../components/common/Typography";
import { aiService } from "../../../services/ai.service";
import { toast } from "../../../utils/toast";
import BottomModal from "../../../components/ui/BottomModal";
import Input from "../../../components/ui/inputs/Input";
import Button from "../../../components/ui/buttons/Button";
import ConfirmationToast from "../../../components/common/ConfirmationToast";
import { useFocusEffect } from "expo-router";

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────

const getLanguageFromFile = (filename: string) => {
  if (filename.endsWith('.js') || filename.endsWith('.jsx')) return 'javascript';
  if (filename.endsWith('.ts') || filename.endsWith('.tsx')) return 'typescript';
  if (filename.endsWith('.html')) return 'html';
  if (filename.endsWith('.css')) return 'css';
  if (filename.endsWith('.json')) return 'json';
  return 'plaintext';
};

type DiffLine = { type: 'add' | 'remove' | 'context'; text: string };

/** Simple line-by-line diff with ±3 context lines */
function computeDiff(original: string, updated: string): DiffLine[] {
  const aLines = original.split('\n');
  const bLines = updated.split('\n');

  // Build LCS table
  const m = aLines.length, n = bLines.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (aLines[i] === bLines[j]) dp[i][j] = 1 + dp[i + 1][j + 1];
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const raw: DiffLine[] = [];
  let i = 0, j = 0;
  while (i < m || j < n) {
    if (i < m && j < n && aLines[i] === bLines[j]) {
      raw.push({ type: 'context', text: aLines[i] });
      i++; j++;
    } else if (j < n && (i >= m || dp[i + 1][j] <= dp[i][j + 1])) {
      raw.push({ type: 'add', text: bLines[j] });
      j++;
    } else {
      raw.push({ type: 'remove', text: aLines[i] });
      i++;
    }
  }

  // Keep only context lines near changes (±3)
  const changed = new Set<number>();
  raw.forEach((l, idx) => { if (l.type !== 'context') changed.add(idx); });
  const visible = new Set<number>();
  changed.forEach(idx => {
    for (let k = idx - 3; k <= idx + 3; k++) if (k >= 0 && k < raw.length) visible.add(k);
  });

  if (visible.size === 0) return []; // no diff

  const result: DiffLine[] = [];
  let lastIdx = -1;
  Array.from(visible).sort((a, b) => a - b).forEach(idx => {
    if (lastIdx !== -1 && idx > lastIdx + 1) result.push({ type: 'context', text: '...' });
    result.push(raw[idx]);
    lastIdx = idx;
  });
  return result;
}

// ─────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────

export default function EditorScreen() {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];

  const webViewRef = useRef<WebView>(null);

  const {
    files,
    activeFileId,
    updateFileContent,
    isInitialized,
    initializeWorkspace,
    formatTrigger,
    isClearConfirmationOpen,
    setClearConfirmationOpen,
  } = useCodeStore();
  const activeFile = files.find(f => f.id === activeFileId);

  const [isEditorReady, setIsEditorReady] = useState(false);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [streamingOutput, setStreamingOutput] = useState("");
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [editedCode, setEditedCode] = useState<string>("");
  const [diffLines, setDiffLines] = useState<DiffLine[]>([]);
  const [showDiff, setShowDiff] = useState(true);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates?.height ?? 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Track the last sent content to prevent infinite loop of updates
  const lastSentContent = useRef<string>("");

  useFocusEffect(
    React.useCallback(() => {
      // Force Android to give native focus to the WebView so the keyboard can appear
      if (Platform.OS === 'android') {
        setTimeout(() => {
          webViewRef.current?.requestFocus();
        }, 300);
      }
    }, [])
  );

  useEffect(() => {
    if (!isInitialized) {
      initializeWorkspace();
    }
  }, [isInitialized, initializeWorkspace]);

  useEffect(() => {
    if (isEditorReady && activeFile) {
      // Always update when file switches, regardless of content comparison
      lastSentContent.current = activeFile.content;
      webViewRef.current?.injectJavaScript(`
        handleMessage(JSON.stringify({ 
          type: 'setValue', 
          value: ${JSON.stringify(activeFile.content)},
          language: '${getLanguageFromFile(activeFile.name)}'
        }));
        true;
      `);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFileId, isEditorReady]); // purposely omitting activeFile.content from dep array to avoid cursor jump on every keystroke

  // Update editor theme when app color scheme changes
  useEffect(() => {
    if (isEditorReady) {
      const theme = colorScheme === 'dark' ? 'vs-dark' : 'vs';
      webViewRef.current?.injectJavaScript(`
        if (window.editor) {
          monaco.editor.setTheme('${theme}');
          document.body.style.backgroundColor = '${colorScheme === 'dark' ? '#1e1e1e' : '#ffffff'}';
        }
        true;
      `);
    }
  }, [colorScheme, isEditorReady]);

  // Format code
  useEffect(() => {
    if (isEditorReady && formatTrigger > 0) {
      webViewRef.current?.injectJavaScript(`
        if (window.editor) {
          window.editor.getAction('editor.action.formatDocument').run();
        }
        true;
      `);
    }
  }, [formatTrigger, isEditorReady]);

  const handleMessage = (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'ready') {
        setIsEditorReady(true);
        if (activeFile) {
          lastSentContent.current = activeFile.content;
          webViewRef.current?.injectJavaScript(`
            handleMessage(JSON.stringify({ 
              type: 'setValue', 
              value: ${JSON.stringify(activeFile.content)},
              language: '${getLanguageFromFile(activeFile.name)}'
            }));
            true;
          `);
        }
      } else if (data.type === 'onChange') {
        if (activeFile && activeFile.content !== data.content) {
          lastSentContent.current = data.content;
          updateFileContent(activeFile.id, data.content);
        }
      }
    } catch (e) {
      console.warn("Error parsing webview message", e);
    }
  };

  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
      <style>
        body, html { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background-color: ${colorScheme === 'dark' ? '#1e1e1e' : '#ffffff'}; }
        #container { width: 100%; height: 100%; }
      </style>
    </head>
    <body>
      <div id="container"></div>
      <script src="https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.45.0/min/vs/loader.min.js"></script>
      <script>
        require.config({ paths: { 'vs': 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.45.0/min/vs' }});
        require(['vs/editor/editor.main'], function() {
          window.editor = monaco.editor.create(document.getElementById('container'), {
            value: '// Select or create a file...',
            language: 'javascript',
            theme: '${colorScheme === 'dark' ? 'vs-dark' : 'vs'}',
            automaticLayout: true,
            minimap: { enabled: false },
            fontSize: 14,
            wordWrap: 'on',
            padding: { top: 16 }
          });

          let isUpdatingFromRN = false;

          window.editor.onDidChangeModelContent(function() {
            if (isUpdatingFromRN) return;
            const content = window.editor.getValue();
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'onChange', content: content }));
          });
          
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ready' }));

          window.handleMessage = function(dataStr) {
            try {
              const msg = JSON.parse(dataStr);
              if (msg.type === 'setValue') {
                 if (window.editor && window.editor.getValue() !== msg.value) {
                   isUpdatingFromRN = true;
                   
                   // Preserve cursor position
                   const position = window.editor.getPosition();
                   window.editor.setValue(msg.value);
                   if (position) window.editor.setPosition(position);
                   
                   if (msg.language) {
                     monaco.editor.setModelLanguage(window.editor.getModel(), msg.language);
                   }
                   isUpdatingFromRN = false;
                 }
              }
            } catch (e) {}
          };
        });
        
        // Listen for messages from React Native
        document.addEventListener("message", function(event) { window.handleMessage(event.data); });
        window.addEventListener("message", function(event) { window.handleMessage(event.data); });
        
        // Mobile keyboard hack
        document.addEventListener("touchstart", function(e) {
           if (window.editor) window.editor.focus();
        });

        // Helper for Native React Native Coding Toolbar
        window.insertCode = function(text, action) {
          if (!window.editor) return;
          if (action === 'moveLeft') {
            window.editor.trigger('toolbar', 'cursorLeft', {});
          } else if (action === 'moveRight') {
            window.editor.trigger('toolbar', 'cursorRight', {});
          } else if (text !== null && text !== undefined) {
            var paired = { '(': ')', '{': '}', '[': ']', '""': null, "''": null, '\u0060\u0060': null };
            var sel = window.editor.getSelection();
            var selText = window.editor.getModel().getValueInRange(sel);
            if (selText && paired.hasOwnProperty(text)) {
              var open = text.length > 1 ? text[0] : text;
              var close = paired[text] || text[text.length - 1];
              window.editor.executeEdits('toolbar', [{ range: sel, text: open + selText + close }]);
            } else {
              window.editor.trigger('toolbar', 'type', { text: text });
            }
          }
          window.editor.focus();
        };
      </script>
    </body>
    </html>
  `;


  const handleAiSubmit = async () => {
    if (!aiPrompt.trim() || !activeFile || !aiService.isLoaded) {
      if (!aiService.isLoaded) toast.error("AI Model is not loaded. Please load a model in the chat tab first.");
      return;
    }
    setIsGenerating(true);
    setStreamingOutput("");
    setGeneratedCode(null);
    setEditedCode("");
    setDiffLines([]);

    const messages = [
      {
        role: "system",
        content: `You are an expert AI pair programmer. The user wants to modify their code. Output ONLY the complete updated file inside a markdown code block (e.g. \`\`\`javascript ... \`\`\`). Keep unchanged lines exactly as-is. Do not include any explanations.\n\nActive File (${activeFile.name}):\n\`\`\`\n${activeFile.content}\n\`\`\``
      },
      {
        role: "user",
        content: aiPrompt
      }
    ];

    try {
      let fullText = "";
      await aiService.generateResponse(
        messages,
        (token) => {
          fullText += token;
          setStreamingOutput(prev => prev + token);
        },
        () => {
          setIsGenerating(false);
          // Extract code block
          const codeBlockRegex = /```[a-z]*\n([\s\S]*?)```/i;
          const match = fullText.match(codeBlockRegex);
          const extracted = match && match[1] ? match[1].trim() : fullText.trim();
          setGeneratedCode(extracted);
          setEditedCode(extracted);
          // Compute diff against original
          setDiffLines(computeDiff(activeFile.content, extracted));
        }
      );
    } catch (e: any) {
      toast.error("Generation failed: " + e.message);
      setIsGenerating(false);
    }
  };

  const applyGeneratedCode = () => {
    if (!editedCode || !activeFile) return;

    updateFileContent(activeFile.id, editedCode);
    webViewRef.current?.injectJavaScript(`
      handleMessage(JSON.stringify({ 
        type: 'setValue', 
        value: ${JSON.stringify(editedCode)},
        language: '${getLanguageFromFile(activeFile.name)}'
      }));
      true;
    `);

    setIsAiModalOpen(false);
    setAiPrompt("");
    setStreamingOutput("");
    setGeneratedCode(null);
    setEditedCode("");
    setDiffLines([]);
    toast.success("Code applied successfully!");
  };

  const handleModalClose = () => {
    setIsAiModalOpen(false);
    setStreamingOutput("");
  };

  // Diff line styling
  const getDiffLineStyle = (type: DiffLine['type']) => {
    if (type === 'add') return { backgroundColor: colorScheme === 'dark' ? '#1a3a1a' : '#e6ffed', borderLeftColor: '#28a745', borderLeftWidth: 3 };
    if (type === 'remove') return { backgroundColor: colorScheme === 'dark' ? '#3a1a1a' : '#ffeef0', borderLeftColor: '#d73a49', borderLeftWidth: 3 };
    return { borderLeftColor: 'transparent', borderLeftWidth: 3 };
  };

  const getDiffLinePrefix = (type: DiffLine['type']) => {
    if (type === 'add') return '+ ';
    if (type === 'remove') return '- ';
    return '  ';
  };

  const getDiffLineTextColor = (type: DiffLine['type']) => {
    if (type === 'add') return '#28a745';
    if (type === 'remove') return '#d73a49';
    return colors.baseContent;
  };

  const handleCodeKey = (text: string | null, action?: string) => {
    webViewRef.current?.injectJavaScript(`
      if (window.insertCode) {
        window.insertCode(${JSON.stringify(text)}, ${JSON.stringify(action || null)});
      }
      true;
    `);
  };

  return (
    <View className="flex-1 bg-base-100" style={{ backgroundColor: colors.base100 }}>
      <KeyboardAvoidingView 
        style={{ flex: 1, paddingBottom: Platform.OS === 'android' ? keyboardHeight : 0 }} 
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Editor */}
        <View className="flex-1 bg-base-100" style={{ backgroundColor: colors.base100 }}>
          {!isEditorReady && (
            <View className="absolute inset-0 items-center justify-center z-10 bg-base-100">
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          )}
          <WebView
            ref={webViewRef}
            source={{ html: htmlContent }}
            onMessage={handleMessage}
            bounces={false}
            scrollEnabled={false}
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            keyboardDisplayRequiresUserAction={false}
            style={{ flex: 1, backgroundColor: 'transparent' }}
          />
        </View>

        {/* Coding Keyboard Toolbar */}
        {isEditorReady && (
          <View 
            style={{ 
              height: 46, 
              backgroundColor: colorScheme === 'dark' ? '#1e2327' : '#f1f5f9', 
              borderTopWidth: 1, 
              borderColor: colors.base300,
              justifyContent: 'center',
            }}
          >
            <ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="always"
              contentContainerStyle={{ alignItems: 'center', paddingHorizontal: 8, gap: 6 }}
            >
              {[
                { label: '⇥ Tab', text: '\t' },
                { label: '(', text: '(' },
                { label: ')', text: ')' },
                { label: '{', text: '{' },
                { label: '}', text: '}' },
                { label: '[', text: '[' },
                { label: ']', text: ']' },
                { label: ';', text: ';' },
                { label: ':', text: ':' },
                { label: '.', text: '.' },
                { label: ',', text: ',' },
                { label: '=', text: '=' },
                { label: '=>', text: ' => ' },
                { label: '!', text: '!' },
                { label: '&&', text: ' && ' },
                { label: '||', text: ' || ' },
                { label: '<', text: '<' },
                { label: '>', text: '>' },
                { label: '/', text: '/' },
                { label: '*', text: '*' },
                { label: '-', text: '-' },
                { label: '+', text: '+' },
                { label: '_', text: '_' },
                { label: '""', text: '""' },
                { label: "''", text: "''" },
                { label: '``', text: '``' },
                { label: '←', action: 'moveLeft' },
                { label: '→', action: 'moveRight' },
              ].map((item, idx) => (
                <TouchableOpacity
                  key={idx}
                  onPress={() => handleCodeKey(item.text || null, item.action)}
                  style={{
                    backgroundColor: colorScheme === 'dark' ? '#2d333b' : '#ffffff',
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 6,
                    borderWidth: 1,
                    borderColor: colorScheme === 'dark' ? '#444d56' : '#cbd5e1',
                    elevation: 1,
                  }}
                >
                  <Txt variant="xs" weight="medium" style={{ fontFamily: 'monospace', color: colors.baseContent, fontSize: 13 }}>
                    {item.label}
                  </Txt>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}
      </KeyboardAvoidingView>

      {/* AI Edit Modal */}
      <BottomModal
        isOpen={isAiModalOpen}
        onClose={handleModalClose}
        heightPercent={0.9}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}
        >
          {/* Header */}
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-row items-center">
              <Ionicons name="sparkles" size={22} color={colors.primary} />
              <Txt variant="lg" weight="bold" className="ml-2">AI Code Assistant</Txt>
            </View>
            <Txt variant="xs" className="text-secondary">{activeFile?.name}</Txt>
          </View>

          {/* Prompt Input */}
          <Input
            placeholder="e.g. Add error handling, refactor this function..."
            value={aiPrompt}
            onChangeText={setAiPrompt}
            multiline
            style={{ minHeight: 70, maxHeight: 120 }}
            editable={!isGenerating}
          />

          {/* Streaming / Result Area */}
          {isGenerating && streamingOutput ? (
            <View style={{ flex: 1, marginTop: 12 }}>
              <View className="flex-row items-center mb-2">
                <ActivityIndicator size="small" color={colors.primary} />
                <Txt variant="xs" className="text-secondary ml-2">Generating...</Txt>
              </View>
              <ScrollView
                style={{ flex: 1, backgroundColor: colorScheme === 'dark' ? '#1a1a1a' : '#f6f8fa', borderRadius: 10, padding: 12 }}
                showsVerticalScrollIndicator
              >
                <Txt variant="xs" style={{ fontFamily: 'monospace', color: colors.baseContent, lineHeight: 18 }}>
                  {streamingOutput}
                </Txt>
              </ScrollView>
            </View>
          ) : generatedCode ? (
            <View style={{ flex: 1, marginTop: 12 }}>
              {/* Tab switcher: Diff / Edit */}
              <View className="flex-row items-center justify-between mb-2">
                <View className="flex-row" style={{ backgroundColor: colors.base200, borderRadius: 8, padding: 3 }}>
                  <TouchableOpacity
                    onPress={() => setShowDiff(true)}
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 5,
                      borderRadius: 6,
                      backgroundColor: showDiff ? colors.base100 : 'transparent',
                    }}
                  >
                    <Txt variant="xs" weight={showDiff ? "bold" : "medium"} style={{ color: showDiff ? colors.primary : colors.secondary }}>
                      Diff
                    </Txt>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setShowDiff(false)}
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 5,
                      borderRadius: 6,
                      backgroundColor: !showDiff ? colors.base100 : 'transparent',
                    }}
                  >
                    <Txt variant="xs" weight={!showDiff ? "bold" : "medium"} style={{ color: !showDiff ? colors.primary : colors.secondary }}>
                      Edit
                    </Txt>
                  </TouchableOpacity>
                </View>
                <Txt variant="xs" className="text-secondary">
                  {diffLines.filter(l => l.type === 'add').length}+ {diffLines.filter(l => l.type === 'remove').length}-
                </Txt>
              </View>

              {showDiff ? (
                /* ── Diff View ── */
                diffLines.length === 0 ? (
                  <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="checkmark-circle" size={36} color={colors.success} />
                    <Txt variant="sm" className="text-secondary mt-2">No changes detected</Txt>
                  </View>
                ) : (
                  <ScrollView
                    style={{ flex: 1, borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: colors.base300 }}
                    showsVerticalScrollIndicator
                  >
                    {diffLines.map((line, idx) => (
                      <View
                        key={idx}
                        style={[{
                          flexDirection: 'row',
                          paddingVertical: 2,
                          paddingRight: 12,
                        }, getDiffLineStyle(line.type)]}
                      >
                        <Txt
                          variant="xs"
                          style={{
                            fontFamily: 'monospace',
                            color: getDiffLineTextColor(line.type),
                            paddingLeft: 8,
                            lineHeight: 20,
                            opacity: line.type === 'context' ? 0.6 : 1,
                          }}
                        >
                          {getDiffLinePrefix(line.type)}{line.text === '...' ? '·····' : line.text}
                        </Txt>
                      </View>
                    ))}
                  </ScrollView>
                )
              ) : (
                /* ── Edit View ── */
                <ScrollView
                  style={{ flex: 1, borderRadius: 10, borderWidth: 1, borderColor: colors.base300, backgroundColor: colorScheme === 'dark' ? '#1a1a1a' : '#f6f8fa' }}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator
                >
                  <TextInput
                    value={editedCode}
                    onChangeText={(text) => {
                      setEditedCode(text);
                      setDiffLines(computeDiff(activeFile?.content ?? "", text));
                    }}
                    multiline
                    scrollEnabled={false}
                    style={{
                      fontFamily: 'monospace',
                      fontSize: 12,
                      lineHeight: 20,
                      color: colors.baseContent,
                      padding: 12,
                      textAlignVertical: 'top',
                    }}
                    autoCorrect={false}
                    autoCapitalize="none"
                    spellCheck={false}
                    selectionColor={colors.primary}
                  />
                </ScrollView>
              )}
            </View>
          ) : null}

          {/* Action Buttons */}
          <View className="flex-row mt-3 gap-2" style={{ flexWrap: 'wrap' }}>
            {!generatedCode ? (
              <Button
                label="Generate"
                variant="primary"
                className="flex-1"
                onPress={handleAiSubmit}
                isLoading={isGenerating}
                disabled={isGenerating || !aiPrompt.trim()}
              />
            ) : (
              <>
                <Button
                  label="Discard"
                  variant="outline"
                  className="flex-1"
                  onPress={() => {
                    setGeneratedCode(null);
                    setEditedCode("");
                    setDiffLines([]);
                    setStreamingOutput("");
                  }}
                />
                <Button
                  label="Retry"
                  variant="outline"
                  className="flex-1"
                  onPress={handleAiSubmit}
                />
                <Button
                  label="Apply"
                  variant="primary"
                  className="flex-1"
                  onPress={applyGeneratedCode}
                />
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </BottomModal>

      {/* FAB */}
      {activeFile && (
        <TouchableOpacity
          onPress={() => setIsAiModalOpen(true)}
          className="absolute right-6 bg-primary w-14 h-14 rounded-full items-center justify-center shadow-lg"
          style={{ bottom: keyboardHeight > 0 ? keyboardHeight + 60 : 60, elevation: 5 }}
        >
          <Ionicons name="sparkles" size={24} color={colors.primaryContent} />
        </TouchableOpacity>
      )}

      {/* Confirmation Modal */}
      {isClearConfirmationOpen && (
        <ConfirmationToast
          name="Clear Code"
          message="Are you sure you want to clear this file?"
          fun={() => {
            if (activeFileId) {
              updateFileContent(activeFileId, "");
              lastSentContent.current = "";
              webViewRef.current?.injectJavaScript(`
                if (window.editor) {
                  window.editor.setValue("");
                }
                true;
              `);
              toast.success("Code cleared successfully!");
            }
          }}
          setShow={setClearConfirmationOpen}
        />
      )}
    </View>
  );
}
