// A tiny OpenAI-compatible chat server standing in for Gemini in E2E (LLM_BASE_URL points here).
// Feedback: echoes the score from the prompt in valid Hindi. Stories: builds a valid story of the
// requested length from the target words. Usage: node e2e/fake-llm.mjs <port>
import { createServer } from "node:http";

const port = Number(process.argv[2] ?? 8199);
const FILLER = ["घर", "में", "सब", "खुश", "हैं", "और", "आज", "धूप", "है"];

function reply(prompt) {
  const cwpm = /CWPM\) today: (\d+)/.exec(prompt);
  if (cwpm) return `शाबाश! आज बच्चे ने ${cwpm[1]} शब्द प्रति मिनट सही पढ़े। कल फिर पढ़ेंगे।`;
  const aim = Number(/aim for (\d+)/.exec(prompt)?.[1] ?? 20);
  const targets = (/at least once: (.+)\n/.exec(prompt)?.[1] ?? "").split(",").map((w) => w.trim()).filter(Boolean);
  const words = [...targets];
  for (let i = 0; words.length < aim; i++) words.push(FILLER[i % FILLER.length]);
  const sentences = [];
  for (let i = 0; i < words.length; i += 6) sentences.push(words.slice(i, i + 6).join(" ") + "।");
  return sentences.join(" ");
}

createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (req.url?.endsWith("/chat/completions")) {
      const msgs = JSON.parse(body || "{}").messages ?? [];
      const content = reply(msgs[msgs.length - 1]?.content ?? "");
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content } }] }));
      return;
    }
    res.writeHead(200);
    res.end("ok");
  });
}).listen(port, "127.0.0.1", () => console.log(`fake LLM on ${port}`));
