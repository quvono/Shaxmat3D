import { DurableObject } from "cloudflare:workers";
import { Chess } from "chess.js";
import { moves as shMoves, apply as shApply, start as shStart } from "../public/draughts.js";

export default {
  fetch(req, env) {
    const url = new URL(req.url);
    const room = url.searchParams.get("room");
    if (url.pathname === "/ws" && /^[a-z0-9]{6,20}$/.test(room || ""))
      {
      // shashka xonalari shaxmatnikidan alohida
      const name = url.searchParams.get("game") === "sh" ? "sh:" + room : room;
      return env.ROOM.get(env.ROOM.idFromName(name)).fetch(req);
    }
    return new Response("Topilmadi", { status: 404 });
  }
};

export class Room extends DurableObject {
  async fetch(req) {
    if (req.headers.get("Upgrade") !== "websocket") return new Response("WebSocket kerak", { status: 426 });
    const params = new URL(req.url).searchParams;
    const id = params.get("id");
    const sh = params.get("game") === "sh";
    if (!id) return new Response("id kerak", { status: 400 });
    const seats = (await this.ctx.storage.get("seats")) || [];
    if (!seats.includes(id) && seats.length < 2) {
      seats.push(id);
      await this.ctx.storage.put("seats", seats);
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ color: ["w", "b"][seats.indexOf(id)] || null, sh });
    await this.broadcast();
    return new Response(null, { status: 101, webSocket: client });
  }

  async load() {
    const game = new Chess();
    for (const m of (await this.ctx.storage.get("moves")) || []) game.move(m);
    return game;
  }

  async loadSh() {
    return (await this.ctx.storage.get("sh")) || { board: shStart(), turn: 1 };
  }

  async broadcastSh() {
    const game = await this.loadSh();
    const seats = (await this.ctx.storage.get("seats")) || [];
    for (const ws of this.ctx.getWebSockets()) {
      const { color } = ws.deserializeAttachment();
      try {
        ws.send(JSON.stringify({ ...game, players: seats.length, you: color === "w" ? 1 : color === "b" ? -1 : 0 }));
      } catch {}
    }
  }

  async moveSh(color, text) {
    const game = await this.loadSh();
    const seats = (await this.ctx.storage.get("seats")) || [];
    if (seats.length < 2 || color !== (game.turn === 1 ? "w" : "b")) return;
    let path;
    try { path = String(JSON.parse(text).path); } catch { return; }
    const move = shMoves(game.board, game.turn).find(m => String(m.path) === path);
    if (!move) return;
    await this.ctx.storage.put("sh", { board: shApply(game.board, move), turn: -game.turn });
    await this.broadcastSh();
  }

  async broadcast() {
    if (this.ctx.getWebSockets().some(ws => ws.deserializeAttachment().sh)) return this.broadcastSh();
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
    const { color, sh } = ws.deserializeAttachment();
    if (sh) return this.moveSh(color, text);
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
