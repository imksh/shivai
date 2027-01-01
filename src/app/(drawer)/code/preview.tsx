import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, ActivityIndicator } from "react-native";
import { WebView } from "react-native-webview";
import { useColorScheme } from "nativewind";
import { Colors } from "../../../constants/Colors";
import { useCodeStore } from "../../../store/useCodeStore";
import { useFocusEffect } from "expo-router";

export default function PreviewScreen() {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];

  const webViewRef = useRef<WebView>(null);

  const { files, activeFileId, addTerminalLog, refreshPreviewTrigger } =
    useCodeStore();
  const activeFile = files.find((f) => f.id === activeFileId);
  const [isReady, setIsReady] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const isReadyRef = useRef(false);

  // Only mount the WebView when the tab is focused (prevents crash on cold switch)
  useFocusEffect(
    useCallback(() => {
      setIsMounted(true);
      return () => {
        // Keep mounted so re-focus is instant; reset ready state
        isReadyRef.current = false;
      };
    }, [])
  );

  const injectCode = (ready?: boolean) => {
    const canInject = ready ?? isReadyRef.current;
    if (!canInject || !activeFile) return;

    const isHtml = activeFile.name.endsWith(".html");
    const type = isHtml ? "renderHtml" : "renderReact";

    addTerminalLog(
      `\x1b[1;32m[Preview]\x1b[0m Rendering ${activeFile.name}...`
    );

    webViewRef.current?.injectJavaScript(`
      if (window.handleMessage) {
        window.handleMessage(JSON.stringify({ 
          type: '${type}', 
          code: ${JSON.stringify(activeFile.content)}
        }));
      }
      true;
    `);
  };

  useEffect(() => {
    injectCode();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFile?.content, activeFile?.name, refreshPreviewTrigger]);

  const handleMessage = (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === "ready") {
        isReadyRef.current = true;
        setIsReady(true);
        injectCode(true);
      } else if (data.type === "error") {
        addTerminalLog(`\x1b[1;31m[Preview Error]\x1b[0m ${data.message}`);
      } else if (data.type === "log") {
        addTerminalLog(`\x1b[1;34m[Console]\x1b[0m ${data.message}`);
      }
    } catch {}
  };

  // Build HTML once; the WebView handles re-rendering via injectJavaScript
  const htmlContent = `<!DOCTYPE html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <script src="https://unpkg.com/react@18/umd/react.production.min.js" crossorigin></script>
    <script src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js" crossorigin></script>
    <script src="https://unpkg.com/@babel/standalone@7.26.3/babel.min.js"></script>
    <script src="https://cdn.tailwindcss.com"></script>
    <style>
      body, html { margin: 0; padding: 0; width: 100%; height: 100%; background: #ffffff; color: #000; font-family: sans-serif; }
      #root { width: 100%; height: 100%; overflow: auto; padding: 16px; box-sizing: border-box; }
      .error-overlay { color: #d32f2f; background: #ffebee; padding: 16px; font-family: monospace; white-space: pre-wrap; border-radius: 8px; border: 1px solid #ef9a9a; margin: 16px; }
    </style>
  </head>
  <body>
    <div id="root">
      <div style="display:flex;align-items:center;justify-content:center;height:100%;color:#888;">
        Waiting for code...
      </div>
    </div>
    <script>
      // Safe bridge wrapper — never call postMessage before bridge is ready
      function rnPost(data) {
        try {
          if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
            window.ReactNativeWebView.postMessage(
              typeof data === 'string' ? data : JSON.stringify(data)
            );
          }
        } catch(e) {}
      }

      // Forward console to terminal
      var _log = console.log;
      console.log = function() { rnPost({ type: 'log', message: Array.from(arguments).join(' ') }); _log.apply(console, arguments); };
      var _err = console.error;
      console.error = function() { rnPost({ type: 'error', message: Array.from(arguments).join(' ') }); _err.apply(console, arguments); };

      window.onerror = function(msg) {
        var el = document.getElementById('root');
        if (el) el.innerHTML = '<div class="error-overlay"><b>Runtime Error</b>\\n\\n' + msg + '</div>';
        rnPost({ type: 'error', message: String(msg) });
        return false;
      };

      window.handleMessage = function(dataStr) {
        try {
          var msg = JSON.parse(dataStr);
          var rootEl = document.getElementById('root');

          if (msg.type === 'renderHtml') {
            rootEl.innerHTML = msg.code;
          } else if (msg.type === 'renderReact') {
            try {
              var code = msg.code;
              // Replace ES module imports with globals
              code = code.replace(/import\\s+\\*\\s+as\\s+React\\s+from\\s+['"]react['"];?/g, '');
              code = code.replace(/import\\s+React[^;]*from\\s+['"]react['"];?/g, '');
              code = code.replace(/import\\s+\\{([^}]*)\\}\\s+from\\s+['"]react['"];?/g, 'var {$1} = React;');
              code = code.replace(/import\\s+[^;]+from\\s+['"][^'"]+['"];?/g, '// (import removed)');

              // Convert export default to App
              if (/export\\s+default/.test(code)) {
                code = code.replace(/export\\s+default\\s+function\\s+(\\w+)?/, 'function App');
                code = code.replace(/export\\s+default\\s+class\\s+(\\w+)?/, 'class App');
                code = code.replace(/export\\s+default\\s+/, 'var App = ');
                code += '\\nvar __root = ReactDOM.createRoot(document.getElementById("root"));\\n__root.render(React.createElement(App));';
              }

              var transformed = Babel.transform(code, {
                presets: ['env', ['react', { runtime: 'classic' }]]
              }).code;

              if (window.__rnPreviewRoot) {
                try { window.__rnPreviewRoot.unmount(); } catch(e) {}
              }
              rootEl.innerHTML = '<div id="react-mount"></div>';

              var s = document.createElement('script');
              s.text = transformed;
              document.body.appendChild(s);

            } catch(err) {
              rootEl.innerHTML = '<div class="error-overlay"><b>Build Error</b>\\n\\n' + err.message + '</div>';
              rnPost({ type: 'error', message: err.message });
            }
          }
        } catch(e) {}
      };

      // Patch createRoot to track for unmount
      var _cr = ReactDOM.createRoot;
      ReactDOM.createRoot = function(el) {
        var r = _cr(el);
        window.__rnPreviewRoot = r;
        return r;
      };

      // Defer ready signal — gives bridge time to initialize on Android
      setTimeout(function() { rnPost({ type: 'ready' }); }, 300);
    </script>
  </body>
</html>`;

  return (
    <View className="flex-1 bg-base-100">
      <View className="flex-1 bg-white">
        {!isReady && (
          <View
            className="absolute inset-0 items-center justify-center z-10"
            style={{ backgroundColor: colors.base100 }}
          >
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        )}
        {isMounted && (
          <WebView
            ref={webViewRef}
            source={{ html: htmlContent, baseUrl: "https://localhost" }}
            originWhitelist={["*"]}
            onMessage={handleMessage}
            bounces={false}
            javaScriptEnabled={true}
            domStorageEnabled={true}
            scalesPageToFit={false}
            mixedContentMode="always"
            cacheEnabled={true}
            onContentProcessDidTerminate={() => {
              // Auto-recover if WebView process dies (iOS)
              isReadyRef.current = false;
              setIsReady(false);
              webViewRef.current?.reload();
            }}
            onRenderProcessGone={() => {
              // Auto-recover if render process dies (Android)
              isReadyRef.current = false;
              setIsReady(false);
              webViewRef.current?.reload();
            }}
            style={{ flex: 1, backgroundColor: "#ffffff" }}
          />
        )}
      </View>
    </View>
  );
}
