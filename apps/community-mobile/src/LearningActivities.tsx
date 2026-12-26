import React,{useState} from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import type { ActivityId, DepartmentId } from './community';
import { ACTIVITY_INFO } from './department-workspaces';
import { LABS,LESSONS,practice,checkUnderstanding,fractionModel,balanceModel,circuitModel,logicModel,planCommunity,DEFAULT_PLAN,type Gate,type PlanInput } from './learning-public';
import { colors } from './design';
import { PROFESSIONAL_PROGRAMMES } from './professional-programmes';
import { OfflineLearning, OfflineReader } from './OfflineLearning';

function Button({title,onPress,secondary=false,disabled=false}:{title:string;onPress:()=>void;secondary?:boolean;disabled?:boolean}){
 return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>[s.button,secondary&&s.secondary,(pressed||disabled)&&s.faded]}><Text style={[s.buttonText,secondary&&s.secondaryText]}>{title}</Text></Pressable>;
}
function Choices<T extends string>({values,value,onChange}:{values:readonly {id:T;label:string}[];value:T;onChange:(id:T)=>void}){
 return <View style={s.choices}>{values.map(item=><Pressable key={item.id} accessibilityRole="button" accessibilityState={{selected:item.id===value}} onPress={()=>onChange(item.id)} style={[s.chip,item.id===value&&s.active]}><Text style={[s.chipText,item.id===value&&s.activeText]}>{item.label}</Text></Pressable>)}</View>;
}
function Stepper({label,value,min,max,step=1,onChange,unit=''}:{label:string;value:number;min:number;max:number;step?:number;onChange:(v:number)=>void;unit?:string}){
 return <View style={s.stepRow}><View style={s.stepCopy}><Text style={s.label}>{label}</Text><Text accessibilityLiveRegion="polite" style={s.stepValue}>{value}{unit}</Text></View>
  <Pressable accessibilityRole="button" accessibilityLabel={'Decrease '+label} accessibilityState={{disabled:value<=min}} disabled={value<=min} onPress={()=>onChange(Math.max(min,value-step))} style={[s.stepButton,value<=min&&s.faded]}><Text style={s.stepText}>−</Text></Pressable>
  <Pressable accessibilityRole="button" accessibilityLabel={'Increase '+label} accessibilityState={{disabled:value>=max}} disabled={value>=max} onPress={()=>onChange(Math.min(max,value+step))} style={[s.stepButton,value>=max&&s.faded]}><Text style={s.stepText}>+</Text></Pressable>
 </View>;
}
function SelfCheck({question,choices,check}:{question:string;choices:readonly string[];check:(i:number)=>{correct:boolean;explanation:string}}){
 const [chosen,setChosen]=useState<number|null>(null);
 const [feedback,setFeedback]=useState<{correct:boolean;explanation:string}|null>(null);
 return <View style={s.panel}><Text accessibilityRole="header" style={s.h2}>Check your understanding</Text><Text style={s.body}>{question}</Text>
  {choices.map((choice,i)=><Pressable key={i} accessibilityRole="radio" accessibilityLabel={choice} accessibilityState={{checked:chosen===i}} onPress={()=>{setChosen(i);setFeedback(null);}} style={[s.answer,chosen===i&&s.answerSelected]}><View style={[s.radio,chosen===i&&s.radioSelected]}/><Text style={s.answerText}>{choice}</Text></Pressable>)}
  <Button title="Check answer" disabled={chosen===null} onPress={()=>{if(chosen!==null)setFeedback(check(chosen));}}/>
  {feedback&&<View style={[s.feedback,{backgroundColor:feedback.correct?colors.softGreen:colors.softGold}]}><Text accessibilityLiveRegion="polite" style={s.label}>{feedback.correct?'Correct!':'Try again or review the explanation.'}</Text><Text style={s.body}>{feedback.explanation}</Text></View>}
  <Text style={s.caption}>Private practice only. Answers are not saved or graded.</Text>
 </View>;
}
function ProfessionalStudy(){
 const [track,setTrack]=useState<(typeof PROFESSIONAL_PROGRAMMES)[number]['slug']>('academic');
 const [module,setModule]=useState(0);
 const [revealed,setRevealed]=useState(false);
 const programme=PROFESSIONAL_PROGRAMMES.find(p=>p.slug===track)!;
 const lesson=programme.lessons[module];
 return <>
  <Text style={s.caption}>Introductory supplementary study · not accredited or graded. Try each exercise independently before viewing feedback.</Text>
  <Choices values={PROFESSIONAL_PROGRAMMES.map(p=>({id:p.slug,label:p.title}))} value={track} onChange={id=>{setTrack(id);setModule(0);setRevealed(false);}}/>
  <View style={s.panel}><Text accessibilityRole="header" style={s.h2}>{programme.title}</Text><Text style={s.body}>{programme.outcomes}</Text>
   {programme.lessons.map((lesson,i)=><Button key={lesson[0]} title={'Module '+(i+1)+': '+lesson[0]} secondary={module!==i} onPress={()=>{setModule(i);setRevealed(false);}}/>)}
  </View>
  <View style={s.panel}><Text accessibilityRole="header" style={s.h2}>{lesson[0]}</Text><Text style={s.body}>{lesson[1]}</Text>
   <Text style={s.label}>Worked example</Text><Text style={s.body}>{lesson[2]}</Text>
   <Text style={s.label}>Practise</Text><Text style={s.body}>{lesson[3]}</Text>
   <Button title={revealed?'Hide feedback':'Check your understanding'} secondary onPress={()=>setRevealed(v=>!v)}/>
   {revealed&&<Text accessibilityLiveRegion="polite" style={s.body}>{lesson[4]}</Text>}
  </View>
  <View style={s.panel}><Text accessibilityRole="header" style={s.h2}>Portfolio project</Text><Text style={s.body}>{programme.project}</Text><Text style={s.caption}>Keep your own project privately; no grades, submissions or private information are stored by this activity.</Text></View>
 </>;
}
function SchoolGuidedStudy(){
 const [id,setId]=useState<(typeof LESSONS)[number]['id']>('fractions');const lesson=LESSONS.find(x=>x.id===id)!;
 return <><Choices values={LESSONS.map(x=>({id:x.id,label:x.subject}))} value={id} onChange={setId}/>
  <View style={s.panel}><Text style={s.eyebrow}>{lesson.subject.toUpperCase()}</Text><Text accessibilityRole="header" style={s.h2}>{lesson.title}</Text><Text style={s.body}>{lesson.example}</Text>
   {lesson.steps.map((step,i)=><View key={step} style={s.stepLine}><View style={s.stepNumber}><Text style={s.label}>{i+1}</Text></View><Text style={[s.body,{flex:1}]}>{step}</Text></View>)}</View>
  <SelfCheck key={id} question={lesson.question} choices={lesson.choices} check={i=>practice(id,i)}/></>;
}

function GuidedStudy(){
 const [mode,setMode]=useState<'school'|'professional'>('school');
 return <><Choices values={[{id:'school',label:'School examples'},{id:'professional',label:'Professional study'}] as const} value={mode} onChange={setMode}/>
 {mode==='school'?<SchoolGuidedStudy/>:<ProfessionalStudy/>}</>;
}
function Fraction(){
 const [parts,setParts]=useState(4),[selected,setSelected]=useState(2);
 const m=fractionModel(parts,selected);
 return <View style={s.panel}><Stepper label="Equal parts" value={parts} min={2} max={12} onChange={v=>{setParts(v);setSelected(Math.min(v,selected));}}/><Stepper label="Selected parts" value={selected} min={0} max={parts} onChange={setSelected}/>
 <View accessible accessibilityLabel={selected+' of '+parts+' equal parts selected'} style={s.fractionGrid}>{Array.from({length:parts},(_,i)=><View key={i} style={[s.fractionBlock,i<selected&&s.fractionOn]}/>)}</View><View style={s.metricPanel}><Text style={s.metric}>{selected}/{parts} = {m.numerator}/{m.denominator}</Text><Text style={s.caption}>{Number(m.percent.toFixed(1))}% selected</Text></View></View>;
}
function Balance(){
 const [lf,setLf]=useState(4),[ld,setLd]=useState(2),[rf,setRf]=useState(2),[rd,setRd]=useState(4);const m=balanceModel(lf,ld,rf,rd);
 return <View style={s.panel}><Text style={s.h2}>Left side</Text><Stepper label="Left force (N)" value={lf} min={1} max={10} onChange={setLf}/><Stepper label="Left distance (m)" value={ld} min={1} max={5} onChange={setLd}/><Text style={s.h2}>Right side</Text><Stepper label="Right force (N)" value={rf} min={1} max={10} onChange={setRf}/><Stepper label="Right distance (m)" value={rd} min={1} max={5} onChange={setRd}/><View style={s.metricPanel}><Text style={s.metric}>{m.left} : {m.right} N·m</Text><Text style={s.body}>{m.tilt==='balanced'?'The moments are balanced.':'The '+m.tilt+' side has the larger turning effect.'}</Text></View></View>;
}
function Circuit(){
 const [voltage,setVoltage]=useState(6),[resistance,setResistance]=useState(3),[closed,setClosed]=useState(true);const m=circuitModel(voltage,resistance,closed);
 return <View style={s.panel}><Stepper label="Virtual voltage (V)" value={voltage} min={1} max={12} onChange={setVoltage}/><Stepper label="Resistance (Ω)" value={resistance} min={1} max={12} onChange={setResistance}/><View style={s.stepRow}><Text style={[s.label,{flex:1}]}>Closed virtual circuit</Text><Switch accessibilityLabel="Closed virtual circuit" value={closed} onValueChange={setClosed}/></View><View style={s.metricPanel}><Text style={s.metric}>{Number(m.current.toFixed(2))} A</Text><Text style={s.body}>{Number(m.power.toFixed(2))} W · {closed?'Closed':'Open'} virtual circuit</Text></View><Text style={s.caption}>Ideal mathematical model only, not instructions for real electrical work.</Text></View>;
}
function Logic(){
 const [gate,setGate]=useState<Gate>('AND'),[a,setA]=useState(1),[b,setB]=useState(0);const m=logicModel(gate,a,b);
 return <View style={s.panel}><Choices values={(['AND','OR','XOR','NOT'] as const).map(id=>({id,label:id}))} value={gate} onChange={setGate}/><Stepper label="Input A" value={a} min={0} max={1} onChange={setA}/>{gate!=='NOT'&&<Stepper label="Input B" value={b} min={0} max={1} onChange={setB}/>}<View style={s.metricPanel}><Text style={s.metric}>{m.output}</Text><Text style={s.body}>{gate} gate output</Text></View></View>;
}
function Labs(){
 const [id,setId]=useState<(typeof LABS)[number]['id']>('fractions');const item=LABS.find(x=>x.id===id)!;
 return <><Choices values={LABS.map(x=>({id:x.id,label:x.title}))} value={id} onChange={setId}/><View style={s.intro}><Text style={s.eyebrow}>{item.stage.toUpperCase()}</Text><Text accessibilityRole="header" style={s.h2}>{item.title}</Text><Text style={s.body}>{item.summary}</Text></View>
 {id==='fractions'?<Fraction/>:id==='balance'?<Balance/>:id==='circuit'?<Circuit/>:<Logic/>}
 <SelfCheck key={id} question={item.question} choices={item.choices} check={i=>checkUnderstanding(id,i)}/></>;
}
const PLAN_FIELDS:readonly {key:keyof PlanInput;label:string;min:number;max:number;step:number}[]=[
 {key:'minutes',label:'Available minutes per day',min:60,max:480,step:15},{key:'sessionMinutes',label:'Minutes per session',min:20,max:120,step:5},{key:'transition',label:'Transition minutes',min:0,max:30,step:5},{key:'days',label:'Days per week',min:1,max:7,step:1},{key:'groups',label:'Learning groups',min:1,max:12,step:1},{key:'learnersPerGroup',label:'Learners per group',min:1,max:50,step:1}];
function Planner(){
 const [input,setInput]=useState({...DEFAULT_PLAN});const m=planCommunity(input);
 return <><View style={s.panel}><Text style={s.body}>Adjust the example capacity of a proposed learning space. These estimates do not schedule sessions, register participants or reserve a venue.</Text>{PLAN_FIELDS.map(f=><Stepper key={f.key} label={f.label} min={f.min} max={f.max} step={f.step} value={input[f.key]} onChange={v=>setInput(prev=>({...prev,[f.key]:v}))}/>)}<Button title="Reset example values" secondary onPress={()=>setInput({...DEFAULT_PLAN})}/></View>
 <View style={s.panel}><Text accessibilityRole="header" style={s.h2}>Illustrative capacity</Text><View style={s.grid}>{[{v:m.daily,t:'Sessions per day'},{v:m.weeklySlots,t:'Weekly slots'},{v:m.learners,t:'Learners'},{v:m.minimumSessionsPerGroup,t:'Minimum sessions per group'}].map(x=><View key={x.t} style={s.stat}><Text style={s.metric}>{x.v}</Text><Text style={s.caption}>{x.t}</Text></View>)}</View><Text style={s.body}>{m.minimumSessionsPerGroup===0?'Not every group can receive a session in this proposed week. Increase capacity or reduce groups.':m.groupsWithExtraSession+' groups could receive one extra session in an evenly rotated week.'}</Text><Text style={s.caption}>No actual reservation is made.</Text></View></>;
}
export function LearningActivity({id,department,pack,onBack,onPack,onClosePack,onActivity,backLabel='Back to department'}:{id:ActivityId;department:DepartmentId;pack?:string;onBack:()=>void;onPack:(id:string)=>void;onClosePack:()=>void;onActivity:(id:ActivityId)=>void;backLabel?:string}){
 if(id==='learning-catalog'&&pack)return <OfflineReader id={pack} guardian={department==='children'} onBack={onClosePack}/>;
 const item=ACTIVITY_INFO[id];
 return <><Pressable accessibilityRole="button" onPress={onBack} style={s.back}><Text style={s.link}>‹  {backLabel}</Text></Pressable>
 <View style={s.hero}><View style={s.heroMark}><Text accessible={false} style={s.heroSymbol}>{item.mark}</Text></View><View style={s.heroCopy}><Text style={s.heroEyebrow}>NATIVE · OFFLINE</Text><Text accessibilityRole="header" style={s.heroTitle}>{item.title}</Text><Text style={s.heroBody}>{item.description}</Text></View></View>
 {id==='guided-study'?<GuidedStudy/>:id==='virtual-labs'?<Labs/>:id==='learning-catalog'?<OfflineLearning guardian={department==='children'} onPack={onPack} onActivity={department==='academy'?onActivity:undefined}/>:<Planner/>}
 <Text style={s.caption}>Public development activity. No account, result history or private information is saved.</Text></>;
}
const s=StyleSheet.create({
 hero:{backgroundColor:colors.navy,borderRadius:25,padding:21,gap:13,flexDirection:'row',alignItems:'flex-start'},heroMark:{height:47,width:47,borderRadius:15,alignItems:'center',justifyContent:'center',backgroundColor:colors.gold},heroSymbol:{fontSize:26,fontWeight:'800',color:colors.navy},heroCopy:{flex:1,gap:7},heroEyebrow:{fontSize:11,fontWeight:'800',letterSpacing:1,color:colors.gold},heroTitle:{fontSize:27,color:colors.white,fontWeight:'800',letterSpacing:-.7},heroBody:{fontSize:15,lineHeight:22,color:'#DCE8F5'},back:{minHeight:44,justifyContent:'center'},link:{fontSize:15,fontWeight:'800',color:colors.blue},
 panel:{backgroundColor:colors.white,borderWidth:1,borderColor:colors.line,borderRadius:22,padding:17,gap:12},intro:{gap:5},h2:{fontSize:20,fontWeight:'800',color:colors.ink,letterSpacing:-.4},body:{fontSize:15,lineHeight:23,color:colors.muted},caption:{fontSize:13,lineHeight:20,color:colors.muted},eyebrow:{fontSize:12,fontWeight:'800',letterSpacing:.6,color:colors.blue},label:{fontSize:15,fontWeight:'800',color:colors.ink},choices:{flexDirection:'row',flexWrap:'wrap',gap:8},chip:{borderRadius:18,borderWidth:1,borderColor:colors.line,minHeight:44,justifyContent:'center',paddingVertical:10,paddingHorizontal:14,backgroundColor:colors.white},chipText:{fontSize:14,fontWeight:'700',color:colors.ink},active:{backgroundColor:colors.navy,borderColor:colors.navy},activeText:{color:colors.white},
 button:{minHeight:48,padding:13,borderRadius:14,backgroundColor:colors.blue,alignItems:'center',justifyContent:'center'},buttonText:{fontWeight:'800',fontSize:15,textAlign:'center',color:colors.white},secondary:{backgroundColor:colors.softBlue,borderWidth:1,borderColor:colors.line},secondaryText:{color:colors.navy},faded:{opacity:.45},answer:{flexDirection:'row',alignItems:'center',minHeight:48,gap:10,borderWidth:1,borderColor:colors.line,borderRadius:14,padding:12},answerSelected:{backgroundColor:colors.softBlue,borderColor:colors.blue},answerText:{fontSize:16,color:colors.ink,flex:1},radio:{height:18,width:18,borderRadius:10,borderWidth:2,borderColor:'#748BA4'},radioSelected:{borderWidth:5,borderColor:colors.blue},feedback:{padding:14,borderRadius:14,gap:6},
 stepRow:{flexDirection:'row',alignItems:'center',gap:9,minHeight:48},stepCopy:{flex:1,gap:3},stepValue:{fontSize:20,fontWeight:'800',color:colors.blue},stepButton:{width:46,height:46,borderRadius:14,justifyContent:'center',alignItems:'center',backgroundColor:colors.softBlue,borderWidth:1,borderColor:colors.line},stepText:{fontSize:25,color:colors.blue,fontWeight:'700'},stepLine:{flexDirection:'row',gap:9,alignItems:'flex-start'},stepNumber:{width:32,height:32,backgroundColor:colors.softBlue,borderRadius:10,alignItems:'center',justifyContent:'center'},fractionGrid:{flexDirection:'row',flexWrap:'wrap',gap:5},fractionBlock:{width:38,height:42,borderRadius:8,backgroundColor:colors.paper,borderWidth:1,borderColor:colors.line},fractionOn:{backgroundColor:colors.blue,borderColor:colors.blue},metricPanel:{backgroundColor:colors.softBlue,padding:17,borderRadius:16,gap:5},metric:{fontSize:25,fontWeight:'800',color:colors.blue},input:{minHeight:50,backgroundColor:colors.white,borderWidth:1,borderColor:colors.line,borderRadius:14,padding:13,fontSize:16,color:colors.ink},grid:{flexDirection:'row',flexWrap:'wrap',gap:10,justifyContent:'space-between'},resource:{width:'100%'},stat:{flexGrow:1,flexBasis:115,padding:13,borderRadius:15,backgroundColor:colors.softBlue,gap:5},error:{fontSize:15,color:colors.error}
});
