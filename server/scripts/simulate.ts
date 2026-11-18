/**
 * Uçtan uca simülasyon: N bot gerçek Socket.io bağlantısıyla oda kurar/katılır,
 * hazır olur, oyunu başlatır ve oyun bitene kadar rastgele hamle yapar.
 * Her durum güncellemesinde değişmezler kontrol edilir.
 *
 *   FLIP_MS=30 npm run dev -w server      (ayrı terminalde)
 *   npm run simulate -- 5                 (5 bot)
 */
import { io, type Socket } from 'socket.io-client';
import {
  adjacentSeats,
  cellsOf,
  countCells,
  isConnected,
  maxRequest,
  validateSelection,
  type ClientToServerEvents,
  type RoomView,
  type ServerToClientEvents,
} from '@bolge/shared';

const URL = process.env.SERVER_URL ?? 'http://localhost:3001';
const BOTS = Number(process.argv[2] ?? 4);
const LOCALS = Number(process.env.LOCALS ?? 0);
const TIMEOUT_MS = Number(process.env.SIM_TIMEOUT_MS ?? 120_000);

type S = Socket<ServerToClientEvents, ClientToServerEvents>;

interface Bot {
  name: string;
  socket: S;
  playerId: string;
  view: RoomView | null;
  busyTurn: number;
}

const rand = (n: number) => Math.floor(Math.random() * n);
const errors: string[] = [];
let stateChecks = 0;
let expectedTotal = -1;

function check(view: RoomView) {
  const g = view.game;
  if (!g) return;
  stateChecks++;
  const total = g.owners.filter((o) => o >= 0).length;
  if (expectedTotal < 0) expectedTotal = total;
  if (total !== expectedTotal) errors.push(`toplam kare değişti: ${total} != ${expectedTotal}`);
  for (const p of view.players) {
    const cells = cellsOf(g.owners, p.seat);
    if (!isConnected(cells, g.width, g.height)) errors.push(`tur ${g.turnNumber}: ${p.name} bölgesi bölündü!`);
    if (cells.length === 0 && view.phase === 'playing' && !p.eliminated) errors.push(`${p.name} 0 kare ama elenmedi`);
  }
}

function act(bot: Bot) {
  const v = bot.view;
  const g = v?.game;
  if (!v || !g || v.phase !== 'playing') return;
  // Botun kendisi ya da aynı bağlantıdan yönettiği yerel oyuncu
  const me = v.players.find((p) => p.seat === g.turnSeat && (p.id === bot.playerId || p.controllerId === bot.playerId));
  if (!me) return;

  if (g.stage === 'planning' && bot.busyTurn !== g.turnNumber) {
    bot.busyTurn = g.turnNumber;
    if (g.canPass && Math.random() < 0.3) {
      bot.socket.emit('game:pass', (r) => !r.ok && errors.push(`pas: ${r.error}`));
      return;
    }
    const targets = adjacentSeats(g.owners, g.width, g.height, me.seat);
    if (!targets.length) return void errors.push(`${me.name} için komşu hedef yok`);
    const d = targets[rand(targets.length)];
    const cap = maxRequest(countCells(g.owners, me.seat), countCells(g.owners, d));

    // %30 elle seçim: sınırdaki geçerli tek kareyi seç
    if (Math.random() < 0.3) {
      const border = cellsOf(g.owners, d).filter(
        (c) => validateSelection(g.owners, g.width, g.height, me.seat, d, [c]).ok,
      );
      if (border.length) {
        bot.socket.emit('game:propose', { defenderSeat: d, cells: [border[rand(border.length)]] }, (r) => {
          if (!r.ok) errors.push(`elle teklif reddedildi: ${r.error}`);
        });
        return;
      }
    }
    const amount = 1 + rand(cap);
    bot.socket.emit('game:propose', { defenderSeat: d, amount }, (r) => {
      // Şekil yüzünden reddedilebilir (nadir); o durumda pas geç
      if (!r.ok) bot.socket.emit(g.canPass ? 'game:pass' : 'game:propose', ...(g.canPass ? [() => {}] : [{ defenderSeat: d, amount: 1 }, () => {}]) as never);
    });
  } else if (g.stage === 'calling' && g.pending && g.pending.call === null) {
    bot.socket.emit('game:call', { call: Math.random() < 0.5 ? 'yazi' : 'tura' }, (r) => {
      if (!r.ok && !/Önce/.test(r.error)) errors.push(`çağrı: ${r.error}`);
    });
  }
}

function connect(name: string): Promise<Bot> {
  return new Promise((resolve, reject) => {
    const socket: S = io(URL, { transports: ['websocket'], forceNew: true });
    const bot: Bot = { name, socket, playerId: '', view: null, busyTurn: -1 };
    socket.on('connect', () => resolve(bot));
    socket.on('connect_error', reject);
    socket.on('room:state', (view) => {
      bot.view = view;
      if (bot === bots[0]) check(view);
      setTimeout(() => act(bot), 5);
    });
  });
}

const bots: Bot[] = [];

async function main() {
  console.log(`▶ ${BOTS} bot ile simülasyon: ${URL}`);
  for (let i = 0; i < BOTS; i++) bots.push(await connect(`Bot${i + 1}`));

  const host = bots[0];
  const created = await host.socket.emitWithAck('room:create', { name: host.name });
  if (!created.ok) throw new Error(created.error);
  host.playerId = created.playerId;
  console.log(`  oda kodu: ${created.code}`);

  const bad = await bots[1].socket.emitWithAck('room:join', { code: 'ZZZZZ', name: 'x' });
  if (bad.ok) errors.push('geçersiz kodla katılım kabul edildi');

  for (const b of bots.slice(1)) {
    const r = await b.socket.emitWithAck('room:join', { code: created.code.toLowerCase(), name: b.name });
    if (!r.ok) throw new Error(r.error);
    b.playerId = r.playerId;
  }

  for (let i = 0; i < LOCALS; i++) {
    const r = await host.socket.emitWithAck('lobby:addLocal', { name: `Yerel${i + 1}` });
    if (!r.ok) throw new Error(r.error);
  }
  const foreign = await bots[1].socket.emitWithAck('lobby:removeLocal', { playerId: host.playerId });
  if (foreign.ok) errors.push('başkasının oyuncusu çıkarılabildi');

  const early = await host.socket.emitWithAck('lobby:start');
  if (early.ok) errors.push('hazır olmayan oyuncularla oyun başladı');

  await host.socket.emitWithAck('lobby:settings', { turnSeconds: 0, cellsPerPlayer: 20 });
  for (const b of bots.slice(1)) b.socket.emit('lobby:ready', { ready: true });
  await new Promise((r) => setTimeout(r, 200));
  const started = await host.socket.emitWithAck('lobby:start');
  if (!started.ok) throw new Error(started.error);
  console.log('  oyun başladı');

  const t0 = Date.now();
  await new Promise<void>((resolve, reject) => {
    const iv = setInterval(() => {
      if (host.view?.phase === 'finished') {
        clearInterval(iv);
        resolve();
      } else if (Date.now() - t0 > TIMEOUT_MS) {
        clearInterval(iv);
        reject(new Error('Zaman aşımı: oyun bitmedi'));
      }
    }, 50);
  });

  const v = host.view!;
  const g = v.game!;
  const winner = v.players.find((p) => p.seat === g.winnerSeat);
  console.log(`  ${g.turnNumber} tur, ${stateChecks} durum kontrolü, ${((Date.now() - t0) / 1000).toFixed(1)} sn`);
  console.log(`  🏆 kazanan: ${winner?.name} (${countCells(g.owners, winner!.seat)} kare)`);
  for (const p of [...v.players].sort((a, b) => a.stats.placement! - b.stats.placement!)) {
    const s = p.stats;
    console.log(`   ${s.placement}. ${p.name.padEnd(6)} saldırı ${s.attacks} (✓${s.attackWins}) savunma ${s.defends} (✓${s.defendWins}) +${s.cellsGained}/-${s.cellsLost} zirve ${s.peakCells}`);
  }
  if (winner && countCells(g.owners, winner.seat) !== expectedTotal) errors.push('kazanan tüm karelere sahip değil');
  if (!v.log.some((l) => l.kind === 'winner')) errors.push('kazanan logu yok');

  for (const b of bots) b.socket.close();
  if (errors.length) {
    console.error(`✗ ${errors.length} hata:\n  ` + [...new Set(errors)].slice(0, 20).join('\n  '));
    process.exit(1);
  }
  console.log('✓ tüm değişmezler korundu');
  process.exit(0);
}

main().catch((e) => {
  console.error('✗', e);
  process.exit(1);
});
