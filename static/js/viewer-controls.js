const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

export function updateCaseLink(key, value) {
  const url = new URL(location.href);
  url.searchParams.set(key, value);
  history.replaceState(history.state, "", url);
}

function revealCard(card, behavior) {
  const strip = card.parentElement;
  if (strip.clientWidth === 0 || strip.scrollWidth <= strip.clientWidth) return;
  const rail = strip.getBoundingClientRect();
  const item = card.getBoundingClientRect();
  const inset = 5;
  if (item.left < rail.left + inset) {
    strip.scrollBy({ left: item.left - rail.left - inset, behavior });
  } else if (item.right > rail.right - inset) {
    strip.scrollBy({ left: item.right - rail.right + inset, behavior });
  }
}

export function bindCaseNavigation(viewer, cards, select) {
  const previous = viewer.querySelector("[data-case-previous]");
  const next = viewer.querySelector("[data-case-next]");
  const count = viewer.querySelector("[data-case-count]");
  let index = 0;

  previous.disabled = next.disabled = cards.length < 2;
  cards.forEach((card, i) => card.addEventListener("click", () => select(i)));
  previous.addEventListener("click", () => select((index + cards.length - 1) % cards.length));
  next.addEventListener("click", () => select((index + 1) % cards.length));

  viewer.addEventListener("keydown", event => {
    if (!cards.includes(event.target) && event.target !== previous && event.target !== next) return;
    let target;
    if (event.key === "ArrowLeft") target = (index + cards.length - 1) % cards.length;
    if (event.key === "ArrowRight") target = (index + 1) % cards.length;
    if (event.key === "Home") target = 0;
    if (event.key === "End") target = cards.length - 1;
    if (target === undefined) return;
    event.preventDefault();
    select(target);
    if (cards.includes(event.target)) cards[target].focus({ preventScroll: true });
  });
  viewer.addEventListener("viewerlayout", () => revealCard(cards[index], "auto"));

  return (selected, animate = true) => {
    index = selected;
    cards.forEach((card, i) => {
      const active = i === index;
      card.classList.toggle("active", active);
      card.setAttribute("aria-pressed", String(active));
      card.tabIndex = active ? 0 : -1;
    });
    count.textContent = `${index + 1} / ${cards.length}`;
    revealCard(cards[index], animate && !reducedMotion.matches ? "smooth" : "auto");
  };
}

function moveWorkspace(parent, workspace) {
  if (typeof parent.moveBefore === "function") parent.moveBefore(workspace, null);
  else parent.append(workspace);
}

export function bindViewerDialog(dialog) {
  let expanded;
  let pressedBackdrop = false;

  function labelButton(button, open) {
    button.setAttribute("aria-expanded", String(open));
    button.setAttribute("aria-label", open ? "Close expanded viewer" : "Expand viewer");
    button.querySelector(".viewer-action-label").textContent = open ? "Close" : "Expand";
  }

  for (const button of document.querySelectorAll("[data-viewer-expand]")) {
    button.addEventListener("click", () => {
      if (dialog.open) {
        dialog.close();
        return;
      }
      if (expanded) return;
      const workspace = button.closest(".viewer-workspace");
      const host = workspace.parentElement;
      host.style.minHeight = `${host.getBoundingClientRect().height}px`;
      expanded = { button, host, workspace };
      dialog.setAttribute("aria-labelledby", workspace.querySelector(".viewer-title").id);
      workspace.dispatchEvent(new Event("viewerbeforelayout"));
      moveWorkspace(dialog, workspace);
      dialog.showModal();
      document.documentElement.classList.add("viewer-dialog-open");
      labelButton(button, true);
      button.focus({ preventScroll: true });
      workspace.dispatchEvent(new Event("viewerlayout"));
    });
  }
  dialog.addEventListener("pointerdown", event => {
    pressedBackdrop = event.target === dialog;
  });
  dialog.addEventListener("click", event => {
    if (pressedBackdrop && event.target === dialog) dialog.close();
    pressedBackdrop = false;
  });
  dialog.addEventListener("close", () => {
    if (!expanded) return;
    const { button, host, workspace } = expanded;
    workspace.dispatchEvent(new Event("viewerbeforelayout"));
    moveWorkspace(host, workspace);
    host.style.minHeight = "";
    document.documentElement.classList.remove("viewer-dialog-open");
    labelButton(button, false);
    button.focus({ preventScroll: true });
    workspace.dispatchEvent(new Event("viewerlayout"));
    pressedBackdrop = false;
    expanded = undefined;
  });
}
