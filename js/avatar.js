// Profile pictures. Each is kept per username, outside the user's progress (it's carried in the
// transfer code, though), cropped to a square in the dialog. Without one, a coloured initial shows.
import { $, el, colourFor } from "./dom.js";
import { state } from "./state.js";
import { avatarKey } from "./store.js";
import { toast, openDialog } from "./ui.js";

const SAVED_SIZE = 256;              // px; pictures are saved at most this big
const MAX_FILE = 25 * 1024 * 1024;   // the largest file accepted
const CANT_OPEN = "That picture couldn't be opened. Try saving it as a PNG or JPG.";

export function getAvatar(name) {
  try { return localStorage.getItem(avatarKey(name)); } catch { return null; }
}
/** Save a picture (a data URL). Throws when the browser has no room left. */
export const saveAvatar = (name, data) => localStorage.setItem(avatarKey(name), data);
/** Only small image data URLs like the ones this page makes are accepted from a transfer code. */
export const isAvatarData = (v) => typeof v === "string" && v.length < 600 * 1024 && /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v);

/** Show a user's picture (or their initial on a colour of their own) in an .avatar element. */
export function paintAvatar(node, u) {
  const pic = getAvatar(u.name);
  node.replaceChildren();
  node.classList.toggle("has-pic", !!pic);
  if (pic) {
    node.style.background = "";
    node.append(el("img", { src: pic, alt: "" }));
  } else {
    node.textContent = u.name.charAt(0).toUpperCase();
    node.style.background = `linear-gradient(145deg, ${colourFor(u.name)}, #3f8f86)`;
  }
}

function syncDialog() {
  paintAvatar($("#avatar-preview"), state.user);
  $("#avatar-remove").hidden = !getAvatar(state.user.name);
}
function showError(msg) {
  const box = $("#avatar-error");
  box.textContent = msg || "";
  box.hidden = !msg;
}
export function openAvatar() {
  showError("");
  endCrop();
  syncDialog();
  openDialog($("#avatar-dlg"));
}

const loadImage = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file), img = new Image();
  img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("decode")); };
  img.src = url;
});

async function useFile(file) {
  showError("");
  if (!file) return;
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return showError("Please choose a PNG, JPG, WebP or GIF picture.");
  if (file.size > MAX_FILE) return showError("That file is too large. Please choose one under 25 MB.");
  let img;
  try { img = await loadImage(file); } catch { return showError(CANT_OPEN); }
  if (!img.naturalWidth || !img.naturalHeight) return showError(CANT_OPEN);
  startCrop(img);
}

function removeAvatar() {
  try { localStorage.removeItem(avatarKey(state.user.name)); } catch {}
  showError("");
  syncDialog();
  paintAvatar($("#avatar"), state.user);
  toast("Profile picture removed");
}

// ---------- Cropping: the square view is exactly what gets saved ----------
// crop.scale = screen px per picture px; crop.x / crop.y = the picture's top-left corner in the view.
let crop = null;
const viewSize = () => $("#crop-view").clientWidth;

function clampCrop() {
  const v = viewSize(), w = crop.img.naturalWidth * crop.scale, h = crop.img.naturalHeight * crop.scale;
  crop.x = Math.min(0, Math.max(v - w, crop.x));
  crop.y = Math.min(0, Math.max(v - h, crop.y));
}
function drawCrop() {
  const canvas = $("#crop-canvas"), v = viewSize(), dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(v * dpr)) canvas.width = canvas.height = Math.round(v * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, v, v);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(crop.img, crop.x, crop.y, crop.img.naturalWidth * crop.scale, crop.img.naturalHeight * crop.scale);
}
const moveCrop = (dx, dy) => { crop.x += dx; crop.y += dy; clampCrop(); drawCrop(); };

/** Zoom to `zoom` (1 = the picture just fills the square), keeping the view point (px, py) still. */
function zoomCrop(zoom, px = viewSize() / 2, py = viewSize() / 2) {
  zoom = Math.min(4, Math.max(1, zoom));
  const next = crop.base * zoom, k = next / crop.scale;
  crop.x = px - (px - crop.x) * k;
  crop.y = py - (py - crop.y) * k;
  crop.scale = next;
  crop.zoom = zoom;
  $("#crop-zoom").value = zoom;
  clampCrop();
  drawCrop();
}

function startCrop(img) {
  $("#avatar-crop").hidden = false;
  $("#avatar-dlg .avatar-pick").hidden = true;
  const v = viewSize(), w = img.naturalWidth, h = img.naturalHeight, base = v / Math.min(w, h);
  // Start centred for wide pictures and from the top for tall ones (keeps the face in a full-body shot).
  crop = { img, base, scale: base, zoom: 1, x: (v - w * base) / 2, y: h > w ? 0 : (v - h * base) / 2 };
  $("#crop-zoom").value = 1;
  clampCrop();
  drawCrop();
  $("#crop-view").focus();
}
function endCrop() {
  crop = null;
  $("#avatar-crop").hidden = true;
  $("#avatar-dlg .avatar-pick").hidden = false;
}

function saveCrop() {
  if (!crop) return;
  const side = viewSize() / crop.scale, sx = -crop.x / crop.scale, sy = -crop.y / crop.scale;
  const out = Math.max(1, Math.min(SAVED_SIZE, Math.round(side)));
  const canvas = el("canvas", { width: out, height: out });
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(crop.img, sx, sy, side, side, 0, 0, out, out);
  let data = canvas.toDataURL("image/webp", 0.9);
  if (!data.startsWith("data:image/webp")) data = canvas.toDataURL("image/png"); // browsers without WebP export
  try { saveAvatar(state.user.name, data); } catch { return showError("This browser has no room left to save the picture. Try a simpler image."); }
  endCrop();
  syncDialog();
  paintAvatar($("#avatar"), state.user);
  toast("Profile picture updated");
}

function wireCrop() {
  const view = $("#crop-view");
  let drag = null;
  view.addEventListener("pointerdown", (e) => {
    if (!crop) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    view.setPointerCapture(e.pointerId);
    view.classList.add("dragging");
  });
  view.addEventListener("pointermove", (e) => {
    if (!crop || !drag || e.pointerId !== drag.id) return;
    moveCrop(e.clientX - drag.x, e.clientY - drag.y);
    drag.x = e.clientX; drag.y = e.clientY;
  });
  const stop = () => { drag = null; view.classList.remove("dragging"); };
  view.addEventListener("pointerup", stop);
  view.addEventListener("pointercancel", stop);
  view.addEventListener("wheel", (e) => {
    if (!crop) return;
    e.preventDefault();
    const r = view.getBoundingClientRect();
    zoomCrop(crop.zoom * Math.exp(-e.deltaY / 400), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  view.addEventListener("keydown", (e) => {
    if (!crop) return;
    const step = e.shiftKey ? 40 : 10;
    const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[e.key]) { e.preventDefault(); moveCrop(...moves[e.key]); }
    else if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomCrop(crop.zoom * 1.15); }
    else if (e.key === "-") { e.preventDefault(); zoomCrop(crop.zoom / 1.15); }
    else if (e.key === "Enter") { e.preventDefault(); saveCrop(); }
  });
  $("#crop-zoom").addEventListener("input", (e) => crop && zoomCrop(+e.target.value));
  $("#crop-cancel").addEventListener("click", () => { endCrop(); showError(""); });
  $("#crop-save").addEventListener("click", saveCrop);
  $("#avatar-dlg").addEventListener("close", endCrop);
}

export function initAvatar() {
  $("#avatar-file").addEventListener("change", async (e) => {
    const input = e.target, btn = input.closest(".file-btn");
    btn.classList.add("busy");
    try { await useFile(input.files[0]); } finally { btn.classList.remove("busy"); input.value = ""; }
  });
  $("#avatar-remove").addEventListener("click", removeAvatar);
  wireCrop();
}
