/* tia/circuits/fol.js: the output source followers, as in the schematic (tia/REPORT_SCHEMATIC.md). Each side: an NMOS with its
   drain on VDD, a sink on v_nbias and a 300 ohm load to ground under its source. The minus side is the mirror image. The output
   follows the gate a little lower and a little smaller, at a low resistance.
   Signs: light pulls output_CG down and six stages keep that sign, so Vo6+ and Vo7+ fall for a 1 and Vo6- and Vo7- rise. */
(function () {
  'use strict';
  const reg = window.TIACircuits = window.TIACircuits || { defs: {}, register(id, def) { def.id = id; this.defs[id] = def; return def; } };
  reg.register('fol', {
    size: { w: 20, h: 13 }, view: { yaw: 0, pitch: 0.3 },
    build(ctx) {
      const S = ctx.FX.sym, sh = ctx.sheet, gold = ctx.COL.cur, pos = ctx.COL.pos, neg = ctx.COL.neg, ice = ctx.COL.bias;
      const X = 5, XR = 2.8, YM = 2.3, YO = 0.3, YI = -1.9, YG = -3.6, YB = -4.9, XP = 8.4;    // column of each follower and of its load; rows: follower, output, sink, ground, bias bus; ports
      const mk = (sg, c, f, i, r, nin, nout, pin, pout) => {             // one side; sg = -1 left (plus), +1 right (minus)
        const m = ctx.dev(f, S.nmos({ color: gold, gateColor: c }), sg * X, YM, { mirror: sg > 0 }), cs = ctx.dev(i, S.nmos({ color: gold, gateColor: ice }), sg * X, YI, { mirror: sg > 0 });
        const rl = ctx.dev(r, S.resistor({ color: gold }), sg * XR, YI, { top: 0 });
        sh.put(S.vdd({ name: 'VDD' }), sg * X, 4.4); ctx.net('vdd', sh.wire([[sg * X, 4.4], m.p.d], { color: gold })).setLevel(0.5);
        [[cs, X, 's'], [rl, XR, 'b']].forEach(q => { sh.put(S.ground(), sg * q[1], YG); sh.wire([q[0].p[q[2]], [sg * q[1], YG]], { color: gold }).setLevel(0.3); });
        const ip = sh.put(S.port({ name: pin, color: c }), sg * XP, YM), op = sh.put(S.port({ name: pout, color: c }), sg * 1.4, YO);
        const wi = sh.wire([ip.p.a, m.p.g], { color: c }), wo = [sh.wire([m.p.s, cs.p.d], { color: c }), sh.wire([[sg * X, YO], op.p.a], { color: c }), sh.wire([[sg * XR, YO], rl.p.a], { color: c })];
        const d = [sh.dot([sg * X, YO], { color: c }), sh.dot([sg * XR, YO], { color: c })];
        const wb = sh.wire([cs.p.g, [sg * 7, YI], [sg * 7, YB], [0, YB]], { color: ice }); ctx.net('vnbias', wb); wb.setLevel(0.5);
        sh.wire([[sg * (X + 0.29), YM], [0, YM]], { width: 0.05 }).setLevel(0.25);                                  // the follower's body, to the ground in the middle
        sh.wire([[sg * (X + 0.29), YI], [sg * X, YI], [sg * X, YI - 0.36]], { color: gold, width: 0.05 }).setLevel(0.2);
        ctx.net(nin, wi); ctx.net(nout, wo); cs.setGate(0.5); cs.set(0.6); m.set(0.75);
        return { m, rl, ip, op, wi, wo, d, fm: ctx.flow([[sg * X, 4.4], [sg * X, YO]], 12), fs: ctx.flow([[sg * X, YO], [sg * X, YG]], 8), fr: ctx.flow([[sg * X, YO], [sg * XR, YO], [sg * XR, YG]], 12) };
      };
      const a = mk(-1, neg, 'fol.m1', 'fol.i1', 'fol.r1', 's6p', 'outp', 'Vo6+', 'Vo7+'), b = mk(1, pos, 'fol.m2', 'fol.i2', 'fol.r2', 's6n', 'outn', 'Vo6-', 'Vo7-');
      sh.wire([[0, YM], [0, YG]], { width: 0.05 }).setLevel(0.25); sh.put(S.ground(), 0, YG); sh.dot([0, YM], {}).set(0.3);
      const vb = sh.put(S.port({ name: 'v_nbias', color: ice }), -XP, YI), wv = sh.wire([vb.p.a, [-7, YI]], { color: ice }); ctx.net('vnbias', wv); wv.setLevel(0.5); vb.set(0.5); sh.dot([-7, YI], { color: ice }).set(0.5);
      const live = { g: 0, out: 0 }, SN = ['s0', 's1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's10'];
      const paint = (q, g, o, dt) => {
        const lg = ctx.lv(g), lo = ctx.lv(o); q.m.setGate(lg); q.wi.setLevel(lg); q.ip.set(lg); for (let i = 0; i < 3; i++) q.wo[i].setLevel(lo); q.op.set(lo); q.d[0].set(lo); q.d[1].set(lo);
        q.m.set(0.7 + 0.15 * o); q.rl.set(0.55 + 0.35 * o); q.fm.update(dt, 2.4 + 0.5 * o); q.fs.update(dt, 1.1); q.fr.update(dt, 1.3 + 0.5 * o);      // the sink's current is steady; the load's follows the output voltage
      };
      let an = null;
      return { live,
        facts() { return an && an.stages ? 'Live model, set by the sliders: gain ' + an.stages[an.stages.length - 1].gain.toFixed(2) + ', output resistance about ' + Math.round(an.rout) + ' Ω, driving a small capacitor. The schematic drives 300 Ω instead.' : ''; },
        update(env) { an = env.a; const g = live.g = -env.n(SN[env.N]), o = live.out = -env.n('vout'); paint(a, g, o, env.dt); paint(b, -g, -o, env.dt); }   // the gates are the last gain stage's two outputs
      };
    }
  });
})();
