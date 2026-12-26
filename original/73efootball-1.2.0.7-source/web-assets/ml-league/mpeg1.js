// MPEG-1 video decoder + canvas player for the few native card movies that are not VP9 (E307, 2026-11-13).
// Our own implementation of ISO/IEC 11172-2 (I/P/B pictures, custom quantiser matrices, half-pel motion compensation); no third-party code.
// The phone's WebView cannot play MPEG-1 and the device's MPEG-2 MediaCodec is TV-only, so these movies (e.g. 0601_355_f02_v, 240x344
// 60 fps) are decoded here and drawn on a <canvas> under the card's transparent border/player layer.
(function (root) {
  "use strict";

  // ---------------------------------------------------------------- VLC tables (ISO 11172-2 Annex B), "code" -> value
  function vlc(entries) {
    const tree = [-1, -1], values = [];
    for (const [code, value] of entries) {
      let node = 0;
      for (let i = 0; i < code.length; i++) {
        const slot = node * 2 + (code[i] === "1" ? 1 : 0);
        if (i === code.length - 1) {
          if (tree[slot] !== -1) throw new Error("VLC prefix clash at " + code);
          values.push(value); tree[slot] = -(values.length + 1);
        } else {
          if (tree[slot] < -1) throw new Error("VLC prefix clash at " + code);
          if (tree[slot] === -1) { tree[slot] = tree.length / 2; tree.push(-1, -1); }
          node = tree[slot];
        }
      }
    }
    return { tree: Int32Array.from(tree), values };
  }
  const T = (s) => s.replace(/ /g, "");
  const MB_INC = vlc([["1", 1], ["011", 2], ["010", 3], ["0011", 4], ["0010", 5], ["00011", 6], ["00010", 7], ["0000111", 8], ["0000110", 9],
    ["00001011", 10], ["00001010", 11], ["00001001", 12], ["00001000", 13], ["00000111", 14], ["00000110", 15], ["0000010111", 16],
    ["0000010110", 17], ["0000010101", 18], ["0000010100", 19], ["0000010011", 20], ["0000010010", 21], ["00000100011", 22],
    ["00000100010", 23], ["00000100001", 24], ["00000100000", 25], ["00000011111", 26], ["00000011110", 27], ["00000011101", 28],
    ["00000011100", 29], ["00000011011", 30], ["00000011010", 31], ["00000011001", 32], ["00000011000", 33]]);
  // macroblock type flags: Q quant, F forward MV, B backward MV, P coded pattern, I intra
  const Q = 1, F = 2, BW = 4, P = 8, I = 16;
  const MB_TYPE = {
    1: vlc([["1", I], ["01", I | Q]]),
    2: vlc([["1", F | P], ["01", P], ["001", F], ["00011", I], ["00010", F | P | Q], ["00001", P | Q], ["000001", I | Q]]),
    3: vlc([["10", F | BW], ["11", F | BW | P], ["010", BW], ["011", BW | P], ["0010", F], ["0011", F | P], ["00011", I],
      ["00010", F | BW | P | Q], ["000011", F | P | Q], ["000010", BW | P | Q], ["000001", I | Q]]),
  };
  const CBP = vlc([["111", 60], ["1101", 4], ["1100", 8], ["1011", 16], ["1010", 32], ["10011", 12], ["10010", 48], ["10001", 20], ["10000", 40],
    ["01111", 28], ["01110", 44], ["01101", 52], ["01100", 56], ["01011", 1], ["01010", 61], ["01001", 2], ["01000", 62], ["001111", 24],
    ["001110", 36], ["001101", 3], ["001100", 63], ["0010111", 5], ["0010110", 9], ["0010101", 17], ["0010100", 33], ["0010011", 6],
    ["0010010", 10], ["0010001", 18], ["0010000", 34], ["00011111", 7], ["00011110", 11], ["00011101", 19], ["00011100", 35],
    ["00011011", 13], ["00011010", 49], ["00011001", 21], ["00011000", 41], ["00010111", 14], ["00010110", 50], ["00010101", 22],
    ["00010100", 42], ["00010011", 15], ["00010010", 51], ["00010001", 23], ["00010000", 43], ["00001111", 25], ["00001110", 37],
    ["00001101", 26], ["00001100", 38], ["00001011", 29], ["00001010", 45], ["00001001", 53], ["00001000", 57], ["00000111", 30],
    ["00000110", 46], ["00000101", 54], ["00000100", 58], ["000000111", 31], ["000000110", 47], ["000000101", 55], ["000000100", 59],
    ["000000011", 27], ["000000010", 39]]);
  const MOTION = vlc([["1", 0], ["01", 1], ["001", 2], ["0001", 3], ["000011", 4], ["0000101", 5], ["0000100", 6], ["0000011", 7],
    ["000001011", 8], ["000001010", 9], ["000001001", 10], ["0000010001", 11], ["0000010000", 12], ["0000001111", 13], ["0000001110", 14],
    ["0000001101", 15], ["0000001100", 16]]);
  // sizes 9..11 only occur with a DC precision above 8 bits (CRI Sofdec: USM header mpeg_dcprec, e.g. 11 for 0601_355_f02_v)
  const DC_LUMA = vlc([["100", 0], ["00", 1], ["01", 2], ["101", 3], ["110", 4], ["1110", 5], ["11110", 6], ["111110", 7], ["1111110", 8],
    ["11111110", 9], ["111111110", 10], ["111111111", 11]]);
  const DC_CHROMA = vlc([["00", 0], ["01", 1], ["10", 2], ["110", 3], ["1110", 4], ["11110", 5], ["111110", 6], ["1111110", 7], ["11111110", 8],
    ["111111110", 9], ["1111111110", 10], ["1111111111", 11]]);
  const DCPREC_TAG = [0x45, 0x33, 0x30, 0x37, 0x44, 0x43, 0x50];   // user data "E307DCP" + 1 byte precision (written by card_video.py)
  const EOB = -1, ESC = -2;
  // dct_coeff_next (the "1s" first-coefficient form of non-intra blocks is handled in the block decoder); value = run * 64 + level
  const DCT = vlc([["10", EOB], ["000001", ESC], ...[
    ["11", 0, 1], ["011", 1, 1], ["0100", 0, 2], ["0101", 2, 1], ["00101", 0, 3], ["00111", 3, 1], ["00110", 4, 1], ["000110", 1, 2],
    ["000111", 5, 1], ["000101", 6, 1], ["000100", 7, 1], ["0000110", 0, 4], ["0000100", 2, 2], ["0000111", 8, 1], ["0000101", 9, 1],
    ["00100110", 0, 5], ["00100001", 0, 6], ["00100101", 1, 3], ["00100100", 3, 2], ["00100111", 10, 1], ["00100011", 11, 1],
    ["00100010", 12, 1], ["00100000", 13, 1], ["0000001010", 0, 7], ["0000001100", 1, 4], ["0000001011", 2, 3], ["0000001111", 4, 2],
    ["0000001001", 5, 2], ["0000001110", 14, 1], ["0000001101", 15, 1], ["0000001000", 16, 1], ["000000011101", 0, 8],
    ["000000011000", 0, 9], ["000000010011", 0, 10], ["000000010000", 0, 11], ["000000011011", 1, 5], ["000000010100", 2, 4],
    ["000000011100", 3, 3], ["000000010010", 4, 3], ["000000011110", 6, 2], ["000000010101", 7, 2], ["000000010001", 8, 2],
    ["000000011111", 17, 1], ["000000011010", 18, 1], ["000000011001", 19, 1], ["000000010111", 20, 1], ["000000010110", 21, 1],
    ["0000000011010", 0, 12], ["0000000011001", 0, 13], ["0000000011000", 0, 14], ["0000000010111", 0, 15], ["0000000010110", 1, 6],
    ["0000000010101", 1, 7], ["0000000010100", 2, 5], ["0000000010011", 3, 4], ["0000000010010", 5, 3], ["0000000010001", 9, 2],
    ["0000000010000", 10, 2], ["0000000011111", 22, 1], ["0000000011110", 23, 1], ["0000000011101", 24, 1], ["0000000011100", 25, 1],
    ["0000000011011", 26, 1], ["00000000011111", 0, 16], ["00000000011110", 0, 17], ["00000000011101", 0, 18], ["00000000011100", 0, 19],
    ["00000000011011", 0, 20], ["00000000011010", 0, 21], ["00000000011001", 0, 22], ["00000000011000", 0, 23], ["00000000010111", 0, 24],
    ["00000000010110", 0, 25], ["00000000010101", 0, 26], ["00000000010100", 0, 27], ["00000000010011", 0, 28], ["00000000010010", 0, 29],
    ["00000000010001", 0, 30], ["00000000010000", 0, 31], ["000000000011000", 0, 32], ["000000000010111", 0, 33],
    ["000000000010110", 0, 34], ["000000000010101", 0, 35], ["000000000010100", 0, 36], ["000000000010011", 0, 37],
    ["000000000010010", 0, 38], ["000000000010001", 0, 39], ["000000000010000", 0, 40], ["000000000011111", 1, 8],
    ["000000000011110", 1, 9], ["000000000011101", 1, 10], ["000000000011100", 1, 11], ["000000000011011", 1, 12],
    ["000000000011010", 1, 13], ["000000000011001", 1, 14], ["0000000000010011", 1, 15], ["0000000000010010", 1, 16],
    ["0000000000010001", 1, 17], ["0000000000010000", 1, 18], ["0000000000010100", 6, 3], ["0000000000011010", 11, 2],
    ["0000000000011001", 12, 2], ["0000000000011000", 13, 2], ["0000000000010111", 14, 2], ["0000000000010110", 15, 2],
    ["0000000000010101", 16, 2], ["0000000000011111", 27, 1], ["0000000000011110", 28, 1], ["0000000000011101", 29, 1],
    ["0000000000011100", 30, 1], ["0000000000011011", 31, 1]].map(([c, r, l]) => [c, r * 64 + l])]);

  const ZIGZAG = Uint8Array.from([0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21,
    28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63]);
  const DEFAULT_INTRA = Uint8Array.from([8, 16, 19, 22, 26, 27, 29, 34, 16, 16, 22, 24, 27, 29, 34, 37, 19, 22, 26, 27, 29, 34, 34, 38,
    22, 22, 26, 27, 29, 34, 37, 40, 22, 26, 27, 29, 32, 35, 40, 48, 26, 27, 29, 32, 35, 40, 48, 58, 26, 27, 29, 34, 38, 46, 56, 69,
    27, 29, 35, 38, 46, 56, 69, 83]);
  const RATES = [0, 24000 / 1001, 24, 25, 30000 / 1001, 30, 50, 60000 / 1001, 60];
  // separable IDCT basis (double precision, rounded at the end)
  const COS = new Float64Array(64);
  for (let u = 0; u < 8; u++) for (let x = 0; x < 8; x++) COS[u * 8 + x] = (u ? 0.5 : Math.SQRT1_2 / 2) * Math.cos((2 * x + 1) * u * Math.PI / 16);

  // ---------------------------------------------------------------- bit reader
  class Bits {
    constructor(bytes) { this.b = bytes; this.p = 0; this.end = bytes.length * 8; }
    read(n) {
      let v = 0;
      while (n > 0) {
        const off = this.p & 7, avail = 8 - off, take = avail < n ? avail : n;
        v = (v * (1 << take)) + (((this.b[this.p >> 3] | 0) >> (avail - take)) & ((1 << take) - 1));
        this.p += take; n -= take;
      }
      return v;
    }
    peek(n) { const p = this.p, v = this.read(n); this.p = p; return v; }
    huff(t) {
      let node = 0;
      for (;;) {
        if (this.p >= this.end) throw new Error("bitstream ended inside a code");
        const child = t.tree[node * 2 + ((this.b[this.p >> 3] >> (7 - (this.p & 7))) & 1)]; this.p++;
        if (child < -1) return t.values[-child - 2];
        if (child === -1) throw new Error("invalid VLC code");
        node = child;
      }
    }
    nextStart() {               // byte-align, then find the next 00 00 01 xx; returns xx or -1 (end); leaves p on xx's prefix
      let i = (this.p + 7) >> 3;
      const b = this.b, n = b.length - 3;
      for (; i < n; i++) if (b[i] === 0 && b[i + 1] === 0 && b[i + 2] === 1) { this.p = i * 8; return b[i + 3]; }
      this.p = this.end; return -1;
    }
    atStartCode() { return this.p + 24 > this.end || this.peek(23) === 0; }
  }

  // ---------------------------------------------------------------- decoder
  class Decoder {
    constructor(bytes, options) {
      this.bits = new Bits(bytes);
      this.stats = { pictures: 0, slices: 0, padErrors: 0 };
      this.dcPrec = (options && options.dcPrecision) || 8;
      let code = this.bits.nextStart();
      if (code === 0xb2) {                                       // our leading user data: the container's DC precision
        const at = (this.bits.p >> 3) + 4;
        if (DCPREC_TAG.every((v, k) => bytes[at + k] === v)) this.dcPrec = bytes[at + DCPREC_TAG.length];
        this.bits.read(32); code = this.bits.nextStart();
      }
      if (!(this.dcPrec >= 8 && this.dcPrec <= 11)) throw new Error("unsupported DC precision " + this.dcPrec);
      if (code !== 0xb3) throw new Error("no MPEG-1 sequence header");
      this.start = this.bits.p;
      this.bits.read(32); this.sequence();
      const mw = this.mbW = (this.width + 15) >> 4, mh = this.mbH = (this.height + 15) >> 4;
      this.cw = mw * 16; this.ch = mh * 16;
      const frame = () => ({ y: new Uint8ClampedArray(this.cw * this.ch), cb: new Uint8ClampedArray(this.cw * this.ch / 4), cr: new Uint8ClampedArray(this.cw * this.ch / 4) });
      this.anchors = [frame(), frame()]; this.bframe = frame();
      this.fwd = null; this.bwd = null;
      this.coef = new Int32Array(64); this.tmp = new Float64Array(64); this.blk = new Int32Array(64);
    }
    sequence() {
      const r = this.bits;
      this.width = r.read(12); this.height = r.read(12); r.read(4);
      this.fps = RATES[r.read(4)] || 30;
      r.read(18); r.read(1); r.read(10); r.read(1);
      this.intraQ = new Uint8Array(64); this.interQ = new Uint8Array(64);
      if (r.read(1)) for (let i = 0; i < 64; i++) this.intraQ[ZIGZAG[i]] = r.read(8); else this.intraQ.set(DEFAULT_INTRA);
      if (r.read(1)) for (let i = 0; i < 64; i++) this.interQ[ZIGZAG[i]] = r.read(8); else this.interQ.fill(16);
    }
    rewind() { this.bits.p = this.start; this.fwd = this.bwd = null; }
    // next picture in display order, or null at the end of the stream (call rewind() to loop)
    next() {
      const r = this.bits;
      for (;;) {
        const code = r.nextStart();
        if (code === -1 || code === 0xb7) {                      // end: flush the last anchor once
          if (this.bwd) { const out = this.bwd; this.bwd = this.fwd = null; r.p = r.end; return out; }
          return null;
        }
        r.read(32);
        if (code === 0xb3) { this.sequence(); continue; }
        if (code !== 0x00) continue;                             // GOP, user data, extensions
        const out = this.picture();
        if (out) return out;
      }
    }
    picture() {
      const r = this.bits;
      r.read(10); const type = this.type = r.read(3); r.read(16);
      if (type < 1 || type > 3) { return null; }
      if (type >= 2) { this.fullF = r.read(1); this.fcodeF = r.read(3); }
      if (type === 3) { this.fullB = r.read(1); this.fcodeB = r.read(3); }
      while (r.read(1)) r.read(8);
      let out = null;
      if (type === 3) {
        if (!this.fwd || !this.bwd) { this.skipPicture(); return null; }   // open-GOP B pictures without both references
        this.cur = this.bframe;
      } else {
        this.cur = this.bwd === this.anchors[0] ? this.anchors[1] : this.anchors[0];
        out = this.bwd;
        this.ref = this.bwd;                                     // P pictures predict from the latest anchor
        if (type === 2 && !this.ref) { this.skipPicture(); return null; }
      }
      this.stats.pictures++;
      for (;;) {                                                // slices until the next picture / GOP / sequence / end code
        const code = r.nextStart();
        if (code >= 0x01 && code <= 0xaf) { r.read(32); this.slice(code); continue; }
        if (code === 0xb2 || code === 0xb5) { r.read(32); continue; }
        break;                                                  // nextStart left p on that start code for next()
      }
      if (type === 3) return this.cur;
      this.fwd = this.bwd; this.bwd = this.cur;
      return out;                                               // the previous anchor, now complete in display order
    }
    skipPicture() {
      const r = this.bits;
      for (;;) { const code = r.nextStart(); if (code >= 0x01 && code <= 0xaf) { r.read(32); continue; } break; }
    }
    slice(code) {
      const r = this.bits;
      this.stats.slices++;
      this.quant = r.read(5);
      while (r.read(1)) r.read(8);
      let addr = (code - 1) * this.mbW - 1, first = true;
      this.dcReset = 128 << (this.dcPrec - 8);
      this.dc = [this.dcReset, this.dcReset, this.dcReset];
      this.pF = [0, 0]; this.pB = [0, 0]; this.mvF = [0, 0]; this.mvB = [0, 0];
      this.lastFlags = 0;
      do {
        let inc = 0;
        for (;;) {
          const v = r.peek(11);
          if (v === 15) { r.read(11); continue; }                // stuffing
          if (v === 8) { r.read(11); inc += 33; continue; }       // escape
          break;
        }
        inc += r.huff(MB_INC);
        if (first) { addr += inc; first = false; }
        else {
          for (let k = 1; k < inc; k++) this.skipped(addr + k);
          addr += inc;
        }
        if (addr >= this.mbW * this.mbH) throw new Error("macroblock address out of range");
        this.macroblock(addr);
      } while (!r.atStartCode());
      // everything up to the next start code must be zero padding, or the bitstream was mis-parsed
      const at = r.p, end = r.nextStart() === -1 ? r.end : r.p;
      for (let p = at; p < end && p < at + 64; p++) if ((r.b[p >> 3] >> (7 - (p & 7))) & 1) { this.stats.padErrors++; break; }
      r.p = at;
    }
    skipped(addr) {
      this.dc[0] = this.dc[1] = this.dc[2] = this.dcReset;
      if (this.type === 2) { this.pF[0] = this.pF[1] = 0; this.predict(addr, F, [0, 0], null); }
      else this.predict(addr, this.lastFlags & (F | BW), this.mvF, this.mvB);
    }
    motion(fcode, pred, full) {
      const r = this.bits, out = [0, 0];
      for (let c = 0; c < 2; c++) {
        const rsize = fcode - 1, f = 1 << rsize;
        let code = r.huff(MOTION);
        if (code && r.read(1)) code = -code;
        let delta = code;
        if (f !== 1 && code !== 0) { const rr = r.read(rsize); delta = (Math.abs(code) - 1) * f + rr + 1; if (code < 0) delta = -delta; }
        let v = pred[c] + delta;
        if (v > (f << 4) - 1) v -= f << 5; else if (v < -(f << 4)) v += f << 5;
        pred[c] = v; out[c] = full ? v << 1 : v;
      }
      return out;
    }
    macroblock(addr) {
      const r = this.bits;
      const flags = r.huff(MB_TYPE[this.type]);
      if (flags & Q) this.quant = r.read(5);
      const intra = flags & I;
      if (intra) { this.pF[0] = this.pF[1] = this.pB[0] = this.pB[1] = 0; }
      else { this.dc[0] = this.dc[1] = this.dc[2] = this.dcReset; }
      if (flags & F) this.mvF = this.motion(this.fcodeF, this.pF, this.fullF);
      else if (this.type === 2 && !intra) { this.pF[0] = this.pF[1] = 0; this.mvF = [0, 0]; }
      if (flags & BW) this.mvB = this.motion(this.fcodeB, this.pB, this.fullB);
      if (!intra) {
        const dir = this.type === 2 ? F : flags & (F | BW);
        this.predict(addr, dir, this.mvF, this.mvB);
        this.lastFlags = flags;
      } else this.lastFlags = 0;
      const cbp = intra ? 63 : (flags & P ? r.huff(CBP) : 0);
      for (let i = 0; i < 6; i++) if (cbp & (32 >> i)) this.block(addr, i, intra);
    }
    // motion-compensated prediction of one macroblock into this.cur
    predict(addr, dir, mvF, mvB) {
      const mx = addr % this.mbW, my = (addr / this.mbW) | 0;
      const both = (dir & F) && (dir & BW);
      const refF = this.type === 2 ? this.ref : this.fwd, refB = this.bwd;
      let avg = false;
      if (dir & F) { this.copyMb(refF, mx, my, mvF, false); avg = true; }
      if (dir & BW) this.copyMb(refB, mx, my, mvB, both && avg);
    }
    copyMb(ref, mx, my, mv, average) {
      const cw = this.cw, ch = this.ch;
      copy(ref.y, this.cur.y, cw, ch, mx * 16, my * 16, 16, mv[0], mv[1], average);
      const cx = (mv[0] / 2) | 0, cy = (mv[1] / 2) | 0;
      copy(ref.cb, this.cur.cb, cw >> 1, ch >> 1, mx * 8, my * 8, 8, cx, cy, average);
      copy(ref.cr, this.cur.cr, cw >> 1, ch >> 1, mx * 8, my * 8, 8, cx, cy, average);
    }
    block(addr, i, intra) {
      const r = this.bits, coef = this.coef;
      coef.fill(0);
      let n = 0, nz = 0;
      if (intra) {
        const c = i < 4 ? 0 : i - 3;
        const size = r.huff(i < 4 ? DC_LUMA : DC_CHROMA);
        let dc = this.dc[c];
        if (size) { let d = r.read(size); if (!(d & (1 << (size - 1)))) d = d - (1 << size) + 1; dc += d; }
        this.dc[c] = dc;
        coef[0] = dc << (11 - this.dcPrec); n = 1; nz = 1;            // = dc * 8 for plain MPEG-1
      }
      const qm = intra ? this.intraQ : this.interQ, q = this.quant;
      for (;;) {
        let run, level;
        if (n === 0 && !intra && r.peek(1)) { r.read(1); run = 0; level = r.read(1) ? -1 : 1; }
        else {
          const v = r.huff(DCT);
          if (v === EOB) break;
          if (v === ESC) {
            run = r.read(6); level = r.read(8);
            if (level === 0) level = r.read(8);
            else if (level === 128) level = r.read(8) - 256;
            else if (level > 128) level -= 256;
          } else { run = v >> 6; level = v & 63; if (r.read(1)) level = -level; }
        }
        n += run;
        if (n > 63) throw new Error("coefficient index out of range");
        const pos = ZIGZAG[n++];
        let val = intra ? (level * q * qm[pos]) / 8 : ((2 * level + Math.sign(level)) * q * qm[pos]) / 16;
        val = val < 0 ? Math.ceil(val) : Math.floor(val);
        if (val && !(val & 1)) val -= Math.sign(val);                  // MPEG-1 mismatch control (oddification)
        coef[pos] = val > 2047 ? 2047 : val < -2048 ? -2048 : val;
        nz++;
      }
      this.store(addr, i, intra, nz);
    }
    store(addr, i, intra, nz) {
      const coef = this.coef, out = this.blk;
      if (nz === 1 && coef[0] && !coef.some((v, k) => k && v)) out.fill(Math.round(coef[0] / 8));
      else if (!nz) out.fill(0);
      else idct(coef, this.tmp, out);
      const mx = addr % this.mbW, my = (addr / this.mbW) | 0;
      let plane, stride, x0, y0;
      if (i < 4) { plane = this.cur.y; stride = this.cw; x0 = mx * 16 + (i & 1) * 8; y0 = my * 16 + (i >> 1) * 8; }
      else { plane = i === 4 ? this.cur.cb : this.cur.cr; stride = this.cw >> 1; x0 = mx * 8; y0 = my * 8; }
      for (let y = 0; y < 8; y++) {
        const row = (y0 + y) * stride + x0;
        for (let x = 0; x < 8; x++) plane[row + x] = intra ? out[y * 8 + x] : plane[row + x] + out[y * 8 + x];
      }
    }
    // YCbCr 4:2:0 (BT.601 studio range) -> RGBA, cropped to the display size
    rgba(frame, out) {
      const w = this.width, h = this.height, cw = this.cw, c2 = cw >> 1;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const Y = 1.164 * (frame.y[y * cw + x] - 16), ci = (y >> 1) * c2 + (x >> 1);
          const cb = frame.cb[ci] - 128, cr = frame.cr[ci] - 128, o = (y * w + x) * 4;
          out[o] = Y + 1.596 * cr; out[o + 1] = Y - 0.813 * cr - 0.391 * cb; out[o + 2] = Y + 2.018 * cb; out[o + 3] = 255;
        }
      }
      return out;
    }
  }

  function copy(src, dst, w, h, x0, y0, size, mvx, mvy, average) {
    const fx = mvx >> 1, fy = mvy >> 1, hx = mvx & 1, hy = mvy & 1;
    const clampX = (v) => v < 0 ? 0 : v >= w ? w - 1 : v, clampY = (v) => v < 0 ? 0 : v >= h ? h - 1 : v;
    for (let y = 0; y < size; y++) {
      const sy = clampY(y0 + y + fy), sy2 = clampY(y0 + y + fy + hy), drow = (y0 + y) * w;
      for (let x = 0; x < size; x++) {
        const sx = clampX(x0 + x + fx), sx2 = clampX(x0 + x + fx + hx);
        let v;
        if (hx && hy) v = (src[sy * w + sx] + src[sy * w + sx2] + src[sy2 * w + sx] + src[sy2 * w + sx2] + 2) >> 2;
        else if (hx) v = (src[sy * w + sx] + src[sy * w + sx2] + 1) >> 1;
        else if (hy) v = (src[sy * w + sx] + src[sy2 * w + sx] + 1) >> 1;
        else v = src[sy * w + sx];
        const d = drow + x0 + x;
        dst[d] = average ? (dst[d] + v + 1) >> 1 : v;
      }
    }
  }

  function idct(coef, tmp, out) {
    for (let y = 0; y < 8; y++) for (let u = 0; u < 8; u++) {        // rows: tmp[v][x] over u
      let s = 0;
      for (let k = 0; k < 8; k++) { const c = coef[y * 8 + k]; if (c) s += c * COS[k * 8 + u]; }
      tmp[y * 8 + u] = s;
    }
    for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) {
      let s = 0;
      for (let k = 0; k < 8; k++) s += tmp[k * 8 + x] * COS[k * 8 + y];
      out[y * 8 + x] = Math.round(s);
    }
  }

  // ---------------------------------------------------------------- canvas player (loops; draws one decoded picture per frame period)
  function play(bytes, canvas, onFirstFrame, onError) {
    const dec = new Decoder(bytes);
    canvas.width = dec.width; canvas.height = dec.height;
    const ctx = canvas.getContext("2d"), img = ctx.createImageData(dec.width, dec.height);
    let running = true, raf = 0, last = 0, shown = false;
    const period = 1000 / dec.fps;
    const tick = (now) => {
      if (!running) return;
      raf = requestAnimationFrame(tick);
      if (now - last < period - 2) return;
      last = now;
      let frame;
      try {
        frame = dec.next();
        if (!frame) { dec.rewind(); frame = dec.next(); }
      } catch (e) { running = false; cancelAnimationFrame(raf); if (onError) onError(e); return; }   // keep the static card
      if (!frame) return;
      dec.rgba(frame, img.data); ctx.putImageData(img, 0, 0);
      if (!shown) { shown = true; if (onFirstFrame) onFirstFrame(); }
    };
    raf = requestAnimationFrame(tick);
    return {
      pause() { running = false; cancelAnimationFrame(raf); },
      play() { if (!running) { running = true; raf = requestAnimationFrame(tick); } },
      get decoder() { return dec; },
    };
  }

  const api = { Decoder, play, isMpeg1: (b) => b.length > 4 && b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0xb3 };
  if (typeof module === "object" && module.exports) module.exports = api; else root.MPEG1 = api;
})(typeof self !== "undefined" ? self : this);
