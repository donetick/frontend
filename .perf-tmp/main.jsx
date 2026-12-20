import '../src/i18n/config'
import '../src/index.css'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import React, { Profiler, useState } from 'react'
import ReactDOM from 'react-dom/client'
import { flushSync } from 'react-dom'
import { MemoryRouter } from 'react-router-dom'
import { LocalizationProvider } from '../src/contexts/LocalizationContext'
import ThemeContext from '../src/contexts/ThemeContext'
import { ImpersonateUserProvider } from '../src/contexts/ImpersonateUserContext'
import ChoreListView from '../src/views/Chores/ChoreListView'
import HomeChoreList from '../src/views/Home/components/HomeChoreList'
localStorage.setItem('token','x')
const qc = new QueryClient({defaultOptions:{queries:{staleTime:Infinity,retry:false}}})
const members={res:[1,2,3].map(i=>({id:i,userId:i,circleId:1,role:i===1?'admin':'member',isActive:true,displayName:'Member '+i}))}
const profile={id:1,displayName:'Me'}
qc.setQueryData(['allCircleMembers'],members); qc.setQueryData(['userProfile','x'],profile)
qc.setQueryData(['pendingCommands','byEntity'],{})
const freq=['weekly','once','days_of_the_week','interval','daily']
const H=3600e3
const mk=(n,o=0)=>Array.from({length:n},(_,i)=>({id:i+1+o,name:`Task number ${i} wash the dishes`,description:i%4?'':'See https://example.com/x',circleId:1,createdBy:1,assignedTo:i%5?1+i%3:null,assignees:[{userId:1}],status:i%9===8?3:0,isActive:true,priority:i%5,points:i%3,frequencyType:freq[i%5],frequency:2,frequencyMetadata:i%5===2?{days:['monday','friday']}:{unit:'days'},nextDueDate:i%6?new Date(Date.now()+(i-8)*20*H).toISOString():null,labelsV2:Array.from({length:i%4},(_,k)=>({id:k+1,name:'Label '+k,color:'#4ec1a2'}))}))
const chores=mk(150)
let api={}
const Host=()=>{
  const [s,set]=useState({mode:null,tick:0,ms:false,sel:new Set(),chores})
  api.set=p=>flushSync(()=>set(v=>({...v,...p})))
  window.__s=s
  if(!s.mode) return null
  if(s.mode==='home') return <HomeChoreList chores={s.chores.slice(0,20)} performers={members.res} userProfile={profile} onAction={(...a)=>{window.__last=[s.tick,...a]}}/>
  return <ChoreListView chores={s.chores} viewMode={s.mode} membersData={members} userLabels={[]}
   handleLabelFiltering={(...a)=>{window.__last=[s.tick,...a]}} handleChoreAction={(...a)=>{window.__last=[s.tick,...a]}} isMultiSelectMode={s.ms} selectedChores={s.sel}
   toggleChoreSelection={id=>{const n=new Set(s.sel);n.has(id)?n.delete(id):n.add(id);set(v=>({...v,sel:n}))}} onLongPressChore={id=>set(v=>({...v,ms:true,sel:new Set([id])}))}/>
}
ReactDOM.createRoot(document.getElementById('root')).render(<LocalizationProvider><ThemeContext><QueryClientProvider client={qc}><MemoryRouter><ImpersonateUserProvider><Host/></ImpersonateUserProvider></MemoryRouter></QueryClientProvider></ThemeContext></LocalizationProvider>)
const t=p=>{document.body.offsetHeight;const a=performance.now();api.set(p);document.body.offsetHeight;return performance.now()-a}
const nap=ms=>new Promise(r=>setTimeout(r,ms))
const med=a=>+a.sort((x,y)=>x-y)[a.length>>1].toFixed(1)
window.api=api; window.mk=mk
window.bench=async()=>{const out={}
 for(const mode of ['compact','card','home']){
  const R={mount:[],rerender:[],enterSelect:[],toggle:[],refetchOne:[]}
  for(let k=0;k<9;k++){
   api.set({mode:null,ms:false,sel:new Set(),chores});await nap(60)
   R.mount.push(t({mode}));await nap(60)
   out[mode+'Nodes']=document.querySelectorAll('#root *').length
   R.rerender.push(t({tick:k+1}));await nap(30)
   const c=chores.slice();c[3]={...c[3],name:'Changed'};R.refetchOne.push(t({chores:c}));await nap(30)
   if(mode!=='home'){R.enterSelect.push(t({ms:true}));await nap(30);R.toggle.push(t({sel:new Set([2])}));await nap(30)}
  }
  for(const k in R) if(R[k].length) out[mode+'.'+k]=med(R[k].slice(2))
 }
 return out}
window.ready=true
