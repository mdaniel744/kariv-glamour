// Minimal GitHub webhook receiver: verifies the HMAC signature on push
// events, then runs deploy.sh. No dependencies beyond Node's built-ins.
const http = require('http');
const crypto = require('crypto');
const { execFile } = require('child_process');
const path = require('path');

const PORT = process.env.WEBHOOK_PORT || 9003;
const SECRET = process.env.WEBHOOK_SECRET;

if (!SECRET) {
  console.error('WEBHOOK_SECRET is not set — refusing to start.');
  process.exit(1);
}

function verifySignature(payload, signatureHeader) {
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return false;
  const expected = 'sha256=' + crypto.createHmac('sha256', SECRET).update(payload).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signatureHeader);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Parse only signed data. GitHub can deliver JSON directly or in a form field.
// Never pass a payload-provided path, SHA or branch to the shell.
function isMainPush(body, contentType) {
  try {
    const raw = body.toString('utf8');
    const payload = JSON.parse(contentType?.split(';')[0] === 'application/x-www-form-urlencoded'
      ? new URLSearchParams(raw).get('payload') : raw);
    return payload?.repository?.full_name?.toLowerCase() === 'mdaniel744/kariv-glamour'
      && payload.ref === 'refs/heads/main' && payload.deleted === false
      && typeof payload.after === 'string' && /^(?!0{40}$)[a-f0-9]{40}$/i.test(payload.after);
  } catch {
    return false;
  }
}

const server = http.createServer((req, res) => {
  if (req.method !== 'POST') {
    res.writeHead(405, { 'Content-Type': 'text/plain' });
    res.end('Method Not Allowed');
    return;
  }

  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => {
    const body = Buffer.concat(chunks);

    if (!verifySignature(body, req.headers['x-hub-signature-256'])) {
      res.writeHead(401, { 'Content-Type': 'text/plain' });
      res.end('Invalid signature');
      return;
    }

    const event = req.headers['x-github-event'];
    if (event !== 'push' || !isMainPush(body, req.headers['content-type'])) {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('Ignored event');
      return;
    }

    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('Deploy started');

    const deployScript = path.join(__dirname, 'deploy.sh');
    execFile('bash', [deployScript, '--webhook'], (error, stdout, stderr) => {
      if (error) {
        console.error('Deploy failed:', error.message);
        console.error(stderr);
        return;
      }
      console.log(stdout);
    });
  });
});

server.listen(PORT, () => {
  console.log(`Webhook server listening on port ${PORT}`);
});
