import express from 'express';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server, type Socket } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@bolge/shared';
import type { Room } from './Room';
import { RoomManager } from './RoomManager';

interface SocketData {
  code?: string;
  playerId?: string;
}

type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

// Üretimde barındırma platformunun verdiği PORT; geliştirmede Vite proxy'sinin beklediği 3001.
const PORT = Number(
  process.env.SERVER_PORT ?? (process.env.NODE_ENV === 'production' ? process.env.PORT : undefined) ?? 3001,
);
const __dirname = dirname(fileURLToPath(import.meta.url));
const clientDist = resolve(__dirname, '../../client/dist');

const app = express();
const httpServer = createServer(app);
// Mobil uygulama (Capacitor APK) ve farklı origin'lerden bağlantıya izin ver
const io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(httpServer, {
  cors: { origin: true },
});

const manager = new RoomManager((room) => io.to(room.code).emit('room:state', room.toView()));

app.get('/api/health', (_req, res) => res.json({ ok: true, rooms: manager.size }));

if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => res.sendFile(resolve(clientDist, 'index.html')));
}

/** İstemci ack göndermese bile çökmeyelim. */
function safeAck<T extends (...args: never[]) => void>(ack: unknown): T {
  return (typeof ack === 'function' ? ack : () => {}) as T;
}

function currentRoom(socket: GameSocket): Room | undefined {
  return manager.get(socket.data.code);
}

/** Soketi bir odadaki oyuncuya bağlar; varsa eski bağlantıyı düşürür. */
function bind(socket: GameSocket, room: Room, playerId: string) {
  detach(socket, false);
  const player = room.getPlayer(playerId)!;
  if (player.socketId && player.socketId !== socket.id) {
    const old = io.sockets.sockets.get(player.socketId);
    if (old) {
      old.emit('room:kicked', { reason: 'Bu oyuncuyla başka bir sekmeden bağlanıldı.' });
      old.leave(room.code);
      old.data = {};
    }
  }
  socket.join(room.code);
  socket.data = { code: room.code, playerId };
  room.connect(playerId, socket.id);
}

/** Soketi bulunduğu odadan ayırır. leave=true ise oyuncu odadan kendi isteğiyle ayrılmış olur. */
function detach(socket: GameSocket, leave: boolean) {
  const room = currentRoom(socket);
  const playerId = socket.data.playerId;
  socket.data = {};
  if (!room || !playerId) return;
  socket.leave(room.code);
  const player = room.getPlayer(playerId);
  if (!player || player.socketId !== socket.id) return;
  if (leave) room.leave(playerId);
  else room.disconnect(playerId);
  manager.removeIfEmpty(room);
}

io.on('connection', (socket: GameSocket) => {
  const guard =
    <A extends unknown[]>(fn: (...args: A) => void) =>
    (...args: A) => {
      try {
        fn(...args);
      } catch (err) {
        console.error('[socket] işleyici hatası:', err);
        const last = args[args.length - 1];
        if (typeof last === 'function') last({ ok: false, error: 'Sunucu hatası.' });
      }
    };

  /** Oyuncu odada mı? Değilse hata döndür. */
  const withPlayer = (ack: (r: { ok: false; error: string }) => void) => {
    const room = currentRoom(socket);
    const playerId = socket.data.playerId;
    if (!room || !playerId || !room.getPlayer(playerId)) {
      ack({ ok: false, error: 'Bir odada değilsin.' });
      return null;
    }
    return { room, playerId };
  };

  socket.on(
    'room:create',
    guard((p, rawAck) => {
      const ack = safeAck<typeof rawAck>(rawAck);
      const room = manager.create();
      const res = room.addPlayer(p?.name);
      if (!res.ok) {
        manager.removeIfEmpty(room);
        return ack(res);
      }
      bind(socket, room, res.player.id);
      ack({ ok: true, code: room.code, playerId: res.player.id, token: res.player.token });
    }),
  );

  socket.on(
    'room:join',
    guard((p, rawAck) => {
      const ack = safeAck<typeof rawAck>(rawAck);
      const room = manager.get(p?.code);
      if (!room) return ack({ ok: false, error: 'Bu davet koduyla bir oda bulunamadı.' });
      const res = room.addPlayer(p?.name);
      if (!res.ok) return ack(res);
      bind(socket, room, res.player.id);
      ack({ ok: true, code: room.code, playerId: res.player.id, token: res.player.token });
    }),
  );

  socket.on(
    'room:rejoin',
    guard((p, rawAck) => {
      const ack = safeAck<typeof rawAck>(rawAck);
      const room = manager.get(p?.code);
      const player = room?.getPlayer(p?.playerId);
      if (!room || !player || player.token !== p?.token || player.left) {
        return ack({ ok: false, error: 'Oturum bulunamadı.' });
      }
      bind(socket, room, player.id);
      ack({ ok: true });
    }),
  );

  socket.on('room:leave', guard(() => detach(socket, true)));

  socket.on(
    'room:backToLobby',
    guard((rawAck) => {
      const ack = safeAck<typeof rawAck>(rawAck);
      const ctx = withPlayer(ack);
      if (ctx) ack(ctx.room.backToLobby(ctx.playerId));
    }),
  );

  socket.on(
    'room:kick',
    guard((p, rawAck) => {
      const ack = safeAck<typeof rawAck>(rawAck);
      const ctx = withPlayer(ack);
      if (!ctx) return;
      const res = ctx.room.kick(ctx.playerId, p?.playerId);
      if (!res.ok) return ack(res);
      const kicked = res.socketId ? io.sockets.sockets.get(res.socketId) : undefined;
      if (kicked) {
        kicked.emit('room:kicked', { reason: 'Oda kurucusu seni odadan çıkardı.' });
        kicked.leave(ctx.room.code);
        kicked.data = {};
      }
      ack({ ok: true });
    }),
  );

  socket.on(
    'lobby:ready',
    guard((p) => {
      const room = currentRoom(socket);
      if (room && socket.data.playerId) room.setReady(socket.data.playerId, !!p?.ready);
    }),
  );

  socket.on(
    'lobby:settings',
    guard((p, rawAck) => {
      const ack = safeAck<typeof rawAck>(rawAck);
      const ctx = withPlayer(ack);
      if (ctx) ack(ctx.room.updateSettings(ctx.playerId, p ?? {}));
    }),
  );

  socket.on(
    'lobby:start',
    guard((rawAck) => {
      const ack = safeAck<typeof rawAck>(rawAck);
      const ctx = withPlayer(ack);
      if (ctx) ack(ctx.room.start(ctx.playerId));
    }),
  );

  socket.on(
    'lobby:addLocal',
    guard((p, rawAck) => {
      const ack = safeAck<typeof rawAck>(rawAck);
      const ctx = withPlayer(ack);
      if (ctx) ack(ctx.room.addLocal(ctx.playerId, p?.name));
    }),
  );

  socket.on(
    'lobby:removeLocal',
    guard((p, rawAck) => {
      const ack = safeAck<typeof rawAck>(rawAck);
      const ctx = withPlayer(ack);
      if (ctx) ack(ctx.room.removeLocal(ctx.playerId, p?.playerId));
    }),
  );

  socket.on(
    'lobby:addBot',
    guard((p, rawAck) => {
      const ack = safeAck<typeof rawAck>(rawAck);
      const ctx = withPlayer(ack);
      if (ctx) ack(ctx.room.addBot(ctx.playerId, p?.difficulty));
    }),
  );

  socket.on(
    'lobby:removeBot',
    guard((p, rawAck) => {
      const ack = safeAck<typeof rawAck>(rawAck);
      const ctx = withPlayer(ack);
      if (ctx) ack(ctx.room.removeBot(ctx.playerId, p?.playerId));
    }),
  );

  socket.on(
    'game:draft',
    guard((p) => {
      const room = currentRoom(socket);
      if (room && socket.data.playerId) room.draft(socket.data.playerId, p ?? null);
    }),
  );

  socket.on(
    'game:propose',
    guard((p, rawAck) => {
      const ack = safeAck<typeof rawAck>(rawAck);
      const ctx = withPlayer(ack);
      if (ctx) ack(ctx.room.propose(ctx.playerId, p));
    }),
  );

  socket.on(
    'game:power',
    guard((p, rawAck) => {
      const ack = safeAck<typeof rawAck>(rawAck);
      const ctx = withPlayer(ack);
      if (ctx) ack(ctx.room.usePower(ctx.playerId, p?.power, p?.targetSeat));
    }),
  );

  socket.on(
    'game:cancel',
    guard((rawAck) => {
      const ack = safeAck<typeof rawAck>(rawAck);
      const ctx = withPlayer(ack);
      if (ctx) ack(ctx.room.cancel(ctx.playerId));
    }),
  );

  socket.on(
    'game:call',
    guard((p, rawAck) => {
      const ack = safeAck<typeof rawAck>(rawAck);
      const ctx = withPlayer(ack);
      if (ctx) ack(ctx.room.call(ctx.playerId, p?.call));
    }),
  );

  socket.on(
    'game:pass',
    guard((rawAck) => {
      const ack = safeAck<typeof rawAck>(rawAck);
      const ctx = withPlayer(ack);
      if (ctx) ack(ctx.room.pass(ctx.playerId));
    }),
  );

  socket.on('disconnect', () => detach(socket, false));
});

httpServer.listen(PORT, () => {
  console.log(`⚔️  Bölge Savaşı sunucusu http://localhost:${PORT} adresinde çalışıyor`);
});
