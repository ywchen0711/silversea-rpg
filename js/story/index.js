// 銀海戰記的劇情：每一章的開場（intro），以及每場任務之前（brief）與之後（after）的台詞。
// 台詞格式見 ch01.js 開頭。只有中文。
import C1 from './ch01.js?v=46';
import C2 from './ch02.js?v=46';
import C3 from './ch03.js?v=46';
import C4 from './ch04.js?v=46';
import C5 from './ch05.js?v=46';
import C6 from './ch06.js?v=46';
import C7 from './ch07.js?v=46';
import C8 from './ch08.js?v=46';

export const STORY = { intro: {}, m: {} };
[C1, C2, C3, C4, C5, C6, C7, C8].forEach((c, i) => { STORY.intro[i] = c.intro; Object.assign(STORY.m, c.m); });
