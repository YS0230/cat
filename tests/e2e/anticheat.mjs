// A hostile client against the real server, while an honest room next door must not notice.
import assert from 'node:assert/strict';
import { BODY, CATCH, TRANSFORM } from '../../shared/constants/index.ts';
import { Bot, inPhase, lobby, quantile, sleep, start } from './lib/bot.mjs';
import { MAPS } from './lib/route.mjs';
import { phases, startServer } from './lib/server.mjs';

const ORIGIN = 'https://play.example.com';
const server = await startServer({ env: { ...phases(1, 2, 45, 5), CLIENT_ORIGIN: `${ORIGIN}/, https://other.example.com`, MAX_CONNECTIONS: '60' } }), { port } = server;
const ok = (s) => console.log('ok  ', s);

try {
  const honest = await lobby(port, 3, { tag: 'H' });
  await start(honest);
  for (const b of honest) b.run();
  const bots = await lobby(port, 4), { human, cats: [cheat, cat, prey] } = await start(bots);
  for (const b of bots) b.run();
  await inPhase([...bots, ...honest], 'PLAYING');
  for (const b of honest) b.clear();
  await sleep(300);

  /* speed */
  {
    // Ten times the inputs a client may send, as fast as the rate limit allows.
    cheat.stop();
    const from = { ...cheat.self.move }, t0 = Date.now();
    let seq = 1e6, path = 0, last = from, best = 0;
    const flood = setInterval(() => cheat.send('PLAYER_INPUT', { inputs: Array.from({ length: 8 }, () => ({ seq: seq++, mx: Math.sin(yaw), mz: Math.cos(yaw), yaw, sprint: true, jump: false, crouch: false })) }), 16);
    let yaw = Math.atan2(-from.x, -from.z);
    const turn = setInterval(() => { yaw += 0.35; }, 100), window = [];
    while (Date.now() - t0 < 4000) {
      await sleep(66);
      const m = cheat.self.move;
      path += Math.hypot(m.x - last.x, m.z - last.z); last = { ...m };
      window.push([cheat.snapshot.now, path]);
      const old = window.find(([t]) => cheat.snapshot.now - t <= 1000);
      if (cheat.snapshot.now - old[0] > 800) best = Math.max(best, ((path - old[1]) / (cheat.snapshot.now - old[0])) * 1000);
    }
    clearInterval(flood); clearInterval(turn);
    assert.ok(best <= BODY.cat.sprint * 1.12, `speed hack reached ${best.toFixed(2)} m/s`);
    ok(`speed: 8 inputs per message at 60/s gives at most ${best.toFixed(2)} m/s over any second (sprint is ${BODY.cat.sprint})`);
  }
  /* teleport */
  {
    const before = { ...cat.self.move };
    cat.stop();
    cat.raw(JSON.stringify({ t: 'PLAYER_INPUT', room: '', pid: '', seq: 1e6, p: { inputs: [{ seq: 1e6, mx: 0, mz: 0, yaw: 0, sprint: false, jump: false, crouch: false, x: 5, y: 9, z: 5 }], pos: { x: 5, y: 9, z: 5 } } }));
    cat.raw(JSON.stringify({ t: 'PLAYER_INPUT', room: '', pid: '', seq: 1e6 + 1, p: { inputs: [{ seq: 1e6 + 1, mx: 900, mz: 0, yaw: 0, sprint: true, jump: false, crouch: false }] } }));
    cat.raw(JSON.stringify({ t: 'PLAYER_MOVED', room: '', pid: '', seq: 1e6 + 2, p: { pos: { x: 0, y: 0, z: 0 } } }));
    await sleep(400);
    assert.ok(Math.hypot(cat.self.move.x - before.x, cat.self.move.z - before.z) < 0.05, 'position fields are ignored');
    assert.equal(cat.errors.filter((e) => e === 'BAD_MESSAGE').length, 2);
    // Its message counter is now far ahead, so take the seat again with a fresh socket.
    await cat.resume(port); cat.run();
    ok('teleport: position fields ignored, oversized steps and server-only messages refused');
  }
  /* cooldown */
  {
    prey.clear();
    const t0 = Date.now();
    while (Date.now() - t0 < 4000) { prey.send('TRANSFORM', {}); prey.send('USE_SKILL', { skill: 'dash' }); await sleep(160); }
    const changed = prey.of('PLAYER_TRANSFORMED').filter((p) => p.entityId === prey.self.entityId).length;
    assert.ok(changed <= 1 && prey.of('WORLD_EVENT').filter((e) => e.skill === 'dash' && e.entityId === prey.self.entityId).length <= 1, 'one use each');
    assert.ok(prey.errors.includes('ON_COOLDOWN'));
    ok(`cooldown: 25 transforms and dashes in 4 s give ${changed} transform (cooldown ${TRANSFORM.COOLDOWN_MS / 1000} s)`);
  }
  /* range and roles */
  {
    const far = MAPS.living_room.interactables.filter((o) => o.kind !== 'box').sort((a, b) => cat.dist(b.pos) - cat.dist(a.pos))[0];
    await sleep(300); cat.errors = []; human.errors = [];
    cat.send('INTERACT_OBJECT', { objectId: far.id }); cat.send('INTERACT_OBJECT', { objectId: '__proto__' });
    cat.send('CATCH_ATTEMPT', { yaw: 0 }); cat.send('USE_SKILL', { skill: 'area_scan' }); cat.send('PLAYER_ACTION', { kind: 'start' });
    human.send('TRANSFORM', {}); human.send('USE_SKILL', { skill: 'dash' });
    await sleep(300);
    assert.deepEqual(cat.errors, ['OUT_OF_RANGE', 'NOT_ALLOWED', 'NOT_ALLOWED', 'NOT_ALLOWED', bots[0] === cat ? 'GAME_IN_PROGRESS' : 'NOT_HOST']);
    assert.deepEqual(human.errors, ['NOT_ALLOWED', 'NOT_ALLOWED']);
    // The human claims a hit on the farthest cat, five times.
    human.clear();
    for (let i = 0; i < 5; i++) {
      const e = [...human.ents.values()].filter((x) => x.kind === 'cat').sort((a, b) => human.dist(b) - human.dist(a))[0];
      assert.ok(human.dist(e) > CATCH.RANGE + 1);
      human.send('CATCH_ATTEMPT', { targetId: e.id, yaw: Math.atan2(e.x - human.self.move.x, e.z - human.self.move.z) });
      await sleep(250);
    }
    await sleep(300);
    assert.equal(human.self.catches, 0);
    assert.equal(human.of('WORLD_EVENT').filter((e) => e.e === 'catch_swing').length, 1, 'one swing inside the cooldown');
    ok('range and roles: far objects, far catches, wrong-role and host-only requests refused');
  }
  /* spoofed identity and replays */
  {
    const victim = prey.id;
    cat.raw(JSON.stringify({ t: 'LEAVE_ROOM', room: cat.code, pid: victim, seq: 5e6, p: {} }));
    await prey.until('the liar left', () => prey.room.players.length === 3);
    assert.ok(prey.room.players.some((p) => p.id === victim) && !prey.room.players.some((p) => p.id === cat.id), 'only the sender leaves');
    const t = await new Bot('thief').open(port);
    t.send('JOIN_ROOM', { code: cat.code, token: 'x'.repeat(36), name: 't', skin: 'gray' });
    await t.until('refused', () => t.errors.includes('SESSION_EXPIRED'));
    t.raw(JSON.stringify({ t: 'CREATE_ROOM', room: '', pid: '', seq: 0, p: { name: 't', skin: 'gray', isPublic: false, map: 'living_room' } }));
    await sleep(300);
    assert.equal(t.room, null, 'a replayed sequence number is ignored');
    t.drop();
    ok('identity: a foreign player id in the envelope is ignored, foreign tokens and replays are refused');
  }
  /* computers: control */
  {
    const [host, guest, third] = await lobby(port, 3, { computers: 1 }), bot = host.room.players.find((x) => x.isBot);
    const act = async (b, a) => { b.errors = []; b.send('PLAYER_ACTION', a); await sleep(120); return b.errors.join(); };
    const wishes = [{ kind: 'add_bot' }, { kind: 'remove_bot', id: bot.id }, { kind: 'set_difficulty', difficulty: 'easy' }];
    for (const w of wishes) assert.equal(await act(guest, w), 'NOT_HOST', w.kind);
    assert.ok(host.room.players.length === 4 && host.room.botDifficulty === 'normal', 'a guest changed nothing');
    assert.equal(await act(host, { kind: 'remove_bot', id: guest.id }), 'NOT_ALLOWED', 'people cannot be removed as computers');
    assert.equal(await act(guest, { kind: 'set_role', role: 'human' }), '', 'everybody picks their own role');
    assert.deepEqual(host.room.players.filter((x) => x.wish !== 'random').map((x) => x.id), [guest.id], 'and only their own');
    assert.equal(await act(guest, { kind: 'set_role', role: 'random' }), '');
    assert.equal(await act(host, { kind: 'set_difficulty', difficulty: 'god' }), 'BAD_MESSAGE');
    for (let i = 0; i < 5; i++) assert.equal(await act(host, { kind: 'add_bot' }), '');
    assert.equal(await act(host, { kind: 'add_bot' }), 'ROOM_FULL');
    // A computer's id is public in the lobby, but opens nothing.
    const t = await new Bot('thief').open(port);
    for (const token of [bot.id, 'null', 'undefined']) t.send('JOIN_ROOM', { code: host.code, token, name: 't', skin: 'gray' });
    await t.until('refused', () => t.errors.length === 3);
    assert.ok(t.errors.every((e) => e === 'SESSION_EXPIRED') && !t.room, 'the seat of a computer cannot be taken over');
    t.errors = [];
    for (const solo of [{ role: 'cat', players: 10, difficulty: 'easy' }, { role: 'cat', players: 2, difficulty: 'easy' }, { role: 'god', players: 5, difficulty: 'easy' }]) t.send('CREATE_ROOM', { name: 't', skin: 'gray', isPublic: false, map: 'living_room', solo });
    await t.until('refused', () => t.errors.length === 3);
    assert.ok(t.errors.every((e) => e === 'BAD_MESSAGE') && !t.room);
    t.drop();
    await start([host, guest, third]);
    for (const w of wishes) { assert.equal(await act(guest, w), 'NOT_HOST'); assert.equal(await act(host, w), 'GAME_IN_PROGRESS'); }
    for (const b of [host, guest, third]) b.drop();
    ok('computers: only the host adds, removes and sets them, only in the lobby, at most nine seats; their seats cannot be taken over');
  }
  /* computers: secrets */
  {
    // Three people and three computers, until a person is the human and can record everything it is sent.
    let room = [], spy = null;
    for (let i = 0; i < 12 && !spy; i++) {
      room = await lobby(port, 3, { computers: 3, tag: `S${i}` });
      for (const b of room) b.log = [];
      spy = (await start(room)).human ?? null;
      if (!spy) for (const b of room) b.drop();
    }
    assert.ok(spy, 'a person became the human');
    const people = room.filter((b) => b !== spy), others = new Set(spy.room.players.map((x) => x.id).filter((id) => id !== spy.id));
    for (const b of people) b.playCat();
    // Stands next to cats and swings, so that catches and respawns are part of the record.
    spy.playHuman();
    await inPhase(room, 'PLAYING');
    people[0].drop(); await sleep(1500); await people[0].resume(port); people[0].playCat();
    await inPhase(room, 'RESULTS', 70000);
    const from = spy.log.findIndex((m) => m.t === 'GAME_STARTED'), to = spy.log.findIndex((m) => m.t === 'ROOM_STATE' && m.p.room.phase === 'RESULTS'), record = spy.log.slice(from, to);
    const states = record.filter((m) => m.t === 'ROOM_STATE'), kinds = {};
    for (const m of record) kinds[m.t] = (kinds[m.t] ?? 0) + 1;
    assert.ok(states.length >= 2 && kinds.GAME_STATE > 500, 'the record covers the match');
    for (const { p } of states) for (const x of p.room.players) if (x.id !== spy.id) assert.deepEqual([x.isBot, x.connected, x.ready, x.isHost, x.role], [false, true, true, false, 'cat'], 'every other seat looks the same');
    for (const m of record) {
      if (m.t === 'ROOM_STATE' || m.t === 'GAME_ENDED') continue;
      const text = JSON.stringify(m);
      for (const id of others) assert.ok(!text.includes(id), `${m.t} names a seat`);
      assert.ok(!/"(?:isBot|allies|bot)"/.test(text), `${m.t} says too much`);
    }
    // Cats are told their team, but not who of it is a computer.
    const team = people[1].log.filter((m) => m.t === 'ROOM_STATE' && !['WAITING', 'RESULTS'].includes(m.p.room.phase));
    assert.ok(team.length && team.every((m) => m.p.room.players.every((x) => !x.isBot)), 'cats see no labels during the match');
    assert.equal(spy.room.players.filter((x) => x.isBot).length, 3, 'labels are back in the results');
    ok(`computers: ${record.length} messages to a human (${kinds.PLAYER_CAUGHT ?? 0} catches) name no seat, mark no computer and hide a dropped line`);
    for (const b of room) b.drop();
  }
  /* malformed and oversized */
  {
    const junk = ['', '{', 'null', '[]', '42', '{"t":"PING"}', '{"t":"__proto__","room":"","pid":"","seq":1,"p":{}}', '{"t":"constructor","room":"","pid":"","seq":1,"p":{}}',
      '{"t":"PING","room":"","pid":"","seq":1,"p":{"c":1e999}}', '{"t":"CREATE_ROOM","room":"","pid":"","seq":1,"p":{"name":"  ","skin":"orange","isPublic":true,"map":"living_room"}}',
      '{"t":"CREATE_ROOM","room":"","pid":"","seq":1,"p":{"name":"a","skin":"orange","isPublic":true,"map":"constructor"}}', '['.repeat(4000), Buffer.from([0, 255, 1])];
    const b = await new Bot('junk').open(port);
    for (const j of junk) b.raw(j);
    await b.until('answers', () => b.errors.length === junk.length);
    assert.ok(b.errors.every((e) => e === 'BAD_MESSAGE') && b.closeCode === 0);
    for (let i = 0; i < 40; i++) b.raw('{');
    await b.until('kicked', () => b.closeCode === 1008);
    const big = await new Bot('big').open(port);
    big.raw(JSON.stringify({ t: 'PING', room: '', pid: '', seq: 0, p: { c: 1, pad: 'x'.repeat(5000) } }));
    await big.until('too big', () => big.closeCode === 1009);
    ok(`malformed: ${junk.length} kinds of junk answered with BAD_MESSAGE, a stream of it closes 1008, 5 kB closes 1009`);
  }
  /* flood */
  {
    const floods = await Promise.all(Array.from({ length: 5 }, () => new Bot('flood').open(port)));
    const t0 = Date.now();
    while (Date.now() - t0 < 2500 && floods.some((f) => !f.closeCode)) { for (const f of floods) for (let i = 0; i < 40; i++) f.send('PING', { c: i }); await sleep(20); }
    assert.ok(floods.every((f) => f.closeCode === 1008), `flooders are closed: ${floods.map((f) => f.closeCode)}`);
    ok(`flood: five sockets at 2000 messages/s closed after ${Date.now() - t0} ms`);
    const guess = await new Bot('guess').open(port), t1 = Date.now();
    for (let i = 0; i < 60; i++) { guess.send('JOIN_ROOM', { code: `AAAA${'ABCDEFGHJK'[i % 10]}`, name: 'g', skin: 'gray' }); await sleep(50); }
    await sleep(100);
    const tried = guess.errors.filter((e) => e === 'ROOM_NOT_FOUND').length;
    assert.ok(tried <= 6 + 2 * ((Date.now() - t1) / 1000) + 1, `${tried} codes tried`);
    guess.drop();
    ok(`room codes: ${tried} guesses in 3 s per socket got an answer`);
  }
  /* origins, directly and as behind Render's proxy */
  {
    const connect = (headers) => new Bot('o').open(port, { headers }).then((b) => { b.drop(); return true; }, () => false);
    const forwarded = { Host: 'cat-act-normal.onrender.com', 'X-Forwarded-Proto': 'https', 'X-Forwarded-For': '203.0.113.7, 10.0.0.1', 'X-Forwarded-Host': 'cat-act-normal.onrender.com' };
    const table = [
      ['same host', { Origin: `http://127.0.0.1:${port}` }, true],
      ['listed origin', { Origin: ORIGIN }, true],
      ['second listed origin', { Origin: 'https://other.example.com' }, true],
      ['foreign origin', { Origin: 'https://evil.example' }, false],
      ['look-alike origin', { Origin: `${ORIGIN}.evil.example` }, false],
      ['sandboxed page', { Origin: 'null' }, false],
      ['garbage origin', { Origin: 'not a url' }, false],
      ['behind TLS proxy, own page', { ...forwarded, Origin: 'https://cat-act-normal.onrender.com' }, true],
      ['behind TLS proxy, foreign page', { ...forwarded, Origin: 'https://evil.example' }, false],
      ['foreign page forging X-Forwarded-Host', { ...forwarded, 'X-Forwarded-Host': 'evil.example', Origin: 'https://evil.example' }, false],
    ];
    for (const [what, headers, want] of table) assert.equal(await connect(headers), want, what);
    ok(`origins: ${table.length} cases, including a TLS proxy's headers`);
  }
  /* connection limit */
  {
    const many = [];
    for (let i = 0; i < 70; i++) many.push(await new Bot('m').open(port).catch(() => null));
    const open = many.filter(Boolean).length;
    assert.ok(open < 60 && (await server.health()).status === 'ok', 'the limit holds and HTTP still answers');
    for (const b of many) b?.drop();
    ok(`connections: refused above MAX_CONNECTIONS (${open} more accepted)`);
  }
  const gaps = honest.flatMap((b) => b.snapGaps);
  assert.ok(honest.every((b) => b.closeCode === 0 && !b.errors.length) && quantile(gaps, 0.99) < 130, `honest room: p99 gap ${quantile(gaps, 0.99)}`);
  assert.equal(server.stderr, '');
  ok(`honest room meanwhile: ${gaps.length} snapshots, gap p99 ${quantile(gaps, 0.99).toFixed(0)} ms, max ${Math.max(...gaps).toFixed(0)} ms`);
  console.log('ANTICHEAT OK');
} finally { await server.stop(); }
// Bots may still hold sockets.
process.exit();
