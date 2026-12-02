export function reserveEditorCaret(editable) {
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
}
