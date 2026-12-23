import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,AppState,Pressable,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import {Image} from 'expo-image';
import {colors,layoutFor} from './design';
import {FAMILY_AGES,TV_FILTERS,filterMedia,readMediaCatalogue,type FamilyAge,type MediaCatalogue,type MediaFilter,type MediaLink} from './media-model';

export type MediaTarget={kind:'link';key:MediaLink}|{kind:'age';age:FamilyAge}|{kind:'episode';id:string};
type Props={mode:'studio'|'kids';stage:boolean;lowData:boolean;backLabel?:string;onBack:()=>void;onKids:()=>void;onOpen:(target:MediaTarget)=>Promise<void>};
const purple='#443E78',night='#101C35',soft='#F1EAF8';
const shortcuts:readonly {key:MediaLink;title:string;description:string;mark:string}[]=[
 {key:'watch',title:'Watch on demand',description:'Episodes and conversations on SpeakOut TV.',mark:'▷'},
 {key:'live',title:'Live channel',description:'View the existing schedule and live availability.',mark:'◉'},
 {key:'radio',title:'Radio & podcasts',description:'Listen through the published audio service.',mark:'♫'},
 {key:'stories',title:'Tell My Story',description:'Discover SpeakOut’s partner storytelling collection.',mark:'▤'}
];
export function MediaCentre({mode,stage,lowData,backLabel,onBack,onKids,onOpen}:Props){
 const {width,fontScale}=useWindowDimensions(),wide=layoutFor(width,fontScale).wideHero;
 const kids=mode==='kids';
 const [catalogue,setCatalogue]=useState<MediaCatalogue|null>(null),[state,setState]=useState<'idle'|'loading'|'ready'|'error'>('idle');
 const [filter,setFilter]=useState<MediaFilter>('All'),[query,setQuery]=useState(''),[limit,setLimit]=useState(12);
 const [opening,setOpening]=useState(false),[notice,setNotice]=useState('');
 const controller=useRef<AbortController|null>(null),generation=useRef(0),alive=useRef(true),launching=useRef(false);
 function clearCatalogue(){generation.current++;controller.current?.abort();controller.current=null;setCatalogue(null);setState('idle');setQuery('');setFilter('All');setLimit(12);}
 useEffect(()=>{
  alive.current=true;
  const subscription=AppState.addEventListener('change',next=>{if(next!=='active')clearCatalogue();});
  return()=>{alive.current=false;generation.current++;controller.current?.abort();subscription.remove();};
 },[]);
 async function load(){
  if(kids||launching.current||controller.current)return;
  const attempt=++generation.current,c=new AbortController();controller.current=c;setCatalogue(null);setState('loading');setLimit(12);setNotice('');
  try{
   const result=await readMediaCatalogue(stage,c.signal);
   if(alive.current&&attempt===generation.current&&!c.signal.aborted){setCatalogue(result);setState('ready');}
  }catch{if(alive.current&&attempt===generation.current&&!c.signal.aborted)setState('error');}
  finally{if(controller.current===c)controller.current=null;}
 }
 async function open(target:MediaTarget){
  if(launching.current)return;
  launching.current=true;setOpening(true);setNotice('');
  try{await onOpen(target);}
  catch{if(alive.current)setNotice('Could not open the media service. Check your browser or connection and try again.');}
  finally{launching.current=false;if(alive.current)setOpening(false);}
 }
 const action=(title:string,fn:()=>void,secondary=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={fn} style={({pressed})=>[s.button,secondary&&s.secondary,disabled&&s.disabled,pressed&&s.pressed]}><Text style={[s.buttonText,secondary&&s.secondaryText]}>{title}</Text></Pressable>;
 const matches=catalogue?filterMedia(catalogue.items,query,filter):[];
 return <View style={s.wrap}>
  <Pressable accessibilityRole="button" onPress={onBack} style={s.back}><Text style={s.backText}>‹ {backLabel||(kids?'Children’s Centre':'SpeakOut Media')}</Text></Pressable>
  <View style={[s.hero,kids&&s.familyHero,wide&&!lowData&&s.heroWide]}>
   <View style={s.heroCopy}>
    <Text style={[s.kicker,kids&&s.familyKicker]}>{kids?'SPEAKOUT · KIDDIES TV':'SPEAKOUT · MEDIA CENTRE'}</Text>
    <Text accessibilityRole="header" style={[s.heroTitle,kids&&s.familyTitle]}>{kids?'Small moments. Big discoveries.':'Stories that bring us together.'}</Text>
    <Text style={[s.heroBody,kids&&s.familyBody]}>{kids?'Discover educational videos by age, with your parent, caregiver or teacher.':'Explore voices, conversations, learning and community programmes from the existing SpeakOut channels.'}</Text>
    <Pressable accessibilityRole="link" accessibilityLabel={kids?'Open the Kiddies TV parent guide in browser':'Open SpeakOut TV in browser'} disabled={opening} onPress={()=>void open({kind:'link',key:kids?'guide':'tv'})} style={[s.heroButton,kids&&s.familyButton,opening&&s.disabled]}><Text style={[s.heroButtonText,kids&&s.familyButtonText]}>{kids?'Parent & teacher guide ↗':'Open SpeakOut TV ↗'}</Text></Pressable>
   </View>
   {!lowData&&<Image source={kids?require('../assets/kiddies-hero.webp'):require('../assets/radio-interview.webp')} accessible={false} contentFit="cover" style={[s.photo,wide&&s.photoWide]}/>}
  </View>
  {kids?<><View style={s.familyNotice}><Text accessibilityRole="header" style={s.cardTitle}>Explore together</Text><Text style={s.body}>Choose a learning stage, not a child profile. SpeakOut does not collect a child's date of birth here. An adult should supervise younger learners. YouTube may show ads, recommendations or external links.</Text></View>
   <View style={s.head}><Text accessibilityRole="header" style={s.title}>Choose a learning stage</Text><Text style={s.body}>Open the existing reviewed catalogue with that age filter. Availability depends on editorial review.</Text></View>
   <View style={s.grid}>{FAMILY_AGES.map(item=><Pressable key={item.id} accessibilityRole="link" accessibilityLabel={item.title+', opens in browser'} disabled={opening} onPress={()=>void open({kind:'age',age:item.id})} style={({pressed})=>[s.card,wide&&s.half,pressed&&s.pressed]}>
    <View style={[s.mark,s.familyMark]}><Text accessible={false} style={s.familyMarkText}>{item.mark}</Text></View>
    <View style={s.copy}><Text style={s.cardTitle}>{item.title}</Text><Text style={s.body}>{item.description}</Text><Text style={s.link}>{item.id==='0-2'?'View caregiver guidance ↗':'Explore reviewed videos ↗'}</Text></View>
   </Pressable>)}</View>
   <View style={s.panel}><Text accessibilityRole="header" style={s.title}>For families and schools</Text><Text style={s.body}>If something is unsuitable, use the Report control on the lesson in Kiddies TV. A responsible adult must review and send the report.</Text>{action('Read the parent & teacher guide',()=>void open({kind:'link',key:'guide'}),true,opening)}{action('Explore children’s learning resources',()=>void open({kind:'link',key:'learning'}),true,opening)}</View>
  </>:<>
   <Pressable accessibilityRole="button" onPress={onKids} style={({pressed})=>[s.familyNotice,s.familyEntry,pressed&&s.pressed]}>
    <View style={s.copy}><Text style={s.cardTitle}>Kiddies TV · Family learning</Text><Text style={s.body}>A separate entrance to age-grouped educational videos, with caregiver guidance.</Text><Text style={s.link}>Explore family learning ›</Text></View><Text accessible={false} style={s.familyMarkText}>✦</Text>
   </Pressable>
   <View style={s.head}><Text accessibilityRole="header" style={s.title}>Choose a channel</Text><Text style={s.body}>General media is intended for older audiences. Families should use the dedicated Kiddies TV entrance.</Text></View>
   <View style={s.grid}>{shortcuts.map(item=><Pressable key={item.key} accessibilityRole="link" accessibilityLabel={item.title+', opens in browser'} disabled={opening} onPress={()=>void open({kind:'link',key:item.key})} style={({pressed})=>[s.card,wide&&s.half,pressed&&s.pressed]}>
    <View style={s.mark}><Text accessible={false} style={s.markText}>{item.mark}</Text></View><View style={s.copy}><Text style={s.cardTitle}>{item.title}</Text><Text style={s.body}>{item.description}</Text><Text style={s.link}>Open channel ↗</Text></View>
   </Pressable>)}</View>
   <View style={s.panel}>
    <Text accessibilityRole="header" style={s.title}>Discover published videos</Text>
    <Text style={s.body}>Browse the current general video catalogue. Search stays on this device for this visit. No video downloads, tracking or autoplay in Community.</Text>
    {state==='idle'&&action('Load video catalogue',()=>void load(),false,opening)}
    {state==='loading'&&<View style={s.loading}><ActivityIndicator color={purple}/><Text accessibilityLiveRegion="polite" style={s.body}>Loading the current catalogue…</Text>{action('Cancel',clearCatalogue,true)}</View>}
    {state==='error'&&<View style={s.loading}><Text accessibilityLiveRegion="polite" style={s.body}>The catalogue could not be loaded. Check your connection and try again, or use SpeakOut TV.</Text>{action('Retry catalogue',()=>void load(),false,opening)}</View>}
    {state==='ready'&&catalogue&&<>
     <TextInput accessibilityLabel="Search published general videos" value={query} onChangeText={value=>{setQuery(value);setLimit(12);}} placeholder="Search titles, shows and topics" placeholderTextColor={colors.muted} autoCapitalize="none" maxLength={120} style={s.input}/>
     <View style={s.filters}>{TV_FILTERS.map(value=><Pressable key={value} accessibilityRole="button" accessibilityState={{selected:filter===value}} onPress={()=>{setFilter(value);setLimit(12);}} style={[s.filter,filter===value&&s.activeFilter]}><Text style={[s.filterText,filter===value&&s.activeFilterText]}>{value}</Text></Pressable>)}</View>
     <Text accessibilityLiveRegion="polite" style={s.body}>{matches.length} {matches.length===1?'video':'videos'}{catalogue.truncated?' · Limited selection; see the full TV catalogue.':''}</Text>
     {matches.length===0&&<Text style={s.body}>{catalogue.items.length?'No videos match these filters. Try another search.':'No published videos are available in this selection.'}</Text>}
     {matches.length===0&&catalogue.items.length>0&&action('Reset filters',()=>{setQuery('');setFilter('All');setLimit(12);},true)}
     {matches.slice(0,limit).map(item=><Pressable key={item.id} accessibilityRole="link" accessibilityLabel={item.title+', opens approved channel in browser'} disabled={opening} onPress={()=>void open({kind:'episode',id:item.id})} style={({pressed})=>[s.episode,pressed&&s.pressed]}><View style={s.mark}><Text accessible={false} style={s.markText}>▷</Text></View><View style={s.copy}><Text style={s.episodeCategory}>{item.show} · {item.format}</Text><Text style={s.cardTitle}>{item.title}</Text>{!!item.description&&<Text style={s.body} numberOfLines={3}>{item.description}</Text>}<Text style={s.link}>Watch on SpeakOut TV ↗</Text></View></Pressable>)}
     {matches.length>limit&&action('Show more videos',()=>setLimit(v=>v+12),true)}
     {action('Refresh catalogue',()=>void load(),true,opening)}{action('Close catalogue',clearCatalogue,true)}
    </>}
    {action('Open full SpeakOut TV catalogue',()=>void open({kind:'link',key:'search'}),true,opening)}
   </View>
   <View style={s.panel}><Text accessibilityRole="header" style={s.cardTitle}>Media & production centre</Text><Text style={s.body}>This department informs the conceptual future campus. No physical studio visit or booking is currently represented.</Text></View>
  </>}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>}
 </View>;
}
const s=StyleSheet.create({
 wrap:{gap:16,paddingBottom:32},back:{minHeight:44,justifyContent:'center',alignSelf:'flex-start',paddingHorizontal:3},backText:{fontSize:15,fontWeight:'700',color:colors.blue},
 hero:{backgroundColor:night,borderRadius:26,overflow:'hidden'},familyHero:{backgroundColor:'#FDEDCB'},heroWide:{flexDirection:'row',alignItems:'stretch'},heroCopy:{flex:1,padding:25,gap:14,justifyContent:'center'},kicker:{fontSize:11,fontWeight:'800',letterSpacing:1.4,color:'#D9CCF5'},familyKicker:{color:'#7D511A'},heroTitle:{fontSize:36,fontWeight:'800',letterSpacing:-1.7,lineHeight:40,color:colors.white},familyTitle:{color:night},heroBody:{fontSize:16,lineHeight:24,color:'#E4E9F5'},familyBody:{color:'#51452E'},heroButton:{alignSelf:'flex-start',backgroundColor:'#F0E9FD',borderRadius:14,padding:14,minHeight:48,justifyContent:'center'},heroButtonText:{fontWeight:'800',color:night,fontSize:15},familyButton:{backgroundColor:'#7D511A'},familyButtonText:{color:'#fff'},photo:{height:195,width:'100%'},photoWide:{width:'45%',height:'auto',minHeight:254},
 familyNotice:{backgroundColor:'#FFF2D9',borderWidth:1,borderColor:'#ECD6AD',padding:18,borderRadius:20,gap:8},familyEntry:{flexDirection:'row',alignItems:'center'},head:{gap:6,marginTop:2},title:{fontWeight:'800',fontSize:23,letterSpacing:-.5,color:colors.ink},cardTitle:{fontSize:17,fontWeight:'800',color:colors.ink,lineHeight:23},body:{fontSize:14,lineHeight:21,color:colors.muted},grid:{flexDirection:'row',flexWrap:'wrap',gap:12},card:{width:'100%',backgroundColor:'white',borderWidth:1,borderColor:colors.line,borderRadius:19,padding:16,flexDirection:'row',gap:12,alignItems:'flex-start'},half:{width:'48.7%'},mark:{width:44,height:44,borderRadius:14,backgroundColor:soft,alignItems:'center',justifyContent:'center'},markText:{fontSize:22,color:purple,fontWeight:'700'},familyMark:{backgroundColor:'#FFF2D9'},familyMarkText:{fontSize:24,fontWeight:'700',color:'#7D511A'},copy:{flex:1,minWidth:0,gap:5},link:{fontSize:14,color:colors.blue,fontWeight:'800',marginTop:4},panel:{padding:18,backgroundColor:colors.white,borderWidth:1,borderColor:colors.line,borderRadius:20,gap:12},button:{minHeight:48,backgroundColor:purple,alignItems:'center',justifyContent:'center',borderRadius:13,padding:13,borderWidth:1,borderColor:purple},buttonText:{fontSize:15,color:'white',fontWeight:'800',textAlign:'center'},secondary:{backgroundColor:'white',borderColor:'#D8CFE9'},secondaryText:{color:purple},disabled:{opacity:.55},pressed:{opacity:.75},loading:{gap:12},input:{minHeight:49,borderRadius:12,borderWidth:1,borderColor:colors.line,paddingHorizontal:12,color:colors.ink,backgroundColor:colors.paper,fontSize:15},filters:{flexDirection:'row',flexWrap:'wrap',gap:8},filter:{minHeight:44,justifyContent:'center',borderWidth:1,borderColor:colors.line,borderRadius:14,paddingHorizontal:15,backgroundColor:'white'},activeFilter:{backgroundColor:purple,borderColor:purple},filterText:{color:colors.ink,fontWeight:'700'},activeFilterText:{color:'white'},episode:{paddingVertical:14,borderTopWidth:1,borderTopColor:colors.line,flexDirection:'row',gap:12},episodeCategory:{fontSize:12,color:purple,fontWeight:'700'},notice:{color:colors.error,fontWeight:'700',fontSize:14,lineHeight:21}
});
