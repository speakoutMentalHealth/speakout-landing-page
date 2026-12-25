import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {Image} from 'expo-image';
import {colors} from './design';
import type {Access,Book,BookSummary,Catalogue,CatalogueQuery,LibraryRequest,LibraryResult,Section,Shelf,ViewMode} from './library-api';
const initial:CatalogueQuery={page:0,search:'',category:'',access:'all',view:'all'};
const accessName={free:'Free',members:'Approved members',paid:'Paid · web library'};
type Props={enabled:boolean;approved:boolean;lowData:boolean;scrollTop:()=>void;read:(request:LibraryRequest)=>Promise<LibraryResult>;onBack:()=>void;onAccount:()=>void;onWebBook:(id?:string)=>void};
function Action({label,onPress,disabled=false,secondary=false}:{label:string;onPress:()=>void;disabled?:boolean;secondary?:boolean}){
 return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[s.action,secondary&&s.secondary,disabled&&s.disabled]}><Text style={[s.actionText,secondary&&s.secondaryText]}>{label}</Text></Pressable>;
}
function Chip({label,selected,onPress}:{label:string;selected:boolean;onPress:()=>void}){
 return <Pressable accessibilityRole="button" accessibilityState={{selected}} onPress={onPress} style={[s.chip,selected&&s.chipActive]}><Text style={[s.chipText,selected&&s.chipActiveText]}>{label}</Text></Pressable>;
}
export function LibraryLearning({enabled,approved,lowData,scrollTop,read,onBack,onAccount,onWebBook}:Props){
 const [query,setQuery]=useState(initial),[search,setSearch]=useState(''),[catalogue,setCatalogue]=useState<Catalogue|null>(null);
 const [shelf,setShelf]=useState<Shelf|null>(null),[book,setBook]=useState<Book|null>(null),[section,setSection]=useState<Section|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[retry,setRetry]=useState(0);
 const generation=useRef(0),active=useRef(false),inFlight=useRef(false);
 const identity=useRef(approved);identity.current=approved;
 useEffect(()=>{active.current=true;return()=>{active.current=false;generation.current++;};},[]);
 useEffect(()=>{generation.current++;inFlight.current=false;setBook(null);setSection(null);setShelf(null);setCatalogue(null);setQuery(initial);setSearch('');setBusy(false);setNotice('');setError('');},[approved]);
 function begin(){if(inFlight.current)return null;inFlight.current=true;setBusy(true);setError('');setNotice('');return {id:++generation.current,approved};}
 const current=(x:{id:number;approved:boolean})=>active.current&&generation.current===x.id&&identity.current===x.approved;
 function finish(x:{id:number;approved:boolean}){if(current(x)){inFlight.current=false;setBusy(false);}}
 function failure(e:unknown,x:{id:number;approved:boolean}){if(current(x))setError(e instanceof Error?e.message:'Library service unavailable.');}
 useEffect(()=>{
  if(!enabled||(query.view!=='all'&&!approved))return;
  const x={id:++generation.current,approved};inFlight.current=true;setBusy(true);setError('');setCatalogue(null);
  void (async()=>{try{
   const result=await read({action:'catalogue',...query}) as Catalogue;
   if(current(x))setCatalogue(result);
   if(approved){try{const personal=await read({action:'shelf'}) as Shelf;if(current(x))setShelf(personal);}catch{if(current(x)){setShelf(null);setNotice('Personal shelf could not be loaded. Browse or retry.');}}}
  }catch(e){failure(e,x);}finally{finish(x);}})();
  return()=>{generation.current++;inFlight.current=false;};
 },[query,approved,enabled,read,retry]);
 function filter(patch:Partial<CatalogueQuery>){if(busy)return;setQuery(q=>({...q,...patch,page:0}));}
 async function open(b:BookSummary){
  if(busy)return;
  if(!b.nativeReader||b.access==='paid'){onWebBook(b.id);return;}
  if(b.access==='members'&&!approved){onAccount();return;}
  const x=begin();if(!x)return;
  try{
   const result=await read({action:'book',bookId:b.id}) as Book;
   if(!current(x))return;
   const index=result.progress?.currentSlideIndex??0;
   const part=await read({action:'section',bookId:b.id,edition:result.edition,index}) as Section;
   if(!current(x))return;
   if(part.section.id!==result.sections[index]?.id||part.section.title!==result.sections[index]?.title)throw Error('Reading edition changed. Reopen the book.');
   setBook(result);setSection(part);scrollTop();
  }catch(e){failure(e,x);}finally{finish(x);}
 }
 async function navigate(index:number){
  if(!book||!section||index<0||index>=book.sections.length)return;
  const x=begin();if(!x)return;
  try{const part=await read({action:'section',bookId:book.book.id,edition:book.edition,index}) as Section;
   if(!current(x))return;
   if(part.section.id!==book.sections[index].id||part.section.title!==book.sections[index].title)throw Error('Reading edition changed. Reopen the book.');
   setSection(part);scrollTop();
  }catch(e){if(current(x))setSection(null);failure(e,x);}finally{finish(x);}
 }
 async function save(complete:boolean){
  if(!book||!section||!approved||book.progress?.conflict)return;
  const x=begin();if(!x)return;
  try{const result=await read({action:'save-progress',bookId:book.book.id,edition:book.edition,currentSlideIndex:section.index,completedSlides:complete?[section.index]:[]}) as {progress:NonNullable<Book['progress']>};
   if(!current(x))return;
   if(result.progress.currentSlideIndex>=book.sections.length||result.progress.completedSlides.some(i=>i>=book.sections.length)||result.progress.percent!==Math.round(result.progress.completedSlides.length/book.sections.length*100))throw Error('Unexpected reading progress.');
   setBook({...book,progress:result.progress});setNotice(result.progress.percent===100?'Book completed. Progress saved.':'Reading progress saved to your account.');
  }catch(e){failure(e,x);}finally{finish(x);}
 }
 async function favorite(b:BookSummary){
  if(!approved){onAccount();return;}if(!shelf)return;
  const x=begin();if(!x)return;
  const next=!shelf.favorites.includes(b.id);
  try{
   await read({action:'favorite',bookId:b.id,favorite:next});
   if(!current(x))return;
   setShelf({...shelf,favorites:next?[...shelf.favorites,b.id]:shelf.favorites.filter(id=>id!==b.id)});
   setNotice(next?'Saved to your personal shelf.':'Removed from your personal shelf.');
   if(query.view==='saved'&&!next)setRetry(n=>n+1);
  }catch(e){failure(e,x);}finally{finish(x);}
 }
 function closeBook(){generation.current++;inFlight.current=false;setBook(null);setSection(null);setBusy(false);setError('');setNotice('');setRetry(n=>n+1);scrollTop();}
 const errorPanel=error?<View accessibilityLiveRegion="polite" style={s.error}><Text style={s.errorText}>{error}</Text></View>:null;
 return <View style={s.wrap}>
  <Action label={book?'‹ Back to catalogue':'‹ SpeakOut Library'} secondary onPress={book?closeBook:onBack}/>
  <View style={s.hero}><Text style={s.eyebrow}>{book?'READING ROOM':'SPEAKOUT LIBRARY'}</Text><Text accessibilityRole="header" style={s.heroTitle}>{book?book.book.title:'A world of books'}</Text><Text style={s.heroBody}>{book?book.book.author:'Find books, return to your reading and keep a personal shelf.'}</Text></View>
  {!enabled?<View style={s.panel}><Text style={s.body}>Native Library is enabled only in the staging pilot. The existing web catalogue remains available.</Text><Action label="Open web catalogue" onPress={()=>onWebBook()}/></View>:<>
  {notice&&<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>}
  {errorPanel}
  {book&&(!approved&&book.book.access==='members')?<Action label="Sign in again" onPress={onAccount}/>:book?<View style={s.panel}>
   <Text style={s.muted}>{book.book.category} · {accessName[book.book.access]}</Text>
   <Text style={s.body}>{section?'Section '+(section.index+1)+' of '+book.sections.length:'Reopen this book to continue.'}</Text>
   {book.progress&&<><Text style={s.h2}>{book.progress.percent}% completed</Text><View style={s.track}><View style={[s.fill,{width:book.progress.percent+'%'}]}/></View></>}
   {book.progress?.conflict&&<Text style={s.errorText}>Your saved progress belongs to another edition. Contact SpeakOut; it will not be overwritten.</Text>}
   {busy&&<ActivityIndicator color={colors.blue}/>}
   {section&&<><Text accessibilityRole="header" style={s.h2}>{section.section.title}</Text><Text selectable style={s.prose}>{section.section.text}</Text>
    <View style={s.row}><Action label="Previous" disabled={busy||section.index===0} secondary onPress={()=>void navigate(section.index-1)}/><Action label="Next" disabled={busy||section.index===book.sections.length-1} secondary onPress={()=>void navigate(section.index+1)}/></View>
    {approved?<View style={s.actions}><Action label="Save reading position" disabled={busy||!!book.progress?.conflict} secondary onPress={()=>void save(false)}/><Action label={book.progress?.completedSlides.includes(section.index)?'Section completed':'Mark section complete'} disabled={busy||!!book.progress?.conflict||!!book.progress?.completedSlides.includes(section.index)} onPress={()=>void save(true)}/></View>:<Action label="Sign in to save reading" onPress={onAccount}/>}
   </>}
   <Text accessibilityRole="header" style={s.h2}>Contents</Text>
   {book.sections.map((part,i)=><Chip key={part.id} label={(book.progress?.completedSlides.includes(i)?'✓ ':'')+part.title} selected={section?.index===i} onPress={()=>{if(!busy)void navigate(i);}}/>)}
   <Text style={s.muted}>Native reading uses text; images, narration and interactive layouts remain in the web reader.</Text>
   <Action label="Open book on web" secondary onPress={()=>onWebBook(book.book.id)}/>
  </View>:<>
   <View style={s.panel}>
    <View style={s.row}>{(['all','saved','history'] as ViewMode[]).map(v=><Chip key={v} selected={query.view===v} label={v==='all'?'All books':v==='saved'?'Saved':'Reading'} onPress={()=>{if(v!=='all'&&!approved)onAccount();else filter({view:v});}}/>)}</View>
    <TextInput accessibilityLabel="Search books" value={search} onChangeText={setSearch} placeholder="Search title, author or subject" placeholderTextColor={colors.muted} maxLength={120} returnKeyType="search" onSubmitEditing={()=>filter({search:search.trim()})} style={s.input}/>
    <Action label="Search" disabled={busy} onPress={()=>filter({search:search.trim()})}/>
    <View style={s.row}>{(['all','free','members','paid'] as (Access|'all')[]).map(v=><Chip key={v} selected={query.access===v} label={v==='all'?'All access':v==='free'?'Free':v==='members'?'Members':'Paid'} onPress={()=>filter({access:v})}/>)}</View>
    {catalogue&&catalogue.categories.length>0&&<View style={s.row}><Chip label="All subjects" selected={!query.category} onPress={()=>filter({category:''})}/>{catalogue.categories.map(c=><Chip key={c} label={c} selected={query.category===c} onPress={()=>filter({category:c})}/>)}</View>}
   </View>
   {busy&&<ActivityIndicator color={colors.blue}/>}
   {error&&<Action label="Retry catalogue" secondary disabled={busy} onPress={()=>setRetry(n=>n+1)}/>}
   {catalogue&&<>
    <Text style={s.muted}>{catalogue.total} matching books{catalogue.truncated?' · limited index; see web for full catalogue':''}</Text>
    {catalogue.items.length===0&&<Text style={s.body}>No books match. Try a different search or filter.</Text>}
    {catalogue.items.map(b=><View key={b.id} style={s.panel}><View style={s.bookRow}>
     {!lowData&&b.coverUrl?<Image source={{uri:b.coverUrl}} style={s.cover} contentFit="cover" cachePolicy="none" accessibilityLabel={b.title+' cover'}/>:<View style={s.coverPlaceholder}><Text style={s.coverLetter}>{b.title.slice(0,1)}</Text></View>}
     <View style={s.bookInfo}><Text style={s.tag}>{accessName[b.access]}</Text><Text accessibilityRole="header" style={s.h2}>{b.title}</Text><Text style={s.muted}>{b.author} · {b.category}</Text>{shelf?.history.find(h=>h.id===b.id)?.percent!=null&&<Text style={s.notice}>{shelf.history.find(h=>h.id===b.id)?.percent}% completed</Text>}</View>
    </View>{!!b.description&&<Text style={s.body} numberOfLines={3}>{b.description}</Text>}
    <Action label={!b.nativeReader||b.access==='paid'?'View in web library':b.access==='members'&&!approved?'Sign in to read':'Open book'} disabled={busy} onPress={()=>void open(b)}/>
    {approved&&shelf&&<Action label={shelf.favorites.includes(b.id)?'Remove from saved':'Save to shelf'} disabled={busy} secondary onPress={()=>void favorite(b)}/>}
    </View>)}
    <View style={s.row}><Action label="Previous page" secondary disabled={busy||query.page===0} onPress={()=>{setQuery(q=>({...q,page:q.page-1}));scrollTop();}}/><Action label="Next page" secondary disabled={busy||(query.page+1)*catalogue.pageSize>=catalogue.total} onPress={()=>{setQuery(q=>({...q,page:q.page+1}));scrollTop();}}/></View>
   </>}
   {!approved&&<Action label="Sign in for your personal shelf" onPress={onAccount} secondary/>}
   <Action label="Open existing web catalogue" onPress={()=>onWebBook()} secondary/>
  </>}
  </>}
 </View>;
}
const s=StyleSheet.create({
 wrap:{gap:16,paddingBottom:30},hero:{backgroundColor:colors.navy,borderRadius:24,padding:24,gap:8},eyebrow:{color:colors.gold,fontWeight:'800',letterSpacing:1,fontSize:12},heroTitle:{color:colors.white,fontWeight:'800',fontSize:30,lineHeight:36},heroBody:{color:colors.softBlue,fontSize:15,lineHeight:22},
 panel:{backgroundColor:colors.white,borderColor:colors.line,borderWidth:1,borderRadius:20,padding:16,gap:12},h2:{fontWeight:'800',color:colors.ink,fontSize:19,lineHeight:26},body:{color:colors.ink,fontSize:15,lineHeight:23},muted:{color:colors.muted,fontSize:13,lineHeight:20},prose:{color:colors.ink,fontSize:18,lineHeight:30},row:{flexDirection:'row',flexWrap:'wrap',gap:8},actions:{gap:8},
 action:{minHeight:48,backgroundColor:colors.blue,borderRadius:13,paddingHorizontal:14,paddingVertical:12,justifyContent:'center',alignItems:'center'},actionText:{color:colors.white,fontWeight:'700',fontSize:15,textAlign:'center'},secondary:{backgroundColor:colors.softBlue},secondaryText:{color:colors.navy},disabled:{opacity:.45},
 chip:{borderRadius:24,backgroundColor:colors.paper,borderColor:colors.line,borderWidth:1,paddingHorizontal:13,paddingVertical:11,minHeight:44,justifyContent:'center'},chipActive:{backgroundColor:colors.navy,borderColor:colors.navy},chipText:{color:colors.ink,fontWeight:'600',fontSize:14},chipActiveText:{color:colors.white},input:{backgroundColor:colors.paper,borderRadius:12,borderWidth:1,borderColor:colors.line,minHeight:50,padding:12,color:colors.ink,fontSize:16},
 cover:{width:78,height:112,borderRadius:9,backgroundColor:colors.softBlue},coverPlaceholder:{width:78,height:112,borderRadius:9,backgroundColor:colors.softGold,alignItems:'center',justifyContent:'center'},coverLetter:{color:colors.navy,fontSize:36,fontWeight:'800'},bookRow:{flexDirection:'row',alignItems:'center',gap:12},bookInfo:{flex:1,gap:4},tag:{color:colors.green,fontSize:12,fontWeight:'800'},notice:{color:colors.green,fontSize:14,lineHeight:20,fontWeight:'600'},error:{backgroundColor:'#FFF0EC',borderRadius:12,padding:14},errorText:{color:colors.error,fontSize:14,lineHeight:20},track:{height:9,borderRadius:5,backgroundColor:colors.softBlue,overflow:'hidden'},fill:{height:9,backgroundColor:colors.green}
});
