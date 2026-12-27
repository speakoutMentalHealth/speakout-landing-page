import React,{useEffect,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View,ActivityIndicator} from 'react-native';
import {CORE_GRADES,corePlanFor,coreMarked,coreCount,type CoreLesson} from './core-study-model';
import {colors} from './design';

type Props={read:(planId:string)=>Promise<number>;mark:(planId:string,id:string,marked:boolean)=>Promise<number>};
function Button({title,onPress,disabled=false,selected=false}:{title:string;onPress:()=>void;disabled?:boolean;selected?:boolean}){
 return <Pressable accessibilityRole="button" accessibilityState={{disabled,selected}} disabled={disabled} onPress={onPress} style={[s.button,selected&&s.selected,disabled&&s.disabled]}><Text style={[s.buttonText,selected&&s.selectedText]}>{title}</Text></Pressable>;
}
export function CoreStudyPractice({read,mark}:Props){
 const [grade,setGrade]=useState('Primary 1'),[term,setTerm]=useState(1),[strand,setStrand]=useState(0);
 const [choosing,setChoosing]=useState(false),[mask,setMask]=useState<number|null>(null),[lesson,setLesson]=useState<CoreLesson|null>(null),[reveal,setReveal]=useState(false);
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState('Choose a class and term, then load your saved practice.');
 const generation=useRef(0),pending=useRef(false);
 const plan=corePlanFor(grade,term);
 useEffect(()=>()=>{generation.current++;pending.current=false;},[]);
 function reset(){generation.current++;setMask(null);setLesson(null);setReveal(false);setNotice('Load your saved practice to continue.');}
 async function run(lessonId?:string,marked?:boolean){
   if(pending.current)return;
   pending.current=true;setBusy(true);setNotice('Confirming with your account…');
   const attempt=++generation.current;
   try{
     const value=lessonId===undefined?await read(plan.planId):await mark(plan.planId,lessonId,marked===true);
     if(attempt!==generation.current)return;
     setMask(value);
     setNotice(lessonId===undefined?'Private account practice loaded.':'Practice confirmed. Refresh on your other device to see the change.');
   }catch{
     if(attempt!==generation.current)return;
     setMask(null);setLesson(null);setReveal(false);setNotice('Practice could not be confirmed. Reconnect and load your saved practice before making another change.');
   }finally{if(attempt===generation.current){pending.current=false;setBusy(false);}}
 }
 return <View style={s.box}>
   <Text accessibilityRole="header" style={s.title}>Core classroom practice</Text>
   <Text style={s.copy}>Original supplementary language and mathematics lessons. Informal practice, not grades or accredited results.</Text>
   <Button title={(choosing?'Close class chooser':'Class: '+grade)} disabled={busy} onPress={()=>setChoosing(v=>!v)}/>
   {choosing&&<View style={s.row}>{CORE_GRADES.map(g=><Button key={g} title={g} selected={g===grade} disabled={busy} onPress={()=>{reset();setGrade(g);setChoosing(false);}}/>)}</View>}
   <View style={s.row}>{[1,2,3].map(t=><Button key={t} title={'Term '+t} selected={term===t} disabled={busy} onPress={()=>{if(t!==term){reset();setTerm(t);}}}/>)}</View>
   <Button title={busy?'Checking account…':mask===null?'Load my saved practice':'Refresh saved practice'} disabled={busy} onPress={()=>void run()}/>
   {busy&&<ActivityIndicator color={colors.blue}/>}
   <Text accessibilityLiveRegion="polite" style={s.copy}>{notice}</Text>
   {mask!==null&&<>
     <Text style={s.count}>{coreCount(plan.planId,mask)} / 20 practised this term</Text>
     <View style={s.row}>{[0,1].map(i=><Button key={i} title={plan.lessons[i].subject} selected={strand===i} disabled={busy} onPress={()=>{setStrand(i);setLesson(null);setReveal(false);}}/>)}</View>
     {lesson?<View style={s.reader}>
       <Button title="Back to weekly lessons" disabled={busy} onPress={()=>{setLesson(null);setReveal(false);}}/>
       <Text accessibilityRole="header" style={s.title}>{lesson.title}</Text>
       <Text style={s.heading}>Learn</Text><Text style={s.copy}>{lesson.explanation}</Text>
       <Text style={s.heading}>Worked example</Text><Text style={s.copy}>{lesson.example}</Text>
       <Text style={s.heading}>Your turn</Text><Text style={s.copy}>{lesson.practice}</Text>
       <Text style={s.copy}>{grade.startsWith('Nursery')?'With a trusted adult, use safe pictures or accessible gestures. Participation is voluntary.':'Try on paper or explain your answer. Nothing you write or say is collected.'}</Text>
       <Button title={reveal?'Hide model answer':'Show model answer'} onPress={()=>setReveal(v=>!v)}/>
       {reveal&&<Text style={s.copy}>{lesson.answer}</Text>}
       <Button title={coreMarked(plan.planId,mask,lesson.id)?'Practised · Undo':'I have practised this lesson'} disabled={busy} onPress={()=>void run(lesson.id,!coreMarked(plan.planId,mask,lesson.id))}/>
     </View>:plan.lessons.filter((_,i)=>i%2===strand).map((l,i)=><Button key={l.id} title={'Week '+(i+1)+' · '+l.title+(coreMarked(plan.planId,mask,l.id)?' · Practised':'')} disabled={busy} onPress={()=>{setLesson(l);setReveal(false);}}/>)}
   </>}
 </View>;
}
const s=StyleSheet.create({
 box:{backgroundColor:'#ffffff',borderWidth:1,borderColor:'#DCE5EE',borderRadius:20,padding:18,gap:12},
 title:{fontSize:21,fontWeight:'700',color:colors.navy},heading:{fontSize:16,fontWeight:'700',color:colors.navy},copy:{fontSize:15,lineHeight:22,color:colors.muted},
 button:{minHeight:46,justifyContent:'center',borderRadius:12,paddingVertical:10,paddingHorizontal:12,borderWidth:1,borderColor:'#CBD9E7',backgroundColor:'#F6F9FC'},
 buttonText:{fontSize:15,fontWeight:'600',color:colors.navy},selected:{backgroundColor:colors.navy,borderColor:colors.navy},selectedText:{color:'#FFFFFF'},disabled:{opacity:0.55},
 row:{flexDirection:'row',flexWrap:'wrap',gap:8},count:{fontSize:18,fontWeight:'700',color:colors.navy},reader:{gap:12,paddingTop:8}
});
