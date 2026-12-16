// Run only after reviewing the candidate lists. Never reorder an existing group.
import {readFileSync,writeFileSync} from 'node:fs'
import {parseBooks} from '../src/catalog.js'
const {allBooks:books}=parseBooks(readFileSync('src/books.txt','utf8'))
for(const [name,kind] of [['published','mix'],['human-published','human']]){
  const data=Object.fromEntries(books.map(book=>[book.id,book[kind].map(group=>group.ids)]))
  writeFileSync('src/'+name+'.json',JSON.stringify(data)+'\n')
}
console.table(books.map(b=>({book:b.name,terms:b.ids.length,groups:b.mix.length,recorded:b.human.flatMap(g=>g.ids).length})))
