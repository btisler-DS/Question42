"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIES, INTERROGATIVES, INQUIRY_CONDITIONS, graphTarget, withholdsRelationship, emptyForm, type Question } from "../lib/question42";
import { fetchJson, PageControls, RelationshipPicker, useCollection, useResponses } from "./collection-ui";
import { Mark, SiteFooter } from "./site-chrome";

const fmt=(v:string)=>new Date(v).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"});
function SearchIcon(){return <span aria-hidden="true" className="search-icon"/>}
function SectionIcon({type}:{type:"list"|"field"}){return type==="list"?<span className="list-icon" aria-hidden="true">≡</span>:<span className="field-icon" aria-hidden="true">✧</span>}

export default function Home(){
  const [form,setForm]=useState({...emptyForm}),[advanced,setAdvanced]=useState(false);
  const [relatedTitle,setRelatedTitle]=useState("");
  const [status,setStatus]=useState(""),[saveError,setSaveError]=useState(""),[saving,setSaving]=useState(false);
  const [category,setCategory]=useState("All"),[search,setSearch]=useState(""),[sort,setSort]=useState("recent"),[view,setView]=useState<"list"|"field">("list");
  const [selected,setSelected]=useState<string|null>(null);
  const [detail,setDetail]=useState<{id:string;question?:Question;error?:string}>();
  const [detailRevision,setDetailRevision]=useState(0),[responsesRevision,setResponsesRevision]=useState(0);
  const [reply,setReply]=useState({author:"",body:"",relativeConnection:""}),[replyStatus,setReplyStatus]=useState(""),[replySaving,setReplySaving]=useState(false);
  const questionRequest=useRef<string|null>(null), responseRequest=useRef<string|null>(null);
  const questionInput=useRef<HTMLTextAreaElement>(null);
  const formRef=useRef<HTMLFormElement>(null);
  const boardRef=useRef<HTMLElement>(null);
  const board=useCollection(category,search,sort);
  const {questions,stats,loading,error:loadError}=board;
  const replies=useResponses(selected,responsesRevision);
  useEffect(()=>{
    if(!selected)return;
    const abort=new AbortController();
    fetchJson<{question:Question}>("/api/questions?id="+encodeURIComponent(selected),{signal:abort.signal}).then(data=>{
      if(!abort.signal.aborted)setDetail({id:selected,question:data.question});
    }).catch(error=>{
      if(!abort.signal.aborted)setDetail({id:selected,error:error.message});
    });
    return ()=>abort.abort();
  },[selected,detailRevision]);
  useEffect(()=>{const close=(e:KeyboardEvent)=>{if(e.key==="Escape")setSelected(null)};window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close)},[]);
  const currentDetail=detail?.id===selected?detail:undefined;
  const active=currentDetail?.question??questions.find(q=>q.id===selected);
  const counts=stats?.categories;
  function update(k:keyof typeof form,v:string){questionRequest.current=null;setForm(f=>({...f,[k]:v}));setSaveError("")}
  function focusAsk(){formRef.current?.scrollIntoView({behavior:"smooth",block:"center"});questionInput.current?.focus()}
  function focusBoard(next:"list"|"field"="list"){setView(next);boardRef.current?.scrollIntoView({behavior:"smooth",block:"start"})}
  async function submit(e:React.FormEvent){
    e.preventDefault();setSaving(true);setStatus("");setSaveError("");
    const submitted=questionRequest.current??(questionRequest.current=crypto.randomUUID());
    try {
      const {question}=await fetchJson<{question:Question}>("/api/questions",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...form,requestId:submitted})});
      if(questionRequest.current===submitted){
        questionRequest.current=null;setForm({...emptyForm,author:form.author});setRelatedTitle("");setAdvanced(false);
      }
      setCategory("All");setSearch("");setSort("recent");setView("list");board.reset();
      openQuestion(question.id);setDetail({id:question.id,question});setStatus("Your question has been recorded.");
    } catch(e){setSaveError(e instanceof Error?e.message:"Could not save question");}
    finally{setSaving(false)}
  }
  async function sendReply(e:React.FormEvent){
    e.preventDefault();if(!active)return;
    setReplySaving(true);setReplyStatus("");
    const submitted=responseRequest.current??(responseRequest.current=crypto.randomUUID());
    try {
      await fetchJson("/api/responses",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...reply,questionId:active.id,requestId:submitted})});
      if(responseRequest.current===submitted){
        responseRequest.current=null;setReply(v=>({...v,body:"",relativeConnection:""}));setReplyStatus("Response recorded.");
      }
      setResponsesRevision(value=>value+1);setDetailRevision(value=>value+1);board.reload();
    } catch(e){if(responseRequest.current===submitted)setReplyStatus(e instanceof Error?e.message:"Could not save response");}
    finally{setReplySaving(false)}
  }
  function openQuestion(id:string){
    responseRequest.current=null;setSelected(id);setDetail(undefined);setDetailRevision(value=>value+1);
    setResponsesRevision(value=>value+1);setReply({author:form.author,body:"",relativeConnection:""});setReplyStatus("");
  }
  return <main>
    <header className="topbar"><div className="nav-wrap"><a className="brand" href="#" aria-label="Question42.net home"><Mark/><span>question<span className="brand42">42</span><small>.net</small></span></a>
    <nav className="primary-nav" aria-label="Main navigation"><button onClick={()=>focusBoard("list")}>Explore questions</button><button onClick={()=>focusBoard("field")}>Question field</button><Link className="nav-link" href="/2002-project">The 2002 project</Link></nav><button className="nav-cta" onClick={focusAsk}>Ask a question</button></div></header>
    <section className="hero"><div className="hero-image" aria-hidden="true"/><div className="hero-wrap">
      <div className="hero-copy"><div className="kicker"><span/>THE QUESTION IS THE BEGINNING</div><h1>What is the most important <em>question</em> you face today?</h1><p>Ask it. Consider your own answer. Discover how your question relates to the questions of others.</p>
      <div className="hero-foot"><span className="six-mini"><i/><i/><i/><i/><i/><i/></span><span>Who &nbsp; What &nbsp; Where &nbsp; When &nbsp; How &nbsp; Why</span></div>
      </div>
      <form id="begin-inquiry" ref={formRef} onSubmit={submit} className="ask-card">
        <div className="form-heading"><div><h2>Begin your inquiry</h2><p>Every new entry begins with your question.</p></div><span className="form-symbol" aria-hidden="true">?</span></div>
        <label htmlFor="question">What is the most important question you face today?</label><textarea id="question" ref={questionInput} required maxLength={2000} rows={3} placeholder="Enter your question..." value={form.question} onChange={e=>update("question",e.target.value)}/>
        <label htmlFor="answer">How will you answer your own question?</label><textarea id="answer" maxLength={4000} rows={2} placeholder="Your approach or answer (optional)" value={form.answer} onChange={e=>update("answer",e.target.value)}/>
        <div className="form-row"><div><label htmlFor="author">Name or nickname</label><input id="author" maxLength={80} value={form.author} placeholder="Anonymous" onChange={e=>update("author",e.target.value)}/></div><div><label htmlFor="category">Category</label><select id="category" value={form.category} onChange={e=>update("category",e.target.value)}>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></div></div>
        <button type="button" className="advanced-toggle" onClick={()=>setAdvanced(v=>!v)} aria-expanded={advanced}>{advanced?"−":"+"} Research attributes &amp; relationships</button>
        {advanced&&<div className="advanced"><p className="subtle">Optional observations. No scores are computed automatically.</p><div className="form-row"><div><label htmlFor="interrogative">Question class</label><select id="interrogative" value={form.interrogative} onChange={e=>update("interrogative",e.target.value)}><option value="">Unclassified</option>{INTERROGATIVES.map(c=><option key={c}>{c}</option>)}</select></div><div><label htmlFor="relativeDirection">Relative direction</label><input id="relativeDirection" maxLength={200} value={form.relativeDirection} onChange={e=>update("relativeDirection",e.target.value)}/></div></div><div className="form-row"><div><label htmlFor="valueScore">Value score</label><input id="valueScore" maxLength={80} value={form.valueScore} onChange={e=>update("valueScore",e.target.value)}/></div><div><label htmlFor="actionValueRating">Action value rating</label><input id="actionValueRating" maxLength={80} value={form.actionValueRating} onChange={e=>update("actionValueRating",e.target.value)}/></div></div><label htmlFor="actionValueScore">Action value score</label><input id="actionValueScore" maxLength={80} value={form.actionValueScore} onChange={e=>update("actionValueScore",e.target.value)}/><label htmlFor="inquiryCondition">Inquiry assessment (optional)</label><select id="inquiryCondition" value={form.inquiryCondition} onChange={e=>update("inquiryCondition",e.target.value)}><option value="">No condition identified</option>{INQUIRY_CONDITIONS.map(c=><option key={c}>{c}</option>)}</select>{form.inquiryCondition&&<p className="subtle">Your question will remain visible. Any proposed link from this question will be recorded without drawing a relationship in the field. This assessment is manually supplied.</p>}<RelationshipPicker id={form.relatedTo} title={relatedTitle} onChange={(id,title)=>{setRelatedTitle(title);update("relatedTo",id)}}/></div>}
        <button type="submit" disabled={saving} className="primary">{saving?"Recording…":"Record my question"}</button>
        {status&&<p role="status" className="good">{status}</p>}{saveError&&<p role="alert" className="error">{saveError}</p>}
        <p className="privacy-note">Your question, answer and chosen display name will be visible to other visitors.</p>
      </form>
    </div></section>
    <section className="board-wrap" ref={boardRef}>
      <div className="board-heading"><div><div className="section-eyebrow">THE QUESTION42 EXCHANGE</div><h2>Explore the questions</h2><p>Find a question. Consider its answer. Contribute your perspective.</p></div><div className="stats"><div><strong>{stats?.questions??"—"}</strong><span>Questions</span></div><div><strong>{stats?.responses??"—"}</strong><span>Responses</span></div><div><strong>{counts?CATEGORIES.filter(c=>(counts[c]??0)>0).length:"—"}</strong><span>Categories</span></div></div></div>
      <div className="board-grid">
        <aside className="categories"><h3>Categories</h3><button className={category==="All"?"category active":"category"} onClick={()=>setCategory("All")}><span>All questions</span><span>{stats?.questions??"—"}</span></button>{CATEGORIES.map(c=><button key={c} className={category===c?"category active":"category"} onClick={()=>setCategory(c)}><span>{c}</span><span>{counts?(counts[c]??0):"—"}</span></button>)}</aside>
        <div className="board-main">
          <div className="toolbar"><div className="search"><SearchIcon/><input aria-label="Search questions" maxLength={200} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search questions…"/></div><select aria-label="Sort questions" value={sort} onChange={e=>setSort(e.target.value)}><option value="recent">Complete collection · most recent</option><option value="top">Top 42 · by response count</option></select><div className="view-switch"><button onClick={()=>setView("list")} aria-label="List view" aria-pressed={view==="list"}><SectionIcon type="list"/></button><button onClick={()=>setView("field")} aria-label="Question field view" aria-pressed={view==="field"}><SectionIcon type="field"/></button></div></div>
          <div className="results-header"><strong>{category==="All"?"All questions":category}</strong><span>{sort==="top"?"Ranked by response count":!loading&&!loadError?`${questions.length} shown · page ${board.page}`:""}</span></div>
          {loading?<div className="empty">Loading questions…</div>:loadError?<div className="empty"><h3>Could not load your questions</h3><p>{loadError}</p><button className="outline" onClick={board.reload}>Try again</button></div>:view==="field"?<Field questions={questions} onSelect={openQuestion}/>:questions.length===0?<div className="empty"><div className="empty-visual" aria-hidden="true"><Mark/></div><h3>{stats?.questions===0?"Every question begins somewhere.":"No matching questions."}</h3><p>{stats?.questions===0?"Your first entry will appear here. Add responses and record relationships as the collection grows.":"Try a different category or change your search."}</p>{stats?.questions===0?<button className="outline" onClick={focusAsk}>Record the first question</button>:<button className="outline" onClick={()=>{setSearch("");setCategory("All")}}>Clear filters</button>}</div>:<div className="question-list">{questions.map(q=><article key={q.id} className="question-item"><div className="question-meta"><span className="tag">{q.category}</span>{q.interrogative&&<span className="class-tag">{q.interrogative}</span>}{q.inquiryCondition&&<span className="class-tag">{q.inquiryCondition} · recorded assessment</span>}<span className="date">{fmt(q.createdAt)}</span></div><button className="question-title" onClick={()=>openQuestion(q.id)}>{q.question}</button>{q.answer&&<p className="answer-preview">{q.answer}</p>}<div className="question-bottom"><span className="avatar">{q.author.slice(0,1).toUpperCase()}</span><span>{q.author}</span><button onClick={()=>openQuestion(q.id)}>{q.responseCount} {q.responseCount===1?"response":"responses"}</button></div></article>)}</div>}
          {!loading&&!loadError&&sort!=="top"&&<PageControls {...board} label="Question collection pages"/>}
        </div>
        <aside className="side-panel"><div className="field-card"><div className="field-art" aria-hidden="true"/><h3>A question within a field</h3><p>Explore recorded relationships between questions. Each connection represents an explicitly recorded link.</p><button className="outline" onClick={()=>focusBoard("field")}>View question field</button></div><div className="archive-card"><span className="small-heading">FROM THE ARCHIVE</span><h3>The 2002 specification</h3><p>Question42 began as a design for gathering, answering, classifying and relating questions.</p><Link className="text-btn" href="/original-concept">Read the original concept</Link></div></aside>
      </div>
    </section>
    <SiteFooter />
    {selected&&!active&&<div className="overlay" onClick={()=>setSelected(null)}><section className="detail" role="dialog" aria-modal="true" aria-labelledby="loading-detail-heading" onClick={e=>e.stopPropagation()}><button className="close" aria-label="Close question" onClick={()=>setSelected(null)}>×</button><h2 id="loading-detail-heading">{currentDetail?.error?"Could not open the recorded question":"Loading question…"}</h2>{currentDetail?.error&&<><p role="alert">{currentDetail.error}</p><button className="outline" onClick={()=>{setDetail(undefined);setDetailRevision(value=>value+1)}}>Try again</button></>}</section></div>}
    {active&&<div className="overlay" onClick={()=>setSelected(null)}><section className="detail" role="dialog" aria-modal="true" aria-labelledby="detail-heading" onClick={e=>e.stopPropagation()}><div className="detail-head"><div className="question-meta"><span className="tag">{active.category}</span>{active.interrogative&&<span className="class-tag">{active.interrogative}</span>}</div><button className="close" aria-label="Close question" onClick={()=>setSelected(null)}>×</button></div><h2 id="detail-heading">{active.question}</h2><div className="detail-by"><span className="avatar">{active.author.slice(0,1).toUpperCase()}</span>{active.author} · {fmt(active.createdAt)}</div><h3>How will you answer your own question?</h3><p className="detail-answer">{active.answer||"No answer recorded yet."}</p>
    {(active.interrogative||active.relativeDirection||active.valueScore||active.actionValueRating||active.actionValueScore||active.relatedTo||active.inquiryCondition)&&<div className="metadata"><h3>Research attributes</h3>{[["Question class",active.interrogative],["Relative direction",active.relativeDirection],["Value score",active.valueScore],["Action value rating",active.actionValueRating],["Action value score",active.actionValueScore]].filter(([,v])=>v).map(([k,v])=><div key={k}><span>{k}</span><strong>{v}</strong></div>)}{active.inquiryCondition&&<div><span>Inquiry assessment (human-recorded)</span><strong>{active.inquiryCondition}</strong></div>}{withholdsRelationship(active.inquiryCondition)&&active.relatedTo&&<p className="subtle">This question is preserved. Its proposed relationship is withheld from the field.</p>}{active.relatedTo&&<div><span>{withholdsRelationship(active.inquiryCondition)?"Proposed relationship (not drawn)":"Related question"}</span><button className="text-btn" onClick={()=>openQuestion(active.relatedTo!)}>{active.relatedQuestion??"Open recorded related question"}</button></div>}</div>}
    <h3>Responses <span className="count">{active.responseCount}</span></h3>{replies.items.map(r=><div key={r.id} className="response"><div><strong>{r.author}</strong><span>{fmt(r.createdAt)}</span></div><p>{r.body}</p>{r.relativeConnection&&<small>Recorded connection: {r.relativeConnection}</small>}</div>)}{replies.loading&&<p className="subtle" role="status">Loading responses…</p>}{replies.error&&<p className="error" role="alert">{replies.error} <button type="button" className="text-btn" onClick={()=>replies.hasMore?replies.loadMore():setResponsesRevision(value=>value+1)}>Try again</button></p>}{!replies.loading&&!replies.error&&!replies.items.length&&<p className="subtle">No responses recorded.</p>}{replies.hasMore&&!replies.loading&&!replies.error&&<button type="button" className="outline" onClick={replies.loadMore}>Load more responses</button>}
    <form onSubmit={sendReply} className="reply-form"><label htmlFor="reply-author">Name or nickname</label><input id="reply-author" maxLength={80} placeholder="Anonymous" value={reply.author} onChange={e=>{responseRequest.current=null;setReply(v=>({...v,author:e.target.value}))}}/><label htmlFor="reply-body">Your response</label><textarea id="reply-body" required rows={3} maxLength={4000} value={reply.body} onChange={e=>{responseRequest.current=null;setReply(v=>({...v,body:e.target.value}))}} placeholder="How does your perspective relate to this question?"/><label htmlFor="reply-connect">Relative connection (optional)</label><input id="reply-connect" maxLength={300} value={reply.relativeConnection} onChange={e=>{responseRequest.current=null;setReply(v=>({...v,relativeConnection:e.target.value}))}}/><button className="primary" disabled={replySaving}>{replySaving?"Recording…":"Record response"}</button>{replyStatus&&<p role="status">{replyStatus}</p>}</form></section></div>}
  </main>;
}

function Field({questions,onSelect}:{questions:Question[];onSelect:(id:string)=>void}){
  const canvas=useRef<HTMLCanvasElement>(null),wrapper=useRef<HTMLDivElement>(null);
  const [size,setSize]=useState({w:640,h:420});
  useEffect(()=>{if(!wrapper.current)return;const ro=new ResizeObserver(e=>{let r=e[0].contentRect;setSize({w:r.width,h:r.height})});ro.observe(wrapper.current);return()=>ro.disconnect()},[]);
  const positions=useMemo(()=>{const map=new Map<string,{x:number;y:number}>();const w=size.w,h=size.h,n=questions.length;questions.forEach((q,i)=>{const layer=n>16&&i>=16?1:0;const layerN=layer?n-16:Math.min(n,16),idx=layer?i-16:i;const a=(idx/Math.max(layerN,1))*Math.PI*2-Math.PI/2;const radius=n===1?0:layer?.8:.49;map.set(q.id,{x:w/2+Math.cos(a)*(w/2-40)*radius,y:h/2+Math.sin(a)*(h/2-42)*radius})});return map},[questions,size]);
  useEffect(()=>{const c=canvas.current;if(!c)return;const p=window.devicePixelRatio||1;c.width=size.w*p;c.height=size.h*p;let g=c.getContext("2d");if(!g)return;g.scale(p,p);g.clearRect(0,0,size.w,size.h);g.fillStyle="#0b2237";g.fillRect(0,0,size.w,size.h);g.strokeStyle="#203a50";g.lineWidth=.5;for(let x=0;x<size.w;x+=28){g.beginPath();g.moveTo(x,0);g.lineTo(x,size.h);g.stroke()}for(let y=0;y<size.h;y+=28){g.beginPath();g.moveTo(0,y);g.lineTo(size.w,y);g.stroke()}g.strokeStyle="#eac182";g.lineWidth=1.5;questions.forEach(q=>{const target=graphTarget(q);if(!target)return;const a=positions.get(q.id),b=positions.get(target);if(a&&b){g!.beginPath();g!.moveTo(a.x,a.y);g!.lineTo(b.x,b.y);g!.stroke()}})},[questions,positions,size]);
  const recorded=questions.flatMap(q=>{const target=graphTarget(q);return target?[target]:[]});
  const edges=recorded.filter(target=>positions.has(target)).length;
  const offPage=recorded.length-edges;
  return <div className="network"><div className="network-bar"><span>Question field</span><span>{questions.length} nodes · {edges} {edges===1?"link":"links"} shown</span></div><div className="network-canvas" ref={wrapper}><canvas ref={canvas} style={{width:"100%",height:"100%"}}/>{questions.map((q,i)=>{const p=positions.get(q.id)!;return <button className="node" style={{left:p.x,top:p.y}} key={q.id} onClick={()=>onSelect(q.id)} title={q.question} aria-label={q.question}><span>{i+1}</span></button>})}{questions.length===0&&<div className="network-empty"><Mark/><p>Record questions to reveal the field.</p></div>}</div><div className="network-legend"><span><i/> Question</span><span><b/> Recorded relationship</span><span>Links are drawn when both questions are on this page.</span></div>{offPage>0&&<p className="field-coverage" role="status">{offPage} recorded {offPage===1?"link points":"links point"} to a question outside this view. Open its source question to follow the link.</p>}{questions.length>0&&<div className="node-list">{questions.map((q,i)=><button key={q.id} onClick={()=>onSelect(q.id)}><span>{i+1}</span>{q.question}</button>)}</div>}</div>;
}
