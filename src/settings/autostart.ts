import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";

/** "Start with Windows" checkbox backed by the autostart plugin (registry Run key). */
export async function mountAutostartToggle(container: HTMLElement): Promise<void> {
  const input = document.createElement("input");
  input.type = "checkbox";
  const label = document.createElement("label");
  label.className = "autostart-toggle";
  label.append(input, "Khởi động cùng Windows");
  container.append(label);

  try {
    input.checked = await isEnabled();
  } catch (err) {
    console.error("autostart unavailable:", err);
    label.hidden = true;
    return;
  }

  input.addEventListener("change", async () => {
    input.disabled = true;
    try {
      await (input.checked ? enable() : disable());
    } catch (err) {
      console.error("autostart toggle failed:", err);
      input.checked = !input.checked;
    } finally {
      input.disabled = false;
    }
  });
}
