export interface BuildCseHtmlParams {
  cseId: string;
  initialQuery: string;
  isDark: boolean;
  bgColor: string;
  cardBgColor: string;
  textColor: string;
  secondaryColor: string;
  borderColor: string;
  accentColor: string;
}

/**
 * Builds a self-contained themed HTML shell around Google Programmable Search Engine
 * (`searchresults-only`) so results match the app palette and intercept link clicks
 * back into the React Native in-app reader.
 */
export function buildGoogleCseHtml({
  cseId,
  initialQuery,
  isDark,
  bgColor,
  cardBgColor,
  textColor,
  secondaryColor,
  borderColor,
  accentColor,
}: BuildCseHtmlParams): string {
  const safeCseId = JSON.stringify(cseId);
  const safeInitialQuery = JSON.stringify(initialQuery || "");
  const linkColor = isDark ? "#93c5fd" : "#1d4ed8";
  const visitedColor = isDark ? "#c4b5fd" : "#6d28d9";
  const urlColor = isDark ? "#34d399" : "#047857";
  const surfaceColor = isDark ? cardBgColor : "#ffffff";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta
    name="viewport"
    content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"
  />
  <style>
    * {
      box-sizing: border-box;
      -webkit-tap-highlight-color: transparent;
    }
    html, body {
      margin: 0;
      padding: 0;
      background-color: ${bgColor};
      color: ${textColor};
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      overflow-x: hidden;
      -webkit-font-smoothing: antialiased;
    }
    #shivai-gcse-wrapper {
      padding: 8px 14px 32px;
      min-height: 100vh;
      width: 100%;
    }

    /* Strip Google CSE overlay modal box, backdrop, shadows, and close X */
    .gsc-modal-background-image,
    .gsc-results-close-btn {
      display: none !important;
    }
    .gsc-results-wrapper-overlay,
    .gsc-results-wrapper-overlay.gsc-results-wrapper-visible,
    .gsc-results-wrapper-nooverlay,
    .gsc-results-wrapper-visible,
    .gsc-control-cse,
    .gsc-control-wrapper-cse,
    .gsc-wrapper,
    .gsc-results {
      position: static !important;
      top: auto !important;
      left: auto !important;
      right: auto !important;
      bottom: auto !important;
      width: 100% !important;
      max-width: 100% !important;
      min-width: 0 !important;
      height: auto !important;
      max-height: none !important;
      margin: 0 !important;
      padding: 0 !important;
      border: 0 !important;
      box-shadow: none !important;
      background: transparent !important;
      overflow: visible !important;
      z-index: auto !important;
      font-family: inherit !important;
      color: ${textColor} !important;
    }

    /* Tabs (Web | Image) styled as clean pills */
    .gsc-tabsArea {
      border-bottom: 1px solid ${borderColor} !important;
      margin: 0 0 10px !important;
      padding: 2px 0 10px !important;
      display: flex !important;
      align-items: center !important;
      gap: 8px !important;
      height: auto !important;
    }
    .gsc-tabsArea > div {
      display: inline-flex !important;
      align-items: center !important;
    }
    .gsc-tabHeader {
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      padding: 6px 14px !important;
      margin: 0 !important;
      border-radius: 999px !important;
      font-size: 12px !important;
      font-weight: 600 !important;
      line-height: 1.2 !important;
      border: 1px solid ${borderColor} !important;
      background-color: ${cardBgColor} !important;
      color: ${secondaryColor} !important;
      height: auto !important;
    }
    .gsc-tabHeader.gsc-tabhActive {
      background-color: ${accentColor} !important;
      border-color: ${accentColor} !important;
      color: #ffffff !important;
    }
    .gsc-tabHeader.gsc-tabhInactive {
      background-color: ${cardBgColor} !important;
      border-color: ${borderColor} !important;
      color: ${secondaryColor} !important;
    }

    /* Result meta row */
    .gsc-above-wrapper-area {
      border-bottom: 0 !important;
      padding: 0 2px 8px !important;
      margin: 0 !important;
    }
    .gsc-above-wrapper-area-container {
      width: 100% !important;
    }
    .gsc-result-info,
    .gsc-orderby-label,
    .gsc-selected-option-container {
      color: ${secondaryColor} !important;
      font-size: 11px !important;
      padding: 0 !important;
      margin: 0 !important;
    }
    .gsc-selected-option-container,
    .gsc-option-menu {
      background-color: ${surfaceColor} !important;
      border-color: ${borderColor} !important;
      color: ${textColor} !important;
      border-radius: 8px !important;
    }

    /* Individual search result card */
    .gsc-webResult.gsc-result,
    .gsc-results .gsc-imageResult {
      background-color: ${surfaceColor} !important;
      border: 1px solid ${borderColor} !important;
      border-radius: 14px !important;
      padding: 12px 13px !important;
      margin: 0 0 10px 0 !important;
      box-shadow: none !important;
    }
    .gs-webResult .gs-title,
    .gs-webResult .gs-title *,
    .gs-webResult a.gs-title:link,
    .gs-webResult a.gs-title:link * {
      color: ${linkColor} !important;
      font-size: 15px !important;
      font-weight: 600 !important;
      line-height: 1.35 !important;
      text-decoration: none !important;
      height: auto !important;
      white-space: normal !important;
      overflow-wrap: anywhere !important;
      word-break: break-word !important;
    }
    .gs-webResult a.gs-title:visited,
    .gs-webResult a.gs-title:visited * {
      color: ${visitedColor} !important;
    }
    .gsc-url-top,
    .gsc-thumbnail-inside {
      padding: 0 !important;
      margin: 2px 0 4px !important;
    }
    .gs-webResult .gs-visibleUrl,
    .gs-webResult .gs-visibleUrl *,
    .gs-visibleUrl-breadcrumb {
      color: ${urlColor} !important;
      font-size: 11.5px !important;
      line-height: 1.35 !important;
      overflow-wrap: anywhere !important;
      word-break: break-word !important;
    }

    /* Keep snippet full-width and thumbnails compact without squishing text */
    .gsc-table-result {
      display: flex !important;
      flex-direction: column !important;
      gap: 8px !important;
      width: 100% !important;
      padding: 0 !important;
      margin: 0 !important;
    }
    .gsc-table-cell-thumbnail,
    .gsc-table-cell-snippet-close {
      display: block !important;
      width: 100% !important;
      padding: 0 !important;
    }
    .gs-web-image-box,
    .gs-promotion-image-box {
      float: none !important;
      width: auto !important;
      height: auto !important;
      margin: 2px 0 0 !important;
      padding: 0 !important;
      text-align: left !important;
    }
    .gs-web-image-box img.gs-image,
    .gs-promotion-image-box img.gs-promotion-image,
    .gs-image-box .gs-image {
      max-width: 140px !important;
      max-height: 76px !important;
      width: auto !important;
      height: auto !important;
      object-fit: cover !important;
      border-radius: 8px !important;
      border: 1px solid ${borderColor} !important;
    }
    .gs-webResult .gs-snippet,
    .gs-webResult .gs-snippet *,
    .gs-fileFormatType {
      color: ${secondaryColor} !important;
      font-size: 13px !important;
      line-height: 1.48 !important;
      overflow-wrap: anywhere !important;
      word-break: break-word !important;
    }
    .gs-webResult .gs-snippet b,
    .gs-webResult .gs-title b {
      color: ${textColor} !important;
      font-weight: 600 !important;
    }

    /* Pagination */
    .gsc-cursor-box {
      margin: 14px 0 6px !important;
      text-align: center !important;
    }
    .gsc-cursor {
      display: inline-flex !important;
      flex-wrap: wrap !important;
      justify-content: center !important;
      gap: 6px !important;
    }
    .gsc-cursor-page {
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      min-width: 32px !important;
      height: 32px !important;
      padding: 0 8px !important;
      margin: 0 !important;
      border-radius: 10px !important;
      border: 1px solid ${borderColor} !important;
      background-color: ${surfaceColor} !important;
      color: ${textColor} !important;
      font-size: 12px !important;
      font-weight: 600 !important;
      text-decoration: none !important;
    }
    .gsc-cursor-current-page {
      background-color: ${accentColor} !important;
      border-color: ${accentColor} !important;
      color: #ffffff !important;
    }
    .gs-no-results-result .gs-snippet,
    .gs-error-result .gs-snippet {
      background-color: ${cardBgColor} !important;
      border: 1px solid ${borderColor} !important;
      border-radius: 12px !important;
      color: ${textColor} !important;
      padding: 12px !important;
    }
    .gsc-adBlock, .gsc-adBlockVertical {
      border-radius: 12px !important;
      overflow: hidden !important;
      margin-bottom: 10px !important;
    }
    .gcsc-find-more-on-google-root {
      padding: 8px 0 !important;
    }
    .gcsc-find-more-on-google {
      color: ${linkColor} !important;
      font-size: 12px !important;
    }
  </style>
</head>
<body>
  <div id="shivai-gcse-wrapper">
    <div id="shivai-gcse-results"></div>
  </div>
  <script>
    (function () {
      var cseId = ${safeCseId};
      var pendingQuery = ${safeInitialQuery};
      var elementName = "shivai-mobile-search";

      function post(payload) {
        try {
          if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
            window.ReactNativeWebView.postMessage(JSON.stringify(payload));
          }
        } catch (e) {}
      }

      function executeQuery(q) {
        var clean = (q || "").trim();
        pendingQuery = clean;
        if (!clean) return;
        try {
          var el = window.google &&
            window.google.search &&
            window.google.search.cse &&
            window.google.search.cse.element &&
            window.google.search.cse.element.getElement(elementName);
          if (el && typeof el.execute === "function") {
            el.execute(clean);
            post({ type: "queryExecuted", query: clean });
          }
        } catch (e) {
          post({ type: "cseError", reason: String(e) });
        }
      }

      window.__shivaiRunCseQuery = executeQuery;

      window.__gcse = {
        parsetags: "explicit",
        callback: function () {
          try {
            var container = document.getElementById("shivai-gcse-results");
            if (!container || !window.google || !window.google.search || !window.google.search.cse) {
              post({ type: "cseError", reason: "CSE element API unavailable" });
              return;
            }
            window.google.search.cse.element.render({
              div: "shivai-gcse-results",
              tag: "searchresults-only",
              gname: elementName,
              attributes: {
                linkTarget: "_self"
              }
            });
            post({ type: "cseReady" });
            if (pendingQuery) {
              executeQuery(pendingQuery);
            }
          } catch (err) {
            post({ type: "cseError", reason: String(err) });
          }
        }
      };

      document.addEventListener(
        "click",
        function (ev) {
          var target = ev.target;
          var anchor = target && target.closest ? target.closest("a") : null;
          if (!anchor) return;
          var orig = anchor.getAttribute("data-ctorig") || anchor.getAttribute("href") || "";
          if (!orig || orig.charAt(0) === "#") return;
          ev.preventDefault();
          ev.stopPropagation();
          post({ type: "openUrl", url: orig });
        },
        true
      );

      var script = document.createElement("script");
      script.async = true;
      script.src = "https://cse.google.com/cse.js?cx=" + encodeURIComponent(cseId);
      script.onerror = function () {
        post({ type: "cseError", reason: "Failed to load Google CSE script" });
      };
      document.head.appendChild(script);
    })();
  </script>
</body>
</html>`;
}
