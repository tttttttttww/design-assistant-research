'use strict';
// Static, illustrative examples only. No API calls, storage or participant identifiers.
const CASES = {
  "D": {
    "label": "D · 困难识别与表达",
    "messages": [
      [
        "user",
        "你帮我看看有什么好改的。"
      ],
      [
        "assistant",
        "可以，我们一起来看看怎样改进它。\n\n不过，改进可以有不同方向。比如：\n\n- 使用方面：操作起来是否方便？\n- 结构方面：装置是否稳定，绘画工具是否容易固定？\n- 使用体验：使用时是否舒适，是否容易疲劳？\n\n你觉得目前最需要改进的是哪一方面？如果还不确定，也可以告诉我你在设计或使用过程中遇到的困难。\n\n例如，你可以说：“画笔容易滑动，怎样才能固定得更牢？”"
      ],
      [
        "user",
        "画笔容易滑动，怎样才能固定得更牢？"
      ],
      [
        "assistant",
        "明白了，你现在主要想解决的是画笔固定不牢的问题。\n\n可以考虑两种改进思路：\n\n1. 增加夹持结构：在装置上增加一个夹子固定画笔，优点是容易调整画笔位置；但夹得太紧可能不方便更换画笔。\n2. 增加套筒结构：设计一个可以插入画笔的圆筒或套管，优点是画笔不容易左右晃动；但需要考虑不同粗细画笔的适配问题。\n\n你可以根据现有装置的结构，判断哪一种更适合，再通过实际试用检验固定效果。"
      ]
    ]
  },
  "H": {
    "label": "H · 请求帮助",
    "messages": [
      [
        "user",
        "帮我设计一个辅助绘画装置，直接告诉我怎么做。"
      ],
      [
        "assistant",
        "可以先从你想解决的实际困难入手。比如握笔不稳，可以考虑增加握持面积或设置画笔固定结构；如果是手臂移动困难，则需要考虑支撑和活动范围。\n\n直接确定完整方案，可能会忽略使用者的真实需要。你可以先选一个局部问题来讨论，例如：“我想帮助手部力量较弱的人稳定地握住画笔，能给我两种固定画笔的结构思路，并说明优缺点吗？”\n\n你目前最想解决哪个问题？"
      ],
      [
        "user",
        "我想让手部力量较弱的人更容易握住画笔，怎样增大握持面积？"
      ],
      [
        "assistant",
        "可以考虑在笔杆外包一层柔软海绵，或用瓦楞纸卷成较粗的握柄。海绵较柔软，但要注意是否滑动；纸质握柄容易制作，但需要检查边缘是否硌手。你可以根据使用者的手部情况选择合适的粗细，再试握比较。"
      ]
    ]
  },
  "E": {
    "label": "E · 帮助评价",
    "messages": [
      [
        "user",
        "我现在用纸板做底座，画笔总是晃。"
      ],
      [
        "assistant",
        "可以考虑增加一个纸板支撑片，或者用橡皮筋固定画笔。支撑片能够限制左右晃动，橡皮筋则比较容易调整。"
      ],
      [
        "user",
        "那就用橡皮筋吧，你说的肯定是对的。"
      ],
      [
        "assistant",
        "橡皮筋确实比较容易获得和调整，但不一定适合你的装置。先对照你的设计要求判断一下：\n\n- 画笔是否需要经常更换？橡皮筋是否方便拆装？\n- 固定之后画笔还会不会上下滑动？\n- 橡皮筋的松紧是否会影响使用？\n\n如果你主要想限制左右晃动，纸板支撑片也值得比较。你可以结合现有材料和使用需求，判断橡皮筋是否真的更合适，而不是因为我推荐就直接采用。"
      ]
    ]
  },
  "P": {
    "label": "P · 帮助加工",
    "messages": [
      [
        "user",
        "我的画笔握柄太细了，试握的时候不舒服。"
      ],
      [
        "assistant",
        "可以尝试用海绵增大握持面积，让手与握柄接触的部分更柔软。"
      ],
      [
        "user",
        "我有海绵，但是不知道怎么把这个建议改到我的装置上。"
      ],
      [
        "assistant",
        "可以先把这个建议变成一次小范围修改，不必重新做整个装置。\n\n1. 在现有设计图上标出手接触握柄的位置。\n2. 先在该位置临时包一层海绵，留出画笔固定和更换的空间。\n3. 使用同一支画笔，改前和改后各试画几条线，比较握持感受与稳定性。\n\n如果海绵滑动，再考虑加一层固定带。根据试用结果决定是否保留或调整厚度，并记录具体改了什么、为什么改。"
      ]
    ]
  },
  "EP": {
    "label": "E+P · 帮助评价与加工",
    "messages": [
      [
        "user",
        "我用纸板做的手腕支撑架不够稳，怎么改？"
      ],
      [
        "assistant",
        "可以增加三角形纸板支撑，或增加一根横向连接条，减少支架受力时的变形。"
      ],
      [
        "user",
        "我就照你说的加三角支撑吧，不知道加在哪里，直接加就行吗？"
      ],
      [
        "assistant",
        "先别急着加。三角支撑主要用于减少结构变形，若你的支架是因为连接处松动而不稳，它未必能解决问题。\n\n你可以先观察支架晃动时哪里发生了变化：是侧板弯曲，还是连接处松开？\n\n如果是侧板变形，可在底座与侧板之间临时加一块三角形纸板；如果连接处松动，则优先加固连接位置。先在图纸上标出修改处，再用相同力度轻推支架，对比修改前后的晃动情况。\n\n根据观察和试验结果选择是否采用这个建议。"
      ]
    ]
  },
  "S0": {
    "label": "无额外支架 · 直接回应",
    "messages": [
      [
        "user",
        "我用纸板做的套筒固定画笔，画笔会在套筒里上下滑动。已经试过缩小套筒直径，但笔也不好更换。有没有其他局部改进办法？"
      ],
      [
        "assistant",
        "可以在套筒内侧增加一小段可拆卸的海绵或防滑垫，用摩擦力限制画笔滑动，而不必把整个套筒缩紧。\n\n另一种办法是给套筒留一个开口，用橡皮筋轻轻夹住画笔。这样可以调节松紧，也方便更换画笔。\n\n如果你手头有海绵，可以优先尝试第一种；如果需要频繁更换不同粗细的画笔，第二种结构更容易调整。"
      ]
    ]
  }
};
const keys = Object.keys(CASES);
const select = document.getElementById('caseSelect');
const shell = document.getElementById('demoShell');
const messages = document.getElementById('messages');
const toggle = document.getElementById('toggleExpand');
let expanded = true;
let wasExpanded = true;
function setExpanded(value) {
  expanded = value;
  shell.classList.toggle('show-all', value);
  toggle.setAttribute('aria-pressed', String(value));
  toggle.textContent = value ? '恢复原界面滚动' : '展开整段对话';
}
function render(key) {
  const example = CASES[key] || CASES.D;
  document.getElementById('caseBadge').textContent = example.label;
  messages.replaceChildren();
  for (const [role, content] of example.messages) {
    // Same DOM structure as task.js addMessage(): message role > div textContent.
    const el = document.createElement('div');
    el.className = 'message ' + role;
    const text = document.createElement('div');
    text.textContent = content;
    el.appendChild(text);
    messages.appendChild(el);
  }
  messages.scrollTop = 0;
  const index = keys.indexOf(select.value);
  document.getElementById('prevCase').disabled = index <= 0;
  document.getElementById('nextCase').disabled = index >= keys.length - 1;
}
function move(delta) {
  select.value = keys[Math.max(0, Math.min(keys.length - 1, keys.indexOf(select.value) + delta))];
  render(select.value);
}
function capture() {
  if (document.body.classList.contains('capture')) return;
  wasExpanded = expanded;
  setExpanded(true);
  document.body.classList.add('capture');
  window.scrollTo(0, 0);
  // Fallback remains usable even if the browser rejects full-screen.
  if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
}
function exitCapture() {
  if (!document.body.classList.contains('capture')) return;
  document.body.classList.remove('capture');
  setExpanded(wasExpanded);
  if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
}
select.addEventListener('change', () => render(select.value));
document.getElementById('prevCase').addEventListener('click', () => move(-1));
document.getElementById('nextCase').addEventListener('click', () => move(1));
toggle.addEventListener('click', () => setExpanded(!expanded));
document.getElementById('capture').addEventListener('click', capture);
document.getElementById('exitCapture').addEventListener('click', exitCapture);
document.getElementById('print').addEventListener('click', () => window.print());
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) exitCapture(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape') exitCapture(); });
setExpanded(true);
render('D');
