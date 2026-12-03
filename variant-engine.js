'use strict';

window.spanishData = () => ({
  state,
  vocabulary: UNIQUE_VOCAB,
  topics: [...new Set(VOCAB.map(word => word.cat))],
  learn: { phase: learnPhase, word: currentWord, index: learnIdx, total: learnQueue.length, completed: learnSessionCount },
  review: { word: currentSection === 'review' ? reviewQueue[reviewIdx] : null, index: reviewIdx, total: reviewQueue.length },
  section: currentSection,
  speaking: { word: speakWords[speakIdx], recording: isRecording, index: speakIdx, total: speakWords.length },
  grammar: { lessons: GRAMMAR_LESSONS, index: grammarIdx, answer: grammarAnswers.get(grammarIdx) },
  due: getReviewDue().length,
  counts: getCounts(),
});
