import React, { useEffect, useRef, useState } from "react";
import { View, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, TouchableOpacity } from "react-native";
import { WebView } from "react-native-webview";
import { useColorScheme } from "nativewind";
import { Colors } from "../../../constants/Colors";
import { toast } from "../../../utils/toast";
import { runGitCommand } from "../../../utils/gitCommandRunner";
import { useCodeStore } from "../../../store/useCodeStore";
import { Txt } from "../../../components/common/Typography";

export default function TerminalScreen() {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  
  const webViewRef = useRef<WebView>(null);
  
  const { 
    terminalLogs, 
    addTerminalLog, 
    terminalRunTrigger
  } = useCodeStore();
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    // Initial logs check if any
    if (isReady && terminalLogs.length === 0) {
      addTerminalLog("\x1b[1;34mShivAi Terminal\x1b[0m initialized.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady]);

  useEffect(() => {
    if (terminalRunTrigger > 0 && isReady) {
      const { files: currentFiles, activeFileId: currentActiveFileId } = useCodeStore.getState();
      const activeFile = currentFiles.find(f => f.id === currentActiveFileId);
      if (activeFile) {
        addTerminalLog(`\x1b[1;32m$ node ${activeFile.name}\x1b[0m`);
        webViewRef.current?.injectJavaScript(`
          window.handleMessage(JSON.stringify({ type: 'eval', data: ${JSON.stringify(activeFile.content)} }));
          true;
        `);
      } else {
        toast.error("No active file to run");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terminalRunTrigger, isReady]);

  useEffect(() => {
    if (isReady) {
      const script = `
        try {
          const logs = ${JSON.stringify(terminalLogs)};
          window.handleMessage(JSON.stringify({ type: 'clear' }));
          logs.forEach(function(l) {
            window.handleMessage(JSON.stringify({ type: 'writeln', data: l }));
          });
          window.handleMessage(JSON.stringify({ type: 'write', data: '$ ' }));
        } catch(e) {
          console.error(e);
        }
        true;
      `;
      webViewRef.current?.injectJavaScript(script);
    }
  }, [terminalLogs, isReady]);

  const handleMessage = async (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'ready') {
        setIsReady(true);
      } else if (data.type === 'command') {
        const cmd = data.data.trim();
        if (cmd) {
          if (cmd.startsWith('git ')) {
            await runGitCommand(cmd, (msg) => {
              // Send log directly to webview
              webViewRef.current?.injectJavaScript(`
                window.handleMessage(JSON.stringify({ type: 'writeln', data: ${JSON.stringify(msg)} }));
                true;
              `);
            });
          } else if (cmd.startsWith('node ')) {
            const filename = cmd.replace('node ', '').trim();
            const { files: currentFiles } = useCodeStore.getState();
            const file = currentFiles.find(f => f.name === filename);
            if (file) {
              webViewRef.current?.injectJavaScript(`
                window.handleMessage(JSON.stringify({ type: 'eval', data: ${JSON.stringify(file.content)} }));
                true;
              `);
            } else {
              webViewRef.current?.injectJavaScript(`
                window.handleMessage(JSON.stringify({ type: 'writeln', data: "\\x1b[1;31mnode: Cannot find module '" + ${JSON.stringify(filename)} + "'\\x1b[0m" }));
                window.handleMessage(JSON.stringify({ type: 'prompt' }));
                true;
              `);
            }
          } else if (cmd === 'exit' || cmd === 'clear') {
            if (cmd === 'clear') {
              webViewRef.current?.injectJavaScript(`
                window.handleMessage(JSON.stringify({ type: 'clear' }));
                true;
              `);
            }
          } else {
            webViewRef.current?.injectJavaScript(`
              window.handleMessage(JSON.stringify({ type: 'writeln', data: "Command not found: " + ${JSON.stringify(cmd)} }));
              true;
            `);
          }
        }
        
        // Always prompt after local command finishes
        webViewRef.current?.injectJavaScript(`
          window.handleMessage(JSON.stringify({ type: 'prompt' }));
          true;
        `);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/xterm@5.3.0/css/xterm.css" />
        <script src="https://cdn.jsdelivr.net/npm/xterm@5.3.0/lib/xterm.js"></script>
        <script src="https://cdn.jsdelivr.net/npm/xterm-addon-fit@0.8.0/lib/xterm-addon-fit.js"></script>
        <style>
          body, html { margin: 0; padding: 0; background: ${colors.base100}; height: 100%; overflow: hidden; }
          #terminal { height: 100%; width: 100%; padding: 10px; box-sizing: border-box; }
        </style>
      </head>
      <body>
        <div id="terminal"></div>
        <script>
          const term = new Terminal({
            theme: { 
              background: '${colors.base100}', 
              foreground: '${colors.baseContent}', 
              cursor: '${colors.primary}' 
            },
            fontFamily: 'Menlo, Monaco, "Courier New", monospace',
            fontSize: 14,
            cursorBlink: true
          });
          const fitAddon = new FitAddon.FitAddon();
          term.loadAddon(fitAddon);
          term.open(document.getElementById('terminal'));
          
          term.prompt = () => {
             term.write('\\r\\n$ ');
          };
          
          let currentLine = '';
          term.onData(e => {
            switch (e) {
              case '\\r':
              case '\\n': // Enter
                term.write('\\r\\n');
                window.__cmdHistory = window.__cmdHistory || [];
                if (currentLine.trim()) {
                  window.__cmdHistory.push(currentLine.trim());
                }
                window.__historyIdx = -1;
                window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'command', data: currentLine }));
                currentLine = '';
                break;
              case '\\u007F':
              case '\\b': // Backspace (DEL)
                if (term.buffer.active.cursorX > 2) {
                  term.write('\\b \\b');
                  currentLine = currentLine.slice(0, -1);
                }
                break;
              default:
                if (e >= String.fromCharCode(0x20) && e <= String.fromCharCode(0x7E) || e >= '\\u00a0') {
                  term.write(e);
                  currentLine += e;
                }
            }
          });

          setTimeout(() => fitAddon.fit(), 100);

          window.addEventListener('resize', () => fitAddon.fit());

          window.handleMessage = function(dataStr) {
            try {
              const msg = JSON.parse(dataStr);
              if (msg.type === 'write') {
                 term.write(msg.data);
              } else if (msg.type === 'writeln') {
                 term.writeln(msg.data);
              } else if (msg.type === 'clear') {
                 term.reset();
              } else if (msg.type === 'prompt') {
                 term.prompt();
              } else if (msg.type === 'eval') {
                 try {
                   const originalLog = console.log;
                   console.log = (...args) => term.writeln(args.join(' '));
                   const originalError = console.error;
                   console.error = (...args) => term.writeln('\\x1b[1;31m' + args.join(' ') + '\\x1b[0m');
                   
                   let result = eval(msg.data);
                   if (result !== undefined) {
                     term.writeln(String(result));
                   }
                   
                   console.log = originalLog;
                   console.error = originalError;
                 } catch (e) {
                   term.writeln('\\x1b[1;31m' + e.toString() + '\\x1b[0m');
                 }
                 term.prompt();
              }
            } catch (e) {}
          };
          
          document.addEventListener("message", function(event) { window.handleMessage(event.data); });
          window.addEventListener("message", function(event) { window.handleMessage(event.data); });
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ready' }));

          window.__cmdHistory = window.__cmdHistory || [];
          window.__historyIdx = -1;

          window.handleControlKey = function(key, action) {
            if (!term) return;
            if (action === 'up') {
              if (window.__cmdHistory && window.__cmdHistory.length > 0) {
                if (window.__historyIdx < window.__cmdHistory.length - 1) {
                  window.__historyIdx++;
                  var cmd = window.__cmdHistory[window.__cmdHistory.length - 1 - window.__historyIdx];
                  while (currentLine.length > 0) {
                    if (term.buffer.active.cursorX > 2) { term.write('\\b \\b'); }
                    currentLine = currentLine.slice(0, -1);
                  }
                  term.write(cmd);
                  currentLine = cmd;
                }
              }
            } else if (action === 'down') {
              if (window.__historyIdx > 0) {
                window.__historyIdx--;
                var cmd2 = window.__cmdHistory[window.__cmdHistory.length - 1 - window.__historyIdx];
                while (currentLine.length > 0) {
                  if (term.buffer.active.cursorX > 2) { term.write('\\b \\b'); }
                  currentLine = currentLine.slice(0, -1);
                }
                term.write(cmd2);
                currentLine = cmd2;
              } else if (window.__historyIdx === 0) {
                window.__historyIdx = -1;
                while (currentLine.length > 0) {
                  if (term.buffer.active.cursorX > 2) { term.write('\\b \\b'); }
                  currentLine = currentLine.slice(0, -1);
                }
              }
            } else if (action === 'left') {
              term.write('\\x1b[D');
            } else if (action === 'right') {
              term.write('\\x1b[C');
            } else if (action === 'clear' || key === '\\x0c') {
              term.reset();
              term.prompt();
              currentLine = '';
            } else if (key === '\\x03') { // Ctrl+C
              term.write('^C\\r\\n');
              term.prompt();
              currentLine = '';
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'control', data: '\\x03' }));
            } else if (key === '\\t') { // Tab
              term.write('    ');
              currentLine += '    ';
            } else if (key !== null && key !== undefined) {
              term.write(key);
              currentLine += key;
            }
            term.focus();
          };
        </script>
      </body>
    </html>
  `;

  const handleTerminalControl = (key: string | null, action?: string) => {
    webViewRef.current?.injectJavaScript(`
      if (window.handleControlKey) {
        window.handleControlKey(${JSON.stringify(key)}, ${JSON.stringify(action || null)});
      }
      true;
    `);
  };

  return (
    <View className="flex-1 bg-base-100" style={{ backgroundColor: colors.base100 }}>
      <KeyboardAvoidingView 
        style={{ flex: 1,paddingBottom:8 }} 
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Terminal (Half Screen) */}
        <View style={{ flex: 0.55, backgroundColor: colors.base100 }}>
          <View style={{ flex: 1 }}>
            {!isReady && (
              <View className="absolute inset-0 items-center justify-center z-10" style={{ backgroundColor: colors.base100 }}>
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
              style={{ flex: 1, backgroundColor: colors.base100 }}
            />
          </View>

          {/* Terminal Control Toolbar */}
          {isReady && (
            <View 
              style={{ 
                height: 44, 
                backgroundColor: colorScheme === 'dark' ? '#1a1b26' : '#f1f5f9', 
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
                  { label: 'Ctrl+C', text: '\x03' },
                  { label: 'Ctrl+D', text: '\x04' },
                  { label: 'Ctrl+Z', text: '\x1a' },
                  { label: 'Ctrl+L', action: 'clear' },
                  { label: '⇥ Tab', text: '\t' },
                  { label: '↑', action: 'up' },
                  { label: '↓', action: 'down' },
                  { label: '←', action: 'left' },
                  { label: '→', action: 'right' },
                  { label: '~', text: '~' },
                  { label: '/', text: '/' },
                  { label: '-', text: '-' },
                  { label: '_', text: '_' },
                  { label: '|', text: '|' },
                  { label: '&', text: '&' },
                  { label: '$', text: '$' },
                ].map((item, idx) => (
                  <TouchableOpacity
                    key={idx}
                    onPress={() => handleTerminalControl(item.text || null, item.action)}
                    style={{
                      backgroundColor: colorScheme === 'dark' ? '#24283b' : '#ffffff',
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: 6,
                      borderWidth: 1,
                      borderColor: colorScheme === 'dark' ? '#414868' : '#cbd5e1',
                      elevation: 1,
                    }}
                  >
                    <Txt variant="xs" weight="bold" style={{ fontFamily: 'monospace', color: item.label.startsWith('Ctrl') ? colors.error : colors.primary, fontSize: 12 }}>
                      {item.label}
                    </Txt>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
