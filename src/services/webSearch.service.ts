import axios from 'axios';

class WebSearchService {
  async search(query: string): Promise<string> {
    try {
      // 1. Try DuckDuckGo HTML Search
      const ddgResult = await this.searchDuckDuckGo(query);
      if (ddgResult) {
        return ddgResult;
      }
    } catch {
      console.log('DuckDuckGo search failed, falling back to Wikipedia');
    }

    // 2. Fallback to Wikipedia
    return await this.searchWikipedia(query);
  }

  private async searchDuckDuckGo(query: string): Promise<string> {
    const data = `q=${encodeURIComponent(query)}`;
    const response = await axios.post(
      'https://html.duckduckgo.com/html/',
      data,
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        },
        timeout: 5000
      }
    );
    
    const html = response.data as unknown as string;
    
    if (html.includes('anomaly.js') || html.includes('captcha')) {
      return "";
    }
    
    const snippetRegex = /<a class="result__snippet[^>]*>(.*?)<\/a>/gs;
    let snippets: string[] = [];
    let match;
    
    while ((match = snippetRegex.exec(html)) !== null && snippets.length < 3) {
      let text = match[1].replace(/<[^>]+>/g, '').trim();
      text = text.replace(/&quot;/g, '"')
                 .replace(/&#39;/g, "'")
                 .replace(/&lt;/g, '<')
                 .replace(/&gt;/g, '>')
                 .replace(/&amp;/g, '&');
      snippets.push(text);
    }
    
    if (snippets.length > 0) {
       return snippets.map((s, i) => `[${i + 1}] ${s}`).join('\n\n');
    }
    return "";
  }

  private async searchWikipedia(query: string): Promise<string> {
    try {
      const response = await axios.get(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&utf8=&format=json`,
        {
          headers: {
            'User-Agent': 'ShivAi Local Assistant / 1.0',
          },
          timeout: 5000
        }
      );

      const searchResults = (response.data as any)?.query?.search || [];
      
      if (searchResults.length === 0) {
        return "";
      }

      const snippets = searchResults
        .slice(0, 3)
        .map((s: any) => s.snippet.replace(/<[^>]+>/g, '').trim());

      return snippets.map((s: string, i: number) => `[${i + 1}] (Wikipedia) ${s}`).join('\n\n');
    } catch (error) {
      console.error('Wikipedia search error:', error);
      return "";
    }
  }
}

export const webSearchService = new WebSearchService();
