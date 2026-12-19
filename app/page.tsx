"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CATEGORIES, emptyForm } from "../lib/question42";
import type { ExchangeQuestion } from "../lib/exchange-presentation";
import { fetchJson, PageControls, useCollection, useResponses } from "./collection-ui";
import { Mark, SiteHeader } from "./site-chrome";
import { DOWNLOAD_NOTICE, PARTICIPATION_NOTICE, UNRECORDED_CATEGORY } from "../lib/observatory/submission";
import type { ReactNode } from "react";

const fmt=(v:string)=>new Date(v).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"});
function SearchIcon(){return <span aria-hidden="true" className="search-icon"/>}

export default function Home(){
  const [form,setForm]=useState({...emptyForm});
  const [status,setStatus]=useState(""),[saveError,setSaveError]=useState(""),[saving,setSaving]=useState(false);
  const [category,setCategory]=useState("All"),[search,setSearch]=useState(""),[sort,setSort]=useState("recent");
  const [selected,setSelected]=useState<string|null>(null);
  const [detail,setDetail]=useState<{id:string;question?:ExchangeQuestion;error?:string}>();
  const [detailRevision,setDetailRevision]=useState(0),[responsesRevision,setResponsesRevision]=useState(0);
  const [reply,setReply]=useState({author:"",body:""}),[replyStatus,setReplyStatus]=useState(""),[replySaving,setReplySaving]=useState(false);
  const questionRequest=useRef<string|null>(null), responseRequest=useRef<string|null>(null);
  const questionInput=useRef<HTMLTextAreaElement>(null);
  const formRef=useRef<HTMLFormElement>(null);
  const board=useCollection(category,search,sort);
  const {questions,stats,loading,error:loadError}=board;
  const replies=useResponses(selected,responsesRevision);
  useEffect(()=>{
    if(!selected)return;
    const abort=new AbortController();
    fetchJson<{question:ExchangeQuestion}>("/api/questions?id="+encodeURIComponent(selected),{signal:abort.signal}).then(data=>{
      if(!abort.signal.aborted)setDetail({id:selected,question:data.question});
    }).catch(error=>{
      if(!abort.signal.aborted)setDetail({id:selected,error:error.message});
    });
    return ()=>abort.abort();
  },[selected,detailRevision]);
  const currentDetail=detail?.id===selected?detail:undefined;
  const active=currentDetail?.question??questions.find(q=>q.id===selected);
  const counts=stats?.categories;
  function update(k:keyof typeof form,v:string){questionRequest.current=null;setForm(f=>({...f,[k]:v}));setSaveError("")}
  function focusAsk(){formRef.current?.scrollIntoView({behavior:"smooth",block:"center"});questionInput.current?.focus()}
  async function submit(e:React.FormEvent){
    e.preventDefault();setSaving(true);setStatus("");setSaveError("");
    const submitted=questionRequest.current??(questionRequest.current=crypto.randomUUID());
    try {
      const {question}=await fetchJson<{question:ExchangeQuestion}>("/api/questions",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...form,requestId:submitted})});
      if(questionRequest.current===submitted){
        questionRequest.current=null;setForm({...emptyForm,author:form.author});
      }
      setCategory("All");setSearch("");setSort("recent");board.reset();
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
        responseRequest.current=null;setReply(v=>({...v,body:""}));setReplyStatus("Response recorded.");
      }
      setResponsesRevision(value=>value+1);setDetailRevision(value=>value+1);board.reload();
    } catch(e){if(responseRequest.current===submitted)setReplyStatus(e instanceof Error?e.message:"Could not save response");}
    finally{setReplySaving(false)}
  }
  function openQuestion(id:string){
    responseRequest.current=null;setSelected(id);setDetail(undefined);setDetailRevision(value=>value+1);
    setResponsesRevision(value=>value+1);setReply({author:form.author,body:""});setReplyStatus("");
  }
  return <main>
    <SiteHeader section="exchange" />
    <section className="hero"><div className="hero-image" aria-hidden="true"/><div className="hero-wrap">
      <div className="hero-copy"><div className="kicker"><span/>THE QUESTION IS THE BEGINNING</div><h1>What is the most important <em>question</em> you face today?</h1><p>Ask it. Consider your own answer. Read other questions and contribute a response.</p>
      <div className="hero-foot"><span className="six-mini"><i/><i/><i/><i/><i/><i/></span><span>Who &nbsp; What &nbsp; Where &nbsp; When &nbsp; How &nbsp; Why</span></div>
      </div>
      <form id="begin-inquiry" ref={formRef} onSubmit={submit} className="ask-card" aria-describedby="question-notice">
        <div className="form-heading"><div><h2>Begin your inquiry</h2><p>Every new entry begins with your question.</p></div><span className="form-symbol" aria-hidden="true">?</span></div>
        <label htmlFor="question">What is the most important question you face today?</label><textarea id="question" ref={questionInput} required maxLength={2000} rows={3} placeholder="Enter your question..." value={form.question} onChange={e=>update("question",e.target.value)}/>
        <label htmlFor="answer">How will you answer your own question?</label><textarea id="answer" maxLength={4000} rows={2} placeholder="Your approach or answer (optional)" value={form.answer} onChange={e=>update("answer",e.target.value)}/>
        <div className="form-row"><div><label htmlFor="author">Name or nickname</label><input id="author" maxLength={80} value={form.author} placeholder="Anonymous" onChange={e=>update("author",e.target.value)}/></div><div><label htmlFor="category">Category (optional)</label><select id="category" value={form.category} onChange={e=>update("category",e.target.value)}><option value="">Unrecorded</option>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></div></div>
        <ParticipationNotice id="question-notice" />
        <button type="submit" disabled={saving} className="primary">{saving?"Recording…":"Record my question"}</button>
        {status&&<p role="status" className="good">{status}</p>}{saveError&&<p role="alert" className="error">{saveError}</p>}
      </form>
    </div></section>
    <section className="board-wrap">
      <div className="board-heading"><div><div className="section-eyebrow">THE QUESTION42 EXCHANGE</div><h2>Explore the questions</h2><p>Find a question. Consider its answer. Contribute your perspective.</p></div><div className="stats"><div><strong>{stats?.questions??"—"}</strong><span>Questions</span></div><div><strong>{stats?.responses??"—"}</strong><span>Responses</span></div><div><strong>{counts?CATEGORIES.filter(c=>(counts[c]??0)>0).length:"—"}</strong><span>Categories</span></div></div></div>
      <div className="board-grid">
        <aside className="categories"><h3>Categories</h3><button className={category==="All"?"category active":"category"} onClick={()=>setCategory("All")}><span>All questions</span><span>{stats?.questions??"—"}</span></button>{[...CATEGORIES,UNRECORDED_CATEGORY].map(c=><button key={c} className={category===c?"category active":"category"} onClick={()=>setCategory(c)}><span>{c}</span><span>{counts?(counts[c===UNRECORDED_CATEGORY?"":c]??0):"—"}</span></button>)}</aside>
        <div className="board-main">
          <div className="toolbar"><div className="search"><SearchIcon/><input aria-label="Search questions" maxLength={200} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search questions…"/></div><select aria-label="Sort questions" value={sort} onChange={e=>setSort(e.target.value)}><option value="recent">Complete collection · most recent</option><option value="top">Top 42 · by response count</option></select></div>
          <div className="results-header"><strong>{category==="All"?"All questions":category}</strong><span>{sort==="top"?"Ranked by response count":!loading&&!loadError?`${questions.length} shown · page ${board.page}`:""}</span></div>
          {loading?<div className="empty">Loading questions…</div>:loadError?<div className="empty"><h3>Could not load your questions</h3><p>{loadError}</p><button className="outline" onClick={board.reload}>Try again</button></div>:questions.length===0?<div className="empty"><div className="empty-visual" aria-hidden="true"><Mark/></div><h3>{stats?.questions===0?"Every question begins somewhere.":"No matching questions."}</h3><p>{stats?.questions===0?"Your first entry will appear here. Add responses as the collection grows.":"Try a different category or change your search."}</p>{stats?.questions===0?<button className="outline" onClick={focusAsk}>Record the first question</button>:<button className="outline" onClick={()=>{setSearch("");setCategory("All")}}>Clear filters</button>}</div>:<div className="question-list">{questions.map(q=><article key={q.id} className="question-item"><div className="question-meta"><span className="tag">{q.category || UNRECORDED_CATEGORY}</span><span className="date">{fmt(q.createdAt)}</span></div><button className="question-title" onClick={()=>openQuestion(q.id)}>{q.question}</button>{q.answer&&<p className="answer-preview">{q.answer}</p>}<div className="question-bottom"><span className="avatar">{q.author.slice(0,1).toUpperCase()}</span><span>{q.author}</span><button onClick={()=>openQuestion(q.id)}>{q.responseCount} {q.responseCount===1?"response":"responses"}</button></div></article>)}</div>}
          {!loading&&!loadError&&sort!=="top"&&<PageControls {...board} label="Question collection pages"/>}
        </div>
        <aside className="side-panel"><div className="field-card"><div className="field-art" aria-hidden="true"/><h3>Explore the research dataset</h3><p>Use the synthetic catalogue to examine conversations, compare selections, and reproduce a study.</p><Link className="text-btn" href="/research-observatory">Open Research Observatory</Link></div><div className="archive-card"><span className="small-heading">FROM THE ARCHIVE</span><h3>The 2002 specification</h3><p>Question42 began as a design for gathering, answering, classifying and relating questions.</p><Link className="text-btn" href="/original-concept">Read the original concept</Link></div></aside>
      </div>
    </section>
    {selected&&!active&&<QuestionDialog heading="loading-detail-heading" onClose={()=>setSelected(null)}><button className="close" aria-label="Close question" onClick={()=>setSelected(null)}>×</button><h2 id="loading-detail-heading">{currentDetail?.error?"Could not open the recorded question":"Loading question…"}</h2>{currentDetail?.error&&<><p role="alert">{currentDetail.error}</p><button className="outline" onClick={()=>{setDetail(undefined);setDetailRevision(value=>value+1)}}>Try again</button></>}</QuestionDialog>}
    {active&&<QuestionDialog heading="detail-heading" onClose={()=>setSelected(null)}><div className="detail-head"><div className="question-meta"><span className="tag">{active.category || UNRECORDED_CATEGORY}</span></div><button className="close" aria-label="Close question" onClick={()=>setSelected(null)}>×</button></div><h2 id="detail-heading">{active.question}</h2><div className="detail-by"><span className="avatar">{active.author.slice(0,1).toUpperCase()}</span>{active.author} · {fmt(active.createdAt)}</div><h3>How will you answer your own question?</h3><p className="detail-answer">{active.answer||"No answer recorded yet."}</p>
    <h3>Responses <span className="count">{active.responseCount}</span></h3>{replies.items.map(r=><div key={r.id} className="response"><div><strong>{r.author}</strong><span>{fmt(r.createdAt)}</span></div><p>{r.body}</p></div>)}{replies.loading&&<p className="subtle" role="status">Loading responses…</p>}{replies.error&&<p className="error" role="alert">{replies.error} <button type="button" className="text-btn" onClick={()=>replies.hasMore?replies.loadMore():setResponsesRevision(value=>value+1)}>Try again</button></p>}{!replies.loading&&!replies.error&&!replies.items.length&&<p className="subtle">No responses recorded.</p>}{replies.hasMore&&!replies.loading&&!replies.error&&<button type="button" className="outline" onClick={replies.loadMore}>Load more responses</button>}
    <form onSubmit={sendReply} className="reply-form" aria-describedby="response-notice"><label htmlFor="reply-author">Name or nickname</label><input id="reply-author" maxLength={80} placeholder="Anonymous" value={reply.author} onChange={e=>{responseRequest.current=null;setReply(v=>({...v,author:e.target.value}))}}/><label htmlFor="reply-body">Your response</label><textarea id="reply-body" required rows={3} maxLength={4000} value={reply.body} onChange={e=>{responseRequest.current=null;setReply(v=>({...v,body:e.target.value}))}} placeholder="Offer a perspective, a further question or a possible solution."/><ParticipationNotice id="response-notice" /><button className="primary" disabled={replySaving}>{replySaving?"Recording…":"Record response"}</button>{replyStatus&&<p role="status">{replyStatus}</p>}</form></QuestionDialog>}
  </main>;
}

function ParticipationNotice({id}:{id:string}) {
  return <div className="participation-notice">
    <div id={id}><p>{PARTICIPATION_NOTICE}</p><p>{DOWNLOAD_NOTICE}</p></div>
    <Link className="text-btn" href="/participation">Participation and data use</Link>
  </div>;
}

function QuestionDialog({heading,onClose,children}:{heading:string;onClose:()=>void;children:ReactNode}) {
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const element=dialog.current;
    if (!element) return;
    const previous=document.activeElement;
    const fallback=document.getElementById('question');
    element.showModal();
    return ()=>{
      element.close();
      if(previous instanceof HTMLElement && previous.isConnected) previous.focus({preventScroll:true});
      else fallback?.focus({preventScroll:true});
    };
  },[]);
  return <dialog className="detail observation-dialog" ref={dialog} aria-labelledby={heading} onCancel={event=>{event.preventDefault();onClose()}}>
    {children}
  </dialog>;
}
