import test from 'node:test'
import assert from 'node:assert/strict'
import { localGame } from '../game/local.js'
test('local role handoffs, typed clues, private votes, reveal and rematch', () => {
  const g = localGame(['A','B','C'], { mode:'Typed', final:false })
  const roles = []
  for(let i=0;i<3;i++) {
    const h = g.view()
    assert.equal(h.handoff,true)
    assert.equal(h.word,undefined)
    assert.equal(h.role,undefined)
    assert.throws(()=>g.advance())
    g.reveal()
    roles.push(g.view())
    g.hide()
    assert.equal(g.view().role,undefined)
    g.reveal()
    g.advance()
  }
  assert.equal(roles.filter(v=>v.role==='Imposter').length,1)
  for(let i=0;i<3;i++) {
    assert.equal(g.view().handoff,true)
    g.reveal()
    g.advance('Example clue '+i)
  }
  assert.equal(g.view().phase,'Discussion')
  assert.equal(g.view().word,undefined)
  g.discuss('host','A shared message')
  g.vote()
  const spy = roles.find(v=>v.role==='Imposter').id
  for(let i=0;i<3;i++) {
    assert.equal(g.view().handoff,true)
    g.reveal()
    const v=g.view()
    assert.equal(v.role,undefined)
    assert.equal(v.votes,undefined)
    g.advance(v.id===spy?v.players.find(p=>p.id!==spy).id:spy)
  }
  assert.equal(g.view().phase,'Results')
  assert.equal(g.view().result.spyWin,false)
  assert.equal(g.view().players.every(p=>p.rounds===1),true)
  g.rematch()
  assert.equal(g.view().round,2)
  assert.equal(g.view().handoff,true)
  assert.equal(g.view().result,undefined)
})
test('local simultaneous clues are hidden; final guess and invalid setup',()=>{
  assert.throws(()=>localGame(['A','a','C']))
  assert.throws(()=>localGame(['A','B','C'],{imposters:2}))
  const g=localGame(['A','B','C'],{system:'Simultaneous',mode:'Mixed',final:true})
  const roles=[]
  while(g.view().phase==='Role'){g.reveal();roles.push(g.view());g.advance()}
  g.reveal();g.advance('Sample one')
  g.reveal()
  assert.equal(g.view().clues[0][0].text,undefined)
  assert.throws(()=>g.advance(true))
  g.advance('Sample two')
  g.reveal();g.advance('Sample three')
  assert.equal(g.view().clues[0][0].text,'Sample one')
  g.vote()
  const spy=roles.find(v=>v.role==='Imposter').id
  const word=roles.find(v=>v.role==='Ordinary').word
  while(g.view().phase==='Voting'){
    g.reveal()
    const v=g.view()
    g.advance(v.id===spy?v.players.find(p=>p.id!==spy).id:spy)
  }
  assert.equal(g.view().phase,'Final guess')
  assert.equal(g.view().word,undefined)
  g.reveal()
  assert.equal(g.view().word,undefined)
  g.advance(word)
  assert.equal(g.view().result.steal,true)
})

test('custom setter chooses privately, never receives a role or score, and chooses again on rematch', () => {
  assert.throws(() => localGame(['A','B','C'], {}, 'a'), /not also be/)
  const g = localGame(['A','B','C'], { mode:'Typed', final:true }, 'Setter')
  assert.deepEqual(g.view(), { phase:'Choose word', round:1, handoff:true, name:'Setter' })
  assert.throws(() => g.choose('Lantern','Light'))
  g.reveal()
  assert.throws(() => g.choose('Lantern','LANTERN!'))
  assert.throws(() => g.choose('','Light'))
  g.hide()
  assert.equal(g.view().handoff,true)
  g.reveal()
  g.choose('Lantern','Light')
  const roles=[]
  while(g.view().phase==='Role') {
    assert.equal(g.view().handoff,true)
    assert.notEqual(g.view().name,'Setter')
    g.reveal()
    const v=g.view()
    assert.equal(v.players.length,3)
    assert.ok(v.players.every(p=>p.name!=='Setter'))
    if(v.role==='Imposter') {
      assert.equal(v.hint,'Light')
      assert.equal(v.word,undefined)
    } else assert.equal(v.word,'Lantern')
    roles.push(v)
    g.advance()
  }
  assert.equal(roles.filter(v=>v.role==='Imposter').length,1)
  while(g.view().phase==='Clues') {
    g.reveal()
    g.advance('Sample clue')
  }
  assert.equal(g.view().word,undefined)
  assert.equal(g.view().hint,undefined)
  g.vote()
  const spy=roles.find(v=>v.role==='Imposter').id
  while(g.view().phase==='Voting') {
    g.reveal()
    const v=g.view()
    g.advance(v.id===spy?v.players.find(p=>p.id!==spy).id:spy)
  }
  g.reveal()
  g.advance('lantern')
  assert.equal(g.view().result.steal,true)
  assert.equal(g.view().players.length,3)
  g.rematch()
  assert.deepEqual(g.view(), { phase:'Choose word', round:2, handoff:true, name:'Setter' })
  g.reveal()
  g.choose('Ocean','Waves')
  g.reveal()
  assert.ok(['Ocean','Waves'].includes(g.view().word ?? g.view().hint))
})
