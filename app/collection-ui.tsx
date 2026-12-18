"use client";

import { useEffect, useState } from "react";
import type { CollectionStats, Question, ResponseEntry } from "../lib/question42";

export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {cache: "no-store", ...init});
  const data = await response.json() as T & {error?: string};
  if (!response.ok) throw Error(data.error || "The request could not be completed.");
  return data;
}

type QuestionPage = {questions: Question[]; nextCursor: string | null; stats: CollectionStats | null};
type ResponsePage = {responses: ResponseEntry[]; nextCursor: string | null};

export function useCollection(category: string, search: string, view = "recent", includeStats = true) {
  const params = new URLSearchParams({category: category === "All" ? "" : category, search, view, stats: includeStats ? "1" : "0"});
  const scope = params.toString();
  const [history, setHistory] = useState<{scope: string; cursors: (string | null)[]}>({scope, cursors: [null]});
  const cursors = history.scope === scope ? history.cursors : [null];
  const cursor = cursors[cursors.length - 1];
  if (cursor) params.set("cursor", cursor);
  const path = "/api/questions?" + params.toString();
  const [state, setState] = useState<{path: string; cycle: number; data?: QuestionPage; error?: string}>();
  const [stats, setStats] = useState<CollectionStats | null>(null);
  const [cycle, setCycle] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(() => {
      fetchJson<QuestionPage>(path, {signal: abort.signal}).then(data => {
        if (abort.signal.aborted) return;
        setState({path, cycle, data});
        if (data.stats) setStats(data.stats);
      }).catch(error => {
        if (!abort.signal.aborted) setState({path, cycle, error: error.message});
      });
    }, 170);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [path, cycle]);

  const current = state?.path === path && state.cycle === cycle ? state : undefined;
  return {
    questions: current?.data?.questions ?? [],
    stats,
    loading: !current,
    error: current?.error,
    page: cursors.length,
    hasNext: Boolean(current?.data?.nextCursor),
    previous() { if (cursors.length > 1) setHistory({scope,cursors:cursors.slice(0, -1)}); },
    next() {
      const next = current?.data?.nextCursor;
      if (next) setHistory({scope,cursors:[...cursors,next]});
    },
    reload() { setCycle(value => value + 1); },
    reset() { setHistory({scope,cursors:[null]}); setCycle(value => value + 1); },
  };
}

export function useResponses(questionId: string | null, revision: number) {
  const [state,setState] = useState<{id: string; revision: number; items: ResponseEntry[]; cursor: string | null; error?: string}>();
  const [more,setMore] = useState<{id: string; revision: number; cursor: string} | null>(null);
  useEffect(() => {
    if (!questionId) return;
    const abort = new AbortController();
    const cursor = more?.id === questionId && more.revision === revision ? more.cursor : null;
    const params = new URLSearchParams({questionId});
    if (cursor) params.set("cursor",cursor);
    fetchJson<ResponsePage>("/api/responses?" + params.toString(),{signal:abort.signal}).then(data => {
      if (abort.signal.aborted) return;
      setState(previous => {
        const prior = cursor && previous?.id === questionId && previous.revision === revision ? previous.items : [];
        const seen = new Set(prior.map(item=>item.id));
        return {id:questionId,revision,items:[...prior,...data.responses.filter(item=>!seen.has(item.id))],cursor:data.nextCursor};
      });
    }).catch(error => {
      if (abort.signal.aborted) return;
      setState(previous => ({
        id:questionId,revision,
        items:previous?.id === questionId && previous.revision === revision ? previous.items : [],
        cursor,error:error.message,
      }));
    });
    return () => abort.abort();
  }, [questionId,revision,more]);
  const current = state?.id === questionId && state?.revision === revision ? state : undefined;
  const pending = Boolean(more && more.id === questionId && more.revision === revision &&
    (!current || (!current.error && more.cursor === current.cursor)));
  return {
    items:current?.items ?? [],
    error:current?.error,
    loading:!current || pending,
    hasMore:Boolean(current?.cursor),
    loadMore() { if (questionId && current?.cursor) setMore({id:questionId,revision,cursor:current.cursor}); },
  };
}

export function PageControls({page,hasNext,previous,next,label}:{
  page:number;hasNext:boolean;previous:()=>void;next:()=>void;label:string;
}) {
  if (page === 1 && !hasNext) return null;
  return <nav className="pagination" aria-label={label}>
    <button type="button" className="outline" disabled={page === 1} onClick={previous}>Previous page</button>
    <span aria-live="polite">Page {page}</span>
    <button type="button" className="outline" disabled={!hasNext} onClick={next}>Next page</button>
  </nav>;
}

export function RelationshipPicker({id,title,onChange}:{
  id:string;title:string;onChange:(id:string,title:string)=>void;
}) {
  const [search,setSearch] = useState("");
  const page = useCollection("All",search,"recent",false);
  return <>
    <label htmlFor="relationship-search">Find a related question</label>
    <input id="relationship-search" type="search" value={search} maxLength={200} placeholder="Search all public questions" onChange={e=>setSearch(e.target.value)}/>
    <select id="relatedTo" aria-label="Choose a related question" value={id} onChange={e=>{
      const question = page.questions.find(item=>item.id === e.target.value);
      onChange(e.target.value,question?.question ?? "");
    }}>
      <option value="">No relationship recorded</option>
      {id && !page.questions.some(question=>question.id === id) && <option value={id}>{title || "Selected question"}</option>}
      {page.questions.map(question=><option key={question.id} value={question.id}>{question.question.slice(0,110)}</option>)}
    </select>
    {page.loading && <p className="subtle" role="status">Loading matching questions…</p>}
    {page.error && <p className="error" role="alert">{page.error} <button type="button" className="text-btn" onClick={page.reload}>Try again</button></p>}
    {!page.loading && !page.error && <PageControls {...page} label="Related question pages"/>}
  </>;
}
