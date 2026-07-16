let photos = [];
let selectedPlatform = "facebook";

const gallery = document.querySelector("#gallery");
const miscellaneousGallery = document.querySelector("#miscellaneousGallery");
const filterBar = document.querySelector(".filter-bar");
const uploadForm = document.querySelector("#uploadForm");
const uploadStatus = document.querySelector("#uploadStatus");
const inquiryForm = document.querySelector("#inquiryForm");
const inquiryStatus = document.querySelector("#inquiryStatus");
const sharePhoto = document.querySelector("#sharePhoto");
const shareTextArea = document.querySelector("#shareText");
const shareStatus = document.querySelector("#shareStatus");
const openShare = document.querySelector("#openShare");

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "Request failed");
  return body;
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#039;"
  })[char]);
}

async function loadPhotos() {
  const data = await requestJson("/api/photos");
  photos = data.photos;
  renderFilters();
  renderGallery("all");
  renderMiscellaneousGallery();
  renderShareOptions();
  await refreshShareText();
}

function renderFilters() {
  const categories = [
    "all",
    ...new Set(["Live Events", "Miscellaneous", ...photos.map((photo) => photo.category).filter(Boolean)])
  ];
  filterBar.innerHTML = categories.map((category, index) => (
    `<button class="chip ${index === 0 ? "is-active" : ""}" data-filter="${escapeHtml(category)}" type="button">${escapeHtml(category === "all" ? "All" : category)}</button>`
  )).join("");
}

function renderGallery(filter) {
  const visible = filter === "all" ? photos : photos.filter((photo) => photo.category === filter);
  if (!visible.length) {
    gallery.innerHTML = `<p class="gallery-empty">No photos in ${escapeHtml(filter)} yet.</p>`;
    return;
  }

  gallery.innerHTML = visible.map((photo) => `
    <article class="photo-card">
      <img src="${escapeHtml(photo.filename)}" alt="${escapeHtml(photo.title)}">
      <div class="photo-body">
        <div class="photo-meta">${escapeHtml(photo.category)}${photo.featured ? " · Featured" : ""}</div>
        <h3>${escapeHtml(photo.title)}</h3>
        <p>${escapeHtml(photo.caption || "Ready for a caption, client story, or location note.")}</p>
      </div>
    </article>
  `).join("");
}

function renderMiscellaneousGallery() {
  const miscellaneous = photos.filter((photo) => photo.category.toLowerCase() === "miscellaneous");

  if (!miscellaneous.length) {
    miscellaneousGallery.innerHTML = `<p class="empty-state">No miscellaneous images yet.</p>`;
    return;
  }

  miscellaneousGallery.innerHTML = miscellaneous.map((photo) => `
    <article class="photo-card">
      <img src="${escapeHtml(photo.filename)}" alt="${escapeHtml(photo.title)}">
      <div class="photo-body">
        <div class="photo-meta">${escapeHtml(photo.category)}${photo.featured ? " · Featured" : ""}</div>
        <h3>${escapeHtml(photo.title)}</h3>
        <p>${escapeHtml(photo.caption || "Ready for a caption, location note, or atmosphere detail.")}</p>
      </div>
    </article>
  `).join("");
}

function renderShareOptions() {
  sharePhoto.innerHTML = photos.map((photo) => (
    `<option value="${escapeHtml(photo.id)}">${escapeHtml(photo.title)}</option>`
  )).join("");
}

async function refreshShareText() {
  if (!photos.length) return;
  const data = await requestJson("/api/share", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ photoId: sharePhoto.value || photos[0].id, platform: selectedPlatform })
  });

  shareTextArea.value = data.text;
  if (selectedPlatform === "facebook") {
    openShare.href = data.facebookUrl;
    openShare.style.display = "";
  } else if (selectedPlatform === "threads") {
    openShare.href = data.threadsUrl;
    openShare.style.display = "";
  } else {
    openShare.href = "#";
    openShare.style.display = "none";
  }
}

filterBar.addEventListener("click", (event) => {
  const button = event.target.closest("[data-filter]");
  if (!button) return;
  document.querySelectorAll(".chip").forEach((item) => item.classList.remove("is-active"));
  button.classList.add("is-active");
  renderGallery(button.dataset.filter);
});

document.querySelector(".segmented").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-platform]");
  if (!button) return;
  selectedPlatform = button.dataset.platform;
  document.querySelectorAll(".segmented button").forEach((item) => item.classList.remove("is-active"));
  button.classList.add("is-active");
  shareStatus.textContent = "";
  await refreshShareText();
});

sharePhoto.addEventListener("change", refreshShareText);

document.querySelector("#copyCaption").addEventListener("click", async () => {
  await navigator.clipboard.writeText(shareTextArea.value);
  shareStatus.textContent = "Caption copied.";
});

uploadForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  uploadStatus.textContent = "Uploading...";
  const formData = new FormData(uploadForm);
  const token = formData.get("token");
  formData.delete("token");

  try {
    const result = await requestJson("/api/upload", {
      method: "POST",
      headers: { "x-admin-token": token },
      body: formData
    });
    uploadForm.reset();
    uploadForm.elements.token.value = token;
    uploadStatus.textContent = `${result.photos.length} ${result.photos.length === 1 ? "photo" : "photos"} uploaded.`;
    await loadPhotos();
  } catch (error) {
    uploadStatus.textContent = error.message;
  }
});

inquiryForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  inquiryStatus.textContent = "Sending...";
  const payload = Object.fromEntries(new FormData(inquiryForm).entries());

  try {
    await requestJson("/api/inquiries", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    });
    inquiryForm.reset();
    inquiryStatus.textContent = "Inquiry sent. Check Mailpit for the notification email.";
  } catch (error) {
    inquiryStatus.textContent = error.message;
  }
});

loadPhotos().catch((error) => {
  gallery.innerHTML = `<p class="status">${escapeHtml(error.message)}</p>`;
});
