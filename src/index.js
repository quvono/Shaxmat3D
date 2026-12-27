import { DurableObject } from "cloudflare:workers";
import { Chess } from "chess.js";

export default {
  fetch(req, env) {
    const url = new URL(req.url);
    const room = url.searchParams.get("room");
    if (url.pathname === "/ws" && /^[a-z0-9]{6,20}$/.test(room || ""))
      return env.ROOM.get(env.ROOM.idFromName(room)).fetch(req);
    return new Response("Topilmadi", { status: 404 });
  }
};

export class Room extends DurableObject {
  async fetch(req) {
    if (req.headers.get("Upgrade") !== "websocket") return new Response("WebSocket kerak", { status: 426 });
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return new Response("id kerak", { status: 400 });
    const seats = (await this.ctx.storage.get("seats")) || [];
    if (!seats.includes(id) && seats.length < 2) {
      seats.push(id);
      await this.ctx.storage.put("seats", seats);
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ color: ["w", "b"][seats.indexOf(id)] || null });
    await this.broadcast();
    return new Response(null, { status: 101, webSocket: client });
  }

  async load() {
    const game = new Chess();
    for (const m of (await this.ctx.storage.get("moves")) || []) game.move(m);
    return game;
  }

  async broadcast() {
    const game = await this.load();
    const seats = (await this.ctx.storage.get("seats")) || [];
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(JSON.stringify({
          fen: game.fen(), turn: game.turn(), players: seats.length,
          you: ws.deserializeAttachment().color,
          check: game.inCheck(), mate: game.isCheckmate(), draw: game.isDraw()
        }));
      } catch {}
    }
  }

  async webSocketMessage(ws, text) {
    const { color } = ws.deserializeAttachment();
    const game = await this.load();
    const seats = (await this.ctx.storage.get("seats")) || [];
    if (seats.length < 2 || color !== game.turn() || game.isGameOver()) return;
    try {
      const { from, to } = JSON.parse(text);
      const move = game.move({ from, to, promotion: "q" });
      const moves = (await this.ctx.storage.get("moves")) || [];
      moves.push(move.san);
      await this.ctx.storage.put("moves", moves);
    } catch { return; }
    await this.broadcast();
  }
}
