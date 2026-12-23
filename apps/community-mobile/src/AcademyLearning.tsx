import React,{useCallback,useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import type {AcademyRequest,AcademyResult,Catalogue,CatalogueQuery,Lesson} from './academy-api';
import {colors} from './design';

const initial:CatalogueQuery={page:0,search:'',level:'',subject:''};
const notice='Original supplementary lesson previews · Educator and curriculum review pending. Not a graded course, official curriculum certification or accredited assessment.';
type Props={enabled:boolean;approved:boolean;read:(request:AcademyRequest)=>Promise<AcademyResult>;onBack:()=>void;onAccount:()=>void};
function Button({title,onPress,primary=false,disabled=false}:{title:string;onPress:()=>void;primary?:boolean;disabled?:boolean}){
  return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>[s.button,primary&&s.primary,disabled&&s.disabled,pressed&&s.pressed]}><Text style={[s.buttonText,primary&&s.primaryText]}>{title}</Text></Pressable>;
}
function Selector({label,options,value,onChange}:{label:string;options:string[];value:string;onChange:(v:string)=>void}){
  const [expanded,setExpanded]=useState(false);
  return <View style={s.selector}><Button title={label+': '+(value||'All')+(expanded?'  −':'  +')} onPress={()=>setExpanded(x=>!x)}/>
    {expanded&&<View style={s.chips}>{['',...options].map(v=><Pressable key={v||'_all'} accessibilityRole="button" accessibilityState={{selected:value===v}} onPress={()=>{onChange(v);setExpanded(false);}} style={[s.chip,value===v&&s.chipActive]}><Text style={[s.chipText,value===v&&s.chipTextActive]}>{v||'All'}</Text></Pressable>)}</View>}</View>;
}
function LessonView({lesson,onBack}:{lesson:Lesson;onBack:()=>void}){
  const [answers,setAnswers]=useState<Record<number,number>>({});
  const score=lesson.questions.filter((question,i)=>answers[i]===question.answer).length,answered=Object.keys(answers).length;
  return <>
    <Button title="‹ Back to lessons" onPress={onBack}/>
    <View style={s.hero}><Text style={s.kicker}>{lesson.level} · {lesson.subject}{lesson.durationMinutes?' · '+lesson.durationMinutes+' min':''}</Text><Text accessibilityRole="header" style={s.heroTitle}>{lesson.title}</Text><Text style={s.heroBody}>{lesson.objective}</Text></View>
    <View style={s.notice}><Text style={s.noticeText}>{notice}</Text></View>
    {lesson.prerequisites&&<View style={s.panel}><Text style={s.h2}>Before you begin</Text><Text style={s.body}>{lesson.prerequisites}</Text></View>}
    {lesson.sections.map((section,i)=><View key={i} style={s.panel}><Text accessibilityRole="header" style={s.h2}>{section.heading}</Text><Text style={s.body}>{section.text}</Text></View>)}
    {lesson.questions.length>0&&<><View style={s.panel}><Text accessibilityRole="header" style={s.h2}>Check your understanding</Text><Text accessibilityLiveRegion="polite" style={s.body}>{answered} of {lesson.questions.length} answered · {score} correct. This practice is not saved or graded.</Text></View>
      {lesson.questions.map((q,i)=><View key={i} style={s.panel}><Text style={s.h2}>{i+1}. {q.prompt}</Text>{q.choices.map((choice,j)=><Pressable key={j} accessibilityRole="radio" accessibilityState={{selected:answers[i]===j}} onPress={()=>setAnswers(previous=>({...previous,[i]:j}))} style={[s.option,answers[i]===j&&s.chipActive]}><Text style={[s.body,answers[i]===j&&s.chipTextActive]}>{choice}</Text></Pressable>)}{answers[i]!==undefined&&<View style={s.feedback}><Text accessibilityLiveRegion="polite" style={s.feedbackText}>{answers[i]===q.answer?'Correct. ':'Try again. '}{q.explanation}</Text></View>}</View>)}
      <Button title="Reset self-check" onPress={()=>setAnswers({})}/></>}
    <Button title="Browse more lessons" onPress={onBack} primary/>
  </>;
}
export function AcademyLearning({enabled,approved,read,onBack,onAccount}:Props){
  const [query,setQuery]=useState<CatalogueQuery>(initial),[search,setSearch]=useState('');
  const [catalogue,setCatalogue]=useState<Catalogue|null>(null),[lesson,setLesson]=useState<Lesson|null>(null);
  const [loading,setLoading]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState<AcademyRequest|null>(null);
  const requestId=useRef(0);
  const run=useCallback(async(input:AcademyRequest)=>{
    if(!enabled||!approved)return;
    const attempt=++requestId.current;setLoading(true);setError('');setRetry(null);setLesson(null);
    if(input.action==='catalogue')setCatalogue(null);
    try{
      const result=await read(input);
      if(attempt!==requestId.current)return;
      if(input.action==='catalogue'&&'items' in result)setCatalogue(result);
      else if(input.action==='lesson'&&'sections' in result)setLesson(result);
      else throw new Error('Unexpected Academy response.');
    }catch(e){if(attempt===requestId.current){setError(e instanceof Error?e.message:'The Academy service is unavailable.');setRetry(input);}}
    finally{if(attempt===requestId.current)setLoading(false);}
  },[enabled,approved,read]);
  useEffect(()=>{
    if(enabled&&approved)void run({action:'catalogue',...initial});
    else {++requestId.current;setCatalogue(null);setLesson(null);setError('');setRetry(null);setLoading(false);}
    return ()=>{++requestId.current;};
  },[enabled,approved,run]);
  const browse=(next:CatalogueQuery)=>{setQuery(next);void run({action:'catalogue',...next});};
  if(!enabled||!approved)return <><Button title="‹ Academy" onPress={onBack}/><View style={s.hero}><Text accessibilityRole="header" style={s.heroTitle}>Class &amp; subject lessons</Text><Text style={s.heroBody}>{enabled?'Use your approved SpeakOut account to open the protected Academy collection.':'Protected Academy access is not enabled in this build.'}</Text></View><View style={s.notice}><Text style={s.noticeText}>{notice}</Text></View>{enabled&&<Button title="Open account" onPress={onAccount} primary/>}</>;
  if(lesson)return <LessonView key={lesson.id} lesson={lesson} onBack={()=>{setLesson(null);setError('');setRetry(null);}}/>;
  return <>
    <Button title="‹ Academy" onPress={onBack}/>
    <View style={s.hero}><Text style={s.kicker}>SPEAKOUT ACADEMY</Text><Text accessibilityRole="header" style={s.heroTitle}>Class &amp; subject lessons</Text><Text style={s.heroBody}>Explore the same protected lesson collection used by School Without Walls.</Text></View>
    <View style={s.notice}><Text style={s.noticeText}>{notice}</Text></View>
    <View style={s.panel}><Text accessibilityRole="header" style={s.h2}>Find a lesson</Text><TextInput accessibilityLabel="Search Academy lessons" value={search} onChangeText={setSearch} onSubmitEditing={()=>browse({...query,search:search.trim(),page:0})} returnKeyType="search" placeholder="Topic, class or subject" placeholderTextColor={colors.muted} maxLength={120} style={s.input}/>
      <Button title="Search" primary disabled={loading} onPress={()=>browse({...query,search:search.trim(),page:0})}/>
      {catalogue&&<><Selector label="Class" options={catalogue.levels} value={query.level} onChange={level=>browse({...query,level,page:0})}/><Selector label="Subject" options={catalogue.subjects} value={query.subject} onChange={subject=>browse({...query,subject,page:0})}/></>}
      {(query.search||query.level||query.subject)?<Button title="Clear search and filters" disabled={loading} onPress={()=>{setSearch('');browse(initial);}}/>:null}
    </View>
    {loading&&<View style={s.panel}><ActivityIndicator color={colors.blue}/><Text accessibilityLiveRegion="polite" style={s.body}>Loading protected Academy materials…</Text></View>}
    {!!error&&<View style={s.panel}><Text accessibilityLiveRegion="polite" style={s.body}>{error}</Text>{retry&&<Button title="Try again" primary onPress={()=>void run(retry)}/>}</View>}
    {catalogue&&!loading&&<><Text accessibilityLiveRegion="polite" style={s.body}>{catalogue.total} matching lesson{catalogue.total===1?'':'s'}</Text>
      {catalogue.items.map(item=><Pressable key={item.id} accessibilityRole="button" onPress={()=>void run({action:'lesson',lessonId:item.id})} style={({pressed})=>[s.panel,pressed&&s.pressed]}><Text style={s.meta}>{item.level} · {item.subject}{item.durationMinutes?' · '+item.durationMinutes+' min':''}</Text><Text style={s.h2}>{item.title}</Text><Text style={s.body}>{item.objective}</Text><Text style={s.link}>Open lesson ›</Text></Pressable>)}
      {catalogue.total===0&&<View style={s.panel}><Text style={s.body}>No lessons match these filters. Try a different subject, class or search.</Text></View>}
      {catalogue.total>catalogue.pageSize&&<View style={s.chips}><Button title="Previous" disabled={catalogue.page===0} onPress={()=>browse({...query,page:catalogue.page-1})}/><Button title="Next" disabled={(catalogue.page+1)*catalogue.pageSize>=catalogue.total} onPress={()=>browse({...query,page:catalogue.page+1})}/></View>}</>}
  </>;
}
const s=StyleSheet.create({
 hero:{backgroundColor:colors.navy,borderRadius:24,padding:24,gap:9},heroTitle:{fontSize:30,fontWeight:'800',color:colors.white,letterSpacing:-.8},heroBody:{fontSize:15,lineHeight:24,color:'#DCE8F5'},kicker:{fontSize:12,fontWeight:'800',color:colors.gold,letterSpacing:.7},
 panel:{backgroundColor:colors.white,borderRadius:20,padding:17,gap:10,borderWidth:1,borderColor:colors.line},h2:{fontSize:19,fontWeight:'800',color:colors.ink},body:{fontSize:15,lineHeight:24,color:colors.ink},meta:{fontSize:12,fontWeight:'700',color:colors.blue},link:{fontSize:14,color:colors.blue,fontWeight:'800'},notice:{padding:16,borderRadius:16,backgroundColor:colors.softGold},noticeText:{fontSize:14,lineHeight:21,color:'#604314'},
 button:{borderColor:colors.line,borderWidth:1,backgroundColor:colors.white,borderRadius:14,padding:13,minHeight:48,justifyContent:'center'},buttonText:{fontSize:15,fontWeight:'700',color:colors.blue,textAlign:'center'},primary:{backgroundColor:colors.navy,borderColor:colors.navy},primaryText:{color:colors.white},disabled:{opacity:.5},pressed:{opacity:.76},
 input:{borderWidth:1,borderColor:colors.line,borderRadius:13,padding:13,fontSize:16,color:colors.ink,minHeight:48},selector:{gap:8},chips:{flexDirection:'row',flexWrap:'wrap',gap:8},chip:{padding:11,borderRadius:13,borderColor:colors.line,borderWidth:1,minHeight:44,justifyContent:'center'},chipActive:{backgroundColor:colors.navy,borderColor:colors.navy},chipText:{color:colors.ink,fontSize:14,fontWeight:'600'},chipTextActive:{color:colors.white},option:{borderWidth:1,borderColor:colors.line,borderRadius:12,padding:13,minHeight:48},feedback:{padding:12,backgroundColor:colors.softGreen,borderRadius:12},feedbackText:{fontSize:14,lineHeight:22,color:colors.ink}
});
