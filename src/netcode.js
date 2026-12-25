/**
 * Hides network delay in the browser: an interpolation buffer that adapts to the jitter of the
 * Wi-Fi, prediction of the own player, and a render resolution that adapts to the device.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @returns {any} Snapshot buffer, `predictor()` factory and frame pacing.
 */
export function createNetcode() {
  const net = {
    /** Buffered snapshots, oldest first. */
    snaps: [],
    /** Offset between server time and local time, or `null` before the first snapshot. */
    clock: null,
    /** Current interpolation delay in milliseconds. */
    delay: 60,
    /** Smoothed round trip time in milliseconds. */
    rtt: 0,
    /** Pure network round trip measured by the server, or -1 if unknown. */
    wire: -1,
    /** Upper limit for the device pixel ratio. */
    maxRatio: 2,
  };
  let lateness = [];

  net.reset = () => {
    net.snaps = [];
    net.clock = null;
    lateness = [];
  };

  net.push = (snapshot) => {
    const now = performance.now();
    const drift = snapshot.n - now;
    if (net.clock === null || Math.abs(drift - net.clock) > 1000) {
      net.clock = drift;
      net.snaps = [];
      lateness = [];
    }
    // Follow the fastest packets; decay slowly in case the clocks drift apart.
    net.clock = Math.max(drift, net.clock - 0.05);
    lateness.push(net.clock - drift);
    if (lateness.length > 90) {
      lateness.shift();
    }
    // Wait just long enough for nearly all packets of the last seconds.
    const sorted = [...lateness].sort((a, b) => a - b);
    const wanted = Math.min(200, 38 + sorted[Math.floor((sorted.length - 1) * 0.95)]);
    net.delay += (wanted - net.delay) * (wanted > net.delay ? 0.2 : 0.02);
    net.snaps.push(snapshot);
    if (net.snaps.length > 90) {
      net.snaps.splice(0, 60);
    }
    if (snapshot.ack) {
      const [sent, age, wire] = snapshot.ack;
      net.wire = wire;
      const sample = Math.max(0, now - sent - age);
      net.rtt += (sample - net.rtt) * (net.rtt === 0 ? 1 : 0.08);
      snapshot.at = sent + age;
    }
  };

  /** How far other players are behind the predicted own player, in seconds. */
  net.lag = () => Math.min(0.16, (net.delay + net.rtt) / 1000);

  /**
   * Picks the two snapshots around the render time and reports the ones that became due.
   * `t` goes slightly beyond 1 when packets are late, so movement continues instead of freezing.
   */
  net.sample = (now, onPassed) => {
    const { snaps } = net;
    if (snaps.length === 0 || net.clock === null) {
      return null;
    }
    const target = now + net.clock - net.delay;
    while (snaps.length > 2 && snaps[1].n <= target) {
      onPassed(snaps.shift());
    }
    const a = snaps[0];
    const b = snaps[1] ?? a;
    const t = b.n === a.n ? 1 : Math.max(0, Math.min(1 + 90 / (b.n - a.n), (target - a.n) / (b.n - a.n)));
    return { a, b, t };
  };

  /**
   * Predicts one player locally and gently pulls the result towards the server.
   *
   * `fields` maps numeric state fields to `[gain, limit]`: small errors are corrected with
   * `gain` per snapshot, errors above `limit` almost at once. `angles` lists fields that wrap around.
   */
  net.predictor = ({ fields, angles = [], jump }) => {
    const self = { state: null, history: [], at: 0 };
    const names = Object.keys(fields);
    const difference = (name, a, b) => (angles.includes(name) ? Math.atan2(Math.sin(a - b), Math.cos(a - b)) : a - b);

    self.stop = () => {
      self.state = null;
      self.history = [];
    };

    self.advance = (now, dt, move) => {
      if (!self.state) {
        return;
      }
      const steps = Math.max(1, Math.ceil(dt * 60 - 0.05));
      for (let i = 0; i < steps; i++) {
        move(self.state, dt / steps);
      }
      const entry = { time: now };
      for (const name of names) {
        entry[name] = self.state[name];
      }
      self.history.push(entry);
      while (self.history.length > 0 && self.history[0].time < now - 1500) {
        self.history.shift();
      }
    };

    /** Compares the server state with what was predicted for the same moment. */
    self.correct = (server, at) => {
      if (at === undefined) {
        return;
      }
      self.at = at;
      const { history } = self;
      let i = history.length - 1;
      while (i > 0 && history[i].time > at) {
        i--;
      }
      const past = history[i];
      if (!self.state || (past && jump(past, server))) {
        self.state = { ...self.state, ...server };
        self.history = [];
        return;
      }
      if (!past || past.time > at) {
        return;
      }
      const next = history[i + 1];
      const t = next ? (at - past.time) / (next.time - past.time) : 0;
      for (const name of names) {
        const then = past[name] + (next ? difference(name, next[name], past[name]) * t : 0);
        const error = difference(name, server[name], then);
        const [gain, limit] = fields[name];
        const change = error * (Math.abs(error) > limit ? 0.75 : gain);
        self.state[name] += change;
        for (let k = i; k < history.length; k++) {
          history[k][name] += change;
        }
      }
    };
    return self;
  };

  const pace = { last: 0, sum: 0, count: 0, previous: null, done: false };
  /**
   * Watches the frame rate. Returns `true` when the canvas should be resized because
   * `maxRatio` was changed for a device that cannot keep up.
   */
  net.pace = (now) => {
    const spent = now - pace.last;
    pace.last = now;
    if (pace.done || spent > 120 || spent <= 0) {
      return false;
    }
    pace.sum += spent;
    pace.count++;
    if (pace.count < 90) {
      return false;
    }
    const average = pace.sum / pace.count;
    pace.sum = pace.count = 0;
    const { previous } = pace;
    pace.previous = null;
    if (previous && average > previous.average * 0.93) {
      // Fewer pixels did not help, e.g. in a power saving mode that is fixed to 30 fps.
      net.maxRatio = previous.ratio;
      pace.done = true;
      return true;
    }
    const ratio = Math.min(net.maxRatio, devicePixelRatio || 1);
    if (average > 20 && ratio > 0.75) {
      pace.previous = { average, ratio: net.maxRatio };
      net.maxRatio = Math.max(0.75, ratio * 0.75);
      return true;
    }
    return false;
  };
  return net;
}
