"use strict";
(() => {
  const fields = [
    ["custom_stadium_name", "球场名称", "text", 0, 24],
    ["stadium_color1", "主色 1", "number", 0, 63],
    ["stadium_color2", "主色 2", "number", 0, 63],
    ["stadium_color3", "主色 3", "number", 0, 63],
    ["stadium_color4", "主色 4", "number", 0, 63],
    ["goalnet_pattern", "球网款式", "number", 0, 7],
    ["goalnet_color1", "球网颜色 1", "number", 0, 63],
    ["goalnet_color2", "球网颜色 2", "number", 0, 63],
    ["pitch_pattern", "草皮图案", "number", 0, 15],
    ["entrance_set", "入场演出", "number", 0, 255],
    ["bill_set", "广告牌套装", "number", 0, 255],
    ["goal_effect1", "进球特效 1", "number", 0, 7],
    ["goal_effect2", "进球特效 2", "number", 0, 7],
    ["kickoff_effect", "开球特效", "number", 0, 7]
  ];
  let state = null;
  let loaded = false;
  const $ = id => document.getElementById(id);
  const t = text => window.UiLocalization.t(text);

  function selected() {
    return state.slots.find(slot => slot.stadium_id === Number($("stadium-slot").value));
  }
  function rememberForm() {
    if (!state || !$("stadium-fields").childElementCount) return;
    const slot = selected();
    for (const [key, , type] of fields) {
      const input = $("stadium-fields").querySelector(`[data-key="${key}"]`);
      slot[key] = type === "text" ? input.value : Number(input.value);
    }
    slot.pitchside_objects = Array.from($("stadium-fields").querySelectorAll("[data-object]"), input => Number(input.value));
  }
  function inputRow(slot, [key, label, type, min, max]) {
    const wrap = document.createElement("label");
    wrap.className = "stadium-field";
    wrap.textContent = t(label);
    const input = document.createElement("input");
    input.type = type;
    input.value = slot[key] ?? "";
    input.dataset.key = key;
    if (type === "text") input.maxLength = max;
    else { input.min = min; input.max = max; input.step = 1; }
    wrap.append(input);
    return wrap;
  }
  function render() {
    const root = $("stadium-fields");
    root.replaceChildren();
    const slot = selected();
    const basic = document.createElement("div");
    basic.className = "stadium-grid";
    fields.forEach(field => basic.append(inputRow(slot, field)));
    root.append(basic);

    const title = document.createElement("h3");
    title.textContent = t("场边物件资源槽");
    root.append(title);
    const objects = document.createElement("div");
    objects.className = "stadium-grid objects";
    slot.pitchside_objects.forEach((value, index) => {
      const wrap = document.createElement("label");
      wrap.className = "stadium-field";
      wrap.textContent = t(`场边槽 ${index + 1}`);
      const input = document.createElement("input");
      input.type = "number"; input.min = 0; input.max = 255; input.step = 1;
      input.value = value; input.dataset.object = String(index);
      wrap.append(input); objects.append(wrap);
    });
    root.append(objects);
  }
  async function enter() {
    if (loaded) return;
    const status = $("stadium-status");
    status.textContent = t("正在读取本地存档…");
    try {
      state = await window.LauncherApi.call("stadium", {op: "state"});
      loaded = true;
      $("stadium-slot").value = String(state.selected);
      render();
      status.textContent = "";
    } catch (error) {
      status.textContent = window.UiLocalization.t(error.message || "存档读取未完成，请返回后重试。");
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    $("stadium-slot").addEventListener("change", () => { rememberForm(); render(); });
    $("stadium-save").addEventListener("click", async () => {
      if (!state) return;
      rememberForm();
      state.selected = Number($("stadium-slot").value);
      const button = $("stadium-save"), status = $("stadium-status");
      button.disabled = true; status.textContent = t("正在备份并保存…");
      try {
        const saved = await window.LauncherApi.call("stadium", {op: "save", state});
        state = saved; render();
        status.textContent = t("已备份并保存，进入游戏检查效果。");
      } catch (error) {
        status.textContent = window.UiLocalization.t(error.message || "操作未完成，请重试。\n");
      } finally { button.disabled = false; }
    });
  });
  window.StadiumEditor = {enter};
})();
