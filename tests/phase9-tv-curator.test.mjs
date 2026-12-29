import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { curatorDiscoveryInput, curatorSourceInput, matchesCuratorSource, normalizeKeywordList } from "../workers/platform-api/src/tv-curator.js";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("curator keyword filters are bounded deterministic and case-insensitive",()=>{
  assert.deepEqual(normalizeKeywordList(" Motivation, resilience, motivation "),["Motivation","resilience"]);
  assert.equal(matchesCuratorSource({title:"Build confidence when life feels hard",description:""},{
    includeKeywords:["confidence","purpose"],excludeKeywords:["giveaway"]
  }),true);
  assert.equal(matchesCuratorSource({title:"Confidence giveaway",description:""},{
    includeKeywords:["confidence"],excludeKeywords:["giveaway"]
  }),false);
});

test("curator source input defaults to review-only and normalizes safe settings",()=>{
  const source=curatorSourceInput({channelRef:" @Creator ",includeKeywords:"motivation, resilience"});
  assert.equal(source.channelRef,"@Creator");
  assert.equal(source.mode,"review");
  assert.equal(source.status,"active");
  assert.equal(source.show,"SpeakOut Picks");
  assert.equal(source.contentPillar,"motivation");
  assert.deepEqual(source.includeKeywords,["motivation","resilience"]);
});

test("YouTube curator is server-side and never exposes the API key to browser code",()=>{
  const worker=read("workers/platform-api/src/index.js");
  const client=read("js/platform-api.js");
  const admin=read("js/tv-curator-admin.js");
  const config=JSON.parse(read("workers/platform-api/wrangler.production.jsonc"));
  assert.ok(!Array.isArray(config.secrets?.required) || !config.secrets.required.includes("YOUTUBE_API_KEY"));
  assert.match(worker,/configured: Boolean\(clean\(env\.YOUTUBE_API_KEY\)\)/u);
  assert.match(worker,/env\.YOUTUBE_API_KEY/u);
  assert.match(worker,/\/v1\/admin\/tv-curator\/sync/u);
  assert.match(worker,/scheduled\(controller, env, ctx\)/u);
  assert.doesNotMatch(client,/YOUTUBE_API_KEY/u);
  assert.doesNotMatch(admin,/YOUTUBE_API_KEY\s*[:=]/u);
});

test("curator automation creates drafts only and preserves creator attribution",()=>{
  const worker=read("workers/platform-api/src/index.js");
  assert.match(worker,/status: "draft"/u);
  assert.match(worker,/homePlacement: "library_only"/u);
  assert.match(worker,/editorialReview: "pending"/u);
  assert.match(worker,/sourceType: "youtube-curated"/u);
  assert.match(worker,/sourceAttribution: "YouTube · "/u);
  assert.doesNotMatch(worker,/sourceType: "youtube-curated"[\s\S]{0,900}status: "published"/u);
});

test("curator excludes made-for-kids and non-embeddable YouTube videos",()=>{
  const helper=read("workers/platform-api/src/tv-curator.js");
  const worker=read("workers/platform-api/src/index.js");
  assert.match(helper,/status\.privacyStatus==="public"/u);
  assert.match(helper,/status\.embeddable!==false/u);
  assert.match(helper,/status\.madeForKids!==true/u);
  assert.match(worker,/Made-for-kids channels are not supported/u);
});

test("curator admin exposes source registry candidate inbox and draft review actions",()=>{
  const page=read("admin-tv-curator.html");
  const script=read("js/tv-curator-admin.js");
  assert.match(page,/id="sourceForm"/u);
  assert.match(page,/id="candidateInbox"/u);
  assert.match(page,/Automatically create a draft/u);
  assert.match(page,/Nothing from an external creator is published automatically/u);
  assert.match(script,/adminApi\.syncTvCurator/u);
  assert.match(script,/reviewTvCuratorCandidate\(id,decision\)/u);
  assert.match(script,/Send to drafts/u);
});

test("public TV surfaces visibly identify curated YouTube creators",()=>{
  const worker=read("workers/platform-api/src/index.js");
  const home=read("js/speakout-tv.js");
  const search=read("js/tv-search.js");
  const watch=read("js/tv-watch.js");
  assert.match(worker,/sourceChannelTitle/u);
  assert.match(home,/YouTube · /u);
  assert.match(search,/tv-source-attribution/u);
  assert.match(watch,/Curated by SpeakOut/u);
});


test("curator refreshes stored YouTube metadata before the 30-day policy window",()=>{
  const worker=read("workers/platform-api/src/index.js");
  const helper=read("workers/platform-api/src/tv-curator.js");
  const production=JSON.parse(read("workers/platform-api/wrangler.production.jsonc"));
  assert.match(helper,/export async function fetchYouTubeVideosByIds/u);
  assert.match(worker,/Date\.now\(\) - 20\*24\*60\*60\*1000/u);
  assert.match(worker,/refreshStoredYouTubeMetadata/u);
  assert.match(worker,/youtubeMetadataRefreshedAt/u);
  assert.match(worker,/metadataExpired[^\n]+30\*24\*60\*60\*1000/u);
  assert.match(worker,/status: "unavailable"/u);
  assert.match(worker,/status: "hidden"/u);
  assert.deepEqual(production.triggers.crons,["17 2 * * *","0 * * * *"]);
  assert.equal(production.vars.APPROVAL_ALERT_EMAIL_ENABLED,"false");
});

test("curator refresh preserves editor-owned display metadata after TV Studio edits",()=>{
  const worker=read("workers/platform-api/src/index.js");
  assert.match(worker,/curatorManagedMetadata: false/u);
  assert.match(worker,/const managed = op\.item\.curatorManagedMetadata !== false/u);
  assert.match(worker,/sourceTitle: video\.title/u);
  assert.match(worker,/sourceDescription: video\.description/u);
  assert.match(worker,/sourceThumbnailUrl: video\.thumbnailUrl/u);
});

test("SpeakOut TV publishes a YouTube services and privacy disclosure",()=>{
  const privacy=read("tv-privacy.html");
  assert.match(privacy,/YouTube API Services/u);
  assert.match(privacy,/YouTube Terms of Service/u);
  assert.match(privacy,/Google Privacy Policy/u);
  assert.match(privacy,/does not download or re-upload/u);
  for(const page of ["tv.html","radio.html","tv-search.html","watch.html","show.html"]){
    assert.match(read(page),/href="tv-privacy\.html"/u,page);
  }
});


test("global YouTube discovery is bounded, embeddable and review-only",()=>{
  const helper=read("workers/platform-api/src/tv-curator.js");
  const worker=read("workers/platform-api/src/index.js");
  const rule=curatorDiscoveryInput({
    query:" youth mental health ",
    includeKeywords:"wellbeing, resilience",
    lookbackDays:99,
    maxResults:99
  });
  assert.equal(rule.query,"youth mental health");
  assert.equal(rule.lookbackDays,99);
  assert.equal(rule.maxResults,25);
  assert.equal(rule.status,"active");
  assert.match(helper,/youtubeGet\(apiKey,"search"/u);
  assert.match(helper,/safeSearch:"strict"/u);
  assert.match(helper,/videoEmbeddable:"true"/u);
  assert.match(helper,/videoSyndicated:"true"/u);
  assert.match(helper,/publishedAfter/u);
  assert.match(worker,/tvCuratorDiscoveries/u);
  assert.match(worker,/sourceKind: "discovery"/u);
  assert.match(worker,/sourceMode: "review"/u);
  assert.match(worker,/status: "pending"/u);
  assert.match(worker,/MAX_ACTIVE_DISCOVERIES = 16/u);
  assert.match(worker,/DISCOVERY_SYNC_BATCH_SIZE = 3/u);
  assert.match(worker,/SOURCE_SYNC_BATCH_SIZE = 2/u);
  assert.match(worker,/METADATA_REFRESH_BATCH_SIZE = 25/u);
  assert.doesNotMatch(worker.slice(worker.indexOf("  async scheduled(controller")),/syncAllCuratorDiscoveries\(|syncAllCuratorSources\(/u);
});

test("curator dashboard reads state without running migrations in the request",()=>{
  const worker=read("workers/platform-api/src/index.js");
  const start=worker.indexOf("async function curatorState(env)");
  const end=worker.indexOf("async function saveCuratorSource",start);
  const body=worker.slice(start,end);
  assert.match(body,/listDocuments\(env, "tvCuratorSources"/u);
  assert.match(body,/listDocuments\(env, "tvCuratorDiscoveries"/u);
  assert.match(body,/listDocuments\(env, "tvCuratorCandidates"/u);
  assert.doesNotMatch(body,/ensureDefaultCuratorDiscoveries/u);
  assert.doesNotMatch(body,/ensureGlobalLearningDiscoveries/u);
  assert.doesNotMatch(body,/ensureLearningDiscoveryArchitectureV3/u);
  assert.doesNotMatch(body,/ensureLearningDiscoveryQualityV4/u);
});

test("curator stays within free-plan subrequest budget by batching and reusing Firebase auth",()=>{
  const worker=read("workers/platform-api/src/index.js");
  const client=read("js/platform-api.js");
  const admin=read("js/tv-curator-admin.js");
  assert.match(worker,/firebaseAccessTokenMemory/u);
  assert.match(worker,/DISCOVERY_SYNC_BATCH_SIZE = 3/u);
  assert.match(worker,/SOURCE_SYNC_BATCH_SIZE = 2/u);
  assert.match(worker,/METADATA_REFRESH_BATCH_SIZE = 25/u);
  assert.match(worker,/hasMore/u);
  assert.match(worker,/nextCursor/u);
  assert.match(worker,/refreshStoredYouTubeMetadata\(env, "maintenance-cron", METADATA_REFRESH_BATCH_SIZE\)/u);
  assert.match(client,/syncTvCuratorDiscovery: \(id = "", cursor = 0\)/u);
  assert.match(client,/syncTvCurator: \(id = "", cursor = 0\)/u);
  assert.match(admin,/while\(true\)/u);
  assert.match(admin,/result\.hasMore/u);
  assert.match(admin,/result\.nextCursor/u);
});

test("curator admin manages whole-YouTube discovery rules",()=>{
  const page=read("admin-tv-curator.html");
  const script=read("js/tv-curator-admin.js");
  const client=read("js/platform-api.js");
  assert.match(page,/id="discoveryForm"/u);
  assert.match(page,/id="discoveryQuery"/u);
  assert.match(page,/id="syncDiscoveryAll"/u);
  assert.match(page,/Global discovery is always review-first/u);
  assert.match(script,/saveTvCuratorDiscovery/u);
  assert.match(script,/syncTvCuratorDiscovery/u);
  assert.match(script,/deleteTvCuratorDiscovery/u);
  assert.match(client,/\/v1\/admin\/tv-curator\/discovery\/save/u);
  assert.match(client,/\/v1\/admin\/tv-curator\/discovery\/sync/u);
});

test("TikTok Live is a companion link while SpeakOut keeps an embeddable primary player",()=>{
  const worker=read("workers/platform-api/src/index.js");
  const studio=read("admin-tv.html");
  const home=read("tv.html");
  const script=read("js/speakout-tv.js");
  assert.match(worker,/tiktokUrl/u);
  assert.match(worker,/Use a valid TikTok LIVE profile or live URL/u);
  assert.match(studio,/id="tiktokUrl"/u);
  assert.match(studio,/Never paste a TikTok stream key/u);
  assert.match(home,/id="liveTikTok"/u);
  assert.match(script,/tiktokLiveUrl/u);
  assert.match(script,/liveTikTok/u);
  assert.doesNotMatch(worker,/player\/v1\/.*tiktok/u);
});


test("default discovery bootstrap creates six safe review-only topic rules once",()=>{
  const worker=read("workers/platform-api/src/index.js");
  assert.match(worker,/const DEFAULT_CURATOR_DISCOVERIES = Object\.freeze\(\[/u);
  for(const label of [
    "Youth Mental Health",
    "ADHD & Student Focus",
    "School Stress & Academic Pressure",
    "Confidence & Resilience",
    "Healthy Relationships & Boundaries",
    "Mental Health Awareness"
  ]) assert.ok(worker.includes(label),label);
  assert.match(worker,/tvCuratorSettings\/defaultDiscoveryBootstrap/u);
  assert.match(worker,/bootstrapDefault: true/u);
  assert.match(worker,/mode: "review"/u);
  assert.match(worker,/lookbackDays: 14/u);
  assert.match(worker,/maxResults: 15/u);
  assert.match(worker,/await ensureDefaultCuratorDiscoveries\(env, actor\)/u);
  assert.match(worker,/existing\.documents\.length/u);
});


test("desktop SpeakOut TV rails use the shared accessible navigation controller",()=>{
  const script=read("js/speakout-tv.js");
  const helper=read("js/tv-rail-controls.js");
  const styles=read("css/tv/base.css");
  assert.match(script,/installOverflowRailControls/u);
  assert.match(script,/updateOverflowRailControls/u);
  assert.doesNotMatch(script,/desktopRailSelector/u);
  assert.doesNotMatch(script,/installDesktopRailControls/u);
  assert.match(helper,/data-global-rail-arrow/u);
  assert.match(helper,/Previous /u);
  assert.match(helper,/Next /u);
  assert.match(helper,/rail\.scrollBy/u);
  assert.match(styles,/\.tv-global-rail-arrow/u);
  assert.match(styles,/@media\(min-width:700px\)/u);
});


test("desktop Discover page exposes visible left and right arrows for horizontal result rails",()=>{
  const script=read("js/tv-search.js");
  const styles=read("css/tv/discover.css");
  assert.match(script,/discoveryRailSelector/u);
  assert.match(script,/installDiscoveryRailControls/u);
  assert.match(script,/data-discovery-arrow/u);
  assert.match(script,/rail\.scrollBy/u);
  assert.match(styles,/\.discovery-rail-nav/u);
  assert.match(styles,/\.discovery-rail-arrow/u);
  assert.match(styles,/@media\(min-width:700px\)/u);
  assert.match(styles,/\.discovery-series-grid,.discovery-media-grid/u);
  assert.match(styles,/overflow-x:auto/u);
  assert.match(styles,/scroll-snap-type:x mandatory/u);
});


test("TV overflow arrows cover home, Listen and Watch content rails",()=>{
  const helper=read("js/tv-rail-controls.js");
  const home=read("js/speakout-tv.js");
  const radio=read("js/speakout-radio.js");
  const watch=read("js/tv-watch.js");
  const styles=read("css/tv/base.css");
  assert.match(helper,/\.content-rail,.originals-rail,.ios-episode-strip,.ios-audio-strip,.listen-rail,.live-previous-rail,.topic-journey-grid/u);
  assert.match(helper,/installOverflowRailControls/u);
  assert.match(helper,/data-global-rail-arrow/u);
  assert.match(helper,/rail\.scrollBy/u);
  assert.match(home,/installOverflowRailControls/u);
  assert.match(radio,/installOverflowRailControls/u);
  assert.match(watch,/installOverflowRailControls/u);
  assert.match(styles,/\.tv-global-rail-shell\.has-navigation \.tv-global-rail-nav/u);
  assert.match(styles,/@media\(min-width:700px\)/u);
});

test("Discover renders starter content immediately and media loading is bounded",()=>{
  const data=read("js/tv-data.js");
  const search=read("js/tv-search.js");
  const workerCache=read("tv-sw.js");
  assert.match(data,/MEDIA_REQUEST_TIMEOUT_MS=7000/u);
  assert.match(data,/controller\.abort\(\)/u);
  assert.doesNotMatch(data,/getDocs|firebase-firestore|firestorePublic/u);
  assert.match(data,/cache:"default"/u);
  assert.match(search,/items=\[\.\.\.shows,\.\.\.episodes\];\s*render\(\);/u);
  assert.match(search,/Promise\.allSettled\(\[loadTvEpisodes\(\),loadTvAudio\(\),loadTvShows\(\)\]\)/u);
  assert.match(workerCache,/speakout-tv-v23/u);
  assert.match(workerCache,/tv-rail-controls\.js/u);
});


test("multi-item desktop rails keep navigation visible on Home and initialize Watch after rendering",()=>{
  const helper=read("js/tv-rail-controls.js");
  const home=read("js/speakout-tv.js");
  const watch=read("js/tv-watch.js");
  assert.match(helper,/const navigable=overflow\|\|rail\.children\.length>1/u);
  assert.match(helper,/has-navigation/u);
  assert.match(home,/installOverflowRailControls\(\);\s*updateOverflowRailControls\(\);/u);
  assert.doesNotMatch(home,/installDesktopRailControls\(\);\s*installOverflowRailControls/u);
  assert.match(watch,/relatedRail"\)\.innerHTML=related\.map\(relatedCard\)\.join\(""\);[\s\S]*?installOverflowRailControls\(\);[\s\S]*?updateOverflowRailControls/u);
});


test("final TV release polish covers accessibility SEO typography and RSS playback",()=>{
  const pages=["tv.html","tv-search.html","watch.html","show.html","radio.html","tv-privacy.html"];
  for(const page of pages){
    const html=read(page);
    assert.match(html,/class="tv-skip-link"/u,page);
    assert.match(html,/<main[^>]*id="mainContent"/u,page);
    assert.match(html,/name="robots" content="index,follow,max-image-preview:large"/u,page);
    assert.match(html,/property="og:title"/u,page);
    assert.match(html,/name="twitter:title"/u,page);
  }
  const base=read("css/tv/base.css");
  const radio=read("js/speakout-radio.js");
  const home=read("js/speakout-tv.js");
  const manifest=JSON.parse(read("tv.webmanifest"));
  assert.match(base,/font-synthesis:none/u);
  assert.match(base,/prefers-reduced-motion:reduce/u);
  assert.match(base,/prefers-contrast:more/u);
  assert.match(base,/\.tv-skip-link/u);
  assert.match(radio,/safeAudio\(x\?\.audioUrl\|\|x\?\.url\|\|""\)/u);
  assert.doesNotMatch(home,/desktopRailSelector/u);
  assert.equal(manifest.id,"tv.html");
  assert.ok(Array.isArray(manifest.shortcuts)&&manifest.shortcuts.length>=4);
  assert.ok(Array.isArray(manifest.categories)&&manifest.categories.includes("health"));
});
