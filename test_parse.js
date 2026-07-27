function parseHljsHtml(html) {
  const tokens = [];
  let currentStr = "";
  let i = 0;
  const stack = []; 
  while (i < html.length) {
    if (html.startsWith('<span class="', i)) {
      if (currentStr) {
        tokens.push({ type: "span", className: stack[stack.length - 1], content: currentStr });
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
        tokens.push({ type: "span", className: stack[stack.length - 1], content: currentStr });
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
    tokens.push({ type: "span", className: stack[stack.length - 1], content: currentStr });
  }
  return tokens.filter(t => t.content.length > 0);
}

const html = '<span class="hljs-keyword">async</span> <span class="hljs-keyword">function</span>';
console.log(parseHljsHtml(html));

const html2 = 'throw new Error(`HTTP error! status: <span class="hljs-subst">${response.status}</span>`);';
console.log(parseHljsHtml(html2));
