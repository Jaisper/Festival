// Minimal SMTP client without dependencies: STARTTLS (port 587) or implicit TLS (port 465), AUTH PLAIN.
// Kept small on purpose; replace this file when a transactional mail service is chosen (spec 003, plan).
import net from 'node:net';
import tls from 'node:tls';

class Connection {
  constructor(socket) {
    this.attach(socket);
  }

  attach(socket) {
    this.socket = socket;
    this.buffer = '';
    this.lines = [];
    this.replies ??= [];
    this.waiters ??= [];
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => {
      this.buffer += chunk;
      let i;
      while ((i = this.buffer.indexOf('\n')) >= 0) {
        const line = this.buffer.slice(0, i).replace(/\r$/, '');
        this.buffer = this.buffer.slice(i + 1);
        this.lines.push(line);
        // Last line of a reply: "250 ok" (space after code), not "250-..." (continuation).
        if (/^\d{3}(?: |$)/.test(line)) {
          const reply = { code: Number(line.slice(0, 3)), text: this.lines.join('\n') };
          this.lines = [];
          const w = this.waiters.shift();
          if (w) w.resolve(reply);
          else this.replies.push(reply);
        }
      }
    });
    socket.on('error', (err) => {
      for (const w of this.waiters.splice(0)) w.reject(err);
    });
  }

  read() {
    if (this.replies.length) return Promise.resolve(this.replies.shift());
    return new Promise((resolve, reject) => this.waiters.push({ resolve, reject }));
  }

  async cmd(line, expect, label = line.split(' ')[0]) {
    const reply = this.read();
    if (line != null) this.socket.write(line + '\r\n');
    const r = await reply;
    if (!expect.includes(r.code)) throw new Error(`SMTP ${label}: ${r.text.split('\n').pop()}`);
    return r;
  }
}

const connect = (opts) => new Promise((resolve, reject) => {
  const socket = opts.secure
    ? tls.connect({ host: opts.host, port: opts.port, servername: opts.host })
    : net.connect({ host: opts.host, port: opts.port });
  socket.setTimeout(30000, () => socket.destroy(new Error('SMTP timeout')));
  socket.once(opts.secure ? 'secureConnect' : 'connect', () => resolve(socket));
  socket.once('error', reject);
});

export function dotStuff(data) {
  return data.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
}

// opts: { host, port, user, pass, secure?, allowInsecure? (tests only), ehloName? }
// mail: { from (envelope address), to (address), data (full RFC 5322 message) }
export async function sendMail(opts, mail) {
  const secure = opts.secure ?? Number(opts.port) === 465;
  const c = new Connection(await connect({ ...opts, secure }));
  const greeting = c.read();
  try {
    const g = await greeting;
    if (g.code !== 220) throw new Error(`SMTP greeting: ${g.text}`);
    const ehlo = opts.ehloName ?? 'localhost';
    let caps = await c.cmd(`EHLO ${ehlo}`, [250]);
    if (!secure) {
      if (/STARTTLS/i.test(caps.text)) {
        await c.cmd('STARTTLS', [220]);
        const plain = c.socket;
        plain.removeAllListeners('data');
        const secured = await new Promise((resolve, reject) => {
          const s = tls.connect({ socket: plain, servername: opts.host }, () => resolve(s));
          s.once('error', reject);
        });
        c.attach(secured);
        caps = await c.cmd(`EHLO ${ehlo}`, [250]);
      } else if (!opts.allowInsecure) {
        throw new Error('SMTP-serveren tilbyder ikke STARTTLS – afbryder');
      }
    }
    if (opts.user) {
      const token = Buffer.from(`\u0000${opts.user}\u0000${opts.pass ?? ''}`).toString('base64');
      await c.cmd(`AUTH PLAIN ${token}`, [235], 'AUTH');
    }
    await c.cmd(`MAIL FROM:<${mail.from}>`, [250], 'MAIL');
    await c.cmd(`RCPT TO:<${mail.to}>`, [250, 251], 'RCPT');
    await c.cmd('DATA', [354]);
    await c.cmd(`${dotStuff(mail.data)}\r\n.`, [250], 'DATA-end');
    await c.cmd('QUIT', [221]).catch(() => {});
  } finally {
    c.socket.end();
  }
}
