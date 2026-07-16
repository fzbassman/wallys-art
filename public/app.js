let photos = [];
let selectedPlatform = "facebook";

const gallery = document.querySelector("#gallery");
const miscellaneousGallery = document.querySelector("#miscellaneousGallery");
const filterBar = document.querySelector(".filter-bar");
const artistIndex = document.querySelector("#artistIndex");
const uploadForm = document.querySelector("#uploadForm");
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
  await refreshShareText();
}

function liveEventPhotos() {
  return photos.filter((photo) => photo.category === "Live Events" && photo.id !== "starter-hero");
}

function eventMetadata(photo) {
  const [artist, ...eventParts] = String(photo.caption || "").split(",");
  return {
    artist: artist?.trim() || "Unspecified artist",
    event: eventParts.join(",").trim() || "Unspecified event"
  };
}

function photoById(id) {
  return photos.find((photo) => photo.id === id);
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
    const { artist, event } = eventMetadata(photo);
    if (!groups.has(artist)) groups.set(artist, new Map());
    if (!groups.get(artist).has(event)) groups.get(artist).set(event, []);
    groups.get(artist).get(event).push(photo);
  });

  if (!groups.size) {
    artistIndex.innerHTML = `<p class="gallery-empty">No Live Events photos yet.</p>`;
    return;
  }

  artistIndex.innerHTML = [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([artist, events]) => `
      ${[...events.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([event, eventPhotos]) => {
        const subjects = [...new Set(eventPhotos.map((photo) => photo.title).filter(Boolean))].join(", ");
        const cover = eventPhotos.find((photo) => photo.featured) || eventPhotos[0];
        return `
          <button class="event-feature" data-artist="${escapeHtml(artist)}" data-event="${escapeHtml(event)}" type="button">
            <img src="${escapeHtml(cover.filename)}" alt="${escapeHtml(`${artist}, ${event}`)}">
            <span>
              <small>${eventPhotos.length} ${eventPhotos.length === 1 ? "image" : "images"}</small>
              <strong>${escapeHtml(artist)}</strong>
              <em>${escapeHtml(event)}</em>
              <b>${escapeHtml(subjects)}</b>
            </span>
          </button>
        `;
      }).join("")}
    `).join("");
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
        <div class="photo-meta">${escapeHtml(photo.category)}${photo.featured ? " · Featured" : ""}</div>
        <h3>${escapeHtml(photo.title)}</h3>
        <p>${escapeHtml(photo.caption || "Ready for a caption, client story, or location note.")}</p>
      </div>
    </article>
  `).join("");
}

function renderEventGallery(artist, event) {
  const visible = liveEventPhotos().filter((photo) => {
    const metadata = eventMetadata(photo);
    return metadata.artist === artist && metadata.event === event;
  });
  if (!visible.length) {
    gallery.innerHTML = `<p class="gallery-empty">No photos for ${escapeHtml(artist)}, ${escapeHtml(event)} yet.</p>`;
    return;
  }

  document.querySelectorAll(".chip").forEach((item) => item.classList.remove("is-active"));
  gallery.innerHTML = visible.map((photo) => `
    <article class="photo-card">
      <button class="photo-open" data-photo-id="${escapeHtml(photo.id)}" type="button">
        <img src="${escapeHtml(photo.filename)}" alt="${escapeHtml(photo.title)}">
      </button>
      <div class="photo-body">
        <div class="photo-meta">${escapeHtml(artist)} · ${escapeHtml(event)}</div>
        <h3>${escapeHtml(photo.title)}</h3>
        <p>${escapeHtml(photo.caption || "Ready for a caption, client story, or location note.")}</p>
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
        <div class="photo-meta">${escapeHtml(photo.category)}${photo.featured ? " · Featured" : ""}</div>
        <h3>${escapeHtml(photo.title)}</h3>
        <p>${escapeHtml(photo.caption || "Ready for a caption, location note, or atmosphere detail.")}</p>
      </div>
    </article>
  `).join("");
}

function openLightbox(photo) {
  if (!photo) return;
  lightboxImage.src = photo.filename;
  lightboxImage.alt = photo.title;
  lightboxTitle.textContent = photo.title;
  lightboxCaption.textContent = photo.caption || photo.category;
  lightbox.setAttribute("aria-hidden", "false");
  document.body.classList.add("lightbox-open");
}

function closeLightbox() {
  lightbox.setAttribute("aria-hidden", "true");
  document.body.classList.remove("lightbox-open");
  lightboxImage.src = "";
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

artistIndex.addEventListener("click", (event) => {
  const button = event.target.closest("[data-event]");
  if (!button) return;
  renderEventGallery(button.dataset.artist, button.dataset.event);
});

document.addEventListener("click", (event) => {
  const opener = event.target.closest("[data-photo-id]");
  if (opener) {
    openLightbox(photoById(opener.dataset.photoId));
    return;
  }

  if (event.target.closest(".lightbox-close") || event.target === lightbox) {
    closeLightbox();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeLightbox();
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
