import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Image } from 'expo-image';
import type { User } from 'firebase/auth';
import { DEPARTMENTS, DEPARTMENT_EXPERIENCE, departmentById, DIRECTORY_VERSION, parseDepartmentLink, isActivityAllowed, type ActivityId, type Department, type DepartmentId, type Route, type Tab } from './src/community';
import { closeStageSession, friendlyAuthError, loadStageRole, loadStageWorkspace, loadStageAcademy, loadStageLibrary, loadStageMindCheckStatus, loadStageCorePractice, setStageCorePractice, openStageSession, STAGING_AUTH_ENABLED, NATIVE_AUTH_ENABLED, PRODUCTION_CANDIDATE, PRODUCTION_STORE_RELEASE } from './src/firebase-client';
import { PlatformError, type Dashboard } from './src/platform';
import { productionWorkspaceURL, stagingWorkspaceURL, type Workspace } from './src/role-workspaces';
import { createSessionGeneration } from './src/session-generation';
import { colors, layoutFor, zoneTheme } from './src/design';
import { DepartmentWorkspace } from './src/DepartmentWorkspace';
import { LearningActivity } from './src/LearningActivities';
import { CommunityAccess } from './src/CommunityAccess';
import { offlinePack, OFFLINE_PACKS } from './src/offline-packs';
import { AcademyLearning } from './src/AcademyLearning';
import type { AcademyRequest } from './src/academy-api';
import { LibraryLearning } from './src/LibraryLearning';
import { readLibrary, type LibraryRequest } from './src/library-api';
import { MindCheckHub } from './src/MindCheckHub';
import { mindCheckURL, type MindCheckJourney } from './src/mindcheck-model';
import { MediaCentre, type MediaTarget } from './src/MediaCentre';
import { mediaURL, familyURL, episodeURL } from './src/media-model';
import { ParticipationHub, type ParticipationTarget } from './src/ParticipationHub';
import { participationURL, articleURL, type ParticipationMode } from './src/participation-model';
import { passportStatus } from './src/passport-model';
import { CoreStudyPractice } from './src/CoreStudyPractice';
import { campusWebURL, type CampusLink } from './src/campus-links';

const ios = Platform.OS === 'ios';
const TABS: { id: Tab; name: string }[] = [
  { id: 'home', name: 'Home' }, { id: 'explore', name: 'Explore' },
  { id: 'passport', name: 'Passport' }, { id: 'account', name: 'Account' }
];
const zones = ['Welcome', 'Learning', 'Care & wellbeing', 'Community'] as const;
const FEATURED: readonly DepartmentId[] = ['academy','library','wellbeing','media'];
const pictures: Partial<Record<DepartmentId, number>> = {
  academy: require('./assets/teen-learning.webp'),
  library: require('./assets/student-resources.webp'),
  wellbeing: require('./assets/mindcheck-hero.webp'),
  media: require('./assets/radio-interview.webp'),
};

function NavIcon({type,active=false}:{type:Tab;active?:boolean}) {
  const c=active?colors.blue:colors.muted;
  return <View accessible={false} importantForAccessibility="no-hide-descendants" style={s.navIcon}>
    {type==='home' ? <><View style={[s.roof,{borderColor:c}]}/><View style={[s.house,{borderColor:c}]}><View style={[s.door,{backgroundColor:c}]}/></View></> :
      type==='explore' ? <><View style={[s.compass,{borderColor:c}]}/><View style={[s.needle,{backgroundColor:c}]}/><View style={[s.needleDot,{backgroundColor:c}]}/></> :
      type==='passport' ? <View style={[s.bookIcon,{borderColor:c}]}><View style={[s.bookLine,{backgroundColor:c}]}/><View style={[s.bookLine,{backgroundColor:c,width:8}]}/></View> :
      <><View style={[s.personHead,{borderColor:c}]}/><View style={[s.personBody,{borderColor:c}]}/></>}
  </View>;
}

function Action({ title, onPress, secondary = false, disabled = false }: { title: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.action, secondary ? s.actionSecondary : s.actionPrimary, (pressed || disabled) && { opacity: 0.65 }]}>
    <Text style={[s.actionText, secondary && { color: colors.navy }]}>{title}</Text>
  </Pressable>;
}
function Heading({ title, subtitle }: { title: string; subtitle?: string }) {
  return <View style={s.heading}><Text accessibilityRole="header" style={s.h1}>{title}</Text>{subtitle && <Text style={s.body}>{subtitle}</Text>}</View>;
}
function SymbolTile({ item, big=false }: {item: Department;big?:boolean}) {
  const theme=zoneTheme[item.zone];
  return <View style={[s.symbolTile,big&&s.symbolBig,{backgroundColor:theme.tint}]}><Text style={[s.symbol,big&&s.symbolLarge,{color:theme.accent}]}>{item.symbol}</Text></View>;
}
function PlaceCard({ item, open, facility = false, visual = false, lowData = false }: { item: Department; open: () => void; facility?: boolean; visual?:boolean; lowData?:boolean }) {
  const photo=pictures[item.id as DepartmentId];
  const theme=zoneTheme[item.zone];
  if (visual) return <Pressable accessibilityRole="button" accessibilityLabel={item.title+', '+item.subtitle}
    onPress={open} style={({pressed})=>[s.featureCard,pressed&&s.pressed]}>
    {!lowData&&photo ? <View style={s.featurePhotoWrap}><Image source={photo} style={s.featurePhoto} contentFit="cover" accessible={false}/><View style={s.floatingSymbol}><SymbolTile item={item}/></View></View> :
      <View style={[s.featureVisual,{backgroundColor:theme.tint}]}><SymbolTile item={item} big/><Text style={[s.featureArrow,{color:theme.accent}]}>↗</Text></View>}
    <View style={s.featureCopy}><Text style={s.placeTitle}>{item.title}</Text><Text style={s.caption}>{item.subtitle}</Text><Text style={s.featureLink}>Explore <Text accessibilityElementsHidden>›</Text></Text></View>
  </Pressable>;
  return <Pressable accessibilityRole="button" accessibilityLabel={item.title + ', ' + (facility ? item.facility : item.subtitle)}
    style={({ pressed }) => [s.place, pressed && s.pressed]} onPress={open}>
    <SymbolTile item={item}/><View style={s.flexCopy}><Text style={s.placeTitle}>{facility ? item.facility : item.title}</Text><Text style={s.caption}>{facility ? item.title : item.subtitle}</Text></View><Text style={s.chevron} accessible={false}>›</Text>
  </Pressable>;
}
function Home({ route, lowData, workspace, onAccessMode, accessBusy }: { route: (route: Route) => void; lowData: boolean; workspace: Workspace|null;onAccessMode:()=>void;accessBusy:boolean }) {
  const {width,fontScale}=useWindowDimensions();
  const layout=layoutFor(width,fontScale);
  const open=(department:DepartmentId)=>route({tab:'explore',department});
  const col=layout.homeColumns===1?'100%':layout.homeColumns===4?'23.7%':'48.4%';
  return <>
    <View style={s.homeIntro}><View style={s.flexCopy}><Text style={s.overline}>WELCOME TO SPEAKOUT</Text><Text accessibilityRole="header" style={s.h1}>Your community</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Find a department" onPress={()=>route({tab:'explore'})} style={({pressed})=>[s.searchButton,pressed&&s.pressed]}><View style={s.searchLens}/><View style={s.searchHandle}/></Pressable>
    </View>
    {workspace&&<Pressable accessibilityRole="button" accessibilityLabel={'Open '+workspace.label+' workspace'} onPress={()=>route({tab:'account'})} style={({pressed})=>[s.journeyCard,s.passportTeaser,pressed&&s.pressed]}><View style={s.journeyMark}><NavIcon type="account" active/></View><View style={s.flexCopy}><Text style={s.overline}>YOUR WORKSPACE</Text><Text style={s.h2}>{workspace.label} workspace</Text><Text style={s.caption}>Open your approved workspace and relevant departments.</Text></View><Text style={s.chevron}>›</Text></Pressable>}
    <View style={[s.hero,layout.wideHero&&s.heroWide]}>
      {!lowData&&<Image source={require('./assets/community.webp')} style={[s.heroImage,layout.wideHero&&s.heroImageWide]} contentFit="cover" accessibilityLabel="SpeakOut community outreach illustration"/>}
      <View style={[s.heroContent,layout.wideHero&&s.heroContentWide]}>
        <Text style={s.eyebrow}>LISTEN · SUPPORT · EMPOWER</Text>
        <Text accessibilityRole="header" style={s.heroTitle}>A place to belong, learn and thrive.</Text>
        <Text style={s.heroBody}>Discover learning, wellbeing, resources and opportunities for your next step.</Text>
        <Pressable accessibilityRole="button" onPress={() => route({ tab: 'explore' })} style={({pressed}) => [s.heroButton, pressed&&s.pressed]}><Text style={s.heroButtonText}>Explore the community <Text>→</Text></Text></Pressable>
      </View>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="Open Learn Anywhere" onPress={()=>route({tab:'explore',department:'academy',activity:'learning-catalog'})} style={({pressed})=>[s.journeyCard,s.passportTeaser,pressed&&s.pressed]}><View style={s.journeyMark}><Text style={s.campusMarkText}>▤</Text></View><View style={s.flexCopy}><Text style={s.overline}>READY TO READ OFFLINE</Text><Text style={s.h2}>Learn Anywhere</Text><Text style={s.caption}>{OFFLINE_PACKS.length} supplementary learning packs and interactive practice tools.</Text></View><Text style={s.chevron}>›</Text></Pressable>
    <Action title={accessBusy?'Preparing guest view…':'Community Access Mode'} secondary onPress={onAccessMode} disabled={accessBusy}/>
    <View style={s.sectionHeader}><View style={s.flexCopy}><Text accessibilityRole="header" style={s.h2}>Explore departments</Text><Text style={s.caption}>Find the support or opportunity you need.</Text></View><Pressable accessibilityRole="button" onPress={() => route({ tab: 'explore' })} style={s.textButton}><Text style={s.link}>View all ›</Text></Pressable></View>
    <View style={s.featureGrid}>{FEATURED.map(id=>{const item=departmentById(id)!;return <View key={id} style={{width:col}}><PlaceCard item={item} visual lowData={lowData} open={()=>open(id)}/></View>})}</View>
    <View style={[s.journeyGrid,layout.wideHero&&s.journeyWide]}>
      <Pressable accessibilityRole="button" onPress={() => route({ tab: 'passport' })} style={({pressed}) => [s.passportTeaser,s.journeyCard,pressed&&s.pressed]}>
        <View style={s.journeyMark}><NavIcon type="passport" active/></View><View style={s.flexCopy}><Text style={s.overline}>SPEAKOUT PASSPORT</Text><Text style={s.h2}>Your learning journey</Text><Text style={s.caption}>Approved progress, certificates and achievements.</Text></View><Text style={s.chevron}>›</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => route({tab:'explore',view:'campus'})} style={({pressed}) => [s.campusTeaser,s.journeyCard,pressed&&s.pressed]}>
        <View style={s.campusMark}><Text style={s.campusMarkText}>↗</Text></View><View style={s.flexCopy}><Text style={s.overline}>FUTURE CAMPUS</Text><Text style={s.h2}>A community in the making</Text><Text style={s.caption}>Discover the physical campus vision.</Text></View><Text style={s.chevron}>›</Text>
      </Pressable>
    </View>
  </>;
}

function Explore({ open, selected, back, lowData, campus, setCampus, activity, pack, openPack, closePack, openActivity, backActivity, openAcademy, openLibrary, openMindCheck, openMedia, openKids, openParticipation, openCampusWeb }: { open: (id: DepartmentId) => void; selected?: DepartmentId; back: () => void;lowData:boolean;campus:boolean;setCampus:(value:boolean)=>void;activity?:ActivityId;pack?:string;openPack:(id:string)=>void;closePack:()=>void;openActivity:(id:ActivityId)=>void;backActivity:()=>void;openAcademy:()=>void;openLibrary:()=>void;openMindCheck:()=>void;openMedia:()=>void;openKids:()=>void;openParticipation:(mode:ParticipationMode)=>void;openCampusWeb:(target:CampusLink)=>void }) {
  const [query, setQuery] = useState('');
  const [zone,setZone]=useState<'All'|Department['zone']>('All');
  const [error, setError] = useState('');
  const department = selected ? departmentById(selected) : undefined;
  const { width,fontScale } = useWindowDimensions();
  const layout=layoutFor(width,fontScale);
  if (department && selected) {
    if(activity&&isActivityAllowed(selected,activity))return <LearningActivity id={activity} department={selected} pack={pack} onBack={backActivity} onPack={openPack} onClosePack={closePack} onActivity={openActivity}/>;
    const experience=DEPARTMENT_EXPERIENCE[selected];
    const theme=zoneTheme[department.zone];
    const photo=lowData?undefined:pictures[selected];
    return <>
      <Pressable accessibilityRole="button" onPress={back} style={s.back}><Text style={s.link}>‹  All departments</Text></Pressable>
      <View style={[s.detailHero,layout.wideHero&&Boolean(photo)&&s.detailHeroWide]}>
        {photo?<Image source={photo} style={[s.detailPhoto,layout.wideHero&&s.detailPhotoWide]} contentFit="cover" accessible={false}/>:null}
        <View style={[s.detailContent,layout.wideHero&&Boolean(photo)&&s.detailContentWide]}>
          <View style={s.detailIdentity}><SymbolTile item={department} big/><Text style={[s.detailZone,{color:theme.accent,backgroundColor:theme.tint}]}>{department.zone}</Text></View>
          <Text accessibilityRole="header" style={s.heroTitle}>{department.title}</Text><Text style={s.heroBody}>{department.subtitle}</Text>
        </View>
      </View>
      {selected==='academy'&&<View style={s.panel}><Text accessibilityRole="header" style={s.h2}>School Campus</Text><Text style={s.body}>Choose a classroom, explore further study or discover institutional services. These open the existing web experience; private practice requires separate browser sign-in.</Text><Action title="Explore School Campus" onPress={()=>openCampusWeb('campus')}/><Action title="My private classroom" onPress={()=>openCampusWeb('classroom')} secondary/><Action title="Tertiary & professional pathways" onPress={()=>openCampusWeb('tertiary')} secondary/><Action title="School management" onPress={()=>openCampusWeb('schools')} secondary/><Action title="National Talent Discovery" onPress={()=>openCampusWeb('talent')} secondary/><Text style={s.caption}>Explore free preparation and the planned school-to-national pathway. Competition admission remains subject to programme approval.</Text></View>}
      {selected==='academy'&&<View style={s.panel}><Text accessibilityRole="header" style={s.h2}>Class &amp; subject lessons</Text><Text style={s.body}>Open the existing protected Academy collection with your approved SpeakOut account. Supplementary previews require an internet connection.</Text><Action title="Browse Academy lessons" onPress={openAcademy}/></View>}
      {selected==='library'&&<View style={s.panel}><Text accessibilityRole="header" style={s.h2}>Books &amp; reading room</Text><Text style={s.body}>Browse the catalogue and read supported books. Approved members can save progress and build a personal shelf.</Text><Action title="Browse Library catalogue" onPress={openLibrary}/></View>}
      {selected==='wellbeing'&&<View style={s.panel}><Text accessibilityRole="header" style={s.h2}>MindCheck wellbeing hub</Text><Text style={s.body}>Find age-appropriate journeys, private check-ins, wellbeing resources and support through MindCheck’s existing safeguards.</Text><Action title="Explore MindCheck" onPress={openMindCheck}/></View>}
      {selected==='media'&&<View style={s.panel}><Text accessibilityRole="header" style={s.h2}>Watch, listen and discover</Text><Text style={s.body}>Browse the current public video catalogue, live and audio channels, and a separate family-learning entrance.</Text><Action title="Explore Media Centre" onPress={openMedia}/></View>}
      {selected==='children'&&<View style={s.panel}><Text accessibilityRole="header" style={s.h2}>Kiddies TV · Family learning</Text><Text style={s.body}>Choose reviewed educational videos by learning stage with caregiver guidance.</Text><Action title="Explore Kiddies TV" onPress={openKids}/></View>}
      {selected==='events'&&<View style={s.panel}><Text accessibilityRole="header" style={s.h2}>Community calendar &amp; news</Text><Text style={s.body}>Find published events and announcements by topic, category or listed month.</Text><Action title="Explore Community Events" onPress={()=>openParticipation('events')}/></View>}
      {selected==='contribution'&&<View style={s.panel}><Text accessibilityRole="header" style={s.h2}>Make your contribution</Text><Text style={s.body}>Find established volunteer, learning resource, partnership and support pathways.</Text><Action title="Explore Contribution Centre" onPress={()=>openParticipation('contribution')}/></View>}
      {selected==='welfare'&&<View style={s.panel}><Text accessibilityRole="header" style={s.h2}>Find a support pathway</Text><Text style={s.body}>Discover existing programmes and resources without submitting confidential information.</Text><Action title="Explore Welfare &amp; social support" onPress={()=>openParticipation('welfare')}/></View>}
      <DepartmentWorkspace department={selected} onActivity={openActivity} onBrowser={url=>{setError('');if(url==='https://mindcheck.speakoutmentalhealth.org/'){openMindCheck();return;}if(url===mediaURL('tv')){openMedia();return;}if(url===mediaURL('kids')){openKids();return;}Linking.openURL(url).catch(()=>setError('Unable to open your browser.'));}}/>
      {!!error&&<Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}
      <View style={[s.detailGrid,layout.wideHero&&s.detailGridWide]}>
        <View style={[s.panel,s.servicePanel,layout.wideHero&&s.servicePanelWide]}>
          <Text accessibilityRole="header" style={s.h2}>About this department</Text><Text style={s.body}>{department.purpose}</Text>
          {!department.web&&<Action title={experience.action} secondary onPress={()=>{setCampus(true);}}/>}
          {department.web&&<Text style={s.caption}>Online services retain their own session and permissions. No sign-in token is transferred from the app.</Text>}
        </View>
        <View style={[s.panel,s.facilityPanel,layout.wideHero&&s.facilityPanelWide,{backgroundColor:theme.tint}]}>
          <Text style={[s.eyebrowDark,{color:theme.accent}]}>FUTURE PHYSICAL COMMUNITY</Text><Text accessibilityRole="header" style={s.h2}>{department.facility}</Text>
          <Text style={s.body}>Conceptual facility. The campus is a planning vision, not a currently available venue.</Text>
        </View>
      </View>
      <View style={s.heading}><Text accessibilityRole="header" style={s.h2}>Keep exploring</Text></View>
      <View style={[s.zoneContent,layout.wideHero&&s.zoneGrid]}>{experience.related.map(id=><View key={id} style={layout.wideHero?{width:'48.7%'}:undefined}><PlaceCard item={departmentById(id)!} open={()=>open(id)}/></View>)}</View>
    </>;
  }
  const results = DEPARTMENTS.filter(item => (zone==='All'||item.zone===zone)&&(item.title + ' ' + item.subtitle + ' ' + item.facility).toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <Heading title="Explore SpeakOut" subtitle="Find learning, support, resources and opportunities in one community."/>
    <View style={s.segment}>{[false,true].map(value=><Pressable accessibilityRole="button" accessibilityState={{ selected: campus===value }} key={String(value)} onPress={()=>setCampus(value)} style={[s.segmentItem,campus===value&&s.segmentActive]}><Text style={[s.segmentText,campus===value&&s.segmentSelected]}>{value?'Campus vision':'Directory'}</Text></Pressable>)}</View>
    {campus && <View style={[s.panel,s.campusPanel]}><Text style={s.h2}>Future campus</Text><Text style={s.body}>Concept layout by function. No land, building, site or construction availability is implied.</Text></View>}
    <View style={s.searchField}><View style={s.miniSearch}><View style={s.searchLens}/><View style={s.searchHandle}/></View><TextInput placeholder="Search departments" accessibilityLabel="Search departments" placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} autoCapitalize="none" style={s.searchInput}/>
      {!!query&&<Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={()=>setQuery('')} style={s.textButton}><Text style={s.link}>Clear</Text></Pressable>}</View>
    <View style={s.filterRow}>{(['All',...zones] as const).map(z=><Pressable key={z} accessibilityRole="button" accessibilityState={{selected:zone===z}} onPress={()=>setZone(z)} style={[s.filter,zone===z&&s.filterActive]}><Text style={[s.filterText,zone===z&&s.filterTextActive]}>{z}</Text></Pressable>)}</View>
    <Text accessibilityLiveRegion="polite" style={s.caption}>{results.length} {results.length===1?'department':'departments'}</Text>
    {results.length === 0 ? <View style={s.panel}><Text style={s.body}>No matching departments. Try another search.</Text><Action title="Reset filters" secondary onPress={()=>{setZone('All');setQuery('');}}/></View> :
      zones.map(z => { const places=results.filter(item=>item.zone===z);return places.length ? <View key={z} style={[s.zone,campus&&{backgroundColor:zoneTheme[z].tint}]}><View style={s.zoneHeading}><View style={[s.zoneDot,{backgroundColor:zoneTheme[z].accent}]}/><Text accessibilityRole="header" style={s.h2}>{z}</Text></View><View style={[s.zoneContent,layout.wideHero&&s.zoneGrid]}>{places.map(item=><View key={item.id} style={layout.wideHero?{width:'48.7%'}:undefined}><PlaceCard item={item} facility={campus} open={()=>open(item.id)}/></View>)}</View></View>:null;})}
  </>;
}
function Passport({ dashboard, workspace, busy, message, goAccount, onRefresh, openClassroom, readPractice, markPractice }: { dashboard: Dashboard | null; workspace: Workspace|null; busy: boolean; message: string; goAccount: () => void; onRefresh: () => void; openClassroom:()=>void; readPractice:(planId:string)=>Promise<number>; markPractice:(planId:string,id:string,marked:boolean)=>Promise<number> }) {
  return <>
    <Heading title="SpeakOut Passport" subtitle="Your learning progress and provider credentials stay connected to your approved SpeakOut identity."/>
    <View style={s.passportBanner}><View style={s.passportIcon}><NavIcon type="passport" active/></View><View style={s.flexCopy}><Text style={s.eyebrow}>YOUR PASSPORT</Text><Text style={s.bannerTitle}>Every step counts.</Text><Text style={s.heroBody}>Your verified learning journey in one place.</Text></View></View>
    {STAGING_AUTH_ENABLED&&!PRODUCTION_CANDIDATE&&workspace?.role==='student'&&<CoreStudyPractice read={readPractice} mark={markPractice}/>}
    <View style={s.panel}><Text accessibilityRole="header" style={s.h2}>Classroom practice</Text><Text style={s.body}>Continue eligible weekly practice in the private web classroom. Sign in separately in your browser; no native session or token is transferred.</Text><Action title="Open private classroom" onPress={openClassroom} secondary/></View>
    {!dashboard && busy ? <View style={s.panel}><ActivityIndicator color={colors.blue}/><Text style={s.body}>Loading shared learning records…</Text></View> : !dashboard ? <View style={s.panel}><Text style={s.h2}>{workspace ? "Your role workspace" : "Your records are private"}</Text><Text style={s.body}>{workspace ? "Native learning records are currently limited to the student pilot. Open your approved workspace from Account for other services." : (PRODUCTION_CANDIDATE?"Sign in to your approved student account to view eligible records.":"Sign in using an authorized synthetic staging account. Student learning records are supported in this pilot.")}</Text>
      <Action title="Go to account" onPress={goAccount}/>
      {!!message && <Text accessibilityLiveRegion="polite" style={s.error}>{message}</Text>}
    </View> : <>
      <View style={s.statRow}>{[{value:dashboard.courses.length,label:'Courses'}, {value:dashboard.certificates.length,label:'Certificates'}, {value:dashboard.credentials.length,label:'Credentials'}].map(item=><View key={item.label} style={s.stat}>
        <Text style={s.statNumber}>{item.value}</Text><Text style={s.caption}>{item.label}</Text>
      </View>)}</View>
      {dashboard.truncated && <Text style={s.caption}>Only the first records returned by the service are shown.</Text>}
      <Action title={busy ? 'Refreshing…' : 'Refresh shared records'} onPress={onRefresh} secondary disabled={busy}/>
      <Text accessibilityRole="header" style={s.h2}>Learning progress</Text>
      {dashboard.courses.length === 0 && <Text style={s.body}>No course records returned.</Text>}
      {dashboard.courses.map((course,index)=><View key={index} style={s.panel}><Text style={s.placeTitle}>{course.title}</Text>
        {course.percentage === null ? <Text style={s.caption}>Progress unavailable</Text> : <><View style={s.progressBar}><View style={[s.progressFill,{width:course.percentage+'%'} as object]}/></View><Text style={s.caption}>{course.percentage}% complete</Text></>}
      </View>)}
      <Text accessibilityRole="header" style={s.h2}>Certificates</Text>
      {dashboard.certificates.length === 0 && <Text style={s.body}>No certificates returned.</Text>}
      {dashboard.certificates.map((item,index)=><View key={index} style={s.panel}><Text style={s.placeTitle}>{item.title}</Text><Text style={s.caption}>{item.issuer} · {passportStatus(item.status)}</Text></View>)}
      <Text accessibilityRole="header" style={s.h2}>Provider credentials</Text>
      {dashboard.credentials.length === 0 && <Text style={s.body}>No provider credentials returned.</Text>}
      {dashboard.credentials.map((item,index)=><View key={index} style={s.panel}><Text style={s.placeTitle}>{item.title}</Text><Text style={s.caption}>{item.issuer} · {passportStatus(item.status)}</Text></View>)}
      <Text style={s.caption}>Only existing server records are shown. Verification does not grant professional licensure. Sharing and editing are not enabled in this pilot.</Text>
    </>}
  </>;
}

function Account({ busy, signedIn, workspace, login, logout, openWorkspace, openDepartment, openPassport, openAccountWeb, openDeletionPilot, message, lowData, setLowData, onAccessMode, accessBusy }: {
  busy: boolean; signedIn: boolean; workspace: Workspace|null; openWorkspace: ()=>void; openDepartment:(id:DepartmentId)=>void; openPassport:()=>void; openAccountWeb:()=>void; openDeletionPilot:()=>void; login: (email:string,password:string)=>void; logout:()=>void; message:string; lowData:boolean; setLowData:(b:boolean)=>void;onAccessMode:()=>void;accessBusy:boolean;
}) {
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [consent,setConsent]=useState(false);
  useEffect(()=>{ if(signedIn){setEmail(''); setPassword('');setConsent(false);} },[signedIn]);
  const canLogin = !busy && (!STAGING_AUTH_ENABLED || consent) && email.trim().includes('@') && password.length > 0;
  return <>
    <Heading title="Account" subtitle="Your SpeakOut identity and approved workspace."/>
    <View style={s.panel}>
      <Text style={s.eyebrowDark}>{PRODUCTION_CANDIDATE?'PRODUCTION RELEASE CANDIDATE':'DEVELOPMENT BUILD · STAGING ONLY'}</Text>
      {signedIn ? <>
        <Text style={s.h2}>{workspace ? workspace.label+' workspace' : 'Verifying your workspace…'}</Text>
        {workspace && <><Text style={s.body}>{workspace.description}</Text><Text style={s.caption}>{STAGING_AUTH_ENABLED?'Approved staging account':'Approved SpeakOut account'} · No private records are stored on this device.</Text>
        <Action title={'Open '+workspace.label.toLowerCase()+' dashboard'} onPress={openWorkspace} disabled={busy}/>
        <Text style={s.caption}>Opens the protected web dashboard. Your mobile session clears before opening; sign in separately in the browser with the same authorized account.</Text></>}
        <Action title="Sign out" onPress={logout} secondary disabled={busy}/></> :
      NATIVE_AUTH_ENABLED ? <>
        <Text style={s.h2}>SpeakOut account sign-in</Text>
        <Text style={s.body}>{STAGING_AUTH_ENABLED?'Only authorized synthetic staging credentials. Do not enter a real member account.':PRODUCTION_STORE_RELEASE?'Sign in to your approved SpeakOut account. Your session ends when you leave the app.': 'Sign in to your existing approved SpeakOut account. This unpublished release candidate uses session-only access.'}</Text>
        <Text style={s.fieldLabel}>Email address</Text><TextInput accessibilityLabel={STAGING_AUTH_ENABLED?"Staging email address":"Email address"} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" value={email} onChangeText={setEmail} style={s.input} editable={!busy}/>
        <Text style={s.fieldLabel}>Password</Text><TextInput accessibilityLabel={STAGING_AUTH_ENABLED?"Staging password":"Password"} autoCapitalize="none" autoCorrect={false} secureTextEntry value={password} onChangeText={setPassword} style={s.input} editable={!busy}/>
        {STAGING_AUTH_ENABLED&&<View style={s.setting}><Text style={[s.body,{flex:1}]}>I am using an authorized synthetic test account.</Text><Switch accessibilityLabel="Confirm synthetic staging account" value={consent} onValueChange={setConsent} disabled={busy}/></View>}
        <Action title={busy ? 'Connecting…' : STAGING_AUTH_ENABLED?'Sign in to staging':'Sign in'} disabled={!canLogin} onPress={()=>{const submitted=password;setPassword('');login(email,submitted);}}/>
      </> : <><Text style={s.h2}>Browse as a visitor</Text><Text style={s.body}>Staging sign-in is disabled in this build. The native directory is available offline.</Text></>}
      {PRODUCTION_CANDIDATE&&<Action title="Manage account in browser" onPress={openAccountWeb} secondary disabled={busy}/>}
      {STAGING_AUTH_ENABLED&&!PRODUCTION_CANDIDATE&&<><Action title="Account deletion request · staging pilot" onPress={openDeletionPilot} secondary disabled={busy}/><Text style={s.caption}>Authorized synthetic accounts only. Opens the isolated browser pilot after clearing the native session; sign in again there. This does not delete any account or records.</Text></>}
      {busy && <ActivityIndicator color={colors.blue}/>}
      {!!message && <Text accessibilityLiveRegion="polite" style={s.error}>{message}</Text>}
    </View>
    {workspace&&<View style={s.panel}><Text accessibilityRole="header" style={s.h2}>Your next steps</Text><Text style={s.body}>Explore public Community services relevant to your role.</Text>
      {workspace.role==='student'&&<Action title="Open my SpeakOut Passport" onPress={openPassport} secondary/>}
      {workspace.departments.map(id=>{const item=departmentById(id)!;return <PlaceCard key={id} item={item} lowData={lowData} open={()=>openDepartment(id)}/>;})}
    </View>}
    <View style={s.panel}><Text style={s.h2}>Community access</Text>
      <View style={s.setting}><View style={{ flex:1, gap:4 }}><Text style={s.placeTitle}>Low-data mode</Text><Text style={s.caption}>Hide photography and use the lightweight directory.</Text></View><Switch accessibilityLabel="Low-data mode" value={lowData} onValueChange={setLowData}/></View>
      <Action title={accessBusy?'Preparing guest view…':'Open Community Access Mode'} secondary disabled={busy||accessBusy} onPress={onAccessMode}/>
      <Text style={s.caption}>A public learning view for shared tablets and projectors. Entering it closes the native account session.</Text>
      <Text style={s.body}>Shared-device mode is always on. When you background the app, it clears the private session. It never persists tokens or learning records to disk.</Text>
    </View>
    <Text style={s.caption}>Directory {DIRECTORY_VERSION} · {PRODUCTION_STORE_RELEASE?'Account management and protected service tools use the authorized web service. Your private records are not stored on this device.':PRODUCTION_CANDIDATE?'Unpublished release candidate. Account management uses the authorized web service.':'Native development prototype. Production access, registration, recovery and account deletion are not enabled.'}</Text>
  </>;
}

function CommunityApp() {
  const {width,fontScale}=useWindowDimensions();
  const layout=layoutFor(width,fontScale);
  const [route,setRoute] = useState<Route>({tab:'home'});
  const [lowData,setLowData] = useState(false);
  const [accessMode,setAccessMode]=useState(false);
  const [accessPending,setAccessPending]=useState(false);
  const accessEntering=useRef(false);
  const [dashboard,setDashboard] = useState<Dashboard|null>(null);
  const [workspace,setWorkspace] = useState<Workspace|null>(null);
  const [signedIn,setSignedIn] = useState(false);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [foreground,setForeground] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  const userRef = useRef<User|null>(null);
  const libraryScrollRef = useRef<React.ComponentRef<typeof ScrollView>|null>(null);
  const returnToAcademyRef = useRef(false);
  const returnToLibraryRef = useRef(false);
  const returnToMindCheckRef = useRef(false);
  const busyRef = useRef(false);
  const closingRef = useRef<Promise<void> | null>(null);
  const closeFailed = useRef(false);
  const generation = useRef(createSessionGeneration()).current;

  const clearPrivate = useCallback((notice = '') => {
    generation.invalidate(); userRef.current=null; returnToAcademyRef.current=false; returnToLibraryRef.current=false; returnToMindCheckRef.current=false; setDashboard(null); setWorkspace(null); setSignedIn(false); setMessage(notice);
  },[generation]);
  const close = useCallback(async ()=>{
    if (!closingRef.current) closingRef.current=closeStageSession();
    const current=closingRef.current;
    try { await current; } catch { closeFailed.current=true;setMessage('Session data was hidden. Close and reopen the app before signing in again.'); }
    finally { if(closingRef.current===current) closingRef.current=null; }
  },[]);
  const logout = useCallback(async (notice = '')=>{
    clearPrivate(notice);
    await close();
  },[clearPrivate,close]);

  const openAccessMode=useCallback(async()=>{
    if(accessEntering.current||busyRef.current)return;
    accessEntering.current=true;setAccessPending(true);
    try{
      await logout('Native session cleared for Community Access Mode.');
      if(closeFailed.current){setRoute({tab:'account'});return;}
      if(AppState.currentState!=='active')return;
      setRoute({tab:'home'});setAccessMode(true);
    }finally{accessEntering.current=false;setAccessPending(false);}
  },[logout]);
  const exitAccessMode=useCallback(()=>{setRoute({tab:'home'});setAccessMode(false);},[]);

  const readPractice=useCallback(async(planId:string)=>{
    const user=userRef.current;
    if(!user||closingRef.current||closeFailed.current)throw new PlatformError('Sign in again.',401);
    const active=()=>userRef.current===user&&!closingRef.current&&!closeFailed.current&&AppState.currentState==='active';
    try{return await loadStageCorePractice(user,active,planId);}
    catch(error){if(active()&&error instanceof PlatformError&&(error.status===401||error.status===403))await logout(error.message);throw error;}
  },[logout]);
  const markPractice=useCallback(async(planId:string,id:string,marked:boolean)=>{
    const user=userRef.current;
    if(!user||closingRef.current||closeFailed.current)throw new PlatformError('Sign in again.',401);
    const active=()=>userRef.current===user&&!closingRef.current&&!closeFailed.current&&AppState.currentState==='active';
    try{return await setStageCorePractice(user,active,planId,id,marked);}
    catch(error){if(active()&&error instanceof PlatformError&&(error.status===401||error.status===403))await logout(error.message);throw error;}
  },[logout]);

  const readAcademy = useCallback(async (request:AcademyRequest)=>{
    const user=userRef.current;
    if(!user || closingRef.current || closeFailed.current)throw new PlatformError('Sign in again.',401);
    try {
      const result=await loadStageAcademy(user,request);
      if(userRef.current!==user)throw new PlatformError('Your session changed. Sign in again.',401);
      return result;
    } catch(error) {
      if(userRef.current===user&&error instanceof PlatformError&&(error.status===401||error.status===403))
        await logout(friendlyAuthError(error));
      throw error instanceof PlatformError ? error : new PlatformError(friendlyAuthError(error));
    }
  },[logout]);

  const readNativeLibrary=useCallback(async (request:LibraryRequest)=>{
    if(!STAGING_AUTH_ENABLED||closingRef.current||closeFailed.current)throw new PlatformError('Library pilot is unavailable.',403);
    const user=userRef.current;
    try{
      const result=user?await loadStageLibrary(user,request):await readLibrary(null,request);
      if(userRef.current!==user)throw new PlatformError('Session changed. Reopen the Library.',401);
      return result;
    }catch(error){
      if(user&&userRef.current===user&&error instanceof PlatformError&&error.status===401)await logout(error.message);
      throw error;
    }
  },[logout]);
  const openLibraryWeb=useCallback(async (id?:string)=>{
    if(id&&!/^[A-Za-z0-9_-]{1,120}$/.test(id))return;
    await logout('Native session cleared before opening the web library.');
    if(!closeFailed.current){
      const origin=STAGING_AUTH_ENABLED?'https://speakout-portal-staging.web.app':'https://speakoutmentalhealth.org';
      try{await Linking.openURL(origin+(id?'/book-details.html?id='+encodeURIComponent(id):'/e-library.html'));}catch{setMessage('Unable to open the web library.');}
    }
  },[logout]);
  const readNativeMindCheckStatus=useCallback(async ()=>{
    if(!STAGING_AUTH_ENABLED||closingRef.current||closeFailed.current)throw new PlatformError('MindCheck status preview is unavailable.',403);
    const user=userRef.current;
    if(!user)throw new PlatformError('Sign in again.',401);
    try{
      const result=await loadStageMindCheckStatus(user);
      if(userRef.current!==user)throw new PlatformError('Session changed. Check status again.',401);
      return result;
    }catch(error){
      if(userRef.current===user&&error instanceof PlatformError&&(error.status===401||error.status===403))await logout(error.message);
      throw error;
    }
  },[logout]);
  const openMindCheckWeb=useCallback(async (id:MindCheckJourney)=>{
    const url=mindCheckURL(id);
    if(!url)throw new Error('Unsupported MindCheck journey.');
    // No session, DOB, consent, or token is carried across to the independent browser service.
    await logout('Native session cleared before opening MindCheck.');
    if(closeFailed.current||AppState.currentState!=='active')throw new Error('MindCheck browser handoff unavailable.');
    await Linking.openURL(url);
  },[logout]);
  const openMediaWeb=useCallback(async (target:MediaTarget)=>{
    const url=target.kind==='episode'?episodeURL(target.id,STAGING_AUTH_ENABLED):target.kind==='age'?familyURL(target.age,STAGING_AUTH_ENABLED):target.kind==='link'?mediaURL(target.key,STAGING_AUTH_ENABLED):null;
    if(!url)throw new Error('Unsupported media destination.');
    // Browser playback retains the canonical service's controls; no account tokens or child records follow.
    await logout('Native session cleared before the browser media handoff.');
    if(closeFailed.current||AppState.currentState!=='active')throw new Error('Media browser handoff unavailable.');
    await Linking.openURL(url);
  },[logout]);
  const openCampusWeb=useCallback(async(target:CampusLink)=>{
    const url=campusWebURL(target,STAGING_AUTH_ENABLED);
    try{
      if(!url)throw new Error('Unsupported campus destination.');
      await logout('Native session cleared. Sign in separately in the browser for private records.');
      if(closeFailed.current||AppState.currentState!=='active')throw new Error('Browser handoff unavailable.');
      await Linking.openURL(url);
    }catch{setMessage('Could not open the campus in your browser.');}
  },[logout]);
  const openParticipationWeb=useCallback(async (target:ParticipationTarget)=>{
    const url=target.kind==='article'?articleURL(target.id,STAGING_AUTH_ENABLED):target.kind==='link'?participationURL(target.key,STAGING_AUTH_ENABLED):null;
    if(!url)throw new Error('Unsupported participation destination.');
    await logout('Native session cleared before opening the existing browser service.');
    if(closeFailed.current||AppState.currentState!=='active')throw new Error('Browser handoff unavailable.');
    await Linking.openURL(url);
  },[logout]);
  const load = useCallback(async (credentials?: {email:string,password:string})=>{
    if (busyRef.current || closingRef.current || accessEntering.current) return;
    if (closeFailed.current) { setMessage('Restart this app before signing in.');return; }
    if (!credentials && !userRef.current) return;
    busyRef.current=true; setBusy(true); setMessage(''); setDashboard(null); setWorkspace(null);
    const attempt=generation.next();
    try {
      const user=credentials ? await openStageSession(credentials.email,credentials.password) : userRef.current!;
      if (!generation.isCurrent(attempt)) { await close(); return; }
      const result=await loadStageWorkspace(user);
      if (!generation.isCurrent(attempt)) { await close(); return; }
      userRef.current=user;
      setDashboard(result.dashboard);setWorkspace(result.workspace);setSignedIn(true);
      const returnToAcademy=returnToAcademyRef.current;returnToAcademyRef.current=false;
      const returnToLibrary=returnToLibraryRef.current;returnToLibraryRef.current=false;
      const returnToMindCheck=returnToMindCheckRef.current;returnToMindCheckRef.current=false;
      setRoute(returnToMindCheck?{tab:'explore',department:'wellbeing',mindcheck:'hub'}:returnToLibrary?{tab:'explore',department:'library',library:'native'}:returnToAcademy?{tab:'explore',department:'academy',academy:'protected'}:{tab:result.workspace.role==='student'?'passport':'account'});
    } catch(error) {
      if (generation.isCurrent(attempt)) {
        clearPrivate(friendlyAuthError(error));
        setRoute({tab:'account'});
      }
      await close();
    } finally {busyRef.current=false;setBusy(false);}
  },[generation,clearPrivate,close]);

  const openWorkspace = useCallback(async ()=>{
    const user=userRef.current;
    if (!user || !workspace || busyRef.current || closingRef.current || closeFailed.current) return;
    busyRef.current=true;setBusy(true);setMessage('');
    const attempt=generation.next();
    try {
      const fresh=await loadStageRole(user);
      if (!generation.isCurrent(attempt)) return;
      if (fresh.role!==workspace.role) throw new PlatformError('Your account role changed. Sign in again.',403);
      const url=PRODUCTION_CANDIDATE?productionWorkspaceURL(fresh.role):stagingWorkspaceURL(fresh.role);
      // Clear the native session before any external browser is opened.
      await logout('Mobile session cleared. Sign in on the protected web dashboard.');
      if (!closeFailed.current && AppState.currentState==='active') await Linking.openURL(url);
    } catch(error) {
      if (generation.isCurrent(attempt)) await logout(friendlyAuthError(error));
      else if (userRef.current===null) setMessage('Could not open the browser dashboard. Sign in again when ready.');
    } finally {busyRef.current=false;setBusy(false);}
  },[generation,logout,workspace]);

  // Long foreground sessions recheck approval and role. No privileged role records are fetched.
  useEffect(()=>{
    if (!signedIn || !foreground || !workspace) return;
    const timer=setInterval(()=>{
      if (busyRef.current || closingRef.current || !userRef.current) return;
      const attempt=generation.next(), user=userRef.current;
      void loadStageRole(user).then(fresh=>{
        if (generation.isCurrent(attempt) && fresh.role!==workspace.role)
          void logout('Your account role changed. Sign in again.');
      }).catch(()=>{
        if (generation.isCurrent(attempt)) void logout('Could not verify your approved account. Sign in again.');
      });
    },60_000);
    return ()=>clearInterval(timer);
  },[generation,logout,signedIn,foreground,workspace]);

  useEffect(()=>{
    const handle=(url:string)=>{const next=parseDepartmentLink(url,PRODUCTION_STORE_RELEASE?'speakout-community':PRODUCTION_CANDIDATE?'speakout-community-candidate':'speakout-community-dev');if(next)setRoute(next);};
    Linking.getInitialURL().then(url=>{if(url)handle(url);}).catch(()=>{});
    const links=Linking.addEventListener('url',({url})=>handle(url));
    const app=AppState.addEventListener('change',state=>{
      setForeground(state==='active');
      if(state==='background') {
        void logout('Shared-device session cleared. Sign in again when needed.');
        setRoute({tab:'home'});
      }
    });
    return ()=>{links.remove();app.remove();generation.invalidate();void closeStageSession().catch(()=>{});};
  },[generation,logout]);
  useEffect(()=>{
    if(accessMode)return;
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{
      if(route.participation){setRoute({tab:'explore',department:route.department});return true;}
      if(route.media){setRoute(route.department==='media'&&route.media==='kids'?{tab:'explore',department:'media',media:'studio'}:{tab:'explore',department:route.department});return true;}
      if(route.department==='wellbeing'&&route.mindcheck){setRoute({tab:'explore',department:'wellbeing'});return true;}
      if(route.department==='library'&&route.library){setRoute({tab:'explore',department:'library'});return true;}
      if(route.department==='academy'&&route.academy){setRoute({tab:'explore',department:'academy'});return true;}
      if(route.department&&route.activity==='learning-catalog'&&route.pack){setRoute({...route,pack:undefined});return true;}
      if(route.department&&route.activity){setRoute({tab:'explore',department:route.department,view:route.view});return true;}
      if(route.department){setRoute({tab:'explore',view:route.view});return true;}
      if(route.tab!=='home'){setRoute({tab:'home'});return true;}
      return false;
    });
    return ()=>back.remove();
  },[route,accessMode]);

  const renderNav=(rail:boolean)=><View style={rail?s.rail:ios?s.navGlass:s.navAndroid}>
      {rail&&<Text style={s.railLabel}>COMMUNITY</Text>}
      {TABS.map(tab=><Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{selected:route.tab===tab.id}} accessibilityLabel={tab.name}
        onPress={()=>setRoute({tab:tab.id})} style={({pressed})=>[s.navItem,rail&&s.railItem,route.tab===tab.id&&(rail?s.railActive:ios?s.navActiveIOS:s.navActiveAndroid),pressed&&s.pressed]}>
        <View style={[s.navIconWrap,route.tab===tab.id&&!ios&&!rail&&s.androidIconActive]}><NavIcon type={tab.id} active={route.tab===tab.id}/></View>
        <Text style={[s.navText,rail&&s.railText,route.tab===tab.id&&s.navSelected]}>{tab.name}</Text>
      </Pressable>)}
      {rail&&<View style={s.railFoot}><Text style={s.caption}>{PRODUCTION_STORE_RELEASE?'SpeakOut Community':PRODUCTION_CANDIDATE?'Release candidate':'Development preview'}</Text><Text style={s.caption}>Shared-device privacy</Text></View>}
    </View>;
  if(accessMode)return <SafeAreaView style={s.safe} edges={['top','bottom','left','right']}><StatusBar style="dark"/>{foreground?<CommunityAccess onExit={exitAccessMode}/>:<View style={s.privacyCover}><Text style={s.h2}>SpeakOut Community</Text><Text style={s.body}>Public guest view paused.</Text></View>}</SafeAreaView>;
  return <SafeAreaView style={s.safe} edges={['top','bottom','left','right']}>
    <StatusBar style="dark"/>
    <View style={[s.header,ios&&s.headerIOS]}>
      <View style={s.brand}>
        <View style={s.brandMark}><Image source={require('./assets/logo.png')} style={s.brandImage} contentFit="contain" accessible={false}/></View>
        <View><Text style={s.brandName}>Speak<Text style={{color:colors.blue}}>Out</Text></Text><Text style={s.brandSmall}>COMMUNITY</Text></View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Open account" onPress={()=>setRoute({tab:'account'})} style={({pressed})=>[s.accountChip,pressed&&s.pressed]}><View style={[s.statusDot,signedIn&&{backgroundColor:colors.green}]}/><Text style={s.accountChipText}>{PRODUCTION_STORE_RELEASE?(signedIn?'Account':'Visitor'):PRODUCTION_CANDIDATE?(signedIn?'Account':'Candidate'):(signedIn?'Staging':'Development')}</Text></Pressable>
    </View>
    <View style={[s.shell,layout.rail&&s.shellWide]}>
      {layout.rail&&renderNav(true)}
      {!foreground ? <View style={s.privacyCover}><Text style={s.h2}>SpeakOut Community</Text><Text style={s.body}>Private information is hidden.</Text></View> :
        <ScrollView ref={libraryScrollRef} style={s.scrollOuter} key={route.tab+(route.department||'')+(route.activity||'')+(route.pack||'')+(route.academy||'')+(route.library||'')+(route.mindcheck||'')+(route.media||'')+(route.participation||'')} keyboardShouldPersistTaps="handled" contentContainerStyle={[s.scroll,{paddingHorizontal:layout.gutter}]}>
          {route.tab==='home'&&<Home route={setRoute} lowData={lowData} workspace={workspace} onAccessMode={()=>void openAccessMode()} accessBusy={busy||accessPending}/>}
          {route.tab==='explore'&&route.department==='academy'&&route.academy==='protected'&&<AcademyLearning enabled={STAGING_AUTH_ENABLED} approved={signedIn&&!!workspace} read={readAcademy} onBack={()=>setRoute({tab:'explore',department:'academy'})} onAccount={()=>{returnToMindCheckRef.current=false;returnToLibraryRef.current=false;returnToAcademyRef.current=true;setRoute({tab:'account'});}}/>}
          {route.tab==='explore'&&route.department==='library'&&route.library==='native'&&<LibraryLearning enabled={STAGING_AUTH_ENABLED} approved={signedIn&&!!workspace} lowData={lowData} scrollTop={()=>libraryScrollRef.current?.scrollTo({y:0,animated:false})} read={readNativeLibrary} onBack={()=>setRoute({tab:'explore',department:'library'})} onAccount={()=>{returnToMindCheckRef.current=false;returnToAcademyRef.current=false;returnToLibraryRef.current=true;setRoute({tab:'account'});}} onWebBook={id=>void openLibraryWeb(id)}/>}
          {route.tab==='explore'&&route.department==='wellbeing'&&route.mindcheck==='hub'&&<MindCheckHub enabled={STAGING_AUTH_ENABLED} approved={signedIn&&!!workspace} lowData={lowData} readStatus={readNativeMindCheckStatus} onOpen={openMindCheckWeb} onBack={()=>setRoute({tab:'explore',department:'wellbeing'})} onAccount={()=>{returnToAcademyRef.current=false;returnToLibraryRef.current=false;returnToMindCheckRef.current=true;setRoute({tab:'account'});}}/>}
          {route.tab==='explore'&&route.media&&<MediaCentre mode={route.media} stage={STAGING_AUTH_ENABLED} lowData={lowData} onOpen={openMediaWeb} onBack={()=>setRoute(route.department==='media'&&route.media==='kids'?{tab:'explore',department:'media',media:'studio'}:{tab:'explore',department:route.department})} backLabel={route.department==='media'&&route.media==='kids'?'Media Centre':undefined} onKids={()=>setRoute({tab:'explore',department:'media',media:'kids'})}/>}
          {route.tab==='explore'&&route.participation&&<ParticipationHub mode={route.participation} stage={STAGING_AUTH_ENABLED} lowData={lowData} onOpen={openParticipationWeb} onBack={()=>setRoute({tab:'explore',department:route.department})} onMindCheck={()=>setRoute({tab:'explore',department:'wellbeing',mindcheck:'hub'})} onAccount={()=>{returnToAcademyRef.current=false;returnToLibraryRef.current=false;returnToMindCheckRef.current=false;setRoute({tab:'account'});}}/>}
          {route.tab==='explore'&&!route.academy&&!route.library&&!route.mindcheck&&!route.media&&!route.participation&&<Explore open={department=>setRoute({tab:'explore',department,view:route.view})} selected={route.department} back={()=>setRoute({tab:'explore',view:route.view})} lowData={lowData} campus={route.view==='campus'} setCampus={value=>setRoute({tab:'explore',view:value?'campus':undefined})} activity={route.activity} pack={route.pack} openPack={id=>{if(route.department&&route.activity==='learning-catalog'&&isActivityAllowed(route.department,'learning-catalog')&&offlinePack(id,route.department==='children'))setRoute({...route,pack:id});}} closePack={()=>setRoute({...route,pack:undefined})} openActivity={activity=>{if(route.department&&isActivityAllowed(route.department,activity))setRoute({...route,activity,pack:undefined});}} backActivity={()=>setRoute({tab:'explore',department:route.department,view:route.view})} openAcademy={()=>setRoute({tab:'explore',department:'academy',academy:'protected'})} openLibrary={()=>setRoute({tab:'explore',department:'library',library:'native'})} openMindCheck={()=>setRoute({tab:'explore',department:'wellbeing',mindcheck:'hub'})} openMedia={()=>setRoute({tab:'explore',department:'media',media:'studio'})} openKids={()=>setRoute({tab:'explore',department:route.department==='media'?'media':'children',media:'kids'})} openParticipation={mode=>setRoute({tab:'explore',department:mode,participation:mode})} openCampusWeb={target=>void openCampusWeb(target)}/>}
          {route.tab==='passport'&&<Passport dashboard={dashboard} workspace={workspace} busy={busy} message={message} goAccount={()=>setRoute({tab:'account'})} onRefresh={()=>void load()} openClassroom={()=>void openCampusWeb('classroom')} readPractice={readPractice} markPractice={markPractice}/>}
          {route.tab==='account'&&<Account busy={busy} signedIn={signedIn} workspace={workspace} openWorkspace={()=>void openWorkspace()} openDepartment={department=>setRoute({tab:'explore',department})} openPassport={()=>setRoute({tab:'passport'})} openAccountWeb={()=>void openCampusWeb('account')} openDeletionPilot={()=>void openCampusWeb('account-deletion-pilot')} login={(email,password)=>void load({email,password})} logout={()=>void logout('Signed out. Private records cleared.')} message={message} lowData={lowData} setLowData={setLowData} onAccessMode={()=>void openAccessMode()} accessBusy={accessPending}/>}
        </ScrollView>}
    </View>
    {!layout.rail&&renderNav(false)}
  </SafeAreaView>;
}
export default function App() { return <SafeAreaProvider><CommunityApp/></SafeAreaProvider>; }

const s=StyleSheet.create({
  safe:{flex:1,backgroundColor:colors.paper},shell:{flex:1},shellWide:{flexDirection:'row'},scrollOuter:{flex:1},
  header:{minHeight:72,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:18,paddingVertical:10,gap:10,backgroundColor:colors.white,borderBottomWidth:1,borderColor:colors.line},
  headerIOS:{backgroundColor:'rgba(255,255,255,0.9)'},brand:{flexDirection:'row',alignItems:'center',gap:9,flexShrink:1},
  brandMark:{width:46,height:46,borderRadius:15,backgroundColor:colors.white,borderWidth:1,borderColor:colors.line,overflow:'hidden',alignItems:'center',justifyContent:'center'},brandImage:{width:42,height:42},
  brandName:{fontSize:24,fontWeight:'800',color:colors.ink,letterSpacing:-1.2},brandSmall:{fontSize:9,fontWeight:'800',letterSpacing:2.7,color:colors.muted},
  accountChip:{flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:10,paddingVertical:10,borderRadius:22,backgroundColor:colors.softGold,minHeight:44},accountChipText:{fontSize:11,fontWeight:'700',color:'#684410'},statusDot:{width:7,height:7,borderRadius:4,backgroundColor:'#B4822C'},
  scroll:{width:'100%',maxWidth:1210,alignSelf:'center',paddingTop:21,paddingBottom:32,gap:17},homeIntro:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12},flexCopy:{flex:1,gap:4,flexShrink:1},searchButton:{width:49,height:49,borderRadius:20,backgroundColor:colors.white,borderWidth:1,borderColor:colors.line,alignItems:'center',justifyContent:'center'},searchLens:{width:16,height:16,borderWidth:2,borderColor:colors.blue,borderRadius:9,marginRight:4,marginBottom:4},searchHandle:{position:'absolute',width:9,height:2,backgroundColor:colors.blue,borderRadius:2,transform:[{rotate:'45deg'}],top:'59%',left:'57%'},
  hero:{backgroundColor:colors.navy,borderRadius:28,overflow:'hidden'},heroWide:{flexDirection:'row-reverse',minHeight:290},heroImage:{width:'100%',height:204},heroImageWide:{width:'48%',height:'100%',minHeight:290},heroContent:{padding:24,gap:12},heroContentWide:{flex:1,justifyContent:'center',padding:30},
  eyebrow:{fontSize:11,letterSpacing:1.6,fontWeight:'800',color:colors.gold},eyebrowDark:{fontSize:11,letterSpacing:1.3,fontWeight:'800',color:colors.blue},overline:{fontSize:10,letterSpacing:1.5,fontWeight:'800',color:colors.blue},
  heroTitle:{fontSize:34,fontWeight:'800',color:colors.white,letterSpacing:-1.2,lineHeight:40},heroBody:{fontSize:15,lineHeight:23,color:'#DCE8F5'},heroButton:{backgroundColor:colors.gold,borderRadius:17,padding:15,alignSelf:'flex-start',minHeight:48},heroButtonText:{color:colors.deep,fontSize:15,fontWeight:'800'},
  heading:{gap:6,marginBottom:3},h1:{fontSize:32,fontWeight:'800',letterSpacing:-1.2,color:colors.ink,lineHeight:39},h2:{fontSize:20,fontWeight:'800',color:colors.ink,letterSpacing:-0.5},body:{fontSize:15,lineHeight:24,color:colors.muted},caption:{fontSize:13,lineHeight:19,color:colors.muted},sectionHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,marginTop:7},link:{fontSize:14,fontWeight:'800',color:colors.blue},textButton:{minHeight:44,justifyContent:'center',paddingHorizontal:7},pressed:{opacity:0.76},
  featureGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:13},featureCard:{backgroundColor:colors.white,borderRadius:22,overflow:'hidden',borderWidth:1,borderColor:colors.line,flex:1},featurePhotoWrap:{height:100,backgroundColor:colors.softBlue},featurePhoto:{width:'100%',height:'100%'},floatingSymbol:{position:'absolute',bottom:7,left:8,borderRadius:14,backgroundColor:colors.white},featureVisual:{minHeight:81,padding:12,flexDirection:'row',justifyContent:'space-between',alignItems:'center'},featureArrow:{fontSize:23,fontWeight:'800'},featureCopy:{padding:13,gap:6,flex:1},featureLink:{color:colors.blue,fontSize:12,fontWeight:'800',marginTop:3},
  place:{minHeight:78,flexDirection:'row',alignItems:'center',gap:12,padding:13,borderWidth:1,borderColor:colors.line,borderRadius:18,backgroundColor:colors.white},placeTitle:{fontSize:16,lineHeight:21,fontWeight:'800',color:colors.ink},symbolTile:{width:43,height:43,alignItems:'center',justifyContent:'center',backgroundColor:colors.softBlue,borderRadius:14},symbolBig:{width:53,height:53,borderRadius:18},symbol:{fontSize:24,fontWeight:'700'},symbolLarge:{fontSize:29},chevron:{color:colors.blue,fontSize:26,fontWeight:'600'},journeyGrid:{gap:12},journeyWide:{flexDirection:'row'},journeyCard:{flex:1,flexDirection:'row',alignItems:'center',gap:11,padding:18,borderRadius:23,borderWidth:1,borderColor:colors.line},passportTeaser:{backgroundColor:colors.softGold},campusTeaser:{backgroundColor:colors.softGreen},journeyMark:{width:48,height:48,borderRadius:16,backgroundColor:'rgba(255,255,255,.82)',alignItems:'center',justifyContent:'center'},campusMark:{width:48,height:48,borderRadius:16,backgroundColor:colors.white,alignItems:'center',justifyContent:'center'},campusMarkText:{fontSize:26,color:colors.green,fontWeight:'800'},
  panel:{backgroundColor:colors.white,borderWidth:1,borderColor:colors.line,padding:20,borderRadius:22,gap:12},campusPanel:{backgroundColor:colors.softGreen},segment:{flexDirection:'row',backgroundColor:'#E0E9F3',padding:5,borderRadius:20,gap:2},segmentItem:{flex:1,minHeight:48,alignItems:'center',justifyContent:'center',padding:8,borderRadius:15},segmentActive:{backgroundColor:colors.white},segmentText:{fontSize:14,color:colors.muted,fontWeight:'700'},segmentSelected:{color:colors.navy},
  input:{borderWidth:1,borderColor:'#B8CBD8',backgroundColor:colors.white,borderRadius:15,padding:14,fontSize:16,color:colors.ink,minHeight:52},searchField:{flexDirection:'row',alignItems:'center',borderRadius:17,backgroundColor:colors.white,borderWidth:1,borderColor:colors.line,paddingHorizontal:13,gap:9,minHeight:54},miniSearch:{width:26,height:26,justifyContent:'center',alignItems:'center'},searchInput:{flex:1,fontSize:16,color:colors.ink,paddingVertical:12},filterRow:{flexDirection:'row',flexWrap:'wrap',gap:8},filter:{backgroundColor:colors.white,borderRadius:20,borderColor:colors.line,borderWidth:1,minHeight:44,paddingHorizontal:13,justifyContent:'center'},filterActive:{backgroundColor:colors.navy,borderColor:colors.navy},filterText:{color:colors.ink,fontWeight:'700',fontSize:13},filterTextActive:{color:colors.white},
  zone:{borderRadius:22,padding:13,gap:12,backgroundColor:'#EAF0F6'},zoneHeading:{flexDirection:'row',alignItems:'center',gap:8},zoneDot:{width:9,height:9,borderRadius:5},zoneContent:{gap:9},zoneGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between'},detailHero:{backgroundColor:colors.navy,borderRadius:26,overflow:'hidden'},detailPhoto:{height:220,width:'100%'},detailContent:{padding:24,gap:12},
  detailHeroWide:{flexDirection:'row-reverse',minHeight:250},detailPhotoWide:{width:'44%',height:'100%',minHeight:250},detailContentWide:{flex:1,justifyContent:'center',padding:30},detailIdentity:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:10},detailZone:{fontSize:12,fontWeight:'800',paddingHorizontal:12,paddingVertical:8,borderRadius:18},detailGrid:{gap:12},detailGridWide:{flexDirection:'row',alignItems:'stretch'},servicePanel:{gap:14},servicePanelWide:{flex:1.3},facilityPanel:{justifyContent:'center',gap:10},facilityPanelWide:{flex:1},back:{minHeight:44,justifyContent:'center'},
  action:{minHeight:50,borderRadius:16,alignItems:'center',justifyContent:'center',padding:14},actionPrimary:{backgroundColor:colors.blue},actionSecondary:{backgroundColor:colors.softBlue,borderWidth:1,borderColor:'#CEDFEA'},actionText:{fontSize:15,fontWeight:'800',color:colors.white,textAlign:'center'},fieldLabel:{fontSize:14,fontWeight:'700',color:colors.ink},setting:{flexDirection:'row',alignItems:'center',gap:12},error:{color:colors.error,fontSize:15,lineHeight:22},
  passportBanner:{flexDirection:'row',alignItems:'center',gap:17,padding:22,borderRadius:27,backgroundColor:colors.navy},passportIcon:{width:68,height:68,backgroundColor:colors.gold,borderRadius:22,alignItems:'center',justifyContent:'center'},bannerTitle:{fontSize:25,fontWeight:'800',color:colors.white,letterSpacing:-.6},statRow:{flexDirection:'row',flexWrap:'wrap',gap:8},stat:{flexGrow:1,flexBasis:94,backgroundColor:colors.white,borderRadius:19,padding:16,borderWidth:1,borderColor:colors.line,gap:4},statNumber:{fontSize:30,fontWeight:'800',color:colors.blue},progressBar:{height:9,borderRadius:5,backgroundColor:'#DCE8EF',overflow:'hidden'},progressFill:{height:9,backgroundColor:colors.green,borderRadius:5},
  privacyCover:{flex:1,justifyContent:'center',alignItems:'center',gap:12,padding:20},
  navAndroid:{flexDirection:'row',alignItems:'center',justifyContent:'space-evenly',backgroundColor:colors.white,paddingVertical:8,paddingHorizontal:8,borderTopWidth:1,borderColor:colors.line,gap:3},
  navGlass:{flexDirection:'row',alignItems:'center',justifyContent:'space-evenly',backgroundColor:'rgba(255,255,255,0.94)',marginHorizontal:13,marginBottom:5,padding:6,borderRadius:28,borderWidth:1,borderColor:'#D9E5F1',shadowColor:'#092544',shadowOpacity:.13,shadowRadius:18,shadowOffset:{width:0,height:5},gap:3},
  navItem:{flex:1,minHeight:59,borderRadius:23,alignItems:'center',justifyContent:'center',gap:3,paddingVertical:3},navIconWrap:{width:51,height:29,alignItems:'center',justifyContent:'center',borderRadius:16},navActiveIOS:{backgroundColor:'rgba(220,235,250,.7)'},navActiveAndroid:{backgroundColor:colors.white},androidIconActive:{backgroundColor:'#D9E9FC'},navText:{fontSize:11,color:colors.muted,fontWeight:'700',textAlign:'center'},navSelected:{color:colors.blue,fontWeight:'800'},
  rail:{width:228,paddingHorizontal:15,paddingVertical:24,borderRightWidth:1,borderColor:colors.line,backgroundColor:colors.white,gap:8},railLabel:{fontSize:10,fontWeight:'800',letterSpacing:1.4,color:colors.muted,paddingLeft:13,marginBottom:13},railItem:{flex:0,flexDirection:'row',alignItems:'center',justifyContent:'flex-start',gap:6,minHeight:54,padding:9,borderRadius:17},railText:{fontSize:15,textAlign:'left'},railActive:{backgroundColor:colors.softBlue},railFoot:{marginTop:'auto',padding:10,gap:6},
  navIcon:{width:25,height:26,alignItems:'center',justifyContent:'center'},roof:{width:14,height:14,borderTopWidth:2,borderLeftWidth:2,position:'absolute',top:3,transform:[{rotate:'45deg'}],borderRadius:1},house:{width:17,height:14,borderWidth:2,borderTopWidth:0,position:'absolute',top:10,borderBottomLeftRadius:3,borderBottomRightRadius:3,alignItems:'center',justifyContent:'flex-end'},door:{height:6,width:4,borderTopLeftRadius:2,borderTopRightRadius:2},compass:{width:21,height:21,borderWidth:2,borderRadius:12},needle:{position:'absolute',width:4,height:13,borderRadius:2,transform:[{rotate:'40deg'}]},needleDot:{width:3,height:3,borderRadius:2,position:'absolute'},bookIcon:{width:18,height:22,borderWidth:2,borderRadius:4,justifyContent:'center',alignItems:'center',gap:4},bookLine:{width:10,height:2,borderRadius:1},personHead:{width:9,height:9,borderWidth:2,borderRadius:6,position:'absolute',top:2},personBody:{width:20,height:11,borderWidth:2,borderRadius:7,position:'absolute',top:13},
});

