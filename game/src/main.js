// BotArena screens: Arena (live duel), Replay, Leaderboard, Version
// comparison and the Developer page. Every screen is driven by the real
// duel engine in duel-engine.js — nothing here is hard-coded results.
import { runDuel, runLeague } from './duel-engine.js';
import { ALL_BOTS, REFERENCE_BOTS, botByName } from './reference-bots.js';
import { BOT_INTERFACE_DOC } from './bot-interface.js';
import { exportDuelLogJson, importDuelLogJson, downloadDuelLog } from './duel-log-export-import.js';

const app = document.getElementById('app');
const LEAGUE_SEEDS = [11, 42, 137];
const COMPARE_SEEDS = [5, 23, 71];

const state = {
  screen: 'arena',
  botA: 'Taktik', botB: 'Sprint', seed: 42,
  log: null, step: 0, playing: false, timer: null,
  replayLog: null, replayStep: 0,
  compareX: 'Taktik', compareY: 'Taktik v2',
};

function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function botOptions(selected) {
  return ALL_BOTS.map((b) => `<option ${b.name === selected ? 'selected' : ''}>${esc(b.name)}</option>`).join('');
}
function allRows(log) {
  // Flatten both playings into one 60-step timeline with seat names attached.
  const rows = [];
  log.playings.forEach((playing, p) => {
    playing.rows.forEach((row) => rows.push({ ...row, playing: p + 1, seats: playing.seats }));
  });
  return rows;
}
function seedHashBar(log) {
  return `<div class="seedhash">
    <div><div class="k">Seed</div><div class="v">${log.seed}</div></div>
    <div><div class="k">Duel-log hash</div><div class="v hash">${log.hash}</div></div>
    <div><div class="k">Duel</div><div class="v" style="font-size:30px">${esc(log.botA)} vs ${esc(log.botB)}</div></div>
    <div style="margin-left:auto"><div class="k">Total</div>
    <div class="v" style="font-size:34px">${log.totalA} – ${log.totalB}</div></div>
  </div>`;
}
function rulesLine() {
  return `<p class="rules"><b>Rules:</b> 30 delivery orders, played twice with seats swapped.
  Each bot starts each playing with <b>24 capacity</b>. Cost is <b>3 points per unit</b>; a valid bid is
  above cost, at or below the ceiling, with capacity to spare. Lowest valid bid wins and earns
  bid − cost. <b>Equal bids: seat 1 wins</b> (fixed seat priority). No valid bid: the order goes to nobody.
  Same seed + same bots = exactly the same duel log, hash included.</p>`;
}

function duelStage(log, step) {
  const rows = allRows(log);
  const shown = rows.slice(0, step);
  const cur = rows[Math.min(step, rows.length) - 1] || null;
  const next = rows[step] || null;
  const focus = cur || next;
  const seats = focus ? focus.seats : log.playings[0].seats;
  // Running totals per bot name across both playings up to the step shown.
  const totals = { [log.botA]: 0, [log.botB]: 0 };
  const caps = { [seats[0]]: 24, [seats[1]]: 24 };
  for (const r of shown) {
    if (r.winnerSeat > 0) totals[r.seats[r.winnerSeat - 1]] += r.profit;
  }
  if (cur) { caps[cur.seats[0]] = cur.capacityAfter[0]; caps[cur.seats[1]] = cur.capacityAfter[1]; }
  const card = (seatIdx) => {
    const name = seats[seatIdx];
    const bid = cur && cur.seats[seatIdx] === name ? cur.bids[seatIdx] : null;
    const won = cur && cur.winnerSeat === seatIdx + 1;
    return `<div class="botcard s${seatIdx + 1} ${won ? 'winner' : ''}">
      <div class="seatlab">Seat ${seatIdx + 1}${seatIdx === 0 ? ' · wins ties' : ''}</div>
      <div class="botname">${esc(name)}</div>
      <div class="bigscore">${totals[name]}</div>
      <div class="bidline">${cur ? (bid === null ? 'passed' : `bid ${bid}`) + (won ? ` · won +${cur.profit}` : '') : 'ready'}</div>
      <div class="capbar"><i style="width:${(caps[name] / 24) * 100}%"></i></div>
      <div class="caplab">capacity left ${caps[name]} / 24</div>
    </div>`;
  };
  const mid = focus ? `<div class="midcard">
      <div class="ord">Playing ${focus.playing} of 2 · Order ${focus.order} / 30</div>
      <div class="size">${focus.size} units</div>
      <div class="ceil">ceiling ${focus.ceiling} · cost ${focus.cost}</div>
      <div class="caplab">step ${step} / 60</div>
    </div>` : '';
  const tableRows = shown.slice(-12).map((r) => `<tr class="${r === cur ? 'now' : ''}">
    <td>P${r.playing} #${r.order}</td><td>${r.size}</td><td>${r.ceiling}</td>
    <td>${r.bids[0] ?? 'pass'}</td><td>${r.bids[1] ?? 'pass'}</td>
    <td class="${r.winnerSeat ? 'w' + r.winnerSeat : 'w0'}">${r.winnerSeat ? esc(r.seats[r.winnerSeat - 1]) : 'nobody'}</td>
    <td>${r.profit ? '+' + r.profit : '0'}</td>
    <td>${r.capacityAfter[0]} / ${r.capacityAfter[1]}</td>
    <td>${r.scoreAfter[0]} / ${r.scoreAfter[1]}</td></tr>`).join('');
  return `${seedHashBar(log)}
  <div class="versus">${card(0)}${mid}${card(1)}</div>
  <div class="why">${cur ? esc(cur.why) : 'Press play or step to reveal the first sealed bids.'}</div>
  <table><tr><th>Order</th><th>Size</th><th>Ceiling</th><th>Seat 1 bid</th><th>Seat 2 bid</th>
  <th>Winner</th><th>Profit</th><th>Capacity</th><th>Score</th></tr>${tableRows}</table>`;
}

function renderArena() {
  if (!state.log) state.log = runDuel(botByName(state.botA), botByName(state.botB), state.seed);
  app.innerHTML = `
  <div class="controls">
    <label>Bot A <select id="botA">${botOptions(state.botA)}</select></label>
    <label>Bot B <select id="botB">${botOptions(state.botB)}</select></label>
    <label>Seed <input id="seed" type="number" value="${state.seed}" style="width:130px"></label>
    <button class="btn" id="newDuel">New duel</button>
    <button class="btn ghost" id="back">◀ Step back</button>
    <button class="btn" id="play">${state.playing ? 'Pause' : 'Play'}</button>
    <button class="btn ghost" id="fwd">Step forward ▶</button>
    <button class="btn ghost" id="exportBtn">Export log JSON</button>
  </div>
  ${duelStage(state.log, state.step)}
  ${rulesLine()}`;
  const restart = () => {
    state.botA = document.getElementById('botA').value;
    state.botB = document.getElementById('botB').value;
    state.seed = Number(document.getElementById('seed').value) || 0;
    state.log = runDuel(botByName(state.botA), botByName(state.botB), state.seed);
    state.step = 0; stopPlay(); renderArena();
  };
  document.getElementById('newDuel').onclick = restart;
  document.getElementById('botA').onchange = restart;
  document.getElementById('botB').onchange = restart;
  document.getElementById('back').onclick = () => { state.step = Math.max(0, state.step - 1); renderArena(); };
  document.getElementById('fwd').onclick = () => { state.step = Math.min(60, state.step + 1); renderArena(); };
  document.getElementById('play').onclick = () => (state.playing ? (stopPlay(), renderArena()) : startPlay());
  document.getElementById('exportBtn').onclick = () => downloadDuelLog(state.log);
}
function startPlay() {
  state.playing = true;
  state.timer = setInterval(() => {
    if (state.step >= 60) { stopPlay(); renderArena(); return; }
    state.step += 1; renderArena();
  }, 650);
  renderArena();
}
function stopPlay() { state.playing = false; if (state.timer) clearInterval(state.timer); state.timer = null; }

function renderReplay() {
  if (!state.replayLog) {
    state.replayLog = runDuel(botByName(state.botA), botByName(state.botB), state.seed);
    state.replayStep = 37;
  }
  const log = state.replayLog;
  app.innerHTML = `
  <div class="controls">
    <label>Bot A <select id="rBotA">${botOptions(log.botA)}</select></label>
    <label>Bot B <select id="rBotB">${botOptions(log.botB)}</select></label>
    <label>Seed <input id="rSeed" type="number" value="${log.seed}" style="width:130px"></label>
    <button class="btn" id="openReplay">Open replay from seed</button>
    <button class="btn ghost" id="rBack">◀ Previous order</button>
    <button class="btn ghost" id="rFwd">Next order ▶</button>
    <label style="flex:1;min-width:220px">Jump to step
      <input id="rJump" type="range" min="0" max="60" value="${state.replayStep}"></label>
  </div>
  ${duelStage(log, state.replayStep)}
  <p class="rules">Replay is rebuilt from the seed alone: same seed and same two bots always
  produce exactly this log. The hash above fingerprints every bid, winner and score —
  change one bid and the hash changes. Import an exported log on the Developer page to
  replay a duel someone sent you; import refuses a log whose hash does not match.</p>`;
  document.getElementById('openReplay').onclick = () => {
    state.replayLog = runDuel(
      botByName(document.getElementById('rBotA').value),
      botByName(document.getElementById('rBotB').value),
      Number(document.getElementById('rSeed').value) || 0);
    state.replayStep = 0; renderReplay();
  };
  document.getElementById('rBack').onclick = () => { state.replayStep = Math.max(0, state.replayStep - 1); renderReplay(); };
  document.getElementById('rFwd').onclick = () => { state.replayStep = Math.min(60, state.replayStep + 1); renderReplay(); };
  document.getElementById('rJump').oninput = (e) => { state.replayStep = Number(e.target.value); renderReplay(); };
}

function renderLeaderboard() {
  const { rows, duels } = runLeague(REFERENCE_BOTS, LEAGUE_SEEDS);
  const body = rows.map((r, i) => `<tr${i === 0 ? ' class="now"' : ''}>
    <td>${i + 1}. ${esc(r.name)}</td><td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td>
    <td>${r.losses}</td><td><b>${r.points}</b></td><td>${r.averageScore.toFixed(1)}</td></tr>`).join('');
  const recent = duels.slice(0, 8).map((d) => `<tr><td>${esc(d.botA)} vs ${esc(d.botB)}</td>
    <td>${d.seed}</td><td>${d.totalA} – ${d.totalB}</td><td>${esc(d.winner)}</td>
    <td style="font-family:ui-monospace,monospace">${d.hash}</td></tr>`).join('');
  app.innerHTML = `
  <div class="card" style="margin-bottom:16px"><h2>Round-robin leaderboard</h2>
  <p>Every built-in bot against every other, both seat orders, on seeds ${LEAGUE_SEEDS.join(', ')} —
  ${duels.length} duels, each 30 orders played twice with seats swapped.
  League points: <b>3 per win, 1 per draw</b>.</p></div>
  <table><tr><th>Bot</th><th>Played</th><th>Wins</th><th>Draws</th><th>Losses</th>
  <th>League points</th><th>Average score</th></tr>${body}</table>
  <div class="card" style="margin-top:16px"><h2>Sample duels (seed + log hash)</h2>
  <table><tr><th>Duel</th><th>Seed</th><th>Total</th><th>Winner</th><th>Hash</th></tr>${recent}</table></div>
  ${rulesLine()}`;
}

function renderCompare() {
  const opponents = REFERENCE_BOTS.filter((b) => b.name !== state.compareX && b.name !== state.compareY).slice(0, 3);
  const x = botByName(state.compareX);
  const y = botByName(state.compareY);
  let xTotal = 0; let yTotal = 0; const changed = []; const matchRows = [];
  for (const opp of opponents) {
    for (const seed of COMPARE_SEEDS) {
      const lx = runDuel(x, opp, seed);
      const ly = runDuel(y, opp, seed);
      xTotal += lx.totalA; yTotal += ly.totalA;
      matchRows.push(`<tr><td>vs ${esc(opp.name)}</td><td>${seed}</td>
        <td>${lx.totalA} – ${lx.totalB}</td><td>${ly.totalA} – ${ly.totalB}</td>
        <td>${ly.totalA - lx.totalA >= 0 ? '+' : ''}${ly.totalA - lx.totalA}</td></tr>`);
      const rx = allRows(lx); const ry = allRows(ly);
      rx.forEach((row, i) => {
        const other = ry[i];
        const xSeat = row.seats.indexOf(x.name);
        const ySeat = other.seats.indexOf(y.name);
        if (row.bids[xSeat] !== other.bids[ySeat] || row.winnerSeat !== other.winnerSeat) {
          changed.push({ opp: opp.name, seed, playing: row.playing, order: row.order,
            size: row.size, ceiling: row.ceiling,
            xBid: row.bids[xSeat], yBid: other.bids[ySeat],
            xWon: row.winnerSeat === xSeat + 1, yWon: other.winnerSeat === ySeat + 1 });
        }
      });
    }
  }
  const changedRows = changed.slice(0, 14).map((c) => `<tr class="changed">
    <td>vs ${esc(c.opp)} · seed ${c.seed} · P${c.playing} #${c.order}</td>
    <td>${c.size} units, ceiling ${c.ceiling}</td>
    <td>${c.xBid ?? 'pass'}${c.xWon ? ' ✓' : ''}</td>
    <td>${c.yBid ?? 'pass'}${c.yWon ? ' ✓' : ''}</td></tr>`).join('');
  app.innerHTML = `
  <div class="controls">
    <label>Version X <select id="cmpX">${botOptions(state.compareX)}</select></label>
    <label>Version Y <select id="cmpY">${botOptions(state.compareY)}</select></label>
    <button class="btn" id="cmpRun">Compare on identical tasks</button>
  </div>
  <div class="seedhash">
    <div><div class="k">${esc(x.name)} total</div><div class="v">${xTotal}</div></div>
    <div><div class="k">${esc(y.name)} total</div><div class="v" style="color:var(--accent2)">${yTotal}</div></div>
    <div><div class="k">Difference (Y − X)</div>
    <div class="v" style="color:${yTotal - xTotal >= 0 ? 'var(--win)' : 'var(--lose)'}">${yTotal - xTotal >= 0 ? '+' : ''}${yTotal - xTotal}</div></div>
    <div style="margin-left:auto"><div class="k">Orders changed</div><div class="v">${changed.length}</div></div>
  </div>
  <p class="rules" style="margin:0 0 14px">Both versions face the same three opponents
  (${opponents.map((o) => esc(o.name)).join(', ')}) on the same seeds (${COMPARE_SEEDS.join(', ')}) —
  identical order sequences, so every difference below is the version change, not luck.</p>
  <table><tr><th>Match</th><th>Seed</th><th>${esc(x.name)}</th><th>${esc(y.name)}</th><th>Δ own score</th></tr>
  ${matchRows.join('')}</table>
  <div class="card" style="margin-top:16px"><h2>Orders where the result changed (${changed.length})</h2>
  <table><tr><th>Order</th><th>Task</th><th>${esc(x.name)} bid</th><th>${esc(y.name)} bid</th></tr>
  ${changedRows}</table></div>`;
  document.getElementById('cmpRun').onclick = () => {
    state.compareX = document.getElementById('cmpX').value;
    state.compareY = document.getElementById('cmpY').value;
    renderCompare();
  };
}

function renderDeveloper() {
  const log = state.log || runDuel(botByName(state.botA), botByName(state.botB), state.seed);
  const botCards = ALL_BOTS.map((b) => `<div class="card"><h2>${esc(b.name)}</h2><p>${esc(b.description)}</p></div>`).join('');
  app.innerHTML = `
  <div class="grid2">
    <div class="card"><h2>Bot interface</h2>
      <p>A bot is a JavaScript function that receives the visible state and returns a bid or pass.
      Add one in <b>game/src/reference-bots.js</b> with <b>defineBot(name, description, bid)</b> from
      <b>bot-interface.js</b>, then add it to ALL_BOTS — Arena, Replay, Leaderboard and Compare pick it up.</p>
      <pre>${esc(BOT_INTERFACE_DOC)}</pre></div>
    <div class="card"><h2>Duel log export / import (JSON)</h2>
      <p>Current duel: seed <b>${log.seed}</b>, hash <b>${log.hash}</b>.
      Export the full log, or paste an exported log to verify and replay it.
      Import re-computes the hash and refuses a changed log.</p>
      <div class="controls">
        <button class="btn" id="devExport">Download log JSON</button>
        <button class="btn ghost" id="devCopy">Copy to box</button>
        <button class="btn" id="devImport">Import + replay</button>
      </div>
      <textarea id="logBox" placeholder="Paste a BotArena duel log JSON here…"></textarea>
      <p id="devMsg"></p></div>
  </div>
  <div class="grid2" style="margin-top:16px">${botCards}</div>
  ${rulesLine()}`;
  document.getElementById('devExport').onclick = () => downloadDuelLog(log);
  document.getElementById('devCopy').onclick = () => {
    document.getElementById('logBox').value = exportDuelLogJson(log);
  };
  document.getElementById('devImport').onclick = () => {
    const msg = document.getElementById('devMsg');
    try {
      const imported = importDuelLogJson(document.getElementById('logBox').value);
      state.replayLog = imported; state.replayStep = 60;
      msg.innerHTML = `<span class="ok">Verified: seed ${imported.seed}, hash ${imported.hash}. Opening replay…</span>`;
      setTimeout(() => show('replay'), 600);
    } catch (err) {
      msg.innerHTML = `<span class="err">${esc(err.message)}</span>`;
    }
  };
}

const RENDER = { arena: renderArena, replay: renderReplay, leaderboard: renderLeaderboard,
  compare: renderCompare, developer: renderDeveloper };
function show(screen) {
  state.screen = screen; stopPlay();
  document.querySelectorAll('#tabs button').forEach((b) =>
    b.classList.toggle('on', b.dataset.screen === screen));
  RENDER[screen]();
}
document.querySelectorAll('#tabs button').forEach((b) => { b.onclick = () => show(b.dataset.screen); });

// Screenshot scenes (?shot=arena|replay|leaderboard|compare) drive the real
// engine to a fixed step, so captures are the app itself, never mock-ups.
const shot = new URLSearchParams(location.search).get('shot');
if (shot === 'arena') { state.log = runDuel(botByName('Taktik'), botByName('Sprint'), 42); state.step = 9; show('arena'); }
else if (shot === 'replay') { state.replayLog = runDuel(botByName('Taktik'), botByName('Marge'), 137); state.replayStep = 41; show('replay'); }
else if (shot === 'leaderboard') show('leaderboard');
else if (shot === 'compare') show('compare');
else show('arena');
