import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,AppState,Pressable,ScrollView,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import {Image} from 'expo-image';
import {colors,layoutFor} from './design';
import {CATEGORY_LABELS,CONTRIBUTION_PATHS,NEWS_CATEGORIES,WELFARE_PATHS,filterCommunityNews,newsDateLabel,newsMonths,readCommunityNews,type NewsCatalogue,type NewsCategory,type ParticipationLink,type ParticipationMode} from './participation-model';
export type ParticipationTarget={kind:'link';key:ParticipationLink}|{kind:'article';id:string};
type Props={mode:ParticipationMode;stage:boolean;lowData:boolean;onBack:()=>void;onAccount:()=>void;onMindCheck:()=>void;onOpen:(target:ParticipationTarget)=>Promise<void>};
const themes={
 events:{name:'Community Events',title:'Find your next connection.',body:'Discover public workshops, outreach, school programmes and community news.',accent:'#215B92',dark:'#103451',tint:'#E8F3FC',photo:require('../assets/community.webp'),facility:'Community hall'},
 contribution:{name:'Contribution Centre',title:'Make your time matter.',body:'Give your skills, knowledge or support through SpeakOut’s established pathways.',accent:'#62468B',dark:'#3E315D',tint:'#F1EBFA',photo:require('../assets/school-club.webp'),facility:'Volunteer & administration centre'},
 welfare:{name:'Welfare & social support',title:'Find the right support.',body:'Explore community programmes, wellbeing resources and routes to general assistance.',accent:'#22654F',dark:'#123F36',tint:'#E4F3EB',photo:require('../assets/mindcheck-hero.webp'),facility:'Welfare & social support centre'}
} as const;
export function ParticipationHub({mode,stage,lowData,onBack,onAccount,onMindCheck,onOpen}:Props){
 const t=themes[mode],events=mode==='events',welfare=mode==='welfare';
 const {width,fontScale}=useWindowDimensions(),wide=layoutFor(width,fontScale).wideHero;
 const [catalogue,setCatalogue]=useState<NewsCatalogue|null>(null),[state,setState]=useState<'idle'|'loading'|'ready'|'error'>('idle');
 const [category,setCategory]=useState<'all'|NewsCategory>('all'),[month,setMonth]=useState('all'),[query,setQuery]=useState('');
 const [opening,setOpening]=useState(false),[notice,setNotice]=useState('');
 const controller=useRef<AbortController|null>(null),seq=useRef(0),alive=useRef(true),launching=useRef(false);
 function clear(){seq.current++;controller.current?.abort();controller.current=null;setCatalogue(null);setState('idle');setCategory('all');setMonth('all');setQuery('');}
 useEffect(()=>{
  alive.current=true;const sub=AppState.addEventListener('change',next=>{if(next!=='active')clear();});
  return()=>{alive.current=false;seq.current++;controller.current?.abort();sub.remove();};
 },[]);
 async function load(){
  if(!events||controller.current||launching.current)return;
  const c=new AbortController(),attempt=++seq.current;controller.current=c;setCatalogue(null);setState('loading');setNotice('');setMonth('all');
  try{const data=await readCommunityNews(stage,c.signal);if(alive.current&&attempt===seq.current&&!c.signal.aborted){setCatalogue(data);setState('ready');}}
  catch{if(alive.current&&attempt===seq.current&&!c.signal.aborted)setState('error');}
  finally{if(controller.current===c)controller.current=null;}
 }
 async function open(target:ParticipationTarget){
  if(launching.current)return;
  launching.current=true;setOpening(true);setNotice('');
  try{await onOpen(target);}catch{if(alive.current)setNotice('Unable to open the existing SpeakOut service. Check your connection and try again.');}
  finally{launching.current=false;if(alive.current)setOpening(false);}
 }
 const action=(label:string,fn:()=>void,secondary=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={fn} style={({pressed})=>[s.action,{backgroundColor:secondary?'white':t.accent,borderColor:secondary?colors.line:t.accent},disabled&&s.disabled,pressed&&s.pressed]}><Text style={[s.actionText,{color:secondary?t.accent:'white'}]}>{label}</Text></Pressable>;
 const link=(key:ParticipationLink)=>void open({kind:'link',key});
 const matches=catalogue?filterCommunityNews(catalogue.items,query,category,month):[];
 const chip=(value:string,label:string,selected:boolean,select:()=>void)=><Pressable key={value} accessibilityRole="button" accessibilityState={{selected}} onPress={select} style={[s.chip,selected&&{backgroundColor:t.accent,borderColor:t.accent}]}><Text style={[s.chipText,selected&&{color:'white'}]}>{label}</Text></Pressable>;
 return <View style={s.wrap}>
  <Pressable accessibilityRole="button" onPress={onBack} style={s.back}><Text style={s.backText}>‹ {t.name}</Text></Pressable>
  <View style={[s.hero,{backgroundColor:t.dark},wide&&!lowData&&s.heroWide]}>
   <View style={s.heroCopy}><Text style={s.eyebrow}>{t.name.toUpperCase()}</Text><Text accessibilityRole="header" style={s.heroTitle}>{t.title}</Text><Text style={s.heroBody}>{t.body}</Text></View>
   {!lowData&&<Image source={t.photo} style={[s.photo,wide&&s.photoWide]} contentFit="cover" accessible={false}/>}
  </View>
  {events?<View style={s.panel}>
   <Text accessibilityRole="header" style={s.title}>Community calendar & news</Text>
   <Text style={s.body}>Browse the latest published selection. The listed date may be an event or publication date. Confirm details with the organiser; this is not a booking calendar.</Text>
   {state==='idle'&&action('Load published events & news',()=>void load(),false,opening)}
   {state==='loading'&&<><ActivityIndicator color={t.accent}/><Text accessibilityLiveRegion="polite" style={s.body}>Loading the published selection…</Text>{action('Cancel',clear,true)}</>}
   {state==='error'&&<><Text accessibilityLiveRegion="polite" style={s.body}>The public feed could not be loaded. Check your connection and retry, or open News & Events.</Text>{action('Retry feed',()=>void load(),false,opening)}</>}
   {state==='ready'&&catalogue&&<>
    <TextInput accessibilityLabel="Search published events and news" value={query} onChangeText={setQuery} placeholder="Search by title, topic or place" placeholderTextColor={colors.muted} maxLength={120} autoCapitalize="none" style={s.input}/>
    <Text style={s.fieldLabel}>Category</Text><View style={s.chips}>{NEWS_CATEGORIES.map(value=>chip(value,value==='all'?'All':CATEGORY_LABELS[value],category===value,()=>setCategory(value)))}</View>
    <Text style={s.fieldLabel}>Listed month</Text><ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={s.monthChips}>{chip('all','All months',month==='all',()=>setMonth('all'))}{newsMonths(catalogue.items).map(value=>chip(value,value,month===value,()=>setMonth(value)))}</ScrollView>
    <Text accessibilityLiveRegion="polite" style={s.body}>{matches.length} {matches.length===1?'result':'results'}{catalogue.truncated?' · Limited selection; see the full newsroom.':''}</Text>
    {!matches.length&&<Text style={s.body}>{catalogue.items.length?'No results match these filters.':'No published items are available in this selection.'}</Text>}
    {(category!=='all'||month!=='all'||!!query)&&action('Reset filters',()=>{setCategory('all');setMonth('all');setQuery('');},true)}
    {matches.map(item=><Pressable key={item.id} accessibilityRole="link" accessibilityLabel={item.title+', opens in browser'} disabled={opening} onPress={()=>item.hasArticle?void open({kind:'article',id:item.id}):link('news')} style={({pressed})=>[s.news,pressed&&s.pressed]}>
      <View style={[s.date,{backgroundColor:t.tint}]}><Text style={[s.dateText,{color:t.accent}]}>{item.date?item.date.slice(8):'—'}</Text><Text style={[s.dateMonth,{color:t.accent}]}>{item.date?item.date.slice(0,7):'Undated'}</Text></View>
      <View style={s.copy}><Text style={[s.meta,{color:t.accent}]}>{CATEGORY_LABELS[item.category]} · {newsDateLabel(item.date)}</Text><Text style={s.cardTitle}>{item.title}</Text>{!!item.location&&<Text style={s.body}>Place: {item.location}</Text>}{!!item.description&&<Text style={s.body}>{item.description}</Text>}<Text style={[s.link,{color:t.accent}]}>{item.hasArticle?'Read announcement ↗':'Open News & Events ↗'}</Text></View>
    </Pressable>)}
    {action('Refresh feed',()=>void load(),true,opening)}{action('Close feed',clear,true)}
   </>}
   {action('Open News & Events ↗',()=>link('news'),true,opening)}
   {action('Explore all programmes ↗',()=>link('programmes'),true,opening)}
  </View>:<>
   {welfare&&<View style={[s.notice,{backgroundColor:t.tint}]}><Text accessibilityRole="header" style={s.cardTitle}>Your privacy comes first</Text><Text style={s.body}>This directory does not collect health information, beneficiary records or requests for emergency assistance. If someone is in immediate danger, seek immediate local emergency assistance.</Text></View>}
   <View style={s.heading}><Text accessibilityRole="header" style={s.title}>{welfare?'Choose a support pathway':'Choose how to contribute'}</Text><Text style={s.body}>{welfare?'Find published resources and contact routes. Availability and eligibility must be confirmed by the organisation.':'Applications, screening, training and approvals remain with SpeakOut’s existing services.'}</Text></View>
   <View style={s.grid}>{(welfare?WELFARE_PATHS:CONTRIBUTION_PATHS).map(item=><Pressable key={item.key} accessibilityRole={item.key==='mindcheck'?'button':'link'} accessibilityLabel={item.title+(item.key==='mindcheck'?'':', opens in browser')} disabled={opening} onPress={()=>item.key==='mindcheck'?onMindCheck():link(item.key)} style={({pressed})=>[s.card,wide&&s.half,pressed&&s.pressed]}><View style={[s.mark,{backgroundColor:t.tint}]}><Text accessible={false} style={[s.markText,{color:t.accent}]}>{item.mark}</Text></View><View style={s.copy}><Text style={s.cardTitle}>{item.title}</Text><Text style={s.body}>{item.description}</Text><Text style={[s.link,{color:t.accent}]}>{item.key==='mindcheck'?'Explore MindCheck ›':'Open existing service ↗'}</Text></View></Pressable>)}</View>
   <View style={s.panel}><Text accessibilityRole="header" style={s.title}>{welfare?'Before contacting SpeakOut':'Already part of the team?'}</Text><Text style={s.body}>{welfare?'Use the general contact channel only for non-confidential questions. SpeakOut does not promise a grant, appointment, immediate response or clinical service through this directory.':'Access the existing approved account and role workspace to view the information already available to you. No new application record is created here.'}</Text>{action(welfare?'Open general contact ↗':'Open my account',welfare?()=>link('contact'):onAccount,true,opening)}</View>
  </>}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={s.error}>{notice}</Text>}
  <View style={s.panel}><Text accessibilityRole="header" style={s.cardTitle}>{t.facility}</Text><Text style={s.body}>Part of the conceptual future physical community, not a currently available venue.</Text></View>
 </View>;
}
const s=StyleSheet.create({
 wrap:{gap:16,paddingBottom:32},back:{minHeight:44,justifyContent:'center',alignSelf:'flex-start'},backText:{fontSize:15,fontWeight:'700',color:colors.blue},
 hero:{borderRadius:26,overflow:'hidden'},heroWide:{flexDirection:'row',alignItems:'stretch'},heroCopy:{flex:1,padding:24,gap:12,justifyContent:'center'},eyebrow:{fontSize:11,fontWeight:'800',letterSpacing:1.2,color:'#DCE8F1'},heroTitle:{fontSize:35,lineHeight:40,fontWeight:'800',letterSpacing:-1.5,color:'white'},heroBody:{fontSize:16,lineHeight:24,color:'#EDF5F8'},photo:{width:'100%',height:190},photoWide:{width:'45%',height:'auto',minHeight:250},
 panel:{padding:18,gap:13,borderWidth:1,borderColor:colors.line,borderRadius:20,backgroundColor:'white'},title:{fontSize:23,fontWeight:'800',letterSpacing:-.5,color:colors.ink},cardTitle:{fontSize:17,lineHeight:23,fontWeight:'800',color:colors.ink},body:{fontSize:14,lineHeight:22,color:colors.muted},heading:{gap:6},notice:{padding:18,borderRadius:20,gap:8},grid:{flexDirection:'row',flexWrap:'wrap',gap:12},card:{width:'100%',borderWidth:1,borderColor:colors.line,borderRadius:19,padding:16,backgroundColor:'white',flexDirection:'row',gap:12,alignItems:'flex-start'},half:{width:'48.7%'},copy:{flex:1,minWidth:0,gap:5},mark:{width:44,height:44,borderRadius:13,justifyContent:'center',alignItems:'center'},markText:{fontWeight:'800',fontSize:23},link:{fontWeight:'800',fontSize:14,marginTop:3},
 action:{minHeight:48,borderRadius:13,borderWidth:1,padding:13,justifyContent:'center',alignItems:'center'},actionText:{fontSize:15,fontWeight:'800',textAlign:'center'},disabled:{opacity:.55},pressed:{opacity:.75},input:{minHeight:48,paddingHorizontal:12,borderRadius:12,borderWidth:1,borderColor:colors.line,backgroundColor:colors.paper,fontSize:15,color:colors.ink},fieldLabel:{fontWeight:'800',fontSize:13,color:colors.ink},chips:{flexDirection:'row',flexWrap:'wrap',gap:8},monthChips:{gap:8,paddingBottom:6},chip:{minHeight:44,paddingHorizontal:12,borderRadius:13,borderWidth:1,borderColor:colors.line,backgroundColor:'white',justifyContent:'center'},chipText:{fontWeight:'700',color:colors.ink},news:{flexDirection:'row',gap:12,paddingVertical:14,borderTopWidth:1,borderTopColor:colors.line,alignItems:'flex-start'},date:{width:76,borderRadius:14,alignItems:'center',padding:8,gap:2},dateText:{fontSize:25,fontWeight:'800'},dateMonth:{fontSize:11,fontWeight:'700'},meta:{fontSize:12,fontWeight:'700'},error:{color:colors.error,fontWeight:'700',fontSize:14}
});
