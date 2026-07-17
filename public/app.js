let photos = [];
let selectedPlatform = "facebook";
let lightboxPhotos = [];
let lightboxIndex = -1;

const gallery = document.querySelector("#gallery");
const miscellaneousGallery = document.querySelector("#miscellaneousGallery");
const filterBar = document.querySelector(".filter-bar");
const artistIndex = document.querySelector("#artistIndex");
const uploadForm = document.querySelector("#uploadForm");
const uploadCategory = document.querySelector("#uploadCategory");
const uploadArtist = document.querySelector("#uploadArtist");
const uploadArtistLabel = document.querySelector("#uploadArtistLabel span");
const uploadArtistOptions = document.querySelector("#uploadArtistOptions");
const uploadStatus = document.querySelector("#uploadStatus");
const inquiryForm = document.querySelector("#inquiryForm");
const inquiryStatus = document.querySelector("#inquiryStatus");
const sharePhoto = document.querySelector("#sharePhoto");
const shareTextArea = document.querySelector("#shareText");
const shareStatus = document.querySelector("#shareStatus");
const openShare = document.querySelector("#openShare");
const lightbox = document.querySelector("#lightbox");
const lightboxImage = document.querySelector("#lightboxImage");
const lightboxTitle = document.querySelector("#lightboxTitle");
const lightboxCaption = document.querySelector("#lightboxCaption");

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
  renderArtistIndex();
  renderFilters();
  renderGallery("all");
  renderMiscellaneousGallery();
  renderShareOptions();
  renderUploadArtistOptions();
  await refreshShareText();
}

function liveEventPhotos() {
  return photos.filter((photo) => photo.category === "Live Events" && photo.id !== "starter-hero");
}

function eventMetadata(photo) {
  if (photo.artist) {
    return {
      artist: photo.artist,
      event: photo.caption || "Unspecified event"
    };
  }

  const [artist, ...eventParts] = String(photo.caption || "").split(",");
  return {
    artist: artist?.trim() || "Unspecified artist",
    event: eventParts.join(",").trim() || "Unspecified event"
  };
}

function photoById(id) {
  return photos.find((photo) => photo.id === id);
}

function photosByIds(ids) {
  return ids.map((id) => photoById(id)).filter(Boolean);
}

function photoLabel(photo) {
  if (photo.artist && photo.artist !== photo.title) return `${photo.artist} - ${photo.title}`;
  return photo.title || photo.artist || "Untitled photo";
}

function normalizedName(value) {
  return String(value || "").replace(/\s+/g, " ").trim().toLowerCase();
}

function artistsForCategory(category) {
  const names = new Map();
  photos
    .filter((photo) => photo.category === category && photo.artist)
    .forEach((photo) => {
      const key = normalizedName(photo.artist);
      if (key && !names.has(key)) names.set(key, photo.artist);
    });
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}

function renderUploadArtistOptions() {
  const category = uploadCategory.value;
  const isMiscellaneous = category === "Miscellaneous";
  uploadArtistLabel.textContent = isMiscellaneous ? "Subject" : "Artist / collection";
  uploadArtist.placeholder = isMiscellaneous ? "Edinburgh skyline" : "Steve Vai";
  uploadArtistOptions.innerHTML = artistsForCategory(category)
    .map((artist) => `<option value="${escapeHtml(artist)}"></option>`)
    .join("");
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

function renderArtistIndex() {
  const groups = new Map();

  liveEventPhotos().forEach((photo) => {
    const { artist } = eventMetadata(photo);
    if (!groups.has(artist)) groups.set(artist, []);
    groups.get(artist).push(photo);
  });

  if (!groups.size) {
    artistIndex.innerHTML = `<p class="gallery-empty">No Live Events photos yet.</p>`;
    return;
  }

  artistIndex.innerHTML = [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([artist, artistPhotos]) => {
      const normalizedArtist = normalizedName(artist);
      const cover = artistPhotos.find((photo) => normalizedName(photo.title) === normalizedArtist)
        || artistPhotos.find((photo) => photo.featured)
        || artistPhotos[0];
      return `
        <button class="event-feature" data-artist="${escapeHtml(artist)}" type="button">
          <img src="${escapeHtml(cover.filename)}" alt="${escapeHtml(artist)}">
          <span>
            <strong>${escapeHtml(artist)}</strong>
          </span>
        </button>
      `;
    }).join("");
}

function renderGallery(filter) {
  const visible = filter === "all" ? photos : photos.filter((photo) => photo.category === filter);
  if (!visible.length) {
    gallery.innerHTML = `<p class="gallery-empty">No photos in ${escapeHtml(filter)} yet.</p>`;
    return;
  }

  gallery.innerHTML = visible.map((photo) => `
    <article class="photo-card">
      <button class="photo-open" data-photo-id="${escapeHtml(photo.id)}" type="button">
        <img src="${escapeHtml(photo.filename)}" alt="${escapeHtml(photo.title)}">
      </button>
      <div class="photo-body">
        <div class="photo-meta">${escapeHtml([photo.category, photo.artist].filter(Boolean).join(" · "))}${photo.featured ? " · Featured" : ""}</div>
        <h3>${escapeHtml(photo.title)}</h3>
      </div>
    </article>
  `).join("");
}

function renderArtistGallery(artist) {
  const visible = liveEventPhotos().filter((photo) => {
    const metadata = eventMetadata(photo);
    return metadata.artist === artist;
  });
  if (!visible.length) {
    gallery.innerHTML = `<p class="gallery-empty">No photos for ${escapeHtml(artist)} yet.</p>`;
    return;
  }

  document.querySelectorAll(".chip").forEach((item) => item.classList.remove("is-active"));
  gallery.innerHTML = visible.map((photo) => `
    <article class="photo-card">
      <button class="photo-open" data-photo-id="${escapeHtml(photo.id)}" type="button">
        <img src="${escapeHtml(photo.filename)}" alt="${escapeHtml(photo.title)}">
      </button>
      <div class="photo-body">
        <div class="photo-meta">${escapeHtml(artist)} · ${escapeHtml(photo.caption || "Live event")}</div>
        <h3>${escapeHtml(photo.title)}</h3>
      </div>
    </article>
  `).join("");
  document.querySelector("#work").scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderMiscellaneousGallery() {
  const miscellaneous = photos.filter((photo) => photo.category.toLowerCase() === "miscellaneous");

  if (!miscellaneous.length) {
    miscellaneousGallery.innerHTML = `<p class="empty-state">No miscellaneous images yet.</p>`;
    return;
  }

  miscellaneousGallery.innerHTML = miscellaneous.map((photo) => `
    <article class="photo-card">
      <button class="photo-open" data-photo-id="${escapeHtml(photo.id)}" type="button">
        <img src="${escapeHtml(photo.filename)}" alt="${escapeHtml(photo.title)}">
      </button>
      <div class="photo-body">
        <div class="photo-meta">${escapeHtml([photo.category, photo.artist].filter(Boolean).join(" · "))}${photo.featured ? " · Featured" : ""}</div>
        <h3>${escapeHtml(photo.title)}</h3>
      </div>
    </article>
  `).join("");
}

function showLightboxPhoto(index) {
  if (!lightboxPhotos.length) return;
  lightboxIndex = (index + lightboxPhotos.length) % lightboxPhotos.length;
  const photo = lightboxPhotos[lightboxIndex];
  if (!photo) return;
  lightbox.classList.toggle("is-single", lightboxPhotos.length < 2);
  lightboxImage.src = photo.filename;
  lightboxImage.alt = photo.title;
  lightboxTitle.textContent = photo.title;
  lightboxCaption.textContent = [photo.artist, photo.caption || photo.category].filter(Boolean).join(" - ");
}

function openLightbox(photo, galleryPhotos = []) {
  if (!photo) return;
  lightboxPhotos = galleryPhotos.length ? galleryPhotos : [photo];
  const index = lightboxPhotos.findIndex((item) => item.id === photo.id);
  showLightboxPhoto(index === -1 ? 0 : index);
  lightbox.setAttribute("aria-hidden", "false");
  document.body.classList.add("lightbox-open");
}

function closeLightbox() {
  lightbox.setAttribute("aria-hidden", "true");
  lightbox.classList.remove("is-single");
  document.body.classList.remove("lightbox-open");
  lightboxImage.src = "";
  lightboxPhotos = [];
  lightboxIndex = -1;
}

function moveLightbox(step) {
  if (lightbox.getAttribute("aria-hidden") === "true" || lightboxPhotos.length < 2) return;
  showLightboxPhoto(lightboxIndex + step);
}

function renderShareOptions() {
  sharePhoto.innerHTML = photos.map((photo) => (
    `<option value="${escapeHtml(photo.id)}">${escapeHtml(photoLabel(photo))}</option>`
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

artistIndex.addEventListener("click", (event) => {
  const button = event.target.closest("[data-artist]");
  if (!button) return;
  renderArtistGallery(button.dataset.artist);
});

document.addEventListener("click", (event) => {
  const opener = event.target.closest("[data-photo-id]");
  if (opener) {
    const galleryElement = opener.closest(".gallery");
    const galleryPhotoIds = galleryElement
      ? [...galleryElement.querySelectorAll("[data-photo-id]")].map((item) => item.dataset.photoId)
      : [];
    openLightbox(photoById(opener.dataset.photoId), photosByIds(galleryPhotoIds));
    return;
  }

  const nav = event.target.closest("[data-lightbox-step]");
  if (nav) {
    moveLightbox(Number(nav.dataset.lightboxStep));
    return;
  }

  if (event.target.closest(".lightbox-close") || event.target === lightbox) {
    closeLightbox();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeLightbox();
  if (event.key === "ArrowLeft") moveLightbox(-1);
  if (event.key === "ArrowRight") moveLightbox(1);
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

uploadCategory.addEventListener("change", () => {
  uploadArtist.value = "";
  renderUploadArtistOptions();
});

document.querySelector("#copyCaption").addEventListener("click", async () => {
  await navigator.clipboard.writeText(shareTextArea.value);
  shareStatus.textContent = "Caption copied.";
});

uploadForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  uploadStatus.textContent = "Uploading...";
  const formData = new FormData(uploadForm);
  const token = formData.get("token");
  const category = formData.get("category");
  formData.delete("token");

  try {
    const result = await requestJson("/api/upload", {
      method: "POST",
      headers: { "x-admin-token": token },
      body: formData
    });
    uploadForm.reset();
    uploadForm.elements.token.value = token;
    uploadForm.elements.category.value = category;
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
