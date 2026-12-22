import { readFileSync,writeFileSync } from 'node:fs'
const data=(file,mime='text/javascript')=>'data:'+mime+';base64,'+readFileSync(file).toString('base64')
const imports={three:data('vendor/build/three.module.min.js'),'cannon-es':data('vendor/cannon-es.js'),'three/addons/utils/BufferGeometryUtils.js':data('vendor/examples/jsm/utils/BufferGeometryUtils.js')}
for(const name of ['lighting','sim','audio','vehicles','spindle-kit','track','coast','scenery','forest','suspension','roadlife','game']){
 const source=readFileSync(name+'.js','utf8').replace(/from (['"])\.\//g,'from $1faster/')
 imports['faster/'+name+'.js']='data:text/javascript;base64,'+Buffer.from(source).toString('base64')
}
const page=readFileSync('index.html','utf8').replace('vendor/display.ttf',data('vendor/display.ttf','font/ttf')).replace(/<script type="importmap">[\s\S]*<\/script>/,'<script type="importmap">'+JSON.stringify({imports})+'</script><script type="module">import "faster/game.js"</script>')
const licenses=['vendor/LICENSE','vendor/CANNON-LICENSE','vendor/OFL.txt'].map(path=>readFileSync(path,'utf8')).join('\n')
writeFileSync('Faster.html',page+'\n<!-- Third-party notices\n'+licenses+'\n-->')
import {mkdirSync,copyFileSync} from 'node:fs'
mkdirSync('dist',{recursive:true})
copyFileSync('Faster.html','dist/Faster.html')
