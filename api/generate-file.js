const crypto = require('crypto');

const EICAR_STRING = ['X5O!P%@AP[4\\PZX54(P^)7CC)7}$', 'EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'].join('');

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32Byte(crc, byte) {
  return (CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)) >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crc32Byte(crc, byte);
  return (crc ^ 0xffffffff) >>> 0;
}

function createZipCrypto(password) {
  const keys = [0x12345678, 0x23456789, 0x34567890];
  const update = (byte) => {
    keys[0] = crc32Byte(keys[0], byte);
    keys[1] = (Math.imul((keys[1] + (keys[0] & 0xff)) >>> 0, 134775813) + 1) >>> 0;
    keys[2] = crc32Byte(keys[2], keys[1] >>> 24);
  };
  for (const byte of Buffer.from(password, 'utf8')) update(byte);

  return (plain) => {
    const out = Buffer.alloc(plain.length);
    for (let i = 0; i < plain.length; i++) {
      const temp = (keys[2] | 2) & 0xffff;
      const keyByte = (Math.imul(temp, temp ^ 1) >>> 8) & 0xff;
      out[i] = plain[i] ^ keyByte;
      update(plain[i]);
    }
    return out;
  };
}

function zipEntry(entryName, content, password) {
  const name = Buffer.from(entryName, 'utf8');
  const crc = crc32(content);
  const encrypted = Boolean(password);

  let data = content;
  if (encrypted) {
    const encrypt = createZipCrypto(password);
    const header = crypto.randomBytes(12);
    header[11] = crc >>> 24;
    data = Buffer.concat([encrypt(header), encrypt(content)]);
  }

  const flags = encrypted ? 0x0001 : 0x0000;
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(flags, 6);
  local.writeUInt16LE(0, 8);
  local.writeUInt32LE(0, 10);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(content.length, 22);
  local.writeUInt16LE(name.length, 26);
  local.writeUInt16LE(0, 28);

  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(flags, 8);
  central.writeUInt16LE(0, 10);
  central.writeUInt32LE(0, 12);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(content.length, 24);
  central.writeUInt16LE(name.length, 28);

  return { local: Buffer.concat([local, name, data]), central, name };
}

function buildMultiZip(files, password) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  files.forEach(({ name, content }) => {
    const entry = zipEntry(name, content, password);
    entry.central.writeUInt32LE(offset, 42);
    locals.push(entry.local);
    centrals.push(entry.central, entry.name);
    offset += entry.local.length;
  });

  const centralDirectory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);

  return Buffer.concat([...locals, centralDirectory, end]);
}

function buildZip(entryName, content, password) {
  return buildMultiZip([{ name: entryName, content }], password);
}

function escapePdfText(text) {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function buildPdf(lines) {
  const textOps = lines
    .map((line, index) => `BT /F1 12 Tf 72 ${720 - index * 18} Td (${escapePdfText(line)}) Tj ET`)
    .join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(textOps)} >>\nstream\n${textOps}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  ];

  let body = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(body));
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(body);
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((offset) => {
    body += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

function textLines({ name, eicar, dlp }) {
  const lines = [];
  if (eicar) lines.push(EICAR_STRING);
  lines.push(`Alert consolidation test file: ${name}`);
  if (dlp) lines.push(dlp);
  lines.push(`nonce ${crypto.randomBytes(8).toString('hex')}`);
  return lines;
}

function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const FILE_TYPES = {
  txt: { mime: 'text/plain', build: (lines) => Buffer.from(lines.join('\n') + '\n') },
  csv: {
    mime: 'text/csv',
    build: (lines) => Buffer.from('line,value\n' + lines.map((line, i) => `${i + 1},"${line.replace(/"/g, '""')}"`).join('\n') + '\n')
  },
  html: {
    mime: 'text/html',
    build: (lines) => Buffer.from(`<!doctype html><html><body>\n${lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('\n')}\n</body></html>\n`)
  },
  json: { mime: 'application/json', build: (lines) => Buffer.from(JSON.stringify({ lines }, null, 2)) },
  pdf: { mime: 'application/pdf', build: buildPdf },
  zip: { mime: 'application/zip', build: (lines, name) => buildZip(`${name}.txt`, Buffer.from(lines.join('\n') + '\n')) }
};

const ZIP_PASSWORD = 'password';

function sanitizeName(name) {
  return String(name || 'file').replace(/[^\w.-]/g, '_');
}

function buildFile({ type, name, password, eicar, dlp }) {
  const fileType = FILE_TYPES[type] ? type : 'txt';
  const baseName = sanitizeName(name);
  const lines = textLines({ name: baseName, eicar, dlp });
  const inner = FILE_TYPES[fileType].build(lines, baseName);
  const innerName = `${baseName}.${fileType}`;
  if (!password) return { name: innerName, content: inner, mime: FILE_TYPES[fileType].mime };
  return { name: `${baseName}.zip`, content: buildZip(innerName, inner, ZIP_PASSWORD), mime: 'application/zip' };
}

function generateFile(req, res) {
  const file = buildFile({
    type: req.query.type,
    name: req.query.name,
    password: req.query.password === 'true',
    eicar: req.query.eicar === 'true',
    dlp: req.query.dlp ? String(req.query.dlp) : ''
  });

  res.setHeader('Content-Type', file.mime);
  res.setHeader('Content-Disposition', `attachment; filename="${file.name}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(file.content);
}

function generateBundle(req, res) {
  let rows = [];
  try {
    rows = JSON.parse(String(req.query.rows || '[]'));
  } catch {
    res.status(400).send('rows must be JSON');
    return;
  }
  const files = rows.slice(0, 50).map((row) =>
    buildFile({ type: row.type, name: row.name, password: Boolean(row.password), eicar: Boolean(row.eicar), dlp: row.dlp ? String(row.dlp) : '' })
  );
  const bundleName = `${sanitizeName(req.query.name || 'upload-bundle')}.zip`;

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${bundleName}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(buildMultiZip(files, req.query.password ? String(req.query.password) : ''));
}

module.exports = { generateFile, generateBundle, buildFile, buildMultiZip, FILE_TYPES, ZIP_PASSWORD };
