import { DurableObject } from "cloudflare:workers";
import { Chess } from "chess.js";
import { moves as shMoves, apply as shApply, start as shStart } from "../public/draughts.js";

export default {
  fetch(req, env) {
    const url = new URL(req.url);
    const room = url.searchParams.get("room");
    if (url.pathname === "/match") {
      // tasodifiy raqib: har bir o‘yin uchun bitta navbat
      const lobby = url.searchParams.get("game") === "sh" ? "lobby:sh" : "lobby";
      return env.ROOM.get(env.ROOM.idFromName(lobby)).fetch(req);
    }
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
    if (new URL(req.url).pathname === "/match") return this.match(id);
    const seats = (await this.ctx.storage.get("seats")) || [];
    if (!seats.includes(id) && seats.length < 2) {
      seats.push(id);
      await this.ctx.storage.put("seats", seats);
    }
    const seat = seats.indexOf(id);
    if (seat >= 0) {
      // raqibga ko‘rsatiladigan ism va rasm
      const photo = params.get("photo") || "";
      await this.ctx.storage.put("p:" + "wb"[seat], {
        name: (params.get("name") || "").slice(0, 64),
        photo: photo.startsWith("https://") && photo.length <= 500 ? photo : ""
      });
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ color: ["w", "b"][seats.indexOf(id)] || null, sh });
    await this.broadcast();
    return new Response(null, { status: 101, webSocket: client });
  }

  match(id) {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ lobby: true, id });
    const other = this.ctx.getWebSockets().find(ws =>
      ws !== server && ws.readyState === 1 && ws.deserializeAttachment().id !== id);
    if (other) {
      const found = JSON.stringify({ room: crypto.randomUUID().replaceAll("-", "").slice(0, 12) });
      for (const ws of [other, server]) {
        try { ws.send(found); ws.close(1000); } catch {}
      }
    }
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

  async swap() {
    const seats = (await this.ctx.storage.get("seats")) || [];
    const w = await this.ctx.storage.get("p:w"), b = await this.ctx.storage.get("p:b");
    await this.ctx.storage.put("seats", seats.reverse());
    await this.ctx.storage.put("p:w", b || { name: "", photo: "" });
    await this.ctx.storage.put("p:b", w || { name: "", photo: "" });
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (a.color) ws.serializeAttachment({ ...a, color: a.color === "w" ? "b" : "w" });
    }
  }

  async profiles() {
    return { w: await this.ctx.storage.get("p:b"), b: await this.ctx.storage.get("p:w") };
  }

  async broadcastSh() {
    const opp = await this.profiles();
    const game = await this.loadSh();
    const seats = (await this.ctx.storage.get("seats")) || [];
    for (const ws of this.ctx.getWebSockets()) {
      const { color } = ws.deserializeAttachment();
      try {
        ws.send(JSON.stringify({ ...game, opp: opp[color], players: seats.length, you: color === "w" ? 1 : color === "b" ? -1 : 0 }));
      } catch {}
    }
  }

  async moveSh(color, text) {
    const game = await this.loadSh();
    const seats = (await this.ctx.storage.get("seats")) || [];
    if (seats.length < 2 || !color) return;
    let data;
    try { data = JSON.parse(text); } catch { return; }
    if (data?.restart) {
      // o‘yin tugagan bo‘lsa darhol, aks holda raqib ham rozi bo‘lsa
      const over = !shMoves(game.board, game.turn).length;
      const agreed = game.rematch && game.rematch !== color;
      if (over || agreed) await this.swap();
      await this.ctx.storage.put("sh", over || agreed ? { board: shStart(), turn: 1 } : { ...game, rematch: color });
      return this.broadcastSh();
    }
    if (data?.undo) {
      if (!game.prev) return;
      // yurgan o‘yinchi so‘raydi, raqibi rozi bo‘ladi
      const mover = game.prev.turn === 1 ? "w" : "b";
      if (color === mover) await this.ctx.storage.put("sh", { ...game, ask: true });
      else if (game.ask && (color === "w" || color === "b")) await this.ctx.storage.put("sh", game.prev);
      else return;
      return this.broadcastSh();
    }
    const path = String(data?.path);
    if (color !== (game.turn === 1 ? "w" : "b")) return;
    const move = shMoves(game.board, game.turn).find(m => String(m.path) === path);
    if (!move) return;
    await this.ctx.storage.put("sh", {
      board: shApply(game.board, move), turn: -game.turn, last: move.path,
      prev: { board: game.board, turn: game.turn, last: game.last || [] }
    });
    await this.broadcastSh();
  }

  async broadcast() {
    if (this.ctx.getWebSockets().some(ws => ws.deserializeAttachment().sh)) return this.broadcastSh();
    const game = await this.load();
    const seats = (await this.ctx.storage.get("seats")) || [];
    const rematch = (await this.ctx.storage.get("rematch")) || null;
    const opp = await this.profiles();
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(JSON.stringify({
          opp: opp[ws.deserializeAttachment().color], rematch, fen: game.fen(), turn: game.turn(), players: seats.length,
          you: ws.deserializeAttachment().color,
          check: game.inCheck(), mate: game.isCheckmate(), draw: game.isDraw()
        }));
      } catch {}
    }
  }

  async webSocketMessage(ws, text) {
    const { color, sh, lobby } = ws.deserializeAttachment();
    if (lobby) return;
    if (sh) return this.moveSh(color, text);
    const game = await this.load();
    const seats = (await this.ctx.storage.get("seats")) || [];
    if (seats.length < 2 || !color) return;
    let data;
    try { data = JSON.parse(text); } catch { return; }
    if (data?.restart) {
      const asked = await this.ctx.storage.get("rematch");
      if (game.isGameOver() || (asked && asked !== color)) {
        await this.swap();
        await this.ctx.storage.delete(["moves", "rematch"]);
      }
      else await this.ctx.storage.put("rematch", color);
      return this.broadcast();
    }
    if (color !== game.turn() || game.isGameOver()) return;
    try {
      const { from, to } = data;
      const promotion = ["q", "r", "b", "n"].includes(data.promotion) ? data.promotion : "q";
      const move = game.move({ from, to, promotion });
      const moves = (await this.ctx.storage.get("moves")) || [];
      moves.push(move.san);
      await this.ctx.storage.put("moves", moves);
      await this.ctx.storage.delete("rematch");
    } catch { return; }
    await this.broadcast();
  }
}
