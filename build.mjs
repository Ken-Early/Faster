import { readFileSync,writeFileSync } from 'node:fs'
const data=(file,mime='text/javascript')=>'data:'+mime+';base64,'+readFileSync(file).toString('base64')
const imports={three:data('vendor/build/three.module.min.js'),'cannon-es':data('vendor/cannon-es.js'),'three/addons/utils/BufferGeometryUtils.js':data('vendor/examples/jsm/utils/BufferGeometryUtils.js')}
for(const pkg of ['three.quarks','quarks.core'])imports[pkg]=data('node_modules/'+pkg+'/dist/'+pkg+'.esm.js')
const embankmentPaint=data('concept-art/embankment-runtime.jpg','image/jpeg')
imports['faster/embankment-paint.js']='data:text/javascript;base64,'+Buffer.from('export default '+JSON.stringify(embankmentPaint)).toString('base64')
for(const name of ['lighting','sim','audio','vehicles','spindle-kit','miata-kit','bellows-kit','track','embankments','coast','scenery','forest','suspension','roadlife','game']){
 let source=readFileSync(name+'.js','utf8').replace(/from (['"])\.\//g,'from $1faster/')
 if(name==='audio')source=source.replace(/'(audio\/(?:\w+\/)*\w+\.(mp3|wav))'/g,(_,file,ext)=>JSON.stringify(data(file,ext==='wav'?'audio/wav':'audio/mpeg')))
 imports['faster/'+name+'.js']='data:text/javascript;base64,'+Buffer.from(source).toString('base64')
}
const page=readFileSync('index.html','utf8').replace('vendor/display.ttf',data('vendor/display.ttf','font/ttf')).replace(/<script type="importmap">[\s\S]*<\/script>/,'<script type="importmap">'+JSON.stringify({imports})+'</script><script type="module">import "faster/game.js"</script>')
const licenses=['vendor/LICENSE','vendor/CANNON-LICENSE','vendor/OFL.txt','node_modules/three.quarks/LICENSE','node_modules/quarks.core/LICENSE'].map(path=>readFileSync(path,'utf8')).join('\n')
writeFileSync('Faster.html',page+'\n<!-- Third-party notices\n'+licenses+'\n-->')
import {mkdirSync,copyFileSync} from 'node:fs'
mkdirSync('dist',{recursive:true})
copyFileSync('Faster.html','dist/Faster.html')
