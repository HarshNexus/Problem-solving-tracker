import type { NormalizedProblem } from './types';
// Code360 (Coding Ninjas): https://www.naukri.com/code360/problems/<slug>_<id> (older: codingninjas.com/studio/problems/<slug>_<id>)
const DIFFICULTY_MAP:Record<string,'Easy'|'Medium'|'Hard'>={easy:'Easy',moderate:'Medium',medium:'Medium',hard:'Hard',insane:'Hard'};
export function getCode360Slug(){return location.pathname.match(/\/problems\/([^/?#]+)/i)?.[1];}
function getDifficulty():'Easy'|'Medium'|'Hard'{
  for(const el of Array.from(document.querySelectorAll('[class*="difficulty" i],span,div,p'))){
    if(el.children.length>1)continue;
    const text=(el.textContent||'').trim().toLowerCase();
    if(text.length<=8&&DIFFICULTY_MAP[text])return DIFFICULTY_MAP[text];
  }
  return 'Easy';
}
export const code360Adapter={
  canHandlePage:()=>(/(^|\.)naukri\.com$/i.test(location.hostname)&&/^\/code360\/problems\//i.test(location.pathname))||(/(^|\.)codingninjas\.com$/i.test(location.hostname)&&/^\/studio\/problems\//i.test(location.pathname)),
  getProblem:():NormalizedProblem|null=>{
    const slug=getCode360Slug();
    const title=(document.querySelector('h1')?.textContent||document.title.replace(/\s*[-|].*$/,'')).trim();
    if(!slug||!title)return null;
    return {platform:'Code360',questionNumber:slug.match(/_(\d+)$/)?.[1]??slug,title,slug,url:location.origin+location.pathname,difficulty:getDifficulty(),status:'Solved',solvedAt:new Date().toISOString()};
  },
  getSubmissionStatus:()=>/all test cases passed|problem solved successfully|successfully solved|\baccepted\b/i.test(document.body?.innerText||''),
};
