(() => {
  "use strict";
  const list = document.getElementById("supportCaseList");
  const refresh = document.getElementById("refreshSupport");
  const filter = document.getElementById("supportFilter");
  const badge = document.getElementById("supportBadge");
  if (!list || !refresh || !filter) return;

  const statuses = [
    ["open", "Open"],
    ["in_progress", "In progress"],
    ["waiting_customer", "Waiting customer"],
    ["resolved", "Resolved"],
    ["closed", "Closed"]
  ];
  const priorities = [["low","Low"],["normal","Normal"],["high","High"]];
  const dateText = value => value ? new Date(value).toLocaleString("en-IN") : "—";
  const make = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  };
  async function api(path, options = {}) {
    const response = await fetch(path, {
      credentials: "same-origin", cache: "no-store", ...options,
      headers: { "Accept": "application/json", "Content-Type": "application/json", ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Support request failed.");
    return data;
  }
  function selectControl(values, current) {
    const select = make("select");
    values.forEach(([value, label]) => {
      const option = make("option", "", label);
      option.value = value;
      option.selected = value === current;
      select.append(option);
    });
    return select;
  }
  function render(cases) {
    list.replaceChildren();
    const open = cases.filter(item => ["open","in_progress","waiting_customer"].includes(item.status)).length;
    if (badge) badge.textContent = open ? "(" + open + ")" : "";
    if (!cases.length) {
      list.append(make("div", "empty", "No support cases found."));
      return;
    }
    cases.forEach(item => {
      const card = make("article", "item");
      const content = make("div");
      content.style.flex = "1";
      const heading = make("h3", "", item.subject + " · " + item.id);
      const details = make("p", "muted", item.customer_name + " · " + item.customer_email);
      const meta = make("p", "muted", item.category.replace(/_/g, " ") + " · received " + dateText(item.created_at));
      const message = make("p", "", item.message);
      message.style.whiteSpace = "pre-wrap";
      message.style.overflowWrap = "anywhere";
      content.append(heading, details, meta, message);
      if (item.admin_note) content.append(make("p", "muted", "Internal note: " + item.admin_note));
      const controls = make("div");
      controls.style.display = "grid";
      controls.style.gap = "8px";
      controls.style.minWidth = "190px";
      const status = selectControl(statuses, item.status);
      const priority = selectControl(priorities, item.priority);
      const note = make("textarea");
      note.rows = 2;
      note.placeholder = "Internal note (optional)";
      note.value = item.admin_note || "";
      const save = make("button", "btn primary", "Save case");
      save.type = "button";
      save.addEventListener("click", async () => {
        save.disabled = true;
        try {
          await api("/api/admin/support/cases/" + encodeURIComponent(item.id), {
            method: "PATCH",
            body: JSON.stringify({ status: status.value, priority: priority.value, admin_note: note.value })
          });
          const toast = document.getElementById("toast");
          if (toast) { toast.textContent = "Support case updated"; toast.className = "toast show"; }
          await load();
        } catch (error) {
          const toast = document.getElementById("toast");
          if (toast) { toast.textContent = error.message; toast.className = "toast show error"; }
        } finally { save.disabled = false; }
      });
      controls.append(make("label", "", "Status"), status, make("label", "", "Priority"), priority, make("label", "", "Internal note"), note, save);
      card.append(content, controls);
      list.append(card);
    });
  }
  async function load() {
    refresh.disabled = true;
    refresh.textContent = "Loading…";
    try {
      const query = filter.value ? "?status=" + encodeURIComponent(filter.value) : "";
      const data = await api("/api/admin/support/cases" + query);
      render(data.cases || []);
    } catch (error) {
      list.replaceChildren(make("div", "empty", error.message));
    } finally {
      refresh.disabled = false;
      refresh.textContent = "Refresh cases";
    }
  }
  window.loadSupportCases = load;
  refresh.addEventListener("click", load);
  filter.addEventListener("change", load);
})();