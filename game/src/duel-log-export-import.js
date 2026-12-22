// JSON export and import of a full duel log. Exporting a duel and
// importing it back must reproduce the same log, hash included; import
// re-checks the hash so a tampered or truncated log is refused, not shown.
import { duelLogHash } from './duel-engine.js';

/** Serialize a duel log to pretty JSON text for download or copying. */
export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

/** Parse and verify an exported duel log. Throws with a readable reason. */
export function importDuelLogJson(text) {
  let log;
  try {
    log = JSON.parse(text);
  } catch {
    throw new Error('That is not valid JSON.');
  }
  if (!log || log.app !== 'BotArena' || !Array.isArray(log.playings) || log.playings.length !== 2) {
    throw new Error('That JSON is not a BotArena duel log (needs app, seed and two playings).');
  }
  for (const playing of log.playings) {
    if (!Array.isArray(playing.rows) || playing.rows.length !== 30) {
      throw new Error('Each playing in the log must hold exactly 30 order rows.');
    }
  }
  const expected = duelLogHash(log);
  if (log.hash !== expected) {
    throw new Error(`Log hash mismatch: file says ${log.hash}, contents hash to ${expected}. Refusing to replay a changed log.`);
  }
  return log;
}

/** Trigger a browser download of the duel log as a .json file. */
export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `botarena-duel-seed-${log.seed}-${log.hash}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
