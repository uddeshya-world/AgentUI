/**
 * Lightweight A2UI v0.9 catalog renderer for Lumina Stay demo.
 * Maps declarative JSON → branded DOM. Not the official Lit SDK.
 */

const VARIANT_CLASS = {
  h1: "a2ui-h1",
  h2: "a2ui-h2",
  body: "a2ui-body",
  caption: "a2ui-caption",
};

/**
 * @param {HTMLElement} container
 * @param {Array<object>} messages - A2UI message sequence
 * @param {{ onAction?: (name: string, context: object, dataModel: object) => void }} handlers
 */
export function renderA2UI(container, messages, handlers = {}) {
  if (!container) return;

  let surfaceId = "default";
  let components = [];
  let dataModel = {};
  let rootId = null;

  for (const raw of messages || []) {
    const m = raw;
    if (m.createSurface) {
      surfaceId = m.createSurface.surfaceId || surfaceId;
    }
    if (m.updateComponents) {
      components = m.updateComponents.components || [];
      const root = components.find((c) => c.id === "root") || components[0];
      rootId = root?.id || null;
    }
    if (m.surfaceUpdate?.components) {
      components = m.surfaceUpdate.components;
      rootId = components[0]?.id || null;
    }
    if (m.updateDataModel) {
      const path = m.updateDataModel.path || "/";
      const value = m.updateDataModel.value;
      setPath(dataModel, path, value);
    }
    if (m.dataModelUpdate) {
      // v0.8 compatibility skip for demo
    }
    if (m.beginRendering?.root) {
      rootId = m.beginRendering.root;
    }
  }

  container.replaceChildren();
  container.dataset.surfaceId = surfaceId;
  container.classList.add("a2ui-surface", "a2ui-illuminated");

  if (!components.length) {
    container.innerHTML = `<p class="a2ui-body">No A2UI components in payload.</p>`;
    return { dataModel, components };
  }

  const byId = new Map(components.map((c) => [c.id, c]));
  if (!rootId) rootId = components[0].id;

  const onAction = (name, context = {}) => {
    if (typeof handlers.onAction === "function") {
      handlers.onAction(name, context, structuredClone(dataModel));
    }
  };

  const el = buildNode(rootId, byId, dataModel, onAction);
  if (el) container.appendChild(el);

  return { dataModel, components, surfaceId };
}

function setPath(obj, path, value) {
  const parts = String(path)
    .replace(/^\//, "")
    .split("/")
    .filter(Boolean);
  if (parts.length === 0) {
    Object.assign(obj, value);
    return;
  }
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

function getPath(obj, path) {
  if (path && typeof path === "object" && path.path) path = path.path;
  if (typeof path !== "string") return path;
  const parts = path.replace(/^\//, "").split("/").filter(Boolean);
  let cur = obj;
  for (const p of parts) {
    if (cur == null) return undefined;
    cur = cur[p];
  }
  return cur;
}

function buildNode(id, byId, dataModel, onAction) {
  const def = byId.get(id);
  if (!def) return null;

  const type = def.component;
  const wrap = document.createElement("div");
  wrap.className = `a2ui-node a2ui-${String(type).toLowerCase()}`;
  wrap.dataset.id = id;

  switch (type) {
    case "Column": {
      wrap.classList.add("a2ui-column");
      for (const childId of def.children || []) {
        const child = buildNode(childId, byId, dataModel, onAction);
        if (child) wrap.appendChild(child);
      }
      break;
    }
    case "Row": {
      wrap.classList.add("a2ui-row");
      if (def.scroll === "horizontal") wrap.classList.add("a2ui-row-scroll");
      for (const childId of def.children || []) {
        const child = buildNode(childId, byId, dataModel, onAction);
        if (child) wrap.appendChild(child);
      }
      break;
    }
    case "Card": {
      wrap.classList.add("a2ui-card");
      if (def.child) {
        const child = buildNode(def.child, byId, dataModel, onAction);
        if (child) wrap.appendChild(child);
      }
      break;
    }
    case "Text": {
      const tag =
        def.variant === "h1" ? "h2" : def.variant === "h2" ? "h3" : "p";
      const el = document.createElement(tag);
      el.className = VARIANT_CLASS[def.variant] || "a2ui-body";
      el.textContent = def.text || "";
      return el;
    }
    case "Image": {
      const img = document.createElement("img");
      img.className = "a2ui-image";
      img.src = def.url || "";
      img.alt = def.alt || "";
      img.loading = "lazy";
      return img;
    }
    case "DateTimeInput": {
      wrap.classList.add("a2ui-field");
      const label = document.createElement("label");
      label.className = "a2ui-label";
      label.textContent = def.label || "Date";
      const input = document.createElement("input");
      input.type = "date";
      input.className = "a2ui-input";
      const path = def.value?.path;
      const current = getPath(dataModel, path);
      if (current) input.value = current;
      input.addEventListener("change", () => {
        if (path) setPath(dataModel, path, input.value);
      });
      wrap.append(label, input);
      break;
    }
    case "Button": {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `a2ui-btn a2ui-btn-${def.variant || "primary"}`;
      if (def.child) {
        const childDef = byId.get(def.child);
        btn.textContent = childDef?.text || "Action";
      } else {
        btn.textContent = def.text || "Action";
      }
      btn.addEventListener("click", () => {
        const event = def.action?.event || def.action || {};
        const name = event.name || "action";
        const context = event.context || {};
        onAction(name, context);
      });
      return btn;
    }
    default: {
      wrap.classList.add("a2ui-unknown");
      wrap.textContent = `[Unsupported component: ${type}]`;
      console.warn("[a2ui-renderer] unknown component", type, def);
    }
  }

  return wrap;
}

export default { renderA2UI };
