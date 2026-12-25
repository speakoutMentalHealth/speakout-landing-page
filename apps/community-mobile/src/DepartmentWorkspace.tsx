import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { ActivityId, DepartmentId } from './community';
import { ACTIVITY_INFO, BROWSER_SERVICES, WORKSPACES } from './department-workspaces';
import { colors, layoutFor, zoneTheme } from './design';
import { DEPARTMENT_EXPERIENCE, departmentById } from './community';

export function DepartmentWorkspace({department,onActivity,onBrowser}:{department:DepartmentId;onActivity:(activity:ActivityId)=>void;onBrowser:(url:string)=>void}) {
 const workspace=WORKSPACES[department],place=departmentById(department)!,theme=zoneTheme[place.zone];
 const online=workspace.services.map(id=>BROWSER_SERVICES[id]);
 const primary=place.web?{title:DEPARTMENT_EXPERIENCE[department].action,description:online.find(item=>item.url===place.web)?.description??'Continue to the existing department service.',url:place.web}:null;
 const services=primary?[primary,...online.filter(item=>item.url!==primary.url)]:online;
 const {width,fontScale}=useWindowDimensions();
 const wide=layoutFor(width,fontScale).wideHero;
 return <View style={s.wrap}>
  <View style={s.intro}><Text accessibilityRole="header" style={s.title}>{workspace.title}</Text><Text style={s.copy}>{workspace.description}</Text></View>
  {workspace.activities.length>0&&<View style={s.grid}>{workspace.activities.map(id=>{
   const item=ACTIVITY_INFO[id];return <Pressable key={id} accessibilityRole="button" accessibilityLabel={item.title+', available offline'}
     onPress={()=>onActivity(id)} style={({pressed})=>[s.nativeCard,wide&&s.half,pressed&&s.pressed]}>
    <View style={s.nativeTop}><View style={[s.mark,{backgroundColor:theme.tint}]}><Text accessible={false} style={[s.markText,{color:theme.accent}]}>{item.mark}</Text></View><Text style={s.offlinePill}>IN APP · OFFLINE</Text></View>
    <Text style={s.cardTitle}>{item.title}</Text><Text style={s.copy}>{item.description}</Text>
    <Text style={s.nativeLabel}>Open activity</Text>
   </Pressable>;})}</View>}
  <Text accessibilityRole="header" style={s.subheading}>Existing online services</Text>
  <View style={s.grid}>{services.map(item=>{return <Pressable key={item.url} accessibilityRole="link" accessibilityLabel={item.title+', opens browser'} onPress={()=>onBrowser(item.url)} style={({pressed})=>[s.service,wide&&s.half,pressed&&s.pressed]}>
   <View style={s.flex}><Text style={s.cardTitle}>{item.title}</Text><Text style={s.copy}>{item.description}</Text><Text style={s.browserLabel}>Opens browser</Text></View><Text accessible={false} style={s.arrow}>↗</Text>
  </Pressable>;})}</View>
  {'note' in workspace&&<View style={[s.notice,{backgroundColor:theme.tint}]}><Text style={[s.noticeText,{color:theme.accent}]}>{workspace.note}</Text></View>}
 </View>;
}
const s=StyleSheet.create({
 wrap:{gap:13},intro:{gap:5},title:{fontSize:24,fontWeight:'800',color:colors.ink,letterSpacing:-.6},copy:{fontSize:15,lineHeight:22,color:colors.muted},grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:10},
 nativeCard:{width:'100%',backgroundColor:colors.white,borderRadius:22,padding:17,borderWidth:1,borderColor:colors.line,gap:8,minHeight:140},half:{width:'48.5%'},pressed:{opacity:.72},nativeTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},mark:{height:42,width:42,borderRadius:15,alignItems:'center',justifyContent:'center'},markText:{fontSize:23,fontWeight:'800'},offlinePill:{color:colors.green,fontWeight:'800',fontSize:11,letterSpacing:.6,flexShrink:1,textAlign:'right'},cardTitle:{fontSize:17,fontWeight:'800',color:colors.ink},nativeLabel:{fontSize:14,color:colors.blue,fontWeight:'800',marginTop:5},subheading:{fontSize:19,fontWeight:'800',color:colors.ink,marginTop:4},service:{width:'100%',flexDirection:'row',alignItems:'center',gap:12,minHeight:80,padding:15,backgroundColor:colors.white,borderWidth:1,borderColor:colors.line,borderRadius:17},flex:{flex:1,gap:4},arrow:{color:colors.blue,fontSize:22,fontWeight:'700',flexShrink:0},browserLabel:{fontSize:12,color:colors.blue,fontWeight:'700'},notice:{padding:15,borderRadius:17},noticeText:{fontSize:14,lineHeight:21,fontWeight:'600'}
});
