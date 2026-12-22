/**
 * Lightweight, zero-dependency pure-TypeScript ONNX protobuf parser & CPU executor.
 *
 * Replaces the 14.85 MB `ort-wasm-simd-threaded.wasm` browser download for our compact
 * phonetic, acronym, and NER models while executing the exact same standard `.onnx` files
 * with numerical parity verified against `onnxruntime-web/wasm`.
 */

export type MiniTensorType = 'float32' | 'int64' | 'int32' | 'int8' | 'uint8' | 'bool';
export type MiniTypedArray =
  | Float32Array
  | BigInt64Array
  | Int32Array
  | Int8Array
  | Uint8Array;

export class MiniTensor {
  readonly type: MiniTensorType;
  readonly data: MiniTypedArray;
  readonly dims: readonly number[];

  constructor(type: MiniTensorType, data: MiniTypedArray | number[], dims: readonly number[]) {
    this.type = type;
    this.dims = dims;
    if (Array.isArray(data)) {
      this.data = makeTypedArray(type, data.length);
      if (this.data instanceof BigInt64Array) {
        for (let i = 0; i < data.length; i++) this.data[i] = BigInt(Math.trunc(data[i]));
      } else {
        for (let i = 0; i < data.length; i++) this.data[i] = data[i];
      }
    } else {
      this.data = data;
    }
  }
}

function makeTypedArray(type: MiniTensorType, len: number): MiniTypedArray {
  switch (type) {
    case 'float32':
      return new Float32Array(len);
    case 'int64':
      return new BigInt64Array(len);
    case 'int32':
      return new Int32Array(len);
    case 'int8':
      return new Int8Array(len);
    case 'uint8':
    case 'bool':
      return new Uint8Array(len);
  }
}

function onnxElemTypeToMini(code: number): MiniTensorType {
  switch (code) {
    case 1:
      return 'float32';
    case 2:
      return 'uint8';
    case 3:
      return 'int8';
    case 6:
      return 'int32';
    case 7:
      return 'int64';
    case 9:
      return 'bool';
    default:
      throw new Error(`[mini-ort] Unsupported ONNX tensor elem_type: ${code}`);
  }
}

function numElements(dims: readonly number[]): number {
  let n = 1;
  for (let i = 0; i < dims.length; i++) n *= dims[i];
  return n;
}

function valAt(arr: MiniTypedArray, i: number): number {
  return arr instanceof BigInt64Array ? Number(arr[i]) : arr[i];
}

function setVal(arr: MiniTypedArray, i: number, v: number): void {
  if (arr instanceof BigInt64Array) arr[i] = BigInt(Math.trunc(v));
  else arr[i] = v;
}

// ---------------------------------------------------------------------------
// Minimal ONNX Protobuf Reader
// ---------------------------------------------------------------------------

class ProtoReader {
  readonly buf: Uint8Array;
  readonly view: DataView;
  pos: number;
  readonly end: number;

  constructor(buf: Uint8Array, start = 0, end = buf.byteLength) {
    this.buf = buf;
    this.view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    this.pos = start;
    this.end = end;
  }

  hasMore(): boolean {
    return this.pos < this.end;
  }

  readVarintBig(): bigint {
    let result = 0n;
    let shift = 0n;
    while (this.pos < this.end) {
      const b = this.buf[this.pos++];
      result |= BigInt(b & 0x7f) << shift;
      if ((b & 0x80) === 0) break;
      shift += 7n;
    }
    return result;
  }

  readVarint(): number {
    return Number(this.readVarintBig());
  }

  readSignedInt64(): number {
    let v = this.readVarintBig();
    if (v >= 0x8000000000000000n) v -= 0x10000000000000000n;
    return Number(v);
  }

  readFloat32(): number {
    const v = this.view.getFloat32(this.pos, true);
    this.pos += 4;
    return v;
  }

  readBytes(): Uint8Array {
    const len = this.readVarint();
    const slice = this.buf.subarray(this.pos, this.pos + len);
    this.pos += len;
    return slice;
  }

  readString(): string {
    const bytes = this.readBytes();
    let out = '';
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i];
      if (b < 0x80) {
        out += String.fromCharCode(b);
      } else {
        return new TextDecoder().decode(bytes);
      }
    }
    return out;
  }

  skip(wireType: number): void {
    if (wireType === 0) {
      this.readVarintBig();
    } else if (wireType === 1) {
      this.pos += 8;
    } else if (wireType === 2) {
      const len = this.readVarint();
      this.pos += len;
    } else if (wireType === 5) {
      this.pos += 4;
    } else {
      throw new Error(`[mini-ort] Unsupported protobuf wire type ${wireType}`);
    }
  }
}

interface ParsedAttr {
  name: string;
  f?: number;
  i?: number;
  s?: string;
  t?: MiniTensor;
  ints?: number[];
  floats?: number[];
}

interface ParsedNode {
  opType: string;
  inputs: string[];
  outputs: string[];
  attrs: Record<string, ParsedAttr>;
}

interface ParsedGraph {
  nodes: ParsedNode[];
  initializers: Map<string, MiniTensor>;
  outputNames: string[];
}

function parseTensorProto(bytes: Uint8Array): { name: string; tensor: MiniTensor } {
  const r = new ProtoReader(bytes);
  const dims: number[] = [];
  let dataType = 1;
  let name = '';
  let rawData: Uint8Array | null = null;
  const floatData: number[] = [];
  const int32Data: number[] = [];
  const int64Data: bigint[] = [];

  while (r.hasMore()) {
    const tag = r.readVarint();
    const field = tag >>> 3;
    const wire = tag & 7;

    if (field === 1) {
      if (wire === 2) {
        const sub = new ProtoReader(r.readBytes());
        while (sub.hasMore()) dims.push(sub.readSignedInt64());
      } else {
        dims.push(r.readSignedInt64());
      }
    } else if (field === 2) {
      dataType = r.readVarint();
    } else if (field === 4) {
      if (wire === 2) {
        const sub = new ProtoReader(r.readBytes());
        while (sub.hasMore()) floatData.push(sub.readFloat32());
      } else {
        floatData.push(r.readFloat32());
      }
    } else if (field === 5) {
      if (wire === 2) {
        const sub = new ProtoReader(r.readBytes());
        while (sub.hasMore()) int32Data.push(sub.readSignedInt64());
      } else {
        int32Data.push(r.readSignedInt64());
      }
    } else if (field === 7) {
      if (wire === 2) {
        const sub = new ProtoReader(r.readBytes());
        while (sub.hasMore()) {
          let v = sub.readVarintBig();
          if (v >= 0x8000000000000000n) v -= 0x10000000000000000n;
          int64Data.push(v);
        }
      } else {
        let v = r.readVarintBig();
        if (v >= 0x8000000000000000n) v -= 0x10000000000000000n;
        int64Data.push(v);
      }
    } else if (field === 8) {
      name = r.readString();
    } else if (field === 9) {
      rawData = r.readBytes();
    } else {
      r.skip(wire);
    }
  }

  const miniType = onnxElemTypeToMini(dataType);
  const count = numElements(dims);
  let data: MiniTypedArray;

  if (rawData) {
    // Copy into aligned ArrayBuffer so Float32Array/BigInt64Array views never throw alignment errors.
    const aligned = new ArrayBuffer(rawData.byteLength);
    new Uint8Array(aligned).set(rawData);
    switch (miniType) {
      case 'float32':
        data = new Float32Array(aligned);
        break;
      case 'int64':
        data = new BigInt64Array(aligned);
        break;
      case 'int32':
        data = new Int32Array(aligned);
        break;
      case 'int8':
        data = new Int8Array(aligned);
        break;
      case 'uint8':
      case 'bool':
        data = new Uint8Array(aligned);
        break;
    }
  } else if (miniType === 'float32') {
    data = new Float32Array(floatData);
  } else if (miniType === 'int64') {
    const out = new BigInt64Array(int64Data.length);
    for (let i = 0; i < int64Data.length; i++) out[i] = int64Data[i];
    data = out;
  } else if (miniType === 'int32') {
    data = new Int32Array(int32Data);
  } else if (miniType === 'int8') {
    data = new Int8Array(int32Data);
  } else {
    data = new Uint8Array(int32Data);
  }

  if (data.length !== count) {
    const resized = makeTypedArray(miniType, count);
    resized.set(data.subarray(0, Math.min(data.length, count)) as never);
    data = resized;
  }
  return { name, tensor: new MiniTensor(miniType, data, dims) };
}

function parseAttrProto(bytes: Uint8Array): ParsedAttr {
  const r = new ProtoReader(bytes);
  const attr: ParsedAttr = { name: '' };
  while (r.hasMore()) {
    const tag = r.readVarint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1) {
      attr.name = r.readString();
    } else if (field === 2) {
      attr.f = r.readFloat32();
    } else if (field === 3) {
      attr.i = r.readSignedInt64();
    } else if (field === 4) {
      attr.s = r.readString();
    } else if (field === 5) {
      attr.t = parseTensorProto(r.readBytes()).tensor;
    } else if (field === 7) {
      attr.floats ??= [];
      if (wire === 2) {
        const sub = new ProtoReader(r.readBytes());
        while (sub.hasMore()) attr.floats.push(sub.readFloat32());
      } else {
        attr.floats.push(r.readFloat32());
      }
    } else if (field === 8) {
      attr.ints ??= [];
      if (wire === 2) {
        const sub = new ProtoReader(r.readBytes());
        while (sub.hasMore()) attr.ints.push(sub.readSignedInt64());
      } else {
        attr.ints.push(r.readSignedInt64());
      }
    } else {
      r.skip(wire);
    }
  }
  return attr;
}

function parseNodeProto(bytes: Uint8Array): ParsedNode {
  const r = new ProtoReader(bytes);
  const inputs: string[] = [];
  const outputs: string[] = [];
  const attrs: Record<string, ParsedAttr> = {};
  let opType = '';
  while (r.hasMore()) {
    const tag = r.readVarint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1) inputs.push(r.readString());
    else if (field === 2) outputs.push(r.readString());
    else if (field === 4) opType = r.readString();
    else if (field === 5) {
      const a = parseAttrProto(r.readBytes());
      attrs[a.name] = a;
    } else {
      r.skip(wire);
    }
  }
  return { opType, inputs, outputs, attrs };
}

function parseValueInfoName(bytes: Uint8Array): string {
  const r = new ProtoReader(bytes);
  while (r.hasMore()) {
    const tag = r.readVarint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1) return r.readString();
    r.skip(wire);
  }
  return '';
}

function parseGraphProto(bytes: Uint8Array): ParsedGraph {
  const r = new ProtoReader(bytes);
  const nodes: ParsedNode[] = [];
  const initializers = new Map<string, MiniTensor>();
  const outputNames: string[] = [];

  while (r.hasMore()) {
    const tag = r.readVarint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1) {
      nodes.push(parseNodeProto(r.readBytes()));
    } else if (field === 5) {
      const { name, tensor } = parseTensorProto(r.readBytes());
      initializers.set(name, tensor);
    } else if (field === 12) {
      const name = parseValueInfoName(r.readBytes());
      if (name) outputNames.push(name);
    } else {
      r.skip(wire);
    }
  }
  return { nodes, initializers, outputNames };
}

function parseOnnxModel(bytes: Uint8Array): ParsedGraph {
  const r = new ProtoReader(bytes);
  while (r.hasMore()) {
    const tag = r.readVarint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 7) {
      return parseGraphProto(r.readBytes());
    }
    r.skip(wire);
  }
  throw new Error('[mini-ort] No GraphProto found in ONNX binary.');
}

// ---------------------------------------------------------------------------
// Math & Operator Kernels
// ---------------------------------------------------------------------------

function erfApprox(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

function roundHalfToEven(x: number): number {
  const f = Math.floor(x);
  const diff = x - f;
  if (diff > 0.5) return f + 1;
  if (diff < 0.5) return f;
  return (f & 1) === 0 ? f : f + 1;
}

function computeStrides(dims: readonly number[]): number[] {
  const rank = dims.length;
  const strides = new Array<number>(rank);
  let s = 1;
  for (let i = rank - 1; i >= 0; i--) {
    strides[i] = s;
    s *= dims[i];
  }
  return strides;
}

function broadcastShape(a: readonly number[], b: readonly number[]): number[] {
  const rank = Math.max(a.length, b.length);
  const out = new Array<number>(rank);
  for (let i = 0; i < rank; i++) {
    const da = a[a.length - rank + i] ?? 1;
    const db = b[b.length - rank + i] ?? 1;
    if (da !== db && da !== 1 && db !== 1) {
      throw new Error(`[mini-ort] Incompatible broadcast shapes [${a}] vs [${b}]`);
    }
    out[i] = Math.max(da, db);
  }
  return out;
}

function alignedBroadcastStrides(dims: readonly number[], targetRank: number): number[] {
  const rawStrides = computeStrides(dims);
  const out = new Array<number>(targetRank).fill(0);
  const pad = targetRank - dims.length;
  for (let i = 0; i < dims.length; i++) {
    out[pad + i] = dims[i] === 1 ? 0 : rawStrides[i];
  }
  return out;
}

function binaryOp(
  a: MiniTensor,
  b: MiniTensor,
  op: 'add' | 'mul' | 'div' | 'equal'
): MiniTensor {
  const outType: MiniTensorType = op === 'equal' ? 'bool' : a.type;
  const outDims = broadcastShape(a.dims, b.dims);
  const total = numElements(outDims);
  const outData = makeTypedArray(outType, total);

  // Fast paths for common float32 shapes (same-shape, scalar RHS, last-dim bias, [1, C, 1] conv bias)
  if (a.type === 'float32' && b.type === 'float32' && op !== 'equal') {
    const ad = a.data as Float32Array;
    const bd = b.data as Float32Array;
    const od = outData as Float32Array;
    if (ad.length === total && bd.length === total) {
      if (op === 'add') for (let i = 0; i < total; i++) od[i] = ad[i] + bd[i];
      else if (op === 'mul') for (let i = 0; i < total; i++) od[i] = ad[i] * bd[i];
      else for (let i = 0; i < total; i++) od[i] = ad[i] / bd[i];
      return new MiniTensor(outType, od, outDims);
    }
    if (ad.length === total && bd.length === 1) {
      const bv = bd[0];
      if (op === 'add') for (let i = 0; i < total; i++) od[i] = ad[i] + bv;
      else if (op === 'mul') for (let i = 0; i < total; i++) od[i] = ad[i] * bv;
      else {
        const inv = 1 / bv;
        for (let i = 0; i < total; i++) od[i] = ad[i] * inv;
      }
      return new MiniTensor(outType, od, outDims);
    }
    if (ad.length === total && b.dims.length === 1 && outDims[outDims.length - 1] === b.dims[0]) {
      const inner = b.dims[0];
      if (op === 'add') {
        for (let base = 0; base < total; base += inner) {
          for (let j = 0; j < inner; j++) od[base + j] = ad[base + j] + bd[j];
        }
      } else if (op === 'mul') {
        for (let base = 0; base < total; base += inner) {
          for (let j = 0; j < inner; j++) od[base + j] = ad[base + j] * bd[j];
        }
      } else {
        for (let base = 0; base < total; base += inner) {
          for (let j = 0; j < inner; j++) od[base + j] = ad[base + j] / bd[j];
        }
      }
      return new MiniTensor(outType, od, outDims);
    }
    // [N, C, L] + [1, C, 1] conv bias broadcast
    if (
      op === 'add' &&
      ad.length === total &&
      outDims.length === 3 &&
      b.dims.length === 3 &&
      b.dims[0] === 1 &&
      b.dims[1] === outDims[1] &&
      b.dims[2] === 1
    ) {
      const N = outDims[0];
      const C = outDims[1];
      const L = outDims[2];
      let p = 0;
      for (let n = 0; n < N; n++) {
        for (let c = 0; c < C; c++) {
          const bv = bd[c];
          for (let l = 0; l < L; l++) {
            od[p] = ad[p] + bv;
            p++;
          }
        }
      }
      return new MiniTensor(outType, od, outDims);
    }
  }

  // General N-D broadcast fallback
  const rank = outDims.length;
  const outStrides = computeStrides(outDims);
  const sa = alignedBroadcastStrides(a.dims, rank);
  const sb = alignedBroadcastStrides(b.dims, rank);

  for (let i = 0; i < total; i++) {
    let rem = i;
    let ia = 0;
    let ib = 0;
    for (let d = 0; d < rank; d++) {
      const coord = Math.floor(rem / outStrides[d]);
      rem -= coord * outStrides[d];
      ia += coord * sa[d];
      ib += coord * sb[d];
    }
    const va = valAt(a.data, ia);
    const vb = valAt(b.data, ib);
    const res =
      op === 'add' ? va + vb : op === 'mul' ? va * vb : op === 'div' ? va / vb : va === vb ? 1 : 0;
    setVal(outData, i, res);
  }
  return new MiniTensor(outType, outData, outDims);
}

interface PrepackedMatMulWeight {
  // Transposed [N, K] contiguous Int8Array (for fast row-major dot products)
  bt: Int8Array;
  colSums: Int32Array;
  K: number;
  N: number;
  zpB: number;
}

interface PrepackedConv1DWeight {
  w: Int8Array;
  wSums: Int32Array;
  Cout: number;
  Cin: number;
  K: number;
  zpW: number;
}

function prepackMatMulWeight(b: MiniTensor, zpB: number): PrepackedMatMulWeight {
  const [K, N] = b.dims;
  const bt = new Int8Array(N * K);
  const colSums = new Int32Array(N);
  const bd = b.data;
  for (let n = 0; n < N; n++) {
    let s = 0;
    const rowOff = n * K;
    for (let k = 0; k < K; k++) {
      const v = Number(bd[k * N + n]) - zpB;
      bt[rowOff + k] = v;
      s += v;
    }
    colSums[n] = s;
  }
  return { bt, colSums, K, N, zpB };
}

function prepackConv1DWeight(w: MiniTensor, zpW: number): PrepackedConv1DWeight {
  const [Cout, Cin, K] = w.dims;
  const CK = Cin * K;
  const out = new Int8Array(Cout * CK);
  const wSums = new Int32Array(Cout);
  const wd = w.data;
  for (let co = 0; co < Cout; co++) {
    let s = 0;
    const base = co * CK;
    for (let i = 0; i < CK; i++) {
      const v = Number(wd[base + i]) - zpW;
      out[base + i] = v;
      s += v;
    }
    wSums[co] = s;
  }
  return { w: out, wSums, Cout, Cin, K, zpW };
}

function runMatMulInteger(
  a: MiniTensor,
  b: MiniTensor,
  zpATensor: MiniTensor | undefined,
  zpBTensor: MiniTensor | undefined,
  prepacked?: PrepackedMatMulWeight
): MiniTensor {
  const M = a.dims[0];
  const K = a.dims[1];
  const N = b.dims[1];
  const zpA = zpATensor ? valAt(zpATensor.data, 0) : 0;
  const zpB = zpBTensor ? valAt(zpBTensor.data, 0) : 0;
  const out = new Int32Array(M * N);
  const ad = a.type === 'uint8' ? (a.data as Uint8Array) : (a.data as Int8Array);

  const pack = prepacked ?? prepackMatMulWeight(b, zpB);
  const bt = pack.bt;
  const colSums = pack.colSums;

  // 2x4 tiled integer GEMM with Math.imul (native 32-bit MADD in V8 TurboFan, zero Smi overflow checks).
  let m = 0;
  for (; m + 1 < M; m += 2) {
    const a0 = m * K;
    const a1 = (m + 1) * K;
    const o0 = m * N;
    const o1 = (m + 1) * N;
    let n = 0;
    for (; n + 3 < N; n += 4) {
      const b0 = n * K;
      const b1 = (n + 1) * K;
      const b2 = (n + 2) * K;
      const b3 = (n + 3) * K;
      let c00 = 0, c01 = 0, c02 = 0, c03 = 0;
      let c10 = 0, c11 = 0, c12 = 0, c13 = 0;
      for (let k = 0; k < K; k++) {
        const av0 = ad[a0 + k];
        const av1 = ad[a1 + k];
        const bv0 = bt[b0 + k];
        const bv1 = bt[b1 + k];
        const bv2 = bt[b2 + k];
        const bv3 = bt[b3 + k];
        c00 = (c00 + Math.imul(av0, bv0)) | 0;
        c01 = (c01 + Math.imul(av0, bv1)) | 0;
        c02 = (c02 + Math.imul(av0, bv2)) | 0;
        c03 = (c03 + Math.imul(av0, bv3)) | 0;
        c10 = (c10 + Math.imul(av1, bv0)) | 0;
        c11 = (c11 + Math.imul(av1, bv1)) | 0;
        c12 = (c12 + Math.imul(av1, bv2)) | 0;
        c13 = (c13 + Math.imul(av1, bv3)) | 0;
      }
      const z0 = Math.imul(zpA, colSums[n]);
      const z1 = Math.imul(zpA, colSums[n + 1]);
      const z2 = Math.imul(zpA, colSums[n + 2]);
      const z3 = Math.imul(zpA, colSums[n + 3]);
      out[o0 + n] = c00 - z0;
      out[o0 + n + 1] = c01 - z1;
      out[o0 + n + 2] = c02 - z2;
      out[o0 + n + 3] = c03 - z3;
      out[o1 + n] = c10 - z0;
      out[o1 + n + 1] = c11 - z1;
      out[o1 + n + 2] = c12 - z2;
      out[o1 + n + 3] = c13 - z3;
    }
    for (; n < N; n++) {
      const b0 = n * K;
      let c00 = 0, c10 = 0;
      for (let k = 0; k < K; k++) {
        const bv0 = bt[b0 + k];
        c00 = (c00 + Math.imul(ad[a0 + k], bv0)) | 0;
        c10 = (c10 + Math.imul(ad[a1 + k], bv0)) | 0;
      }
      const z0 = Math.imul(zpA, colSums[n]);
      out[o0 + n] = c00 - z0;
      out[o1 + n] = c10 - z0;
    }
  }
  for (; m < M; m++) {
    const a0 = m * K;
    const o0 = m * N;
    for (let n = 0; n < N; n++) {
      const b0 = n * K;
      let acc = 0;
      for (let k = 0; k < K; k++) acc = (acc + Math.imul(ad[a0 + k], bt[b0 + k])) | 0;
      out[o0 + n] = acc - Math.imul(zpA, colSums[n]);
    }
  }
  return new MiniTensor('int32', out, [M, N]);
}

function runConvInteger1D(
  x: MiniTensor,
  w: MiniTensor,
  zpXTensor: MiniTensor | undefined,
  zpWTensor: MiniTensor | undefined,
  pads: number[],
  strides: number[],
  dilations: number[],
  prepacked?: PrepackedConv1DWeight
): MiniTensor {
  const [N, Cin, Lin] = x.dims;
  const [Cout, , K] = w.dims;
  const padL = pads[0] ?? 0;
  const padR = pads[1] ?? padL;
  const stride = strides[0] ?? 1;
  const dilation = dilations[0] ?? 1;
  const Lout = Math.floor((Lin + padL + padR - dilation * (K - 1) - 1) / stride) + 1;

  const zpX = zpXTensor ? valAt(zpXTensor.data, 0) : 0;
  const zpW = zpWTensor ? valAt(zpWTensor.data, 0) : 0;
  const pack = prepacked ?? prepackConv1DWeight(w, zpW);
  const wf = pack.w;
  const CK = Cin * K;

  const xd = x.type === 'uint8' ? (x.data as Uint8Array) : (x.data as Int8Array);
  const out = new Int32Array(N * Cout * Lout);
  // Build Lout patches per sample once so each weight row wf[co] is shared across all Lout positions.
  const patches = new Int16Array(Lout * CK);

  for (let n = 0; n < N; n++) {
    const xBase = n * Cin * Lin;
    const oBase = n * Cout * Lout;
    for (let lo = 0; lo < Lout; lo++) {
      const liStart = lo * stride - padL;
      let pi = lo * CK;
      for (let ci = 0; ci < Cin; ci++) {
        const cBase = xBase + ci * Lin;
        for (let k = 0; k < K; k++) {
          const li = liStart + k * dilation;
          patches[pi++] = li >= 0 && li < Lin ? xd[cBase + li] - zpX : 0;
        }
      }
    }

    if (Lout === 5) {
      const p1 = CK;
      const p2 = 2 * CK;
      const p3 = 3 * CK;
      const p4 = 4 * CK;
      // 2x5 register-tiled 32-bit integer Conv1D (shares 5 patch loads across 2 output channels).
      let co = 0;
      for (; co + 1 < Cout; co += 2) {
        const wOff0 = co * CK;
        const wOff1 = (co + 1) * CK;
        let a0 = 0, a1 = 0, a2 = 0, a3 = 0, a4 = 0;
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0;
        for (let i = 0; i < CK; i++) {
          const pv0 = patches[i];
          const pv1 = patches[p1 + i];
          const pv2 = patches[p2 + i];
          const pv3 = patches[p3 + i];
          const pv4 = patches[p4 + i];
          const wv0 = wf[wOff0 + i];
          const wv1 = wf[wOff1 + i];
          a0 = (a0 + Math.imul(pv0, wv0)) | 0;
          a1 = (a1 + Math.imul(pv1, wv0)) | 0;
          a2 = (a2 + Math.imul(pv2, wv0)) | 0;
          a3 = (a3 + Math.imul(pv3, wv0)) | 0;
          a4 = (a4 + Math.imul(pv4, wv0)) | 0;
          b0 = (b0 + Math.imul(pv0, wv1)) | 0;
          b1 = (b1 + Math.imul(pv1, wv1)) | 0;
          b2 = (b2 + Math.imul(pv2, wv1)) | 0;
          b3 = (b3 + Math.imul(pv3, wv1)) | 0;
          b4 = (b4 + Math.imul(pv4, wv1)) | 0;
        }
        const oo0 = oBase + co * 5;
        out[oo0] = a0;
        out[oo0 + 1] = a1;
        out[oo0 + 2] = a2;
        out[oo0 + 3] = a3;
        out[oo0 + 4] = a4;
        out[oo0 + 5] = b0;
        out[oo0 + 6] = b1;
        out[oo0 + 7] = b2;
        out[oo0 + 8] = b3;
        out[oo0 + 9] = b4;
      }
      for (; co < Cout; co++) {
        const wOff = co * CK;
        let a0 = 0, a1 = 0, a2 = 0, a3 = 0, a4 = 0;
        for (let i = 0; i < CK; i++) {
          const wv = wf[wOff + i];
          a0 = (a0 + Math.imul(patches[i], wv)) | 0;
          a1 = (a1 + Math.imul(patches[p1 + i], wv)) | 0;
          a2 = (a2 + Math.imul(patches[p2 + i], wv)) | 0;
          a3 = (a3 + Math.imul(patches[p3 + i], wv)) | 0;
          a4 = (a4 + Math.imul(patches[p4 + i], wv)) | 0;
        }
        const oo = oBase + co * 5;
        out[oo] = a0;
        out[oo + 1] = a1;
        out[oo + 2] = a2;
        out[oo + 3] = a3;
        out[oo + 4] = a4;
      }
    } else {
      for (let co = 0; co < Cout; co++) {
        const wOff = co * CK;
        for (let lo = 0; lo < Lout; lo++) {
          const pOff = lo * CK;
          let acc = 0;
          for (let i = 0; i < CK; i++) acc += patches[pOff + i] * wf[wOff + i];
          out[oBase + co * Lout + lo] = acc;
        }
      }
    }
  }
  return new MiniTensor('int32', out, [N, Cout, Lout]);
}

function runGRU(
  X: MiniTensor,
  W: MiniTensor,
  R: MiniTensor,
  B: MiniTensor | undefined,
  initialH: MiniTensor | undefined,
  hiddenSize: number,
  direction: string,
  linearBeforeReset: number
): [MiniTensor, MiniTensor] {
  const [seqLen, batchSize, inputSize] = X.dims;
  const numDir = direction === 'bidirectional' ? 2 : 1;
  const H = hiddenSize;
  const H3 = 3 * H;

  const xd = X.data as Float32Array;
  const wd = W.data as Float32Array;
  const rd = R.data as Float32Array;
  const bd = B ? (B.data as Float32Array) : null;
  const h0 = initialH ? (initialH.data as Float32Array) : null;

  const Y = new Float32Array(seqLen * numDir * batchSize * H);
  const Yh = new Float32Array(numDir * batchSize * H);

  const xwAll = new Float32Array(batchSize * H3);
  const hrAll = new Float32Array(batchSize * H3);
  const hPrev = new Float32Array(batchSize * H);

  for (let d = 0; d < numDir; d++) {
    const isRev = direction === 'reverse' || (direction === 'bidirectional' && d === 1);
    const wDirOff = d * H3 * inputSize;
    const rDirOff = d * H3 * H;
    const wbOff = d * 6 * H;
    const rbOff = wbOff + H3;

    if (h0) {
      const h0Off = d * batchSize * H;
      hPrev.set(h0.subarray(h0Off, h0Off + batchSize * H));
    } else {
      hPrev.fill(0);
    }

    for (let step = 0; step < seqLen; step++) {
      const t = isRev ? seqLen - 1 - step : step;
      const xStepOff = t * batchSize * inputSize;
      const yStepDirOff = (t * numDir + d) * batchSize * H;

      // 4x batch-tiled xw = x[t] @ W[d]^T + Wb and hr = hPrev @ R[d]^T + Rb
      let b = 0;
      for (; b + 3 < batchSize; b += 4) {
        const x0 = xStepOff + b * inputSize;
        const x1 = x0 + inputSize;
        const x2 = x1 + inputSize;
        const x3 = x2 + inputSize;
        const h0o = b * H;
        const h1o = h0o + H;
        const h2o = h1o + H;
        const h3o = h2o + H;
        const g0o = b * H3;
        const g1o = g0o + H3;
        const g2o = g1o + H3;
        const g3o = g2o + H3;

        for (let g = 0; g < H3; g++) {
          const wRow = wDirOff + g * inputSize;
          const wb = bd ? bd[wbOff + g] : 0;
          let s0 = wb, s1 = wb, s2 = wb, s3 = wb;
          for (let i = 0; i < inputSize; i++) {
            const wv = wd[wRow + i];
            s0 += xd[x0 + i] * wv;
            s1 += xd[x1 + i] * wv;
            s2 += xd[x2 + i] * wv;
            s3 += xd[x3 + i] * wv;
          }
          xwAll[g0o + g] = s0;
          xwAll[g1o + g] = s1;
          xwAll[g2o + g] = s2;
          xwAll[g3o + g] = s3;

          const rRow = rDirOff + g * H;
          const rb = bd ? bd[rbOff + g] : 0;
          let r0 = rb, r1 = rb, r2 = rb, r3 = rb;
          for (let j = 0; j < H; j++) {
            const rv = rd[rRow + j];
            r0 += hPrev[h0o + j] * rv;
            r1 += hPrev[h1o + j] * rv;
            r2 += hPrev[h2o + j] * rv;
            r3 += hPrev[h3o + j] * rv;
          }
          hrAll[g0o + g] = r0;
          hrAll[g1o + g] = r1;
          hrAll[g2o + g] = r2;
          hrAll[g3o + g] = r3;
        }
      }
      for (; b < batchSize; b++) {
        const xOff = xStepOff + b * inputSize;
        const hOff = b * H;
        const gOff = b * H3;
        for (let g = 0; g < H3; g++) {
          let s = bd ? bd[wbOff + g] : 0;
          const wRow = wDirOff + g * inputSize;
          for (let i = 0; i < inputSize; i++) s += xd[xOff + i] * wd[wRow + i];
          xwAll[gOff + g] = s;

          let r = bd ? bd[rbOff + g] : 0;
          const rRow = rDirOff + g * H;
          for (let j = 0; j < H; j++) r += hPrev[hOff + j] * rd[rRow + j];
          hrAll[gOff + g] = r;
        }
      }

      // Gate update across batch
      for (let bi = 0; bi < batchSize; bi++) {
        const hOff = bi * H;
        const gOff = bi * H3;
        const yOff = yStepDirOff + hOff;
        for (let j = 0; j < H; j++) {
          const z = 1 / (1 + Math.exp(-(xwAll[gOff + j] + hrAll[gOff + j])));
          const r = 1 / (1 + Math.exp(-(xwAll[gOff + H + j] + hrAll[gOff + H + j])));
          let hCand: number;
          if (linearBeforeReset !== 0) {
            hCand = Math.tanh(xwAll[gOff + 2 * H + j] + r * hrAll[gOff + 2 * H + j]);
          } else {
            let rDot = bd ? bd[rbOff + 2 * H + j] : 0;
            const rRow = rDirOff + (2 * H + j) * H;
            for (let k = 0; k < H; k++) {
              const rk = 1 / (1 + Math.exp(-(xwAll[gOff + H + k] + hrAll[gOff + H + k])));
              rDot += rk * hPrev[hOff + k] * rd[rRow + k];
            }
            hCand = Math.tanh(xwAll[gOff + 2 * H + j] + rDot);
          }
          const hNew = (1 - z) * hCand + z * hPrev[hOff + j];
          hPrev[hOff + j] = hNew;
          Y[yOff + j] = hNew;
        }
      }
    }

    Yh.set(hPrev, d * batchSize * H);
  }

  return [
    new MiniTensor('float32', Y, [seqLen, numDir, batchSize, H]),
    new MiniTensor('float32', Yh, [numDir, batchSize, H]),
  ];
}

function executeNode(
  node: ParsedNode,
  get: (name: string) => MiniTensor | undefined,
  matMulCache: Map<string, PrepackedMatMulWeight>,
  convCache: Map<string, PrepackedConv1DWeight>
): MiniTensor[] {
  const { opType, inputs, attrs } = node;

  switch (opType) {
    case 'Constant': {
      const t = attrs.value?.t;
      if (!t) throw new Error('[mini-ort] Constant missing tensor value');
      return [t];
    }

    case 'Add':
      return [binaryOp(get(inputs[0])!, get(inputs[1])!, 'add')];
    case 'Mul':
      return [binaryOp(get(inputs[0])!, get(inputs[1])!, 'mul')];
    case 'Div':
      return [binaryOp(get(inputs[0])!, get(inputs[1])!, 'div')];
    case 'Equal':
      return [binaryOp(get(inputs[0])!, get(inputs[1])!, 'equal')];

    case 'Where': {
      const cond = get(inputs[0])!;
      const x = get(inputs[1])!;
      const y = get(inputs[2])!;
      const outDims = broadcastShape(broadcastShape(cond.dims, x.dims), y.dims);
      const total = numElements(outDims);
      const outData = makeTypedArray(x.type, total);
      const rank = outDims.length;
      const os = computeStrides(outDims);
      const sc = alignedBroadcastStrides(cond.dims, rank);
      const sx = alignedBroadcastStrides(x.dims, rank);
      const sy = alignedBroadcastStrides(y.dims, rank);
      for (let i = 0; i < total; i++) {
        let rem = i;
        let ic = 0;
        let ix = 0;
        let iy = 0;
        for (let d = 0; d < rank; d++) {
          const coord = Math.floor(rem / os[d]);
          rem -= coord * os[d];
          ic += coord * sc[d];
          ix += coord * sx[d];
          iy += coord * sy[d];
        }
        setVal(outData, i, valAt(cond.data, ic) !== 0 ? valAt(x.data, ix) : valAt(y.data, iy));
      }
      return [new MiniTensor(x.type, outData, outDims)];
    }

    case 'Erf': {
      const x = get(inputs[0])!;
      const xd = x.data as Float32Array;
      const out = new Float32Array(xd.length);
      for (let i = 0; i < xd.length; i++) out[i] = erfApprox(xd[i]);
      return [new MiniTensor('float32', out, [...x.dims])];
    }

    case 'Sigmoid': {
      const x = get(inputs[0])!;
      const xd = x.data as Float32Array;
      const out = new Float32Array(xd.length);
      for (let i = 0; i < xd.length; i++) out[i] = 1 / (1 + Math.exp(-xd[i]));
      return [new MiniTensor('float32', out, [...x.dims])];
    }

    case 'Cast': {
      const x = get(inputs[0])!;
      const targetType = onnxElemTypeToMini(attrs.to?.i ?? 1);
      if (x.type === targetType) return [x];
      const out = makeTypedArray(targetType, x.data.length);
      for (let i = 0; i < x.data.length; i++) setVal(out, i, valAt(x.data, i));
      return [new MiniTensor(targetType, out, [...x.dims])];
    }

    case 'Shape': {
      const x = get(inputs[0])!;
      const out = new BigInt64Array(x.dims.length);
      for (let i = 0; i < x.dims.length; i++) out[i] = BigInt(x.dims[i]);
      return [new MiniTensor('int64', out, [x.dims.length])];
    }

    case 'ConstantOfShape': {
      const shapeTensor = get(inputs[0])!;
      const outDims: number[] = [];
      for (let i = 0; i < shapeTensor.data.length; i++) outDims.push(valAt(shapeTensor.data, i));
      const valT = attrs.value?.t;
      const outType: MiniTensorType = valT ? valT.type : 'float32';
      const fillVal = valT ? valAt(valT.data, 0) : 0;
      const total = numElements(outDims);
      const outData = makeTypedArray(outType, total);
      if (fillVal !== 0) {
        for (let i = 0; i < total; i++) setVal(outData, i, fillVal);
      }
      return [new MiniTensor(outType, outData, outDims)];
    }

    case 'Reshape': {
      const x = get(inputs[0])!;
      const shapeT = get(inputs[1])!;
      const allowZero = attrs.allowzero?.i ?? 0;
      const total = numElements(x.dims);
      const outDims: number[] = [];
      let inferIdx = -1;
      let knownProd = 1;
      for (let i = 0; i < shapeT.data.length; i++) {
        let d = valAt(shapeT.data, i);
        if (d === 0 && allowZero === 0) d = x.dims[i];
        if (d === -1) {
          inferIdx = i;
          outDims.push(1);
        } else {
          outDims.push(d);
          knownProd *= d;
        }
      }
      if (inferIdx >= 0) outDims[inferIdx] = total / knownProd;
      return [new MiniTensor(x.type, x.data, outDims)];
    }

    case 'Unsqueeze': {
      const x = get(inputs[0])!;
      const axesRaw: number[] = [];
      if (inputs[1]) {
        const at = get(inputs[1])!;
        for (let i = 0; i < at.data.length; i++) axesRaw.push(valAt(at.data, i));
      } else if (attrs.axes?.ints) {
        axesRaw.push(...attrs.axes.ints);
      }
      const newRank = x.dims.length + axesRaw.length;
      const axisSet = new Set(axesRaw.map((a) => (a < 0 ? a + newRank : a)));
      const outDims: number[] = [];
      let xi = 0;
      for (let i = 0; i < newRank; i++) {
        outDims.push(axisSet.has(i) ? 1 : x.dims[xi++]);
      }
      return [new MiniTensor(x.type, x.data, outDims)];
    }

    case 'Squeeze': {
      const x = get(inputs[0])!;
      let axesSet: Set<number> | null = null;
      if (inputs[1]) {
        const at = get(inputs[1])!;
        axesSet = new Set();
        for (let i = 0; i < at.data.length; i++) {
          const a = valAt(at.data, i);
          axesSet.add(a < 0 ? a + x.dims.length : a);
        }
      } else if (attrs.axes?.ints) {
        axesSet = new Set(attrs.axes.ints.map((a) => (a < 0 ? a + x.dims.length : a)));
      }
      const outDims: number[] = [];
      for (let i = 0; i < x.dims.length; i++) {
        const shouldDrop = axesSet ? axesSet.has(i) : x.dims[i] === 1;
        if (!shouldDrop) outDims.push(x.dims[i]);
      }
      return [new MiniTensor(x.type, x.data, outDims)];
    }

    case 'Expand': {
      const x = get(inputs[0])!;
      const shapeT = get(inputs[1])!;
      const targetShape: number[] = [];
      for (let i = 0; i < shapeT.data.length; i++) targetShape.push(valAt(shapeT.data, i));
      const outDims = broadcastShape(x.dims, targetShape);
      const total = numElements(outDims);
      const outData = makeTypedArray(x.type, total);
      const rank = outDims.length;
      const os = computeStrides(outDims);
      const sx = alignedBroadcastStrides(x.dims, rank);
      for (let i = 0; i < total; i++) {
        let rem = i;
        let ix = 0;
        for (let d = 0; d < rank; d++) {
          const coord = Math.floor(rem / os[d]);
          rem -= coord * os[d];
          ix += coord * sx[d];
        }
        setVal(outData, i, valAt(x.data, ix));
      }
      return [new MiniTensor(x.type, outData, outDims)];
    }

    case 'Transpose': {
      const x = get(inputs[0])!;
      const rank = x.dims.length;
      const perm = attrs.perm?.ints ?? Array.from({ length: rank }, (_, i) => rank - 1 - i);
      const outDims = perm.map((p) => x.dims[p]);
      const total = numElements(outDims);
      const outData = makeTypedArray(x.type, total);
      const inStrides = computeStrides(x.dims);

      // Fast path for 3D float32 transposes ([0,2,1], [2,0,1], [1,0,2])
      if (rank === 3 && x.type === 'float32') {
        const xd = x.data as Float32Array;
        const od = outData as Float32Array;
        const [d0, d1, d2] = outDims;
        const s0 = inStrides[perm[0]];
        const s1 = inStrides[perm[1]];
        const s2 = inStrides[perm[2]];
        let oi = 0;
        for (let i0 = 0; i0 < d0; i0++) {
          const b0 = i0 * s0;
          for (let i1 = 0; i1 < d1; i1++) {
            const b1 = b0 + i1 * s1;
            for (let i2 = 0; i2 < d2; i2++) {
              od[oi++] = xd[b1 + i2 * s2];
            }
          }
        }
        return [new MiniTensor('float32', od, outDims)];
      }

      const outStrides = computeStrides(outDims);
      const mappedStrides = perm.map((p) => inStrides[p]);
      for (let i = 0; i < total; i++) {
        let rem = i;
        let ix = 0;
        for (let d = 0; d < rank; d++) {
          const coord = Math.floor(rem / outStrides[d]);
          rem -= coord * outStrides[d];
          ix += coord * mappedStrides[d];
        }
        setVal(outData, i, valAt(x.data, ix));
      }
      return [new MiniTensor(x.type, outData, outDims)];
    }

    case 'Gather': {
      const dataT = get(inputs[0])!;
      const idxT = get(inputs[1])!;
      let axis = attrs.axis?.i ?? 0;
      if (axis < 0) axis += dataT.dims.length;
      const outDims = [
        ...dataT.dims.slice(0, axis),
        ...idxT.dims,
        ...dataT.dims.slice(axis + 1),
      ];
      const outer = numElements(dataT.dims.slice(0, axis));
      const axisSize = dataT.dims[axis];
      const inner = numElements(dataT.dims.slice(axis + 1));
      const idxCount = numElements(idxT.dims);
      const outData = makeTypedArray(dataT.type, outer * idxCount * inner);

      let outPos = 0;
      for (let o = 0; o < outer; o++) {
        const oBase = o * axisSize * inner;
        for (let k = 0; k < idxCount; k++) {
          let idx = valAt(idxT.data, k);
          if (idx < 0) idx += axisSize;
          const srcOff = oBase + idx * inner;
          outData.set(dataT.data.subarray(srcOff, srcOff + inner) as never, outPos);
          outPos += inner;
        }
      }
      return [new MiniTensor(dataT.type, outData, outDims)];
    }

    case 'Concat': {
      const tensors = inputs.map((name) => get(name)!);
      const rank = tensors[0].dims.length;
      let axis = attrs.axis?.i ?? 0;
      if (axis < 0) axis += rank;
      const outDims = [...tensors[0].dims];
      outDims[axis] = tensors.reduce((acc, t) => acc + t.dims[axis], 0);
      const outer = numElements(outDims.slice(0, axis));
      const inner = numElements(outDims.slice(axis + 1));
      const outData = makeTypedArray(tensors[0].type, numElements(outDims));

      let outPos = 0;
      for (let o = 0; o < outer; o++) {
        for (const t of tensors) {
          const chunk = t.dims[axis] * inner;
          const srcOff = o * chunk;
          outData.set(t.data.subarray(srcOff, srcOff + chunk) as never, outPos);
          outPos += chunk;
        }
      }
      return [new MiniTensor(tensors[0].type, outData, outDims)];
    }

    case 'ReduceMean': {
      const x = get(inputs[0])!;
      const xd = x.data as Float32Array;
      const rank = x.dims.length;
      const rawAxes = attrs.axes?.ints ?? [0];
      const axes = new Set(rawAxes.map((a) => (a < 0 ? a + rank : a)));
      const keepdims = (attrs.keepdims?.i ?? 1) !== 0;

      // Fast path for 3D ReduceMean along axis 1 (our BiGRU/CNN mean pool)
      if (rank === 3 && axes.size === 1 && axes.has(1)) {
        const [N, L, C] = x.dims;
        const out = new Float32Array(N * C);
        const invL = 1 / L;
        for (let n = 0; n < N; n++) {
          const oOff = n * C;
          for (let l = 0; l < L; l++) {
            const xOff = (n * L + l) * C;
            for (let c = 0; c < C; c++) out[oOff + c] += xd[xOff + c];
          }
          for (let c = 0; c < C; c++) out[oOff + c] *= invL;
        }
        return [new MiniTensor('float32', out, keepdims ? [N, 1, C] : [N, C])];
      }

      const outDimsFull = x.dims.map((d, i) => (axes.has(i) ? 1 : d));
      const outDims = keepdims ? outDimsFull : x.dims.filter((_, i) => !axes.has(i));
      const out = new Float32Array(numElements(outDimsFull));
      const inStrides = computeStrides(x.dims);
      const outStrides = computeStrides(outDimsFull);
      let reduceCount = 1;
      for (const a of axes) reduceCount *= x.dims[a];
      const total = xd.length;
      for (let i = 0; i < total; i++) {
        let rem = i;
        let oi = 0;
        for (let d = 0; d < rank; d++) {
          const coord = Math.floor(rem / inStrides[d]);
          rem -= coord * inStrides[d];
          if (!axes.has(d)) oi += coord * outStrides[d];
        }
        out[oi] += xd[i];
      }
      for (let i = 0; i < out.length; i++) out[i] /= reduceCount;
      return [new MiniTensor('float32', out, outDims)];
    }

    case 'LayerNormalization': {
      const x = get(inputs[0])!;
      const scale = get(inputs[1])!.data as Float32Array;
      const bias = inputs[2] ? (get(inputs[2])!.data as Float32Array) : null;
      const eps = attrs.epsilon?.f ?? 1e-5;
      let axis = attrs.axis?.i ?? -1;
      if (axis < 0) axis += x.dims.length;
      const outer = numElements(x.dims.slice(0, axis));
      const inner = numElements(x.dims.slice(axis));
      const xd = x.data as Float32Array;
      const out = new Float32Array(xd.length);

      for (let o = 0; o < outer; o++) {
        const off = o * inner;
        let mean = 0;
        for (let i = 0; i < inner; i++) mean += xd[off + i];
        mean /= inner;
        let variance = 0;
        for (let i = 0; i < inner; i++) {
          const d = xd[off + i] - mean;
          variance += d * d;
        }
        const invStd = 1 / Math.sqrt(variance / inner + eps);
        for (let i = 0; i < inner; i++) {
          const norm = (xd[off + i] - mean) * invStd;
          out[off + i] = norm * scale[i] + (bias ? bias[i] : 0);
        }
      }
      return [new MiniTensor('float32', out, [...x.dims])];
    }

    case 'Gemm': {
      const A = get(inputs[0])!;
      const B = get(inputs[1])!;
      const C = inputs[2] ? get(inputs[2]) : undefined;
      const alpha = attrs.alpha?.f ?? 1;
      const beta = attrs.beta?.f ?? 1;
      const transA = (attrs.transA?.i ?? 0) !== 0;
      const transB = (attrs.transB?.i ?? 0) !== 0;

      const M = transA ? A.dims[1] : A.dims[0];
      const K = transA ? A.dims[0] : A.dims[1];
      const N = transB ? B.dims[0] : B.dims[1];
      const ad = A.data as Float32Array;
      const bd = B.data as Float32Array;
      const cd = C ? (C.data as Float32Array) : null;
      const out = new Float32Array(M * N);

      for (let m = 0; m < M; m++) {
        for (let n = 0; n < N; n++) {
          let sum = 0;
          if (!transA && transB) {
            const aOff = m * K;
            const bOff = n * K;
            for (let k = 0; k < K; k++) sum += ad[aOff + k] * bd[bOff + k];
          } else {
            for (let k = 0; k < K; k++) {
              const av = transA ? ad[k * M + m] : ad[m * K + k];
              const bv = transB ? bd[n * K + k] : bd[k * N + n];
              sum += av * bv;
            }
          }
          let val = alpha * sum;
          if (cd) {
            const cVal =
              C!.dims.length === 1
                ? cd[n]
                : cd.length === 1
                  ? cd[0]
                  : cd[(m % C!.dims[0]) * (C!.dims[1] ?? 1) + (n % (C!.dims[1] ?? 1))];
            val += beta * cVal;
          }
          out[m * N + n] = val;
        }
      }
      return [new MiniTensor('float32', out, [M, N])];
    }

    case 'DynamicQuantizeLinear': {
      const x = get(inputs[0])!;
      const xd = x.data as Float32Array;
      let minV = 0;
      let maxV = 0;
      for (let i = 0; i < xd.length; i++) {
        const v = xd[i];
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
      const scale = (maxV - minV) / 255;
      const safeScale = scale === 0 ? 1 : scale;
      const zpFloat = Math.min(255, Math.max(0, roundHalfToEven(-minV / safeScale)));
      const zp = zpFloat | 0;
      const invScale = 1 / safeScale;
      const y = new Uint8Array(xd.length);
      for (let i = 0; i < xd.length; i++) {
        const q = roundHalfToEven(xd[i] * invScale) + zp;
        y[i] = q < 0 ? 0 : q > 255 ? 255 : q;
      }
      return [
        new MiniTensor('uint8', y, [...x.dims]),
        new MiniTensor('float32', new Float32Array([safeScale]), []),
        new MiniTensor('uint8', new Uint8Array([zp]), []),
      ];
    }

    case 'DequantizeLinear': {
      const x = get(inputs[0])!;
      const scaleT = get(inputs[1])!;
      const zpT = inputs[2] ? get(inputs[2]) : undefined;
      const total = x.data.length;
      const out = new Float32Array(total);
      const sd = scaleT.data as Float32Array;

      if (sd.length === 1) {
        const s = sd[0];
        const zp = zpT ? valAt(zpT.data, 0) : 0;
        for (let i = 0; i < total; i++) out[i] = (valAt(x.data, i) - zp) * s;
      } else {
        let axis = attrs.axis?.i ?? 1;
        if (axis < 0) axis += x.dims.length;
        const outer = numElements(x.dims.slice(0, axis));
        const axisLen = x.dims[axis];
        const inner = numElements(x.dims.slice(axis + 1));
        let p = 0;
        for (let o = 0; o < outer; o++) {
          for (let a = 0; a < axisLen; a++) {
            const s = sd[a];
            const zp = zpT ? valAt(zpT.data, a) : 0;
            for (let k = 0; k < inner; k++) {
              out[p] = (valAt(x.data, p) - zp) * s;
              p++;
            }
          }
        }
      }
      return [new MiniTensor('float32', out, [...x.dims])];
    }

    case 'MatMulInteger': {
      const a = get(inputs[0])!;
      const b = get(inputs[1])!;
      const zpA = inputs[2] ? get(inputs[2]) : undefined;
      const zpB = inputs[3] ? get(inputs[3]) : undefined;
      const prepacked = matMulCache.get(inputs[1]);
      return [runMatMulInteger(a, b, zpA, zpB, prepacked)];
    }

    case 'ConvInteger': {
      const x = get(inputs[0])!;
      const w = get(inputs[1])!;
      const zpX = inputs[2] ? get(inputs[2]) : undefined;
      const zpW = inputs[3] ? get(inputs[3]) : undefined;
      const prepacked = convCache.get(inputs[1]);
      return [
        runConvInteger1D(
          x,
          w,
          zpX,
          zpW,
          attrs.pads?.ints ?? [0, 0],
          attrs.strides?.ints ?? [1],
          attrs.dilations?.ints ?? [1],
          prepacked
        ),
      ];
    }

    case 'GRU': {
      const X = get(inputs[0])!;
      const W = get(inputs[1])!;
      const R = get(inputs[2])!;
      const B = inputs[3] ? get(inputs[3]) : undefined;
      const initH = inputs[5] ? get(inputs[5]) : undefined;
      const hiddenSize = attrs.hidden_size?.i ?? R.dims[2];
      const direction = attrs.direction?.s ?? 'forward';
      const linearBeforeReset = attrs.linear_before_reset?.i ?? 0;
      return runGRU(X, W, R, B, initH, hiddenSize, direction, linearBeforeReset);
    }

    default:
      throw new Error(`[mini-ort] Unsupported ONNX op: ${opType}`);
  }
}

// ---------------------------------------------------------------------------
// MiniInferenceSession (API-compatible subset of onnxruntime-web)
// ---------------------------------------------------------------------------

export class MiniInferenceSession {
  private readonly constants: Map<string, MiniTensor>;
  private readonly runtimeNodes: ParsedNode[];
  private readonly outputNames: string[];
  private readonly matMulCache = new Map<string, PrepackedMatMulWeight>();
  private readonly convCache = new Map<string, PrepackedConv1DWeight>();

  private constructor(graph: ParsedGraph) {
    this.constants = new Map(graph.initializers);
    this.outputNames = graph.outputNames;
    this.runtimeNodes = [];

    // Constant-fold all static nodes (Constant, GRU weight DequantizeLinear, conv bias Reshape, etc.)
    for (const node of graph.nodes) {
      const nonEmptyInputs = node.inputs.filter((n) => n.length > 0);
      const isStatic =
        node.opType === 'Constant' ||
        (nonEmptyInputs.length > 0 && nonEmptyInputs.every((name) => this.constants.has(name)));
      if (isStatic) {
        const outs = executeNode(
          node,
          (name) => this.constants.get(name),
          this.matMulCache,
          this.convCache
        );
        for (let i = 0; i < node.outputs.length; i++) {
          if (node.outputs[i] && outs[i]) {
            this.constants.set(node.outputs[i], outs[i]);
          }
        }
      } else {
        this.runtimeNodes.push(node);
      }
    }

    // Prepack quantized ConvInteger and MatMulInteger weight tensors once for fast inner loops
    for (const node of this.runtimeNodes) {
      if (node.opType === 'MatMulInteger') {
        const wName = node.inputs[1];
        const w = this.constants.get(wName);
        if (w && !this.matMulCache.has(wName)) {
          const zpT = node.inputs[3] ? this.constants.get(node.inputs[3]) : undefined;
          const zpB = zpT ? valAt(zpT.data, 0) : 0;
          this.matMulCache.set(wName, prepackMatMulWeight(w, zpB));
        }
      } else if (node.opType === 'ConvInteger') {
        const wName = node.inputs[1];
        const w = this.constants.get(wName);
        if (w && !this.convCache.has(wName)) {
          const zpT = node.inputs[3] ? this.constants.get(node.inputs[3]) : undefined;
          const zpW = zpT ? valAt(zpT.data, 0) : 0;
          this.convCache.set(wName, prepackConv1DWeight(w, zpW));
        }
      }
    }
  }

  static async create(
    modelBytes: Uint8Array | ArrayBuffer,
    _options?: Record<string, unknown>
  ): Promise<MiniInferenceSession> {
    const bytes = modelBytes instanceof Uint8Array ? modelBytes : new Uint8Array(modelBytes);
    const graph = parseOnnxModel(bytes);
    return new MiniInferenceSession(graph);
  }

  async run(feeds: Record<string, MiniTensor>): Promise<Record<string, MiniTensor>> {
    const env = new Map<string, MiniTensor>();
    for (const [k, v] of Object.entries(feeds)) env.set(k, v);

    const get = (name: string): MiniTensor | undefined => {
      if (!name) return undefined;
      return env.get(name) ?? this.constants.get(name);
    };

    for (const node of this.runtimeNodes) {
      const outs = executeNode(node, get, this.matMulCache, this.convCache);
      for (let i = 0; i < node.outputs.length; i++) {
        if (node.outputs[i] && outs[i]) {
          env.set(node.outputs[i], outs[i]);
        }
      }
    }

    const result: Record<string, MiniTensor> = {};
    for (const name of this.outputNames) {
      const t = get(name);
      if (t) result[name] = t;
    }
    return result;
  }

  async release(): Promise<void> {
    // Pure JS garbage-collected tensors need no manual WASM heap free.
  }
}

export const miniOrt = {
  Tensor: MiniTensor,
  InferenceSession: MiniInferenceSession,
};
