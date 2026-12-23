import React,{useEffect,useState} from 'react';
import {BackHandler,Pressable,ScrollView,StyleSheet,Switch,Text,View,useWindowDimensions} from 'react-native';
import {colors,layoutFor} from './design';
import {OfflineLearning,OfflineReader} from './OfflineLearning';
import {LearningActivity} from './LearningActivities';
import {offlinePack} from './offline-packs';
import type {ActivityId} from './community';

/** A separate guest-only view. The parent must close the account session first.
 * No navigation to Account, Passport, protected lessons or external services. */
export function CommunityAccess({onExit}:{onExit:()=>void}){
 const [large,setLarge]=useState(false),[activity,setActivity]=useState<'learning-catalog'|'guided-study'|'virtual-labs'>('learning-catalog'),[pack,setPack]=useState<string|undefined>();
 const {width,fontScale}=useWindowDimensions(),layout=layoutFor(width,fontScale);
 const back=()=>{setPack(undefined);setActivity('learning-catalog');};
 const openActivity=(id:ActivityId)=>{if(id==='guided-study'||id==='virtual-labs'||id==='learning-catalog'){setPack(undefined);setActivity(id);}};
 useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(pack||activity!=='learning-catalog')back();return true;});return()=>sub.remove();},[pack,activity]);
 return <View style={s.shell}>
  <View style={s.header}>
   <View style={s.identity}><Text style={s.kicker}>SPEAKOUT · GUEST VIEW</Text><Text accessibilityRole="header" style={s.title}>Community Access Mode</Text></View>
   <Pressable accessibilityRole="button" accessibilityLabel="Exit Community Access Mode" onPress={onExit} style={s.exit}><Text style={s.exitText}>Exit</Text></Pressable>
  </View>
  <View style={s.settings}><Text style={s.label}>Large reading text</Text><Switch accessibilityLabel="Toggle large reading text" value={large} onValueChange={setLarge}/></View>
  <ScrollView key={activity+(pack||'')} keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content,{paddingHorizontal:layout.gutter}]}>
   {activity==='learning-catalog'&&pack?<OfflineReader id={pack} guardian={false} onBack={back} large={large}/>:
   activity==='learning-catalog'?<>
    <View style={s.hero}><Text style={s.heroKicker}>READ · PRACTISE · DISCUSS</Text><Text accessibilityRole="header" style={s.heroTitle}>Learn together.</Text><Text style={s.heroBody}>A simplified classroom and shared-device view. The native account session has been cleared. No Passport, private records, sign-in or online services are available here.</Text></View>
    <OfflineLearning guardian={false} large={large} onPack={id=>{if(offlinePack(id))setPack(id);}} onActivity={openActivity}/>
   </>:<LearningActivity id={activity} department="academy" onBack={back} onPack={()=>{}} onClosePack={back} onActivity={openActivity} backLabel="Back to Community Access"/>}
  </ScrollView>
 </View>;
}
const s=StyleSheet.create({
 shell:{flex:1,backgroundColor:colors.paper},header:{flexDirection:'row',alignItems:'center',paddingHorizontal:18,paddingVertical:14,gap:12,backgroundColor:colors.white,borderBottomColor:colors.line,borderBottomWidth:1},identity:{flex:1,gap:4},kicker:{fontSize:11,letterSpacing:.9,color:colors.blue,fontWeight:'800'},title:{fontSize:21,color:colors.navy,fontWeight:'800',letterSpacing:-.35},exit:{minHeight:48,minWidth:70,padding:12,alignItems:'center',justifyContent:'center',backgroundColor:colors.softBlue,borderRadius:15,borderWidth:1,borderColor:colors.line},exitText:{color:colors.navy,fontWeight:'800',fontSize:16},settings:{backgroundColor:colors.white,flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingHorizontal:18,paddingVertical:10,borderBottomWidth:1,borderColor:colors.line,gap:10},label:{flex:1,color:colors.ink,fontWeight:'700',fontSize:16},content:{paddingTop:18,paddingBottom:24,gap:14,width:'100%',maxWidth:1000,alignSelf:'center'},hero:{backgroundColor:colors.navy,borderRadius:26,padding:24,gap:10},heroKicker:{fontSize:12,letterSpacing:1,color:colors.gold,fontWeight:'800'},heroTitle:{fontSize:33,letterSpacing:-.8,fontWeight:'800',color:colors.white},heroBody:{fontSize:16,lineHeight:25,color:'#DFEBF7'}
});
