import * as E from '../../src/engine';
(async () => {
  const g = E.inaugurate({ profile: { ...E.defaultProfile(), firstName: 'Jordan', lastName: 'Kensington', address: 'mr' }, party: 'D', homeState: 'PA', difficulty: 'accessible', seed: 11, fullGameUnlocked: true });
  for (let i = 0; i < 86; i++) E.autoTurn(g);
  g.gameOver = false; g.endReason = ''; g.office = 'president'; g.termsWonPresident = 2; g.inheritedMonths = 0; g.year = 2032; g.month = 2; g.inbox = [];
  const mem = E.memoryAdapter(); await E.saveSlot(mem, 'autosave', g);
  const out: Record<string, string> = {}; for (const k of ['potus:autosave', 'potus-meta:autosave']) { const v = await mem.getItem(k); if (v) out[k] = v; } console.log(JSON.stringify(out));
})();
