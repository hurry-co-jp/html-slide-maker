/**
 * 依存ゼロ・Pure JavaScript による ZIP アーカイブ処理（パック / アンパック）
 * ブラウザ標準の ArrayBuffer, CompressionStream / DecompressionStream を利用
 */

class ZipArchive {
  constructor() {
    this.files = new Map(); // path -> Uint8Array
  }

  // CRC-32 テーブル生成
  static get crcTable() {
    if (!this._crcTable) {
      const table = new Uint32Array(256);
      for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) {
          c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        }
        table[i] = c >>> 0;
      }
      this._crcTable = table;
    }
    return this._crcTable;
  }

  // CRC-32 計算
  static crc32(uint8) {
    const table = this.crcTable;
    let crc = 0xffffffff;
    for (let i = 0; i < uint8.length; i++) {
      crc = table[(crc ^ uint8[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  // DOS 日時形式への変換 (Time: 16bit, Date: 16bit)
  static getDosDateTime(date = new Date()) {
    const time = ((date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1)) & 0xffff;
    const dosDate = (((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()) & 0xffff;
    return { time, date: dosDate };
  }

  // ファイルを追加 (path: 相対パス, data: Uint8Array | ArrayBuffer | Blob | string)
  async file(path, data) {
    // パスの正規化（先頭のスラッシュを除去）
    const cleanPath = path.replace(/^\/+/, '');
    if (data instanceof Uint8Array) {
      this.files.set(cleanPath, data);
    } else if (data instanceof ArrayBuffer) {
      this.files.set(cleanPath, new Uint8Array(data));
    } else if (data instanceof Blob) {
      const buf = await data.arrayBuffer();
      this.files.set(cleanPath, new Uint8Array(buf));
    } else if (typeof data === 'string') {
      const enc = new TextEncoder();
      this.files.set(cleanPath, enc.encode(data));
    } else {
      throw new Error(`未対応のデータ形式です: ${typeof data}`);
    }
  }

  // ZIP バイナリ（Blob）を生成
  async generateBlob(options = { compress: true }) {
    const encoder = new TextEncoder();
    const localHeaders = [];
    const centralHeaders = [];
    let currentOffset = 0;

    const { time: dosTime, date: dosDate } = ZipArchive.getDosDateTime();

    for (const [path, uncompressed] of this.files.entries()) {
      const pathBytes = encoder.encode(path);
      const crc = ZipArchive.crc32(uncompressed);
      const uncompressedSize = uncompressed.length;

      let compressedData = uncompressed;
      let method = 0; // Store

      // テキストやJSONなど圧縮効果が高いファイル、かつ options.compress が有効な場合は deflate-raw で圧縮
      // （※PNG, JPEGなどの圧縮済み画像はStore方式で格納）
      const isAlreadyCompressed = /\.(png|jpe?g|webp|zip)$/i.test(path);
      if (options.compress && !isAlreadyCompressed && typeof CompressionStream !== 'undefined' && uncompressedSize > 64) {
        try {
          const cs = new CompressionStream('deflate-raw');
          const writer = cs.writable.getWriter();
          writer.write(uncompressed);
          writer.close();
          const response = new Response(cs.readable);
          const buf = await response.arrayBuffer();
          const deflated = new Uint8Array(buf);
          if (deflated.length < uncompressedSize) {
            compressedData = deflated;
            method = 8; // Deflate
          }
        } catch (e) {
          method = 0;
          compressedData = uncompressed;
        }
      }

      const compressedSize = compressedData.length;

      // Local File Header (30 bytes + name length)
      const localHeader = new Uint8Array(30 + pathBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true); // Local header signature
      lv.setUint16(4, 20, true);         // Version needed to extract (2.0)
      lv.setUint16(6, 0x0800, true);     // Flags: UTF-8 filename (bit 11)
      lv.setUint16(8, method, true);     // Compression method
      lv.setUint16(10, dosTime, true);   // Mod time
      lv.setUint16(12, dosDate, true);   // Mod date
      lv.setUint32(14, crc, true);       // CRC-32
      lv.setUint32(18, compressedSize, true);
      lv.setUint32(22, uncompressedSize, true);
      lv.setUint16(26, pathBytes.length, true);
      lv.setUint16(28, 0, true);         // Extra field length
      localHeader.set(pathBytes, 30);

      // Central Directory Header (46 bytes + name length)
      const centralHeader = new Uint8Array(46 + pathBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true); // Central header signature
      cv.setUint16(4, 20, true);         // Version made by
      cv.setUint16(6, 20, true);         // Version needed to extract
      cv.setUint16(8, 0x0800, true);     // Flags: UTF-8
      cv.setUint16(10, method, true);    // Compression method
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, compressedSize, true);
      cv.setUint32(24, uncompressedSize, true);
      cv.setUint16(28, pathBytes.length, true);
      cv.setUint16(30, 0, true);         // Extra length
      cv.setUint16(32, 0, true);         // Comment length
      cv.setUint16(34, 0, true);         // Disk start
      cv.setUint16(36, 0, true);         // Internal attr
      cv.setUint32(38, 0, true);         // External attr
      cv.setUint32(42, currentOffset, true); // Offset of local header
      centralHeader.set(pathBytes, 46);

      localHeaders.push(localHeader, compressedData);
      centralHeaders.push(centralHeader);

      currentOffset += localHeader.length + compressedData.length;
    }

    const centralDirectoryOffset = currentOffset;
    let centralDirectorySize = 0;
    centralHeaders.forEach(ch => centralDirectorySize += ch.length);

    // End of Central Directory Record (22 bytes)
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true); // EOCD signature
    ev.setUint16(4, 0, true);          // Disk number
    ev.setUint16(6, 0, true);          // Start disk
    ev.setUint16(8, this.files.size, true); // Entries on this disk
    ev.setUint16(10, this.files.size, true); // Total entries
    ev.setUint32(12, centralDirectorySize, true);
    ev.setUint32(16, centralDirectoryOffset, true);
    ev.setUint16(20, 0, true);         // Comment length

    const parts = [...localHeaders, ...centralHeaders, eocd];
    return new Blob(parts, { type: 'application/zip' });
  }

  // ZIP ファイル（Blob / ArrayBuffer）の読み込み・解凍
  static async loadBlob(fileOrBlob) {
    const buffer = await fileOrBlob.arrayBuffer();
    const view = new DataView(buffer);
    const decoder = new TextDecoder('utf-8');

    // EOCD の検索（末尾から後方検索）
    let eocdOffset = -1;
    for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 65557); i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }

    if (eocdOffset === -1) {
      throw new Error('有効な ZIP ファイルではありません（EOCD が見つかりません）');
    }

    const totalEntries = view.getUint16(eocdOffset + 10, true);
    const centralDirectoryOffset = view.getUint32(eocdOffset + 16, true);

    const archive = new ZipArchive();
    let cdPtr = centralDirectoryOffset;

    for (let entryIdx = 0; entryIdx < totalEntries; entryIdx++) {
      if (view.getUint32(cdPtr, true) !== 0x02014b50) {
        break; // 不正な Central Directory シグネチャ
      }

      const method = view.getUint16(cdPtr + 10, true);
      const compressedSize = view.getUint32(cdPtr + 20, true);
      const nameLength = view.getUint16(cdPtr + 28, true);
      const extraLength = view.getUint16(cdPtr + 30, true);
      const commentLength = view.getUint16(cdPtr + 32, true);
      const localHeaderOffset = view.getUint32(cdPtr + 42, true);

      const nameBytes = new Uint8Array(buffer, cdPtr + 46, nameLength);
      const path = decoder.decode(nameBytes);

      // Local Header の確認とデータ位置の特定
      if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) {
        throw new Error(`Local Header 不整合: ${path}`);
      }
      const localNameLen = view.getUint16(localHeaderOffset + 26, true);
      const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;

      const rawData = new Uint8Array(buffer, dataStart, compressedSize);

      let uncompressedData;
      if (method === 0) {
        // Store (無圧縮)
        uncompressedData = rawData.slice();
      } else if (method === 8) {
        // Deflate
        if (typeof DecompressionStream === 'undefined') {
          throw new Error('現在のブラウザ環境は DecompressionStream に対応していません');
        }
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        writer.write(rawData);
        writer.close();
        const response = new Response(ds.readable);
        const decompressedBuf = await response.arrayBuffer();
        uncompressedData = new Uint8Array(decompressedBuf);
      } else {
        throw new Error(`未対応の圧縮方式です (method: ${method})`);
      }

      archive.files.set(path, uncompressedData);

      cdPtr += 46 + nameLength + extraLength + commentLength;
    }

    return archive;
  }

  // ファイル名一覧を取得
  getFileList() {
    return Array.from(this.files.keys());
  }

  // 文字列として取得
  getText(path) {
    const data = this.files.get(path);
    if (!data) return null;
    return new TextDecoder('utf-8').decode(data);
  }

  // Uint8Array として取得
  getUint8Array(path) {
    return this.files.get(path) || null;
  }

  // Blob として取得
  getBlob(path, mimeType = 'application/octet-stream') {
    const data = this.files.get(path);
    if (!data) return null;
    return new Blob([data], { type: mimeType });
  }
}

// グローバルスコープに公開
window.ZipArchive = ZipArchive;
