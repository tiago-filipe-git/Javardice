import { C2S, S2C, decodeMessage, encodeSnapshot } from '@javardice/protocol';

export class Net {
  ws: WebSocket | null = null;
  slot = 0;
  token = '';
  playerId = '';
  roomCode = '';
  handlers: ((msg: S2C) => void)[] = [];
  closeHandlers: (() => void)[] = [];

  get connected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  connect(): Promise<void> {
    if (this.connected) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      this.ws = new WebSocket(proto + '//' + location.host + '/ws');
      this.ws.onopen = () => resolve();
      this.ws.onerror = (e) => reject(e);
      this.ws.onclose = () => this.closeHandlers.forEach(h => h());
      this.ws.onmessage = (e) => {
        const msg = decodeMessage(e.data);
        if (msg) this.handlers.forEach(h => h(msg));
      };
    });
  }

  on(h: (msg: S2C) => void): void {
    this.handlers.push(h);
  }

  onClose(h: () => void): void {
    this.closeHandlers.push(h);
  }

  send(msg: C2S): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(encodeSnapshot(msg));
    }
  }
}
