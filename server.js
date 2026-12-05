const express=require('express');
const http=require('http');
const {Server}=require('socket.io');
const path=require('path');
const app=express(), server=http.createServer(app), io=new Server(server);
app.use(express.static(path.join(__dirname,'public')));
const rooms=new Map();
const questions=require('./questions.json');
function state(r,viewer){const list=Object.values(r.answers).map(a=>({name:a.name,answer:a.answer}));return {current:r.questions[r.index],index:r.index+1,total:r.questions.length,playerCount:r.players.length,answerCount:Object.keys(r.answers).length,previewed:r.previewed,published:r.published,answers:(r.published||(r.previewed&&r.host===viewer))?list:[]}}
function broadcast(code){const r=rooms.get(code);if(r)for(const id of [r.host,...r.players.map(p=>p.id)])io.to(id).emit('state',state(r,id))}
io.on('connection',s=>{
 s.on('create',({name})=>{let code=Math.random().toString(36).slice(2,6).toUpperCase();let qs=[...questions].sort(()=>Math.random()-.5);rooms.set(code,{host:s.id,players:[],index:0,questions:qs,answers:{},previewed:false,published:false});s.join(code);s.data.room=code;s.data.role='host';s.emit('created',{room:code});broadcast(code)});
 s.on('join',({room,name})=>{let r=rooms.get(room);if(!r)return s.emit('errorMsg','Raum nicht gefunden. Prüfe den Code.');if(r.players.length>=2)return s.emit('errorMsg','In diesem Raum sind bereits zwei Spieler.');r.players.push({id:s.id,name:String(name).slice(0,24)});s.join(room);s.data.room=room;s.data.role='player';s.data.name=String(name).slice(0,24);s.emit('joined',{room,name:s.data.name});broadcast(room)});
 s.on('answer',({room,answer})=>{let r=rooms.get(room);if(!r||s.data.role!=='player'||s.data.room!==room||r.published)return;r.answers[s.id]={name:s.data.name,answer:String(answer).slice(0,1200)};r.previewed=false;r.published=false;broadcast(room)});
 s.on('preview',({room})=>{let r=rooms.get(room);if(!r||r.host!==s.id||!Object.keys(r.answers).length)return;r.previewed=true;broadcast(room)});
 s.on('publish',({room})=>{let r=rooms.get(room);if(!r||r.host!==s.id||!r.previewed)return;r.published=true;broadcast(room)});
 s.on('category',({room,category})=>{let r=rooms.get(room);if(!r||r.host!==s.id)return;let pool=questions.filter(q=>category==='Alle'||q.category===category);r.questions=[...pool].sort(()=>Math.random()-.5);r.index=0;r.answers={};r.previewed=false;r.published=false;broadcast(room)});
 s.on('next',({room})=>{let r=rooms.get(room);if(!r||r.host!==s.id||!r.published)return;r.index=(r.index+1)%r.questions.length;r.answers={};r.previewed=false;r.published=false;broadcast(room)});
 s.on('disconnect',()=>{let code=s.data.room,r=rooms.get(code);if(r&&r.host===s.id){io.to(code).emit('errorMsg','Der Host hat den Raum verlassen.');rooms.delete(code)}else if(r){r.players=r.players.filter(p=>p.id!==s.id);delete r.answers[s.id];broadcast(code)}});
});
const port=process.env.PORT||3000;server.listen(port,()=>console.log('Listening on '+port));
