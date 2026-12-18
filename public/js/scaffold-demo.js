'use strict';
// Static, illustrative examples only. No API calls, storage or participant identifiers.
// Presentation codes: A maps to H in the existing Coze V4 workflow; no runtime or log migration.
// Each case illustrates one target trigger turn and subsequent learner response, not actual logs.
const CASES = {
  "D": {
    "label": "D · 困难识别与表达",
    "messages": [
      [
        "user",
        "我的辅助绘画装置想改一下，但不知道哪里需要改。"
      ],
      [
        "assistant",
        "可以先从实际使用中找问题。比如：\n\n- 操作方面：画笔能不能顺利移动？\n- 结构方面：画笔和支架会不会晃动？\n- 使用体验：握着是否舒服，是否容易疲劳？\n\n你可以回想一下刚才试画时，哪一步最不顺利。例如：“画笔容易滑动，怎样才能固定得更牢？”"
      ],
      [
        "user",
        "我刚才试着画线，握起来还好，就是画笔会在套筒里上下滑。"
      ],
      [
        "assistant",
        "那主要是画笔固定的问题。可以在套筒内侧加一小块海绵增加摩擦，或在笔杆上加一个可拆卸的限位环。海绵方便调整，限位环能限制上下滑动，但要注意位置别妨碍换笔。"
      ]
    ]
  },
  "A": {
    "label": "A · 请求帮助",
    "messages": [
      [
        "user",
        "我的握柄太细，手没力气的人握不住。你直接帮我把整个装置的设计图画好吧。"
      ],
      [
        "assistant",
        "握柄太细是一个具体问题，可以先改握柄，不必重新设计整个装置。例如，给笔杆加柔软的外层能增加握持面积。\n\n你可以针对这部分来问：“有哪些增大握柄的方法，哪种用现有材料比较容易做？”这样就能获得有用的局部思路，整体结构仍由你自己决定。"
      ],
      [
        "user",
        "那我保留原来的支架。我有海绵和瓦楞纸，用它们加粗握柄有什么区别？"
      ],
      [
        "assistant",
        "海绵柔软、贴手，但受压后会变薄，也可能在笔杆上滑动；瓦楞纸卷起来比较挺，粗细容易调整，但边缘可能硌手。你可以先做两个短握柄比较，不用改动整个支架。"
      ]
    ]
  },
  "E": {
    "label": "E · 帮助评价",
    "messages": [
      [
        "user",
        "我的画笔会左右晃，用纸板和橡皮筋能怎么固定？"
      ],
      [
        "assistant",
        "可以用纸板做套筒限制左右移动，或者用橡皮筋夹持画笔。套筒需要适配笔的粗细，橡皮筋比较方便调整。"
      ],
      [
        "user",
        "那就用套筒吧，你说的肯定更好。"
      ],
      [
        "assistant",
        "套筒不一定更好，要看你的设计要求。如果主要是防止左右晃动，贴合笔杆的套筒可能更有优势；但如果经常换不同粗细的笔，橡皮筋会更灵活。你觉得这两点中哪一点对你的使用者更重要？"
      ],
      [
        "user",
        "他要经常换不同颜色的笔，而且我的笔粗细不一样。我觉得橡皮筋更适合。"
      ],
      [
        "assistant",
        "这个选择有依据：橡皮筋更容易适配不同笔杆。它的不足是可能松动，可以留意夹持时是否仍会左右晃动。"
      ]
    ]
  },
  "P": {
    "label": "P · 帮助加工",
    "messages": [
      [
        "user",
        "我的握柄太细，握久了不舒服，有没有什么办法？"
      ],
      [
        "assistant",
        "可以给握柄包一层柔软海绵，增大手与握柄的接触面积。"
      ],
      [
        "user",
        "海绵比纸板软，比较适合我想帮助的人。我想用它，但不知道怎么改到原来的装置上。"
      ],
      [
        "assistant",
        "可以先保留原来的结构，只修改手接触握柄的地方：\n\n1. 在原图上标出要包海绵的位置。\n2. 用胶带暂时固定一层海绵，留出换笔的位置。\n3. 改前和改后各试画几条线，比较握起来是否舒服、画笔是否滑动。"
      ],
      [
        "user",
        "我先在原图的握柄中间标出来，包一层试画。如果太粗就减薄一点。"
      ],
      [
        "assistant",
        "先做这一小段是可行的。如果试画时海绵跟着笔杆转，可以用胶带固定海绵两端，先不用永久粘牢。"
      ]
    ]
  },
  "DA": {
    "label": "D+A · 困难识别与表达＋请求帮助",
    "messages": [
      [
        "user",
        "我不知道这个装置怎么改，你直接重新给我设计一个吧。"
      ],
      [
        "assistant",
        "不用先把整个装置重做。可以回想试用时的问题：画笔是否滑动、握持是否舒服，或者手臂移动是否受阻？\n\n找出最影响绘画的地方，再请求局部帮助。例如：“我用橡皮筋固定画笔，但画笔还是滑动，有哪些固定办法可以参考？”你现在遇到的主要问题是什么？"
      ],
      [
        "user",
        "我发现画笔画着画着会往下滑，橡皮筋绑得紧还有点难换笔。有没有不用绑太紧的办法？"
      ],
      [
        "assistant",
        "可以在画笔与橡皮筋接触处垫一小块防滑海绵，或加一个可拆卸的限位环，限制画笔向下移动。前者改动小，后者不需要一直夹紧画笔；根据现有固定结构选一种即可。"
      ]
    ]
  },
  "DE": {
    "label": "D+E · 困难识别与表达＋帮助评价",
    "messages": [
      [
        "user",
        "原来的握柄有点硬，支架也会晃。这两个地方分别有什么改进办法？"
      ],
      [
        "assistant",
        "可以从握持和稳定性两方面着手：增加柔软握柄能改善手部接触感受，增加纸板支撑能增强结构稳定性。"
      ],
      [
        "user",
        "我把原装置调整了一版，刚才试画还是不太顺，但没看出来到底哪里有问题。这两个建议现在该选哪个，我也不知道。"
      ],
      [
        "assistant",
        "先观察试用时的具体表现。若手握着不舒服，柔软握柄可能更合适；若是支架或画笔明显晃动，就优先考虑支撑和固定结构。两种建议不是越多越好，要看它们能不能解决你实际遇到的问题。刚才试画时是哪一部分不顺利？"
      ],
      [
        "user",
        "我再看了一下，握着不难受，是支架侧板会弯，所以我觉得加支撑片更合适，先不加海绵。"
      ],
      [
        "assistant",
        "侧板变形说明稳定性是当前重点。可以考虑让支撑片连接侧板和底座，增加侧向支撑。海绵主要改善握感，目前不是首要修改。"
      ]
    ]
  },
  "DP": {
    "label": "D+P · 困难识别与表达＋帮助加工",
    "messages": [
      [
        "user",
        "画笔一直左右晃，怎么限制它的移动？"
      ],
      [
        "assistant",
        "可以试试纸板套筒，让笔杆穿过套筒，限制左右移动。"
      ],
      [
        "user",
        "我觉得套筒能限制左右晃动，纸板也有，就想按这个思路改。但改到一半卡住了，具体哪里不会也说不清。"
      ],
      [
        "assistant",
        "可以把修改分成三步：做出贴合笔杆的套筒、连接到原支架、检查画笔能否顺利更换。先保留原结构，用纸板临时围住笔杆试试大小。你现在是套筒还没做成，还是不知道怎样连到支架上？"
      ],
      [
        "user",
        "套筒已经卷好了，主要是不会连到底座上。我想先在图上画两个连接片。"
      ],
      [
        "assistant",
        "可以让连接片分别贴住套筒两侧与底座，先用胶带临时固定。插入画笔试画几条线，观察连接处是否松动，再决定是否需要加固。"
      ]
    ]
  },
  "AE": {
    "label": "A+E · 请求帮助＋帮助评价",
    "messages": [
      [
        "user",
        "我想让画笔固定牢一点，手头有纸板和橡皮筋。"
      ],
      [
        "assistant",
        "纸板套筒能限制左右移动，橡皮筋夹持则方便调整松紧和更换画笔。"
      ],
      [
        "user",
        "我知道是固定的问题，但不知道哪个更适合。直接替我决定用哪种吧，我照做就行。"
      ],
      [
        "assistant",
        "这两种结构各有用途，最终选择要结合你的装置。你可以按两个条件来比较：画笔是否需要频繁更换；固定后是否还会左右晃动。\n\n与其让我直接选，可以先确定你的主要要求，再问某个结构能不能满足它。这样选出的方案才更符合你的设计。"
      ],
      [
        "user",
        "我主要是防止笔左右晃，只用同一支笔，所以我选套筒。用纸板的话怎样让套筒贴合笔杆？"
      ],
      [
        "assistant",
        "可以用一小段纸板围着笔杆量周长，在接缝处留出搭接位置。卷好后先用胶带固定接缝，保留一点插拔空间，避免套得太紧。"
      ]
    ]
  },
  "AP": {
    "label": "A+P · 请求帮助＋帮助加工",
    "messages": [
      [
        "user",
        "支架上绑画笔的橡皮筋老是往旁边滑，有什么办法？"
      ],
      [
        "assistant",
        "可以在橡皮筋容易滑动的一侧加纸板挡片，限制它在支架上的移动。"
      ],
      [
        "user",
        "我觉得挡片能挡住橡皮筋，而且我有纸板。但我不知道挡片怎么画进原图，你直接帮我画完整的修改图吧。"
      ],
      [
        "assistant",
        "只需要先修改挡片所在的位置，不必让 AI 重画整张图。你可以针对这个局部来问：“挡片应该画在哪里，怎样表示它与原支架的连接？”\n\n在原图上找到橡皮筋滑动的一侧，画一小段凸起的纸板，标注“限制橡皮筋移动”，其他结构保留。"
      ],
      [
        "user",
        "那我就在右侧画挡片，再用一小块纸板临时粘在那里，拉橡皮筋看看会不会滑。"
      ],
      [
        "assistant",
        "可以。如果拉动时挡片跟着弯曲，可以尝试把纸板折成直角，让一边连接支架、另一边挡住橡皮筋。"
      ]
    ]
  },
  "EP": {
    "label": "E+P · 帮助评价与加工",
    "messages": [
      [
        "user",
        "我的手腕支撑架不稳，侧板受力时会弯，怎么办？"
      ],
      [
        "assistant",
        "可以在侧板与底座之间增加三角形纸板支撑，也可以增加横向连接条，减少侧板变形。"
      ],
      [
        "user",
        "我就照你说的加三角支撑吧，也不知道它合不合适，更不知道应该加在哪。"
      ],
      [
        "assistant",
        "三角支撑适合限制侧板受力时的变形，但要留意它是否挡住手腕的活动空间。\n\n可以先在侧板外侧与底座之间临时固定一块三角形纸板，再用相同方向、尽量相近的力度轻推侧板，对比改前和改后的变形情况。这样既能判断有没有用，也能找到适合的安装位置。"
      ],
      [
        "user",
        "我打算加在外侧，里面要留给手腕。先用胶带固定，推一下看侧板还弯不弯，确实稳了再粘牢。"
      ],
      [
        "assistant",
        "外侧能保留手腕活动空间。试验时如果底座也跟着翘起，就要同时检查底座的稳定性，不一定继续增加三角支撑。"
      ]
    ]
  },
  "S0": {
    "label": "无额外支架 · 直接回应",
    "messages": [
      [
        "user",
        "我的纸板套筒里画笔会上下滑，我试过缩小直径，但不好换笔。怎样增加摩擦又保留换笔空间？"
      ],
      [
        "assistant",
        "可以在套筒内侧贴一小段可拆卸的海绵或防滑垫，只增加局部接触面的摩擦力，不必把整个套筒缩紧。\n\n另一种办法是在套筒侧面留开口，用橡皮筋调节夹持松紧。海绵更容易改装，开口结构更方便适配不同粗细的笔。"
      ],
      [
        "user",
        "我用海绵试过了，画笔不容易滑了。我想知道为什么海绵能防滑？"
      ],
      [
        "assistant",
        "海绵会被笔杆轻微压缩，和笔杆贴得更紧，接触面之间的摩擦通常也会增大，所以画笔不容易滑动。实际效果还取决于海绵材质和压紧程度。"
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
