import * as THREE from "three";

const LOOKAHEAD = 3;
const SPLAT_DIAMETER = 1.85;

function readChunk(buffer, { width, height, chunk_views }, count) {
  const view = new DataView(buffer);
  if (view.byteLength < 12 + 4 * (count + 1) || count > chunk_views ||
      view.getUint32(0, false) !== 0x50564431 ||
      view.getUint16(4, true) !== width || view.getUint16(6, true) !== height ||
      view.getUint16(8, true) !== count) {
    throw new Error("Invalid RGB-D batch");
  }
  const offsets = Array.from({ length: count + 1 }, (_, i) => view.getUint32(12 + 4 * i, true));
  if (offsets[0] !== 12 + 4 * offsets.length || offsets.at(-1) !== buffer.byteLength ||
      offsets.slice(1).some((end, i) => end - offsets[i] < 5)) {
    throw new Error("Invalid RGB-D frame offsets");
  }
  return { buffer, offsets };
}

export class DepthSequence {
  constructor(config, assetBase, signal) {
    this.config = config;
    this.format = config.depth_sequence;
    this.assetBase = assetBase;
    this.signal = signal;
    this.chunks = new Map();
    this.frames = new Map();
    const { width, height } = this.format;
    this.canvas = document.createElement("canvas");
    this.canvas.width = width;
    this.canvas.height = height;
    this.context = this.canvas.getContext("2d", { willReadFrequently: true });

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Uint16Array(width * height * 3), 3)
      .setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("sampleColor", new THREE.BufferAttribute(new Uint8Array(width * height * 3), 3, true)
      .setUsage(THREE.DynamicDrawUsage));
    geometry.setDrawRange(0, 0);
    const material = new THREE.ShaderMaterial({
      alphaToCoverage: true,
      uniforms: {
        intrinsics: { value: new THREE.Vector4() },
        depthRange: { value: new THREE.Vector2() },
        diameter: { value: 1 },
      },
      vertexShader: `
        uniform vec4 intrinsics;
        uniform vec2 depthRange;
        uniform float diameter;
        attribute vec3 sampleColor;
        varying vec3 pointColor;

        void main() {
          float z = exp(depthRange.x + (position.z - 1.0) * depthRange.y);
          vec2 ray = (position.xy - intrinsics.zw) / intrinsics.xy;
          vec4 eye = modelViewMatrix * vec4(ray * z, z, 1.0);
          gl_Position = projectionMatrix * eye;
          gl_PointSize = clamp(diameter * z / max(0.00001, -eye.z), 1.0, 12.0);
          pointColor = sampleColor;
        }
      `,
      fragmentShader: `
        varying vec3 pointColor;

        void main() {
          float radius = length(gl_PointCoord - 0.5);
          if (radius >= 0.5) discard;
          float coverage = 1.0 - smoothstep(0.40, 0.5, radius);
          gl_FragColor = vec4(pointColor, coverage);
        }
      `,
    });
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.matrixAutoUpdate = false;
  }

  async chunk(index) {
    if (!this.chunks.has(index)) {
      const url = this.assetBase + this.format.asset_pattern.replace("{chunk}", index);
      const count = Math.min(this.format.chunk_views, this.config.n - index * this.format.chunk_views);
      const load = fetch(url, { signal: this.signal }).then(async response => {
        if (!response.ok) throw new Error(`RGB-D batch HTTP ${response.status}`);
        return readChunk(await response.arrayBuffer(), this.format, count);
      });
      this.chunks.set(index, load);
    }
    return this.chunks.get(index);
  }

  async decode(index) {
    const { width, height, chunk_views } = this.format;
    const { buffer, offsets } = await this.chunk(Math.floor(index / chunk_views));
    const local = index % chunk_views;
    const start = offsets[local];
    const colorStart = start + 4 + new DataView(buffer).getUint32(start, true);
    if (colorStart <= start + 4 || colorStart >= offsets[local + 1]) throw new Error("Invalid RGB-D frame");
    const depth = new Blob([new Uint8Array(buffer, start + 4, colorStart - start - 4)]);
    const color = new Blob([new Uint8Array(buffer, colorStart, offsets[local + 1] - colorStart)], { type: "image/webp" });
    const raw = await new Response(depth.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    const pixels = width * height;
    if (raw.byteLength !== 8 + 2 * pixels) throw new Error("Invalid RGB-D depth size");
    const range = new DataView(raw);
    const minimum = range.getFloat32(0, true);
    const step = range.getFloat32(4, true);
    if (!Number.isFinite(minimum) || !Number.isFinite(step) || step <= 0) throw new Error("Invalid RGB-D depth range");
    const bitmap = await createImageBitmap(color, { colorSpaceConversion: "none" });
    let rgba;
    try {
      if (bitmap.width !== width || bitmap.height !== height) throw new Error("Invalid RGB-D color size");
      this.context.drawImage(bitmap, 0, 0);
      rgba = this.context.getImageData(0, 0, width, height).data;
    } finally {
      bitmap.close();
    }

    const lo = new Uint8Array(raw, 8, pixels);
    const hi = new Uint8Array(raw, 8 + pixels, pixels);
    const rays = new Uint16Array(pixels * 3);
    const rgb = new Uint8Array(pixels * 3);
    const previousRow = new Uint16Array(width);
    let written = 0;
    for (let y = 0, pixel = 0; y < height; y++) {
      let z = 0;
      for (let x = 0; x < width; x++, pixel++) {
        const delta = (previousRow[x] + lo[pixel] + (hi[pixel] << 8)) & 65535;
        previousRow[x] = delta;
        z = (z + delta) & 65535;
        if (!z) continue;
        const source = pixel * 4;
        rays[written] = x;
        rgb[written++] = rgba[source];
        rays[written] = y;
        rgb[written++] = rgba[source + 1];
        rays[written] = z;
        rgb[written++] = rgba[source + 2];
      }
    }
    if (!written) throw new Error("Empty RGB-D frame");
    return { rays: rays.subarray(0, written), rgb: rgb.subarray(0, written), minimum, step };
  }

  async prime(index) {
    this.frames.set(index, await this.decode(index));
  }

  prefetch(index, onReady, onError) {
    if (index === this.requested) return;
    this.requested = index;
    if (!this.preparing) void this.prepare(onReady, onError);
  }

  async prepare(onReady, onError) {
    this.preparing = true;
    try {
      while (!this.signal.aborted) {
        const index = this.requested;
        const first = Math.max(0, index - 1);
        const last = Math.min(this.config.n - 1, index + LOOKAHEAD);
        for (const key of this.frames.keys()) {
          if (key < first || key > last) this.frames.delete(key);
        }
        const { chunk_views } = this.format;
        const firstChunk = Math.floor(first / chunk_views);
        const prefetchChunk = Math.min(Math.floor((this.config.n - 1) / chunk_views), Math.floor(index / chunk_views) + 1);
        for (const key of this.chunks.keys()) {
          if (key < firstChunk || key > prefetchChunk) this.chunks.delete(key);
        }
        void this.chunk(prefetchChunk).catch(() => {});

        let next = index;
        while (next <= last && this.frames.has(next)) next++;
        if (next > last) return;
        try {
          const frame = await this.decode(next);
          if (this.signal.aborted) return;
          this.frames.set(next, frame);
          onReady(next);
        } catch (error) {
          if (this.signal.aborted) return;
          if (next === this.requested) onError(error);
          if (index === this.requested) return;
        }
      }
    } finally {
      this.preparing = false;
    }
  }

  show(index) {
    const frame = this.frames.get(index);
    const { geometry, material, matrix } = this.points;
    for (const [name, source] of [["position", frame.rays], ["sampleColor", frame.rgb]]) {
      const attribute = geometry.getAttribute(name);
      attribute.array.set(source);
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, source.length);
      attribute.needsUpdate = true;
    }
    geometry.setDrawRange(0, frame.rays.length / 3);
    matrix.set(...this.config.cams[index].flat(), 0, 0, 0, 1);
    this.points.matrixWorldNeedsUpdate = true;
    const [fx, fy, cx, cy] = this.config.lens[index];
    const height = this.format.height;
    material.uniforms.intrinsics.value.set(fx * height, fy * height, cx * height, cy * height);
    material.uniforms.depthRange.value.set(frame.minimum, frame.step);
  }

  resize(camera, canvas, scale) {
    const { intrinsics, diameter } = this.points.material.uniforms;
    const projection = camera.projectionMatrix.elements;
    const u = canvas.width * projection[0] / (2 * intrinsics.value.x);
    const v = canvas.height * projection[5] / (2 * intrinsics.value.y);
    diameter.value = SPLAT_DIAMETER * scale * Math.max(u, v);
  }

  dispose() {
    this.points.geometry.dispose();
    this.points.material.dispose();
    this.frames.clear();
    this.chunks.clear();
  }
}
