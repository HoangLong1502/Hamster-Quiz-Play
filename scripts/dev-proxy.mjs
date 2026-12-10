import http from 'node:http';

const webPort = Number(process.env.WEB_PORT || 3010);
const apiPort = Number(process.env.API_PORT || 3001);
const listenPort = Number(process.env.PROXY_PORT || 3090);

function targetPort(url) {
  return url.startsWith('/socket.io') || url.startsWith('/api/') || url === '/api' ? apiPort : webPort;
}

function forward(req, res) {
  const port = targetPort(req.url || '/');
  const upstream = http.request(
    {
      hostname: '127.0.0.1',
      port,
      path: req.url,
      method: req.method,
      headers: req.headers,
    },
    (upstreamResponse) => {
      res.writeHead(upstreamResponse.statusCode || 502, upstreamResponse.headers);
      upstreamResponse.pipe(res);
    },
  );
  upstream.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' });
    res.end('QuizPlay proxy could not reach the app.');
  });
  req.pipe(upstream);
}

function headerBlock(headers) {
  return Object.entries(headers)
    .flatMap(([key, value]) => {
      if (value == null) return [];
      const values = Array.isArray(value) ? value : [String(value)];
      return values.map((item) => `${key}: ${item}`);
    })
    .join('\r\n');
}

const server = http.createServer(forward);

server.on('upgrade', (req, socket, head) => {
  const port = targetPort(req.url || '/');
  const upstream = http.request({
    hostname: '127.0.0.1',
    port,
    path: req.url,
    method: req.method,
    headers: req.headers,
  });
  upstream.on('upgrade', (upstreamResponse, upstreamSocket, upstreamHead) => {
    socket.write(
      `HTTP/1.1 ${upstreamResponse.statusCode} ${upstreamResponse.statusMessage}\r\n${headerBlock(upstreamResponse.headers)}\r\n\r\n`,
    );
    if (upstreamHead?.length) socket.write(upstreamHead);
    if (head?.length) upstreamSocket.write(head);
    upstreamSocket.pipe(socket);
    socket.pipe(upstreamSocket);
    upstreamSocket.on('error', () => socket.destroy());
    socket.on('error', () => upstreamSocket.destroy());
  });
  upstream.on('error', () => socket.destroy());
  upstream.end();
});

server.listen(listenPort, '127.0.0.1', () => {
  console.log(`QuizPlay proxy http://127.0.0.1:${listenPort} -> web ${webPort}, api ${apiPort}`);
});
