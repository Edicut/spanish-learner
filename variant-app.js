'use strict';

const titles = {
  dashboard: '学习总览', learn: '学习新词', review: '间隔复习', listening: '听力练习',
  speaking: '口语练习', sentences: '句子练习', grammar: '语法课堂', wordbank: '词库', settings: '设置',
};

const originalViews = new Set(['review', 'listening', 'grammar', 'wordbank', 'settings', 'complete']);
const screens = new Map([['dashboard', document]]);
const frames = new Map();
const sourceAdapters = new WeakMap();
const compact = matchMedia('(max-width: 900px)');
let engine;
let current = '';
let activeView;
let topicsExpanded = false;
let paintQueued = false;
let completedFrom = '';
let localReviewCompleted = 0;

const byVid = (doc, id) => doc.querySelector('[vid="' + id + '"]');
const old = id => engine.document.getElementById(id);
function put(node, value) {
  if (node && node.textContent !== String(value)) node.textContent = value;
}
const textAt = (doc, id, value) => put(byVid(doc, id), value);
function node(doc, tag, text, className) {
  const element = doc.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}
function control(doc, text, action) {
  const button = node(doc, 'button', text, 'site-control');
  button.type = 'button';
  button.onclick = () => { action(); queuePaint(); };
  return button;
}
function bind(target, handler, name) {
  if (!target) return;
  if (name) target.setAttribute('aria-label', name);
  if (!['A', 'BUTTON', 'INPUT', 'SUMMARY'].includes(target.tagName)) {
    target.tabIndex = 0;
    target.setAttribute('role', 'button');
    target.onkeydown = event => {
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        target.click();
      }
    };
  }
  target.onclick = event => {
    event.preventDefault();
    event.stopPropagation();
    handler();
    queuePaint();
  };
}
function go(page, parameters = '') {
  const url = '#' + page + parameters;
  if (location.hash !== url) location.hash = url;
  else openRoute();
}
function makeFrame(title, markup, parent = document.body) {
  const frame = document.createElement('iframe');
  frame.title = title;
  frame.allow = 'microphone; autoplay';
  frame.hidden = true;
  frame.className = 'site-frame';
  frame.src = markup;
  parent.append(frame);
  return frame;
}
function openRoute() {
  if (!engine) return;
  const [fragment, search] = location.hash.slice(1).split('?');
  const next = Object.hasOwn(titles, fragment) ? fragment : 'dashboard';
  const params = new URLSearchParams(search);
  const changed = next !== current;
  current = next;
  document.title = titles[current] + ' · ¡Hola! 西班牙语学习助手';
  if (changed) {
    for (const doc of screens.values()) doc.querySelector('.site-mobile-menu[open]')?.close();
    engine.stopPracticeAudio();
    if (current === 'review') localReviewCompleted = 0;
  }
  if (current === 'learn' && params.has('topic')) {
    engine.startLessonCategory(params.get('topic'));
    if (engine.spanishData().section === 'review') return go('review', '?resume=1');
  } else if (current === 'learn' && params.has('photos')) {
    engine.startPhotoCourse();
    if (engine.spanishData().section === 'review') return go('review', '?resume=1');
  } else if (!params.has('resume')) {
    engine.switchSection(current, {fromHistory: true, extra: current === 'learn' && params.has('extra')});
  }
  if (current === 'review' && params.has('today')) engine.practiceTodayReview();
  if (changed && current === 'grammar') sourceAdapters.get(screens.get('grammar'))?.resume();
  queuePaint();
}
function queuePaint() {
  if (paintQueued) return;
  paintQueued = true;
  requestAnimationFrame(() => {
    paintQueued = false;
    if (engine && current) paint();
  });
}
function paint() {
  const data = engine.spanishData();
  const finished = (current === 'learn' && data.learn.phase === 'complete') || (current === 'review' && !data.review.word);
  const view = finished ? 'complete' : current;
  const target = view === 'dashboard' || originalViews.has(view) ? view : 'engine';
  if (finished) completedFrom = current;
  const sharedNav = target !== 'complete' && target !== 'review';
  if (target !== activeView) {
    activeView = target;
    for (const frame of frames.values()) frame.hidden = true;
    engineFrame.hidden = target !== 'engine';
    document.getElementById('main-view').inert = !sharedNav;
    document.querySelector('#main-view > main').hidden = sharedNav && target !== 'dashboard';
    document.querySelector('.site-mobile-nav').hidden = !sharedNav;
    if (originalViews.has(target) && !frames.has(target)) {
      const frame = makeFrame(titles[current], 'variant/' + target + '.html', sharedNav ? document.getElementById('main-view') : document.body);
      frames.set(target, frame);
      frame.addEventListener('load', () => {
        const doc = frame.contentDocument;
        screens.set(target, doc);
        setup(target, doc);
        queuePaint();
      });
    }
  }
  if (sharedNav) {
    for (const link of document.querySelectorAll('#sidebar a')) {
      const selected = link.hash === '#' + current;
      link.classList.toggle('bg-black', selected);
      link.classList.toggle('text-white', selected);
      link.classList.toggle('text-black', !selected);
      if (selected) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  }
  const doc = screens.get(target);
  if (!doc) return;
  sourceAdapters.get(doc)?.render(data);
  doc.documentElement.dataset.learningReady = '';
  if (frames.has(target)) frames.get(target).hidden = false;
}
function setup(view, doc) {
  const layout = view === 'complete' ? doc.body : doc.querySelector('#main-view, [vid="9"]');
  if (layout) layout.dataset.siteLayout = view;
  for (const link of doc.querySelectorAll('a[href="#"]')) {
    const text = link.textContent.trim().replace(/\s+/g, ' ');
    const match = Object.entries(titles).find(([, title]) => text === title || text.startsWith(title + ' '));
    if (match) {
      if (view === 'dashboard') link.classList.add('hover:bg-black', 'hover:text-white');
      link.href = '#' + match[0];
      bind(link, () => go(match[0]));
    }
  }
  const menu = node(doc, 'nav', '', 'site-mobile-nav');
  if (view !== 'dashboard' && doc.getElementById('sidebar')) {
    doc.getElementById('sidebar').hidden = true;
    menu.hidden = true;
  }
  menu.setAttribute('aria-label', '移动端导航');
  for (const name of ['dashboard', 'learn', 'review', 'wordbank']) {
    menu.append(control(doc, titles[name], () => go(name)));
  }
  const more = node(doc, 'dialog', '', 'site-mobile-menu');
  for (const name of ['listening', 'speaking', 'sentences', 'grammar', 'settings']) {
    more.append(control(doc, titles[name], () => {more.close(); go(name);}));
  }
  more.append(control(doc, '关闭', () => more.close()));
  menu.append(control(doc, '更多', () => more.showModal()));
  doc.body.append(menu, more);
  const adapters = {dashboard, review, listening, grammar, wordbank, settings, complete};
  sourceAdapters.set(doc, adapters[view](doc));
}

function dashboard(doc) {
  const list = byVid(doc, 91);
  const sample = list.firstElementChild.cloneNode(true);
  const courseList = ['问候', '食物', '家庭'];
  let displayedTopics = '';
  for (const [id, route] of Object.entries({65:'review',67:'learn',75:'listening',81:'speaking',136:'review'})) {
    bind(byVid(doc, id), () => go(route), titles[route]);
  }
  bind(byVid(doc, 90), () => {topicsExpanded = !topicsExpanded;});
  bind(byVid(doc, 138), () => go('learn', '?topic=' + encodeURIComponent('旅行')), '学习旅行词汇');
  return {render({state, counts, due, topics, vocabulary}) {
    const remaining = Math.min(counts.new, Math.max(0, state.dailyGoal - state.todayLearned));
    const recent = Object.values(state.words).filter(word => word.lastStudied >= Date.now() - 7 * 864e5).length;
    const values = {54:old('dDateDisplay').textContent,57:state.streak + ' DAYS',61:old('heroGreeting').textContent,
      63:remaining,116:state.todayLearned,117:'/ ' + state.dailyGoal,125:counts.mastered,126:'',130:recent,131:'',135:due};
    for (const [id, value] of Object.entries(values)) textAt(doc, id, value);
    byVid(doc, 120).style.width = Math.min(100, state.todayLearned * 100 / state.dailyGoal) + '%';
    const active = topicsExpanded ? [...courseList, ...topics.filter(topic => !courseList.includes(topic)), '看图记词'] : courseList;
    if (active.join(',') !== displayedTopics) {
      displayedTopics = active.join(',');
      while (list.children.length < active.length) {
        const card = sample.cloneNode(true);
        for (const element of [card, ...card.querySelectorAll('[vid]')]) element.removeAttribute('vid');
        list.append(card);
      }
      while (list.children.length > active.length) list.lastElementChild.remove();
      active.forEach((topic, index) => bind(list.children[index], () => (
        topic === '看图记词' ? go('learn', '?photos=1') : go('learn', '?topic=' + encodeURIComponent(topic))
      )));
    }
    active.forEach((topic, index) => {
      const card = list.children[index];
      const [title, progress] = card.querySelectorAll('span');
      const rows = vocabulary.filter(word => word.cat === topic);
      const studied = rows.filter(word => state.words[word.es]?.status && state.words[word.es].status !== 'new').length;
      put(title, topic);
      put(progress, topic === '看图记词' ? vocabulary.filter(engine.wordPhoto).length + ' 词' : studied + '/' + rows.length);
      const bar = card.querySelector('[class*="h-full"]');
      if (bar) bar.style.width = rows.length ? (studied * 100 / rows.length) + '%' : '0%';
    });
    textAt(doc, 90, topicsExpanded ? '收起课程' : 'VIEW ALL ' + topics.length + ' COURSES');
    const count = byVid(doc, 21)?.querySelector('span:last-child');
    if (count && /^\d+$/.test(count.textContent.trim())) put(count, remaining);
  }};
}
function review(doc) {
  const reveal = byVid(doc, 57);
  const translation = byVid(doc, 60);
  const showMeaning = () => {
    if (old('reviewFlipBtn').getAttribute('aria-expanded') === 'false') engine.flipCard('review');
  };
  bind(byVid(doc, 12), () => go('dashboard'));
  bind(byVid(doc, 53), () => engine.speakWord(), '播放复习单词');
  bind(reveal, showMeaning);
  for (const [index, id] of [64, 69, 74].entries()) {
    bind(byVid(doc, id), () => {showMeaning(); engine.rateReview(index + 1); localReviewCompleted++;});
  }
  doc.addEventListener('keydown', event => {
    if (event.target.closest('button, a, input, select') || event.repeat) return;
    if (event.code === 'Space') {event.preventDefault(); showMeaning();}
    if (/^[1-4]$/.test(event.key)) {showMeaning(); engine.rateReview(Number(event.key)); localReviewCompleted++;}
    queuePaint();
  });
  return {render({review}) {
    if (!review.word) return;
    const word = review.word;
    const open = old('reviewFlipBtn').getAttribute('aria-expanded') === 'true';
    translation.classList.toggle('hidden', !open);
    reveal.classList.toggle('hidden', open);
    reveal.setAttribute('aria-expanded', String(open));
    for (const [id, value] of [[43, (review.index + 1) + ' / ' + review.total], [47, word.es[0].toUpperCase()],
      [50, word.cat], [51, word.es], [55, old('reviewPhonetic').textContent], [61, word.zh],
      [62, word.ex || ''], [68, '本轮重来'], [73, '10 分钟后'], [78, old('rLabel3').textContent.replace(/ \(3\)$/, '')]]) textAt(doc, id, value);
    for (let index = 0; index < 25; index++) {
      const segment = byVid(doc, 16 + index);
      if (segment) segment.style.background = index < Math.floor(25 * (review.index + 1) / review.total) ? '#ff4d4d' : '#e9e9e9';
    }
  }};
}
function listening(doc) {
  const source = [109,114,119,124];
  const meanings = ['你好！早上好，你今天怎么样？', '我很好，谢谢。天气真好。', '你想去马约尔广场喝杯咖啡吗？', '当然！我很喜欢马德里的那一带。'];
  let line = 0;
  let playback = 0;
  let playing = false;
  let loop = false;
  function stop() {
    playback++;
    playing = false;
    engine.stopPracticeAudio();
    byVid(doc, 85).setAttribute('aria-pressed', 'false');
  }
  function play(index, continuous) {
    const request = ++playback;
    playing = true;
    byVid(doc, 85).setAttribute('aria-pressed', 'true');
    const say = position => {
      if (request !== playback || current !== 'listening') return;
      line = position;
      textAt(doc, 93, (line + 1) + ' / ' + source.length);
      engine.speak(byVid(doc, source[line]).textContent, () => {
        if (request !== playback || current !== 'listening') return;
        if (loop) say(line);
        else if (continuous && line + 1 < source.length) say(line + 1);
        else stop();
      });
    };
    say(index);
  }
  bind(byVid(doc, 53), () => go('dashboard'), '返回学习总览');
  bind(byVid(doc, 85), () => playing ? stop() : play(line, true), '播放或暂停听力');
  for (const [index, speed] of [.5,1,1.5].entries()) {
    bind(byVid(doc, 89 + index), () => {
      engine.updateSpeechRate(speed);
      for (let id = 89; id <= 91; id++) byVid(doc, id).setAttribute('aria-pressed', String(id === 89 + index));
    });
  }
  bind(byVid(doc, 95), () => {loop = !loop; byVid(doc, 95).setAttribute('aria-pressed', String(loop));}, '循环播放当前句');
  bind(byVid(doc, 97), () => play(Math.max(0, line - 1), false), '播放上一句');
  bind(byVid(doc, 99), () => play(Math.min(source.length - 1, line + 1), false), '播放下一句');
  const translations = [112,117,122,127].map((id, index) => {
    const button = byVid(doc, id);
    const caption = node(doc, 'p', meanings[index], 'site-translation');
    caption.hidden = true;
    button.parentElement.after(caption);
    bind(button, () => {caption.hidden = !caption.hidden;});
    bind(byVid(doc, source[index]), () => play(index, false), '播放此句');
    return caption;
  });
  bind(byVid(doc, 105), () => {for (const caption of translations) caption.hidden = true;});
  bind(byVid(doc, 106), () => {for (const caption of translations) caption.hidden = false;});
  textAt(doc, 93, '0 / ' + source.length);
  const host = node(doc, 'section', '', 'site-addition');
  byVid(doc, 107).append(host);
  const start = control(doc, '开始听音测验', () => {
    stop();
    engine.startListening();
    quiz.hidden = false;
  });
  const quiz = node(doc, 'div');
  quiz.hidden = true;
  const score = node(doc, 'p');
  const options = node(doc, 'div', '', 'site-actions');
  const feedback = node(doc, 'p');
  feedback.setAttribute('role', 'status');
  const next = control(doc, '下一题', () => old('listenNextBtn').click());
  quiz.append(control(doc, '播放题目', () => old('listenPlayBtn').click()), score, options, feedback, next);
  host.append(start, quiz);
  let optionKey = '';
  return {render() {
    if (quiz.hidden) return;
    const ended = old('listenComplete').style.display !== 'none';
    put(score, ended ? '本轮正确率 ' + old('listenFinalScore').textContent : old('listenScore').textContent);
    const available = ended ? [] : [...old('listenOptions').querySelectorAll('button')];
    const key = available.map(button => button.textContent + button.className + button.disabled).join('|');
    if (key !== optionKey) {
      optionKey = key;
      options.replaceChildren(...available.map(button => {
        const option = control(doc, button.textContent, () => button.click());
        option.disabled = button.disabled;
        option.dataset.result = button.classList.contains('correct') ? 'correct' : button.classList.contains('wrong') ? 'wrong' : '';
        return option;
      }));
    }
    put(feedback, ended ? '本轮完成' : old('listenFeedback').textContent);
    next.hidden = ended || old('listenNextBtn').style.display === 'none';
  }};
}
function wordbank(doc) {
  const root = byVid(doc, 96);
  const template = root.firstElementChild.cloneNode(true);
  const input = byVid(doc, 49);
  const prev = byVid(doc, 196);
  const next = byVid(doc, 197);
  let page = 0;
  let letter = '';
  let status = '';
  let previousKey = '';
  input.oninput = () => {page = 0; queuePaint();};
  for (let id = 54; id <= 79; id++) {
    bind(byVid(doc, id), () => {
      const value = byVid(doc, id).textContent.trim();
      letter = letter === value ? '' : value;
      page = 0;
    });
  }
  for (const [id, filter] of [[85,''],[86,'mastered'],[87,'learning']]) {
    bind(byVid(doc, id), () => {status = status === filter ? '' : filter; page = 0;});
  }
  bind(prev, () => page--);
  bind(next, () => page++);
  return {render({vocabulary, state, counts}) {
    const search = engine.normalizeWordSearch(input.value);
    const currentStatus = word => state.words[word.es]?.status || 'new';
    const words = vocabulary.filter(word => (!search || engine.normalizeWordSearch([word.es,word.zh,word.en,word.cat].join(' ')).includes(search))
      && (!letter || engine.normalizeWordSearch(word.es).startsWith(letter.toLowerCase()))
      && (!status || (status === 'learning' ? ['learning','review'].includes(currentStatus(word)) : currentStatus(word) === status)))
      .sort((a,b) => a.es.localeCompare(b.es, 'es'));
    const pages = Math.max(1, Math.ceil(words.length / 25));
    page = Math.max(0, Math.min(pages - 1, page));
    const visible = words.slice(page * 25, page * 25 + 25);
    const key = visible.map(word => word.es + ':' + currentStatus(word)).join('|') + '/' + page + '/' + words.length;
    if (key !== previousKey) {
      previousKey = key;
      root.replaceChildren(...visible.map(word => {
        const row = template.cloneNode(true);
        const [name, category, definition, progress, context] = row.cells;
        put(name.querySelector('span'), word.es);
        bind(name.querySelector('button'), () => engine.speak(word.es), '播放：' + word.es);
        put(category.querySelector('span'), word.cat);
        put(definition, word.zh);
        put(progress.querySelector('span'), {new:'NEW',learning:'LEARNING',review:'REVIEW',mastered:'MASTERED'}[currentStatus(word)]);
        const bar = progress.querySelector('[class*="h-full"]');
        if (bar) bar.style.width = ({new:0,learning:25,review:60,mastered:100}[currentStatus(word)] ?? 0) + '%';
        const sentence = context.querySelector('p');
        sentence.classList.remove('opacity-0');
        put(sentence, word.ex || '');
        for (const item of row.querySelectorAll('[vid]')) item.removeAttribute('vid');
        row.removeAttribute('vid');
        return row;
      }));
      if (!visible.length) {
        const row = root.insertRow();
        const cell = row.insertCell();
        cell.colSpan = 5;
        put(cell, '没有匹配的词条');
      }
    }
    textAt(doc, 85, 'TOTAL: ' + vocabulary.length.toLocaleString());
    textAt(doc, 86, 'MASTERED: ' + counts.mastered);
    textAt(doc, 87, 'LEARNING: ' + (vocabulary.length - counts.mastered - counts.new));
    textAt(doc, 194, words.length ? 'Showing ' + (page * 25 + 1) + '–' + Math.min(words.length, (page + 1) * 25) + ' of ' + words.length : '0 items');
    for (let id = 54; id <= 79; id++) {
      const button = byVid(doc, id);
      button.setAttribute('aria-pressed', String(button.textContent.trim() === letter));
    }
    prev.disabled = page === 0;
    next.disabled = page >= pages - 1;
  }};
}
function grammar(doc) {
  const lessons = engine.spanishData().grammar.lessons;
  const catalogue = node(doc, 'label', '课程 ', 'site-catalogue');
  const select = node(doc, 'select');
  select.setAttribute('aria-label', '语法课程');
  const originalName = 'ser-estar';
  const originalOption = node(doc, 'option', 'Ser vs. Estar');
  originalOption.value = originalName;
  select.append(originalOption);
  lessons.forEach((lesson, index) => {
    if (/ser\s*(?:vs\.?|与|和|和\s*)\s*estar/i.test(lesson.title)) return;
    const option = node(doc, 'option', lesson.title);
    option.value = index;
    select.append(option);
  });
  catalogue.append(select);
  byVid(doc, 51).append(catalogue);
  const article = byVid(doc, 58);
  const extra = node(doc, 'article', '', 'site-grammar-lesson');
  const heading = node(doc, 'h3');
  const content = node(doc, 'div');
  const question = node(doc, 'h4');
  const answers = node(doc, 'div', '', 'site-actions');
  const result = node(doc, 'p');
  result.setAttribute('role', 'status');
  extra.append(heading, content, question, answers, result);
  article.after(extra);
  const footer = byVid(doc, 139);
  let shown = '';
  let generatedAnswers = '';
  const feedback = node(doc, 'p', '', 'site-translation');
  feedback.setAttribute('role', 'status');
  byVid(doc, 124).append(feedback);
  for (const [id, correct] of [[132,true],[133,false],[137,true],[138,false]]) {
    bind(byVid(doc, id), () => {
      const parent = byVid(doc, id).parentNode;
      for (const button of parent.querySelectorAll('button')) button.removeAttribute('data-result');
      byVid(doc, id).dataset.result = correct ? 'correct' : 'wrong';
      put(feedback, correct ? '答对了！' : '再想一下，这是在描述性质还是状态？');
    });
  }
  bind(byVid(doc, 140), () => {
    if (select.selectedIndex + 1 < select.options.length) {
      select.selectedIndex++;
      select.onchange();
    } else go('dashboard');
  });
  select.onchange = () => {
    if (select.value !== originalName) engine.selectGrammar(Number(select.value));
    queuePaint();
  };
  return {resume() {
    if (select.value !== originalName) engine.selectGrammar(Number(select.value));
  }, render({grammar}) {
    const native = select.value === originalName;
    article.hidden = !native;
    extra.hidden = native;
    footer.hidden = false;
    if (native) return;
    const lesson = grammar.lessons[grammar.index];
    if (!lesson) return;
    if (shown !== select.value) {
      shown = select.value;
      put(heading, lesson.title);
      content.replaceChildren(...[...old('grammarContent').children].map(element => extra.ownerDocument.importNode(element, true)));
      const current = old('grammarContent');
      for (const [index, button] of [...content.querySelectorAll('button')].entries()) {
        button.removeAttribute('onclick');
        button.onclick = () => current.querySelectorAll('button')[index]?.click();
      }
      put(question, lesson.quiz.q);
    }
    const key = select.value + ':' + String(grammar.answer);
    if (generatedAnswers !== key) {
      generatedAnswers = key;
      answers.replaceChildren(...lesson.quiz.opts.map((option, index) => {
        const button = control(doc, option, () => engine.checkGrammarQuiz(index));
        if (grammar.answer !== undefined) button.dataset.result = index === lesson.quiz.ans ? 'correct' : index === grammar.answer ? 'wrong' : '';
        return button;
      }));
    }
    put(result, old('grammarQuizFb').textContent);
  }};
}
function settings(doc) {
  const rows = byVid(doc, 58);
  const fields = [
    {row:60,title:62,subtitle:63,label:64,source:'settingSpeechRate',name:'朗读语速',en:'READING SPEED',event:'input'},
    {row:68,title:70,subtitle:71,label:72,source:'settingTtsEngine',name:'发音引擎',en:'VOICE ENGINE',event:'change'},
    {row:76,title:78,subtitle:79,label:80,source:'settingListenCount',name:'每轮听力题数',en:'LISTENING QUESTIONS',event:'change'},
  ];
  for (const field of fields) {
    textAt(doc, field.title, field.name);
    textAt(doc, field.subtitle, field.en);
    const original = old(field.source);
    const input = doc.importNode(original, true);
    input.removeAttribute('oninput');
    input.removeAttribute('onchange');
    input.setAttribute('aria-label', field.name);
    input.classList.add('site-setting-control');
    const wrapper = byVid(doc, field.label);
    wrapper.className = 'site-setting-field';
    wrapper.replaceChildren(input);
    field.input = input;
    if (field.event === 'input') {
      field.output = node(doc, 'output', '', 'site-setting-output');
      wrapper.append(field.output);
    }
    input.addEventListener(field.event, () => {
      original.value = input.value;
      original.dispatchEvent(new engine.Event(field.event, {bubbles:true}));
      queuePaint();
    });
  }
  const goalButtons = [[89,15],[92,25],[95,50]];
  for (const [id, goal] of goalButtons) bind(byVid(doc, id), () => engine.updateDailyGoal(goal));
  bind(byVid(doc, 103), () => engine.resetProgress());
  const tools = node(doc, 'details', '', 'site-addition');
  tools.append(node(doc, 'summary', '备份与同步'));
  const backup = node(doc, 'div', '', 'site-actions');
  const file = node(doc, 'input');
  file.type = 'file';
  file.accept = '.json,application/json';
  file.hidden = true;
  file.onchange = async () => {await engine.importData({target:file}); queuePaint();};
  const recovery = control(doc, '下载原存档', () => engine.exportRecovery());
  backup.append(control(doc, '导出备份', () => engine.exportData()), control(doc, '导入备份', () => file.click()), recovery, file);
  tools.append(backup);
  const cloud = node(doc, 'fieldset', '', 'site-sync');
  const status = node(doc, 'p');
  status.setAttribute('role', 'status');
  cloud.append(node(doc, 'legend', 'GitHub 云同步'), status);
  const syncInputs = [['syncToken','GitHub 令牌','password'],['syncGistId','Gist ID','text'],['syncAuto','学习后自动上传','checkbox']].map(([id, label, type]) => {
    const wrap = node(doc, 'label', label);
    const input = node(doc, 'input');
    input.type = type;
    input.autocomplete = 'off';
    input.spellcheck = false;
    wrap.append(input);
    cloud.append(wrap);
    input.oninput = () => {
      if (type === 'checkbox') old(id).checked = input.checked;
      else old(id).value = input.value;
      engine.saveSyncConfig();
      queuePaint();
    };
    return {id,input,type};
  });
  const buttons = node(doc, 'div', '', 'site-actions');
  buttons.append(control(doc, '上传进度', () => engine.syncUpload(true)), control(doc, '下载进度', () => engine.syncDownload()), control(doc, '复制 ID', () => engine.copyGistId()));
  cloud.append(buttons);
  tools.append(cloud);
  rows.after(tools);
  bind(byVid(doc, 156), () => {tools.open = true; tools.scrollIntoView({block:'start'});}, '打开备份与同步');
  bind(byVid(doc, 166), () => {tools.open = true; tools.scrollIntoView({block:'start'});}, '打开备份与同步');
  textAt(doc, 168, '备份与同步');
  textAt(doc, 169, '学习进度');
  return {render({state,topics,vocabulary}) {
    for (const field of fields) {
      if (doc.activeElement !== field.input) field.input.value = old(field.source).value;
      if (field.output) put(field.output, state.speechRate + '×');
    }
    for (const [id, goal] of goalButtons) {
      const item = byVid(doc, id);
      const active = state.dailyGoal === goal;
      item.setAttribute('aria-pressed', String(active));
      item.style.background = active ? 'black' : 'white';
      item.style.color = active ? 'white' : 'black';
      item.style.borderColor = active ? '#ff4d4d' : 'black';
      item.firstElementChild.style.color = 'inherit';
    }
    textAt(doc, 52, state.streak + ' DAYS');
    textAt(doc, 110, state.streak + ' 天');
    textAt(doc, 161, '当前连胜');
    textAt(doc, 162, state.streak + ' DAYS');
    const finished = topics.filter(topic => vocabulary.filter(word => word.cat === topic).every(word => state.words[word.es]?.status === 'mastered'));
    textAt(doc, 165, finished.length + ' / ' + topics.length);
    const days = [...byVid(doc, 112).children];
    days.forEach((day,index) => {day.style.background = index >= days.length - state.streak ? '#ff4d4d' : '#f2f2f2';});
    recovery.hidden = old('recoverBackup').hidden;
    put(status, old('syncStatusText').textContent);
    const toast = engine.document.querySelector('.toast.show')?.textContent;
    if (toast) put(status, toast);
    for (const {id,input,type} of syncInputs) {
      if (doc.activeElement === input) continue;
      if (type === 'checkbox') input.checked = old(id).checked;
      else input.value = old(id).value;
    }
    cloud.disabled = old('syncFields').disabled;
  }};
}
function complete(doc) {
  const button = byVid(doc, 49);
  const second = control(doc, '返回学习总览', () => go('dashboard'));
  byVid(doc, 48).append(second);
  bind(button, () => {
    if (completedFrom === 'review') go('review','?today=1');
    else go('learn','?extra=1');
  });
  return {render({state,learn,review}) {
    const reviewing = completedFrom === 'review';
    const empty = reviewing && !review.total;
    textAt(doc, 31, state.streak + '-DAY STREAK');
    textAt(doc, 32, empty ? '没有到期词' : '¡Meta cumplida!');
    textAt(doc, 36, learn.completed);
    textAt(doc, 41, localReviewCompleted);
    textAt(doc, 45, Math.min(100, Math.round(state.todayLearned * 100 / state.dailyGoal)));
    textAt(doc, 50, reviewing ? '复习今日所学' : '再学一组');
  }};
}

const engineFrame = makeFrame('学习练习', 'learning-engine.html', document.getElementById('main-view'));
engineFrame.onload = () => {
  engine = engineFrame.contentWindow;
  if (typeof engine.spanishData !== 'function') return;
  const doc = engine.document;
  doc.addEventListener('click', event => {
    if (activeView !== 'engine') return;
    const target = event.target.closest('[data-section], .brand');
    if (!target) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    go(target.dataset.section || 'dashboard');
  }, true);
  new MutationObserver(queuePaint).observe(doc.body, {subtree:true, childList:true, attributes:true, characterData:true});
  openRoute();
};
setup('dashboard', document);
window.addEventListener('hashchange', openRoute);
compact.addEventListener('change', queuePaint);
