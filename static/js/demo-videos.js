import { bindCaseNavigation, bindViewerDialog, updateCaseLink } from "./viewer-controls.js?v=1";

const BASE = "static/videos/";
const VIDEO_VER = "?v=18";
const RECONSTRUCTION_VERSIONS = { clocktower: "?v=19", snow_fortress: "?v=19" };
const section = document.getElementById("demo-videos");
const viewer = document.getElementById("demo-workspace");
const grid = viewer.querySelector(".demo-video-grid");
const title = document.getElementById("demo-scene-title");
const input = document.getElementById("demo-input");
const reconstruction = document.getElementById("demo-reconstruction");
const playButton = document.getElementById("demo-play");
const playLabel = playButton.querySelector(".viewer-action-label");
const message = document.getElementById("demo-status");
const buttons = [...viewer.querySelectorAll("[data-demo-scene]")];
const layouts = [...viewer.querySelectorAll("[data-demo-view]")];
const videos = [input, reconstruction];
const LEGACY_HERO_ALIASES = {
  superga_front: "superga_hd",
  church: "snow_fortress",
  church_hd: "snow_fortress",
  fpv_sky_to_window: "stone_window_fpv",
  fpv_forest_portal: "clocktower",
  fpv_sintra_cliffs: "clocktower",
  roller_coaster: "clocktower",
};
let selected = -1;
let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches;
let visible = false;
let replayTimer = null;
const endedSet = new Set();

const markSelected = bindCaseNavigation(viewer, buttons, index => {
  selectScene(index);
  updateCaseLink("hero", buttons[index].dataset.demoScene);
});
bindViewerDialog(document.getElementById("viewer-dialog"));

function clearReplay() {
  if (replayTimer) {
    clearTimeout(replayTimer);
    replayTimer = null;
  }
}

function updatePlayback() {
  const ready = videos.every(video => video.readyState >= 2);
  const active = playing && visible && ready;
  grid.toggleAttribute("data-ready", ready);
  grid.setAttribute("aria-busy", String(!ready && !message.textContent));
  for (const video of videos) {
    if (active && !endedSet.has(video)) {
      if (video.paused) video.play().catch(() => {});
    } else video.pause();
  }
  playButton.disabled = !ready;
  playButton.dataset.playing = String(playing);
  playButton.setAttribute("aria-label", playing ? "Pause videos" : "Play videos");
  playLabel.textContent = playing ? "Pause" : "Play";
}

function restartPairFromZero() {
  clearReplay();
  endedSet.clear();
  for (const video of videos) {
    video.pause();
    video.currentTime = 0;
  }
  updatePlayback();
}

function selectScene(index, animate = true) {
  markSelected(index, animate);
  if (selected === index && !message.textContent) return;
  selected = index;
  const card = buttons[index];
  const id = card.dataset.demoScene;
  title.textContent = card.querySelector(".thumb-title").textContent;
  clearReplay();
  endedSet.clear();
  for (const video of videos) video.pause();
  message.textContent = "";
  input.src = BASE + "hero-" + id + "-input.mp4" + VIDEO_VER;
  const reconstructionVersion = RECONSTRUCTION_VERSIONS[id] ?? VIDEO_VER;
  reconstruction.src = BASE + "hero-" + id + "-recon.mp4" + reconstructionVersion;
  for (const video of videos) video.load();
  updatePlayback();
}

function setLayout(layout) {
  grid.dataset.view = layout;
  for (const button of layouts) button.setAttribute("aria-pressed", String(button.dataset.demoView === layout));
}

for (const button of layouts) button.addEventListener("click", () => setLayout(button.dataset.demoView));
viewer.addEventListener("viewerlayout", () => {
  if (!viewer.closest("dialog")) setLayout("compare");
  requestAnimationFrame(updatePlayback);
});

for (const video of videos) {
  video.addEventListener("loadeddata", updatePlayback);
  video.addEventListener("canplay", updatePlayback);
  video.addEventListener("error", () => {
    if (!video.error) return;
    message.textContent = "The video could not be loaded. Select the case again to retry.";
    updatePlayback();
  });
  video.addEventListener("ended", () => {
    endedSet.add(video);
    if (endedSet.size === videos.length && playing && !replayTimer) {
      replayTimer = setTimeout(restartPairFromZero, 450);
    }
  });
}

input.addEventListener("timeupdate", () => {
  if (input.readyState < 2 || reconstruction.readyState < 2 || endedSet.size) return;
  if (Math.abs(input.currentTime - reconstruction.currentTime) > 0.09) {
    reconstruction.currentTime = input.currentTime;
  }
});

playButton.addEventListener("click", () => {
  playing = !playing;
  if (playing && endedSet.size === videos.length) restartPairFromZero();
  else {
    if (!playing) clearReplay();
    updatePlayback();
  }
});
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  updatePlayback();
}, { threshold: 0.12 }).observe(grid);

const url = new URL(location.href);
const resolveHero = rawId => {
  const mapped = LEGACY_HERO_ALIASES[rawId] ?? rawId;
  return buttons.find(button => button.dataset.demoScene === mapped);
};
const requested = resolveHero(url.searchParams.get("hero"));
const movedCase = resolveHero(url.searchParams.get("pov"));
const legacyGalleryLink = movedCase && (url.hash === "#showcase" || !requested);
if (legacyGalleryLink) {
  url.searchParams.delete("pov");
  url.searchParams.set("hero", movedCase.dataset.demoScene);
  url.hash = section.id;
  history.replaceState(history.state, "", url);
  section.scrollIntoView();
}
const initial = legacyGalleryLink ? movedCase : requested ?? buttons[0];
selectScene(buttons.indexOf(initial), false);

function loadGallery() {
  import("./gallery.js?v=43").catch(() => {
    document.getElementById("show-loading").textContent = "The 3D viewer could not be loaded.";
    document.getElementById("show-loading").classList.add("on");
  });
}

const gallery = document.getElementById("showcase");
if (location.hash === "#showcase") loadGallery();
else {
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    loadGallery();
  }, { rootMargin: "180px 0px" });
  observer.observe(gallery);
}
