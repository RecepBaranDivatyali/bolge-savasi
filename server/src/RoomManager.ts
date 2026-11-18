import { randomInt } from 'node:crypto';
import { CODE_ALPHABET, CODE_LENGTH, EMPTY_ROOM_TTL_MS } from '@bolge/shared';
import { Room } from './Room';

export class RoomManager {
  private rooms = new Map<string, Room>();
  private sweeper: NodeJS.Timeout;

  constructor(private readonly onChange: (room: Room) => void) {
    this.sweeper = setInterval(() => this.sweep(), 30_000);
    this.sweeper.unref();
  }

  private generateCode(): string {
    for (let attempt = 0; attempt < 1000; attempt++) {
      let code = '';
      for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('Benzersiz oda kodu üretilemedi');
  }

  create(): Room {
    const room = new Room(this.generateCode(), this.onChange);
    this.rooms.set(room.code, room);
    return room;
  }

  get(code: unknown): Room | undefined {
    if (typeof code !== 'string') return undefined;
    return this.rooms.get(code.trim().toUpperCase());
  }

  /** Oyuncusu kalmayan ya da uzun süredir kimsenin bağlı olmadığı odaları siler. */
  sweep(now = Date.now()) {
    for (const [code, room] of this.rooms) {
      const abandoned = room.emptySince !== null && now - room.emptySince > EMPTY_ROOM_TTL_MS;
      if (room.isEmpty() || abandoned) {
        room.dispose();
        this.rooms.delete(code);
      }
    }
  }

  removeIfEmpty(room: Room) {
    if (room.isEmpty()) {
      room.dispose();
      this.rooms.delete(room.code);
    }
  }

  get size() {
    return this.rooms.size;
  }
}
