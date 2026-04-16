import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState, useRef } from "react";

// ─── Scenarios ────────────────────────────────────────────────────────────────
const SCENARIOS = {
  pizza: {
    label: "Order Pizza 🍕",
    userAction: 'POST /orders  { pizza: "Margherita" }',
    steps: [
      { from: 0, to: 1, label: "POST /orders",        detail: "User submits order form",          color: "#6366f1", dir: "fwd", ms: 12  },
      { from: 1, to: 2, label: "Verify JWT token",    detail: "Gateway checks auth header",        color: "#8b5cf6", dir: "fwd", ms: 8   },
      { from: 2, to: 3, label: "INSERT order",        detail: "Save order to PostgreSQL",          color: "#a855f7", dir: "fwd", ms: 34  },
      { from: 3, to: 2, label: "order_id: 4821",      detail: "DB returns new row ID",             color: "#ec4899", dir: "bwd", ms: 5   },
      { from: 2, to: 4, label: "POST /notify",        detail: "Notify delivery partner API",       color: "#a855f7", dir: "fwd", ms: 120 },
      { from: 4, to: 2, label: '{ status: "queued" }',detail: "Partner confirms pickup queued",    color: "#f59e0b", dir: "bwd", ms: 95  },
      { from: 2, to: 1, label: "201 Created",         detail: "Backend sends response to gateway", color: "#8b5cf6", dir: "bwd", ms: 4   },
      { from: 1, to: 0, label: "Order confirmed ✅",  detail: "User sees confirmation screen",     color: "#6366f1", dir: "bwd", ms: 11  },
    ],
  },
  login: {
    label: "Login 🔐",
    userAction: 'POST /auth/login  { email, password }',
    steps: [
      { from: 0, to: 1, label: "POST /auth/login",    detail: "User submits login form",           color: "#6366f1", dir: "fwd", ms: 9   },
      { from: 1, to: 2, label: "Rate-limit check",    detail: "Max 5 attempts / minute",           color: "#8b5cf6", dir: "fwd", ms: 3   },
      { from: 2, to: 3, label: "SELECT user",         detail: "Lookup email in users table",       color: "#a855f7", dir: "fwd", ms: 22  },
      { from: 3, to: 2, label: "hashed_password",     detail: "DB returns user record",            color: "#ec4899", dir: "bwd", ms: 6   },
      { from: 2, to: 4, label: "Verify bcrypt hash",  detail: "Call crypto microservice",          color: "#a855f7", dir: "fwd", ms: 80  },
      { from: 4, to: 2, label: "✓ password match",    detail: "Hash comparison passed",            color: "#f59e0b", dir: "bwd", ms: 72  },
      { from: 2, to: 1, label: "Sign JWT",            detail: "Backend issues access token",       color: "#8b5cf6", dir: "bwd", ms: 5   },
      { from: 1, to: 0, label: "200 + JWT token 🎟️", detail: "User is now authenticated",         color: "#6366f1", dir: "bwd", ms: 10  },
    ],
  },
  search: {
    label: "Search 🔍",
    userAction: 'GET /search?q=react+hooks',
    steps: [
      { from: 0, to: 1, label: "GET /search?q=…",    detail: "User types in search box",          color: "#6366f1", dir: "fwd", ms: 7   },
      { from: 1, to: 2, label: "Parse & sanitize",   detail: "Gateway strips special chars",       color: "#8b5cf6", dir: "fwd", ms: 4   },
      { from: 2, to: 3, label: "SELECT LIKE '%…%'",  detail: "Full-text search query",             color: "#a855f7", dir: "fwd", ms: 48  },
      { from: 3, to: 2, label: "42 rows matched",    detail: "DB returns result set",              color: "#ec4899", dir: "bwd", ms: 9   },
      { from: 2, to: 4, label: "GET /related-tags",  detail: "Fetch trending tags from CDN API",   color: "#a855f7", dir: "fwd", ms: 55  },
      { from: 4, to: 2, label: "tags: [hooks, …]",   detail: "CDN returns cached tag list",        color: "#f59e0b", dir: "bwd", ms: 18  },
      { from: 2, to: 1, label: "Merged payload",     detail: "Results + tags combined",            color: "#8b5cf6", dir: "bwd", ms: 3   },
      { from: 1, to: 0, label: "200 + results 📋",   detail: "Search results rendered",            color: "#6366f1", dir: "bwd", ms: 8   },
    ],
  },
};

const NODES = [
  { id: "client",  label: "Browser",      icon: "🖥️", desc: "React App",         color: "#6366f1" },
  { id: "gateway", label: "API Gateway",  icon: "🔀", desc: "Auth · Rate Limit",  color: "#8b5cf6" },
  { id: "backend", label: "Backend",      icon: "⚙️", desc: "Node / Python",      color: "#a855f7" },
  { id: "db",      label: "Database",     icon: "🗄️", desc: "PostgreSQL",         color: "#ec4899" },
  { id: "extapi",  label: "External API", icon: "🌐", desc: "3rd-party service",  color: "#f59e0b" },
];

const NODE_POS = [
  { x: 80,  y: 210 },
  { x: 280, y: 210 },
  { x: 480, y: 210 },
  { x: 680, y: 110 },
  { x: 680, y: 310 },
];

const W = 800, H = 440;
const STEP_DURATION = 2000; // ms per step

// ─── SVG Packet arrow ─────────────────────────────────────────────────────────
function Packet({ from, to, color, label, active, dir }) {
  const fx = NODE_POS[from].x, fy = NODE_POS[from].y;
  const tx = NODE_POS[to].x,   ty = NODE_POS[to].y;
  const offset = dir === "bwd" ? 14 : -14;
  const angle = Math.atan2(ty - fy, tx - fx) * 180 / Math.PI;
  const len = Math.hypot(tx - fx, ty - fy);

  return (
    <g>
      <motion.line
        x1={fx} y1={fy + offset} x2={tx} y2={ty + offset}
        stroke={color} strokeWidth={active ? 2.5 : 1.2}
        strokeDasharray="7 5"
        opacity={active ? 1 : 0.18}
        animate={active ? { strokeDashoffset: [28, 0] } : {}}
        transition={{ duration: 0.9, repeat: Infinity, ease: "linear" }}
      />
      {/* arrowhead */}
      <motion.polygon
        points="0,-5 11,0 0,5"
        fill={color}
        opacity={active ? 1 : 0.15}
        style={{
          transform: `translate(${tx - 11 * Math.cos(angle * Math.PI / 180)}px, ${ty + offset - 11 * Math.sin(angle * Math.PI / 180)}px) rotate(${angle}deg)`,
        }}
      />
      {/* traveling packet */}
      {active && (
        <motion.circle
          r={8} fill={color} filter="url(#glow)"
          initial={{ offsetDistance: "0%" }}
          animate={{ offsetDistance: "100%" }}
          transition={{ duration: 1.4, ease: "easeInOut" }}
          style={{ offsetPath: `path("M ${fx} ${fy + offset} L ${tx} ${ty + offset}")` }}
        />
      )}
      {/* label */}
      {active && (
        <motion.text
          x={(fx + tx) / 2} y={(fy + ty) / 2 + offset - 12}
          textAnchor="middle" fill={color} fontSize={11} fontWeight="700"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}
        >
          {label}
        </motion.text>
      )}
    </g>
  );
}

// ─── SVG Node box ─────────────────────────────────────────────────────────────
function Node({ x, y, icon, label, desc, color, active, processing }) {
  return (
    <g style={{ cursor: "default" }}>
      <motion.rect
        x={x - 54} y={y - 46} width={108} height={92} rx={14}
        fill={active ? color + "28" : "#ffffff06"}
        stroke={color} strokeWidth={active ? 2.5 : 1}
        opacity={active ? 1 : 0.45}
        animate={processing ? { scale: [1, 1.06, 1] } : { scale: 1 }}
        transition={{ duration: 0.6, repeat: processing ? Infinity : 0 }}
        style={{ transformOrigin: `${x}px ${y}px` }}
      />
      {processing && (
        <motion.rect
          x={x - 54} y={y - 46} width={108} height={92} rx={14}
          fill="none" stroke={color} strokeWidth={3} opacity={0}
          animate={{ opacity: [0, 0.6, 0], scale: [1, 1.12, 1.2] }}
          transition={{ duration: 1.2, repeat: Infinity }}
          style={{ transformOrigin: `${x}px ${y}px` }}
        />
      )}
      <text x={x} y={y - 16} textAnchor="middle" fontSize={26}>{icon}</text>
      <text x={x} y={y + 8}  textAnchor="middle" fontSize={12} fontWeight="700" fill={active ? color : "#9ca3af"}>{label}</text>
      <text x={x} y={y + 24} textAnchor="middle" fontSize={10} fill="#6b7280">{desc}</text>
    </g>
  );
}

// ─── Log entry ────────────────────────────────────────────────────────────────
function LogEntry({ entry, index }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.35 }}
      style={{
        display: "flex", alignItems: "flex-start", gap: 8,
        padding: "6px 10px", borderRadius: 8,
        background: index === 0 ? entry.color + "18" : "transparent",
        borderLeft: `3px solid ${index === 0 ? entry.color : "transparent"}`,
        marginBottom: 4,
      }}
    >
      <span style={{ color: "#4b5563", fontSize: 10, fontFamily: "monospace", minWidth: 44, paddingTop: 1 }}>
        {entry.time}
      </span>
      <div>
        <span style={{ color: entry.color, fontSize: 11, fontWeight: 700 }}>{entry.label}</span>
        <span style={{ color: "#6b7280", fontSize: 11, marginLeft: 6 }}>{entry.detail}</span>
        <span style={{ color: "#374151", fontSize: 10, marginLeft: 6, fontFamily: "monospace" }}>
          +{entry.ms}ms
        </span>
      </div>
    </motion.div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function ApiFlowAnimation() {
  const [scenarioKey, setScenarioKey] = useState("pizza");
  const [step, setStep] = useState(-1);       // -1 = idle
  const [paused, setPaused] = useState(false);
  const [logs, setLogs] = useState([]);
  const [totalMs, setTotalMs] = useState(0);
  const [done, setDone] = useState(false);
  const timerRef = useRef(null);
  const logRef = useRef(null);

  const scenario = SCENARIOS[scenarioKey];
  const steps = scenario.steps;
  const running = step >= 0 && !done;

  // advance steps
  useEffect(() => {
    if (step < 0 || paused || done) return;
    timerRef.current = setTimeout(() => {
      const s = steps[step];
      const now = new Date();
      const timeStr = `${String(now.getMinutes()).padStart(2,"0")}:${String(now.getSeconds()).padStart(2,"0")}.${String(now.getMilliseconds()).slice(0,2)}`;
      setLogs(prev => [{ ...s, time: timeStr }, ...prev].slice(0, 20));
      setTotalMs(prev => prev + s.ms);
      if (step < steps.length - 1) {
        setStep(s2 => s2 + 1);
      } else {
        setDone(true);
      }
    }, STEP_DURATION);
    return () => clearTimeout(timerRef.current);
  }, [step, paused, done, steps]);

  // scroll log to top
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = 0;
  }, [logs]);

  function trigger() {
    clearTimeout(timerRef.current);
    setStep(0);
    setLogs([]);
    setTotalMs(0);
    setDone(false);
    setPaused(false);
  }

  function reset() {
    clearTimeout(timerRef.current);
    setStep(-1);
    setLogs([]);
    setTotalMs(0);
    setDone(false);
    setPaused(false);
  }

  const activeStep = step >= 0 && step < steps.length ? steps[step] : null;
  const activeNodes = new Set(activeStep && !done ? [activeStep.from, activeStep.to] : []);
  const processingNode = activeStep && !done ? activeStep.to : -1;

  return (
    <div style={{
      minHeight: "100vh",
      background: "linear-gradient(135deg, #0a0818 0%, #130d2e 50%, #0a0818 100%)",
      display: "flex", flexDirection: "column", alignItems: "center",
      fontFamily: "system-ui, sans-serif", padding: "32px 16px", gap: 24,
    }}>

      {/* ── Title ── */}
      <motion.div initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} style={{ textAlign: "center" }}>
        <h1 style={{ color: "#fff", fontSize: 26, fontWeight: 700, margin: 0, letterSpacing: -0.5 }}>
          API Request Flow Visualizer
        </h1>
        <p style={{ color: "#6b7280", fontSize: 13, marginTop: 6 }}>
          Pick a scenario, trigger a request, and watch data travel through the stack
        </p>
      </motion.div>

      {/* ── Scenario picker ── */}
      <div style={{ display: "flex", gap: 10 }}>
        {Object.entries(SCENARIOS).map(([key, sc]) => (
          <motion.button
            key={key}
            whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.96 }}
            onClick={() => { setScenarioKey(key); reset(); }}
            style={{
              padding: "8px 18px", borderRadius: 999, fontSize: 13, fontWeight: 600,
              cursor: "pointer", border: "1px solid",
              borderColor: scenarioKey === key ? "#8b5cf6" : "#374151",
              background: scenarioKey === key ? "#8b5cf622" : "transparent",
              color: scenarioKey === key ? "#c4b5fd" : "#9ca3af",
              transition: "all 0.2s",
            }}
          >
            {sc.label}
          </motion.button>
        ))}
      </div>

      {/* ── Browser mock + trigger ── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
        style={{
          background: "#1a1a2e", border: "1px solid #2e2e4a", borderRadius: 14,
          padding: "12px 20px", display: "flex", alignItems: "center", gap: 14,
          width: "100%", maxWidth: 760,
        }}
      >
        {/* browser dots */}
        <div style={{ display: "flex", gap: 5 }}>
          {["#ff5f57","#febc2e","#28c840"].map(c => (
            <div key={c} style={{ width: 10, height: 10, borderRadius: "50%", background: c }} />
          ))}
        </div>
        {/* fake URL bar */}
        <div style={{
          flex: 1, background: "#0f0f1e", borderRadius: 8, padding: "6px 12px",
          fontSize: 12, fontFamily: "monospace", color: "#9ca3af",
          border: "1px solid #2e2e4a",
        }}>
          <span style={{ color: "#4ade80" }}>https://</span>
          <span style={{ color: "#e2e8f0" }}>myapp.com</span>
          <span style={{ color: "#6b7280" }}> › {scenario.userAction}</span>
        </div>
        {/* trigger button */}
        <motion.button
          whileHover={{ scale: 1.06 }} whileTap={{ scale: 0.94 }}
          onClick={trigger}
          disabled={running}
          style={{
            padding: "8px 20px", borderRadius: 8, fontSize: 13, fontWeight: 700,
            cursor: running ? "not-allowed" : "pointer",
            background: running ? "#374151" : "linear-gradient(135deg, #6366f1, #8b5cf6)",
            color: running ? "#6b7280" : "#fff", border: "none",
            boxShadow: running ? "none" : "0 0 20px #6366f155",
            transition: "all 0.2s",
          }}
        >
          {running ? "⏳ Sending…" : done ? "🔁 Retry" : "▶ Send Request"}
        </motion.button>
        {/* pause/play */}
        {running && (
          <motion.button
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            whileTap={{ scale: 0.94 }}
            onClick={() => setPaused(p => !p)}
            style={{
              padding: "8px 14px", borderRadius: 8, fontSize: 13,
              cursor: "pointer", background: "#1f2937",
              color: "#e5e7eb", border: "1px solid #374151",
            }}
          >
            {paused ? "▶" : "⏸"}
          </motion.button>
        )}
      </motion.div>

      {/* ── Main content: diagram + log ── */}
      <div style={{ display: "flex", gap: 16, width: "100%", maxWidth: 1060, alignItems: "flex-start" }}>

        {/* SVG diagram */}
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
          style={{
            background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)",
            borderRadius: 20, padding: 8, flex: "0 0 auto", overflow: "hidden",
          }}
        >
          <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ maxWidth: "100%", display: "block" }}>
            <defs>
              <filter id="glow">
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
              </filter>
            </defs>

            {steps.map((s, i) => (
              <Packet
                key={i} from={s.from} to={s.to} label={s.label}
                color={s.color} dir={s.dir}
                active={!done && i === step}
              />
            ))}

            {NODES.map((n, i) => (
              <Node
                key={n.id} x={NODE_POS[i].x} y={NODE_POS[i].y}
                icon={n.icon} label={n.label} desc={n.desc} color={n.color}
                active={activeNodes.has(i)}
                processing={processingNode === i}
              />
            ))}
          </svg>
        </motion.div>

        {/* Right panel */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>

          {/* Current step card */}
          <AnimatePresence mode="wait">
            {activeStep && !done ? (
              <motion.div
                key={step}
                initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.35 }}
                style={{
                  background: activeStep.color + "18",
                  border: `1px solid ${activeStep.color}44`,
                  borderRadius: 14, padding: "14px 18px",
                }}
              >
                <div style={{ color: activeStep.color, fontSize: 13, fontWeight: 700, marginBottom: 4 }}>
                  Step {step + 1} / {steps.length}
                </div>
                <div style={{ color: "#e2e8f0", fontSize: 15, fontWeight: 600 }}>{activeStep.label}</div>
                <div style={{ color: "#9ca3af", fontSize: 12, marginTop: 4 }}>{activeStep.detail}</div>
                <div style={{ color: "#6b7280", fontSize: 11, marginTop: 6, fontFamily: "monospace" }}>
                  {NODES[activeStep.from].label} → {NODES[activeStep.to].label} · ~{activeStep.ms}ms
                </div>
                {paused && (
                  <div style={{ color: "#fbbf24", fontSize: 11, marginTop: 6 }}>⏸ Paused</div>
                )}
              </motion.div>
            ) : done ? (
              <motion.div
                key="done"
                initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
                style={{
                  background: "#10b98118", border: "1px solid #10b98144",
                  borderRadius: 14, padding: "14px 18px", textAlign: "center",
                }}
              >
                <div style={{ fontSize: 24, marginBottom: 6 }}>✅</div>
                <div style={{ color: "#34d399", fontSize: 15, fontWeight: 700 }}>Request Complete!</div>
                <div style={{ color: "#6b7280", fontSize: 12, marginTop: 4 }}>
                  Total round-trip: <span style={{ color: "#a7f3d0", fontFamily: "monospace" }}>{totalMs}ms</span>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="idle"
                initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                style={{
                  background: "#ffffff06", border: "1px solid #ffffff10",
                  borderRadius: 14, padding: "14px 18px", textAlign: "center",
                  color: "#4b5563", fontSize: 13,
                }}
              >
                Press <strong style={{ color: "#8b5cf6" }}>Send Request</strong> to start the simulation
              </motion.div>
            )}
          </AnimatePresence>

          {/* Progress bar */}
          <div style={{ background: "#1f2937", borderRadius: 999, height: 6, overflow: "hidden" }}>
            <motion.div
              animate={{ width: step >= 0 ? `${((step + (done ? 1 : 0)) / steps.length) * 100}%` : "0%" }}
              transition={{ duration: 0.5 }}
              style={{ height: "100%", background: "linear-gradient(90deg, #6366f1, #a855f7, #ec4899)", borderRadius: 999 }}
            />
          </div>

          {/* Network log */}
          <div style={{
            background: "#0d0d1a", border: "1px solid #1f2937",
            borderRadius: 14, overflow: "hidden", flex: 1,
          }}>
            <div style={{
              padding: "8px 14px", borderBottom: "1px solid #1f2937",
              display: "flex", alignItems: "center", gap: 8,
            }}>
              <div style={{ width: 8, height: 8, borderRadius: "50%", background: logs.length ? "#4ade80" : "#374151" }} />
              <span style={{ color: "#6b7280", fontSize: 11, fontFamily: "monospace" }}>Network Log</span>
              {totalMs > 0 && (
                <span style={{ marginLeft: "auto", color: "#4b5563", fontSize: 10, fontFamily: "monospace" }}>
                  {totalMs}ms total
                </span>
              )}
            </div>
            <div ref={logRef} style={{ padding: "8px 6px", maxHeight: 240, overflowY: "auto" }}>
              {logs.length === 0 ? (
                <div style={{ color: "#374151", fontSize: 11, textAlign: "center", padding: "20px 0", fontFamily: "monospace" }}>
                  Waiting for request…
                </div>
              ) : (
                logs.map((entry, i) => <LogEntry key={i} entry={entry} index={i} />)
              )}
            </div>
          </div>

          {/* Step dots */}
          <div style={{ display: "flex", gap: 6, justifyContent: "center" }}>
            {steps.map((s, i) => (
              <motion.div
                key={i}
                animate={{
                  scale: i === step ? 1.5 : 1,
                  background: i < step || done ? s.color : i === step ? s.color : "#1f2937",
                  opacity: i === step ? 1 : i < step || done ? 0.7 : 0.3,
                }}
                transition={{ duration: 0.3 }}
                style={{ width: 8, height: 8, borderRadius: "50%" }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
