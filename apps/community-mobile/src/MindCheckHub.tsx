import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {Image} from 'expo-image';
import {colors,layoutFor} from './design';
import {MINDCHECK_JOURNEYS,MINDCHECK_ADULT_JOURNEYS,MINDCHECK_SUPPORT_JOURNEYS,type MindCheckJourney,type MindCheckStatus} from './mindcheck-model';

type Props={enabled:boolean;approved:boolean;lowData:boolean;readStatus:()=>Promise<MindCheckStatus>;onOpen:(id:MindCheckJourney)=>Promise<void>;onBack:()=>void;onAccount:()=>void};
export function MindCheckHub({enabled,approved,lowData,readStatus,onOpen,onBack,onAccount}:Props){
 const {width,fontScale}=useWindowDimensions(),wide=layoutFor(width,fontScale).wideHero;
 const [status,setStatus]=useState<MindCheckStatus|null>(null),[checking,setChecking]=useState(false),[opening,setOpening]=useState(false),[notice,setNotice]=useState('');
 const generation=useRef(0),alive=useRef(true),launching=useRef(false),reading=useRef(false),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const identity=useRef(approved);identity.current=approved;
 function clearTimer(){if(timer.current){clearTimeout(timer.current);timer.current=null;}}
 function clearStatus(){generation.current++;reading.current=false;clearTimer();setStatus(null);setChecking(false);setNotice('');}
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;generation.current++;clearTimer();};},[]);
 useEffect(()=>{clearStatus();},[approved,enabled]);
 async function check(){
  if(!enabled||!approved||reading.current||launching.current)return;
  clearStatus();const seq=++generation.current;reading.current=true;setChecking(true);
  try{
   const result=await readStatus();
   if(!alive.current||seq!==generation.current||!identity.current)return;
   setStatus(result);
   timer.current=setTimeout(()=>{if(alive.current&&seq===generation.current){setStatus(null);setNotice('Status expired. Check again when needed.');}},60000);
  }catch(error){if(alive.current&&seq===generation.current)setNotice(error instanceof Error?error.message:'MindCheck status could not be verified.');}
  finally{if(alive.current&&seq===generation.current){reading.current=false;setChecking(false);}}
 }
 async function open(id:MindCheckJourney){
  if(launching.current)return;
  launching.current=true;clearStatus();setOpening(true);
  try{await onOpen(id);}
  catch{if(alive.current)setNotice('Could not open MindCheck. Check your connection or browser, then try again.');}
  finally{launching.current=false;if(alive.current)setOpening(false);}
 }
 const cards=(ids:readonly MindCheckJourney[])=> <View style={s.grid}>{ids.map(id=>{
  const item=MINDCHECK_JOURNEYS[id];
  return <Pressable key={id} accessibilityRole="link" accessibilityLabel={item.title+', opens browser'} accessibilityState={{disabled:opening}} disabled={opening} onPress={()=>void open(id)}
   style={({pressed})=>[s.card,wide&&s.half,pressed&&s.pressed]}>
   <View style={s.mark}><Text accessible={false} style={s.markText}>{item.mark}</Text></View>
   <View style={s.copy}><Text style={s.cardTitle}>{item.title}</Text><Text style={s.body}>{item.description}</Text><Text style={s.link}>Open in browser ↗</Text></View>
  </Pressable>;
 })}</View>;
 return <View style={s.wrap}>
  <Pressable accessibilityRole="button" onPress={onBack} style={s.back}><Text style={s.link}>‹ Mental health &amp; support</Text></Pressable>
  <View style={[s.hero,wide&&!lowData&&s.heroWide]}>
   <View style={s.heroCopy}><Text style={s.kicker}>SPEAKOUT · MINDCHECK</Text><Text accessibilityRole="header" style={s.heroTitle}>Your space, your pace.</Text><Text style={s.heroBody}>Explore the established wellbeing service, discover support and choose a journey that suits you.</Text>
    <Pressable accessibilityRole="link" accessibilityLabel="Open MindCheck age entry in browser" disabled={opening} onPress={()=>void open('youth')} style={s.heroButton}><Text style={s.heroButtonText}>Open MindCheck ↗</Text></Pressable>
   </View>
   {!lowData&&<Image source={require('../assets/mindcheck-hero.webp')} contentFit="cover" accessible={false} style={[s.photo,wide&&s.photoWide]}/>}
  </View>
  <View style={s.privacy}><Text accessibilityRole="header" style={s.cardTitle}>Your privacy comes first</Text><Text style={s.body}>Community does not collect your date of birth, mood, diary, screening answers or report contents. MindCheck’s browser experience manages its own age entry and data. Saved browser history is not synchronized with your SpeakOut Passport.</Text><Text style={s.body}>On a shared device, review MindCheck’s privacy and data controls before leaving. MindCheck is not diagnosis, treatment or emergency response.</Text></View>
  <View style={s.head}><Text accessibilityRole="header" style={s.title}>Adult wellbeing services</Text><Text style={s.body}>For adults 18 and over. MindCheck checks the age-entry route before opening these services.</Text></View>
  {cards(MINDCHECK_ADULT_JOURNEYS)}
  <View style={s.head}><Text accessibilityRole="header" style={s.title}>Support for every age</Text><Text style={s.body}>Choose age-appropriate resources, support or privacy information. If someone is in immediate danger, use local emergency services.</Text></View>
  {cards(MINDCHECK_SUPPORT_JOURNEYS)}
  {enabled&&<View style={s.statusPanel}>
   <Text accessibilityRole="header" style={s.title}>Adult AI access · staging preview</Text>
   <Text style={s.body}>An approved SpeakOut account alone does not verify adulthood. This optional status check reads the pilot’s existing approval and consent records; it cannot grant access or issue a token. Real access is checked again in MindCheck.</Text>
   {status&&<View accessibilityLiveRegion="polite" style={s.statusInfo}><Text style={s.cardTitle}>{status.eligible?'Reviewed adult pilot approval found':'No active adult pilot approval found'}</Text><Text style={s.body}>{status.eligible?(status.consentApproved?'A prior AI-use consent record exists. MindCheck still checks current access.':'Review the AI-use notice in MindCheck before continuing.'):'Use the existing SpeakOut channels if you need to request a review. Prepared guidance remains subject to MindCheck’s own availability.'}</Text></View>}
   {approved?<Pressable accessibilityRole="button" accessibilityState={{disabled:checking||opening}} disabled={checking||opening} style={[s.primary,(checking||opening)&&s.disabled]} onPress={()=>void check()}>{checking?<ActivityIndicator color={colors.white}/>:<Text style={s.primaryText}>{status?'Check status again':'Check my pilot status'}</Text>}</Pressable>:<Pressable accessibilityRole="button" onPress={onAccount} disabled={opening} style={s.primary}><Text style={s.primaryText}>Sign in to check pilot status</Text></Pressable>}
  </View>}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>}
 </View>;
}
const s=StyleSheet.create({
 wrap:{gap:16,paddingBottom:32},back:{minHeight:44,justifyContent:'center',alignSelf:'flex-start',paddingHorizontal:4},hero:{backgroundColor:colors.green,borderRadius:26,overflow:'hidden'},heroWide:{flexDirection:'row',alignItems:'stretch'},heroCopy:{padding:24,gap:12,flex:1},kicker:{fontWeight:'800',fontSize:12,letterSpacing:1.1,color:'#CFEFE0'},heroTitle:{fontSize:32,lineHeight:38,fontWeight:'800',color:colors.white},heroBody:{color:'#F0F9F5',fontSize:16,lineHeight:24},heroButton:{backgroundColor:colors.white,borderRadius:15,paddingHorizontal:16,paddingVertical:13,minHeight:48,alignItems:'center',justifyContent:'center',alignSelf:'flex-start'},heroButtonText:{color:colors.green,fontWeight:'800',fontSize:15},photo:{height:190,width:'100%'},photoWide:{height:undefined,width:'43%',minHeight:260},privacy:{backgroundColor:colors.softGreen,borderRadius:20,padding:17,gap:8},head:{gap:6,marginTop:5},title:{fontSize:21,fontWeight:'800',color:colors.ink},cardTitle:{fontSize:17,fontWeight:'800',color:colors.ink,lineHeight:23},body:{fontSize:15,lineHeight:22,color:colors.muted},grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:10},card:{width:'100%',flexDirection:'row',alignItems:'flex-start',minHeight:110,padding:16,backgroundColor:colors.white,borderWidth:1,borderColor:colors.line,borderRadius:21,gap:13},half:{width:'48.5%'},mark:{width:43,height:43,borderRadius:14,backgroundColor:colors.softGreen,alignItems:'center',justifyContent:'center'},markText:{color:colors.green,fontSize:23,fontWeight:'800'},copy:{flex:1,gap:5},link:{color:colors.blue,fontSize:14,fontWeight:'800',lineHeight:20},pressed:{opacity:.72},statusPanel:{backgroundColor:colors.white,borderWidth:1,borderColor:colors.line,borderRadius:22,padding:18,gap:12},statusInfo:{padding:14,borderRadius:15,backgroundColor:colors.softGreen,gap:5},primary:{minHeight:49,paddingHorizontal:15,paddingVertical:12,borderRadius:14,backgroundColor:colors.green,justifyContent:'center',alignItems:'center'},primaryText:{color:colors.white,fontWeight:'800',fontSize:15,textAlign:'center'},disabled:{opacity:.5},notice:{color:colors.ink,backgroundColor:colors.softGold,borderRadius:12,padding:14,fontSize:14,lineHeight:21}
});
