// lib/body.js
// Parsing request body tanpa dependency eksternal: application/x-www-form-urlencoded
// dan multipart/form-data (dipakai untuk upload file arsip).

export function readRawBody(req, maxBytes = 50 * 1024 * 1024) { // default limit 50MB
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export function parseUrlEncoded(buffer) {
  const str = buffer.toString('utf-8');
  const params = new URLSearchParams(str);
  const out = {};
  for (const [k, v] of params.entries()) out[k] = v;
  return out;
}

// Parser multipart/form-data minimal: mengembalikan { fields: {...}, files: { name: {filename, mimeType, data} } }
export function parseMultipart(buffer, contentType) {
  const boundaryMatch = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType);
  if (!boundaryMatch) throw new Error('NO_BOUNDARY');
  const boundary = '--' + (boundaryMatch[1] || boundaryMatch[2]).trim();
  const boundaryBuf = Buffer.from(boundary);
  const parts = [];
  let start = buffer.indexOf(boundaryBuf);
  while (start !== -1) {
    const nextStart = buffer.indexOf(boundaryBuf, start + boundaryBuf.length);
    if (nextStart === -1) break;
    let partBuf = buffer.slice(start + boundaryBuf.length, nextStart);
    // Buang CRLF di awal/akhir part
    if (partBuf.slice(0, 2).toString() === '\r\n') partBuf = partBuf.slice(2);
    if (partBuf.slice(-2).toString() === '\r\n') partBuf = partBuf.slice(0, -2);
    if (partBuf.length > 0) parts.push(partBuf);
    start = nextStart;
  }

  const fields = {};
  const files = {};

  for (const part of parts) {
    const headerEnd = part.indexOf('\r\n\r\n');
    if (headerEnd === -1) continue;
    const headerStr = part.slice(0, headerEnd).toString('utf-8');
    const body = part.slice(headerEnd + 4);

    const nameMatch = /name="([^"]+)"/i.exec(headerStr);
    if (!nameMatch) continue;
    const fieldName = nameMatch[1];
    const filenameMatch = /filename="([^"]*)"/i.exec(headerStr);

    if (filenameMatch) {
      if (!filenameMatch[1]) continue; // input file kosong
      const mimeMatch = /Content-Type:\s*([^\r\n]+)/i.exec(headerStr);
      files[fieldName] = {
        filename: filenameMatch[1],
        mimeType: mimeMatch ? mimeMatch[1].trim() : 'application/octet-stream',
        data: body,
      };
    } else {
      fields[fieldName] = body.toString('utf-8');
    }
  }

  return { fields, files };
}

export async function parseBody(req) {
  const contentType = req.headers['content-type'] || '';
  const buffer = await readRawBody(req);
  if (contentType.startsWith('multipart/form-data')) {
    return parseMultipart(buffer, contentType);
  }
  return { fields: parseUrlEncoded(buffer), files: {} };
}
