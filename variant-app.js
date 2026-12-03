'use strict';

const titles = {
  dashboard: '学习总览', learn: '学习新词', review: '间隔复习', listening: '听力练习',
  speaking: '口语练习', sentences: '句子练习', grammar: '语法课堂', wordbank: '词库',
  settings: '设置', course: '主题课程',
};
const compact = matchMedia('(max-width: 767px)');
const screens = new Map();
const panels = new Map();
const choices = new Map();
let engine;
let route = '';
let params;
let frame;
let paintQueued = false;
let wordFilter = 'all';
let wordPage = 0;
let reviewWord;
let reviewChoices = [];
let reviewAnswer = null;
let showAllCourses = false;
let listeningLine = 0;
let playingDialogue = false;
let playback = 0;
let mobileNavigation;

const byVid = (doc, id) => doc.querySelector('[vid="' + id + '"]');
const old = id => engine.document.getElementById(id);
const textAt = (doc, id, text) => {
  const element = byVid(doc, id);
  if (element && element.textContent !== String(text)) element.textContent = text;
};
function label(element, text) {
  for (const node of [...element.childNodes]) {
    if (node.nodeType === 3 && node.textContent.trim()) node.remove();
  }
  element.append(' ' + text);
}
function bind(doc, id, action, name) {
  const node = byVid(doc, id);
  if (!node) return;
  if (name) node.setAttribute('aria-label', name);
  if (node.tagName !== 'BUTTON' && node.tagName !== 'A') {
    node.setAttribute('role', 'button');
    node.tabIndex = 0;
    node.onkeydown = event => {
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        node.click();
      }
    };
  }
  node.onclick = event => {
    event.preventDefault();
    event.stopPropagation();
    action(event);
    requestPaint();
  };
}
function go(page, query = '') {
  const hash = '#' + page + query;
  if (location.hash === hash) openRoute();
  else location.hash = hash;
}
function requestPaint() {
  if (paintQueued) return;
  paintQueued = true;
  requestAnimationFrame(() => {
    paintQueued = false;
    if (engine && route) draw();
  });
}
function mediaFrame(title) {
  const node = document.createElement('iframe');
  node.title = title;
  node.allow = 'microphone; autoplay';
  Object.assign(node.style, {position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '20', border: '0'});
  node.hidden = true;
  document.body.append(node);
  return node;
}
function show(name) {
  if (frame === name) return;
  frame = name;
  for (const panel of panels.values()) panel.hidden = true;
  document.getElementById('main-view').inert = Boolean(name);
  oldFrame.hidden = name !== 'engine';
  if (!name || name === 'engine' || panels.has(name)) return;
  const panel = mediaFrame(titles[route] || '学习练习');
  panels.set(name, panel);
  panel.addEventListener('load', () => {
    const doc = panel.contentDocument;
    setupView(name, doc);
    screens.set(name, doc);
    requestPaint();
  });
  panel.src = 'variant/' + name + '.html';
}
function parsedRoute() {
  const [name, query] = location.hash.slice(1).split('?');
  return [Object.hasOwn(titles, name) ? name : 'dashboard', new URLSearchParams(query)];
}
function openRoute() {
  if (!engine) return;
  const [name, query] = parsedRoute();
  route = name;
  params = query;
  document.title = titles[route] + ' · ¡Hola! 西班牙语学习助手';
  playingDialogue = false;
  playback++;
  if (route === 'learn' && params.has('topic')) {
    engine.startLessonCategory(params.get('topic'));
    if (engine.spanishData().section === 'review') return go('review', '?keep=1');
  } else if (route === 'learn' && params.has('photos')) {
    engine.startPhotoCourse();
    if (engine.spanishData().section === 'review') return go('review', '?keep=1');
  } else if (route === 'learn' && params.has('extra')) {
    engine.switchSection(route, {extra: true});
  } else if (route !== 'course' && !params.has('keep')) {
    engine.switchSection(route);
  } else if (route === 'course') {
    engine.switchSection('dashboard');
  }
  if (route === 'review' && params.has('today')) engine.practiceTodayReview();
  draw();
}
function setupView(name, doc) {
  if (name !== 'dashboard') {
    const style = doc.createElement('style');
    style.textContent = name === 'mobile'
      ? 'body[vid="8"]{padding:0;display:block}body[vid="8"]>div:not([vid="9"]),[vid="10"]{display:none!important}[vid="9"],[vid="11"],[vid="94"]{width:100%!important}[vid="11"]{height:100dvh!important;max-height:none!important;border:0!important;border-radius:0!important}[vid="94"]{left:0;right:0}'
      : '[data-learning-nav]{display:none}@media(max-width:767px){[id="sidebar"],body>div>nav:first-child{display:none}body{overflow:auto!important;max-width:100vw}main{max-width:100%;min-width:0;overflow:auto!important;padding-bottom:72px!important}main>header,main>section,main>article{padding-inline:1rem!important}h1,h2,h3{overflow-wrap:anywhere}main h3{font-size:clamp(1.4rem,7vw,2.5rem)!important}main .grid{min-width:0}main .grid-cols-2:not([vid="73"]){grid-template-columns:minmax(0,1fr)}body>div{max-width:100%}[data-learning-nav]{display:flex!important;left:0;right:0;width:100%!important}}';
    doc.head.append(style);
  }
  for (const link of doc.querySelectorAll('a[href="#"]')) {
    const value = link.textContent.trim().replace(/\s+/g, ' ');
    const entry = Object.entries(titles).find(([, title]) => value === title || value.startsWith(title + ' '));
    if (entry) {
      link.href = '#' + entry[0];
      link.onclick = event => { event.preventDefault(); go(entry[0]); };
    }
  }
  switch (name) {
    case 'dashboard': bindDashboard(doc, false); break;
    case 'mobile':
      mobileNavigation = byVid(doc, 94).cloneNode(true);
      bindDashboard(doc, true);
      break;
    case 'learn':
      bind(doc, 53, () => go('dashboard'), '返回学习总览');
      bind(doc, 72, () => engine.speakWord(), '播放单词');
      bind(doc, 65, () => byVid(doc, 66).classList.toggle('card-flipped'), '翻面');
      bind(doc, 86, () => byVid(doc, 66).classList.toggle('card-flipped'));
      bind(doc, 88, () => engine.nextStudyWord());
      break;
    case 'quiz':
      bind(doc, 12, () => go('dashboard'), '返回学习总览');
      bind(doc, 28, () => {
        if (!old('learnQuizWord').querySelector('.cloze-sentence')) engine.speakWord();
      }, '播放单词');
      bind(doc, 63, () => old('learnQuizNextBtn').click());
      bind(doc, 65, () => engine.revealQuizHint(), '查看答案');
      break;
    case 'review':
      bind(doc, 52, () => go('dashboard'), '返回学习总览');
      for (const [index, id] of [97, 100, 103, 106].entries()) {
        bind(doc, id, () => {
          if (!engine.spanishData().review.word) return;
          if (old('reviewFlipBtn').getAttribute('aria-expanded') === 'false') engine.flipCard('review');
          engine.rateReview(index + 1);
        });
      }
      break;
    case 'listening': bindListening(doc); break;
    case 'speaking':
      bind(doc, 43, () => go('dashboard'), '返回学习总览');
      bind(doc, 52, () => engine.speakWord(), '播放发音');
      bind(doc, 67, () => engine.toggleMic(), '开始或停止跟读');
      bind(doc, 97, () => engine.toggleMic());
      bind(doc, 98, () => engine.nextSpeakWord());
      break;
    case 'wordbank':
      byVid(doc, 69).addEventListener('input', () => {wordPage = 0; requestPaint();});
      for (const [id, filter] of [[72, 'all'], [73, 'new'], [74, 'mastered']]) {
        bind(doc, id, () => { wordFilter = filter; wordPage = 0; });
      }
      bind(doc, 77, () => go('wordbank', '?full=1'));
      bind(doc, 163, () => wordPage--, '上一页');
      bind(doc, 165, () => wordPage++, '下一页');
      break;
    case 'grammar': bindGrammar(doc); break;
    case 'course':
      bind(doc, 43, () => go('dashboard'), '返回主题课程');
      bind(doc, 86, () => startCourse(), '开始词汇学习');
      bind(doc, 104, () => startCourse());
      break;
    case 'complete':
      bind(doc, 52, () => route === 'review' ? go('review', '?today=1') : go('learn', '?extra=1'));
      bind(doc, 54, () => navigator.clipboard.writeText(completionSummary()).then(() => {
        label(byVid(doc, 54), '已复制成绩');
      }).catch(() => {}));
      bind(doc, 56, () => go('dashboard'));
      break;
    case 'settings':
      byVid(doc, 65).disabled = true;
      byVid(doc, 73).disabled = true;
      byVid(doc, 81).disabled = true;
      for (const id of [65, 73, 81]) byVid(doc, id).title = '此项为设计稿示例';
      for (const [id, goal] of [[89, 15], [92, 25], [95, 50]]) bind(doc, id, () => engine.updateDailyGoal(goal));
      bind(doc, 103, () => engine.resetProgress());
      bind(doc, 156, () => go('settings', '?full=1'), '查看详细设置和数据同步');
      bind(doc, 166, () => go('settings', '?full=1'), '备份、同步和发音设置');
      textAt(doc, 168, '备份与同步');
      textAt(doc, 169, '设置发音和学习记录');
      break;
  }
}
function bindDashboard(doc, mobile) {
  const controls = mobile
    ? {25:'review', 26:'learn', 56:'listening', 59:'speaking', 62:'sentences', 65:'grammar', 95:'dashboard', 98:'learn', 102:'review', 105:'wordbank'}
    : {65:'review', 67:'learn', 75:'listening', 81:'speaking', 136:'review'};
  for (const [id, name] of Object.entries(controls)) bind(doc, id, () => go(name), titles[name]);
  bind(doc, mobile ? 71 : 90, () => {showAllCourses = !showAllCourses;});
  if (mobile) bind(doc, 108, () => openMore(doc));
}
function openMore(doc) {
  let menu = doc.querySelector('dialog[data-learning-menu]');
  if (!menu) {
    menu = doc.createElement('dialog');
    menu.dataset.learningMenu = '';
    menu.style.cssText = 'margin:auto;padding:1rem;color:inherit;background:white;border:1px solid;max-width:24rem';
    for (const name of ['listening', 'speaking', 'sentences', 'grammar', 'settings']) {
      const button = doc.createElement('button');
      button.textContent = titles[name];
      button.style.cssText = 'display:block;min-height:44px;width:100%;padding:.5rem 1rem;text-align:start';
      button.onclick = () => {menu.close(); go(name);};
      menu.append(button);
    }
    const close = doc.createElement('button');
    close.textContent = '关闭';
    close.onclick = () => menu.close();
    menu.append(close);
    doc.body.append(menu);
  }
  menu.showModal();
}
function addMobileNavigation(doc) {
  if (!compact.matches || doc === document || screens.get('mobile') === doc || doc.querySelector('[data-learning-nav]')) return;
  if (!mobileNavigation) return;
  const nav = doc.importNode(mobileNavigation, true);
  // Preview IDs are only unique within a Variant document.
  for (const node of [nav, ...nav.querySelectorAll('[vid]')]) node.removeAttribute('vid');
  nav.dataset.learningNav = '';
  nav.style.cssText = 'position:fixed;bottom:0;width:100%;left:0;z-index:40;align-items:center;justify-content:space-around;padding:.6rem .5rem;background:#faf9f6;border-top:1px solid #e8e4d9;color:#4a3728';
  const names = ['dashboard', 'learn', 'review', 'wordbank', 'more'];
  [...nav.querySelectorAll('button')].forEach((button, index) => {
    const name = names[index];
    button.style.cssText = 'display:grid;justify-items:center;gap:.2rem;min-height:42px;min-width:44px;font-size:.72rem';
    button.querySelector('i').style.fontSize = '1.25rem';
    button.onclick = () => name === 'more' ? openMore(doc) : go(name);
  });
  doc.body.append(nav);
}
function startCourse() {
  const topic = params.get('topic') || '旅行';
  go('learn', '?topic=' + encodeURIComponent(topic));
}
function draw() {
  const data = engine.spanishData();
  let view = route;
  if (params.has('full') || route === 'sentences') view = 'engine';
  else if (route === 'dashboard') view = compact.matches ? 'mobile' : '';
  else if (route === 'learn' && data.learn.phase === 'quiz') view = 'quiz';
  else if (route === 'learn' && data.learn.phase === 'complete') view = 'complete';
  else if (route === 'review' && !data.review.word) view = 'complete';
  else if (route === 'speaking' && !data.speaking.word) view = 'engine';
  show(view);
  const doc = screens.get(view || 'dashboard');
  if (!doc) return;
  if (route === 'dashboard') drawDashboard(doc, data, Boolean(view));
  if (view === 'learn') renderLearn(doc, data);
  if (view === 'quiz') renderQuiz(doc, data);
  if (view === 'review') renderReview(doc, data);
  if (view === 'speaking') renderSpeak(doc, data);
  if (view === 'wordbank') renderWordBank(doc, data);
  if (view === 'grammar') renderGrammar(doc, data);
  if (view === 'course') renderCourse(doc, data);
  if (view === 'settings') renderSettings(doc, data);
  if (view === 'complete') renderComplete(doc, data);
  addMobileNavigation(doc);
  doc.documentElement.dataset.learningReady = '';
  if (panels.has(view)) panels.get(view).hidden = false;
}
function drawDashboard(doc, {state, counts, due, topics, vocabulary}, mobile) {
  const remaining = Math.min(counts.new, Math.max(0, state.dailyGoal - state.todayLearned));
  const percent = Math.min(100, state.todayLearned * 100 / state.dailyGoal);
  const recent = Object.values(state.words).filter(word => word.lastStudied >= Date.now() - 7 * 864e5).length;
  if (mobile) {
    for (const [id, val] of [[15, old('dDateDisplay').textContent], [18, '连续 ' + state.streak + ' 天'],
      [21, old('heroGreeting').textContent], [23, remaining], [30, state.todayLearned + ' / ' + state.dailyGoal + ' 词'],
      [38, counts.mastered], [39, ''], [43, recent + ' 词'], [47, state.streak + ' 天'], [51, due + ' 词'], [101, remaining]]) textAt(doc, id, val);
    byVid(doc, 33).style.width = percent + '%';
  } else {
    for (const [id, val] of [[54, old('dDateDisplay').textContent], [57, state.streak + ' DAYS'], [61, old('heroGreeting').textContent],
      [63, remaining], [116, state.todayLearned], [117, '/ ' + state.dailyGoal], [125, counts.mastered], [126, ''], [130, recent], [131, ''], [135, due]]) textAt(doc, id, val);
    byVid(doc, 120).style.width = percent + '%';
  }
  const list = byVid(doc, mobile ? 73 : 91);
  const shown = mobile ? ['问候', '旅行', '食物', '日常'] : ['问候', '食物', '家庭'];
  const visible = showAllCourses ? [...shown, ...topics.filter(topic => !shown.includes(topic)), '看图记词'] : shown;
  const template = list.firstElementChild.cloneNode(true);
  while (list.children.length < visible.length) list.append(template.cloneNode(true));
  while (list.children.length > visible.length) list.lastElementChild.remove();
  visible.forEach((topic, index) => {
    const card = list.children[index];
    const spans = card.querySelectorAll('span');
    const rows = vocabulary.filter(word => word.cat === topic);
    const studied = rows.filter(word => state.words[word.es]?.status && state.words[word.es].status !== 'new').length;
    spans[0].textContent = topic;
    spans[1].textContent = topic === '看图记词' ? vocabulary.filter(engine.wordPhoto).length + ' 词' : studied + '/' + rows.length;
    const bar = card.querySelector('div[style], [class*="h-full"]');
    if (bar) bar.style.width = rows.length ? (studied * 100 / rows.length) + '%' : '0%';
    card.role = 'button';
    card.tabIndex = 0;
    card.onclick = () => topic === '看图记词' ? go('learn', '?photos=1') : topic === '旅行' ? go('course', '?topic=旅行') : go('learn', '?topic=' + encodeURIComponent(topic));
    card.onkeydown = event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); card.click(); }
    };
  });
  textAt(doc, mobile ? 71 : 90, showAllCourses ? '收起课程' : mobile ? '全部 ' + topics.length + ' 门' : 'VIEW ALL ' + topics.length + ' COURSES');
}
function renderLearn(doc, {learn}) {
  if (!learn.word) return;
  const word = learn.word;
  if (byVid(doc, 69).textContent !== word.es) byVid(doc, 66).classList.remove('card-flipped');
  for (const [id, value] of [[60, (learn.index + 1) + ' / ' + learn.total], [69, word.es],
    [71, old('learnMeaningEN').textContent || word.en], [78, word.zh],
    [81, old('learnExample').textContent || word.ex || ''], [82, old('learnExampleZH').textContent]]) textAt(doc, id, value);
  byVid(doc, 62).style.width = ((learn.index + 1) * 100 / learn.total) + '%';
}
function renderQuiz(doc, {learn}) {
  textAt(doc, 15, '学习新词');
  textAt(doc, 20, old('learnCounter').textContent);
  textAt(doc, 30, old('learnQuizWord').textContent);
  textAt(doc, 31, old('learnQuizPrompt').textContent);
  textAt(doc, 24, learn.completed);
  byVid(doc, 28).disabled = Boolean(old('learnQuizWord').querySelector('.cloze-sentence'));
  const options = [...old('learnQuizOptions').querySelectorAll('button')];
  for (const [index, [id, value]] of [[33, 36], [37, 40], [42, 45], [47, 50]].entries()) {
    const option = options[index];
    const card = byVid(doc, id);
    const base = byVid(doc, 33).dataset.base || byVid(doc, 33).className;
    byVid(doc, 33).dataset.base = base;
    card.className = base;
    card.style.outline = option?.classList.contains('correct') ? '2px solid #187449' : option?.classList.contains('wrong') ? '2px solid #ac2637' : '';
    card.querySelectorAll('i').forEach(icon => {icon.hidden = true;});
    card.disabled = option?.disabled ?? true;
    textAt(doc, value, option?.querySelector('span')?.textContent ?? '');
    byVid(doc, value).className = byVid(doc, 36).className;
    const number = card.querySelector('span');
    number.className = byVid(doc, 35).className;
    bind(doc, id, () => option?.click());
  }
  const feedback = old('learnQuizFeedback').textContent;
  textAt(doc, 54, feedback);
  byVid(doc, 54).parentElement.hidden = !feedback;
  textAt(doc, 59, learn.word?.ex || '');
  textAt(doc, 61, learn.word?.zh || '');
  byVid(doc, 63).disabled = old('learnQuizNextBtn').style.display === 'none';
  byVid(doc, 65).disabled = old('learnQuizHintBtn').style.display === 'none';
}
function renderReview(doc, {review, state}) {
  if (reviewWord !== review.word) {
    reviewWord = review.word;
    reviewChoices = engine.quizOptionsFor(review.word);
    reviewAnswer = null;
  }
  textAt(doc, 59, (review.index + 1) + ' / ' + review.total);
  textAt(doc, 64, state.streak + ' DAYS');
  textAt(doc, 71, review.word.es);
  byVid(doc, 61).style.width = (review.index * 100 / review.total) + '%';
  for (const [index, [id, value]] of [[74, 77], [79, 82], [84, 87], [89, 92]].entries()) {
    const option = reviewChoices[index];
    const button = byVid(doc, id);
    const base = byVid(doc, 74).dataset.base || byVid(doc, 74).className;
    byVid(doc, 74).dataset.base = base;
    button.className = base;
    for (const icon of button.querySelectorAll('i')) icon.hidden = true;
    button.style.outline = reviewAnswer && option.es === reviewWord.es ? '3px solid #187449'
      : reviewAnswer === option.es ? '3px solid #ac2637' : '';
    textAt(doc, value, option.zh);
    bind(doc, id, () => { reviewAnswer = option.es; });
  }
}
function bindListening(doc) {
  const lines = [105, 116, 126, 137];
  const play = (index, continuous) => {
    listeningLine = index;
    const generation = ++playback;
    playingDialogue = true;
    const run = line => {
      if (route !== 'listening' || generation !== playback) return;
      listeningLine = line;
      for (const [offset, row] of [101, 112, 122, 133].entries()) {
        byVid(doc, row).style.outline = line === offset ? '2px solid currentColor' : '';
      }
      textAt(doc, 94, byVid(doc, [103, 114, 124, 135][line]).textContent);
      engine.speak(byVid(doc, lines[line]).textContent, () => {
        if (generation !== playback) return;
        if (continuous && line + 1 < lines.length) run(line + 1);
        else playingDialogue = false;
      });
    };
    run(index);
  };
  for (const [index, id] of [110, 121, 131, 142].entries()) bind(doc, id, () => play(index, false), '朗读这一句');
  for (const [id, speed] of [[61, .5], [62, 1], [63, 1.5]]) bind(doc, id, () => {
    engine.updateSpeechRate(speed);
    for (const control of [61, 62, 63]) byVid(doc, control).setAttribute('aria-pressed', String(id === control));
  });
  bind(doc, 44, () => go('dashboard'), '返回学习总览');
  bind(doc, 65, () => play(Math.max(0, listeningLine - 1), false), '上一句');
  bind(doc, 67, () => play(Math.min(lines.length - 1, listeningLine + 1), false), '下一句');
  bind(doc, 70, () => {
    if (playingDialogue) {
      playingDialogue = false;
      playback++;
      engine.stopPracticeAudio();
    } else play(listeningLine, true);
  }, '播放或暂停对话');
  bind(doc, 146, () => go('dashboard'));
  bind(doc, 147, () => navigator.clipboard.writeText(lines.map(id => byVid(doc, id).textContent).join('\n')).then(() => label(byVid(doc, 147), '已复制对话')).catch(() => {}));
  bind(doc, 149, () => go('listening', '?full=1'), '完成对话，进入听音测验');
}
function renderSpeak(doc, {speaking, state}) {
  const word = speaking.word;
  if (!word) return;
  textAt(doc, 45, '口语练习：' + word.cat);
  textAt(doc, 49, 'Step ' + (speaking.index + 1) + ' / ' + speaking.total);
  textAt(doc, 54, word.es);
  textAt(doc, 55, word.zh);
  textAt(doc, 69, speaking.recording ? '正在聆听中…' : old('speakInstructions').textContent);
  byVid(doc, 67).setAttribute('aria-pressed', String(speaking.recording));
  const result = old('speechResult');
  const feedback = old('speechFeedback');
  textAt(doc, 74, state.speakHistory.total ? Math.round(100 * state.speakHistory.correct / state.speakHistory.total) : '—');
  textAt(doc, 76, feedback?.textContent || '');
  textAt(doc, 78, '跟读反馈');
  textAt(doc, 84, result?.textContent || '等待跟读');
  textAt(doc, 85, '');
  textAt(doc, 92, '目标发音');
  textAt(doc, 93, word.es);
  for (const id of [81, 89, 86, 94]) byVid(doc, id).hidden = true;
}
function renderWordBank(doc, {vocabulary, state, counts}) {
  const search = engine.normalizeWordSearch(byVid(doc, 69).value);
  const status = word => state.words[word.es]?.status || 'new';
  const filtered = vocabulary.filter(word => (wordFilter === 'all' || wordFilter === status(word))
    && (!search || engine.normalizeWordSearch([word.es, word.zh, word.en].join(' ')).includes(search)))
    .sort((a, b) => a.es.localeCompare(b.es, 'es'));
  const pages = Math.max(1, Math.ceil(filtered.length / 10));
  wordPage = Math.max(0, Math.min(pages - 1, wordPage));
  const root = byVid(doc, 84);
  if (!choices.has(doc)) choices.set(doc, root.firstElementChild.cloneNode(true));
  root.replaceChildren();
  for (const word of filtered.slice(wordPage * 10, wordPage * 10 + 10)) {
    const row = choices.get(doc).cloneNode(true);
    const cells = row.children;
    cells[0].querySelector('span').textContent = word.es;
    const speaker = cells[0].querySelector('button');
    speaker.setAttribute('aria-label', '发音：' + word.es);
    speaker.onclick = () => engine.speak(word.es);
    cells[1].querySelector('span').textContent = word.cat;
    cells[2].querySelector('span').textContent = word.zh;
    const level = {new: 0, learning: 1, review: 3, mastered: 5}[status(word)] ?? 0;
    [...cells[3].children].forEach((dot, index) => {
      dot.style.background = index < level ? '#1f2a44' : '#1f2a4433';
    });
    cells[3].setAttribute('aria-label', status(word));
    root.append(row);
  }
  if (!filtered.length) root.textContent = '没有匹配的词条';
  textAt(doc, 65, filtered.length);
  textAt(doc, 66, '已学 ' + (vocabulary.length - counts.new) + ' 词');
  textAt(doc, 161, 'Page ' + (wordPage + 1) + ' of ' + pages);
  for (const [id, key] of [[72, 'all'], [73, 'new'], [74, 'mastered']]) {
    const element = byVid(doc, id);
    element.setAttribute('aria-pressed', String(key === wordFilter));
    element.style.background = key === wordFilter ? '#1f2a44' : 'transparent';
    element.style.color = key === wordFilter ? '#fbf5ea' : '#1f2a44';
  }
  byVid(doc, 163).disabled = wordPage === 0;
  byVid(doc, 165).disabled = wordPage === pages - 1;
}
function bindGrammar(doc) {
  const trigger = byVid(doc, 63);
  trigger.style.cursor = 'pointer';
  bind(doc, 63, () => go('grammar', '?full=1'), '查看全部语法课程');
  bind(doc, 53, () => go('dashboard'), '返回学习总览');
  bind(doc, 149, () => gradeGrammar(doc, false));
  bind(doc, 151, () => gradeGrammar(doc, true));
  bind(doc, 154, () => go('grammar', '?full=1'));
}
function gradeGrammar(doc, correct) {
  const id = correct ? 151 : 149;
  byVid(doc, id).setAttribute('aria-pressed', 'true');
  byVid(doc, id).style.outline = '3px solid ' + (correct ? '#187449' : '#ac2637');
  textAt(doc, 147, correct ? '正确：¿Cómo estás tú hoy?' : '再试一次：这里问的是今天的状态。');
}
function renderGrammar(doc, {state}) { textAt(doc, 59, state.streak + ' DAYS'); }
function renderCourse(doc, {state, vocabulary}) {
  const travel = vocabulary.filter(word => word.cat === '旅行');
  const learned = travel.filter(word => state.words[word.es]?.status !== 'new' && state.words[word.es]).length;
  textAt(doc, 103, learned + ' / ' + travel.length + ' 词已学');
  textAt(doc, 85, learned + ' 词已学');
  bind(doc, 105, startCourse, '继续学习');
}
function renderSettings(doc, {state, topics, vocabulary}) {
  textAt(doc, 52, state.streak + ' DAYS');
  textAt(doc, 110, state.streak + ' 天');
  textAt(doc, 161, '当前连胜');
  textAt(doc, 162, state.streak + ' DAYS');
  const finished = topics.filter(topic => vocabulary.filter(word => word.cat === topic).every(word => state.words[word.es]?.status === 'mastered'));
  textAt(doc, 165, finished.length + ' / ' + topics.length);
  for (const [id, goal] of [[89, 15], [92, 25], [95, 50]]) {
    const button = byVid(doc, id);
    const active = state.dailyGoal === goal;
    button.setAttribute('aria-pressed', String(active));
    button.style.background = active ? 'black' : 'white';
    button.style.color = active ? 'white' : 'black';
    button.firstElementChild.style.color = 'inherit';
  }
  byVid(doc, 112).querySelectorAll(':scope > div').forEach((day, index, all) => {
    day.style.background = index >= all.length - state.streak ? '#ff4d4d' : '#f2f2f2';
  });
}
function completionSummary() {
  const {learn, review, state} = engine.spanishData();
  return '¡Hola! 西班牙语学习助手 · 新词 ' + learn.completed + ' · 复习 ' + Math.min(review.index, review.total) + ' · 连续 ' + state.streak + ' 天';
}
function renderComplete(doc, {learn, review, state}) {
  const isReview = route === 'review';
  textAt(doc, 25, isReview && !review.total ? '复习已清空' : '¡Muy bien!');
  textAt(doc, 26, isReview ? old('reviewCompleteTitle').textContent + ' · 下次：' + old('nextReviewTime').textContent
    : old('learnCompleteSummary').textContent || old('learnCompleteTitle').textContent);
  for (const [id, value] of [[31, learn.completed + ' 词'], [35, Math.min(review.index, review.total) + ' 词'], [39, '—'], [46, state.streak], [50, '连续学习 ' + state.streak + ' 天']]) textAt(doc, id, value);
  label(byVid(doc, 52), isReview ? '复习今天学过的词' : '再来一轮');
}
const oldFrame = mediaFrame('学习引擎');
oldFrame.src = 'learning-engine.html';
oldFrame.addEventListener('load', () => {
  engine = oldFrame.contentWindow;
  if (typeof engine.spanishData !== 'function') return;
  const doc = engine.document;
  const back = doc.createElement('a');
  back.href = '#dashboard';
  back.textContent = '返回学习总览';
  back.style.cssText = 'position:fixed;right:12px;bottom:66px;z-index:180;background:white;color:black;padding:8px;border:1px solid';
  back.onclick = event => {event.preventDefault(); go('dashboard');};
  doc.body.append(back);
  doc.addEventListener('click', event => {
    const control = event.target.closest('[data-section]');
    if (frame !== 'engine' || !control || control.dataset.section === route) return;
    event.stopImmediatePropagation();
    go(control.dataset.section);
  }, true);
  new MutationObserver(requestPaint).observe(doc.body, {
    childList: true, subtree: true, attributes: true, characterData: true,
  });
  openRoute();
});
setupView('dashboard', document);
screens.set('dashboard', document);
fetch('variant/mobile.html').then(response => response.text()).then(html => {
  const mobileDoc = new DOMParser().parseFromString(html, 'text/html');
  mobileNavigation ||= byVid(mobileDoc, 94);
  requestPaint();
}).catch(() => {});
window.addEventListener('hashchange', openRoute);
compact.addEventListener('change', requestPaint);
