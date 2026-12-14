/**
 * AnestesioVolante - ZipBuilder (100% Offline Pure JS)
 * Construtor de arquivos ZIP (método STORE = 0, CRC32 IEEE 802.3, flag UTF-8 0x0800).
 * Compatível com Word/OpenXML (.docx), LibreOffice, Google Docs e leitores ZIP padrão.
 * Sem dependências externas / sem ES modules.
 */
(function (global) {
  'use strict';

  var AV = global.AV = global.AV || {};

  // Tabela CRC32 padrão IEEE 802.3 (polinômio 0xEDB88320)
  var CRC32_TABLE = (function () {
    var table = new Uint32Array(256);
    for (var i = 0; i < 256; i++) {
      var c = i;
      for (var k = 0; k < 8; k++) {
        c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) {
      crc = (crc >>> 8) ^ CRC32_TABLE[(crc ^ bytes[i]) & 0xFF];
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  var textEncoder = (typeof TextEncoder !== 'undefined') ? new TextEncoder() : null;

  function encodeUtf8(str) {
    var s = String(str == null ? '' : str);
    if (textEncoder) {
      return textEncoder.encode(s);
    }
    // Fallback manual UTF-8 caso TextEncoder não exista
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var code = s.charCodeAt(i);
      if (code < 0x80) {
        out.push(code);
      } else if (code < 0x800) {
        out.push(0xC0 | (code >> 6), 0x80 | (code & 0x3F));
      } else if (code >= 0xD800 && code <= 0xDBFF && i + 1 < s.length) {
        var next = s.charCodeAt(++i);
        var cp = 0x10000 + (((code - 0xD800) << 10) | (next - 0xDC00));
        out.push(
          0xF0 | (cp >> 18),
          0x80 | ((cp >> 12) & 0x3F),
          0x80 | ((cp >> 6) & 0x3F),
          0x80 | (cp & 0x3F)
        );
      } else {
        out.push(
          0xE0 | (code >> 12),
          0x80 | ((code >> 6) & 0x3F),
          0x80 | (code & 0x3F)
        );
      }
    }
    return new Uint8Array(out);
  }

  function toUint8Array(data) {
    if (data instanceof Uint8Array) {
      return data;
    }
    if (typeof ArrayBuffer !== 'undefined' && data instanceof ArrayBuffer) {
      return new Uint8Array(data);
    }
    if (ArrayBuffer.isView && ArrayBuffer.isView(data)) {
      return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    }
    return encodeUtf8(data);
  }

  function normalizePath(name) {
    return String(name || '')
      .replace(/\\/g, '/')
      .replace(/^\/+/, '');
  }

  function getDosDateTime(date) {
    var d = date instanceof Date ? date : new Date();
    var year = d.getFullYear();
    if (year < 1980) year = 1980;
    var dosTime =
      ((d.getHours() & 0x1F) << 11) |
      ((d.getMinutes() & 0x3F) << 5) |
      ((d.getSeconds() >>> 1) & 0x1F);
    var dosDate =
      (((year - 1980) & 0x7F) << 9) |
      (((d.getMonth() + 1) & 0x0F) << 5) |
      (d.getDate() & 0x1F);
    return { time: dosTime & 0xFFFF, date: dosDate & 0xFFFF };
  }

  /**
   * Constrói um Uint8Array ZIP completo a partir de uma lista de arquivos.
   * @param {Array<{name: string, data: Uint8Array|string, date?: Date}>} files
   * @returns {Uint8Array}
   */
  function buildZipBytes(files) {
    var list = Array.isArray(files) ? files : [];
    var entries = [];
    var localSizeTotal = 0;
    var centralSizeTotal = 0;
    var now = new Date();

    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (!item || !item.name) continue;
      var cleanName = normalizePath(item.name);
      if (!cleanName) continue;

      var nameBytes = encodeUtf8(cleanName);
      var dataBytes = toUint8Array(item.data);
      var crc = crc32(dataBytes);
      var dos = getDosDateTime(item.date || now);
      var size = dataBytes.length >>> 0;

      var localHeaderSize = 30 + nameBytes.length;
      var centralHeaderSize = 46 + nameBytes.length;

      entries.push({
        nameBytes: nameBytes,
        dataBytes: dataBytes,
        crc: crc,
        size: size,
        dosTime: dos.time,
        dosDate: dos.date,
        localOffset: localSizeTotal
      });

      localSizeTotal += localHeaderSize + size;
      centralSizeTotal += centralHeaderSize;
    }

    var eocdSize = 22;
    var totalSize = localSizeTotal + centralSizeTotal + eocdSize;
    var buffer = new Uint8Array(totalSize);
    var view = new DataView(buffer.buffer);
    var offset = 0;

    // 1. Local File Headers + Data
    for (var j = 0; j < entries.length; j++) {
      var e = entries[j];
      view.setUint32(offset, 0x04034b50, true);      // Local file header signature
      view.setUint16(offset + 4, 20, true);          // Version needed to extract (2.0)
      view.setUint16(offset + 6, 0x0800, true);      // General purpose bit flag (UTF-8)
      view.setUint16(offset + 8, 0, true);           // Compression method (0 = STORE)
      view.setUint16(offset + 10, e.dosTime, true);  // Last mod file time
      view.setUint16(offset + 12, e.dosDate, true);  // Last mod file date
      view.setUint32(offset + 14, e.crc, true);      // CRC-32
      view.setUint32(offset + 18, e.size, true);     // Compressed size
      view.setUint32(offset + 22, e.size, true);     // Uncompressed size
      view.setUint16(offset + 26, e.nameBytes.length, true); // File name length
      view.setUint16(offset + 28, 0, true);          // Extra field length
      buffer.set(e.nameBytes, offset + 30);
      offset += 30 + e.nameBytes.length;

      if (e.size > 0) {
        buffer.set(e.dataBytes, offset);
        offset += e.size;
      }
    }

    // 2. Central Directory Headers
    var centralDirOffset = offset;
    for (var k = 0; k < entries.length; k++) {
      var c = entries[k];
      view.setUint32(offset, 0x02014b50, true);      // Central file header signature
      view.setUint16(offset + 4, 20, true);          // Version made by
      view.setUint16(offset + 6, 20, true);          // Version needed to extract
      view.setUint16(offset + 8, 0x0800, true);      // General purpose bit flag (UTF-8)
      view.setUint16(offset + 10, 0, true);          // Compression method (0 = STORE)
      view.setUint16(offset + 12, c.dosTime, true);  // Last mod file time
      view.setUint16(offset + 14, c.dosDate, true);  // Last mod file date
      view.setUint32(offset + 16, c.crc, true);      // CRC-32
      view.setUint32(offset + 20, c.size, true);     // Compressed size
      view.setUint32(offset + 24, c.size, true);     // Uncompressed size
      view.setUint16(offset + 28, c.nameBytes.length, true); // File name length
      view.setUint16(offset + 30, 0, true);          // Extra field length
      view.setUint16(offset + 32, 0, true);          // File comment length
      view.setUint16(offset + 34, 0, true);          // Disk number start
      view.setUint16(offset + 36, 0, true);          // Internal file attributes
      view.setUint32(offset + 38, 0, true);          // External file attributes
      view.setUint32(offset + 42, c.localOffset, true); // Relative offset of local header
      buffer.set(c.nameBytes, offset + 46);
      offset += 46 + c.nameBytes.length;
    }

    var centralDirSize = offset - centralDirOffset;

    // 3. End of Central Directory Record (EOCD)
    view.setUint32(offset, 0x06054b50, true);        // EOCD signature
    view.setUint16(offset + 4, 0, true);             // Number of this disk
    view.setUint16(offset + 6, 0, true);             // Disk where central directory starts
    view.setUint16(offset + 8, entries.length, true);  // Entries on this disk
    view.setUint16(offset + 10, entries.length, true); // Total entries
    view.setUint32(offset + 12, centralDirSize, true); // Size of central directory
    view.setUint32(offset + 16, centralDirOffset, true); // Offset of central directory
    view.setUint16(offset + 20, 0, true);            // ZIP file comment length

    return buffer;
  }

  /**
   * ZipBuilder pode ser usado como:
   * - `new window.AV.ZipBuilder()` -> `.addFile(name, data).build(mimeType)`
   * - `window.AV.ZipBuilder.createBlob(files, mimeType)`
   * - `window.AV.ZipBuilder(files, mimeType)` -> retorna Blob diretamente
   */
  function ZipBuilder(files, mimeType) {
    if (!(this instanceof ZipBuilder)) {
      if (Array.isArray(files)) {
        return ZipBuilder.createBlob(files, mimeType);
      }
      return new ZipBuilder();
    }
    this._files = Array.isArray(files) ? files.slice() : [];
    this._defaultMime = mimeType || 'application/zip';
  }

  ZipBuilder.prototype.addFile = function (name, data, date) {
    this._files.push({ name: name, data: data, date: date });
    return this;
  };

  ZipBuilder.prototype.toUint8Array = function () {
    return buildZipBytes(this._files);
  };

  ZipBuilder.prototype.build = function (mimeType) {
    var bytes = this.toUint8Array();
    return new Blob([bytes], { type: mimeType || this._defaultMime || 'application/zip' });
  };

  ZipBuilder.prototype.toBlob = ZipBuilder.prototype.build;

  ZipBuilder.buildBytes = buildZipBytes;
  ZipBuilder.crc32 = crc32;
  ZipBuilder.encodeUtf8 = encodeUtf8;

  ZipBuilder.createBlob = function (files, mimeType) {
    var bytes = buildZipBytes(files);
    return new Blob([bytes], { type: mimeType || 'application/zip' });
  };

  ZipBuilder.build = ZipBuilder.createBlob;

  AV.ZipBuilder = ZipBuilder;
})(typeof window !== 'undefined' ? window : globalThis);
