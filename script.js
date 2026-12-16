"use strict";

const pages = [
  { name: "Front cover", label: "Zine title", prompt: "Give your zine a title. You can add a picture or symbol.", limit: 120 },
  { name: "Inside left", label: "Your idea or story", prompt: "Show an idea or a situation. What happens, and who is there?", limit: 2000 },
  { name: "Inside right", label: "What you would do", prompt: "What would you keep, change, or try? You can imagine something new.", limit: 2000 },
  { name: "Back cover", label: "A closing thought", prompt: "Leave a tip, question, or message for the reader.", limit: 2000 }
];
const fileLimit = 8 * 1024 * 1024;
const allowedImage = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const allowedTypes = ["image/png", "image/jpeg", "image/webp"];
const status = document.querySelector("#status");
const editor = document.querySelector("#edit-pages");
const preview = document.querySelector("#preview");
const previewPages = document.querySelector("#preview-pages");
const printCopy = document.querySelector("#print-copy");
const draftFile = document.querySelector("#draft-file");

function say(message) {
  status.textContent = message;
}

function readImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(reader.result));
    reader.addEventListener("error", reject);
    reader.readAsDataURL(file);
  });
}

const cards = pages.map((page, index) => {
  const node = document.querySelector("#editor-page").content.firstElementChild.cloneNode(true);
  const heading = node.querySelector("h3");
  const prompt = node.querySelector(".prompt");
  const text = document.createElement(index === 0 ? "input" : "textarea");
  const imageInput = node.querySelector(".image-input");
  const imageName = node.querySelector(".image-name");
  const imageStatus = node.querySelector(".image-status");
  const removeImage = node.querySelector(".remove-image");
  const description = node.querySelector(".description");
  const card = { text, imageInput, imageName, imageStatus, removeImage, description, image: null, pending: 0 };

  heading.textContent = page.name;
  heading.id = "page-heading-" + index;
  node.setAttribute("aria-labelledby", heading.id);
  prompt.textContent = page.prompt;
  prompt.id = "prompt-" + index;
  text.maxLength = page.limit;
  text.autocomplete = "off";
  text.setAttribute("aria-describedby", prompt.id);
  node.querySelector(".text-control").append(text);

  const fields = [
    [".text-label", text, page.label],
    [".image-label", imageInput, "Add a drawing or photo to " + page.name.toLowerCase() + " (optional)"],
    [".description-label", description, "Describe the " + page.name.toLowerCase() + " image (optional)"]
  ];
  for (const [selector, control, label] of fields) {
    control.id = selector.slice(1) + "-" + index;
    const labelNode = node.querySelector(selector);
    labelNode.htmlFor = control.id;
    labelNode.textContent = label;
  }

  removeImage.setAttribute("aria-label", "Remove image from " + page.name.toLowerCase());
  removeImage.addEventListener("click", () => {
    setImage(card, null);
    imageInput.focus();
    imageStatus.textContent = "Image removed.";
    refreshPreview();
  });

  imageInput.addEventListener("change", async () => {
    const file = imageInput.files[0];
    if (!file) return;
    const request = ++card.pending;
    if (!allowedTypes.includes(file.type) || file.size > fileLimit) {
      imageInput.value = "";
      imageStatus.textContent = "Choose a PNG, JPEG, or WebP image up to 8 MB.";
      return;
    }

    try {
      const src = await readImage(file);
      if (card.pending !== request) return;
      setImage(card, { name: file.name, src });
      imageStatus.textContent = "Image added.";
      refreshPreview();
    } catch {
      if (card.pending === request) {
        imageInput.value = "";
        imageStatus.textContent = "This image could not be opened. Try a different file.";
      }
    }
  });

  node.addEventListener("input", refreshPreview);
  editor.append(node);
  return card;
});

function setImage(card, image) {
  card.pending++;
  card.image = image;
  card.imageStatus.textContent = "";
  card.imageInput.value = "";
  card.imageName.textContent = image ? "Attached image: " + image.name : "";
  card.imageName.hidden = !image;
  card.removeImage.hidden = !image;
  if (!image) card.description.value = "";
}

function readDraft() {
  return cards.map(card => ({
    text: card.text.value,
    description: card.description.value,
    image: card.image
  }));
}

function element(tag, content) {
  const node = document.createElement(tag);
  node.textContent = content;
  return node;
}

function render(container, forPrint) {
  const sections = readDraft().map((entry, index) => {
    const section = document.createElement("section");
    section.className = forPrint ? "print-page" : "card preview-card";
    section.append(element(forPrint ? "h2" : "h4", pages[index].name));
    if (entry.text.trim()) {
      section.append(element(index === 0 && forPrint ? "h3" : "p", entry.text));
    }
    if (entry.image) {
      const image = document.createElement("img");
      image.className = "art";
      image.alt = entry.description.trim() || "Image added to " + pages[index].name.toLowerCase();
      image.src = entry.image.src;
      section.append(image);
      if (forPrint && entry.description.trim()) section.append(element("p", entry.description));
    }
    if (!forPrint && !entry.text.trim() && !entry.image) {
      section.append(element("p", "This page is blank."));
    }
    return section;
  });
  container.replaceChildren(...sections);
}

function refreshPreview() {
  if (!preview.hidden) render(previewPages, false);
}

function validateDraft(draft) {
  if (!draft || draft.version !== 1 || !Array.isArray(draft.pages) || draft.pages.length !== pages.length) {
    throw new Error("Invalid draft");
  }
  return draft.pages.map((entry, index) => {
    if (!entry || typeof entry.text !== "string" || entry.text.length > pages[index].limit ||
        typeof entry.description !== "string" || entry.description.length > 300) {
      throw new Error("Invalid page");
    }
    const image = entry.image;
    if (image !== null && (!image || typeof image.name !== "string" || image.name.length > 512 ||
        typeof image.src !== "string" || image.src.length > Math.ceil(fileLimit / 3) * 4 + 32 ||
        !allowedImage.test(image.src))) {
      throw new Error("Invalid image");
    }
    return entry;
  });
}

document.querySelector("#show-preview").addEventListener("click", () => {
  render(previewPages, false);
  preview.hidden = false;
  document.querySelector("#preview-title").focus();
});

document.querySelector("#save-draft").addEventListener("click", () => {
  const draft = JSON.stringify({ version: 1, pages: readDraft() });
  const link = document.createElement("a");
  const url = URL.createObjectURL(new Blob([draft], { type: "application/json" }));
  link.href = url;
  link.download = "my-zine-draft.json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  say("Draft file ready. Look for my-zine-draft.json in your downloads.");
});

document.querySelector("#open-draft").addEventListener("click", () => draftFile.click());

draftFile.addEventListener("change", async () => {
  const file = draftFile.files[0];
  draftFile.value = "";
  if (!file) return;

  try {
    if (file.size > 46 * 1024 * 1024) throw new Error("Draft too large");
    const entries = validateDraft(JSON.parse(await file.text()));
    if (readDraft().some(entry => entry.text || entry.description || entry.image) &&
        !window.confirm("Open this draft and replace the work currently in this tab?")) return;
    entries.forEach((entry, index) => {
      const card = cards[index];
      card.text.value = entry.text;
      setImage(card, entry.image);
      card.description.value = entry.description;
    });
    refreshPreview();
    say("Saved draft opened.");
  } catch {
    say("This draft could not be opened. Choose a draft file saved by the zine maker.");
  }
});

const printButton = document.querySelector("#print-zine");
window.addEventListener("beforeprint", () => {
  if (!printButton.disabled) render(printCopy, true);
});
printButton.addEventListener("click", async () => {
  const button = printButton;
  button.disabled = true;
  try {
    render(printCopy, true);
    await Promise.allSettled(Array.from(printCopy.querySelectorAll("img"), image => image.decode()));
    window.print();
  } finally {
    button.disabled = false;
  }
});

document.querySelector("#maker").hidden = false;

const submissionForm = document.querySelector("#zine-submission");

if (submissionForm) {
  const fileInput = submissionForm.querySelector("#zine-file");
  const submitButton = submissionForm.querySelector('button[type="submit"]');
  const feedback = document.createElement("p");
  feedback.id = "zine-submission-feedback";
  feedback.setAttribute("role", "status");
  submitButton.before(feedback);
  fileInput.setAttribute("aria-describedby", "zine-file-help " + feedback.id);

  function showFileStatus() {
    const file = fileInput.files[0];
    const error = file && fileInput.validationMessage;
    fileInput.setAttribute("aria-invalid", error ? "true" : "false");
    feedback.textContent = error || (file ? "Ready to submit: " + file.name : "");
  }

  fileInput.addEventListener("change", showFileStatus);
  fileInput.addEventListener("invalid", () => {
    fileInput.setAttribute("aria-invalid", "true");
    feedback.textContent = fileInput.files.length
      ? fileInput.validationMessage
      : "Choose a PDF or image before submitting.";
  });

  submissionForm.addEventListener("submit", event => {
    if (submitButton.disabled) {
      event.preventDefault();
      return;
    }
    submitButton.disabled = true;
    feedback.textContent = "Submitting your zine…";
  });

  window.addEventListener("pageshow", () => {
    submitButton.disabled = false;
    showFileStatus();
  });
}
