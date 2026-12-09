import React, { useState, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { DemoChain, EthChain, DEMO_ACCOUNTS, sha256, randomSalt, computeCommitment } from "./chain.js";

const short = (h) => (h ? h.slice(0, 10) + "…" + h.slice(-6) : "");
const when = (t) => (t ? new Date(t * 1000).toUTCString() : "-");
const download = (name, obj) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" })); a.download = name; a.click(); };

function FilePick({ onHash }) {
  const [info, setInfo] = useState(null);
  return (
    <label className="drop">
      <input type="file" onChange={async (e) => {
        const f = e.target.files[0]; if (!f) return;
        const hash = await sha256(await f.arrayBuffer());   // hashed locally; the file is never uploaded
        setInfo({ name: f.name, size: f.size, hash }); onHash(hash, f);
      }} />
      {info ? <span><b>{info.name}</b> ({info.size} bytes)<br /><code>SHA-256 {info.hash}</code></span> : <span>Choose a file to hash <b>locally in your browser</b></span>}
    </label>
  );
}

function App() {
  const store = window.localStorage;
  const [mode, setMode] = useState("demo");
  const demo = useMemo(() => new DemoChain(store), []);
  const [user, setUser] = useState("Alice");
  const [contract, setContract] = useState("");
  const [wallet, setWallet] = useState("");
  const [tab, setTab] = useState("anchor");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const chain = mode === "demo" ? demo : new EthChain(contract.trim());
  const me = mode === "demo" ? DEMO_ACCOUNTS[user] : wallet;
  const say = (kind, text) => setMsg({ kind, text });
  const run = (fn) => async (...a) => { setBusy(true); setMsg(null); try { await fn(...a); } catch (e) { say("err", e.message); } setBusy(false); };

  // Anchor
  const [fh, setFh] = useState(""); const [cert, setCert] = useState(null);
  const doAnchor = run(async () => {
    if (!fh) throw new Error("Choose a file first.");
    if (!me) throw new Error("Connect a wallet first.");
    const salt = randomSalt(); const commitment = await computeCommitment(fh, salt, me);
    const tx = await chain.anchor(me, commitment);
    const c = { network: mode === "demo" ? "demo-ledger (simulated)" : "sepolia", contract: mode === "demo" ? "n/a" : contract.trim(), owner: me, commitment, txHash: tx.txHash, block: tx.block, timestamp: tx.timestamp, PRIVATE_opening: { fileHash: fh, salt } };
    setCert(c); say("ok", "Anchored. Download and KEEP the certificate: it holds the salt you need to prove ownership later.");
  });

  // Verify
  const [vh, setVh] = useState(""); const [vsalt, setVsalt] = useState(""); const [vowner, setVowner] = useState(""); const [vres, setVres] = useState(null);
  const doVerify = run(async () => {
    const owner = vowner || me; if (!vh || !vsalt || !owner) throw new Error("File, salt and owner address are required.");
    setVres({ ...(await chain.verify(owner, vh, vsalt)), owner });
  });
  const loadCert = async (e) => { const f = e.target.files[0]; if (!f) return; const j = JSON.parse(await f.text()); setVsalt(j.PRIVATE_opening.salt); setVowner(j.owner); say("ok", "Certificate loaded. Now choose the original file."); };

  const doReveal = run(async () => { if (!vh || !vsalt) throw new Error("File and salt required."); await chain.reveal(me, vh, vsalt); say("ok", "Opening published on-chain (file hash + salt only; never the file)."); });

  return (
    <div className="wrap">
      <h1>Block Rights <small>zero-disclosure proof of prior possession</small></h1>
      <div className="bar">
        <select value={mode} onChange={(e) => { setMode(e.target.value); setMsg(null); setCert(null); }}>
          <option value="demo">Demo ledger (simulated, no wallet)</option>
          <option value="sepolia">Sepolia testnet (MetaMask)</option>
        </select>
        {mode === "demo" ? (<>
          <select value={user} onChange={(e) => setUser(e.target.value)}>{Object.keys(DEMO_ACCOUNTS).map((k) => <option key={k}>{k}</option>)}</select>
          <button onClick={() => { demo.reset(); say("ok", "Demo ledger reset."); }}>Reset ledger</button>
        </>) : (<>
          <input placeholder="Deployed contract address 0x…" value={contract} onChange={(e) => setContract(e.target.value)} />
          <button onClick={run(async () => setWallet(await new EthChain(contract).connect()))}>{wallet ? short(wallet) : "Connect wallet"}</button>
        </>)}
      </div>
      <p className="who">Acting as <code>{me || "(not connected)"}</code>{mode === "demo" && <span className="badge">SIMULATED</span>}</p>
      <div className="tabs">{["anchor", "verify"].map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => { setTab(t); setMsg(null); }}>{t === "anchor" ? "1. Anchor a file" : "2. Prove / verify"}</button>)}</div>

      {tab === "anchor" && <section>
        <FilePick onHash={setFh} />
        <button className="primary" disabled={busy || !fh} onClick={doAnchor}>Anchor commitment</button>
        {cert && <div className="card"><h3>Ownership certificate</h3>
          <dl><dt>Commitment</dt><dd><code>{cert.commitment}</code></dd><dt>Owner</dt><dd><code>{cert.owner}</code></dd><dt>Block</dt><dd>{cert.block}</dd><dt>Timestamp</dt><dd>{when(cert.timestamp)}</dd><dt>Tx</dt><dd><code>{short(cert.txHash)}</code></dd></dl>
          <button onClick={() => download("block-rights-certificate.json", cert)}>Download certificate (keep private)</button></div>}
      </section>}

      {tab === "verify" && <section>
        <label className="lbl">Load certificate (fills salt + owner) <input type="file" accept=".json" onChange={loadCert} /></label>
        <FilePick onHash={setVh} />
        <input placeholder="Salt 0x…" value={vsalt} onChange={(e) => setVsalt(e.target.value)} />
        <input placeholder={`Claimed owner (default: ${short(me) || "connected account"})`} value={vowner} onChange={(e) => setVowner(e.target.value)} />
        <div className="row"><button className="primary" disabled={busy} onClick={doVerify}>Verify possession</button><button disabled={busy} onClick={doReveal}>Publish opening on-chain (optional)</button></div>
        {vres && <div className={"card " + (vres.valid ? "good" : "bad")}>{vres.valid ? <><h3>VALID: possession proven</h3><p>This file was anchored by <code>{short(vres.owner)}</code> no later than <b>{when(vres.timestamp)}</b>.</p></> : <><h3>NOT VALID</h3><p>No record matches this file, salt and owner.</p></>}</div>}
      </section>}

      {msg && <div className={"msg " + msg.kind}>{msg.text}</div>}
      <footer>Prototype for coursework. Files are hashed in your browser and never uploaded. Use synthetic data only.</footer>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
