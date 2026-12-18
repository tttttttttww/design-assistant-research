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
        "我想帮助手部力量较弱的人握住画笔，主要困难是握柄太细。你直接把整个辅助绘画装置的设计图画好给我吧。"
      ],
      [
        "assistant",
        "握柄太细这个问题已经很明确了，可以先改进握持部分，不必直接确定整个装置。\n\n比如，在笔杆外增加海绵或纸质握柄，让手更容易接触和握住画笔。你可以针对这一部分来求助：“有哪些增大握持面积的方法？”这样既能获得具体帮助，也能保留你自己的整体设计。"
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
  "DH": {
    "label": "D+H · 困难识别与表达＋请求帮助",
    "messages": [
      [
        "user",
        "我这个辅助绘画装置不知道怎么改，你直接帮我重新设计一个吧。"
      ],
      [
        "assistant",
        "可以一起改进，不一定要把整个装置推倒重来。先看看你现在遇到的问题：是画笔固定不牢、握持不舒服，还是手臂移动不方便？\n\n选出最影响使用的一点，再针对这个问题改进。例如：“我的画笔容易滑动，有哪些局部固定结构可以参考？”\n\n你现在的装置主要是哪里不好用？"
      ],
      [
        "user",
        "是画笔固定不牢，我用橡皮筋绑住了，但还是会滑。"
      ],
      [
        "assistant",
        "可以在画笔与固定位置之间加一小块防滑海绵，或者用纸板做一个能限制画笔左右移动的套筒。前者改动小，后者更容易限制晃动，但需要适配画笔的粗细。你可以结合现有结构选一种先试用。"
      ]
    ]
  },
  "DE": {
    "label": "D+E · 困难识别与表达＋帮助评价",
    "messages": [
      [
        "user",
        "你之前说可以加海绵，也可以加支撑片。我的装置用起来还是不太好，不知道哪里有问题，也不知道哪个建议适合。"
      ],
      [
        "assistant",
        "这两个建议解决的问题不同：海绵主要改善接触感受或防滑，支撑片主要改善结构稳定性。\n\n先从试用时的表现判断：如果是手握着不舒服，可以考虑海绵；如果是画笔或支架晃动，则优先检查固定和支撑结构。你觉得哪种情况更接近你的装置？"
      ],
      [
        "user",
        "握着还可以，就是画画的时候笔会左右晃。"
      ],
      [
        "assistant",
        "那就优先考虑支撑片，因为它能限制画笔左右移动；海绵可以增加摩擦，但不一定能限制明显的晃动。还要看支撑片是否会妨碍更换画笔，再决定是否采用。"
      ]
    ]
  },
  "DP": {
    "label": "D+P · 困难识别与表达＋帮助加工",
    "messages": [
      [
        "user",
        "你上次建议我给画笔加个套筒，我想试试，但改的时候卡住了，也说不清哪里不会。"
      ],
      [
        "assistant",
        "我们先把增加套筒这件事分开看：做出适合画笔粗细的套筒、把套筒连接到原来的支架、检查画笔能不能顺利更换。\n\n可以先用一小段纸板围住画笔试一下大小，不用马上粘牢。你主要是卡在套筒的制作，还是不知道怎么连到现有装置上？"
      ],
      [
        "user",
        "套筒能做出来，不知道怎么连到纸板支架上。"
      ],
      [
        "assistant",
        "可以在套筒两侧留出纸板连接片，先用胶带临时固定在支架上。把画笔插进去试着画几条线，观察连接处有没有松动；确认位置和角度合适以后再加固。"
      ]
    ]
  },
  "HE": {
    "label": "H+E · 请求帮助＋帮助评价",
    "messages": [
      [
        "user",
        "我在做画笔固定结构，手头有纸板和橡皮筋。"
      ],
      [
        "assistant",
        "可以试试纸板套筒或橡皮筋夹持。套筒能限制左右移动，但需要适配笔的粗细；橡皮筋容易调整，但可能滑动。"
      ],
      [
        "user",
        "我不知道哪个好，你直接帮我决定一个，我就按你说的做。"
      ],
      [
        "assistant",
        "这两个结构都可以考虑，但要看你的装置更需要什么，而不是直接替你选。\n\n如果使用者需要经常更换画笔，橡皮筋夹持更方便；如果最重要的是限制左右晃动，纸板套筒更值得尝试。你可以先以自己最重要的功能要求为依据，选出更适合的结构。"
      ]
    ]
  },
  "HP": {
    "label": "H+P · 请求帮助＋帮助加工",
    "messages": [
      [
        "user",
        "固定画笔的橡皮筋会松掉，怎么改？"
      ],
      [
        "assistant",
        "可以增加一个纸板挡片，限制橡皮筋在支架上的移动，避免固定位置发生变化。"
      ],
      [
        "user",
        "我同意加挡片，但是不知道怎么画到我的图纸上，你直接把整个修改后的设计图给我画出来吧。"
      ],
      [
        "assistant",
        "不用重画整个装置，只需要先处理挡片的位置。\n\n你可以在原图里找到橡皮筋固定的位置，在它容易滑动的一侧画一小块凸起的挡片，并标注它的作用。制作时先用胶带固定一小块纸板试试，拉动橡皮筋检查是否还会滑动。\n\n其余结构保留，修改后的整体图由你根据自己的装置完成。"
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
const card = shell.querySelector('.ai-card');
const zoomInput=document.getElementById('demoZoom'), widthInput=document.getElementById('demoWidth');
const zoomValue=document.getElementById('demoZoomValue'), widthValue=document.getElementById('demoWidthValue');
const autoButton=document.getElementById('demoAuto');
let automatic=false, manualScale=100, fitFrame=0;
function showScale(scale){
  const n=Math.round(scale);
  zoomInput.value=String(n);zoomValue.textContent=n+'%';
}
function applyScale(scale){
  card.style.zoom=String(scale/100);
  showScale(scale);
}
function setWidth(){
  shell.style.setProperty('--demo-width',widthInput.value+'%');
  widthValue.textContent=widthInput.value+'%';
}
function setAutomatic(value){
  automatic=value;autoButton.setAttribute('aria-pressed',String(value));
}
function fitCapture() {
  fitFrame=0;
  if (!automatic) return;
  applyScale(100);
  const available=Math.max(0,document.documentElement.clientHeight-card.getBoundingClientRect().top-10);
  if(!available||!window.CSS?.supports('zoom','1'))return;
  let scale=100;
  for(let i=0;i<8;i++){
    const height=card.getBoundingClientRect().height;
    if(!height||height<=available+1||scale<=40)break;
    scale=Math.max(40,Math.min(scale-1,Math.floor(scale*available/height)));
    applyScale(scale);
  }
}
function scheduleFit(){
  if(!automatic)return;
  if(fitFrame)cancelAnimationFrame(fitFrame);
  fitFrame=requestAnimationFrame(fitCapture);
}
zoomInput.addEventListener('input',()=>{setAutomatic(false);manualScale=Number(zoomInput.value);applyScale(manualScale);});
widthInput.addEventListener('input',()=>{setWidth();scheduleFit();});
autoButton.addEventListener('click',()=>{setAutomatic(true);setExpanded(true);scheduleFit();});
document.getElementById('demoReset').addEventListener('click',()=>{setAutomatic(false);manualScale=100;widthInput.value='96';setWidth();applyScale(100);setExpanded(true);});
setWidth();applyScale(manualScale);
let expanded = true;
let wasExpanded = true;
function setExpanded(value) {
  expanded = value;
  shell.classList.toggle('show-all', value);
  toggle.setAttribute('aria-pressed', String(value));
  toggle.textContent = value ? '恢复原界面滚动' : '展开整段对话';
  scheduleFit();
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
  scheduleFit();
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
  scheduleFit();
  // Fallback remains usable even if the browser rejects full-screen.
  if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
}
function exitCapture() {
  if (!document.body.classList.contains('capture')) return;
  document.body.classList.remove('capture');
  setExpanded(wasExpanded);
  if(automatic)scheduleFit();else applyScale(manualScale);
  if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
}
select.addEventListener('change', () => render(select.value));
document.getElementById('prevCase').addEventListener('click', () => move(-1));
document.getElementById('nextCase').addEventListener('click', () => move(1));
toggle.addEventListener('click', () => setExpanded(!expanded));
document.getElementById('capture').addEventListener('click', capture);
document.getElementById('exitCapture').addEventListener('click', exitCapture);
document.getElementById('print').addEventListener('click', () => window.print());
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) exitCapture(); else scheduleFit(); });
window.addEventListener('resize', scheduleFit);
if (document.fonts?.ready) document.fonts.ready.then(scheduleFit);
document.addEventListener('keydown', event => { if (event.key === 'Escape') exitCapture(); });
setExpanded(true);
render('D');
