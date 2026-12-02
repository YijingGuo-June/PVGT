import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { DepthSequence } from "./gallery-depth.js?v=1";
import { bindCaseNavigation, updateCaseLink } from "./viewer-controls.js?v=1";

const ASSETS = "static/show/";
const GLB = ASSETS + "glb/";
const viewer = document.getElementById("gallery-workspace");
const stage = document.getElementById("show-3d");
const scenePicker = document.getElementById("show-scene-picker");
const kindButtons = [...scenePicker.querySelectorAll("[data-show-kind]")];
const strips = {
  static: document.getElementById("show-strip"),
  dynamic: document.getElementById("show-strip-dyn"),
};
const lastCaseByKind = new Map();
const comparison = document.getElementById("show-video");
const comparisonTitle = document.querySelector(".show-pov-title");
const comparisonView = document.querySelector(".pov-labels .ours");
const film = document.getElementById("show-film");
const filmToggle = document.getElementById("show-film-toggle");
const modeLabel = document.getElementById("show-mode");
const settings = document.querySelector(".show-bar .ctrl");
const loading = document.getElementById("show-loading");
const credit = document.getElementById("show-credit");
const play = document.getElementById("show-play");
const step = document.getElementById("show-step");
const frameControl = document.getElementById("show-frame-control");
const frameNumber = document.getElementById("show-frame-number");
const showCameras = document.getElementById("show-cams");
const pointSize = document.getElementById("show-size");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const from = (coords) => new THREE.Vector3(...coords);
const eye = (matrix) => new THREE.Vector3(matrix[0][3], matrix[1][3], matrix[2][3]);
const ease = (x) => x * x * (3 - 2 * x);
const cameraUp = new THREE.Vector3(0, 0, 1);
const frustumVertices = 16;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setClearColor(0xffffff);
renderer.domElement.setAttribute("aria-label", "PVGT point-cloud reconstruction");
renderer.domElement.style.width = renderer.domElement.style.height = "100%";
stage.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 100);
camera.up.copy(cameraUp);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = .10;
const loader = new GLTFLoader();

const disc = document.createElement("canvas");
disc.width = disc.height = 48;
const paint = disc.getContext("2d");
paint.fillStyle = "#fff";
paint.beginPath();
paint.arc(24, 24, 22, 0, 2 * Math.PI);
paint.fill();
const pointMaterial = () => new THREE.PointsMaterial({
  vertexColors: true, map: new THREE.CanvasTexture(disc), alphaTest: .45,
});
const backgroundMaterial = pointMaterial();
const subjectMaterial = pointMaterial();

let manifest;
let current;
let wanted;
let request;
let visible = false;
let dirty = true;
let lastTick = 0;
let filmSource;

function resize() {
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  if (!width || !height) return;
  renderer.setSize(width, height, false);
  current?.overlay.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  if (current?.orientations && !current.freeCamera) placeCaptureCamera(current, current.captureIndex ?? 0);
  dirty = true;
}
new ResizeObserver(resize).observe(stage);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  dirty = true;
}, { threshold: .08 }).observe(stage);

function outlinedCameraLine(geometry, { color, linewidth, outlineWidth, renderOrder }) {
  const group = new THREE.Group();
  const layers = [
    { color: 0xffffff, linewidth: outlineWidth },
    { color, linewidth },
  ];
  for (const [i, layer] of layers.entries()) {
    const material = new LineMaterial({
      ...layer, depthTest: false, depthWrite: false, alphaToCoverage: true,
      resolution: new THREE.Vector2(stage.clientWidth, stage.clientHeight),
    });
    const line = new LineSegments2(geometry, material);
    line.frustumCulled = false;
    line.renderOrder = renderOrder + i;
    group.add(line);
  }
  return group;
}

function outlinedFrustum() {
  const geometry = new LineSegmentsGeometry().setPositions(new Float32Array(3 * frustumVertices));
  const positions = geometry.getAttribute("instanceStart").data;
  positions.setUsage(THREE.DynamicDrawUsage);
  const group = outlinedCameraLine(geometry, {
    color: 0x0054ff, linewidth: 4.8, outlineWidth: 7.8, renderOrder: 10,
  });
  return { group, positions };
}

function outlinedCameraPath(route) {
  const segments = [];
  for (let i = 1; i < route.length; i++) {
    segments.push(...route[i - 1].toArray(), ...route[i].toArray());
  }
  return outlinedCameraLine(new LineSegmentsGeometry().setPositions(segments), {
    color: 0x0083b8, linewidth: 3.4, outlineWidth: 6.0, renderOrder: 8,
  });
}

function cameraOverlay(c, extent) {
  const positions = c.cams.map(eye);
  const focused = c.kind === "static" && Boolean(c.tour?.lift);
  const scale = focused && c.capture_view
    ? c.capture_view.depth * .021
    : extent * (focused ? .027 : c.kind === "dynamic" ? .022 : .028);
  const vertices = [];
  for (const [i, matrix] of c.cams.entries()) {
    const [fx, fy, cx, cy] = c.lens[i];
    const C = positions[i];
    const project = ([u, v]) => {
      const x = (u - cx) / fx;
      const y = (v - cy) / fy;
      return C.clone().addScaledVector(new THREE.Vector3(
        matrix[0][0] * x + matrix[0][1] * y + matrix[0][2],
        matrix[1][0] * x + matrix[1][1] * y + matrix[1][2],
        matrix[2][0] * x + matrix[2][1] * y + matrix[2][2],
      ), scale);
    };
    const corners = [[0,0],[c.aspect,0],[c.aspect,1],[0,1]].map(project);
    corners.forEach((p, k) => vertices.push(C, p, p, corners[(k + 1) % 4]));
  }
  const poseStride = Math.max(1, Math.ceil(c.cams.length / 9));
  const sampled = vertices.filter((_, i) => Math.floor(i / frustumVertices) % poseStride === 0);
  const history = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(sampled),
    new THREE.LineBasicMaterial({ color: 0x5579a6, transparent: true, opacity: .34 }));
  const active = focused ? outlinedFrustum() : null;
  const focus = active?.group ?? new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(vertices), new THREE.LineBasicMaterial({ color: 0xc4323d })
  );
  const route = focused ? positions.slice(c.tour.camera_indices[0],c.tour.camera_indices[1]+1) : positions;
  const path = focused ? outlinedCameraPath(route) : new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(route),
    new THREE.LineBasicMaterial({ color: 0xc4323d, transparent: true, opacity: .70 })
  );
  history.visible = !focused;
  const group = new THREE.Group();
  group.add(history, path, focus);
  group.visible = showCameras.checked;
  const vertex = new THREE.Vector3();
  let focusIndex = -1;
  function setFocus(index) {
    if (!active) {
      focus.geometry.setDrawRange(Math.round(index) * frustumVertices, frustumVertices);
      return;
    }
    if (index === focusIndex) return;
    focusIndex = index;
    const first = Math.floor(index);
    const next = Math.min(first + 1, c.cams.length - 1);
    for (let j = 0; j < frustumVertices; j++) {
      vertex.copy(vertices[first * frustumVertices + j])
        .lerp(vertices[next * frustumVertices + j], index - first);
      vertex.toArray(active.positions.array, j * 3);
    }
    active.positions.needsUpdate = true;
  }
  function setSize(width, height) {
    for (const overlay of [focus, path]) {
      for (const line of overlay.children) line.material.resolution.set(width, height);
    }
  }
  return { group, history, path, focus, poseStride, setFocus, setSize };
}

function applyPointSizes() {
  if (!current) return;
  const value = Number(pointSize.value);
  const pixelSize = current.config.point_pixels;
  const attenuate = pixelSize == null;
  for (const material of [backgroundMaterial, subjectMaterial]) {
    if (material.sizeAttenuation !== attenuate) {
      material.sizeAttenuation = attenuate;
      material.needsUpdate = true;
    }
  }
  backgroundMaterial.size = (pixelSize ?? current.extent * .00275) * value;
  subjectMaterial.size = (pixelSize == null ? current.extent * .00335 : pixelSize * 1.16) * value;
  dirty = true;
}

function captureOrientations(cameras) {
  const basis = new THREE.Matrix4();
  return cameras.map(pose => {
    const right = new THREE.Vector3(pose[0][0], pose[1][0], pose[2][0]);
    const up = new THREE.Vector3(-pose[0][1], -pose[1][1], -pose[2][1]);
    const back = new THREE.Vector3(-pose[0][2], -pose[1][2], -pose[2][2]);
    return new THREE.Quaternion().setFromRotationMatrix(basis.makeBasis(right, up, back));
  });
}

function placeCaptureCamera(state, index) {
  const {config, capturePoses, orientations} = state;
  const view = config.capture_view;
  index = THREE.MathUtils.clamp(index, 0, config.n - 1);
  const first = Math.floor(index);
  const next = Math.min(config.n - 1, first + 1);
  const t = index - first;
  const rotation = camera.quaternion.copy(orientations[first]).slerp(orientations[next], t);
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(rotation);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(rotation);
  const center = eye(capturePoses[first]).lerp(eye(capturePoses[next]), t);
  const fraction = index / Math.max(1, config.n - 1);
  const side = view.side ? THREE.MathUtils.lerp(...view.side, ease(fraction)) : 0;
  camera.position.copy(center).addScaledVector(forward, -view.back * view.depth).addScaledVector(right, side * view.depth);
  controls.target.copy(camera.position).addScaledVector(forward, view.depth);
  const fy = THREE.MathUtils.lerp(config.lens[first][1], config.lens[next][1], t) * (view.zoom ?? 1);
  const fit = Math.max(1, config.aspect / camera.aspect);
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(.5 * fit / fy));
  camera.updateProjectionMatrix();
  state.captureIndex = index;
  state.overlay.setFocus(index);
  dirty = true;
}

function placeCamera(state, progress = 0) {
  const pose = state.config.tour;
  const t = ease(progress);
  const yaw = pose ? THREE.MathUtils.lerp(...pose.yaw, t) : state.initialYaw;
  const lift = pose ? THREE.MathUtils.lerp(...(pose.lift ?? [.57,.40]), t) : state.config.view?.lift ?? .49;
  const zoom = pose ? THREE.MathUtils.lerp(1.06, .90, t) : 1.02;
  const distance = state.config.view
    ? state.config.view.distance * Math.max(1, 1.58 / camera.aspect) * (pose ? zoom : 1)
    : state.extent * Math.max(.75, .58 / camera.aspect) * zoom;
  camera.position.set(
    Math.cos(yaw) * Math.cos(lift) * distance,
    Math.sin(yaw) * Math.cos(lift) * distance,
    Math.sin(lift) * distance,
  ).add(state.target);
  controls.target.copy(state.target);
  camera.lookAt(state.target);
  controls.update();
  if (pose?.lift) {
    state.overlay.setFocus(THREE.MathUtils.lerp(...pose.camera_indices, t));
  }
  dirty = true;
}

function showReconstruction(state, progress) {
  const {config, cloud, subject, overlay, depth} = state;
  const n = config.n;
  const i = Math.min(n - 1, Math.floor(progress));
  if (depth) {
    depth.prefetch(i, ready => {
      if (current === state && !state.running && ready === depth.requested) renderElapsed(state);
    }, error => {
      if (current !== state) return;
      console.warn("Using the GLB fallback after an RGB-D batch failed.", error);
      void select(config.id, true);
    });
    if (!depth.frames.has(i)) return false;
    if (!state.freeCamera && state.captureIndex !== i) placeCaptureCamera(state, i);
    if (state.shownFrame === i) return true;
    depth.show(i);
  } else if (config.frame_ends) {
    const start = config.frame_ends[i];
    cloud.geometry.setDrawRange(start, config.frame_ends[i + 1] - start);
    if (!state.freeCamera && state.captureIndex !== i) placeCaptureCamera(state, i);
  } else {
    const fraction = ease(Math.min(1, progress - i));
    const start = config.background_ends[i];
    const end = config.background_ends[i + 1];
    cloud.geometry.setDrawRange(0, Math.floor(THREE.MathUtils.lerp(start, end, fraction)));
    if (subject) {
      const first = config.moving_ends[i];
      subject.geometry.setDrawRange(first, config.moving_ends[i + 1] - first);
    }
  }
  overlay.history.geometry.setDrawRange(0, (Math.floor(i / overlay.poseStride) + 1) * frustumVertices);
  overlay.path.geometry.setDrawRange(0, i + 1);
  overlay.setFocus(i);
  if (state.shownFrame !== i) {
    state.shownFrame = i;
    step.value = i + 1;
    frameNumber.value = `${i + 1} / ${n}`;
  }
  dirty = true;
  return true;
}

function updatePlayLabel() {
  if (!current) return;
  const action = current.config.kind === "static" ? "tour" : current.config.frame_ends ? "sequence" : "build";
  play.textContent = current.running ? `Pause ${action}`
    : current.elapsed === 0 || current.elapsed >= current.duration || current.manual
      ? `Replay ${action}` : `Resume ${action}`;
}

function renderElapsed(state, elapsed = state.elapsed) {
  const fraction = elapsed / state.duration;
  if (state.config.kind !== "static") return showReconstruction(state, fraction * state.config.n);
  if (!state.orientations) placeCamera(state, fraction);
  else if (!state.freeCamera) placeCaptureCamera(state, fraction * (state.config.n - 1));
  return true;
}

function release(gltf) {
  const geometry = new Set();
  const materials = new Set();
  for (const root of gltf.scenes) {
    root.traverse(object => {
      if (object.geometry) geometry.add(object.geometry);
      if (object.material) materials.add(object.material);
    });
  }
  for (const g of geometry) g.dispose();
  for (const m of materials) {
    if (m !== backgroundMaterial && m !== subjectMaterial) m.dispose();
  }
}

function removePrevious() {
  if (!current) return;
  scene.remove(current.model,current.overlay.group);
  if (current.depth) current.depth.dispose();
  else release(current.gltf);
  const geometries = new Set();
  current.overlay.group.traverse(obj => {
    if (obj.geometry) geometries.add(obj.geometry);
    obj.material?.dispose();
  });
  for (const geometry of geometries) geometry.dispose();
  current = undefined;
}

function displayModel(config, gltf, depth) {
  const sequence = Boolean(config.frame_ends);
  const cloud = depth?.points ?? (sequence
    ? gltf.scenes[1]?.getObjectByName("DepthFrames")
    : gltf.scene.getObjectByName("FusedPoints"));
  const subject = sequence ? undefined : gltf.scenes[1]?.getObjectByName("MovingFrames");
  const dynamic = config.kind === "dynamic";
  if (!cloud?.isPoints || (dynamic && !sequence && !subject?.isPoints)) throw new Error("Missing point layer");
  if (sequence && !depth && (config.frame_ends.length !== config.n + 1 || config.frame_ends.at(-1) !== cloud.geometry.attributes.position.count)) {
    throw new Error("Invalid depth frame ranges");
  }
  const low = from(config.bbox[0]);
  const high = from(config.bbox[1]);
  const extent = low.distanceTo(high);
  const target = config.view ? from(config.view.target) : from(config.center).lerp(low.clone().lerp(high,.5),.30);
  const towards = eye(config.cams[0]).sub(target);
  const initialYaw = config.view?.yaw ?? Math.atan2(towards.y,towards.x);
  const overlay = cameraOverlay(config,extent);
  const model = new THREE.Group();
  if (depth) model.add(cloud);
  else {
    // GLB assets are Y-up. The gallery camera poses use Z-up.
    model.rotation.x = Math.PI / 2;
    model.add(gltf.scene);
    if (sequence || subject) {
      const previews = gltf.scene.getObjectByName("VisibleSubject");
      if (previews) previews.visible = false;
      model.add(gltf.scenes[1]);
      if (subject) subject.material = subjectMaterial;
    }
    cloud.material = backgroundMaterial;
  }
  camera.fov = 45;
  camera.near = config.capture_view ? Math.min(extent*.001, config.capture_view.depth*.010) : extent*.001;
  camera.far = extent*20;
  camera.updateProjectionMatrix();
  controls.minDistance = extent*.05;
  controls.maxDistance = extent*3.5;
  const duration = sequence ? config.seconds : dynamic ? Math.max(3.4, config.n/17) : 8.5;
  const elapsed = reducedMotion && dynamic ? duration : 0;
  const capturePoses = config.capture_view?.poses ?? config.cams;
  current = {config,gltf,depth,model,cloud,subject,overlay,extent,target,initialYaw,duration,elapsed,capturePoses,
    orientations:config.capture_view ? captureOrientations(capturePoses) : null,
    freeCamera:false,captureIndex:-1,shownFrame:-1,running:!reducedMotion,manual:false};
  scene.add(model,overlay.group);
  frameControl.hidden = !dynamic;
  step.max = config.n;
  overlay.focus.visible = dynamic || Boolean(config.tour?.lift);
  if (!current.orientations) placeCamera(current);
  renderElapsed(current);
  applyPointSizes();
  updatePlayLabel();
}

function sceneMode(config) {
  if (config?.kind === "static") return "3D tour";
  return config?.frame_ends ? "Frame-by-frame reconstruction" : "Progressive reconstruction";
}

function toggleFilm(show) {
  film.hidden = !show;
  stage.style.visibility = show ? "hidden" : "";
  settings.hidden = show;
  controls.enabled = !show;
  filmToggle.textContent = show ? "Back to 3D" : "Watch film";
  filmToggle.setAttribute("aria-pressed", String(show));
  play.disabled = show || !current;
  frameControl.hidden = show || current?.config.kind !== "dynamic";
  if (show) {
    if (!film.getAttribute("src")) film.src = filmSource;
    comparison.pause();
    film.play().catch(() => {});
    modeLabel.textContent = "Cinematic render";
  } else {
    film.pause();
    if (current) modeLabel.textContent = sceneMode(current?.config);
    dirty = true;
  }
}

filmToggle.addEventListener("click", () => toggleFilm(film.hidden));

async function select(id, legacy = false) {
  const config = manifest.cases.find(c => c.id === id);
  if (!config || (!legacy && id === wanted)) return;
  wanted = id;
  toggleFilm(false);
  film.removeAttribute("src");
  film.load();
  filmSource = config.film ? new URL("static/videos/" + config.film, location.href).href : undefined;
  filmToggle.hidden = !filmSource;
  filmToggle.disabled = true;
  request?.abort();
  const controller = new AbortController();
  request = controller;
  lastCaseByKind.set(config.kind, id);
  for (const button of kindButtons) button.setAttribute("aria-pressed", String(button.dataset.showKind === config.kind));
  for (const [kind, strip] of Object.entries(strips)) strip.hidden = kind !== config.kind;
  markSelected(manifest.cases.indexOf(config));
  document.getElementById("show-title").textContent = config.title;
  credit.hidden = !config.credit;
  if (config.credit) {
    const anchor = credit.querySelector("a");
    anchor.href = config.credit.url;
    anchor.textContent = config.credit.name;
  }
  document.getElementById("show-mode").textContent = sceneMode(config);
  const novelView = Boolean(config.capture_view?.poses);
  comparisonTitle.textContent = novelView ? "Novel-View Comparison" : "Point-of-View Comparison";
  comparisonView.textContent = novelView ? "Novel Camera View" : "Estimated Camera View";
  comparison.setAttribute("aria-label", novelView
    ? "Input video and PVGT reconstruction from an offset camera"
    : "Input video and pose-aligned PVGT reconstruction");
  const video = config.pov_video ?? `pov-${id}.mp4${config.follow ? "?v=2" : ""}`;
  comparison.src = new URL(video, new URL("static/videos/", location.href)).href;
  comparison.play().catch(() => {});
  loading.classList.add("on");
  loading.textContent = "Loading point cloud…";
  play.disabled = true;
  frameControl.hidden = true;
  removePrevious();
  dirty = true;
  let gltf;
  let depth;
  try {
    if (config.depth_sequence && !legacy && typeof DecompressionStream === "function" &&
        typeof createImageBitmap === "function") {
      try {
        depth = new DepthSequence(config, ASSETS, controller.signal);
        await depth.prime(reducedMotion ? config.n - 1 : 0);
      } catch (error) {
        depth?.dispose();
        depth = undefined;
        if (controller.signal.aborted) return;
        console.warn("Using the GLB fallback after the first RGB-D batch failed.", error);
      }
    }
    if (!depth) {
      const response = await fetch(GLB + config.asset, { signal: controller.signal });
      if (!response.ok) throw new Error(`Point cloud HTTP ${response.status}`);
      gltf = await loader.parseAsync(await response.arrayBuffer(), GLB);
    }
    if (controller.signal.aborted) {
      if (depth) depth.dispose();
      else release(gltf);
      return;
    }
    displayModel(config, gltf, depth);
    loading.classList.remove("on");
    play.disabled = false;
    filmToggle.disabled = !filmSource;
  } catch (error) {
    if (controller.signal.aborted) return;
    if (depth) depth.dispose();
    if (gltf) release(gltf);
    loading.textContent = "Could not load this point cloud. Select the scene again to retry.";
    wanted = null;
    console.error(error);
  }
}

play.addEventListener("click",() => {
  if (!current) return;
  if (current.running) current.running = false;
  else {
    if (current.elapsed >= current.duration || current.manual) {
      current.elapsed = 0;
      current.manual = false;
      current.freeCamera = false;
      current.captureIndex = -1;
      renderElapsed(current);
    }
    current.running = true;
  }
  updatePlayLabel();
});
step.addEventListener("input",() => {
  if (current?.config.kind !== "dynamic") return;
  current.running = false;
  const frame = Number(step.value);
  current.elapsed = (frame - .001) / current.config.n * current.duration;
  if (frame === current.config.n) current.elapsed = current.duration;
  renderElapsed(current);
  updatePlayLabel();
});
showCameras.addEventListener("change",() => {
  if (current) current.overlay.group.visible = showCameras.checked;
  dirty = true;
});
pointSize.addEventListener("input",applyPointSizes);
document.getElementById("show-reset").addEventListener("click",() => {
  if (!current) return;
  current.manual = current.config.kind === "static";
  if (current.manual) current.running = false;
  if (current.orientations) {
    current.freeCamera = false;
    current.captureIndex = -1;
    renderElapsed(current);
  } else placeCamera(current);
  updatePlayLabel();
});
controls.addEventListener("start",() => {
  if (!current || (current.config.kind !== "static" && !current.orientations)) return;
  current.freeCamera = Boolean(current.orientations);
  current.manual = true;
  current.running = false;
  updatePlayLabel();
});
controls.addEventListener("change",() => { dirty = true; });

function animate(t) {
  requestAnimationFrame(animate);
  const dt = lastTick ? Math.min(.075, (t - lastTick) / 1000) : 0;
  lastTick = t;
  if (!visible || !film.hidden) return;
  if (current?.running) {
    // Preserve every capture view when drawing takes longer than one frame.
    const maxStep = current.depth ? .999 * current.duration / current.config.n : Infinity;
    const next = Math.min(current.duration, current.elapsed + Math.min(dt, maxStep));
    if (renderElapsed(current, next)) current.elapsed = next;
    if (current.elapsed >= current.duration) {
      current.running = false;
      updatePlayLabel();
    }
  }
  if (!current?.orientations || current.freeCamera) controls.update();
  if (dirty) {
    current?.depth?.resize(camera, renderer.domElement, Number(pointSize.value));
    renderer.render(scene,camera);
    dirty = false;
  }
}

const response = await fetch(GLB + "manifest.json?v=22");
if (!response.ok) throw new Error("Missing reconstruction gallery");
manifest = await response.json();
const caseCards = manifest.cases.map(config => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "thumb";
  button.dataset.id = config.id;
  button.setAttribute("aria-pressed", "false");
  const media = document.createElement("span");
  media.className = "thumb-media";
  const img = document.createElement("img");
  img.src = ASSETS + (config.thumbnail ?? `thumb_${config.id}.jpg`);
  img.alt = "";
  img.loading = "lazy";
  img.decoding = "async";
  img.width = 320;
  img.height = 180;
  media.append(img);
  const label = document.createElement("span");
  label.className = "thumb-title";
  label.textContent = config.title;
  button.append(media, label);
  strips[config.kind].append(button);
  return button;
});
const chooseCase = index => {
  const id = manifest.cases[index].id;
  select(id);
  updateCaseLink("pov", id);
};
const markSelected = bindCaseNavigation(viewer, caseCards, chooseCase);
for (const button of kindButtons) {
  const kind = button.dataset.showKind;
  const first = manifest.cases.findIndex(config => config.kind === kind);
  button.hidden = first < 0;
  button.addEventListener("click", () => {
    const remembered = manifest.cases.findIndex(config => config.id === lastCaseByKind.get(kind));
    chooseCase(remembered < 0 ? first : remembered);
  });
}
scenePicker.hidden = caseCards.length <= 1;
let resumeFilm = false;
viewer.addEventListener("viewerbeforelayout", () => {
  resumeFilm = !film.hidden && !film.paused;
});
viewer.addEventListener("viewerlayout", () => {
  resize();
  if (resumeFilm && !film.hidden && film.paused) film.play().catch(() => {});
});
resize();
const url = new URL(location.href);
const requested = url.searchParams.get("pov");
const sceneId = requested === "windmill_row" ? "old_town_lane" : requested;
const initial = manifest.cases.find(c => c.id === sceneId) ?? manifest.cases[0];
if (requested && requested !== initial.id) {
  url.searchParams.set("pov", initial.id);
  history.replaceState(history.state, "", url);
}
select(initial.id);
requestAnimationFrame(animate);
