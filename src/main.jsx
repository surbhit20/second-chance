import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  ArrowRight,
  Plus,
  X,
  RefreshCw,
  Maximize2,
  Minimize2,
  ChevronDown,
  Check,
  Mic,
  Keyboard,
} from "lucide-react";
import { VoiceInput, Narration } from "./VoiceControls";
import { MemoryConnection } from "./MemoryConnection";
import { dogs, assessment } from "./fixtures";
import { request, validateAssessment, validateWhy, API_URL } from "./api";
import {
  displayAnimalName,
  displayAssessmentText,
  animalPortrait,
} from "./displayNames";
import "./styles.css";

function App() {
  const [selected, setSelected] = useState("sora"),
    [comparison, setComparison] = useState(false),
    [locations, setLocations] = useState({}),
    [mode, setMode] = useState("live"),
    [health, setHealth] = useState("checking"),
    [memoryCount, setMemoryCount] = useState(null),
    [results, setResults] = useState(null),
    [busy, setBusy] = useState(false),
    [voiceBusy, setVoiceBusy] = useState(false),
    [savingSince, setSavingSince] = useState(null),
    [elapsedSeconds, setElapsedSeconds] = useState(0),
    [error, setError] = useState(""),
    [modal, setModal] = useState(null),
    [notice, setNotice] = useState(""),
    [liveDogs, setLiveDogs] = useState([]),
    [presentation, setPresentation] = useState(false),
    [differenceOnly, setDifferenceOnly] = useState(false),
    [savedEntry, setSavedEntry] = useState(null),
    [why, setWhy] = useState({ status: "idle", data: null, error: "" });
  const boardRef = useRef(null);
  const modeRequest = useRef(0);
  const whyRequest = useRef(0);
  const modalTrigger = useRef(null);
  const savingRef = useRef(null);
  savingRef.current = savingSince;
  function openModal(name) {
    modalTrigger.current = document.activeElement;
    setModal(name);
  }
  useEffect(() => {
    function navigate(e) {
      if (
        e.target.closest("input,textarea,select") ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        modal
      )
        return;
      if (e.key === "Escape") {
        setPresentation(false);
        return;
      }
      if (e.key.toLowerCase() === "p") {
        setPresentation((v) => !v);
        return;
      }
      if (busy) return;
      if (/^[1-4]$/.test(e.key)) {
        e.preventDefault();
        setSelected(dogs[Number(e.key) - 1].id);
      }
      if (presentation && ["ArrowRight", "ArrowLeft"].includes(e.key)) {
        e.preventDefault();
        const i = dogs.findIndex((d) => d.id === selected);
        setSelected(dogs[(i + (e.key === "ArrowRight" ? 1 : 3)) % 4].id);
      }
    }
    window.addEventListener("keydown", navigate);
    return () => window.removeEventListener("keydown", navigate);
  }, [presentation, selected, busy, modal]);
  useEffect(() => {
    if (savingSince === null) return;
    const update = () =>
      setElapsedSeconds(Math.floor((Date.now() - savingSince) / 1000));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [savingSince]);
  const location = locations[selected] || "";
  const locationMentioned = (text) => {
    const normalize = (value) =>
      value.trim().toLocaleLowerCase().replace(/\s+/g, " ");
    const needle = normalize(location);
    if (!needle) return false;
    const content = normalize(text);
    for (
      let index = content.indexOf(needle);
      index !== -1;
      index = content.indexOf(needle, index + 1)
    ) {
      // Room 4 must not be associated with a source about Room 42.
      if (
        !/[\p{L}\p{N}]$/u.test(content.slice(0, index)) &&
        !/^[\p{L}\p{N}]/u.test(content.slice(index + needle.length))
      )
        return true;
    }
    return false;
  };
  // A text match labels location context, never a verified environmental hazard.
  const locationSource = (item) =>
    mode === "live" &&
    (locationMentioned(item.lesson) || locationMentioned(item.why_relevant));
  const portrait = dogs.find((d) => d.id === selected);
  const liveDog = liveDogs.find((d) => d.id === selected);
  const dog =
    mode === "preview"
      ? portrait
      : {
          ...portrait,
          name: displayAnimalName(liveDog?.name || portrait.name),
          story:
            liveDog?.story ??
            "Live case history unavailable. Load the dog from the backend before assessing.",
          observations: liveDog?.observations ?? "No live observations loaded.",
        };
  const canAssess = !busy && (mode === "preview" || Boolean(liveDog));
  useEffect(() => {
    if (!modal) return;
    const previous = modalTrigger.current;
    const firstControl = document.querySelector(".modal button:not(:disabled)");
    firstControl?.focus();
    function onKey(e) {
      if (e.key === "Escape" && savingRef.current === null) setModal(null);
      if (e.key === "Tab") {
        const items = [
          ...document.querySelectorAll(
            ".modal button,.modal select,.modal textarea",
          ),
        ].filter((x) => !x.disabled);
        if (!items.length) {
          e.preventDefault();
          return;
        }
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
  }, [modal]);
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
    changeMode("live");
    const timer = setInterval(checkHealth, 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    setResults(null);
    setError("");
    setNotice("");
    setDifferenceOnly(false);
  }, [selected, mode, location]);
  async function changeMode(value) {
    const operation = ++modeRequest.current;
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
        if (operation === modeRequest.current) setLiveDogs(list);
      } catch (e) {
        if (operation !== modeRequest.current) return;
        setError(
          `Unable to load live dogs: ${e.message}. Live assessments are disabled until dog profiles load.`,
        );
      }
    }
  }
  async function run() {
    setComparison(true);
    const context = { dog_id: selected, location: location.trim() || null };
    setBusy(true);
    setError("");
    setNotice("");
    setResults(null);
    try {
      if (mode === "preview") {
        setResults({
          without_memory: assessment(selected, false),
          with_memory: assessment(selected, true),
        });
      } else {
        // The local graph database needs these calls to run sequentially.
        const withoutMemory = validateAssessment(
          await request("/assess", { ...context, use_memory: false }),
        );
        setResults({ without_memory: withoutMemory });
        const withMemory = validateAssessment(
          await request("/assess", { ...context, use_memory: true }),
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
    setComparison(false);
    setBusy(true);
    setError("");
    setNotice("");
    setResults(null);
    try {
      const data =
        mode === "preview"
          ? assessment(selected, true)
          : validateAssessment(
              await request("/assess", {
                dog_id: selected,
                use_memory: true,
                location: location.trim() || null,
              }),
            );
      setResults({ with_memory: data });
    } catch (e) {
      setError(`${e.message}. No preview result was substituted.`);
    } finally {
      setBusy(false);
    }
  }
  async function submitCorrection(e) {
    e.preventDefault();
    if (busy || voiceBusy) return;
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
        const original = liveDogs.find((d) => d.id === form.dog_id);
        setSavedEntry({
          dog_id: form.dog_id,
          name: original?.name || form.dog_id,
          observation: original?.observations ?? "Observation unavailable",
          correction: form.correction_text,
          lesson: savedLesson,
          source_id:
            typeof response.source_id === "string" ? response.source_id : "",
        });
        checkHealth();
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
  async function loadWhy() {
    const id = ++whyRequest.current;
    setWhy({ status: "loading", data: null, error: "" });
    try {
      const data = validateWhy(await request("/why"));
      if (id === whyRequest.current)
        setWhy({ status: "success", data, error: "" });
    } catch (error) {
      if (id === whyRequest.current)
        setWhy({ status: "error", data: null, error: error.message });
    }
  }
  function recall() {
    ++whyRequest.current;
    setWhy({ status: "idle", data: null, error: "" });
    openModal("why");
    if (mode === "live") loadWhy();
  }
  const evidence = results?.with_memory?.recalled_cases || [];
  const recalledSources =
    mode === "live"
      ? evidence
          .map((item) =>
            liveDogs.find(
              (d) =>
                d.id !== selected &&
                (d.name.toLowerCase() === item.dog.toLowerCase() ||
                  d.id === item.dog),
            ),
          )
          .filter(Boolean)
          .filter(
            (item, index, items) =>
              items.findIndex((other) => other.id === item.id) === index,
          )
      : [];
  const bothResults = Boolean(results?.without_memory && results?.with_memory);
  const isShared = (field, text) =>
    bothResults &&
    results.without_memory[field].includes(text) &&
    results.with_memory[field].includes(text);
  const sharedCount = bothResults
    ? ["risks", "possible_causes", "next_steps"].reduce(
        (count, field) =>
          count +
          new Set(
            results.without_memory[field].filter((text) =>
              results.with_memory[field].includes(text),
            ),
          ).size,
        0,
      )
    : 0;
  const inspectEvidence = (index = 0) => {
    const section = document.getElementById("memory-trail");
    section
      ?.querySelectorAll("details.evidence-entry")
      [index]?.setAttribute("open", "");
    section?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "nearest",
    });
    section?.focus({ preventScroll: true });
  };
  return (
    <div className={`app-shell ${presentation ? "presenting" : ""}`}>
      <a className="skip-link" href="#active-case">
        Skip to active case
      </a>
      <header className="masthead">
        <a
          className="brand"
          href="#active-case"
          aria-label="Second Chance casebook"
        >
          <span className="brand-symbol" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>
            Second
            <br />
            Chance<span className="brand-period">.</span>
          </span>
        </a>
        <div className="header-description">
          An AI memory system for animal shelters.
          <br />
          <span>Learn from past experiences. Protect the next animal.</span>
        </div>
        <div className="header-tools">
          <button
            className={`connection ${health}`}
            onClick={checkHealth}
            title={`Check ${API_URL}/health`}
          >
            <span className="status-dot" />
            {health === "connected"
              ? `Backend connected${memoryCount === null ? "" : ` · ${memoryCount} memories`}`
              : health === "checking"
                ? "Connecting…"
                : "Backend offline"}
            <RefreshCw size={13} />
          </button>
          <button
            className="presentation-button"
            onClick={() => setPresentation(!presentation)}
            aria-pressed={presentation}
            title="Presentation mode (P). Arrow keys or 1–4 navigate; Escape exits."
          >
            {presentation ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            <span>{presentation ? "Exit presentation" : "Present"}</span>
          </button>
        </div>
      </header>
      <main>
        <div className="workbench-heading">
          <div>
            <span className="index-label">Casebook / 01—04</span>
            <h1>Animal casebook.</h1>
          </div>
          <label className="mode-picker">
            Working with{" "}
            <select
              aria-label="Data source"
              value={mode}
              disabled={busy}
              onChange={(e) => changeMode(e.target.value)}
            >
              <option value="preview">Practice demo</option>
              <option value="live">Live assessment</option>
            </select>
          </label>
        </div>
        <div
          className={`source-strip ${mode === "preview" ? "preview-strip" : ""}`}
        >
          <span className="source-square" />
          {mode === "preview"
            ? "Practice demo. Illustrative assessments only. No real memory is retrieved or saved."
            : "Live assessment. Retrieves real stored sources; only reviewed findings are saved."}
          <span className="source-strip-end">
            {mode === "preview"
              ? "Not a live memory experiment"
              : "Human judgment remains essential"}
          </span>
        </div>
        <div className="caseboard" ref={boardRef}>
          {recalledSources.map((source) => (
            <MemoryConnection
              key={source.id}
              sourceId={source.id}
              selected={selected}
              boardRef={boardRef}
            />
          ))}
          <aside className="casebook" aria-label="Animal case files">
            <div className="section-label">
              <span>Animal index</span>
              <span>4 files</span>
            </div>
            <nav>
              {dogs.map((d) => {
                const record =
                  mode === "live" ? liveDogs.find((x) => x.id === d.id) : d;
                const linked =
                  mode === "live" &&
                  evidence.some(
                    (e) =>
                      e.dog.toLowerCase() === record?.name.toLowerCase() ||
                      e.dog === d.id,
                  );
                return (
                  <button
                    key={d.id}
                    data-case={d.id}
                    className={`dog-card ${selected === d.id ? "selected" : ""} ${linked ? "recalled-source" : ""}`}
                    disabled={busy}
                    aria-label={`Case ${d.case}: ${displayAnimalName(record?.name || d.name)}`}
                    aria-pressed={selected === d.id}
                    onClick={() => setSelected(d.id)}
                  >
                    <span className="dog-index">{d.case}</span>
                    <img
                      src={animalPortrait(d.id)}
                      alt={`${displayAnimalName(d.name)}, illustrative portrait`}
                    />
                    <span className="dog-card-info">
                      <strong>
                        {displayAnimalName(record?.name || d.name)}
                      </strong>
                      {linked && (
                        <small>
                          Recalled for {dog.name} ↗
                          <span className="linked-source-ids">
                            {evidence
                              .filter(
                                (item) =>
                                  item.dog.toLowerCase() ===
                                    (record?.name || d.name).toLowerCase() ||
                                  item.dog === d.id,
                              )
                              .map((item) => item.source_id)
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </small>
                      )}
                    </span>
                    <ArrowUpRight className="case-arrow" size={16} />
                  </button>
                );
              })}
            </nav>
            <div className="index-note">
              <span className="archive-stamp">SC / Field notes</span>
              <span className="keyboard-hint">Keys 1–4 select a case</span>
            </div>
            <div className="process-index" aria-label="Casework process">
              {[
                "Observation",
                "Experience",
                "Correction",
                "Recall",
                "Decision",
              ].map((label, i) => (
                <div key={label}>
                  <span>0{i + 1}</span>
                  {label}
                  <span>{i === 4 ? "↗" : "↓"}</span>
                </div>
              ))}
            </div>
          </aside>
          <div className="active-workspace">
            <section
              className="dossier case-detail"
              id="active-case"
              key={selected}
              tabIndex={-1}
              data-active-case
            >
              <div className="portrait">
                <img
                  src={animalPortrait(dog.id)}
                  alt={`${dog.name}'s illustrative portrait`}
                />
                <span>Illustrative portrait</span>
              </div>
              <div className="identity">
                <div className="index-label">
                  Case {dog.case} /{" "}
                  {mode === "preview"
                    ? "Practice record"
                    : liveDog
                      ? "Backend record"
                      : "Live case unavailable"}
                </div>
                <h2>
                  {dog.name}
                  <span className="case-punctuation">/</span>
                </h2>
                <button
                  className="correction-link"
                  disabled={!canAssess}
                  onClick={() => {
                    setError("");
                    setForm({ ...form, dog_id: selected });
                    openModal("correction");
                  }}
                >
                  <Mic size={16} />
                  Record a new finding
                </button>
              </div>
              <div className="observation">
                <span className="field-label">
                  <span>01</span> Observation
                </span>
                <p>{displayAnimalName(dog.observations)}</p>
              </div>
              <div className="placement">
                <div className="narrated-label">
                  <span className="field-label">
                    <span>02</span> Placement history
                  </span>
                  <Narration
                    key={`${selected}-${mode}-story`}
                    label={`${dog.name} story${mode === "preview" ? " (preview)" : ""}`}
                    visibleLabel="Listen to my story"
                    text={`Meet ${dog.name}. ${displayAnimalName(dog.observations)} ${displayAnimalName(dog.story)}`}
                    disabled={mode === "live" && !liveDog}
                  />
                </div>
                <p>{displayAnimalName(dog.story)}</p>
                <label className="current-location">
                  <span className="field-label">
                    Where is this animal staying?
                  </span>
                  <input
                    type="text"
                    placeholder="e.g. Kennel 4"
                    maxLength={100}
                    value={location}
                    disabled={busy}
                    onChange={(event) =>
                      setLocations((previous) => ({
                        ...previous,
                        [selected]: event.target.value,
                      }))
                    }
                    aria-description="Optional. Included in live assessments. Preview fixtures do not change with location."
                    autoComplete="off"
                  />
                </label>
              </div>
            </section>
            <section className="experiment" aria-labelledby="experiment-title">
              <div className="experiment-heading">
                <div>
                  <span className="index-label">The memory experiment</span>
                  <h2 id="experiment-title">
                    {comparison ? (
                      <>
                        One animal.
                        <br />
                        <span>Two possible futures.</span>
                      </>
                    ) : (
                      <>
                        {dog.name}'s assessment.
                        <br />
                        <span>Informed by memory.</span>
                      </>
                    )}
                  </h2>
                </div>
                <div className="experiment-actions">
                  <button
                    className="primary-button"
                    disabled={!canAssess}
                    onClick={runSingle}
                  >
                    {busy && !comparison && (
                      <RefreshCw size={15} className="spin" />
                    )}
                    Assess animal
                    <ArrowUpRight size={18} />
                  </button>
                  <button
                    className="compare-button"
                    disabled={!canAssess}
                    onClick={run}
                  >
                    {busy && comparison && (
                      <RefreshCw size={14} className="spin" />
                    )}
                    Compare with and without memory
                    <ArrowRight size={15} />
                  </button>
                  <p>
                    {mode === "preview"
                      ? "Practice results only. No real retrieval or saving."
                      : "Uses real shelter memory. People make the final decision."}
                  </p>
                </div>
              </div>
              {comparison && (
                <div className="experiment-toolbar">
                  <div
                    className="comparison-filters"
                    aria-label="Comparison view"
                  >
                    <button
                      disabled={!bothResults}
                      aria-pressed={!differenceOnly}
                      onClick={() => setDifferenceOnly(false)}
                    >
                      All findings
                    </button>
                    <button
                      disabled={!bothResults}
                      aria-pressed={differenceOnly}
                      onClick={() => setDifferenceOnly(true)}
                    >
                      Different wording
                    </button>
                  </div>
                </div>
              )}
              {bothResults && (
                <p className="comparison-explanation">
                  {sharedCount} identical {sharedCount === 1 ? "item" : "items"}{" "}
                  across risks, possible causes and next steps. Different
                  wording does not establish a better outcome.
                </p>
              )}
              {error && modal !== "correction" && (
                <div className="error" role="alert">
                  {error}
                </div>
              )}
              {notice && (
                <div className="notice" role="status">
                  {notice}
                </div>
              )}
              {busy && savingSince === null && (
                <p className="sr-only" role="status">
                  {results?.without_memory
                    ? "Assessing with memory. Baseline assessment complete."
                    : "Requesting assessment. Waiting for backend response."}
                </p>
              )}
              <div
                className={`comparison ${comparison ? "" : "single-assessment"}`}
                aria-busy={busy && savingSince === null}
              >
                {(comparison ? [false, true] : [true]).map((on) => {
                  const result = on
                    ? results?.with_memory
                    : results?.without_memory;
                  return (
                    <article
                      className={`future ${on ? "remembered" : ""} ${result ? "has-result" : ""}`}
                      key={String(on)}
                    >
                      <header className="future-heading">
                        <span className="condition-letter">
                          {on ? "B" : "A"}
                        </span>
                        <div>
                          <h3>{on ? "With memory" : "Without memory"}</h3>
                          <span>
                            {on
                              ? mode === "preview"
                                ? "Illustrative memory condition"
                                : result
                                  ? `${result.recalled_cases.length} recalled ${result.recalled_cases.length === 1 ? "case" : "cases"} returned`
                                  : "Past experience included only when retrieved"
                              : "Current observation only"}
                          </span>
                        </div>
                        <span className="condition-state">
                          {result ? "↗" : "—"}
                        </span>
                      </header>
                      {result ? (
                        <div className="assessment-result">
                          <span className="result-label">
                            {mode === "preview"
                              ? "Illustrative fixture"
                              : "Live assessment result"}
                          </span>
                          <h4 className="assessment-summary">
                            {displayAssessmentText(
                              result.summary,
                              result.recalled_cases.map(
                                (item) => item.source_id,
                              ),
                            )}
                          </h4>
                          {on && result.recalled_cases.length > 0 && (
                            <div className="recall-influences">
                              {result.recalled_cases.map((item, index) => (
                                <div
                                  key={index}
                                  className={
                                    locationSource(item)
                                      ? "location-source"
                                      : ""
                                  }
                                >
                                  {locationSource(item) && (
                                    <strong className="location-context-label">
                                      Recalled context · {location.trim()}
                                    </strong>
                                  )}
                                  <span>
                                    {mode === "preview"
                                      ? "Illustrative experience"
                                      : "Experience returned"}{" "}
                                    / {displayAnimalName(item.dog)}
                                    {item.source_id
                                      ? ` · ${item.source_id}`
                                      : ""}
                                  </span>
                                  <p>{item.lesson}</p>
                                  {locationSource(item) && (
                                    <p className="location-relevance">
                                      {item.why_relevant}
                                    </p>
                                  )}
                                  <button
                                    onClick={() => inspectEvidence(index)}
                                  >
                                    Why this case? <ArrowUpRight size={13} />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                          {[
                            ["risks", "Risks to consider"],
                            [
                              "possible_causes",
                              "Possible causes · not diagnoses",
                            ],
                            ["next_steps", "Next steps"],
                          ].map(([field, label]) => {
                            const items = result[field].filter(
                              (text) =>
                                !differenceOnly || !isShared(field, text),
                            );
                            return (
                              <section className="finding-group" key={field}>
                                <h5
                                  className={
                                    field === "next_steps"
                                      ? "narrated-label"
                                      : undefined
                                  }
                                >
                                  {label}
                                  {field === "next_steps" &&
                                    mode === "live" &&
                                    result.next_steps.length > 0 && (
                                      <Narration
                                        visibleLabel="Listen to recommendations"
                                        label={`${dog.name} recommendations ${on ? "with" : "without"} memory`}
                                        text={result.next_steps
                                          .map((item) =>
                                            displayAssessmentText(
                                              item,
                                              result.recalled_cases.map(
                                                (e) => e.source_id,
                                              ),
                                            ),
                                          )
                                          .join("\n")}
                                      />
                                    )}
                                </h5>
                                {items.length ? (
                                  <ul>
                                    {items.map((text, i) => (
                                      <li
                                        key={i}
                                        className={
                                          isShared(field, text)
                                            ? "shared-finding"
                                            : "unique-finding"
                                        }
                                      >
                                        <span>
                                          {displayAssessmentText(
                                            text,
                                            result.recalled_cases.map(
                                              (item) => item.source_id,
                                            ),
                                          )}
                                        </span>
                                        {bothResults && (
                                          <small>
                                            {isShared(field, text) ? (
                                              <>
                                                <Check size={11} />
                                                In both
                                              </>
                                            ) : (
                                              <>Only in {on ? "B" : "A"}</>
                                            )}
                                          </small>
                                        )}
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="empty-group">
                                    {differenceOnly
                                      ? "No differing items."
                                      : "None returned."}
                                  </p>
                                )}
                              </section>
                            );
                          })}
                          <div className="result-meta">
                            {mode === "preview"
                              ? "Preview fixture. No retrieval performed."
                              : `${result.recalled_cases.length} recalled sources returned. ${result.recalled_cases.some((item) => !item.source_id) ? "Some source identifiers were not provided by the backend." : "Source identifiers are shown with each recalled case."}`}
                          </div>
                          {on && result.recalled_cases.length > 0 && (
                            <button
                              className="evidence-jump"
                              onClick={() => inspectEvidence(0)}
                            >
                              Inspect {result.recalled_cases.length}{" "}
                              {mode === "preview" ? "fixture" : "recalled"}{" "}
                              {result.recalled_cases.length === 1
                                ? "case"
                                : "cases"}
                              <ArrowRight size={15} />
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="awaiting-result">
                          <span
                            className="condition-watermark"
                            aria-hidden="true"
                          >
                            {on ? "B" : "A"}
                          </span>
                          <p>
                            {busy && savingSince === null
                              ? comparison && on && !results?.without_memory
                                ? "Waiting for the assessment without memory."
                                : `Assessing ${on ? "with" : "without"} memory…`
                              : error
                                ? "No result returned."
                                : "Ready for assessment."}
                          </p>
                          <span>
                            {on
                              ? "Past lessons are shown only if returned."
                              : "No historical memory is requested."}
                          </span>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
            <section
              className={`memory-trail ${mode === "live" && evidence.length ? "has-live-recall" : ""}`}
              id="memory-trail"
              tabIndex={-1}
              aria-labelledby="trail-title"
            >
              <div className="trail-heading">
                <h3 id="trail-title">What we learned from previous animals.</h3>
                <span>
                  {mode === "preview"
                    ? "Practice evidence"
                    : "Returned evidence"}
                </span>
              </div>
              {evidence.length ? (
                <div className="evidence-content">
                  {evidence.map((item, i) => {
                    const source =
                      mode === "live"
                        ? liveDogs.find(
                            (d) =>
                              d.name.toLowerCase() === item.dog.toLowerCase() ||
                              d.id === item.dog,
                          )
                        : dogs.find((d) => d.name === item.dog);
                    return (
                      <details
                        open={mode === "live"}
                        className={`evidence-entry ${locationSource(item) ? "location-evidence" : ""}`}
                        key={`${selected}-${item.source_id || "preview"}-${i}`}
                      >
                        <summary>
                          <div className="knowledge-link">
                            {source && (
                              <img src={animalPortrait(source.id)} alt="" />
                            )}
                            <span>{displayAnimalName(item.dog)}</span>
                            <span className="transfer-line">
                              <i />
                            </span>
                            <strong>{dog.name}</strong>
                            <span className="recall-label">
                              {mode === "preview"
                                ? "Illustrative case"
                                : item.source_id || "Source ID not provided"}
                            </span>
                          </div>
                          <span className="inspect-label">
                            Inspect evidence
                            <ChevronDown size={15} />
                          </span>
                        </summary>
                        <div className="evidence-body">
                          <div>
                            {locationSource(item) && (
                              <strong className="location-context-label">
                                Source mentions {location.trim()}
                              </strong>
                            )}
                            <span className="field-label">
                              Previous experience
                            </span>
                            <p>{item.lesson}</p>
                            <span className="field-label">
                              {mode === "preview"
                                ? "Illustrative relevance"
                                : `Why this matters for ${dog.name}`}
                            </span>
                            <p>{item.why_relevant}</p>
                          </div>
                          <div>
                            <span className="field-label">
                              Original observation
                            </span>
                            <p>
                              {typeof item.observation === "string"
                                ? item.observation
                                : mode === "preview"
                                  ? "No original source supplied in this fixture."
                                  : "Not supplied in the recall response."}
                            </p>
                            {source && (
                              <p className="current-record">
                                Current case record: {source.observations}
                                <br />
                                This is not a timestamped memory source.
                              </p>
                            )}
                            <span className="field-label">
                              Source identifier
                            </span>
                            <p>
                              {typeof item.source_id === "string" &&
                              item.source_id
                                ? item.source_id
                                : mode === "preview"
                                  ? "No source identifier. Illustrative fixture."
                                  : "Not provided by the backend."}
                            </p>
                          </div>
                        </div>
                      </details>
                    );
                  })}
                </div>
              ) : (
                <div className="empty-trail">
                  <span className="trail-symbol" aria-hidden="true">
                    ↳
                  </span>
                  <p>
                    {mode === "preview"
                      ? "No live memory in preview mode. Run an illustrative comparison to explore the casebook."
                      : results?.with_memory
                        ? "The backend returned no recalled cases."
                        : "Assess this animal to see relevant past experience and its source."}
                  </p>
                  <span>No inferred evidence.</span>
                </div>
              )}
              {savedEntry && mode === "live" && (
                <details className="saved-entry" open>
                  <summary>
                    <Check size={16} />
                    {displayAnimalName(savedEntry.name)} / Correction saved to
                    memory
                    {savedEntry.source_id ? ` · ${savedEntry.source_id}` : ""}
                    <ChevronDown size={14} />
                  </summary>
                  <div className="evidence-body">
                    <div>
                      <span className="field-label">
                        Original observation · case record
                      </span>
                      <p>{savedEntry.observation}</p>
                      <span className="field-label">Human correction</span>
                      <p>{savedEntry.correction}</p>
                    </div>
                    <div>
                      <span className="field-label">
                        Lesson returned by backend
                      </span>
                      <p>{savedEntry.lesson || "No lesson text returned."}</p>
                      <span className="field-label">Source identifier</span>
                      <p className="source-identifier">
                        {savedEntry.source_id || "Not provided by the backend."}
                      </p>
                      <p className="current-record">
                        Storage confirmed by saved: true. Recall in a later
                        assessment has not been verified.
                      </p>
                    </div>
                  </div>
                </details>
              )}
            </section>
            <footer className="workspace-footer">
              <span>
                AI informs. Shelter professionals decide.
                <small className="case-disclosure">
                  All case histories and illustrations are fictional and do not
                  describe the actual pets. Name-use permission has not been
                  confirmed.
                </small>
              </span>
              <button onClick={recall}>
                Why were you built this way?
                <ArrowUpRight size={13} />
              </button>
            </footer>
          </div>
        </div>
      </main>
      {presentation && (
        <div className="presentation-hint">
          Presentation · ← → or 1–4 to change case · Esc to exit
        </div>
      )}
      {modal && (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (savingSince === null) setModal(null);
          }}
        >
          <section
            className={`modal ${modal === "correction" ? "correction-modal" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="close"
              aria-label="Close dialog"
              disabled={savingSince !== null}
              onClick={() => setModal(null)}
            >
              <X size={20} />
            </button>
            {modal === "correction" ? (
              <>
                <div className="index-label">
                  Case file amendment / Human record
                </div>
                <h2 id="modal-title">
                  Record a new finding<span>.</span>
                </h2>
                <p className="modal-note">
                  {mode === "preview"
                    ? "Preview only. Nothing entered here is stored or used for live assessments."
                    : "Add confirmed information to the case. The backend will return a lesson after storage."}
                </p>
                <div className="finding-methods">
                  <span>
                    <Mic size={14} />
                    Speak a finding
                  </span>
                  <span>
                    <Keyboard size={14} />
                    Or type an observation
                  </span>
                </div>
                <p className="form-footnote">
                  Review and edit every finding before saving to Cognee.
                </p>
                <form onSubmit={submitCorrection}>
                  <label>
                    Animal
                    <select
                      disabled={busy || voiceBusy}
                      value={form.dog_id}
                      onChange={(e) =>
                        setForm({ ...form, dog_id: e.target.value })
                      }
                    >
                      {(mode === "live" ? liveDogs : dogs).map((d) => (
                        <option key={d.id} value={d.id}>
                          {displayAnimalName(d.name)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="original-observation">
                    <span className="field-label">
                      Original observation · current case record
                    </span>
                    <p>
                      {(mode === "live" ? liveDogs : dogs).find(
                        (d) => d.id === form.dog_id,
                      )?.observations ?? "Observation unavailable."}
                    </p>
                  </div>
                  <VoiceInput
                    key={form.dog_id}
                    disabled={busy}
                    preview={mode === "preview"}
                    onBusyChange={setVoiceBusy}
                    onTranscript={(transcript) =>
                      setForm((previous) => ({
                        ...previous,
                        correction_text: [
                          previous.correction_text.trimEnd(),
                          transcript,
                        ]
                          .filter(Boolean)
                          .join("\n\n"),
                      }))
                    }
                  />
                  <label>
                    What should the agent know?
                    <textarea
                      required
                      disabled={busy}
                      value={form.correction_text}
                      placeholder="Record confirmed findings and the limits of their interpretation."
                      onChange={(e) =>
                        setForm({ ...form, correction_text: e.target.value })
                      }
                    />
                  </label>
                  {error && (
                    <div role="alert" className="error">
                      {error}
                    </div>
                  )}
                  {savingSince !== null && (
                    <p className="saving-state" role="status">
                      Saving to memory · {elapsedSeconds}s elapsed. Waiting for
                      backend confirmation.
                    </p>
                  )}
                  <button
                    className="primary-button"
                    disabled={busy || voiceBusy}
                  >
                    {busy
                      ? mode === "live"
                        ? `Saving to memory · ${elapsedSeconds}s`
                        : "Recording preview…"
                      : mode === "preview"
                        ? "Record preview correction"
                        : "Submit human correction"}
                    <ArrowUpRight size={18} />
                  </button>
                  <p className="form-footnote">
                    {mode === "live"
                      ? "The record is marked saved only after the API confirms storage."
                      : "Preview corrections do not change the fixture assessments."}
                  </p>
                </form>
              </>
            ) : (
              <>
                <div className="index-label">Design record</div>
                <h2 id="modal-title">Checkpoint recall.</h2>
                {mode === "preview" ? (
                  <>
                    <p className="unavailable-label">
                      Checkpoint recall unavailable in preview
                    </p>
                    <p>
                      Switch to Live assessment to request the actual checkpoint
                      answer and evidence. Preview mode does not invent
                      checkpoint records.
                    </p>
                  </>
                ) : why.status === "loading" ? (
                  <p role="status" className="why-loading">
                    <RefreshCw size={15} className="spin" />
                    Retrieving checkpoint evidence…
                  </p>
                ) : why.status === "error" ? (
                  <>
                    <div className="error" role="alert">
                      {why.error}
                    </div>
                    <button className="primary-button" onClick={loadWhy}>
                      Retry checkpoint recall
                      <RefreshCw size={16} />
                    </button>
                  </>
                ) : why.data ? (
                  <div className="checkpoint-record">
                    <span className="field-label">
                      Question returned by backend
                    </span>
                    <h3>
                      {displayAssessmentText(why.data.question, [
                        why.data.source_id,
                        why.data.checkpoint_id,
                        why.data.commit,
                      ])}
                    </h3>
                    <p className="checkpoint-answer">
                      {displayAssessmentText(why.data.answer, [
                        why.data.source_id,
                        why.data.checkpoint_id,
                        why.data.commit,
                      ])}
                    </p>
                    <dl>
                      <div>
                        <dt>Source identifier</dt>
                        <dd>{why.data.source_id}</dd>
                      </div>
                      <div>
                        <dt>Entire checkpoint</dt>
                        <dd>{why.data.checkpoint_id}</dd>
                      </div>
                      <div>
                        <dt>Commit</dt>
                        <dd>{why.data.commit}</dd>
                      </div>
                    </dl>
                    <details className="checkpoint-evidence">
                      <summary>
                        Inspect checkpoint evidence
                        <ChevronDown size={15} />
                      </summary>
                      <pre>
                        {why.data.evidence ||
                          "No evidence text was returned by the backend."}
                      </pre>
                    </details>
                    <p className="form-footnote">
                      Answer and evidence returned by the live backend. No
                      checkpoint values have been filled in by the frontend.
                    </p>
                  </div>
                ) : null}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
