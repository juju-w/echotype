// Run only after reviewing the candidate lists. Never reorder an existing group.
import {readFileSync,writeFileSync} from 'node:fs'
import {parseBooks} from '../src/catalog.js'
import {hasRecording} from '../src/voices.js'
const {allBooks:books,entries}=parseBooks(readFileSync('src/books.txt','utf8'))
const data=Object.fromEntries(books.map(book=>[book.id,book.mix.map(group=>group.ids)]))
writeFileSync('src/published.json',JSON.stringify(data)+'\n')
console.table(books.map(b=>({book:b.name,terms:b.ids.length,groups:b.mix.length,recorded:b.ids.filter(id=>hasRecording(entries[id])).length})))
