import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Image } from 'expo-image';
import type { User } from 'firebase/auth';
import { DEPARTMENTS, departmentById, departmentWebUrl, DIRECTORY_VERSION, parseDepartmentLink, type Department, type DepartmentId, type Route, type Tab } from './src/community';
import { closeStageSession, friendlyAuthError, loadLearning, openStageSession, STAGING_AUTH_ENABLED } from './src/firebase-client';
import { type Dashboard } from './src/platform';
import { createSessionGeneration } from './src/session-generation';

const colors = { ink: '#102B43', navy: '#09233B', blue: '#184C77', paper: '#F5F7F8', white: '#FFFFFF', muted: '#53677A', line: '#D9E3E9', gold: '#F1BD58', softGold: '#FFF1D2', green: '#24765F', softGreen: '#E4F4EE' };
const TABS: { id: Tab; name: string; symbol: string }[] = [
  { id: 'home', name: 'Home', symbol: '⌂' }, { id: 'explore', name: 'Explore', symbol: '⊞' },
  { id: 'passport', name: 'Passport', symbol: '▤' }, { id: 'account', name: 'Account', symbol: '○' }
];
const zones = ['Welcome', 'Learning', 'Care & wellbeing', 'Community'] as const;

function Action({ title, onPress, secondary = false, disabled = false }: { title: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.action, secondary ? s.actionSecondary : s.actionPrimary, (pressed || disabled) && { opacity: 0.65 }]}>
    <Text style={[s.actionText, secondary && { color: colors.navy }]}>{title}</Text>
  </Pressable>;
}

function Heading({ title, subtitle }: { title: string; subtitle?: string }) {
  return <View style={s.heading}><Text accessibilityRole="header" style={s.h1}>{title}</Text>{subtitle && <Text style={s.body}>{subtitle}</Text>}</View>;
}

function PlaceCard({ item, open, facility = false }: { item: Department; open: () => void; facility?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={item.title + ', ' + (facility ? item.facility : item.subtitle)}
    style={({ pressed }) => [s.place, pressed && { backgroundColor: '#EDF4F7' }]} onPress={open}>
    <View style={[s.symbolTile, item.zone === 'Care & wellbeing' && { backgroundColor: colors.softGreen }]}><Text style={s.symbol}>{item.symbol}</Text></View>
    <View style={{ flex: 1, gap: 3 }}><Text style={s.placeTitle}>{facility ? item.facility : item.title}</Text><Text style={s.caption}>{facility ? item.title : item.subtitle}</Text></View>
    <Text style={s.chevron}>›</Text>
  </Pressable>;
}

function Home({ route, lowData }: { route: (route: Route) => void; lowData: boolean }) {
  return <>
    <View style={s.hero}>
      {!lowData && <Image source={require('./assets/community.webp')} style={s.heroImage} contentFit="cover" accessibilityLabel="SpeakOut community outreach illustration" />}
      <View style={s.heroContent}>
        <Text style={s.eyebrow}>YOUR COMMUNITY</Text>
        <Text accessibilityRole="header" style={s.heroTitle}>A place to belong, learn and thrive.</Text>
        <Text style={s.heroBody}>Explore education, wellbeing, resources and opportunities for everyone.</Text>
        <Pressable accessibilityRole="button" onPress={() => route({ tab: 'explore' })} style={({pressed}) => [s.heroButton, pressed && { opacity: 0.75 }]}>
          <Text style={s.heroButtonText}>Explore the community  ›</Text>
        </Pressable>
      </View>
    </View>
    <View style={s.sectionHeader}><Text accessibilityRole="header" style={s.h2}>Explore departments</Text><Pressable accessibilityRole="button" onPress={() => route({ tab: 'explore' })} hitSlop={8}><Text style={s.link}>View all</Text></Pressable></View>
    {DEPARTMENTS.filter(item => ['academy','library','wellbeing','media'].includes(item.id)).map(item =>
      <PlaceCard key={item.id} item={item} open={() => route({ tab: 'explore', department: item.id })}/>)}
    <Pressable accessibilityRole="button" onPress={() => route({ tab: 'passport' })} style={({pressed}) => [s.passportTeaser, pressed && {opacity: 0.75}]}>
      <View style={{flex:1, gap:6}}><Text style={s.eyebrowDark}>SPEAKOUT PASSPORT</Text><Text style={s.h2}>Your learning journey</Text><Text style={s.body}>View your approved learning records and achievements.</Text></View><Text style={s.chevron}>›</Text>
    </Pressable>
  </>;
}

function Explore({ open, selected, back }: { open: (id: DepartmentId) => void; selected?: DepartmentId; back: () => void }) {
  const [query, setQuery] = useState('');
  const [campus, setCampus] = useState(false);
  const [error, setError] = useState('');
  const department = selected ? departmentById(selected) : undefined;
  const { width } = useWindowDimensions();
  if (department && selected) return <>
    <Pressable accessibilityRole="button" onPress={back} style={s.back}><Text style={s.link}>‹  All departments</Text></Pressable>
    <View style={s.detailHero}>
      <View style={s.largeSymbol}><Text style={s.largeSymbolText}>{department.symbol}</Text></View>
      <Text style={s.eyebrow}>{department.zone.toUpperCase()}</Text>
      <Text accessibilityRole="header" style={s.heroTitle}>{department.title}</Text>
      <Text style={s.heroBody}>{department.subtitle}</Text>
    </View>
    <View style={s.panel}><Text style={s.h2}>Explore</Text><Text style={s.body}>{department.purpose}</Text>
      {departmentWebUrl(selected) && <Action title="Open existing service in browser" onPress={() => {
        const url = departmentWebUrl(selected);
        setError('');
        if (url) Linking.openURL(url).catch(() => setError('Unable to open your browser.'));
      }}/>}
      {department.web && <Text style={s.caption}>Browser access uses its own session and existing permissions. This app never sends your sign-in token to the browser.</Text>}
      {!!error && <Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}
    </View>
    <View style={s.panel}><Text style={s.eyebrowDark}>FUTURE PHYSICAL COMMUNITY</Text><Text style={s.h2}>{department.facility}</Text><Text style={s.body}>Conceptual facility. The campus is a planning vision, not a currently available venue.</Text></View>
  </>;
  const results = DEPARTMENTS.filter(item => (item.title + ' ' + item.subtitle + ' ' + item.facility).toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <Heading title="Explore SpeakOut" subtitle="Find the department you need, with or without immersive navigation."/>
    <View style={s.segment}>
      {[false, true].map(value => <Pressable accessibilityRole="button" accessibilityState={{ selected: campus === value }} key={String(value)}
        onPress={() => setCampus(value)} style={[s.segmentItem, campus === value && s.segmentActive]}><Text style={[s.segmentText, campus === value && s.segmentSelected]}>{value ? 'Campus vision' : 'Directory'}</Text></Pressable>)}
    </View>
    {campus && <View style={[s.panel, { backgroundColor: colors.softGreen }]}><Text style={s.h2}>Future campus</Text><Text style={s.body}>Concept layout by function. No land, building, site or construction availability is implied.</Text></View>}
    <TextInput placeholder="Search departments" accessibilityLabel="Search departments" placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} autoCapitalize="none" style={s.input}/>
    {results.length === 0 ? <View style={s.panel}><Text style={s.body}>No matching departments. Try another search.</Text></View> : campus ?
      zones.map(zone => {
        const places = results.filter(item => item.zone === zone);
        return places.length ? <View key={zone} style={s.zone}><Text accessibilityRole="header" style={s.h2}>{zone}</Text>
          <View style={[s.zoneContent, width > 700 && { flexDirection:'row', flexWrap:'wrap' }]}>{places.map(item => <View key={item.id} style={width > 700 ? {width:'48%'} : undefined}><PlaceCard item={item} facility open={() => open(item.id)}/></View>)}</View>
        </View> : null;
      }) : results.map(item => <PlaceCard key={item.id} item={item} open={() => open(item.id)}/>)}
  </>;
}

function Passport({ dashboard, busy, message, goAccount, onRefresh }: { dashboard: Dashboard | null; busy: boolean; message: string; goAccount: () => void; onRefresh: () => void }) {
  return <>
    <Heading title="SpeakOut Passport" subtitle="Your learning progress and provider credentials stay connected to your approved SpeakOut identity."/>
    {!dashboard && busy ? <View style={s.panel}><ActivityIndicator color={colors.blue}/><Text style={s.body}>Loading shared learning records…</Text></View> : !dashboard ? <View style={s.panel}><Text style={s.h2}>Your records are private</Text><Text style={s.body}>Sign in with an authorized synthetic staging student account to view shared learning records in this pilot.</Text>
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
      {dashboard.certificates.map((item,index)=><View key={index} style={s.panel}><Text style={s.placeTitle}>{item.title}</Text><Text style={s.caption}>{item.issuer} · {item.status.replaceAll('_',' ')}</Text></View>)}
      <Text accessibilityRole="header" style={s.h2}>Provider credentials</Text>
      {dashboard.credentials.length === 0 && <Text style={s.body}>No provider credentials returned.</Text>}
      {dashboard.credentials.map((item,index)=><View key={index} style={s.panel}><Text style={s.placeTitle}>{item.title}</Text><Text style={s.caption}>{item.issuer} · {item.status.replaceAll('_',' ')}</Text></View>)}
      <Text style={s.caption}>Only existing server records are shown. Verification does not grant professional licensure. Sharing and editing are not enabled in this pilot.</Text>
    </>}
  </>;
}

function Account({ busy, signedIn, login, logout, message, lowData, setLowData }: {
  busy: boolean; signedIn: boolean; login: (email:string,password:string)=>void; logout:()=>void; message:string; lowData:boolean; setLowData:(b:boolean)=>void;
}) {
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [consent,setConsent]=useState(false);
  useEffect(()=>{ if(signedIn){setEmail(''); setPassword('');setConsent(false);} },[signedIn]);
  const canLogin = !busy && consent && email.trim().includes('@') && password.length > 0;
  return <>
    <Heading title="Account" subtitle="One SpeakOut identity across future clients."/>
    <View style={s.panel}>
      <Text style={s.eyebrowDark}>DEVELOPMENT BUILD · STAGING ONLY</Text>
      {signedIn ? <><Text style={s.h2}>Learning account connected</Text><Text style={s.body}>Private records are available only during this session.</Text><Action title="Sign out" onPress={logout} secondary disabled={busy}/></> :
      STAGING_AUTH_ENABLED ? <>
        <Text style={s.h2}>Student account sign-in</Text>
        <Text style={s.body}>Only authorized synthetic staging student credentials. Do not enter a real member account.</Text>
        <Text style={s.fieldLabel}>Email address</Text><TextInput accessibilityLabel="Staging email address" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" value={email} onChangeText={setEmail} style={s.input} editable={!busy}/>
        <Text style={s.fieldLabel}>Password</Text><TextInput accessibilityLabel="Staging password" autoCapitalize="none" autoCorrect={false} secureTextEntry value={password} onChangeText={setPassword} style={s.input} editable={!busy}/>
        <View style={s.setting}><Text style={[s.body,{flex:1}]}>I am using an authorized synthetic test account.</Text><Switch accessibilityLabel="Confirm synthetic staging account" value={consent} onValueChange={setConsent} disabled={busy}/></View>
        <Action title={busy ? 'Connecting…' : 'Sign in to staging'} disabled={!canLogin} onPress={()=>{const submitted=password;setPassword('');login(email,submitted);}}/>
      </> : <><Text style={s.h2}>Browse as a visitor</Text><Text style={s.body}>Staging sign-in is disabled in this build. The native directory is available offline.</Text></>}
      {busy && <ActivityIndicator color={colors.blue}/>}
      {!!message && <Text accessibilityLiveRegion="polite" style={s.error}>{message}</Text>}
    </View>
    <View style={s.panel}><Text style={s.h2}>Community access</Text>
      <View style={s.setting}><View style={{ flex:1, gap:4 }}><Text style={s.placeTitle}>Low-data mode</Text><Text style={s.caption}>Hide the decorative image and use the text directory.</Text></View><Switch accessibilityLabel="Low-data mode" value={lowData} onValueChange={setLowData}/></View>
      <Text style={s.body}>Shared-device mode is always on. When you background the app, it clears the private session. It never persists tokens or learning records to disk.</Text>
    </View>
    <Text style={s.caption}>Directory {DIRECTORY_VERSION} · Native development prototype. Production access, registration, recovery and account deletion are not enabled.</Text>
  </>;
}

function CommunityApp() {
  const [route,setRoute] = useState<Route>({tab:'home'});
  const [lowData,setLowData] = useState(false);
  const [dashboard,setDashboard] = useState<Dashboard|null>(null);
  const [signedIn,setSignedIn] = useState(false);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [foreground,setForeground] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  const userRef = useRef<User|null>(null);
  const busyRef = useRef(false);
  const closingRef = useRef<Promise<void> | null>(null);
  const closeFailed = useRef(false);
  const generation = useRef(createSessionGeneration()).current;

  const clearPrivate = useCallback((notice = '') => {
    generation.invalidate(); userRef.current=null; setDashboard(null); setSignedIn(false); setMessage(notice);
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

  const load = useCallback(async (credentials?: {email:string,password:string})=>{
    if (busyRef.current || closingRef.current) return;
    if (closeFailed.current) { setMessage('Restart this app before signing in.');return; }
    if (!credentials && !userRef.current) return;
    busyRef.current=true; setBusy(true); setMessage(''); setDashboard(null);
    const attempt=generation.next();
    try {
      const user=credentials ? await openStageSession(credentials.email,credentials.password) : userRef.current!;
      if (!generation.isCurrent(attempt)) { await close(); return; }
      const result=await loadLearning(user);
      if (!generation.isCurrent(attempt)) { await close(); return; }
      userRef.current=user;
      setDashboard(result);setSignedIn(true);setRoute({tab:'passport'});
    } catch(error) {
      if (generation.isCurrent(attempt)) {
        clearPrivate(friendlyAuthError(error));
        setRoute({tab:'account'});
      }
      await close();
    } finally {busyRef.current=false;setBusy(false);}
  },[generation,clearPrivate,close]);

  useEffect(()=>{
    const handle=(url:string)=>{const next=parseDepartmentLink(url);if(next)setRoute(next);};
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
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{
      if(route.department){setRoute({tab:'explore'});return true;}
      if(route.tab!=='home'){setRoute({tab:'home'});return true;}
      return false;
    });
    return ()=>back.remove();
  },[route]);

  return <SafeAreaView style={s.safe} edges={['top','bottom','left','right']}>
    <StatusBar style="dark"/>
    <View style={s.header}>
      <View style={s.brand}><View style={s.brandMark}><Text style={s.brandMarkText}>S</Text></View>
        <View><Text style={s.brandName}>Speak<Text style={{color:colors.blue}}>Out</Text></Text><Text style={s.brandSmall}>COMMUNITY</Text></View>
      </View>
      <Pressable accessibilityRole="button" onPress={()=>setRoute({tab:'account'})} style={s.accountChip}><Text style={s.accountChipText}>{signedIn ? 'Staging' : 'Development'}</Text></Pressable>
    </View>
    {!foreground ? <View style={s.privacyCover}><Text style={s.h2}>SpeakOut Community</Text><Text style={s.body}>Private information is hidden.</Text></View> :
      <ScrollView key={route.tab+(route.department||'')} keyboardShouldPersistTaps="handled" contentContainerStyle={s.scroll}>
        {route.tab==='home' && <Home route={setRoute} lowData={lowData}/>}
        {route.tab==='explore' && <Explore open={department=>setRoute({tab:'explore',department})} selected={route.department} back={()=>setRoute({tab:'explore'})}/>}
        {route.tab==='passport' && <Passport dashboard={dashboard} busy={busy} message={message} goAccount={()=>setRoute({tab:'account'})} onRefresh={()=>void load()}/>}
        {route.tab==='account' && <Account busy={busy} signedIn={signedIn} login={(email,password)=>void load({email,password})} logout={()=>void logout('Signed out. Private records cleared.')} message={message} lowData={lowData} setLowData={setLowData}/>}
      </ScrollView>}
    <View style={s.nav}>{TABS.map(tab=><Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{selected:route.tab===tab.id}} accessibilityLabel={tab.name}
      onPress={()=>setRoute({tab:tab.id})} style={[s.navItem,route.tab===tab.id && s.navActive]}>
      <Text style={[s.navSymbol,route.tab===tab.id && s.navSelected]}>{tab.symbol}</Text><Text style={[s.navText,route.tab===tab.id && s.navSelected]}>{tab.name}</Text>
    </Pressable>)}</View>
  </SafeAreaView>;
}
export default function App() { return <SafeAreaProvider><CommunityApp/></SafeAreaProvider>; }

const s=StyleSheet.create({
  safe:{flex:1,backgroundColor:colors.paper}, header:{height:72,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:20,backgroundColor:colors.white,borderBottomWidth:1,borderColor:colors.line},
  brand:{flexDirection:'row',alignItems:'center',gap:9},brandMark:{width:42,height:42,borderRadius:15,backgroundColor:colors.navy,alignItems:'center',justifyContent:'center'},brandMarkText:{fontSize:27,fontWeight:'900',color:colors.gold},brandName:{fontSize:23,fontWeight:'900',color:colors.ink,letterSpacing:-0.8},brandSmall:{fontSize:10,fontWeight:'800',letterSpacing:2.4,color:colors.muted},
  accountChip:{paddingHorizontal:12,paddingVertical:10,borderRadius:18,backgroundColor:colors.softGold},accountChipText:{fontSize:12,fontWeight:'700',color:'#644317'},
  scroll:{width:'100%',maxWidth:850,alignSelf:'center',padding:18,paddingBottom:32,gap:12},hero:{backgroundColor:colors.navy,borderRadius:24,overflow:'hidden'},heroImage:{width:'100%',height:176},heroContent:{padding:22,gap:12},
  eyebrow:{fontSize:11,letterSpacing:1.5,fontWeight:'800',color:colors.gold},eyebrowDark:{fontSize:11,letterSpacing:1.4,fontWeight:'800',color:colors.blue},heroTitle:{fontSize:34,fontWeight:'800',color:colors.white,letterSpacing:-0.8,lineHeight:39},heroBody:{fontSize:16,lineHeight:24,color:'#D8E6EF'},heroButton:{backgroundColor:colors.gold,borderRadius:13,padding:15,alignSelf:'flex-start'},heroButtonText:{color:colors.navy,fontSize:15,fontWeight:'800'},
  heading:{gap:5,marginBottom:5},h1:{fontSize:31,fontWeight:'800',letterSpacing:-0.7,color:colors.ink},h2:{fontSize:20,fontWeight:'800',color:colors.ink,letterSpacing:-0.25},body:{fontSize:15,lineHeight:23,color:colors.muted},caption:{fontSize:13,lineHeight:19,color:colors.muted},sectionHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:10},link:{fontSize:14,fontWeight:'800',color:colors.blue},place:{minHeight:82,flexDirection:'row',alignItems:'center',gap:13,padding:14,borderWidth:1,borderColor:colors.line,borderRadius:17,backgroundColor:colors.white},placeTitle:{fontSize:16,fontWeight:'700',color:colors.ink},symbolTile:{width:46,height:46,alignItems:'center',justifyContent:'center',backgroundColor:'#EAF1F7',borderRadius:14},symbol:{fontSize:25,fontWeight:'800',color:colors.blue},chevron:{color:colors.muted,fontSize:28,fontWeight:'500'},passportTeaser:{marginTop:7,flexDirection:'row',alignItems:'center',gap:10,padding:20,backgroundColor:colors.softGold,borderRadius:20},
  panel:{backgroundColor:colors.white,borderWidth:1,borderColor:colors.line,padding:17,borderRadius:18,gap:10},segment:{flexDirection:'row',backgroundColor:'#E6EDF1',padding:4,borderRadius:13},segmentItem:{flex:1,minHeight:46,alignItems:'center',justifyContent:'center',padding:8,borderRadius:10},segmentActive:{backgroundColor:colors.white},segmentText:{fontSize:14,color:colors.muted,fontWeight:'700'},segmentSelected:{color:colors.navy},input:{borderWidth:1,borderColor:'#B8CBD8',backgroundColor:colors.white,borderRadius:12,padding:13,fontSize:16,color:colors.ink,minHeight:49},zone:{backgroundColor:'#EDF4F0',borderRadius:19,padding:12,gap:10},zoneContent:{gap:10},detailHero:{backgroundColor:colors.navy,borderRadius:20,padding:22,gap:12},largeSymbol:{width:58,height:58,borderRadius:16,backgroundColor:colors.gold,alignItems:'center',justifyContent:'center'},largeSymbolText:{fontSize:32,color:colors.navy,fontWeight:'900'},back:{paddingVertical:8},
  action:{minHeight:48,borderRadius:12,alignItems:'center',justifyContent:'center',padding:13},actionPrimary:{backgroundColor:colors.blue},actionSecondary:{backgroundColor:'#E5EEF5',borderWidth:1,borderColor:'#CEDFEA'},actionText:{fontSize:15,fontWeight:'800',color:colors.white,textAlign:'center'},fieldLabel:{fontSize:14,fontWeight:'700',color:colors.ink},setting:{flexDirection:'row',alignItems:'center',gap:10},error:{color:'#943018',fontSize:15,lineHeight:22},statRow:{flexDirection:'row',flexWrap:'wrap',gap:8},stat:{flexGrow:1,flexBasis:94,backgroundColor:colors.white,borderRadius:15,padding:14,borderWidth:1,borderColor:colors.line,gap:4},statNumber:{fontSize:27,fontWeight:'800',color:colors.blue},progressBar:{height:8,borderRadius:5,backgroundColor:'#DCE8EF',overflow:'hidden'},progressFill:{height:8,backgroundColor:colors.green,borderRadius:5},
  privacyCover:{flex:1,justifyContent:'center',alignItems:'center',gap:12},nav:{flexDirection:'row',alignItems:'center',justifyContent:'space-evenly',backgroundColor:colors.white,paddingVertical:8,paddingHorizontal:9,borderTopWidth:1,borderColor:colors.line,gap:3},navItem:{flex:1,minHeight:54,borderRadius:14,alignItems:'center',justifyContent:'center',gap:2},navActive:{backgroundColor:'#E8F0F7'},navSymbol:{fontSize:25,color:colors.muted,fontWeight:'700'},navText:{fontSize:11,color:colors.muted,fontWeight:'700'},navSelected:{color:colors.blue}
});
