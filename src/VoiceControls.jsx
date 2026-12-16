import React, { useEffect, useRef, useState } from "react";
import { Mic, Square, Play, Pause, RefreshCw, X } from "lucide-react";
import {
  transcribeAudio,
  synthesizeNarration,
  MAX_RECORDING_SECONDS,
} from "./voiceApi";

function Waveform({ active }) {
  return (
    <span className={`voice-wave ${active ? "active" : ""}`} aria-hidden="true">
      {[0.4, 0.75, 1, 0.6, 0.9, 0.45, 0.7].map((height, i) => (
        <i key={i} style={{ "--height": height, "--delay": `${i * -0.13}s` }} />
      ))}
    </span>
  );
}

export function VoiceInput({
  disabled,
  onTranscript,
  onBusyChange,
  preview = false,
}) {
  const [status, setStatus] = useState("idle"),
    [message, setMessage] = useState(""),
    [elapsed, setElapsed] = useState(0);
  const resource = useRef({
    stream: null,
    recorder: null,
    abort: null,
    timer: null,
    operation: 0,
    alive: true,
  });
  const callback = useRef(onTranscript);
  callback.current = onTranscript;
  const active = ["requesting", "recording", "processing"].includes(status);
  const supported = Boolean(
    globalThis.isSecureContext &&
    navigator.mediaDevices?.getUserMedia &&
    globalThis.MediaRecorder,
  );
  function releaseMic() {
    const r = resource.current;
    r.stream?.getTracks().forEach((track) => track.stop());
    r.stream = null;
    clearInterval(r.timer);
    r.timer = null;
  }
  function cancel() {
    const r = resource.current;
    r.operation++;
    r.abort?.abort();
    r.abort = null;
    const rec = r.recorder;
    r.recorder = null;
    if (rec && rec.state !== "inactive") rec.stop();
    releaseMic();
    if (r.alive) {
      setStatus("idle");
      setMessage("Recording discarded. Manual text is unchanged.");
    }
  }
  useEffect(() => {
    resource.current.alive = true;
    return () => {
      resource.current.alive = false;
      cancel();
    };
  }, []);
  useEffect(() => {
    onBusyChange(active);
    return () => onBusyChange(false);
  }, [active, onBusyChange]);
  async function start() {
    if (disabled || preview || active || !supported) return;
    const r = resource.current,
      id = ++r.operation;
    setStatus("requesting");
    setMessage("Allow microphone access to record.");
    setElapsed(0);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!r.alive || id !== r.operation) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      r.stream = stream;
      const mime = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(
        stream,
        mime ? { mimeType: mime } : undefined,
      );
      r.recorder = recorder;
      const chunks = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onerror = () => {
        if (id !== r.operation || !r.alive) return;
        r.operation++;
        releaseMic();
        if (recorder.state !== "inactive") recorder.stop();
        setStatus("error");
        setMessage("Recording failed. Your typed correction is unchanged.");
      };
      recorder.onstop = async () => {
        if (!r.alive || id !== r.operation) return;
        releaseMic();
        setStatus("processing");
        setMessage("Transcribing with Deepgram Nova-3…");
        r.abort = new AbortController();
        try {
          const blob = new Blob(chunks, {
            type:
              recorder.mimeType ||
              chunks[0]?.type ||
              "application/octet-stream",
          });
          const text = await transcribeAudio(blob, r.abort.signal);
          if (!r.alive || id !== r.operation) return;
          callback.current(text);
          setStatus("success");
          setMessage(
            "Transcribed. Review and edit the text below before submitting. Nothing has been saved.",
          );
        } catch (error) {
          if (!r.alive || id !== r.operation) return;
          setStatus("error");
          setMessage(
            error.message ||
              "Transcription failed. Manual text remains available.",
          );
        } finally {
          if (id === r.operation) r.abort = null;
        }
      };
      recorder.start();
      const started = Date.now();
      setStatus("recording");
      setMessage("Recording. Stop when you have finished.");
      r.timer = setInterval(() => {
        if (!r.alive || id !== r.operation) return;
        const seconds = Math.floor((Date.now() - started) / 1000);
        setElapsed(seconds);
        if (seconds >= MAX_RECORDING_SECONDS) stop();
      }, 250);
    } catch (error) {
      if (!r.alive || id !== r.operation) return;
      releaseMic();
      setStatus("error");
      setMessage(
        error.name === "NotAllowedError"
          ? "Microphone permission was denied. You can still type the correction."
          : error.name === "NotFoundError"
            ? "No microphone was found. You can still type the correction."
            : "Microphone could not be started. You can still type the correction.",
      );
    }
  }
  function stop() {
    const r = resource.current;
    if (r.recorder?.state === "recording") {
      setStatus("processing");
      setMessage("Finishing recording…");
      r.recorder.stop();
      releaseMic();
    }
  }
  const note = preview
    ? "Switch to Live assessment for voice input. Manual text remains available."
    : !supported
      ? "Microphone recording is unavailable in this browser. You can still type."
      : message ||
        "Up to 60 seconds. Audio is sent to Deepgram only after you stop. Review text before saving.";
  return (
    <section className="voice-input" aria-label="Voice to Memory">
      <div className="voice-input-heading">
        <span>Voice to Memory</span>
        <Waveform active={status === "recording"} />
        <div className="voice-buttons">
          {status === "recording" ? (
            <button
              type="button"
              className="voice-button recording"
              onClick={stop}
            >
              <Square size={13} />
              Stop recording · {elapsed}s
            </button>
          ) : (
            <button
              type="button"
              className="voice-button"
              disabled={disabled || preview || !supported || active}
              onClick={start}
            >
              {status === "processing" || status === "requesting" ? (
                <RefreshCw className="spin" size={15} />
              ) : (
                <Mic size={15} />
              )}{" "}
              {status === "processing"
                ? "Transcribing…"
                : status === "requesting"
                  ? "Microphone…"
                  : "Record correction"}
            </button>
          )}
          {active && (
            <button
              type="button"
              className="voice-icon-button"
              onClick={cancel}
              aria-label="Cancel voice input"
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>
      <p
        className={`voice-message ${status === "error" ? "voice-error" : ""}`}
        role={
          status === "error"
            ? "alert"
            : active || status === "success"
              ? "status"
              : undefined
        }
      >
        {note}
      </p>
    </section>
  );
}

export function Narration({ text, label, disabled = false, visibleLabel }) {
  const [status, setStatus] = useState("idle"),
    [message, setMessage] = useState("");
  const resource = useRef({
    audio: null,
    url: null,
    abort: null,
    operation: 0,
    alive: true,
  });
  const id = useRef(Symbol("narration"));
  function stop(release = false) {
    const r = resource.current;
    r.operation++;
    r.abort?.abort();
    r.abort = null;
    if (r.audio) {
      r.audio.pause();
      r.audio.currentTime = 0;
    }
    if (release) {
      if (r.audio) {
        r.audio.onended = null;
        r.audio.onerror = null;
      }
      if (r.url) URL.revokeObjectURL(r.url);
      r.url = null;
      r.audio = null;
    }
    if (r.alive) {
      setStatus(r.audio ? "ready" : "idle");
      setMessage("");
    }
  }
  useEffect(() => {
    resource.current.alive = true;
    const listener = (e) => {
      if (e.detail !== id.current) stop();
    };
    window.addEventListener("second-chance:narration", listener);
    return () => {
      resource.current.alive = false;
      window.removeEventListener("second-chance:narration", listener);
      stop(true);
    };
  }, []);
  useEffect(() => {
    stop(true);
  }, [text]);
  async function play() {
    const r = resource.current;
    if (disabled || !text.trim()) return;
    if (status === "playing") {
      r.audio?.pause();
      setStatus("paused");
      return;
    }
    window.dispatchEvent(
      new CustomEvent("second-chance:narration", { detail: id.current }),
    );
    const operation = ++r.operation;
    setMessage("");
    try {
      if (!r.audio) {
        setStatus("loading");
        r.abort = new AbortController();
        const blob = await synthesizeNarration(text, r.abort.signal);
        if (!r.alive || operation !== r.operation) return;
        r.url = URL.createObjectURL(blob);
        const audio = new Audio(r.url);
        r.audio = audio;
        audio.onended = () => {
          if (r.alive) {
            audio.currentTime = 0;
            setStatus("ready");
          }
        };
        audio.onerror = () => {
          if (r.alive) {
            setStatus("error");
            setMessage("Audio playback failed. Text remains available.");
          }
        };
      }
      if (!r.alive || operation !== r.operation) return;
      await r.audio.play();
      if (r.alive && operation === r.operation) setStatus("playing");
    } catch (error) {
      if (!r.alive || operation !== r.operation) return;
      if (error.name === "NotAllowedError" && r.audio) {
        setStatus("ready");
        setMessage("Audio is ready. Press play to listen.");
      } else {
        setStatus("error");
        setMessage(
          error.message || "Narration failed. Text remains available.",
        );
        if (r.url) URL.revokeObjectURL(r.url);
        r.audio = null;
        r.url = null;
      }
    }
  }
  return (
    <div className="narration-control">
      <div className="voice-buttons">
        <button
          type="button"
          className={visibleLabel ? "voice-button" : "voice-icon-button"}
          disabled={disabled || !text.trim() || status === "loading"}
          onClick={play}
          aria-label={`${status === "playing" ? "Pause" : status === "paused" || status === "ready" ? "Play" : "Narrate"} ${label}`}
          title={`${status === "playing" ? "Pause" : "Listen to"} ${label}`}
        >
          {status === "loading" ? (
            <RefreshCw size={14} className="spin" />
          ) : status === "playing" ? (
            <Pause size={14} />
          ) : (
            <Play size={14} />
          )}
          {visibleLabel && (
            <span>
              {status === "playing"
                ? "Pause narration"
                : status === "loading"
                  ? "Generating audio…"
                  : visibleLabel}
            </span>
          )}
        </button>
        <Waveform active={status === "playing"} />
        {["loading", "playing", "paused", "ready"].includes(status) && (
          <button
            type="button"
            className="voice-icon-button"
            onClick={() => stop()}
            aria-label={`Stop ${label}`}
          >
            <Square size={12} />
          </button>
        )}
      </div>
      {status === "loading" && (
        <span className="narration-message" role="status">
          Generating audio…
        </span>
      )}
      {message && (
        <span
          className={`narration-message ${status === "error" ? "voice-error" : ""}`}
          role={status === "error" ? "alert" : "status"}
        >
          {message}
        </span>
      )}
    </div>
  );
}
