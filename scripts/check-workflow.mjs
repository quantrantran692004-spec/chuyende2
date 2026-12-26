// Manual integration test. Creates persistent labelled samples on the specified ICTU instance.
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import ExcelJS from 'exceljs'
import sharp from 'sharp'
import {createServerClient} from '@supabase/ssr'

const {QA_SITE:site,QA_PASSWORD,QA_PIN,QA_OUTPUT,NEXT_PUBLIC_SUPABASE_URL:url,NEXT_PUBLIC_SUPABASE_ANON_KEY:key}=process.env
assert(site && new URL(site).protocol==='https:' && QA_PASSWORD && QA_PIN && QA_OUTPUT && url && key && process.env.QA_CREATE==='yes')
const random = (n=16)=>randomBytes(n).toString('hex')
const run = random(3).toUpperCase()
const code='DEMO-'+run, semester='HK DEMO', capacity=30
console.log(code)
function actor(label){
  const cookies=new Map()
  const db=()=>createServerClient(url,key,{cookies:{
    getAll:()=>Array.from(cookies,([name,value])=>({name,value})),
    setAll:values=>values.forEach(({name,value})=>cookies.set(name,value))
  }})
  async function call(path,data,status=200,method=data?'POST':'GET'){
    const start=Date.now()
    const res=await fetch(site+path,{method,redirect:'manual',signal:AbortSignal.timeout(30000),
      headers:{origin:site,'content-type':'application/json',cookie:Array.from(cookies,([k,v])=>k+'='+v).join('; ')},
      body:JSON.stringify(data)})
    for(const cookie of res.headers.getSetCookie()){
      const line=cookie.split(';')[0], i=line.indexOf('=')
      cookies.set(line.slice(0,i),line.slice(i+1))
    }
    const type=res.headers.get('content-type')||''
    const result=type.includes('json')?await res.json():type.includes('text/html')?await res.text():Buffer.from(await res.arrayBuffer())
    console.log(label,path.replace(/[a-f0-9-]{36}/g,'id'),data?.action||'',res.status,Date.now()-start)
    assert.equal(res.status,status,result?.message||path)
    if(typeof result==='string')assert(!/NEXT_REDIRECT|:E\{.{0,10}digest|NEXT_HTTP_ERROR_FALLBACK/.test(result),path)
    if(result?.results)for(const row of result.results)assert(row.ok,row.message)
    return result
  }
  async function login({email,temporaryPassword}){
    const {data,error}=await db().auth.signInWithPassword({email,password:temporaryPassword})
    assert(!error,error?.code)
    await call('/api/password',{password:random()+'Aa4!'})
    return data.user.id
  }
  async function find(table,eq){
    const {data,error}=await db().from(table).select('id').match(eq).single()
    assert(!error,table+' '+error?.code)
    return data.id
  }
  return {call,login,find,school:(data,status)=>call('/api/school',data,status)}
}
const a=actor('QT'), t=actor('GV'), s=actor('SV')
const fixture=(label,name)=>({email:(label+'-'+run+'@example.com').toLowerCase(),name:'DEMO '+name,temporaryPassword:random()+'Aa4!'})
const teacher={action:'lecturer',...fixture('gv','Giảng viên An')}
const students=['Minh','Linh','Nam'].map((name,i)=>({
  ...fixture('sv'+i,name),action:'newStudent',studentCode:'DTC'+run+'0'+(i+1),className:'CNTT DEMO',
  birthday:'2004-01-15',faculty:'Công nghệ thông tin',phone:''
}))
await a.call('/api/admin/login',{password:QA_PASSWORD,pin:QA_PIN})
await a.call('/quan-tri')
await a.school(teacher)
await a.school([{action:'batchClass',code,semester,email:teacher.email,name:'Thực hành QR '+run,credits:3}])
await t.login(teacher)
const courseId=await t.find('courses',{code,semester})
await a.school({action:'assign',code,courseId,capacity,email:teacher.email})
const open=()=>({courseId,roomId:null,title:'Điểm danh '+code,opensAt:new Date().toISOString(),
  closesAt:new Date(Date.now()+600000).toISOString(),durationMinutes:10,rotateSeconds:60,
  checkGps:false,checkNetwork:false,openImmediately:true})
await t.call('/api/sessions',open(),409)
await a.school(students)
const studentId=await s.login(students[0])
await s.call('/api/sessions',open(),403)
const roster=students.slice(1).map(({studentCode,email})=>({action:'roster',studentCode,email,code,semester}))
await a.school(roster)
await a.school(roster)
await s.school({action:'join',code,semester})
const deviceFingerprint=random(32)
await s.call('/api/devices/register',{deviceFingerprint})
const jpeg=await sharp(Buffer.from('<svg width="320" height="320"><rect width="320" height="320" fill="#'+run+'"/><rect y="120" width="320" height="80" fill="white"/><text x="24" y="171" font-size="32">DEMO '+run+'</text></svg>')).jpeg().toBuffer()
const {photo}=await s.call('/api/attendance/capture',{deviceFingerprint,photo:'data:image/jpeg;base64,'+jpeg.toString('base64')})
const {id}=await t.call('/api/sessions',open())
const session='/api/sessions/'+id
async function scan(status=200){
  const {url}=await t.call(session+'/qr')
  const params=Object.fromEntries(new URL(url).searchParams)
  return s.call('/api/attendance/scan',{...params,n:Number(params.n),deviceFingerprint,photo},status)
}
assert.match((await scan(400)).message,/chưa có tên/)
await t.school({action:'decision',courseId,studentId,decision:'accept'})
assert.equal((await scan()).result,'suspect')
assert((await scan()).alreadyScanned)
const mark='/api/attendance/'+await t.find('attendance',{student_id:studentId,session_id:id})
await s.call(mark+'/photo',undefined,403)
assert((await t.call(mark+'/photo')).length>100)
await t.call(mark,{status:'present',note:'DEMO xác nhận tại lớp'},200,'PATCH')
const second=await a.find('profiles',{student_code:students[1].studentCode})
await t.call('/api/attendance/manual',{session:id,student:second,note:'DEMO lỗi camera'})
assert.equal((await t.call(session+'/close',{})).absentCount,1)
const report='/api/courses/'+courseId+'/report'
await s.call(report,undefined,403)
for(const [user,path,name] of [[t,session+'/report','buoi'],[a,report,'hoc-ky']]){
  const file=await user.call(path)
  const book=new ExcelJS.Workbook()
  await book.xlsx.load(file)
  const rows=book.worksheets[0].getSheetValues().filter(row=>row?.[2]?.startsWith?.('DTC'))
  assert.equal(rows.length,3)
  for(const [i,student] of students.entries()){
    const row=rows.find(r=>r[2]===student.studentCode)
    if(name==='buoi')assert.equal(row[6],i===2?'Vắng':'Có mặt')
    else assert.equal(row[4],i===2?'v':'x')
  }
  await writeFile(join(QA_OUTPUT,code+'-'+name+'.xlsx'),file)
}
for(const [user,path] of [[a,'/giang-vien/lop?q='+code],[t,'/giang-vien/lop/'+courseId],[s,'/diem-danh/lich-su']]){
  assert((await user.call(path)).includes(code),path)
}
console.log('PASS',code,courseId)
