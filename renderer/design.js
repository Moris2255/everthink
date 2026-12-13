'use strict';
// Design "Modern" (Standard) oder "Classic" – läuft im <head>, damit beim Start nichts umspringt.
// app.js gleicht danach mit cfg.design ab und merkt den Wert hier für den nächsten Start.
document.documentElement.classList.toggle('modern', localStorage.getItem('gl-design') !== 'classic');
// Erscheinungsbild Dark (Standard) oder Light – renderer/hell.css (aus build/hell-block.js)
document.documentElement.classList.toggle('hell', localStorage.getItem('gl-thema') === 'hell');
// Start in Cowork/Studio: bis die Startansicht steht, Terminal und Leiste verstecken (sonst blitzt erst Claude Code auf)
const glStart = localStorage.getItem('gl-start');
if (glStart === 'cowork' || glStart === 'studio') {
  document.documentElement.dataset.start = glStart;
  setTimeout(() => document.documentElement.removeAttribute('data-start'), 5000); // Notbremse
}
