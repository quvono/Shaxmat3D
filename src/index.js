import { DurableObject } from "cloudflare:workers";
import { Chess } from "chess.js";
import { moves as shMoves, apply as shApply, start as shStart } from "../public/draughts.js";

import { verify, record, getStats, internal, nameOf, setName, getLeaders } from "./stats.js";

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const room = url.searchParams.get("room");
    if (url.pathname === "/leaders") {
      if (!await verify(req.headers.get("Authorization"), env.BOT_TOKEN)) return new Response("Tasdiqlanmadi", { status: 401 });
      return Response.json(await getLeaders(env));
    }
    if (url.pathname === "/stats") {
      const uid = await verify(req.headers.get("Authorization"), env.BOT_TOKEN);
      if (!uid) return new Response("Tasdiqlanmadi", { status: 401 });
      return Response.json(await getStats(env, uid));
    }
    if (url.pathname === "/match") {
      // tasodifiy raqib: har bir o‘yin uchun bitta navbat
      // bir xil o‘yin va vaqtni tanlaganlar uchrashadi
      const lobby = (url.searchParams.get("game") === "sh" ? "lobby:sh" : "lobby") + ":" + (url.searchParams.get("clock") || "10");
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
    const url = new URL(req.url);
    if (url.pathname.startsWith("/internal/")) return internal(this.ctx.storage, url);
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
    const min = Number(params.get("clock"));
    if (seat >= 0 && [1, 3, 5, 10, 15].includes(min) && !(await this.ctx.storage.get("clock")))
      await this.ctx.storage.put("clock", { min, w: min * 60000, b: min * 60000, at: null, turn: "w", flag: null, sh: params.get("game") === "sh" });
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
    const uw = await this.ctx.storage.get("u:w"), ub = await this.ctx.storage.get("u:b");
    await this.ctx.storage.delete(["u:w", "u:b", "rated"]);
    if (ub) await this.ctx.storage.put("u:w", ub);
    if (uw) await this.ctx.storage.put("u:b", uw);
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

  // shu rangdagi o‘yinchi hozir ulanganmi
  online(color, gone) {
    return this.ctx.getWebSockets().some(ws =>
      ws !== gone && ws.readyState !== 2 && ws.readyState !== 3 && ws.deserializeAttachment().color === color);
  }

  async webSocketClose(ws) {
    const { lobby, sh } = ws.deserializeAttachment();
    if (!lobby) await (sh ? this.broadcastSh(ws) : this.broadcast(ws));
  }

  // Soat: vaqtni faqat server hisoblaydi
  async clock() {
    return (await this.ctx.storage.get("clock")) || { min: 10, w: 600000, b: 600000, at: null, turn: "w", flag: null };
  }

  left(c, color) {
    return Math.max(0, c[color] - (c.at && c.turn === color ? Date.now() - c.at : 0));
  }

  async run(c, turn, running) {
    c.turn = turn;
    c.at = c.min && running ? Date.now() : null;
    await this.ctx.storage.put("clock", c);
    if (c.at) await this.ctx.storage.setAlarm(c.at + c[turn]);
    else await this.ctx.storage.deleteAlarm();
  }

  // vaqt tugagan bo‘lsa belgilaydi
  async expired(c) {
    if (c.flag) return true;
    if (!c.at || this.left(c, c.turn) > 0) return false;
    c[c.turn] = 0;
    c.flag = c.turn;
    await this.run(c, c.turn, false);
    await (c.sh ? this.broadcastSh() : this.broadcast());
    return true;
  }

  async alarm() {
    const c = await this.clock();
    if (c.at && !(await this.expired(c))) await this.ctx.storage.setAlarm(c.at + c[c.turn]);
  }

  async setClock(min, sh) {
    const c = { min, w: min * 60000, b: min * 60000, at: null, turn: "w", flag: null, sh };
    await this.run(c, "w", false);
  }

  view(c, started) {
    return { min: c.min, w: this.left(c, "w"), b: this.left(c, "b"), running: c.at ? c.turn : null, flag: c.flag, started };
  }

  // o‘yin tugagan bo‘lsa, natija bir marta yoziladi
  async rate(sh) {
    if (await this.ctx.storage.get("rated")) return;
    const white = await this.ctx.storage.get("u:w"), black = await this.ctx.storage.get("u:b");
    if (!white || !black || white === black) return;
    const c = await this.clock();
    let score = c.flag ? (c.flag === "w" ? 0 : 1) : null;
    if (sh) {
      const game = await this.loadSh();
      if (!game.prev) return;
      if (score === null && !shMoves(game.board, game.turn).length) score = game.turn === 1 ? 0 : 1;
    } else {
      const game = await this.load();
      if (game.history().length < 2) return;
      if (score === null) score = game.isCheckmate() ? (game.turn() === "w" ? 0 : 1) : game.isDraw() ? 0.5 : null;
    }
    if (score === null) return;
    await this.ctx.storage.put("rated", true);
    try { await record(this.env, sh ? "sh" : "chess", white, black, score); }
    catch (e) { console.error("statistika yozilmadi", e); }
  }

  async broadcastSh(gone) {
    await this.rate(true);
    const opp = await this.profiles();
    const c = await this.clock();
    const game = await this.loadSh();
    const seats = (await this.ctx.storage.get("seats")) || [];
    for (const ws of this.ctx.getWebSockets()) {
      const { color } = ws.deserializeAttachment();
      try {
        ws.send(JSON.stringify({ ...game, clock: this.view(c, !!(game.prev || game.last?.length)), opp: opp[color], away: !this.online(color === "w" ? "b" : "w", gone), players: seats.length, you: color === "w" ? 1 : color === "b" ? -1 : 0 }));
      } catch {}
    }
  }

  async moveSh(color, text) {
    const game = await this.loadSh();
    const seats = (await this.ctx.storage.get("seats")) || [];
    if (seats.length < 2 || !color) return;
    let data;
    try { data = JSON.parse(text); } catch { return; }
    const c = await this.clock();
    c.sh = true;
    if ([0, 1, 3, 5, 10, 15].includes(data?.clock)) {
      if (game.prev || game.last?.length) return;
      await this.setClock(data.clock, true);
      return this.broadcastSh();
    }
    const flagged = await this.expired(c);
    if (data?.restart) {
      // o‘yin tugagan bo‘lsa darhol, aks holda raqib ham rozi bo‘lsa
      const over = flagged || !shMoves(game.board, game.turn).length;
      const agreed = game.rematch && game.rematch !== color;
      if (over || agreed) {
        await this.swap();
        await this.setClock(c.min, true);
      }
      await this.ctx.storage.put("sh", over || agreed ? { board: shStart(), turn: 1 } : { ...game, rematch: color });
      return this.broadcastSh();
    }
    if (flagged) return;
    if (data?.undo) {
      if (!game.prev) return;
      // yurgan o‘yinchi so‘raydi, raqibi rozi bo‘ladi
      const mover = game.prev.turn === 1 ? "w" : "b";
      if (color === mover) await this.ctx.storage.put("sh", { ...game, ask: true });
      else if (game.ask && (color === "w" || color === "b")) {
        await this.ctx.storage.put("sh", game.prev);
        c[c.turn] = this.left(c, c.turn);
        // boshlang‘ich holatga qaytilsa, soat to‘xtaydi
        await this.run(c, game.prev.turn === 1 ? "w" : "b", !!game.prev.last?.length);
      }
      else return;
      return this.broadcastSh();
    }
    const path = String(data?.path);
    if (color !== (game.turn === 1 ? "w" : "b")) return;
    const move = shMoves(game.board, game.turn).find(m => String(m.path) === path);
    if (!move) return;
    const after = shApply(game.board, move);
    c[color] = this.left(c, color);
    await this.run(c, color === "w" ? "b" : "w", shMoves(after, -game.turn).length > 0);
    await this.ctx.storage.put("sh", {
      board: after, turn: -game.turn, last: move.path,
      prev: { board: game.board, turn: game.turn, last: game.last || [] }
    });
    await this.broadcastSh();
  }

  async broadcast(gone) {
    if (this.ctx.getWebSockets().some(ws => ws.deserializeAttachment().sh)) return this.broadcastSh();
    await this.rate(false);
    const game = await this.load();
    const seats = (await this.ctx.storage.get("seats")) || [];
    const rematch = (await this.ctx.storage.get("rematch")) || null;
    const opp = await this.profiles();
    const ask = (await this.ctx.storage.get("undo")) || null;
    const c = await this.clock();
    for (const ws of this.ctx.getWebSockets()) {
      const { color } = ws.deserializeAttachment();
      try {
        ws.send(JSON.stringify({
          clock: this.view(c, game.history().length > 0), ask, canUndo: game.history().length > 0, away: !this.online(color === "w" ? "b" : "w", gone),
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
    // suhbat: faqat ikki o‘yinchiga yuboriladi, saqlanmaydi
    let message;
    try { message = JSON.parse(text); } catch { return; }
    if (typeof message?.auth === "string") {
      const uid = color && await verify(message.auth, this.env.BOT_TOKEN);
      if (uid) {
        await this.ctx.storage.put("u:" + color, uid);
        await setName(this.env, uid, nameOf(message.auth));
      }
      return;
    }
    // hisoblangan o‘yinda yurish qaytarilmaydi
    if (message?.undo && await this.ctx.storage.get("rated")) return;
    if (typeof message?.chat === "string") {
      const chat = message.chat.trim().slice(0, 200);
      if (!color || !chat) return;
      const out = JSON.stringify({ chat: { from: color, text: chat } });
      for (const other of this.ctx.getWebSockets())
        if (other.deserializeAttachment().color) try { other.send(out); } catch {}
      return;
    }
    if (sh) return this.moveSh(color, text);
    const game = await this.load();
    const seats = (await this.ctx.storage.get("seats")) || [];
    if (seats.length < 2 || !color) return;
    let data;
    try { data = JSON.parse(text); } catch { return; }
    const c = await this.clock();
    c.sh = false;
    if ([0, 1, 3, 5, 10, 15].includes(data?.clock)) {
      if (game.history().length) return;
      await this.setClock(data.clock, false);
      return this.broadcast();
    }
    const flagged = await this.expired(c);
    if (flagged && !data?.restart) return;
    if (data?.undo) {
      // oxirgi yurgan o‘yinchi so‘raydi, raqibi rozi bo‘ladi
      const moves = (await this.ctx.storage.get("moves")) || [];
      if (!moves.length) return;
      const asked = await this.ctx.storage.get("undo");
      if (color !== game.turn()) await this.ctx.storage.put("undo", color);
      else if (asked && asked !== color) {
        await this.ctx.storage.put("moves", moves.slice(0, -1));
        await this.ctx.storage.delete("undo");
        c[c.turn] = this.left(c, c.turn);
        await this.run(c, game.turn() === "w" ? "b" : "w", moves.length > 1);
      } else return;
      return this.broadcast();
    }
    if (data?.restart) {
      const asked = await this.ctx.storage.get("rematch");
      if (flagged || game.isGameOver() || (asked && asked !== color)) {
        await this.swap();
        await this.setClock(c.min, false);
        await this.ctx.storage.delete(["moves", "rematch", "undo"]);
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
      await this.ctx.storage.delete(["rematch", "undo"]);
      c[color] = this.left(c, color);
      await this.run(c, game.turn(), !game.isGameOver());
    } catch { return; }
    await this.broadcast();
  }
}
