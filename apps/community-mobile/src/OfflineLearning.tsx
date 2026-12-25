import React,{useState} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import {colors,layoutFor} from './design';
import {filterOfflinePacks,offlineStages,offlinePack,isAnswerGuide,type OfflinePack,type OfflineStage,type OfflineSection} from './offline-packs';
import type {ActivityId} from './community';

const PAGE_SIZE=12;
function Button({title,onPress,secondary=false}:{title:string;onPress:()=>void;secondary?:boolean}){
 return <Pressable accessibilityRole="button" onPress={onPress} style={({pressed})=>[s.button,secondary&&s.secondary,pressed&&s.pressed]}><Text style={[s.buttonLabel,secondary&&s.secondaryLabel]}>{title}</Text></Pressable>;
}
export function OfflineLearning({guardian,onPack,onActivity,large=false}:{guardian:boolean;onPack:(id:string)=>void;onActivity?: (id:ActivityId)=>void;large?:boolean}){
 const [query,setQuery]=useState(''),[stage,setStage]=useState<OfflineStage|'All'>('All'),[limit,setLimit]=useState(PAGE_SIZE);
 const results=filterOfflinePacks(query,stage,guardian);
 const {width,fontScale}=useWindowDimensions(),wide=!large&&layoutFor(width,fontScale).wideHero;
 const changeStage=(value:OfflineStage|'All')=>{setStage(value);setLimit(PAGE_SIZE);};
 const changeQuery=(value:string)=>{setQuery(value);setLimit(PAGE_SIZE);};
 return <>
  <View style={s.statusPanel}><View style={s.statusDot}/><View style={s.statusCopy}><Text accessibilityRole="header" style={s.h2}>Ready to read offline</Text><Text style={s.body}>{guardian?'Early-years and lower-primary practice for you and a responsible adult.':'Original SpeakOut practice packs bundled on your device. No download, sign-in or connection is needed.'}</Text></View></View>
  {onActivity&&<View style={s.quickGrid}>
   <Pressable accessibilityRole="button" onPress={()=>onActivity('guided-study')} style={[s.quickCard,wide&&s.half]}><Text style={s.eyebrow}>GUIDED STUDY</Text><Text style={s.h2}>Worked examples</Text><Text style={s.caption}>3 self-check activities · offline</Text></Pressable>
   <Pressable accessibilityRole="button" onPress={()=>onActivity('virtual-labs')} style={[s.quickCard,wide&&s.half]}><Text style={s.eyebrow}>VIRTUAL LABS</Text><Text style={s.h2}>Experiment &amp; explore</Text><Text style={s.caption}>4 interactive models · offline</Text></Pressable>
  </View>}
  <View style={s.notice}><Text style={s.noticeTitle}>Supplementary drafts · educator review pending</Text><Text style={s.caption}>These materials are not approved curriculum or exam preparation. Children should use them with a responsible adult. Protected lessons, licensed books and member records still require authorised online access.</Text></View>
  <Text accessibilityRole="header" style={s.h2}>Find a learning pack</Text>
  <TextInput accessibilityLabel="Search learning packs" placeholder="Search topics, subjects or classes" placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} maxLength={120} value={query} onChangeText={changeQuery} style={s.input}/>
  <View style={s.filters}>{(['All',...offlineStages(guardian)] as const).map(level=><Pressable accessibilityRole="button" accessibilityState={{selected:level===stage}} onPress={()=>changeStage(level)} key={level} style={[s.chip,stage===level&&s.chipSelected]}><Text style={[s.chipText,stage===level&&s.chipTextSelected]}>{level}</Text></Pressable>)}</View>
  <Text accessibilityLiveRegion="polite" style={s.caption}>{results.length} {results.length===1?'learning pack':'learning packs'} · available offline</Text>
  {results.length===0?<View style={s.card}><Text style={s.h2}>No matching packs</Text><Text style={s.body}>Try another subject or clear the filters.</Text><Button title="Clear filters" secondary onPress={()=>{changeQuery('');changeStage('All');}}/></View>:<View style={s.grid}>
   {results.slice(0,limit).map(pack=><Pressable accessibilityRole="button" accessibilityLabel={'Read '+pack.title+' · '+pack.className+' · '+pack.subject} key={pack.id} onPress={()=>onPack(pack.id)} style={({pressed})=>[s.card,s.packCard,wide&&s.half,pressed&&s.pressed]}>
    <View style={s.packageHeader}><Text style={s.eyebrow}>{pack.className} · {pack.subject}</Text><View style={s.offlinePill}><Text style={s.offlineText}>OFFLINE</Text></View></View>
    <Text accessibilityRole="header" style={[s.packTitle,large&&s.largeTitle]}>{pack.title}</Text>
    <View style={s.packFooter}><Text style={s.caption}>Practice &amp; teaching guide</Text><Text style={s.open}>Read ›</Text></View>
   </Pressable>)}
  </View>}
  {limit<results.length&&<Button title={'Show '+Math.min(PAGE_SIZE,results.length-limit)+' more packs'} secondary onPress={()=>setLimit(n=>n+PAGE_SIZE)}/>}
 </>;
}
function Section({section,large}:{section:OfflineSection;large:boolean}){
 const guide=isAnswerGuide(section),[expanded,setExpanded]=useState(false);
 return <View style={s.card}>
 {guide?<Pressable accessibilityRole="button" accessibilityLabel={expanded?'Hide answer guide':'Show answer guide'} accessibilityState={{expanded}} onPress={()=>setExpanded(x=>!x)} style={s.disclosure}><Text style={[s.h2,{flex:1},large&&s.largeTitle]}>{section.title}</Text><Text style={s.open}>{expanded?'−':'+'}</Text></Pressable>:<Text accessibilityRole="header" style={[s.h2,large&&s.largeTitle]}>{section.title}</Text>}
 {guide&&!expanded?<Text style={s.caption}>Attempt the activities first, then open the guide with an educator or adult.</Text>:section.blocks.map((block,index)=>block.kind==='paragraph'?<Text key={index} style={[s.readText,large&&s.largeReading]}>{block.items[0]}</Text>:<View key={index} style={s.list}>{block.items.map((item,i)=><View key={i} style={s.listRow}><Text style={[s.number,large&&s.largeReading]}>{i+1}.</Text><Text style={[s.readText,s.listCopy,large&&s.largeReading]}>{item}</Text></View>)}</View>)}
 </View>;
}
export function OfflineReader({id,guardian,onBack,large=false}:{id:string;guardian:boolean;onBack:()=>void;large?:boolean}){
 const pack=offlinePack(id,guardian);
 if(!pack)return <View style={s.card}><Text style={s.h2}>Pack unavailable</Text><Text style={s.body}>This pack is not available in this learning area.</Text><Button title="Back to learning packs" secondary onPress={onBack}/></View>;
 return <PackReader key={pack.id} pack={pack} onBack={onBack} large={large}/>;
}
function PackReader({pack,onBack,large}:{pack:OfflinePack;onBack:()=>void;large:boolean}){
 return <>
  <Pressable accessibilityRole="button" accessibilityLabel="Back to learning packs" style={s.back} onPress={onBack}><Text style={s.open}>‹  All learning packs</Text></Pressable>
  <View style={s.readerHero}><Text style={s.heroLabel}>{pack.className.toUpperCase()} · {pack.subject.toUpperCase()}</Text><Text accessibilityRole="header" style={[s.heroTitle,large&&{fontSize:36}]}>{pack.title}</Text><Text style={s.heroBody}>Available offline · supplementary draft</Text></View>
  <View style={s.notice}><Text accessibilityRole="header" style={s.noticeTitle}>Important guidance</Text><Text style={[s.caption,large&&s.largeReading]}>{pack.notice}</Text></View>
  {pack.sections.map((section,index)=><Section key={index} section={section} large={large}/>)}
  <View style={s.statusPanel}><View style={s.statusDot}/><View style={s.statusCopy}><Text style={s.h2}>Private practice</Text><Text style={s.caption}>Nothing you read or practise here updates a grade, certificate or member record. No learner details are collected. The text matches the existing public SpeakOut draft.</Text></View></View>
  <Button title="Back to learning packs" secondary onPress={onBack}/>
 </>;
}
const s=StyleSheet.create({
 largeTitle:{fontSize:27,lineHeight:34},largeReading:{fontSize:22,lineHeight:33},
 statusPanel:{flexDirection:'row',gap:12,alignItems:'flex-start',backgroundColor:colors.softGreen,borderRadius:20,padding:17,borderWidth:1,borderColor:'#CEE6D8'},statusDot:{height:12,width:12,borderRadius:6,backgroundColor:colors.green,marginTop:8},statusCopy:{flex:1,gap:5},h2:{fontSize:19,fontWeight:'800',letterSpacing:-.25,color:colors.ink},body:{fontSize:15,lineHeight:23,color:colors.ink},caption:{fontSize:13,lineHeight:20,color:colors.muted},
 notice:{backgroundColor:colors.softGold,borderRadius:17,padding:15,gap:6,borderWidth:1,borderColor:'#EBD8B0'},noticeTitle:{fontSize:14,fontWeight:'800',color:'#785016'},quickGrid:{flexDirection:'row',flexWrap:'wrap',gap:10,justifyContent:'space-between'},quickCard:{width:'100%',minHeight:98,justifyContent:'center',borderRadius:19,padding:16,gap:6,backgroundColor:colors.softBlue,borderWidth:1,borderColor:colors.line},eyebrow:{fontSize:12,fontWeight:'800',color:colors.blue,flexShrink:1},input:{minHeight:52,backgroundColor:colors.white,borderColor:colors.line,borderWidth:1,borderRadius:15,fontSize:16,padding:13,color:colors.ink},filters:{flexDirection:'row',flexWrap:'wrap',gap:8},chip:{minHeight:44,borderRadius:22,borderWidth:1,borderColor:colors.line,backgroundColor:colors.white,justifyContent:'center',paddingHorizontal:13,paddingVertical:8},chipSelected:{borderColor:colors.navy,backgroundColor:colors.navy},chipText:{fontWeight:'700',fontSize:14,color:colors.ink},chipTextSelected:{color:colors.white},
 grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:12},card:{backgroundColor:'rgba(255,255,255,0.97)',borderRadius:22,padding:18,gap:12,borderWidth:1,borderColor:colors.line},packCard:{width:'100%'},half:{width:'48.5%'},packageHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},offlinePill:{paddingHorizontal:9,paddingVertical:6,backgroundColor:colors.softGreen,borderRadius:12},offlineText:{fontSize:10,fontWeight:'800',color:colors.green},packTitle:{color:colors.ink,fontWeight:'800',fontSize:22,letterSpacing:-.4},packFooter:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',alignItems:'center',gap:8},open:{color:colors.blue,fontSize:16,fontWeight:'800'},
 button:{minHeight:48,backgroundColor:colors.navy,borderRadius:15,padding:12,justifyContent:'center',alignItems:'center'},buttonLabel:{fontSize:15,fontWeight:'800',color:colors.white,textAlign:'center'},secondary:{backgroundColor:colors.softBlue,borderWidth:1,borderColor:colors.line},secondaryLabel:{color:colors.navy},pressed:{opacity:.72},back:{minHeight:44,justifyContent:'center'},readerHero:{backgroundColor:colors.navy,borderRadius:25,padding:22,gap:10},heroLabel:{fontSize:12,fontWeight:'800',color:colors.gold,letterSpacing:.8},heroTitle:{fontSize:30,fontWeight:'800',color:colors.white,letterSpacing:-.7},heroBody:{fontSize:15,color:'#DFEBF7',lineHeight:22},readText:{fontSize:16,lineHeight:25,color:colors.ink},list:{gap:12},listRow:{flexDirection:'row',gap:10,alignItems:'flex-start'},number:{fontSize:16,lineHeight:25,fontWeight:'800',color:colors.blue},listCopy:{flex:1},disclosure:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10,minHeight:44},
});
