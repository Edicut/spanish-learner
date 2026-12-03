'use strict';
if (window.top === window) {
  const route = document.currentScript.dataset.route;
  location.replace('../#' + (route === 'complete' ? 'review' : route));
}
