import { useState, useEffect, useRef } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";

const EARN_CATS = [
  { id: "study",    label: "Study",    icon: "📚", color: "#4ade80" },
  { id: "work",     label: "Work",     icon: "💼", color: "#60a5fa" },
  { id: "workout",  label: "Workout",  icon: "🏋️", color: "#f97316" },
  { id: "exercise", label: "Exercise", icon: "🏃", color: "#a78bfa" },
];

const LEISURE_CATS = [
  { id: "social",   label: "Social Media", icon: "📱", color: "#f43f5e" },
  { id: "gaming",   label: "Gaming",       icon: "🎮", color: "#8b5cf6" },
  { id: "tv",       label: "TV / Stream",  icon: "📺", color: "#ec4899" },
  { id: "browsing", label: "Browsing",     icon: "🌐", color: "#f59e0b" },
  { id: "other",    label: "Other",        icon: "☕", color: "#94a3b8" },
];

const DAILY_GOALS = [60, 90, 120, 150, 180, 240];
const LS_KEY = "timebankv2";
const DAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

function nowSec() { return Math.floor(Date.now() / 1000); }

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function weekKey(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() - offsetDays);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function fmtShort(s) {
  if (s <= 0) return "0m";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function fmtLong(s) {
  if (s <= 0) return "00m 00s";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0
    ? `${h}h ${String(m).padStart(2,"0")}m`
    : `${String(m).padStart(2,"0")}m ${String(sec).padStart(2,"0")}s`;
}

function load() {
  try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch { return {}; }
}
function save(obj) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(obj)); } catch {}
}

export default function TimeBank() {
  const [tab, setTab] = useState("earn");
  const [bank, setBank]       = useState(0);
  const [spent, setSpent]     = useState(0);
  const [log, setLog]         = useState([]);
  const [goal, setGoal]       = useState(120);
  const [weekMap, setWeekMap] = useState({});
  const [earnSess, setEarnSess]       = useState(null);
  const [leisureSess, setLeisureSess] = useState(null);
  const [tick, setTick] = useState(0);
  const tickRef = useRef(null);
  const [showCorrect, setShowCorrect] = useState(false);
  const [correctHr, setCorrectHr]     = useState("");
  const [correctMin, setCorrectMin]   = useState("");
  const [correctErr, setCorrectErr]   = useState("");

  useEffect(() => {
    const s = load();
    if (s.bank    != null) setBank(s.bank);
    if (s.spent   != null) setSpent(s.spent);
    if (s.log     != null) setLog(s.log);
    if (s.goal    != null) setGoal(s.goal);
    if (s.weekMap != null) setWeekMap(s.weekMap);
    if (s.earnSess)    setEarnSess(s.earnSess);
    if (s.leisureSess) setLeisureSess(s.leisureSess);
  }, []);

  useEffect(() => {
    tickRef.current = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(tickRef.current);
  }, []);

  const earnedLive = earnSess    ? Math.max(0, nowSec() - earnSess.startTs)    : 0;
  const spentLive  = leisureSess ? Math.max(0, nowSec() - leisureSess.startTs) : 0;
  const available  = Math.max(0, (bank + earnedLive) - (spent + spentLive));

  useEffect(() => {
    if (leisureSess && available <= 0) _stopLeisure(); // eslint-disable-line
  }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    save({ bank, spent, log, goal, weekMap, earnSess, leisureSess });
  }, [bank, spent, log, goal, weekMap, earnSess, leisureSess]);

  const today         = todayKey();
  const todayEarned   = (weekMap[today]?.earned || 0) + earnedLive;
  const todayGoalSecs = goal * 60;
  const todayPct      = Math.min(100, (todayEarned / todayGoalSecs) * 100);

  const chartData = Array.from({ length: 7 }, (_, i) => {
    const key  = weekKey(6 - i);
    const d    = new Date(); d.setDate(d.getDate() - (6 - i));
    const base  = weekMap[key]?.earned || 0;
    const bonus = (i === 6 && earnSess) ? earnedLive : 0;
    return { day: DAYS[d.getDay()], earned: Math.round((base + bonus) / 60) };
  });

  function startEarn(catId) {
    if (earnSess) return;
    setEarnSess({ catId, startTs: nowSec() });
  }

  function stopEarn() {
    if (!earnSess) return;
    const secs = Math.max(0, nowSec() - earnSess.startTs);
    const cat  = EARN_CATS.find(c => c.id === earnSess.catId);
    setBank(b => b + secs);
    setWeekMap(wm => {
      const prev = wm[today] || { earned: 0, spent: 0 };
      return { ...wm, [today]: { ...prev, earned: prev.earned + secs } };
    });
    setLog(l => [{ type:"earn", cat:cat.label, icon:cat.icon, color:cat.color,
                   secs, ts:Date.now() }, ...l.slice(0,99)]);
    setEarnSess(null);
  }

  function openCorrect() {
    if (!earnSess) return;
    const n = new Date();
    setCorrectHr(String(n.getHours()).padStart(2,"0"));
    setCorrectMin(String(n.getMinutes()).padStart(2,"0"));
    setCorrectErr("");
    setShowCorrect(true);
  }

  function applyCorrection() {
    if (!earnSess) return;
    const hr  = parseInt(correctHr,  10);
    const min = parseInt(correctMin, 10);
    if (isNaN(hr) || isNaN(min) || hr < 0 || hr > 23 || min < 0 || min > 59) {
      setCorrectErr("Enter a valid time (HH and MM)."); return;
    }
    const startDate = new Date(earnSess.startTs * 1000);
    const endDate   = new Date();
    endDate.setHours(hr, min, 0, 0);
    if (endDate <= startDate) {
      setCorrectErr("End time must be after the session started."); return;
    }
    if (endDate > new Date()) {
      setCorrectErr("End time cannot be in the future."); return;
    }
    const correctedSecs = Math.floor((endDate - startDate) / 1000);
    const newStartTs    = nowSec() - correctedSecs;
    setEarnSess(s => ({ ...s, startTs: newStartTs }));
    setShowCorrect(false);
    setCorrectErr("");
  }

  function startLeisure(catId) {
    if (leisureSess || available <= 0) return;
    setLeisureSess({ catId, startTs: nowSec() });
  }

  function _stopLeisure() {
    if (!leisureSess) return;
    const raw  = nowSec() - leisureSess.startTs;
    const secs = Math.min(raw, Math.max(0, (bank + earnedLive) - spent));
    const cat  = LEISURE_CATS.find(c => c.id === leisureSess.catId);
    if (secs > 0) {
      setSpent(s => s + secs);
      setWeekMap(wm => {
        const prev = wm[today] || { earned: 0, spent: 0 };
        return { ...wm, [today]: { ...prev, spent: prev.spent + secs } };
      });
      setLog(l => [{ type:"spend", cat:cat.label, icon:cat.icon, color:cat.color,
                     secs, ts:Date.now() }, ...l.slice(0,99)]);
    }
    setLeisureSess(null);
  }

  function resetAll() {
    if (!window.confirm("Reset ALL data? This cannot be undone.")) return;
    setBank(0); setSpent(0); setLog([]); setWeekMap({});
    setEarnSess(null); setLeisureSess(null);
  }

  const activeCat     = EARN_CATS.find(c    => c.id === earnSess?.catId);
  const activeLeisure = LEISURE_CATS.find(c => c.id === leisureSess?.catId);
  const balancePct    = (bank + earnedLive) > 0
    ? Math.max(2, (available / (bank + earnedLive)) * 100) : 0;

  return (
    <div style={{ minHeight:"100vh", background:"#080810", fontFamily:"'DM Mono',monospace",
                  color:"#ddd8cc", display:"flex", flexDirection:"column",
                  alignItems:"center", padding:"20px 16px 60px" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@300;400;500&family=Syne:wght@700;800&display=swap');
        *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:.5}}
        @keyframes blink{50%{opacity:0}}
        @keyframes slideIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
        @keyframes shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
        .pulse{animation:pulse 2s ease-in-out infinite}
        .blink{animation:blink 1s step-end infinite}
        .slide-in{animation:slideIn .25s ease forwards}
        .shimmer{
          background:linear-gradient(90deg,#4ade80 0%,#60a5fa 50%,#4ade80 100%);
          background-size:200% 100%;
          animation:shimmer 2s linear infinite;
        }
        .tab{background:none;border:none;cursor:pointer;font-family:'DM Mono',monospace;
             font-size:11px;letter-spacing:.15em;color:#333;padding:10px 14px;
             border-bottom:2px solid transparent;transition:all .2s}
        .tab.on{color:#ddd8cc;border-bottom-color:#4ade80}
        .tab:hover:not(.on){color:#666}
        .ecat{border:1px solid #1a1a28;background:#0d0d1a;border-radius:14px;
              padding:18px 10px;cursor:pointer;display:flex;flex-direction:column;
              align-items:center;gap:10px;transition:all .2s;font-family:inherit;color:#ddd8cc}
        .ecat:hover:not(:disabled){transform:translateY(-3px);border-color:#252535}
        .ecat:disabled{opacity:.25;cursor:not-allowed}
        .lcat{border:1px solid #1a1a28;background:#0d0d1a;border-radius:14px;
              padding:14px 8px;cursor:pointer;display:flex;flex-direction:column;
              align-items:center;gap:8px;transition:all .2s;font-family:inherit;color:#ddd8cc}
        .lcat:hover:not(:disabled){transform:translateY(-2px);border-color:#252535}
        .lcat:disabled{opacity:.2;cursor:not-allowed}
        .bigbtn{border:none;border-radius:14px;padding:16px;font-family:'Syne',sans-serif;
                font-size:16px;letter-spacing:.06em;cursor:pointer;transition:all .2s;width:100%}
        .bigbtn:hover:not(:disabled){transform:scale(1.02)}
        .bigbtn:active:not(:disabled){transform:scale(.98)}
        .bigbtn:disabled{opacity:.3;cursor:not-allowed}
        .gchip{border:1px solid #1a1a28;background:#0d0d1a;border-radius:20px;
               padding:6px 14px;cursor:pointer;font-family:inherit;font-size:11px;
               color:#444;transition:all .2s}
        .gchip.sel{border-color:#4ade8055;color:#4ade80;background:#091409}
        .gchip:hover{color:#999}
        ::-webkit-scrollbar{width:3px}
        ::-webkit-scrollbar-track{background:transparent}
        ::-webkit-scrollbar-thumb{background:#1a1a28;border-radius:2px}
      `}</style>

      {/* Header */}
      <div style={{ width:"100%", maxWidth:480, marginBottom:18 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
          <div>
            <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:800, fontSize:32,
                          color:"#fff", letterSpacing:".02em", lineHeight:1 }}>Time Bank</div>
            <div style={{ fontSize:10, color:"#252535", letterSpacing:".2em", marginTop:5 }}>
              EARN FIRST · SPEND AFTER
            </div>
          </div>
          <button onClick={resetAll}
                  style={{ background:"none", border:"none", color:"#1e1e2e", cursor:"pointer",
                           fontSize:10, letterSpacing:".1em", fontFamily:"inherit", marginTop:4 }}>
            RESET
          </button>
        </div>
      </div>

      {/* Balance Card */}
      <div style={{ width:"100%", maxWidth:480, background:"#0c0c18",
                    border:"1px solid #14141f", borderRadius:20, padding:20, marginBottom:14 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:18 }}>
          <div>
            <div style={{ fontSize:10, color:"#252535", letterSpacing:".18em", marginBottom:5 }}>AVAILABLE</div>
            <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:800, fontSize:50,
                          color: available > 0 ? "#4ade80" : "#ef4444",
                          textShadow: available > 0 ? "0 0 30px #4ade8044" : "0 0 30px #ef444444",
                          lineHeight:1 }}>
              {fmtShort(available)}
            </div>
          </div>
          <div style={{ textAlign:"right", paddingTop:2 }}>
            <div style={{ fontSize:9, color:"#252535", letterSpacing:".14em" }}>TOTAL EARNED</div>
            <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:700, fontSize:20, color:"#4ade8088" }}>
              {fmtShort(bank + earnedLive)}
            </div>
            <div style={{ fontSize:9, color:"#252535", letterSpacing:".14em", marginTop:8 }}>TOTAL SPENT</div>
            <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:700, fontSize:18, color:"#f9731688" }}>
              {fmtShort(spent + spentLive)}
            </div>
          </div>
        </div>

        <div style={{ background:"#0a0a14", borderRadius:999, height:5, overflow:"hidden", marginBottom:5 }}>
          <div className={balancePct > 0 ? "shimmer" : ""}
               style={{ height:"100%", borderRadius:999, width:`${balancePct}%`, transition:"width 0.8s ease" }} />
        </div>
        <div style={{ fontSize:9, color:"#1e1e2e", textAlign:"right" }}>
          {(bank + earnedLive) > 0 ? `${Math.round(balancePct)}% remaining` : "start earning to build balance"}
        </div>

        <div style={{ borderTop:"1px solid #0f0f1a", marginTop:14, paddingTop:14 }}>
          <div style={{ display:"flex", justifyContent:"space-between", marginBottom:7 }}>
            <div style={{ fontSize:10, color:"#252535", letterSpacing:".12em" }}>TODAY'S GOAL</div>
            <div style={{ fontSize:10, color: todayEarned >= todayGoalSecs ? "#4ade80" : "#333" }}>
              {fmtShort(todayEarned)} / {goal}m {todayEarned >= todayGoalSecs ? "✓" : ""}
            </div>
          </div>
          <div style={{ background:"#0a0a14", borderRadius:999, height:4, overflow:"hidden" }}>
            <div style={{ height:"100%", borderRadius:999,
                          background: todayEarned >= todayGoalSecs ? "#4ade80" : "#4ade8055",
                          width:`${todayPct}%`, transition:"width 0.6s ease" }} />
          </div>
        </div>

        {earnSess && (
          <div className="pulse slide-in"
               style={{ marginTop:14, background:"#081208",
                        border:`1px solid ${activeCat?.color}30`, borderRadius:12,
                        padding:"12px 16px", display:"flex",
                        justifyContent:"space-between", alignItems:"center" }}>
            <div style={{ display:"flex", alignItems:"center", gap:10 }}>
              <span style={{ fontSize:22 }}>{activeCat?.icon}</span>
              <div>
                <div style={{ fontSize:9, color:activeCat?.color, letterSpacing:".15em" }}>
                  EARNING · {activeCat?.label.toUpperCase()}
                </div>
                <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:700,
                              fontSize:24, color:activeCat?.color, lineHeight:1.1 }}>
                  {fmtLong(earnedLive)}
                </div>
              </div>
            </div>
            <div style={{ display:"flex", flexDirection:"column", alignItems:"flex-end", gap:8 }}>
              <div className="blink"
                   style={{ width:8, height:8, borderRadius:"50%",
                            background:activeCat?.color, boxShadow:`0 0 12px ${activeCat?.color}` }} />
              <button onClick={openCorrect}
                      style={{ background:"none", border:"1px solid #252535", borderRadius:6,
                               color:"#444", fontSize:9, letterSpacing:".1em", cursor:"pointer",
                               padding:"3px 8px", fontFamily:"inherit" }}>
                CORRECT
              </button>
            </div>
          </div>
        )}

        {leisureSess && (
          <div className="pulse slide-in"
               style={{ marginTop: earnSess ? 8 : 14, background:"#120808",
                        border:`1px solid ${activeLeisure?.color}30`, borderRadius:12,
                        padding:"12px 16px", display:"flex",
                        justifyContent:"space-between", alignItems:"center" }}>
            <div style={{ display:"flex", alignItems:"center", gap:10 }}>
              <span style={{ fontSize:22 }}>{activeLeisure?.icon}</span>
              <div>
                <div style={{ fontSize:9, color:activeLeisure?.color, letterSpacing:".15em" }}>
                  LEISURE · {activeLeisure?.label.toUpperCase()}
                </div>
                <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:700,
                              fontSize:24, color:activeLeisure?.color, lineHeight:1.1 }}>
                  {fmtLong(spentLive)}
                </div>
              </div>
            </div>
            <div style={{ textAlign:"right" }}>
              <div style={{ fontSize:9, color:"#333" }}>LEFT</div>
              <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:700, fontSize:18,
                            color: available <= 300 ? "#ef4444" : "#888" }}>
                {fmtShort(available)}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div style={{ width:"100%", maxWidth:480, display:"flex",
                    borderBottom:"1px solid #0f0f1a", marginBottom:18 }}>
        {[["earn","EARN"],["spend","SPEND"],["stats","STATS"],["log","LOG"]].map(([id, label]) => (
          <button key={id} className={`tab ${tab === id ? "on" : ""}`} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      <div style={{ width:"100%", maxWidth:480 }}>

        {/* EARN */}
        {tab === "earn" && (
          <div className="slide-in">
            <div style={{ fontSize:10, color:"#252535", letterSpacing:".15em", marginBottom:12 }}>
              CHOOSE ACTIVITY
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:14 }}>
              {EARN_CATS.map(cat => (
                <button key={cat.id} className="ecat"
                  style={ earnSess?.catId === cat.id
                    ? { borderColor:cat.color, borderWidth:2,
                        boxShadow:`0 0 20px ${cat.color}18`, background:"#091209" } : {} }
                  disabled={!!earnSess && earnSess.catId !== cat.id}
                  onClick={() => earnSess?.catId === cat.id ? null : startEarn(cat.id)}>
                  <span style={{ fontSize:30 }}>{cat.icon}</span>
                  <span style={{ fontSize:11, letterSpacing:".1em",
                                 color: earnSess?.catId === cat.id ? cat.color : "#444" }}>
                    {cat.label.toUpperCase()}
                  </span>
                  {earnSess?.catId === cat.id && (
                    <span style={{ fontFamily:"'Syne',sans-serif", fontWeight:700,
                                   fontSize:18, color:cat.color }}>
                      {fmtLong(earnedLive)}
                    </span>
                  )}
                </button>
              ))}
            </div>
            {earnSess ? (
              <button className="bigbtn" onClick={stopEarn}
                      style={{ background:"#140a0a", color:"#ef4444", border:"1px solid #2a1010" }}>
                ⏹ STOP &amp; BANK IT
              </button>
            ) : (
              <div style={{ fontSize:11, color:"#1e1e2e", textAlign:"center", padding:"14px 0" }}>
                Tap an activity to start the clock
              </div>
            )}
          </div>
        )}

        {/* SPEND */}
        {tab === "spend" && (
          <div className="slide-in">
            <div style={{ background:"#0c0c18", border:"1px solid #14141f", borderRadius:16,
                          padding:18, marginBottom:14, textAlign:"center" }}>
              <div style={{ fontSize:10, color:"#252535", letterSpacing:".15em", marginBottom:8 }}>
                LEISURE BALANCE
              </div>
              <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:800, fontSize:42,
                            color: available > 0 ? "#4ade80" : "#ef4444", lineHeight:1 }}>
                {fmtShort(available)}
              </div>
              {available === 0 && !leisureSess && (
                <div style={{ fontSize:11, color:"#ef444466", marginTop:10 }}>
                  No balance. Earn productive time first.
                </div>
              )}
            </div>
            <div style={{ fontSize:10, color:"#252535", letterSpacing:".15em", marginBottom:10 }}>
              WHAT ARE YOU DOING?
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, marginBottom:14 }}>
              {LEISURE_CATS.map(cat => (
                <button key={cat.id} className="lcat"
                  style={ leisureSess?.catId === cat.id
                    ? { borderColor:cat.color, borderWidth:2, background:"#120808" } : {} }
                  disabled={
                    (!!leisureSess && leisureSess.catId !== cat.id) ||
                    (!leisureSess && available <= 0)
                  }
                  onClick={() => {
                    if (leisureSess?.catId === cat.id) return;
                    if (!leisureSess) startLeisure(cat.id);
                  }}>
                  <span style={{ fontSize:22 }}>{cat.icon}</span>
                  <span style={{ fontSize:10, letterSpacing:".08em",
                                 color: leisureSess?.catId === cat.id ? cat.color : "#444" }}>
                    {cat.label}
                  </span>
                  {leisureSess?.catId === cat.id && (
                    <span style={{ fontFamily:"'Syne',sans-serif", fontWeight:700,
                                   fontSize:16, color:cat.color }}>
                      {fmtLong(spentLive)}
                    </span>
                  )}
                </button>
              ))}
            </div>
            {leisureSess ? (
              <button className="bigbtn" onClick={() => _stopLeisure()}
                      style={{ background:"#140a0a", color:"#f97316", border:"1px solid #2a1008" }}>
                ⏹ DONE WITH LEISURE
              </button>
            ) : (
              <div style={{ fontSize:11, color:"#1e1e2e", textAlign:"center", padding:"14px 0" }}>
                {available > 0 ? "Pick a leisure type to start spending" : "Earn time to unlock leisure"}
              </div>
            )}
          </div>
        )}

        {/* STATS */}
        {tab === "stats" && (
          <div className="slide-in">
            <div style={{ background:"#0c0c18", border:"1px solid #14141f", borderRadius:16,
                          padding:18, marginBottom:12 }}>
              <div style={{ fontSize:10, color:"#252535", letterSpacing:".15em", marginBottom:12 }}>
                DAILY PRODUCTIVE GOAL
              </div>
              <div style={{ display:"flex", flexWrap:"wrap", gap:8 }}>
                {DAILY_GOALS.map(g => (
                  <button key={g} className={`gchip ${goal === g ? "sel" : ""}`}
                          onClick={() => setGoal(g)}>{g}m</button>
                ))}
              </div>
            </div>
            <div style={{ background:"#0c0c18", border:"1px solid #14141f", borderRadius:16,
                          padding:18, marginBottom:12 }}>
              <div style={{ fontSize:10, color:"#252535", letterSpacing:".15em", marginBottom:14 }}>
                LAST 7 DAYS — PRODUCTIVE MINUTES
              </div>
              <ResponsiveContainer width="100%" height={150}>
                <BarChart data={chartData} barSize={22}>
                  <XAxis dataKey="day" tick={{ fill:"#333", fontSize:10, fontFamily:"DM Mono" }}
                         axisLine={false} tickLine={false} />
                  <YAxis hide />
                  <Tooltip
                    contentStyle={{ background:"#0e0e1a", border:"1px solid #1c1c2a",
                                    borderRadius:8, fontSize:11, fontFamily:"DM Mono", color:"#ddd8cc" }}
                    formatter={v => [`${v}m earned`, ""]}
                    labelStyle={{ color:"#555" }}
                    cursor={{ fill:"#ffffff06" }}
                  />
                  <Bar dataKey="earned" radius={[4,4,0,0]}>
                    {chartData.map((entry, i) => (
                      <Cell key={i}
                        fill={entry.earned >= goal ? "#4ade80" :
                              entry.earned > 0    ? "#4ade8044" : "#14141f"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div style={{ display:"flex", gap:14, marginTop:8, fontSize:10 }}>
                <span style={{ color:"#4ade80" }}>■ Goal met</span>
                <span style={{ color:"#4ade8044" }}>■ Partial</span>
                <span style={{ color:"#1e1e2e" }}>■ None</span>
              </div>
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
              {[
                { label:"ALL-TIME EARNED", val:fmtShort(bank + earnedLive), color:"#4ade80" },
                { label:"ALL-TIME SPENT",  val:fmtShort(spent + spentLive), color:"#f97316" },
                { label:"TODAY EARNED",    val:fmtShort(todayEarned),       color:"#60a5fa" },
                { label:"DISCIPLINE RATE",
                  val:(bank + earnedLive) > 0
                    ? `${Math.max(0,Math.round((1-(spent+spentLive)/(bank+earnedLive))*100))}%`
                    : "—",
                  color:"#a78bfa" },
              ].map(s => (
                <div key={s.label} style={{ background:"#0c0c18", border:"1px solid #14141f",
                     borderRadius:14, padding:16 }}>
                  <div style={{ fontSize:9, color:"#252535", letterSpacing:".14em", marginBottom:6 }}>
                    {s.label}
                  </div>
                  <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:700,
                                fontSize:26, color:s.color }}>{s.val}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* LOG */}
        {tab === "log" && (
          <div className="slide-in">
            <div style={{ fontSize:10, color:"#252535", letterSpacing:".15em", marginBottom:12 }}>
              SESSION HISTORY · {log.length} ENTRIES
            </div>
            {log.length === 0 && (
              <div style={{ textAlign:"center", color:"#14141f", fontSize:12, padding:"60px 0" }}>
                No sessions yet.
              </div>
            )}
            <div style={{ maxHeight:460, overflowY:"auto" }}>
              {log.map((entry, i) => (
                <div key={i} style={{ display:"flex", alignItems:"center", gap:10,
                                      padding:"10px 0", borderBottom:"1px solid #0f0f1a" }}>
                  <span style={{ fontSize:20 }}>{entry.icon}</span>
                  <div style={{ flex:1 }}>
                    <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                      <span style={{ fontSize:13 }}>{entry.cat}</span>
                      <span style={{ fontSize:10, padding:"2px 8px", borderRadius:999,
                                     background: entry.type === "earn" ? "#091409" : "#140909",
                                     color:       entry.type === "earn" ? "#4ade80" : "#f97316" }}>
                        {entry.type === "earn" ? "+" : "−"}{fmtShort(entry.secs)}
                      </span>
                    </div>
                    <div style={{ fontSize:10, color:"#1e1e2e", marginTop:3 }}>
                      {new Date(entry.ts).toLocaleTimeString([], { hour:"2-digit", minute:"2-digit" })}
                      {" · "}
                      {new Date(entry.ts).toLocaleDateString([], { month:"short", day:"numeric" })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Correction Modal */}
      {showCorrect && (
        <div style={{ position:"fixed", inset:0, background:"#000000cc", display:"flex",
                      alignItems:"center", justifyContent:"center", zIndex:100, padding:24 }}>
          <div className="slide-in"
               style={{ background:"#0c0c18", border:"1px solid #252535", borderRadius:20,
                        padding:28, width:"100%", maxWidth:360 }}>
            <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:800, fontSize:20,
                          color:"#fff", marginBottom:6 }}>Correct Session</div>
            <div style={{ fontSize:11, color:"#333", lineHeight:1.7, marginBottom:20 }}>
              Forgot to stop? Set the actual time you stopped.
              Session started at{" "}
              <span style={{ color:"#4ade80" }}>
                {new Date(earnSess.startTs * 1000).toLocaleTimeString([],
                  { hour:"2-digit", minute:"2-digit" })}
              </span>.
            </div>
            <div style={{ fontSize:10, color:"#252535", letterSpacing:".15em", marginBottom:10 }}>
              ACTUAL STOP TIME (TODAY)
            </div>
            <div style={{ display:"flex", gap:10, alignItems:"center", marginBottom:16 }}>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:9, color:"#333", letterSpacing:".12em", marginBottom:5 }}>HOUR</div>
                <input type="number" min="0" max="23" value={correctHr}
                  onChange={e => setCorrectHr(e.target.value)}
                  style={{ width:"100%", background:"#0a0a14", border:"1px solid #252535",
                           borderRadius:10, padding:"12px", fontFamily:"'Syne',sans-serif",
                           fontWeight:700, fontSize:28, color:"#ddd8cc", textAlign:"center", outline:"none" }} />
              </div>
              <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:800, fontSize:28,
                            color:"#252535", paddingTop:18 }}>:</div>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:9, color:"#333", letterSpacing:".12em", marginBottom:5 }}>MIN</div>
                <input type="number" min="0" max="59" value={correctMin}
                  onChange={e => setCorrectMin(e.target.value)}
                  style={{ width:"100%", background:"#0a0a14", border:"1px solid #252535",
                           borderRadius:10, padding:"12px", fontFamily:"'Syne',sans-serif",
                           fontWeight:700, fontSize:28, color:"#ddd8cc", textAlign:"center", outline:"none" }} />
              </div>
            </div>
            {correctErr && (
              <div style={{ fontSize:11, color:"#ef4444", marginBottom:12, lineHeight:1.5 }}>
                ⚠ {correctErr}
              </div>
            )}
            <div style={{ display:"flex", gap:10 }}>
              <button onClick={() => setShowCorrect(false)}
                      style={{ flex:1, background:"none", border:"1px solid #1a1a28",
                               borderRadius:12, padding:"12px", fontFamily:"inherit",
                               fontSize:12, color:"#333", cursor:"pointer", letterSpacing:".1em" }}>
                CANCEL
              </button>
              <button onClick={applyCorrection}
                      style={{ flex:2, background:"#091409", border:"1px solid #1a3a1a",
                               borderRadius:12, padding:"12px", fontFamily:"'Syne',sans-serif",
                               fontWeight:700, fontSize:14, color:"#4ade80", cursor:"pointer",
                               letterSpacing:".06em" }}>
                APPLY CORRECTION
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
