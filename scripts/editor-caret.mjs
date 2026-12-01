// Keep the native textarea's layout ready before the browser reveals its caret.
// The scene still owns text, history, selection, and measurements after input.
export function attachEditorCaret(editable, app) {
  const parent = editable.parentElement;
  const box = editable.ownerDocument.createElement("div");
  Object.assign(box.style, {
    position: "absolute",
    left: "0",
    top: "0",
    width: `${app.state.width - 8}px`,
    height: `${app.state.height - 8}px`,
    overflow: "hidden",
    pointerEvents: "none",
  });
  box.className = "excalidraw-caret-viewport";
  parent.appendChild(box);
  box.appendChild(editable);
  editable.style.pointerEvents = "auto";
  const context = editable.ownerDocument
    .createElement("canvas")
    .getContext("2d");
  const reserve = (text) => {
    if (editable.style.whiteSpace !== "pre" || !context) return;
    context.font = editable.style.font;
    const width =
      Math.ceil(
        Math.max(
          ...text.split("\n").map((line) => context.measureText(line).width),
        ),
      ) + 2;
    if (width <= parseFloat(editable.style.width)) return;
    const ratio =
      editable.style.textAlign === "center"
        ? 0.5
        : editable.style.textAlign === "right"
          ? 1
          : 0;
    editable.style.width = `${width}px`;
    editable.style.transform = editable.style.transform.replace(
      /translate\([\d.e+-]+px, 0px\)$/,
      `translate(${-width * ratio}px, 0px)`,
    );
  };
  editable.addEventListener("beforeinput", (event) => {
    const start = editable.selectionStart,
      end = editable.selectionEnd;
    let data = event.data;
    if (
      event.inputType === "insertLineBreak" ||
      event.inputType === "insertParagraph"
    )
      data = "\n";
    if (event.inputType.startsWith("insert") && data != null)
      reserve(
        editable.value.slice(0, start) + data + editable.value.slice(end),
      );
  });
  editable.addEventListener("paste", (event) => {
    const data = event.clipboardData?.getData("text/plain");
    if (data != null)
      reserve(
        editable.value.slice(0, editable.selectionStart) +
          data +
          editable.value.slice(editable.selectionEnd),
      );
  });
  // The native editor gets its full scene width. Only this viewport clips it;
  // overflow reveals the caret by panning the canvas, never scrolling its text.
  const followCaret = () => {
    if (
      editable.ownerDocument.activeElement !== editable ||
      editable.selectionStart !== editable.selectionEnd ||
      !context
    )
      return;
    // The browser supplies wrapping/caret reveal for bound text. For free text,
    // measure the actual logical line so Home/Backspace and replacing a long
    // line can also bring the caret back from the left edge.
    if (editable.style.whiteSpace !== "pre") return;
    const before = editable.value.slice(0, editable.selectionEnd).split("\n");
    const lines = editable.value.split("\n");
    const prefix = before.at(-1),
      line = lines[before.length - 1];
    context.font = editable.style.font;
    const lineWidth = context.measureText(line).width;
    const ratio =
      editable.style.textAlign === "center"
        ? 0.5
        : editable.style.textAlign === "right"
          ? 1
          : 0;
    const x =
      (parseFloat(editable.style.width) - lineWidth) * ratio +
      context.measureText(prefix).width;
    const height = parseFloat(getComputedStyle(editable).lineHeight);
    const y = (before.length - 0.5) * height;
    const point = new DOMPoint(x, y).matrixTransform(
      new DOMMatrix(editable.style.transform),
    );
    const bounds = box.getBoundingClientRect();
    const caretX = bounds.left + point.x,
      caretY = bounds.top + point.y;
    let left = bounds.left + 8;
    const panel = parent.parentElement
      .querySelector(".App-menu__left")
      ?.getBoundingClientRect();
    if (panel && caretY >= panel.top && caretY <= panel.bottom)
      left = Math.max(left, panel.right + 8);
    const lineStart = new DOMPoint(
      (parseFloat(editable.style.width) - lineWidth) * ratio,
      y,
    ).matrixTransform(new DOMMatrix(editable.style.transform));
    const lineEnd = new DOMPoint(
      (parseFloat(editable.style.width) - lineWidth) * ratio + lineWidth,
      y,
    ).matrixTransform(new DOMMatrix(editable.style.transform));
    const fits = Math.abs(lineEnd.x - lineStart.x) <= bounds.right - 8 - left;
    // Keep the whole current line visible when it fits. Otherwise only follow
    // the caret, as a line wider than the viewport cannot be shown at once.
    const visibleLeft = fits
      ? bounds.left + Math.min(lineStart.x, lineEnd.x)
      : caretX;
    const visibleRight = fits
      ? bounds.left + Math.max(lineStart.x, lineEnd.x)
      : caretX;
    const dx =
      visibleLeft < left
        ? left - visibleLeft
        : visibleRight > bounds.right - 8
          ? bounds.right - 8 - visibleRight
          : 0;
    const dy =
      caretY < bounds.top + height / 2
        ? bounds.top + height / 2 - caretY
        : caretY > bounds.bottom - height / 2
          ? bounds.bottom - height / 2 - caretY
          : 0;
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5)
      app.setState((state) => ({
        scrollX: state.scrollX + dx / state.zoom.value,
        scrollY: state.scrollY + dy / state.zoom.value,
      }));
  };
  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      followCaret();
    });
  };
  const pan = () => {
    const x = box.scrollLeft,
      y = box.scrollTop;
    if (!x && !y) return;
    box.scrollLeft = 0;
    box.scrollTop = 0;
    if (editable.style.whiteSpace === "pre") schedule();
    else
      app.setState((state) => ({
        scrollX: state.scrollX - x / state.zoom.value,
        scrollY: state.scrollY - y / state.zoom.value,
      }));
  };
  box.addEventListener("scroll", pan);
  editable.addEventListener("input", schedule);
  editable.addEventListener("keyup", schedule);
  const resize = new ResizeObserver(() => {
    box.style.width = `${parent.parentElement.clientWidth - 8}px`;
    box.style.height = `${parent.parentElement.clientHeight - 8}px`;
  });
  resize.observe(parent.parentElement);
  // The native cleanup removes the textarea; remove its dedicated box too.
  const observer = new MutationObserver(() => {
    if (!box.contains(editable)) {
      observer.disconnect();
      resize.disconnect();
      box.remove();
    }
  });
  observer.observe(box, { childList: true });
}
