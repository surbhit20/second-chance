import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  ArrowRight,
  Plus,
  X,
  Leaf,
  Heart,
  BookOpen,
  ChevronRight,
  RefreshCw,
  ShieldCheck,
  Fingerprint,
} from "lucide-react";
import { dogs, assessment } from "./fixtures";
import { request, validateAssessment, API_URL } from "./api";
import "./styles.css";

function App() {
  const [selected, setSelected] = useState("sora"),
    [memory, setMemory] = useState(true),
    [mode, setMode] = useState("preview"),
    [health, setHealth] = useState("checking"),
    [memoryCount, setMemoryCount] = useState(null),
    [results, setResults] = useState(null),
    [busy, setBusy] = useState(false),
    [savingSince, setSavingSince] = useState(null),
    [elapsedSeconds, setElapsedSeconds] = useState(0),
    [error, setError] = useState(""),
    [modal, setModal] = useState(null),
    [notice, setNotice] = useState(""),
    [liveDogs, setLiveDogs] = useState([]);
  useEffect(() => {
    if (savingSince === null) return;
    const update = () =>
      setElapsedSeconds(Math.floor((Date.now() - savingSince) / 1000));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [savingSince]);
  const portrait = dogs.find((d) => d.id === selected);
  const liveDog = liveDogs.find((d) => d.id === selected);
  const dog =
    mode === "preview"
      ? portrait
      : {
          ...portrait,
          name: liveDog?.name || portrait.name,
          history:
            liveDog?.story ||
            "Live case history unavailable. Load the dog from the backend before assessing.",
          context: liveDog?.observations || "No live observations loaded.",
        };
  const canAssess = !busy && (mode === "preview" || Boolean(liveDog));
  useEffect(() => {
    if (!modal) return;
    const previous = document.activeElement;
    function onKey(e) {
      if (e.key === "Escape" && savingSince === null) setModal(null);
      if (e.key === "Tab") {
        const items = [
          ...document.querySelectorAll(
            ".modal button,.modal select,.modal textarea",
          ),
        ].filter((x) => !x.disabled);
        const first = items[0],
          last = items.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [modal, savingSince]);
  const [form, setForm] = useState({
    dog_id: "leo",
    correction_text: "",
  });
  async function checkHealth() {
    setHealth("checking");
    try {
      const data = await request("/health");
      if (data.status !== "ok") throw new Error("Backend health is not ok");
      setMemoryCount(
        Number.isInteger(data.memory_count) ? data.memory_count : null,
      );
      setHealth("connected");
    } catch {
      setMemoryCount(null);
      setHealth("offline");
    }
  }
  useEffect(() => {
    checkHealth();
    const timer = setInterval(checkHealth, 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    setResults(null);
    setError("");
    setNotice("");
  }, [selected, mode, memory]);
  async function changeMode(value) {
    setMode(value);
    setLiveDogs([]);
    if (value === "live") {
      try {
        const data = await request("/dogs");
        const list = data;
        if (
          !Array.isArray(list) ||
          !list.every((d) =>
            ["id", "name", "story", "observations"].every(
              (key) => typeof d[key] === "string",
            ),
          )
        )
          throw new Error("Unexpected /dogs response");
        setLiveDogs(list);
      } catch (e) {
        setError(
          `Unable to load live dogs: ${e.message}. Live assessments are disabled until dog profiles load.`,
        );
      }
    }
  }
  async function run() {
    setBusy(true);
    setError("");
    setResults(null);
    try {
      if (mode === "preview") {
        await new Promise((r) => setTimeout(r, 650));
        setResults({
          without_memory: assessment(selected, false),
          with_memory: assessment(selected, true),
        });
      } else {
        // The local graph database needs these calls to run sequentially.
        const withoutMemory = validateAssessment(
          await request("/assess", { dog_id: selected, use_memory: false }),
        );
        setResults({ without_memory: withoutMemory });
        const withMemory = validateAssessment(
          await request("/assess", { dog_id: selected, use_memory: true }),
        );
        setResults({ without_memory: withoutMemory, with_memory: withMemory });
      }
    } catch (e) {
      setError(`${e.message}. No preview result was substituted.`);
    } finally {
      setBusy(false);
    }
  }
  async function runSingle() {
    setBusy(true);
    setError("");
    setResults(null);
    try {
      const data =
        mode === "preview"
          ? assessment(selected, memory)
          : validateAssessment(
              await request("/assess", {
                dog_id: selected,
                use_memory: memory,
              }),
            );
      setResults(memory ? { with_memory: data } : { without_memory: data });
    } catch (e) {
      setError(`${e.message}. No preview result was substituted.`);
    } finally {
      setBusy(false);
    }
  }
  async function submitCorrection(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    if (mode === "live") {
      setElapsedSeconds(0);
      setSavingSince(Date.now());
    }
    try {
      let savedLesson = "";
      if (mode === "live") {
        const response = await request("/corrections", {
          dog_id: form.dog_id,
          correction: form.correction_text,
        });
        if (response?.saved !== true)
          throw new Error(
            "The API did not confirm saved: true. Your correction is still in this form.",
          );
        savedLesson =
          typeof response.lesson === "string" ? response.lesson : "";
      }
      setNotice(
        mode === "preview"
          ? "Preview correction recorded for this demonstration only. It was not sent or persisted; fixture evidence is unchanged."
          : `Saved to memory.${savedLesson ? ` Lesson: ${savedLesson}` : ""} Run a new assessment to inspect its effect.`,
      );
      setModal(null);
      setForm({
        ...form,
        correction_text: "",
      });
    } catch (e) {
      setError(`Save not confirmed: ${e.message}`);
    } finally {
      setSavingSince(null);
      setBusy(false);
    }
  }
  function recall() {
    setModal("why");
  }
  const evidence = results?.with_memory?.recalled_cases || [];
  return (
    <div className="app-shell">
      <header className="masthead">
        <a className="brand" href="#">
          <span className="brand-mark">
            <Heart size={22} />
            <span>Ⅱ</span>
          </span>
          <span>
            SECOND CHANCE<small>EVERY STORY DESERVES TO BE REMEMBERED.</small>
          </span>
        </a>
        <div className="header-right">
          <span className="edition">
            THE SHELTER MEMORY PROJECT <span> / </span> VOL. 01
          </span>
          <button
            className={`connection ${health}`}
            onClick={checkHealth}
            title={`Check ${API_URL}/health`}
          >
            <span />
            {health === "connected"
              ? `Backend connected${memoryCount === null ? "" : ` · ${memoryCount} memories`}`
              : health === "checking"
                ? "Connecting…"
                : "Backend offline"}
            <RefreshCw size={12} />
          </button>
        </div>
      </header>
      <main>
        <section className="intro">
          <div>
            <div className="eyebrow">
              <span className="little-line" /> A LITTLE CONTEXT CAN CHANGE
              EVERYTHING
            </div>
            <h1>
              A fresh start. <br className="mobile-break" />{" "}
              <em>Not a blank slate.</em>
            </h1>
            <p>
              They can’t tell us their whole story. We can make sure it isn’t
              forgotten.
            </p>
          </div>
          <div className="intro-note">
            <Leaf size={24} />
            <p>
              Better memory.
              <br />
              More thoughtful care.
            </p>
          </div>
        </section>
        <div className="workspace-heading">
          <span>
            <span className="dot" /> THE CASEBOOK{" "}
            <small>04 ANIMALS · ONE SHARED MEMORY</small>
          </span>
          <label className="mode-picker">
            DATA SOURCE
            <select
              disabled={busy}
              aria-label="Data source"
              value={mode}
              onChange={(e) => changeMode(e.target.value)}
            >
              <option value="preview">Preview fixtures</option>
              <option value="live">Live API</option>
            </select>
          </label>
        </div>
        <section className="workspace">
          <aside className="casebook">
            <div className="casebook-label">
              EVERY ANIMAL, A WHOLE STORY <span>↓</span>
            </div>
            {dogs.map((d) => (
              <button
                key={d.id}
                className={`dog-card ${d.id === selected ? "selected" : ""}`}
                disabled={busy}
                onClick={() => setSelected(d.id)}
                aria-pressed={d.id === selected}
              >
                <img
                  src={`/dogs/${d.id}.jpg`}
                  alt={`${d.name}, fictional shelter dog portrait`}
                />
                <span className="dog-card-info">
                  <small>CASE / {d.case}</small>
                  <strong>{d.name}</strong>
                  <span>
                    {mode === "live"
                      ? liveDogs.some((item) => item.id === d.id)
                        ? "Backend case"
                        : "Not loaded"
                      : d.id === "sora"
                        ? "New intake"
                        : d.id === "leo"
                          ? "Human correction"
                          : d.id === "tofu"
                            ? "Previous return"
                            : "Placement review"}
                  </span>
                </span>
                <span className="dog-card-arrow">
                  {d.id === selected ? (
                    <ArrowUpRight size={19} />
                  ) : (
                    <ChevronRight size={16} />
                  )}
                </span>
              </button>
            ))}
            <div className="casebook-footer">
              <BookOpen size={16} />
              <p>
                Different stories.
                <br />
                <strong>Lessons that stay.</strong>
              </p>
            </div>
          </aside>
          <div className="case-detail" key={selected}>
            <div className="portrait">
              <img
                src={`/dogs/${dog.id}.jpg`}
                alt={`${dog.name}'s expressive portrait`}
              />
              <div className="portrait-top">
                <span>CASE FILE / {dog.case}</span>
                <Heart size={20} />
              </div>
              <div className="portrait-caption">
                <span>{dog.tag}</span>
                <h2>
                  {dog.name}
                  <span>↗</span>
                </h2>
                <p>
                  {mode === "preview" ? (
                    <>
                      {dog.age} <span>·</span> {dog.type}
                    </>
                  ) : (
                    "Illustrative portrait"
                  )}
                </p>
              </div>
              <span className="portrait-credit">
                ILLUSTRATIVE PORTRAIT · FICTIONAL CASE
              </span>
            </div>
            <div className="case-context">
              <div className="context-label">
                01 / WHAT WE KNOW{" "}
                <span>
                  {mode === "preview"
                    ? "PREVIEW PROFILE"
                    : liveDog
                      ? "BACKEND CASE"
                      : "LIVE CASE UNAVAILABLE"}
                </span>
              </div>
              <h3>{dog.breed}</h3>
              <p>{dog.history}</p>
              <div className="placement">
                <span>
                  {mode === "preview" ? "PLACEMENT CONTEXT" : "OBSERVATIONS"}
                </span>
                <p>{dog.context}</p>
              </div>
              <button
                className="text-button"
                disabled={!canAssess}
                onClick={() => {
                  setForm({ ...form, dog_id: selected });
                  setModal("correction");
                }}
              >
                <Plus size={15} /> Add a human correction{" "}
                <ArrowUpRight size={14} />
              </button>
            </div>
          </div>
          <section className="assessment">
            <div className="assessment-top">
              <div className="eyebrow">02 / A MORE INFORMED NEXT CHAPTER</div>
              <span className="small-leaf">
                <Leaf size={17} />
              </span>
            </div>
            <h2>
              One animal.
              <br />
              <em>Two possible futures.</em>
            </h2>
            <p className="assessment-intro">
              See what changes when an assessment carries the lessons of the
              animals who came before.
            </p>
            <div className="memory-control">
              <div>
                <Fingerprint size={19} />
                <span>
                  Persistent memory
                  <small>
                    {memory
                      ? "Past lessons, present care."
                      : "A fresh assessment, without recall."}
                  </small>
                </span>
              </div>
              <button
                disabled={busy}
                role="switch"
                aria-checked={memory}
                aria-label="Persistent memory"
                className={`toggle ${memory ? "on" : ""}`}
                onClick={() => setMemory(!memory)}
              >
                <span />
              </button>
              <b>{memory ? "ON" : "OFF"}</b>
            </div>
            <button
              className="primary-button"
              onClick={run}
              disabled={!canAssess}
            >
              {busy ? (
                <>
                  <RefreshCw size={16} className="spin" /> Assessing…
                </>
              ) : (
                <>
                  Run assessment <ArrowRight size={18} />
                </>
              )}
            </button>
            <div className="run-caption">
              {mode === "preview"
                ? "PREVIEW COMPARISON · NO LIVE MEMORY RETRIEVAL"
                : "LIVE COMPARISON · REQUESTS BOTH MEMORY CONDITIONS"}
            </div>
            <button
              className="single-button"
              disabled={!canAssess}
              onClick={runSingle}
            >
              Run {memory ? "memory ON" : "memory OFF"} only{" "}
              <ArrowUpRight size={12} />
            </button>
            {error && (
              <div role="alert" className="error">
                {error}
              </div>
            )}
            {notice && (
              <div role="status" className="notice">
                {notice}
              </div>
            )}
            <div className="comparison">
              {[false, true].map((on) => {
                const result = on
                  ? results?.with_memory
                  : results?.without_memory;
                return (
                  <article
                    className={`future ${on ? "remembered" : ""}`}
                    key={String(on)}
                  >
                    <div className="future-heading">
                      <span className="future-number">{on ? "B" : "A"}</span>
                      <span>{on ? "WITH MEMORY" : "WITHOUT MEMORY"}</span>
                      {on && <Leaf size={13} />}
                    </div>
                    {result ? (
                      <>
                        <span className="result-label">
                          {mode === "preview"
                            ? "ILLUSTRATIVE FIXTURE"
                            : "LIVE API RESULT"}
                        </span>
                        <h3>{result.summary}</h3>
                        <ul>
                          {result.risks.map((x, i) => (
                            <li key={i}>{x}</li>
                          ))}
                        </ul>
                        <h4>POSSIBLE CAUSES · NOT DIAGNOSES</h4>
                        {result.possible_causes.map((x, i) => (
                          <p key={i}>{x}</p>
                        ))}
                        <h4>RECOMMENDED ACTIONS</h4>
                        {result.next_steps.map((x, i) => (
                          <p key={i}>{x}</p>
                        ))}
                        <div className="result-meta">
                          {mode === "preview"
                            ? "Illustrative fixture; no memory retrieval performed."
                            : `${result.recalled_cases.length} recalled cases returned by backend. Source identifiers are not provided by this API.`}
                        </div>
                      </>
                    ) : (
                      <>
                        <h3>
                          {on ? "A lesson remembered." : "A first impression."}
                        </h3>
                        <p>
                          {on
                            ? "Relevant history. Human corrections. A more considered next step."
                            : "Current observations, without the context of past cases."}
                        </p>
                        <span className="awaiting">
                          {busy
                            ? "ASSESSMENT IN PROGRESS"
                            : "AWAITING ASSESSMENT"}{" "}
                          <span>↗</span>
                        </span>
                      </>
                    )}
                  </article>
                );
              })}
            </div>
            <div className="human-note">
              <ShieldCheck size={16} />
              <p>
                AI informs. People decide.
                <br />
                <span>Every placement deserves human judgment.</span>
              </p>
            </div>
          </section>
        </section>
        <section className="evidence-bar">
          <div className="evidence-title">
            <BookOpen size={20} />
            <div>
              <span>THE MEMORY TRAIL</span>
              <p>Good decisions have roots.</p>
            </div>
          </div>
          <div className="evidence-content">
            {evidence.length ? (
              evidence.map((e, index) => (
                <details key={index}>
                  <summary>
                    {e.dog} · Recalled lesson
                    <Plus size={13} />
                  </summary>
                  <p>{e.lesson}</p>
                  <p>Why relevant: {e.why_relevant}</p>
                  <small>
                    SOURCE ID NOT PROVIDED ·{" "}
                    {mode === "preview"
                      ? "PREVIEW EVIDENCE, NOT RETRIEVED MEMORY"
                      : "BACKEND RECALL"}
                  </small>
                </details>
              ))
            ) : (
              <p>
                {mode === "preview"
                  ? "Preview evidence appears after an assessment. Nothing has been retrieved from persistent memory."
                  : results?.with_memory
                    ? "The backend returned no recalled cases for this assessment."
                    : "Recalled cases returned by the backend will appear here after assessment."}
              </p>
            )}
          </div>
          <span className="evidence-badge">
            {mode === "preview" ? "FIXTURE DATA" : "LIVE API MODE"}
          </span>
        </section>
        <footer>
          <p>
            Built for the ones who deserve <em>another beginning.</em>
          </p>
          <button onClick={recall}>
            Why were you built this way? <ArrowUpRight size={14} />
          </button>
          <span>SECOND CHANCE / 2026</span>
        </footer>
      </main>
      {modal && (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (savingSince === null) setModal(null);
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              autoFocus
              className="close"
              disabled={savingSince !== null}
              aria-label="Close dialog"
              onClick={() => {
                if (savingSince === null) setModal(null);
              }}
            >
              <X size={20} />
            </button>
            {modal === "correction" ? (
              <>
                <div className="eyebrow">HUMAN KNOWLEDGE, HELD WITH CARE</div>
                <h2 id="modal-title">
                  A correction can
                  <br />
                  <em>change a story.</em>
                </h2>
                <p className="modal-note">
                  {mode === "preview"
                    ? "Preview only. This form does not persist information or change fixture assessments."
                    : "Submit a correction to the live shelter memory backend."}
                </p>
                {error && (
                  <div role="alert" className="error">
                    {error}
                  </div>
                )}
                <form onSubmit={submitCorrection}>
                  <label>
                    Animal
                    <select
                      disabled={busy}
                      value={form.dog_id}
                      onChange={(e) =>
                        setForm({ ...form, dog_id: e.target.value })
                      }
                    >
                      {(mode === "live" ? liveDogs : dogs).map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    What should the agent know?
                    <textarea
                      required
                      disabled={busy}
                      value={form.correction_text}
                      placeholder="Enter a confirmed human correction…"
                      onChange={(e) =>
                        setForm({ ...form, correction_text: e.target.value })
                      }
                    />
                  </label>
                  {savingSince !== null && (
                    <p role="status" aria-live="polite">
                      Saving to memory · {elapsedSeconds}s elapsed. Waiting for
                      backend confirmation.
                    </p>
                  )}
                  <button className="primary-button" disabled={busy}>
                    {busy
                      ? mode === "live"
                        ? `Saving to memory · ${elapsedSeconds}s`
                        : "Recording preview…"
                      : mode === "preview"
                        ? "Record preview correction"
                        : "Submit human correction"}
                    <ArrowRight size={16} />
                  </button>
                </form>
              </>
            ) : (
              <>
                <div className="eyebrow">THE DECISIONS BEHIND THE DESIGN</div>
                <h2 id="modal-title">
                  Memory needs
                  <br />
                  <em>accountability, too.</em>
                </h2>
                <span className="preview-pill">
                  CHECKPOINT RECALL UNAVAILABLE
                </span>
                <p>
                  The backend does not implement GET /why yet. No Entire
                  checkpoint or design recall is available from this interface.
                </p>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
