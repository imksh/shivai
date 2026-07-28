const fetch = require('node-fetch');
async function test() {
  const repoId = "bartowski/SmolLM2-360M-Instruct-GGUF";
  const url = `https://huggingface.co/api/models/${repoId}/tree/main`;
  const res = await fetch(url);
  const json = await res.json();
  const ggufs = json.filter(f => f.path.endsWith('.gguf'));
  console.log("Total GGUFS:", ggufs.length);
  const preferred = ggufs.find((f) => f.path.toLowerCase().includes('q4_k_m')) 
                 || ggufs.find((f) => f.path.toLowerCase().includes('q4_0')) 
                 || ggufs[0];
  console.log("Preferred:", preferred.path);
}
test();
