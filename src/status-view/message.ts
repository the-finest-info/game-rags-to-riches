/** Shows lines over the street, one element each; an unchanged message is left alone. */
export function createMessage(
  container: HTMLElement,
): (lines: readonly string[]) => void {
  // Screen readers read what appears in it.
  container.setAttribute("role", "status");
  let shown = "";
  return (lines) => {
    const text = lines.join("\n");
    if (text === shown) {
      return;
    }
    shown = text;
    container.replaceChildren(
      ...lines.map((line) => {
        const element = container.ownerDocument.createElement("p");
        element.textContent = line;
        return element;
      }),
    );
  };
}
