import { useRef, useState } from "react";
import { ArrowUpRight, BookOpen, ChevronRight } from "lucide-react";
import { guideEventSchema, type GuideAnswer, type GuideReference } from "../lib/code-guide";

const suggestions = ["How does price-time priority work?", "What happens when I cancel an order?", "Are trades persisted before acknowledgement?"];

/** A focused question-and-answer panel, not a stored chat or conversation. */
export function CodeGuide({ file, onReference }: {
  file: { path: string; name: string };
  onReference: (reference: GuideReference) => void;
}) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<GuideAnswer | null>(null);
  const [asked, setAsked] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const active = useRef(false);

  async function ask(value: string) {
    const text = value.trim();
    if (!text || active.current) return;
    active.current = true;
    setBusy(true); setQuestion(text); setAsked(text); setAnswer(null); setError("");
    setStatus("Reading the project files…");
    let terminal = false;
    try {
      const response = await fetch("/api/code-guide", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: text, file: file.path }),
      });
      if (!response.ok || !response.body) throw new Error("The guide is unavailable. Your question is kept below; please try again later.");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      const consume = (line: string) => {
        if (!line.trim()) return;
        const event = guideEventSchema.parse(JSON.parse(line));
        if (event.type === "status") setStatus(event.message);
        if (event.type === "answer") { setAnswer(event.data); terminal = true; }
        if (event.type === "error") { setError(event.message); terminal = true; }
      };
      while (true) {
        const { done, value } = await reader.read();
        buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) consume(line);
        if (done) { consume(buffer); break; }
      }
      if (!terminal) throw new Error("The connection ended before an answer arrived. No automatic retry was started.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The guide could not answer. Please try again later.");
    } finally {
      active.current = false; setBusy(false); setStatus("");
    }
  }

  return <aside className="code-guide" aria-label="AI code guide">
    <header className="guide-header"><BookOpen size={17} /><h3>Code guide</h3><span>AI GATEWAY</span></header>
    <div className="guide-body">
      <p className="guide-intro">Understand the system, with the source to back it up.</p>
      <div className="guide-context">Starting from <strong title={file.path}>{file.name}</strong></div>
      {!asked && <div className="guide-suggestions"><p>ASK THE CODEBASE</p>{suggestions.map((text) => <button key={text} disabled={busy} onClick={() => void ask(text)}>{text}<ChevronRight size={13} /></button>)}</div>}
      {asked && <p className="guide-question">{asked}</p>}
      {busy && <p role="status" className="guide-progress">{status}</p>}
      {error && <p role="alert" className="guide-error">{error}</p>}
      {answer && <div className="guide-result">
        {!answer.supported && <span className="guide-limit">Not established by the files</span>}
        <div className="guide-answer" data-testid="guide-answer">{answer.answer.split(/(\[\d+\])/g).map((part, i) => {
          const number = /^\[(\d+)\]$/.exec(part);
          const ref = number ? answer.references[Number(number[1]) - 1] : undefined;
          return ref ? <button key={i} className="guide-inline-ref" aria-label={`Open reference ${number?.[1]}`} onClick={() => onReference(ref)}>{part}</button> : <span key={i}>{part}</span>;
        })}</div>
        {answer.references.length > 0 && <div className="guide-references"><h4>SOURCE REFERENCES</h4>{answer.references.map((ref, i) => <button key={`${ref.path}:${ref.start}:${i}`} onClick={() => onReference(ref)} title={ref.path}>
          <span className="guide-ref-title"><b>[{i + 1}]</b> {ref.path.split("/").at(-1)} <ArrowUpRight size={13} /></span>
          <span>Lines {ref.start}–{ref.end}</span><code>{ref.quote}</code>
        </button>)}</div>}
      </div>}
    </div>
    <form className="guide-form" onSubmit={(event) => { event.preventDefault(); void ask(question); }}>
      <label htmlFor="guide-question">Ask about the project</label>
      <textarea id="guide-question" value={question} maxLength={1200} rows={3} placeholder="Why use a ring buffer?" disabled={busy} onChange={(event) => setQuestion(event.target.value)} />
      <button className="button primary" type="submit" disabled={busy || !question.trim()}>{busy ? "Reading files…" : "Ask guide"}<ArrowUpRight size={14} /></button>
      <p>Answers use the reference files, not a running Java service. AI can misinterpret code; check the cited lines.</p>
    </form>
  </aside>;
}