import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

const pageRules = [
  ['index.html', 1, ['hero','pilot-access'], ['ecosystem-section', 'media-preview', 'movement-section']],
  ['ecosystem.html', 1, ['so-ecosystem-section'], []],
  ['pages/about.html', 9, ['mission-vision-section', 'approach-section', 'founder-section', 'team-section', 'values-section'], ['challenge-section','difference-section','vision-2030-section']],
  ['pages/about-story.html',1,['about-story-section'],[]],
  ['pages/programs.html', 1, ['program-detail-heading'], ['programs-stats','program-story-section']],
  ['pages/program-guide.html',3,['how-it-works-section','program-faq-section','program-final-cta'],[]],
  ['pages/schools.html', 6, ['schools-hero','school-receives-section','school-dashboard-section','school-faq-section'], ['schools-section','school-stats']],
  ['pages/schools-journey.html',1,['journey-section'],[]]
];
test('Main public pages are concise while essential programs and working routes stay available', () => {
  for (const [path, count, keep, remove] of pageRules) {
    const html = read(path);
    const main=html.match(/<main\b[\s\S]*?<\/main>/)?.[0];assert.ok(main,path);
    assert.equal((main.match(/<section\b/g) || []).length, count, path);
    assert.match(html, /<main\b/);
    assert.match(html, /account-controls\.js/);
    for (const cls of keep) assert.ok(html.includes(cls), path + ' missing ' + cls);
    for (const cls of remove) assert.ok(!html.includes('class="' + cls + '"'), path + ' retains duplicate ' + cls);
  }
});

test('Homepage visibly links to the public newsroom and verified Instagram handle', () => {
  const home = read('index.html');
  assert.match(home.match(/<main\b[\s\S]*?<\/main>/)[0], /href="pages\/news\.html"/);
  assert.match(home, /href="pages\/news\.html"/);
  assert.match(read("pages/news.html"), /href="news-instagram.html"/);
  assert.match(read("pages/news-instagram.html"), /instagram\.com\/speaaakout\//);
  assert.match(read('css/home-v4.css'), /home-newsroom-inner/);
});

test('School and programme registration links are retained', () => {
  assert.match(read("pages/schools.html"), /href="schools-journey.html"/);assert.match(read("pages/schools-journey.html"), /id="journey"/);
  assert.match(read("pages/programs.html"), /href="program-guide.html"/);
  assert.match(read("pages/programs.html"), /href="program-school-clubs.html"/);assert.match(read("pages/program-school-clubs.html"), /href="..\/school-register.html"/);
  assert.match(read('index.html'), /href="pages\/donate\.html"/);
});

test('Homepage links to one independent ecosystem directory, not duplicate marketing sections', () => {
  const home = read('index.html');
  assert.match(home,/href="ecosystem.html"/);assert.doesNotMatch(home,/<section class="so-ecosystem-section"/);
  const sections = [...read("ecosystem.html").matchAll(/<section class="so-ecosystem-section"[^>]*>[\s\S]*?<\/section>/g)];
  assert.equal(sections.length, 1);
  const destinations = [...sections[0][0].matchAll(/href="([^"]+)"/g)].map(match => match[1]);
  assert.equal(destinations.length, 15);
  assert.equal(new Set(destinations).size, 15);
  for (const route of ['pages/student-advantage-intro.html','pages/academy.html','tv.html','kiddies-tv.html','auth.html']) {
    assert.ok(destinations.includes(route), route);
  }
});
